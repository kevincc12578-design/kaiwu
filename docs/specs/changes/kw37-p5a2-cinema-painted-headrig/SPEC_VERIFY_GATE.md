# Phase 5A.2 电影级厚涂 Live2D 验收清单（`kw37-p5a2-cinema-painted-headrig`）

Status: Done · 已 2× 高倍特写复审归档 @ ace1eed · 2026-12-15

## 1. Tier 0（每波合入秒检 ≤ 60s）
- **Wave 1 · 01 路**：`pnpm exec vitest run tests/v37/EDITORIAL/nb3-gflow-split.test.ts` + 核查 `assets/v37/editorial/headrig-cyber/qa/{compare.jpg,rear_hair.png}` 零错位、零破洞、总目录 `<= 4.5 MB`；
- **Wave 2 · 02 路**：`pnpm --filter @kaiwu/live2d-runtime typecheck; pnpm --filter @kaiwu/workbench typecheck; pnpm --filter @kaiwu/workbench build; powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/build.ps1; native/kaiwu-motion-engine/bin/engine_tests.exe`

## 2. Tier 1（终局单次轻量联调 ≤ 3 分钟）
1. `pnpm check:arch; node scripts/v37/boundaries/check.mjs; pnpm exec vitest run tests/v37/EDITORIAL/`
2. `cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli editorial::` + `--test d07_cases`（MCP 严守 `19 / 10 / 10`）
3. `pnpm build:editorial-html`（验证单文件离线 HTML 零外网、零报错）
4. 对 `cyber-rain-live2d` 真机运行 `rig-qa-matrix.mjs --record-5ch-mp4` 与 `render-editorial-gallery.mjs --phase5a`：
   - 硬门禁：`passed === true`、`0.72 <= pitchChinStretchRatio <= 1.18`、`upChinRatio <= 1.06`、`bodyRollBottomGapPx === 0`、`neckSeamCrackPx === 0`、`0.45 <= farEyeWidthRatio <= 0.72`、`eyeLineTiltErrorDeg < 1.5°`、Wink 串扰 `0/255`、Stencil 外漏 `0/255`、双端 12 格 RGB MAD `< 1.0/255`；
   - 受保护文件 `physics-spring.ts`、`physics_spring.hpp`、`开物v3.7_知识与错题本_种子库.json` 差异严格为空！

## 3. Master 必审电影级实拍清单（2× 放大逐像素直审！）
1. `p5a2_studio_cyber_cinema.png`（与用户发来的左侧 CHERRY KISS 截图直接比肩：1280×720 满画幅赛博电影光场、零白底、质感高级！）；
2. `cyber-cinema-qa/qa-closeup-2x.png`（2× 高倍直审：正脸 100% 原画水光嘴唇零塑料黑线、转头 30° 立体发丝绕额零脸后破洞、仰头 23° 圆润露颈、左 Wink 真实厚涂上睫毛弯曲垂落、歪头 22° 高领机甲稳锁底边 0 黑角 + 银耳坠重力摇摆！）；
3. `cyber-cinema-qa/qa-expressions-strip.png` & `cyber-cinema-qa/qa-matrix-5x5.png`（全角度与 AIUEO 柔光厚涂口腔！）；
4. `p5a2_cyber_cpp_audit.png` vs `p5a2_cyber_web_audit.png`（WebGL2 与 C++20 D3D11 电影级双端像素一致！）；
5. `cyber-cinema-qa/p5a_live2d_5chapter_showcase.mp4`（60fps 5 章节独立解码 600 帧 + 抽帧审片！）。
