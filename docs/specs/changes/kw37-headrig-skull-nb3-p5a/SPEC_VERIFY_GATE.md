# Phase 5A 超轻量三层门禁与反假绿验收清单（`kw37-headrig-skull-nb3-p5a`）

Status: Done · 已验收归档 @ 7efa96a · 2026-12-14

---

## 1. 三层流水线门禁（唯一权威口径）

### Tier 0（随到随检 · 每路合入由 `ctrl-kw37` 秒跑，≤ 60 秒）
共享缓存：`$env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"`、`$env:CARGO_BUILD_JOBS = "4"`，长日志写 `$env:TEMP\kw37p5a-verify\tier0-<branch>.log` 只读尾 30 行：
- **01 路（`kw37p5a-skull-headrig-dual`）**：
  - `pnpm --filter @kaiwu/live2d-runtime typecheck; pnpm exec vitest run tests/v37/EDITORIAL/skull-headrig-dual.test.ts tests/v37/EDITORIAL/headrig-deformer.test.ts`
  - `powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/build.ps1; native/kaiwu-motion-engine/bin/engine_tests.exe`
- **02 路（`kw37p5a-physics3-lip-filter`）**：
  - `pnpm --filter @kaiwu/live2d-runtime typecheck; pnpm exec vitest run tests/v37/EDITORIAL/physics3-lip-filter.test.ts tests/v37/EDITORIAL/camera-tracker.test.ts`
- **03 路（`kw37p5a-nb3-split-nano3-mcp`）**：
  - `pnpm exec vitest run tests/v37/EDITORIAL/nb3-gflow-split.test.ts tests/v37/EDITORIAL/auto-rig-pipeline.test.ts`
  - `cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli editorial::`
- **04 路（`kw37p5a-studio-rigqa-skill`）**：
  - `pnpm --filter @kaiwu/workbench typecheck; pnpm --filter @kaiwu/workbench build; node scripts/v37/boundaries/check.mjs; pnpm exec vitest run tests/v37/EDITORIAL/rig-qa-matrix.test.ts`

### Tier 1（终局单次超轻联调 · 仅末路合入后跑 1 次，≤ 3 分钟，遇错 Fail-Fast、修错只复测失败项）
1. **C++20 引擎编译、实机校验与 P1 交付包刷新**：
   ```powershell
   powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/build.ps1
   powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/verify.ps1 `
     -ProjectPath "D:\orca库\开物v3.7\ctrl-kw37\assets\v37\editorial\scene-motion\cherry-kiss-project.json" `
     -OutDir "D:\orca库\开物v3.7\build\Kaiwu-Motion-Engine-P1"
   ```
2. **架构、边界、全量 Vitest & Rust MCP 19/10/10（含 `d07_cases` 隔离验收）**：
   ```powershell
   pnpm check:arch; node scripts/v37/boundaries/check.mjs; pnpm exec vitest run tests/v37/EDITORIAL/
   cargo build --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu
   # 原子更新 rust/bin/kaiwu.exe 后：
   cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli editorial::
   $env:D07_REPO = "D:\orca库\开物v3.7\ctrl-kw37"; $env:KAIWU_STUDIO_BIN = "D:\orca库\开物v3.7\ctrl-kw37\rust\bin\kaiwu.exe"
   cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli --test d07_cases
   ```
3. **单文件离线 HTML 编译与 0 外链自检**：
   ```powershell
   pnpm build:editorial-html
   ```
4. **真 Chrome + RX 6800 XT Phase 5A 全场景实拍、5×5 Rig QA 矩阵与 5 章节对比视频**：
   ```powershell
   node scripts/v37/render-editorial-gallery.mjs --phase5a --out-dir "D:\orca库\开物v3.7\build\Kaiwu-v3.7-SkullNB3-P5A"
   node scripts/v37/motion/rig-qa-matrix.mjs --preset silver-frost --record-5ch-mp4 --out-dir "D:\orca库\开物v3.7\build\Kaiwu-v3.7-SkullNB3-P5A\rig-qa-silver"
   node scripts/v37/motion/rig-qa-matrix.mjs --preset bald-studio --out-dir "D:\orca库\开物v3.7\build\Kaiwu-v3.7-SkullNB3-P5A\rig-qa-bald"
   node scripts/v37/motion/capture-headrig.mjs --out-dir "D:\orca库\开物v3.7\build\Kaiwu-v3.7-SkullNB3-P5A\headrig-video"
   ```

### Tier 2（发版重门禁 · 默认永久跳过）
- 全仓历史回归、Release 全量打包与在线实费全量生图回归，仅封板或用户显式点名时跑。

---

## 2. 3 点高杠杆穿刺与反假绿负测表

| 类别 | 穿刺项 / 负测项 | 硬判标准 |
| :--- | :--- | :--- |
| **真入口穿刺 1（双端 SkullSurface + 5×5 量化矩阵）** | 对 `bald-studio` 与 `silver-frost`（带透刘海）分别跑真 Chrome 5×5 `rig-qa-matrix.mjs` + C++20 `headrig-audit-sheet` + 60fps `capture-headrig.mjs` | `neckSeamCrackPx === 0`、15° `0.45 <= farEyeWidthRatio <= 0.72`、35° 后脑阴影环 `<= 28/720`、Wink 对侧串扰 `0/255`、Stencil 外漏 `0/255`、单文件离线 HTML 零外网零报错！ |
| **真入口穿刺 2（NB3 4 轮拆件 + SIFT + 可 Seek Physics3 + FFT 口型）** | ① `nb3-gflow-split.py --gflow-stub` 全链路产出 16 层 + SIFT 误差 `< 1.5px` + `rear_hair.png`；② MCP `kaiwu_scene_motion_render(action="nb3-split", dryRun=true)` 与 `provider="gflow-nano3"` 实调；③ 240Hz 随机 Seek 误差 `< 1e-6` & 合成 5 元音 WAV 准确辨识 A/I/U/E/O | ① 16 层全画布 PNG 与 `manifest.json` 合法；② MCP 严格 `19 / 10 / 10`；③ 擦音 5500Hz 显著压低 `openY`、`VoiceGrant` 过期/撤销仍硬拒绝！ |
| **合成反例负测** | ① 合成后发破洞图传入 `nb3-gflow-split.py`；② 合成头颈 4px 断层传入 `rig-qa-metrics.mjs`；③ 故意损图传入 `nb3-gflow-split.py`；④ 核验 `git diff 26b8572..HEAD -- packages/live2d-runtime/src/physics-spring.ts` | ① 硬退出非 0 并报 `REAR_HAIR_GAP_BLOCKED`；② 检出 `neckSeamCrackPx > 0` 且 `passed: false`；③ 报 `INVALID_IMAGE`；④ `physics-spring.ts` 与 `physics_spring.hpp` **差异严格为空（保护已 0 误差壁纸物理！）**！ |

---

## 3. Master 目审必看实拍清单（三栏诚实口径）
1. `rig-qa-bald/qa-matrix-5x5.png` & `rig-qa-silver/qa-matrix-5x5.png`（硬审：Phase 4 极侧转后脑阴影偏宽、耳朵外偏、半闭眼睫毛锯齿是否全部根治；`silver-frost` 透刘海 68% 眉 / 28% 上睫毛 / 额头投影是否通透自然！）；
2. `rig-qa-silver/p5a_live2d_5chapter_showcase.mp4` & `p5a_layered_skull_audit.png`（硬审：5 章节 60fps 演出对照视频与 `layeredPack` 真实手绘拆层贴图直通 `SkullSurface` 蒙皮后的肩颈衣领固定、刘海绕额、贴缘弯曲睫毛与 AIUEO 六口型！）；
3. `rig-qa-silver/qa-expressions-strip.png` & `p5a_headrig_cpp_audit.png` vs `p5a_headrig_web_audit.png`（硬审：AIUEO 六口型等宽唇线、双端像素一致性与零颈缝！）；
4. `headrig-video/headrig_showcase_60fps.mp4` & `headrig_two_characters_60fps.mp4`（硬审：60fps 真实转头与级联发丝/重力耳坠动态观感！）；
5. `p5a_studio_headrig_skull.png` & `nb3-stub-qa/rear_hair.png`（硬审：新版工坊交互清爽克制、4 格后发破洞质检卡清晰准确）。
