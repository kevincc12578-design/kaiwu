# 施工单 04：统一导出 × 工坊 HeadRig 质感交互 × 5×5 Rig QA 自动化视觉闭环与 Skill 沉淀（`kw37p5a-studio-rigqa-skill`）

## 1. 任务唯一目标与模型约束
- **唯一目标**：在 Wave 1 三路合入后，① 统一 `packages/live2d-runtime/src/index.ts` 导出；② 升级离线工作室 `HeadRigCanvas.tsx` & `HeadRigToolbar.tsx` 接入 `SkullSurface` 透刘海控制、AIUEO 六口型测试条、One-Euro 防抖摄像头预览与 Physics3 级联发丝摆动；③ 落地 `scripts/v37/motion/{rig-qa-matrix.mjs,rig-qa-metrics.mjs}` 自动化渲染 `5×5 Yaw×Pitch` 矩阵与 6 项硬几何量化指标（含头颈断裂反例拦截！）；④ 刷新离线单文件 HTML、边界守卫与双端 `kaiwu-workbench` Skill（新建 `references/live2d-nb3-skull-sop.md`）！
- **执行配置**：`codex` / `gpt-6.3-astra` / `medium` / 标准服务档 `default`（严禁加速）。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、Wave 1 合入后的 `packages/live2d-runtime/src/{skull-surface.ts,headrig-*.ts,physics3-chains.ts,one-euro-filter.ts,lip-sync-formant.ts}`、`apps/workbench/src/v37/editorial/{HeadRigCanvas.tsx,HeadRigToolbar.tsx,EditorialStudio.tsx,editorial.css}`、`scripts/v37/{boundaries/check.mjs,build-standalone-editorial-html.mjs,render-editorial-gallery.mjs,motion/capture-headrig.mjs}`、`skills/kaiwu-workbench/**`
- **独占写入白名单**：
  - `packages/live2d-runtime/src/index.ts`（保留全部既有导出，追加导出 `skull-surface`、`physics3-chains`、`one-euro-filter`、`lip-sync-formant`）
  - `apps/workbench/src/v37/editorial/{HeadRigCanvas.tsx,HeadRigToolbar.tsx,EditorialStudio.tsx,editorial.css}`
  - `scripts/v37/boundaries/check.mjs`
  - `scripts/v37/build-standalone-editorial-html.mjs`
  - `scripts/v37/render-editorial-gallery.mjs`
  - `scripts/v37/motion/rig-qa-matrix.mjs`（新建）
  - `scripts/v37/motion/rig-qa-metrics.mjs`（新建）
  - `scripts/v37/motion/capture-headrig.mjs`
  - `tests/v37/EDITORIAL/rig-qa-matrix.test.ts`（新建）
  - `skills/kaiwu-workbench/SKILL.md` & `skills/kaiwu-workbench/references/live2d-nb3-skull-sop.md`（新建，严守 `<!-- kaiwu-version: 3.6.0 -->` / `4360` / `4361` / `kaiwu-mcp` 过 `check:arch`！）
- **严禁触碰**：`packages/live2d-runtime/src/{physics-spring.ts,scene-motion-*.ts,headrig-*.ts,skull-surface.ts,physics3-chains.ts,one-euro-filter.ts,lip-sync*.ts}`、`native/**`、`rust/**`、`scripts/v37/motion/{nb3-gflow-split.py,sift-register-qa.py,auto-rig-*.py,capture-spring.mjs,measure-crown.py}`、`开物v3.7_知识与错题本_种子库.json`、冻结目录与宿主 `~/.gemini`/`~/.codex`。

## 3. 零省略实现规格

### A. 离线工坊 HeadRig 2.5D 清爽升级（瑞士网格 1px 克制风格）
1. **`HeadRigToolbar.tsx` & `HeadRigCanvas.tsx`**：
   - 在 `02 表情与姿态` 下新增紧凑单行 **AIUEO 六口型测试条**（`闭 / A / I / U / E / O`，`data-vowel="REST|A|I|U|E|O"`），点击立即联动 `mouthOpen / mouthForm / mouthFunnel / mouthPucker` 并在舞台实时可见等宽唇线与 Stencil 裁切内腔！
   - 在 `01 再次生成新角色` 新增 2 枚清爽开关：`透刘海眉睫`（开关 `translucentBrowAlpha/translucentLashAlpha/bangsShadowOpacity`，非光头发型生效）与 `6DoF 身体联动`（联动 `bodyAngleX/Y/Z` 与 `Physics3` 级联发丝微摆！）；
   - `HeadRigCanvas.tsx` 实时交互循环同步步进 `createSeekablePhysics3Solver` 驱动短发/双侧发与耳坠果冻微摆，并在开启本地摄像头时自动受益于 `OneEuroFilter` 零抖动体验！

### B. `scripts/v37/motion/rig-qa-metrics.mjs` & `rig-qa-matrix.mjs`（5×5 自动化视觉量化闭环）
1. **`rig-qa-metrics.mjs`**（纯逻辑模块，供 Vitest 与 CLI 共用）：
   - 给定 `HeadRigProjectV1` 与渲染像素/几何采样，精确计算 6 项客观几何指标：
     1. `farEyeWidthRatio`（15° 转头时远侧眼相对正面眼宽比，硬门禁 `0.45 <= r <= 0.72`）；
     2. `nearEyeWidthRatio`（15° 转头时近侧眼宽比）；
     3. `jawShiftRatio`（15° 转头下颌尖水平偏移占比）；
     4. `pitchChinStretchRatio`（+23° 仰头与 -23° 低头下颌纵向纵深变化比）；
     5. `eyeLineTiltErrorDeg`（零侧倾 `angleZ=0` 时双眼水平线倾斜误差，硬门禁 `< 1.5°`）；
     6. `neckSeamCrackPx`（下颌与颈影/脖颈连接带透明裂隙像素计数，硬门禁 `=== 0`！）；
   - 提供合成反例校验函数：故意把颈部下移制造 `4px` 裂隙时，必须检出 `neckSeamCrackPx > 0` 并返回 `passed: false`！
2. **`rig-qa-matrix.mjs`**：
   - CLI：`node scripts/v37/motion/rig-qa-matrix.mjs --preset <bald-studio|silver-frost|cherry-vamp> [--project <json>] --out-dir <dir> [--record-5ch-mp4]`；
   - 启动真 Chrome + WebGL2 打开离线工作室（`0` 外网请求、`0` console/pageerror），自动渲染并输出：
     - `qa-matrix-5x5.png`（`Yaw ∈ {-30,-15,0,+15,+30}` × `Pitch ∈ {-23,-12,0,+12,+23}`，25 格带清晰坐标标头）；
     - `qa-expressions-strip.png`（Neutral / Turn ±15° / Pitch ±23° / Wink L/R / Smile / AIUEO 六口型）；
     - `qa-metrics.json`（含上述 6 项指标与硬阈值判定）；
     - 当传入 `--record-5ch-mp4` 时，录制并经 `ffmpeg` 合成 60fps 5 章节演出演示视频 `p5a_live2d_5chapter_showcase.mp4`（`01 左右转头 ±15°/±30°` → `02 抬头低头 +29°/-30° 颌挂颈影` → `03 眼神追随与贴缘弯曲眨眼` → `04 AIUEO 等宽六口型` → `05 三轴联动：刘海绕额/侧发随脸/衣领留肩`）！
3. **工坊导入真实 NB3 拆层包**：`HeadRigToolbar.tsx` 的「导入外部 HeadRig 工程 JSON」同步兼容载入含 `layeredPack`（`3.7.6-nb3-pack`）的真实手绘立绘工程，在工坊实时体验厚涂原画级 `SkullSurface` 颅面转头与 AIUEO 六口型！
4. **更新 `scripts/v37/render-editorial-gallery.mjs`**（支持 `--phase5a` 输出至 `D:\orca库\开物v3.7\build\Kaiwu-v3.7-SkullNB3-P5A\`）：同步生成双端新版 `p5a_headrig_cpp_audit.png`、`p5a_headrig_web_audit.png`、`p5a_layered_skull_audit.png`（真实拆层贴图蒙皮 12 格表）、`p5a_studio_headrig_skull.png`（展示 `silver-frost` 透刘海 68% 眉 / 28% 睫毛 / 额头投影 + AIUEO 条！），并重跑 `capture-headrig.mjs` 刷新 60fps 双角色视频！
5. **更新 `skills/kaiwu-workbench/**`**：新增 `references/live2d-nb3-skull-sop.md` 沉淀颅面 2.5D（含真实 NB3 拆层贴图直通蒙皮）、0 积分 4 轮 NB3 拆件 + SIFT 配准 + `nano3` 迁移、可 Seek Physics3、FFT 口型与 5×5 + 5 章节 Rig QA 闭环规范，在 `SKILL.md` 增加 1 行入口（保留全部 `3.6.0` 架构锚点！）。

## 4. 极轻自检（≤ 30 秒）
1. `pnpm --filter @kaiwu/workbench typecheck; pnpm --filter @kaiwu/workbench build; node scripts/v37/boundaries/check.mjs`
2. `pnpm exec vitest run tests/v37/EDITORIAL/rig-qa-matrix.test.ts`

## 5. 极简完工回执
干净 `git commit` 后向 `ctrl-kw37` 发 ≤ 5 行摘要（commit SHA、变更文件数、Typecheck/Build/Boundaries/Vitest 退出码）。
