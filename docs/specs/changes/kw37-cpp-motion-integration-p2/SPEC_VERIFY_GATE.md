# Phase 2 超轻量三层门禁与跨端反假绿验收清单（`kw37-cpp-motion-integration-p2`）

Status: Done · 2026-12-14 · 集成提交 `109400a`

---

## 1. 三层流水线门禁（唯一权威口径）

### Tier 0（随到随检 · 每路合入由 `ctrl-kw37` 秒跑，≤ 45 秒）
- **01 路（`kw37p2-mcp-cpp-bridge`）**：
  - `pnpm exec vitest run tests/v37/EDITORIAL/cpp-mcp-bridge.test.ts tests/v37/EDITORIAL/colab-pipeline.test.ts`
  - `$env:CARGO_TARGET_DIR="D:\orca库\.shared-target-kw37"; $env:CARGO_BUILD_JOBS="4"; cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli editorial::`
- **02 路（`kw37p2-webgl-scene-motion`）**：
  - `pnpm --filter @kaiwu/live2d-runtime typecheck; pnpm --filter @kaiwu/graphic-engine typecheck`
  - `pnpm exec vitest run tests/v37/EDITORIAL/scene-motion-engine.test.ts tests/v37/EDITORIAL/wallpaper-export.test.ts`
- **03 路（`kw37p2-studio-integration`）**：
  - `pnpm --filter @kaiwu/workbench typecheck; pnpm --filter @kaiwu/workbench build; node scripts/v37/boundaries/check.mjs`

### Tier 1（终局单次超轻联调 · 仅末路合入后跑 1 次，≤ 3 分钟，遇错 Fail-Fast、修错只复测失败项）
共享缓存：`$env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"`、`$env:CARGO_BUILD_JOBS = "4"`，长日志写 `$env:TEMP\kw37p2-logs\*.log` 仅读尾 30 行：

1. **架构、边界与全量 Vitest 单测**：
   ```powershell
   pnpm check:arch; node scripts/v37/boundaries/check.mjs; pnpm exec vitest run tests/v37/EDITORIAL/
   ```
2. **Rust CLI 编译、原子重装与 MCP 19/10 契约检验（含 D07）**：
   ```powershell
   cargo build --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu
   # 原子更新 rust/bin/kaiwu.exe 后：
   cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli editorial::
   $env:KAIWU_STUDIO_BIN = "D:\orca库\开物v3.7\ctrl-kw37\rust\bin\kaiwu.exe"
   cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli --test D07
   ```
3. **单文件离线 HTML 编译与 SHA-256 资产白名单自检**：
   ```powershell
   pnpm build:editorial-html
   ```
4. **真 Chrome Phase 2 全场景 + 跨端 C++ 引擎闭环实拍**：
   ```powershell
   node scripts/v37/render-editorial-gallery.mjs --out-dir "D:\orca库\开物v3.7\build\Kaiwu-v3.7-SceneMotion-P2"
   ```

### Tier 2（发版重门禁 · 默认永久跳过）
- 全仓历史回归与 Release 全量签名打包，仅封板或用户点名时执行。

---

## 2. 3 点高杠杆穿刺与反假绿负测表

| 类别 | 穿刺项 / 负测项 | 硬判标准 |
| :--- | :--- | :--- |
| **真入口穿刺 1（前端交互闭环）** | 双击级 `file://` 打开单文件离线 HTML，在「动态插画·壁纸工坊」实测 WebGL2、遮罩画笔涂抹、画布打操控点与《时序流转》一键转动态 | `backend === 'webgl2'`、`meshTriangleCount >= 2048`；鼠标左右视差互异；涂抹 Wind/Glow 后 `maskNonZeroRatios` 增加且像素变化；打钉后 `activePinCount` 增加；`t=0` vs `t=6` 均值差 `< 1.5/255`；《时序流转》一键转动态前后帧互异 |
| **真入口穿刺 2（跨端 C++ & MCP 闭环）** | ① 将前端导出的 `CppExportBundle` JSON 真实喂给 `kaiwu_motion.exe render-frames`；② 通过原生 `kaiwu.exe` MCP 调用 `kaiwu_scene_motion_render` (`inspect`/`gen-depth`/`wallpaper-dry-run`)；③ 导出 Wallpaper Engine 包并离线重开 `index.html` | ① RX 6800 XT 硬件渲染产出 `p2_cpp_roundtrip.png` (`isHardwareGpu === 1`)；② Rust MCP 完整模式精确 **19** 工具、Legacy 精确 **10** 工具，实调退出 `0`；③ WE `project.json` 合规且离线 `index.html` 零外网自驱互异 |
| **合成反例负测** | ① 界面拖入损坏/全黑深度图；② 损坏非 `8BPS` PSD；③ 强制禁用 WebGL2；④ MCP 传入不存在路径 | ① 显式报错 `INVALID_DEPTH_MAP`；② 抛出 `INVALID_PSD`；③ 顶栏显式显示 `Canvas2D 降级`；④ 返回显式错误码，零静默吞错 |
| **冻结红线核验** | Phase 1 源码/资产零改动 + v3.6 冻结区零差异 + Colab & 桌面零误触 | `git diff 8db4a0a..HEAD -- native/kaiwu-motion-engine assets/v37/editorial/scene-motion docs/specs/changes/kaiwu-v37` 严格为空；未动既有 Colab 会话与用户桌面 |

---

## 3. Master 目审必看实拍清单（三栏诚实口径）
1. `p2_scene_0.00.png`、`p2_scene_1.50.png`、`p2_parallax_left.png`、`p2_parallax_right.png`（确认与 Phase 1 C++ 引擎 100% 同源电影级质感、零割裂贴纸、脸部干净零鬼影）；
2. `p2_mask_paint_after.png` & `p2_puppet_pin.png`（确认画布遮罩画笔热图、操控点 UI 清爽直观易用）；
3. `p2_poster_to_motion.png`（确认舟式美学《时序流转》一键转动态壁纸带真实景深视差与星尘流光！）；
4. `p2_cpp_roundtrip.png`（确认前端导出 JSON 经 C++ 引擎 RX 6800 XT 跨端硬渲一致！）；
5. `p2_fallback.png`（确认 Canvas2D 降级诚实徽标）。
