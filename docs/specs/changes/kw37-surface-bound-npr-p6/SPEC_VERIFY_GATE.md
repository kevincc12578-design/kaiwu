# Phase 6 超轻量三层门禁与反假绿防换脸验收清单（`kw37-surface-bound-npr-p6`）

Status: Done · Phase 6 工程验收通过 (a62dd0c) · 2026-12-15

---

## 1. Tier 0（每路合入秒检 ≤ 60 秒）
共享缓存：`$env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"`、`$env:CARGO_BUILD_JOBS = "4"`：
- **Wave 1 · 01 路（`kw37p6-ccs-surface-dual`）**：
  - `pnpm --filter @kaiwu/live2d-runtime typecheck; pnpm exec vitest run tests/v37/EDITORIAL/ccs-surface-dual.test.ts tests/v37/EDITORIAL/skull-headrig-dual.test.ts tests/v37/EDITORIAL/headrig-deformer.test.ts`
  - `powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/build.ps1; native/kaiwu-motion-engine/bin/engine_tests.exe`
- **Wave 1 · 02 路（`kw37p6-motion-chain-kernel`）**：
  - `pnpm --filter @kaiwu/live2d-runtime typecheck; pnpm exec vitest run tests/v37/EDITORIAL/motion-chain.test.ts`
- **Wave 2 · 03 路（`kw37p6-studio-antifake-ci`）**：
  - `pnpm --filter @kaiwu/workbench typecheck; pnpm --filter @kaiwu/workbench build; node scripts/v37/boundaries/check.mjs; pnpm exec vitest run tests/v37/EDITORIAL/rig-qa-matrix.test.ts`

---

## 2. Tier 1（终局单次轻量联调 ≤ 3 分钟，遇错 Fail-Fast、修错只复测失败项）
1. **双端编译、P1/MCP/边界/全量 EDITORIAL 回归**：
   ```powershell
   powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/build.ps1
   powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/verify.ps1 `
     -ProjectPath "D:\orca库\开物v3.7\ctrl-kw37\assets\v37\editorial\scene-motion\cherry-kiss-project.json" `
     -OutDir "D:\orca库\开物v3.7\build\Kaiwu-Motion-Engine-P1"
   pnpm check:arch; node scripts/v37/boundaries/check.mjs; pnpm exec vitest run tests/v37/EDITORIAL/
   cargo build --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu
   cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli editorial::
   $env:D07_REPO = "D:\orca库\开物v3.7\ctrl-kw37"; $env:KAIWU_STUDIO_BIN = "D:\orca库\开物v3.7\ctrl-kw37\rust\bin\kaiwu.exe"
   cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli --test d07_cases
   ```
2. **离线单文件 HTML 编译 & Phase 6 真 Chrome + RX 6800 XT 静态裸转头 / 跨画幅 / 运动链全闸实拍**：
   ```powershell
   pnpm build:editorial-html
   node scripts/v37/render-editorial-gallery.mjs --phase6 --standalone "D:\orca库\开物v3.7\build\开物v3.7-平面与Live2D创作工作室.html" --out-dir "D:\orca库\开物v3.7\build\Kaiwu-v3.7-SurfaceNPR-P6"
   ```
3. **硬红线复核**：
   - `git diff 0fe4fb5..HEAD -- packages/live2d-runtime/src/physics-spring.ts native/kaiwu-motion-engine/src/physics_spring.hpp "开物v3.7_知识与错题本_种子库.json"` 严格为空；
   - `Select-String -Path packages/live2d-runtime/src/ccs-surface.ts,native/kaiwu-motion-engine/src/ccs_surface.hpp -Pattern "viewport|aspect|is16|1280|720"` 结果严格为空（内核零视口污染！）；
   - `p6-antifake-report.json` 中 **`G0 / G1 / G2 / G3 / G4` 与 4 项变异攻击全通过**；
   - MCP 严格维持 `19 / 10 / 10`，离线 HTML 外网请求严格 `0`。

---

## 3. Master 必审实拍清单（遵循「先关动效验静态转头」铁律！）
1. **`p6_static_yaw_sweep_2x.png`**（**最高优直审**：纯静态关闭一切物理与呼吸，逐格审 `0° / 10° / 15° / 20° / 25° / 30° / 35°` 2× 特写——确认远眼不再 25° 卡死或硬挤扁、鼻嘴立体自然、脸型不换脸！）；
2. **`p6_cross_aspect_compare.png`**（直审：`1280×720` vs `1279×720` vs `1024×1024` vs `720×1280` 同一动作，后发与远虹膜移动方向 100% 一致！）；
3. **`p6_cyber_web_audit.png` vs `p6_cyber_cpp_audit.png`** & **`cyber-closeup-2x.png`**（双端像素一致 + 零颈缝 + 零底边黑角 + 顶边裙边零露缝！）；
4. **`p6_cyber_5chapter_60fps.mp4`** 独立解码 600 帧 + 抽帧核验（含移出画布平滑停留归中 + 五级主次响应链演出！）。
