# 施工单 01：C++20 二阶物理滞后 + 4 层 Eye Kit HLSL + `audit-sheet` 质检表 & MCP + 原画回填审计（`kw37p3-cpp-physics-audit`）

## 1. 任务目标与模型约束
- **唯一目标**：为 Phase 1 独立可复用 C++20 + D3D11 引擎升级 **二阶质量-弹簧-阻尼惯性滞后物理**、**4 层 Eye Kit 真眼球裁切追随渲染（Sclera Clipping + Iris Gaze + Upper/Lower Lash）** 与 **`audit-sheet` 一键 4×3 放大质检接触表**，同步扩展原生 MCP `kaiwu_scene_motion_render`（支持 `audit-sheet`，工具总数严格保持 **19/10**！），并沉淀独立可复用的 **原画可见像素无损回填 + 相邻层重叠查重脚本 `scripts/v37/assets/restore-part-pixels.py`**！
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`（严禁加速）。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`native/kaiwu-motion-engine/{include/kaiwu_motion.h,src/project_schema.hpp,src/d3d11_renderer.hpp,src/shaders_hlsl.hpp,src/win32_host.cpp,src/cli_main.cpp}`、`rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,main.rs}`、`packages/mcp-server/src/server.ts`
- **独占写入白名单**：
  - `native/kaiwu-motion-engine/**`
  - `scripts/v37/assets/restore-part-pixels.py`（新建）
  - `rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,main.rs}`
  - `packages/mcp-server/src/server.ts`
  - `tests/v37/EDITORIAL/physics-audit.test.ts`（新建）
- **严禁触碰**：`packages/live2d-runtime/**`、`packages/graphic-engine/**`、`packages/mcp-server/src/index.ts`、`apps/workbench/**`、`scripts/v37/colab/**`、冻结目录。

## 3. 零省略实现规格

### A. 二阶弹簧滞后求解器（`native/kaiwu-motion-engine/src/physics_spring.hpp`）
- 实现 `PhysicsSpringSolver`：
  - `Reset()`：清零 `pointer/impulse/vel/gaze`；
  - `Step(double dtSec, float targetPtrX, float targetPtrY, const PhysicsConfig& cfg)`：按 `SPEC_00` 第 3.1 节 2 子步半隐式欧拉积分计算 `impulseX/Y`（鼠标急停后仍优雅振荡衰减）与 `gazeX/Y`（一阶指数平滑追随 `1 - exp(-dt / gazeLagSec)`）；
- C ABI 向后兼容扩展（`include/kaiwu_motion.h`）：
  - 保留 `KM_ABI_VERSION = 1u` 全部既有签名零破坏，追加导出：
    - `km_engine_step_physics(KmEngine*, double dt_sec, float target_ptr_x, float target_ptr_y, KmPhysicsState* out_state)`
    - `km_engine_reset_physics(KmEngine*)`
    - `km_engine_export_audit_sheet(KmEngine*, const char* mode_utf8, const char* out_png_path_utf8)`
- 在 `win32_host.cpp` 的 `preview` 和 `wallpaper` 60fps 实时循环中自动调用 `Step(dt, ptrX, ptrY)` 注入二阶惯性余震与平滑眼神追随；离屏 `render-video` / `render-frames` 保持默认确定性无状态（`impulse = 0`）确保 **`0.000/255` 无缝循环**，同时可选 `--physics-impulse` 用于测试余震帧。

### B. 4 层 Eye Kit HLSL 5.0 渲染与 `audit-sheet`（`shaders_hlsl.hpp` + `d3d11_renderer.*` + `cli_main.cpp`）
1. `project_schema.hpp/.cpp`：解析可选 `physics`（含 `preset: soft|standard|bouncy`）与 `eyeKit`（`bounds`, `depth`, `scleraImagePath`, `irisImagePath`, `upperLashImagePath`, `lowerLashImagePath`, `gazeRangeX/Y`, `followPointer`）；缺省字段安全回退，旧 JSON 100% 兼容！
2. `shaders_hlsl.hpp`：
   - 绑定 `t5=tSclera`、`t6=tIris`、`t7=tUpperLash`、`t8=tLowerLash` 与 cbuffer 中的 `uSpringImpulse`、`uGaze`、`uEyeKitBounds`、`uEyeKitParams`；
   - `VS_SceneMain` 中将 `uSpringImpulse` 按节点柔体权重叠加入 `sway` 操控点偏移（发梢/桃心随急停真实余震！）；
   - `PS_SceneMain` 中当 `haveEyeKit > 0`：用 `tSclera.a` 精准裁切按 `uGaze * gazeRange` 偏移后的完整 `tIris` 虹膜（绝不压扁眼球、绝不出眼眶！），叠 `tLowerLash` 与随眨眼下压的 `tUpperLash`，全闭时无缝落入 `tBlink` 甜美弯月闭眼！
3. `kaiwu_motion.exe audit-sheet --project <json> --out <png> [--mode all|face|gaze|parallax] [--force-warp]`：
   - 利用 GPU 离屏渲染 12 个局部/全幅状态（`all` 模式含：眨眼 0/0.3/0.6/1.0 4 格面部放大 + 眼神 左/中/右/上 4 格面部放大 + 左右深度视差 2 格 + 急停物理余震前后 2 格），在 CPU 拼成 `1600×900` 4×3 高清网格 PNG（带清晰分割线与状态索引角标），WIC 保存并输出 JSON；
   - 同步在 `rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,main.rs}` 与 `packages/mcp-server/src/server.ts` 为 `kaiwu_scene_motion_render` 增加 `action: "audit-sheet"` 支持（保持完整 **19** / Legacy **10** 工具数不变！）。

### C. 原画可见像素无损回填与重叠审计脚本（`scripts/v37/assets/restore-part-pixels.py`）
- 零外网纯 Pillow + NumPy（缺 NumPy 时纯 Python 回退）：
  - 读取 `--source` 原图与从底到顶有序 `--parts` 透明 PNG；
  - 计算轮廓合成 IoU；对每个像素从顶层向下找到第一个高不透明度（`alpha >= 220`）图层，将其可见区域 RGB 按原图真值无损回填（带羽化边软保护防锯齿！）；
  - 统计任意相邻两层在透明轮廓内部的高频轮廓重叠像素数（`overlapPairs`），可选输出洋红色高亮重叠诊断图 `--overlap-png` 并写出 JSON 报告；损坏文件或尺寸不匹配退出非 0 打印 `INVALID_IMAGE` / `SIZE_MISMATCH`。

## 4. 极轻自检（≤ 30 秒）
1. `powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/build.ps1; native/kaiwu-motion-engine/bin/engine_tests.exe`（扩展单测含：物理急停余震非零衰减断言、Eye Kit 左/中/右眼眶内互异且眼眶外 `0/255` 零出眶断言、`audit-sheet` 1600×900 产出断言）
2. `pnpm exec vitest run tests/v37/EDITORIAL/physics-audit.test.ts` & `$env:CARGO_TARGET_DIR="D:\orca库\.shared-target-kw37"; cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli editorial::`

## 5. 极简完工回执
干净 `git commit` 后向 `ctrl-kw37` 发 ≤ 5 行摘要（commit SHA、变更文件数、build/engine_tests/Vitest/Cargo 退出码）。
