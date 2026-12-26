# Phase 5A.1 超轻量门禁与 2× 高倍特写反假绿验收清单（`kw37-p5a-fix-flow-geometry`）

Status: Done · 已 2× 高倍特写复审归档 @ b05bd94 · 2026-12-15

## 1. Tier 0（每路合入秒检 ≤ 60s）
共享缓存：`$env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"`、`$env:CARGO_BUILD_JOBS = "4"`：
- **01 路**：`pnpm --filter @kaiwu/live2d-runtime typecheck; pnpm exec vitest run tests/v37/EDITORIAL/skull-headrig-dual.test.ts tests/v37/EDITORIAL/headrig-deformer.test.ts; powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/build.ps1; native/kaiwu-motion-engine/bin/engine_tests.exe`
- **02 路**：`pnpm exec vitest run tests/v37/EDITORIAL/nb3-gflow-split.test.ts tests/v37/EDITORIAL/rig-qa-matrix.test.ts; cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli editorial::`

## 2. Tier 1（两路合齐后单次轻量联调 ≤ 3 分钟）
1. **双端编译、P1 刷新与架构边界全测**：
   - `powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/build.ps1`
   - `powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/verify.ps1 -ProjectPath "D:\orca库\开物v3.7\ctrl-kw37\assets\v37\editorial\scene-motion\cherry-kiss-project.json" -OutDir "D:\orca库\开物v3.7\build\Kaiwu-Motion-Engine-P1"`
   - `pnpm check:arch; node scripts/v37/boundaries/check.mjs; pnpm exec vitest run tests/v37/EDITORIAL/`
   - `cargo build --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu` → 原子更新 `rust/bin/kaiwu.exe` → `cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli editorial::` + `--test d07_cases`（带 `D07_REPO` / `KAIWU_STUDIO_BIN`）
2. **单文件 HTML 编译 + 真 Chrome / RX 6800 XT 全闸实拍与 2× 高倍特写**：
   - `pnpm build:editorial-html`
   - `node scripts/v37/motion/rig-qa-matrix.mjs --standalone "D:\orca库\开物v3.7\build\开物v3.7-平面与Live2D创作工作室.html" --preset silver-frost --record-5ch-mp4 --out-dir "D:\orca库\开物v3.7\build\Kaiwu-v3.7-SkullNB3-P5A\rig-qa-silver"`
   - `node scripts/v37/motion/rig-qa-matrix.mjs --standalone "D:\orca库\开物v3.7\build\开物v3.7-平面与Live2D创作工作室.html" --preset bald-studio --out-dir "D:\orca库\开物v3.7\build\Kaiwu-v3.7-SkullNB3-P5A\rig-qa-bald"`
   - `node scripts/v37/render-editorial-gallery.mjs --phase5a --capture-headrig --standalone "D:\orca库\开物v3.7\build\开物v3.7-平面与Live2D创作工作室.html" --out-dir "D:\orca库\开物v3.7\build\Kaiwu-v3.7-SkullNB3-P5A"`
3. **硬红线复核**：
   - `git diff 0fe4fb5..HEAD -- packages/live2d-runtime/src/physics-spring.ts native/kaiwu-motion-engine/src/physics_spring.hpp "开物v3.7_知识与错题本_种子库.json"` 严格为空；
   - `rig-qa-silver/qa-metrics.json` & `rig-qa-bald/qa-metrics.json` 必须全部满足：`passed === true`、`0.72 <= pitchChinStretchRatio <= 1.18`、`upChinRatio <= 1.06`、`bodyRollBottomGapPx === 0`、`neckSeamCrackPx === 0`、`eyeLineTiltErrorDeg < 1.5`、`0.45 <= farEyeWidthRatio <= 0.72`（`silver` 额外满足 `bangsOverlapBrowRatio > 0.15`）；
   - 双端 MCP 严守 `Full=19 / Legacy=10 / KAIWU_MCP_TOOL_NAMES=10`。

## 3. Master 必审 2× 特写清单（严禁仅看缩略图！）
1. `rig-qa-silver/qa-closeup-2x.png` & `rig-qa-bald/qa-closeup-2x.png`（2× 高倍直审：光滑覆眉刘海零锯齿、透刘海真实叠在刘海上、仰头下巴不再变长鞋拔子、侧脸无粉红月牙、歪头底边 0 黑角！）；
2. `p5a_layered_skull_audit.png` 2× 裁切特写（直审：`04 仰头 30°` 不再变锥子马脸、`12 歪头 22°` 身体底边 0 斜黑角、闭眼与嘴线过渡柔和自然！）；
3. `p5a_headrig_cpp_audit.png` vs `p5a_headrig_web_audit.png`（双端像素一致）；
4. `rig-qa-silver/p5a_live2d_5chapter_showcase.mp4` 60fps 5 章节抽帧核验。
