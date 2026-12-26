# Phase 3 超轻量三层门禁与反假绿验收清单（`kw37-motion-physics-eye-cam-p3`）

Status: Done · Tier 0 / Tier 1 全过、C++ & Chrome 双端质检表与 10 项实拍经 Master 逐张目审 · 2026-12-14

---

## 1. 三层流水线门禁（唯一权威口径）

### Tier 0（随到随检 · 每路合入由 `ctrl-kw37` 秒跑，≤ 45 秒）
- **01 路（`kw37p3-cpp-physics-audit`）**：
  - `powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/build.ps1; native/kaiwu-motion-engine/bin/engine_tests.exe`
  - `pnpm exec vitest run tests/v37/EDITORIAL/physics-audit.test.ts`
  - `$env:CARGO_TARGET_DIR="D:\orca库\.shared-target-kw37"; $env:CARGO_BUILD_JOBS="4"; cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli editorial::`
- **02 路（`kw37p3-webgl-physics-cam`）**：
  - `pnpm --filter @kaiwu/live2d-runtime typecheck; pnpm --filter @kaiwu/graphic-engine typecheck`
  - `pnpm exec vitest run tests/v37/EDITORIAL/physics-spring.test.ts tests/v37/EDITORIAL/camera-tracker.test.ts`
- **03 路（`kw37p3-studio-ux-qa`）**：
  - `pnpm --filter @kaiwu/workbench typecheck; pnpm --filter @kaiwu/workbench build; node scripts/v37/boundaries/check.mjs`

### Tier 1（终局单次超轻联调 · 仅末路合入后跑 1 次，≤ 3 分钟，遇错 Fail-Fast、修错只复测失败项）
共享缓存：`$env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"`、`$env:CARGO_BUILD_JOBS = "4"`，长日志写 `$env:TEMP\kw37p3-logs\*.log` 只读尾 30 行：

1. **C++20 引擎编译、实机校验与交付目录二进制刷新**：
   ```powershell
   powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/build.ps1
   powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/verify.ps1 `
     -ProjectPath "D:\orca库\开物v3.7\ctrl-kw37\assets\v37\editorial\scene-motion\cherry-kiss-project.json" `
     -OutDir "D:\orca库\开物v3.7\build\Kaiwu-Motion-Engine-P1"
   ```
2. **架构、边界、全量 Vitest & Rust MCP 19/10（含 `d07_cases`）**：
   ```powershell
   pnpm check:arch; node scripts/v37/boundaries/check.mjs; pnpm exec vitest run tests/v37/EDITORIAL/
   cargo build --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu
   # 原子更新 rust/bin/kaiwu.exe 后：
   cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli editorial::
   $env:D07_REPO = "D:\orca库\开物v3.7\ctrl-kw37"; $env:KAIWU_STUDIO_BIN = "D:\orca库\开物v3.7\ctrl-kw37\rust\bin\kaiwu.exe"
   cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli --test d07_cases
   ```
3. **单文件离线 HTML 编译与 SHA-256 资产白名单自检**：
   ```powershell
   pnpm build:editorial-html
   ```
4. **真 Chrome Phase 3 全场景实拍（眼球追随 + 物理余震 + 合成流摄像头 + 负测 + C++ `audit-sheet`）**：
   ```powershell
   node scripts/v37/render-editorial-gallery.mjs --out-dir "D:\orca库\开物v3.7\build\Kaiwu-v3.7-Motion-P3"
   ```

### Tier 2（发版重门禁 · 默认永久跳过）
- 全仓历史回归与 Release 全量签名打包，仅封板或用户点名时执行。

---

## 2. 3 点高杠杆穿刺与反假绿负测表

| 类别 | 穿刺项 / 负测项 | 硬判标准 |
| :--- | :--- | :--- |
| **真入口穿刺 1（物理 + 4 层眼神）** | 双端（C++ RX 6800 XT + Chrome WebGL2）实测急停物理余震 & 4 层 Eye Kit 左/中/右眼神追随 | 急停后 `0.05s/0.15s/0.30s` 物理位移非零且平滑回稳、无缝导出仍 `0/255`；左/中/右三态眼眶内像素互异、眼眶外像素差 `0/255`（零出眶） |
| **真入口穿刺 2（离线摄像头 + `audit-sheet`）** | ① 合成移动视频流驱动离线 HTML 摄像头追踪与 `Center` 校准；② C++ `kaiwu_motion.exe audit-sheet` 与 MCP `kaiwu_scene_motion_render(action="audit-sheet")` 直出 1600×900 质检表 | ① 合成人脸移动前后画布像素显著变化、`Center` 归零、外网请求严格为 `0`；② C++ 1 秒内吐出合法 1600×900 4×3 质检表 PNG 且 MCP 保持 19/10 工具 |
| **合成反例负测** | ① 模拟无摄像头/拒权；② `restore-part-pixels.py` 传入损坏图与故意造重叠图；③ 损坏深度图 & 禁用 WebGL2 | ① 界面显式报错 `CAMERA_UNAVAILABLE` 不静默假绿；② 损坏图退出非 0、重叠图检出 `overlapPixels > 0`；③ 分别显式报 `INVALID_DEPTH_MAP` 与 `Canvas2D 降级` |

---

## 3. Master 目审必看实拍清单（三栏诚实口径）
1. `p3_cpp_audit_sheet.png` & `p3_web_audit_sheet.png`（硬审：12 格局部放大中眨眼、5 方位眼神、深度视差与急停物理余震全部清晰通透、零眼球压扁、零出眶、零脏点！）；
2. `p3_gaze_left.png` / `p3_gaze_center.png` / `p3_gaze_right.png`（硬审：肉眼清晰可见发光粉红心瞳随视线灵动左右顾盼，睫毛与眼白边缘干净无穿模！）；
3. `p3_studio_camera_physics.png` & `p3_camera_denied.png`（硬审：新工具区清爽克制、拒权提示清晰诚实）。
