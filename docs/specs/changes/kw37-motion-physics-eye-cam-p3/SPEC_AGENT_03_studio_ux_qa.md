# 施工单 03：工坊摄像头裸眼 3D / 物理惯性 / 眼神追随 / 一键质检表 UI + 单文件离线 HTML 与全量真机实拍（`kw37p3-studio-ux-qa`）

## 1. 任务目标与模型约束
- **唯一目标**：将 Phase 3 的 **摄像头裸眼 3D 头部视差 + `Center` 校准**、**二阶物理惯性档位（关 / 柔和 / 标准 / Q 弹）**、**眼球追随开关** 与 **一键导出 `4×3 质检表 PNG`** 优雅融入开物「动态插画 · 壁纸工坊」UI（保持瑞士网格清爽克制），同步更新边界守卫、单文件离线 HTML 打包校验与 `kaiwu-workbench` Skill，并在真 Chrome 完成全量 Phase 3 实拍验收！
- **执行配置**：`codex` / `gpt-6.3-astra` / `medium` / 标准服务档 `default`（严禁加速）。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、Wave 1 合入后的 `@kaiwu/live2d-runtime`（`physics-spring`, `camera-head-tracker`, `scene-motion-*`）、`apps/workbench/src/v37/editorial/{SceneMotionCanvas.tsx,SceneMotionToolbar.tsx,EditorialStudio.tsx,editorial.css}`、`scripts/v37/{boundaries/check.mjs,build-standalone-editorial-html.mjs,render-editorial-gallery.mjs}`、`skills/kaiwu-workbench/**`
- **独占写入白名单**：
  - `apps/workbench/src/v37/editorial/**`
  - `scripts/v37/boundaries/check.mjs`
  - `scripts/v37/build-standalone-editorial-html.mjs`
  - `scripts/v37/render-editorial-gallery.mjs`
  - `skills/kaiwu-workbench/**`（严格保留 `<!-- kaiwu-version: 3.6.0 -->` / `4360` / `4361` / `kaiwu-mcp` 过 `check:arch`！）
- **严禁触碰**：`native/kaiwu-motion-engine/**`、`packages/**`、`rust/**`、`scripts/v37/colab/**`、`scripts/v37/assets/**`、冻结目录与宿主 `~/.gemini`/`~/.codex`。

## 3. 零省略 UI 与实拍规格

### A. 动态壁纸工坊清爽交互升级（`SceneMotionCanvas.tsx` + `SceneMotionToolbar.tsx` + `EditorialStudio.tsx`）
1. **在 `视差预览` 面板下方新增紧凑「互动与物理」小节**（清晰单行控件，零臃肿）：
   - **裸眼 3D 摄像头**：`开启摄像头视差`（`data-action="toggle-camera"`）+ 运行时显示 `居中校准 Center`（`data-action="camera-center"`）+ 本地隐私小字提示「仅本地处理，零联网」；无摄像头/拒权时界面显式弹出红条 `CAMERA_UNAVAILABLE` 绝不静默假装开启；
   - **二阶物理惯性**：4 档分段按钮（`关闭` / `柔和` / `标准` / `Q 弹` `data-physics="off|soft|standard|bouncy"`），开启后主循环调用 `stage.stepPhysics(dt, targetPointer)`，甩动鼠标急停肉眼立见发丝与桃心弹性余震！
   - **眼球追随**：开关 `眼球追随视线`（`data-action="toggle-gaze"`，当当前工程含 4 层 Eye Kit 时默认开启，自动同步驱动 `eyeKit.followPointer`）；
2. **导出区新增 `导出质检表 PNG`（`data-action="export-audit-sheet"`）**：一键调用 `stage.renderAuditSheetDataUri('all')` 导出 4×3 面部/视线/视差质检接触表！
3. **`EditorialStudio.tsx`**：静态 `?inline` 载入 Wave 0 产出的 4 张 Eye Kit PNG（`eye-sclera.png`, `eye-iris.png`, `eye-upper-lash.png`, `eye-lower-lash.png`）传入 `createCherryKissSceneMotionPreset`。

### B. 边界守卫、单文件封装与真 Chrome Phase 3 全场景实拍
1. **`scripts/v37/boundaries/check.mjs`** & **`scripts/v37/build-standalone-editorial-html.mjs`**：仅追加放行与 SHA-256 严格白名单校验 `assets/v37/editorial/scene-motion/eye-{sclera,iris,upper-lash,lower-lash}.png`，保证 0 外链、0 未登记资产！
2. **`scripts/v37/render-editorial-gallery.mjs`**：在输出目录 `D:\orca库\开物v3.7\build\Kaiwu-v3.7-Motion-P3\` 新增 **6 项 Phase 3 硬核真机实拍**：
   - `p3_gaze_left.png` / `p3_gaze_center.png` / `p3_gaze_right.png`（真 Chrome 实拍 4 层 Eye Kit 眼球追随：断言眼眶内像素哈希三者互异、眼眶外区域差为 0！）；
   - `p3_physics_after_stop.png`（模拟鼠标快速甩动后归零静止 `0.12s`，断言相比 `physics=off` 同帧像素显著不同，真物理余震生效！）；
   - `p3_camera_tracked.png`（通过合成离屏 `<canvas>.captureStream()` 移动肤色光斑注入 `CameraHeadTracker` 验证摄像头头部移动驱动视差与眼神变化 + `Center` 校准归零，并附无摄像头拒权 `CAMERA_UNAVAILABLE` 显式报错负测 `p3_camera_denied.png`！）；
   - `p3_web_audit_sheet.png`（网页一键导出的 4×3 质检表）；
   - `p3_cpp_audit_sheet.png`（调用 Phase 3 重编后的 `kaiwu_motion.exe audit-sheet` 在 RX 6800 XT 上直出的 1600×900 12 格 C++ 质检表！）；
   - `p3_studio_camera_physics.png`（新版工坊界面全景图）。
3. **更新 `skills/kaiwu-workbench/**`**：补全二阶物理惯性、4 层 Eye Kit 提示词与原画无损回填脚本 `restore-part-pixels.py`、`audit-sheet` 质检表和纯本地摄像头视差说明。

## 4. 极轻自检（≤ 30 秒）
1. `pnpm --filter @kaiwu/workbench typecheck; pnpm --filter @kaiwu/workbench build`
2. `node scripts/v37/boundaries/check.mjs`

## 5. 极简完工回执
干净 `git commit` 后向 `ctrl-kw37` 发 ≤ 5 行摘要（commit SHA、变更文件数、Typecheck/Build/Boundaries 退出码）。
