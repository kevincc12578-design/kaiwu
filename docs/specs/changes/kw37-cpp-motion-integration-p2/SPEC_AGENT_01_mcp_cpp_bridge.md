# 施工单 01：原生 Rust & TS MCP 桥接 C++20 引擎（19/10 工具）+ 双源深度图管线（`kw37p2-mcp-cpp-bridge`）

## 1. 任务目标与模型约束
- **唯一目标**：让 AI Agent（Antigravity / Codex）能通过原生 MCP 工具 **`kaiwu_scene_motion_render`** 直接驱动 Phase 1 编译好的 C++20 + D3D11 动态壁纸引擎（`kaiwu_motion.exe`）完成 GPU 巡检、关键帧出图、60fps 无缝 MP4/WebM 渲染、启发式深度图生成与桌面壁纸干跑；同步原地增强 **`kaiwu_live2d_decompose`** 支持 Banana Pro / Colab `Depth Anything V2` 双源深度图与边缘对齐度校验（完整模式 **19** 工具，v3.6 Legacy 严格保持 **10** 工具！）。
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`（严禁加速）。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`scripts/v37/colab/{decompose-seethrough.mjs,seethrough_worker.py}`、`rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,mcp.rs,main.rs}`、`packages/mcp-server/src/{server.ts,index.ts}`、`tests/v37/D07/tools.rs`
- **独占写入白名单**：
  - `scripts/v37/colab/depth_worker.py`（新建）
  - `scripts/v37/colab/seethrough_worker.py`
  - `scripts/v37/colab/decompose-seethrough.mjs`
  - `rust/crates/kaiwu-cli/src/editorial_v2.rs`
  - `rust/crates/kaiwu-cli/src/mcp_tools.rs`
  - `rust/crates/kaiwu-cli/src/mcp.rs`
  - `rust/crates/kaiwu-cli/src/main.rs`
  - `packages/mcp-server/src/server.ts`
  - `packages/mcp-server/src/index.ts`（注意：`KAIWU_MCP_TOOL_NAMES` 必须精确保持原有 10 个 v3.6 工具名不可增删！）
  - `tests/v37/EDITORIAL/cpp-mcp-bridge.test.ts`（新建）
  - `tests/v37/D07/tools.rs`
- **严禁触碰**：`native/kaiwu-motion-engine/**`、`packages/live2d-runtime/**`、`packages/graphic-engine/**`、`apps/workbench/**`、冻结目录、用户已有 Colab 会话。

## 3. 现状与已实核锚点
- `rust/crates/kaiwu-cli/src/mcp_tools.rs`（L54 `discovery(legacy)`）：通过 `tools.retain` 将 v3.7 扩展工具从 legacy 10 工具中过滤，新增 `kaiwu_scene_motion_render` 时必须同步加入该过滤列表保证 `discovery(true)` 精确返回 10 工具，`discovery(false)` 精确返回 19 工具！
- `rust/crates/kaiwu-cli/src/mcp.rs`（L26-L38）：`Self::Daemon` 路径下长任务/本机文件工具在 stdio 进程原地执行（避免 daemon 5 分钟超时），`kaiwu_scene_motion_render` 与 `kaiwu_live2d_decompose` 同理处理；
- 本机已编译好的 Phase 1 二进制：`native/kaiwu-motion-engine/bin/kaiwu_motion.exe` 与 `D:\orca库\开物v3.7\build\Kaiwu-Motion-Engine-P1\kaiwu_motion.exe`。

## 4. 零省略实现规格
1. **原生 MCP 工具 `kaiwu_scene_motion_render`**（Rust `mcp_tools.rs` / `mcp.rs` / `editorial_v2.rs` / `main.rs` + TS `packages/mcp-server/src/server.ts` 双端对齐）：
   - 按 `SPEC_00` 第 3.2 节定义严格 JSON Schema（`additionalProperties: false`，`annotations: { readOnlyHint: false }`）；
   - 二进制查找顺序：`$env:KAIWU_MOTION_BIN` → `<repo>/native/kaiwu-motion-engine/bin/kaiwu_motion.exe` → `<repo>/../build/Kaiwu-Motion-Engine-P1/kaiwu_motion.exe`；若找不到显式返回 `CPP_ENGINE_NOT_FOUND` 错误码；
   - 严格映射 5 个白名单动作（严禁允许透传任意参数或实挂桌面）：
     - `inspect` → `kaiwu_motion.exe inspect --project <projectPath> [--force-warp]`
     - `render-frames` → `kaiwu_motion.exe render-frames --project <projectPath> --out-dir <outDir> [--times <times>] [--force-warp]`
     - `render-video` → `kaiwu_motion.exe render-video --project <projectPath> --out <outPath> --fps <fps> [--pointer-orbit] [--force-warp]`
     - `gen-depth` → `kaiwu_motion.exe gen-depth --image <imagePath> --out <outPath>`
     - `wallpaper-dry-run` → `kaiwu_motion.exe wallpaper --project <projectPath> --dry-run`
   - 同步在 `kaiwu.exe` CLI 增加 `kaiwu scene-motion <action> ...` 子命令方便脚本直调。
2. **双源深度图管线增强（`depth_worker.py` + `decompose-seethrough.mjs` + `kaiwu_live2d_decompose`）**：
   - `scripts/v37/colab/depth_worker.py`：支持远端 Colab `Depth-Anything-V2-Small-hf` 推理与本地 `--verify-depth --input <IMG> --depth <DEPTH_PNG>`（纯 Pillow/Python 3×3 Sobel 边缘对齐度与非平坦 stdDev 校验，损坏/全黑深度图退出非 0 打印 `INVALID_DEPTH_MAP`）；
   - `decompose-seethrough.mjs` 新增 `--include-depth`（默认 true）、`--depth-provider <auto|gflow-nano-pro|colab-depth-anything>`（默认 auto）、`--depth-only`；`--dry-run` 离线输出完整计划零联网；
   - Rust/TS `kaiwu_live2d_decompose` 透传上述 3 个可选字段并校验白名单。
3. **单测与 D07 更新**：
   - `tests/v37/D07/tools.rs`：更新 `discovery(false)` 断言为 **19** 工具、`discovery(true)` 保持 **10** 工具，断言 `kaiwu_scene_motion_render` `additionalProperties == false`；
   - `tests/v37/EDITORIAL/cpp-mcp-bridge.test.ts`：覆盖 `depth_worker.py --verify-depth` 正测与全黑负测、`decompose-seethrough.mjs --dry-run` 3 种 `depthProvider`、原生 `kaiwu_motion.exe` 经 MCP/CLI 调用 `inspect` & `gen-depth` & `wallpaper-dry-run` 真执行正测与缺失路径负测！

## 5. 严禁事项
- 严禁触碰 `KAIWU_MCP_TOOL_NAMES`（保持精确 10 个）；严禁在测试中触碰真实 Colab 会话、真实 `gflow` 生图或改动用户桌面；严禁修改 `native/kaiwu-motion-engine/**` 与冻结区。

## 6. 极轻自检（≤ 30 秒）
1. `pnpm exec vitest run tests/v37/EDITORIAL/cpp-mcp-bridge.test.ts tests/v37/EDITORIAL/colab-pipeline.test.ts`
2. `$env:CARGO_TARGET_DIR="D:\orca库\.shared-target-kw37"; cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli editorial::`

## 7. 极简完工回执
干净 `git commit` 后向 `ctrl-kw37` 发 ≤ 5 行摘要（commit SHA、变更文件数、Vitest/Cargo 退出码）。
