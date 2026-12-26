# 施工单 04：离线工坊「双模式 × 一键再生成」UI + 陌生图盲测 + 60fps HeadRig 实录验收（`kw37p4-studio-regen-qa`）

## 1. 任务唯一目标与模型约束
- **唯一目标**：将「再次生成（Re-generation）」能力与 **HeadRig 2.5D 活头模** 优雅融入开物单文件离线工作室（严守瑞士网格清爽克制），同步更新边界守卫、离线 HTML 打包与 `kaiwu-workbench` Skill，并落地 **`capture-headrig.mjs` 60fps 实录验证**与 **2 张非 CHERRY KISS 陌生图端到端再生成盲测实拍**！
- **执行配置**：`codex` / `gpt-6.3-astra` / `medium` / 标准服务档 `default`（严禁加速）。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、Wave 1 合入后的 `@kaiwu/live2d-runtime`（`headrig-*`）与 `scripts/v37/motion/{auto-rig-scene.py,auto-rig-headrig.py}`、`apps/workbench/src/v37/editorial/{EditorialStudio.tsx,SceneMotionCanvas.tsx,SceneMotionToolbar.tsx,editorial.css}`、`scripts/v37/{boundaries/check.mjs,build-standalone-editorial-html.mjs,render-editorial-gallery.mjs}`、`skills/kaiwu-workbench/**`
- **独占写入白名单**：
  - `apps/workbench/src/v37/editorial/**`
  - `scripts/v37/boundaries/check.mjs`
  - `scripts/v37/build-standalone-editorial-html.mjs`
  - `scripts/v37/render-editorial-gallery.mjs`
  - `scripts/v37/motion/capture-headrig.mjs`（新建）
  - `skills/kaiwu-workbench/**`（严格保留 `<!-- kaiwu-version: 3.6.0 -->` / `4360` / `4361` / `kaiwu-mcp` 过 `check:arch`！）
- **严禁触碰**：`packages/**`、`native/**`、`rust/**`、`scripts/v37/motion/{auto-rig-scene.py,auto-rig-headrig.py,capture-spring.mjs,measure-crown.py}`、`开物v3.7_知识与错题本_种子库.json`、冻结目录与宿主 `~/.gemini`/`~/.codex`。

## 3. 零省略 UI、交互与实拍规格

### A. 离线工坊「双模式 × 再生成」清爽交互升级
1. **`EditorialStudio.tsx`**：在「动态插画 · 壁纸工坊」主舞台顶部栏增加清晰双子模式切换胶囊（瑞士网格 1px 细线风格，绝不堆叠杂乱表单）：
   - `氛围壁纸（深度视差）`（`data-motion-mode="scene-motion"`）：保留全部既有 CHERRY KISS、遮罩画笔、操控点、4 档物理惯性、摄像头裸眼 3D 与 16 套母版一键转壁纸能力；升级「导入主原画单图」时**本地自动估算带五官净区与顶边发根衰减的智能 4 通道遮罩**，并新增「**导入自动生成工程 JSON/ZIP**」（`data-action="import-scene-project"`）无缝打开 `auto-rig-scene.py` 产出的任意陌生图工程！
   - `活头模 2.5D（HeadRig 再生成）`（`data-motion-mode="headrig"`）：挂载全新 `HeadRigCanvas.tsx` + `HeadRigToolbar.tsx`！
2. **`HeadRigCanvas.tsx` & `HeadRigToolbar.tsx`**：
   - **实时互动驱动**：鼠标移动直接驱动 `±35°` 球面转头 + 视线追随 + 重力单摆耳坠；支持接入已有零外链本地摄像头追踪器（`createCameraHeadTracker`，附 `Center` 校准与拒权红条 `CAMERA_UNAVAILABLE`）；
   - **表情快捷条 & 核心参数**：一键切换 `默认 / 虎牙笑 / 左 Wink / 右 Wink / 歪嘴邪笑 / 惊讶 O / 委屈撇嘴 / 弯月笑`，并提供紧凑滑块调节 `angleX/Y/Z`、`eyeL/ROpen`、`mouthOpen/Form/Skew`；
   - **核心「再次生成新角色」面板（`data-section="headrig-regen"`）**：
     - 3 套一键风格基底（`光头标杆 Bald` / `银蓝冷系 Silver` / `樱桃甜系 Cherry`）；
     - 醒目按钮 **`再次生成随机新角色`**（`data-action="regenerate-character"`，换种子实时重生成全套肤色/瞳色/瞳型/耳饰/虎牙/发型！）+ 快捷样式开关（`光头 / 短发 / 双侧发`、`圆瞳 / 心瞳 / 星瞳 / 猫瞳`、`虎牙`、`耳饰`）；
     - 支持「**导入外部 HeadRig 工程 JSON**」（无缝打开 `auto-rig-headrig.py` 从任意外部立绘/提示词生成的新角色！）；
   - **离线导出区**：`导出 12 格质检表 PNG`、`导出独立动态 HTML`（零外网双击可玩！）、`导出 C++ 引擎工程 ZIP`。

### B. 60fps HeadRig 实录对比 & 陌生图端到端盲测验收
1. **`scripts/v37/motion/capture-headrig.mjs`**：
   - 在真 Chrome WebGL2 上以确定性 60fps 帧步进录制 `8.0s / 480 帧` HeadRig 完整能力演出视频（涵盖 ±35° 转头露后脑阴影与双耳遮挡反转 → 仰俯 → 独立左右 Wink → 弯月大笑 → O口/虎牙大笑/歪嘴邪笑 → 歪头急停耳坠重力单摆），输出 H.264 MP4（`headrig_showcase_60fps.mp4`）与 2×1 双角色同动作对比视频（`headrig_two_characters_60fps.mp4`，展示 `bald-studio` vs 一键再生成的全新角色同套骨骼完美通用！）；
2. **扩展 `scripts/v37/render-editorial-gallery.mjs`**（新增 `--phase4` 开关，输出至 `D:\orca库\开物v3.7\build\Kaiwu-v3.7-Generative-P4\`）：
   - **陌生图端到端盲测 1 & 2**：对 Wave 0 准备的 2 张非 CHERRY KISS 全新陌生图（`D:\orca库\开物v3.7\build\Kaiwu-v3.7-Generative-P4\stranger-inputs\stranger_portrait_cyber.png` 与 `stranger_landscape_shrine.png`）零手工 P 图跑 `auto-rig-scene.py`（优先 `--provider offline-local` 保证零网确定性回归，或按需支持 `--provider gflow-nano-pro`）→ C++ `audit-sheet` → 在真实离线 HTML 中导入渲染并截屏验证（`p4_stranger_portrait_audit.png`、`p4_stranger_landscape_audit.png`、`p4_stranger_loaded_in_studio.png`）；
   - **HeadRig 2.5D 双端验证**：生成 C++ 与 Chrome 双端 12 格 `p4_headrig_cpp_audit.png` & `p4_headrig_web_audit.png`、再生成 2 个不同角色的对比截图 `p4_headrig_regen_variants.png`、工坊 UI 全景图 `p4_studio_headrig.png`，并验证零外网请求、零页面/控制台报错、零溢出！
3. **更新 `skills/kaiwu-workbench/**`**：记录 `auto-generate` / `headrig-generate` / `headrig-audit` 再生成 SOP 与陌生图盲测验收规范（严守 `check:arch` 全部 3.6.0 锚点！）。

## 4. 极轻自检（≤ 30 秒）
1. `pnpm --filter @kaiwu/workbench typecheck; pnpm --filter @kaiwu/workbench build`
2. `node scripts/v37/boundaries/check.mjs`

## 5. 极简完工回执
干净 `git commit` 后向 `ctrl-kw37` 发 ≤ 5 行摘要（commit SHA、变更文件数、Typecheck/Build/Boundaries 退出码）。
