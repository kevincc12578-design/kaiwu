# Phase 4 超轻量三层门禁与反假绿验收清单（`kw37-generative-motion-headrig-p4`）

Status: Done · Tier 0 / Tier 1 全过、陌生双图盲测、双端 12 格表与两支 60fps 视频经 Master 逐项目审 · 2026-12-14

---

## 1. 三层流水线门禁（唯一权威口径）

### Tier 0（随到随检 · 每路合入由 `ctrl-kw37` 秒跑，≤ 60 秒）
共享缓存：`$env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"`、`$env:CARGO_BUILD_JOBS = "4"`，长日志写 `$env:TEMP\kw37p4-logs\*.log` 仅读尾 30 行：
- **01 路（`kw37p4-auto-rig-pipeline`）**：
  - `pnpm exec vitest run tests/v37/EDITORIAL/auto-rig-pipeline.test.ts`
  - `cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli editorial::`
- **02 路（`kw37p4-headrig-webgl-core`）**：
  - `pnpm --filter @kaiwu/live2d-runtime typecheck`
  - `pnpm exec vitest run tests/v37/EDITORIAL/headrig-pendulum.test.ts tests/v37/EDITORIAL/headrig-deformer.test.ts`
- **03 路（`kw37p4-headrig-cpp-core`）**：
  - `powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/build.ps1; native/kaiwu-motion-engine/bin/engine_tests.exe`
- **04 路（`kw37p4-studio-regen-qa`）**：
  - `pnpm --filter @kaiwu/workbench typecheck; pnpm --filter @kaiwu/workbench build; node scripts/v37/boundaries/check.mjs`

### Tier 1（终局单次超轻联调 · 仅末路合入后跑 1 次，≤ 3 分钟，遇错 Fail-Fast、修错只复测失败项）
1. **C++20 引擎编译、实机验证（含既有 CHERRY KISS 与新版 HeadRig）与二进制刷新**：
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
3. **单文件离线 HTML 编译与 SHA-256 资产白名单自检**：
   ```powershell
   pnpm build:editorial-html
   ```
4. **真 Chrome Phase 4 全场景实拍（陌生图自动再生成 + HeadRig 双端 12 格表 + 60fps 演出视频）**：
   ```powershell
   node scripts/v37/render-editorial-gallery.mjs --phase4 --out-dir "D:\orca库\开物v3.7\build\Kaiwu-v3.7-Generative-P4"
   node scripts/v37/motion/capture-headrig.mjs --out-dir "D:\orca库\开物v3.7\build\Kaiwu-v3.7-Generative-P4\headrig-video"
   ```

### Tier 2（发版重门禁 · 默认永久跳过）
- 全仓历史回归与 Release 全量签名打包，仅封板或用户点名时执行。

---

## 2. 3 点高杠杆穿刺与反假绿负测表

| 类别 | 穿刺项 / 负测项 | 硬判标准 |
| :--- | :--- | :--- |
| **真入口穿刺 1（陌生图一键再生成）** | 对 **2 张非 CHERRY KISS 陌生图**（全新二次元人像 + 风景/海报）零手工 P 图执行 `auto-rig-scene.py` → C++ `audit-sheet` → 在真实离线 HTML 导入预览 | 均退出 `0`、产出合法 3.7.4 工程与 `1600×900` 12 格表；人像自动清零五官净区（`faceProtectionMax8 == 0`）且发根反向帧 `0`；导入离线 HTML 零外网零报错！ |
| **真入口穿刺 2（HeadRig 2.5D 双端 + 再次生成换角）** | ① C++20 `headrig-audit-sheet` 与 Chrome WebGL2 同工程 12 格表；② `regenerateHeadRigProject` / `auto-rig-headrig.py` 生成 2 套不同角色并录制 60fps `headrig_two_characters_60fps.mp4` | ① 左右转头双耳遮挡翻转 + 后脑阴影露边、独立左右 Wink 不串扰 `0/255`、口腔内腔外漏 `0/255`、重力耳坠竖直偏差 `< 0.5°` 且双端物理误差 `< 1e-6`；② 两套不同角色同骨架独立解码 480 帧全异！ |
| **合成反例负测** | ① `auto-rig-scene.py` 传入损坏图片；② `auto-rig-headrig.py` 传入含 `https://` 外链纹理传给 C++ 引擎；③ 禁用 WebGL2 打开 HeadRig；④ 模拟无摄像头拒权 | ① 退出非 `0` 显式报 `INVALID_IMAGE`；② C++ 拒绝并返回 `KM_ERR_EXTERNAL_URL`；③ 诚实亮出 `Canvas2D 降级` 徽标；④ 显式弹出 `CAMERA_UNAVAILABLE` 红条，绝不静默假绿！ |

---

## 3. Master 目审必看实拍清单（三栏诚实口径）
1. `p4_stranger_portrait_audit.png` & `p4_stranger_landscape_audit.png`（硬审：2 张全新陌生图零手工 P 图自动生成的动态壁纸 12 格质检表，无脸部脏点、无发根反向断层！）；
2. `p4_headrig_cpp_audit.png` & `p4_headrig_web_audit.png`（硬审：±35° 转头后脑阴影与双耳遮挡、独立左右 Wink、弯月笑、O 口/虎牙大笑/歪嘴邪笑、歪头重力耳坠双端清晰锐利无穿模！）；
3. `headrig_showcase_60fps.mp4` & `headrig_two_characters_60fps.mp4`（硬审：60fps 真实动作流畅度、耳坠重力下垂与甩停摇摆手感、跨角色再生成通用性！）；
4. `p4_studio_headrig.png` & `p4_headrig_regen_variants.png`（硬审：双模式瑞士网格清爽不拥挤、一键再生成角色视觉丰富度）。
