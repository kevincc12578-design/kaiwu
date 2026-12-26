# 施工单 03：工作室 WebGL2 高颜值 Live2D 舞台集成 + PSD/单图直导 + 单文件 HTML 与实拍验收（`kw37v5-studio-upgrade` · Wave 2）

## 1. 任务目标与模型约束
- **唯一目标**：将 `LayerCanvasStage`、`EditorialStudio` 与单文件离线 HTML 封装器全面升级为支持 **WebGL2 高清厚涂原画 Live2D 舞台**、**拖入 `.psd` 多层或普通高清二次元单图一键自动绑骨动起来**、**真实 WebGL2 60fps WebM 视频录制与动态离线 HTML 导出**，并同步重拍全套验证图与升级双端 Skill！
- **执行配置**：`codex` / `gpt-6.3-astra` / `medium` / 标准服务档 `default`。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`apps/workbench/src/v37/editorial/{EditorialStudio.tsx,LayerCanvasStage.tsx,LayerInspectorPanel.tsx,editorial.css}`、`scripts/v37/{build-standalone-editorial-html.mjs,render-editorial-gallery.mjs}`、`skills/kaiwu-workbench/**`
- **独占写入白名单**：
  - `apps/workbench/src/v37/editorial/EditorialStudio.tsx`
  - `apps/workbench/src/v37/editorial/LayerCanvasStage.tsx`
  - `apps/workbench/src/v37/editorial/LayerInspectorPanel.tsx`
  - `apps/workbench/src/v37/editorial/editorial.css`
  - `scripts/v37/build-standalone-editorial-html.mjs`
  - `scripts/v37/render-editorial-gallery.mjs`
  - `skills/kaiwu-workbench/SKILL.md`
  - `skills/kaiwu-workbench/references/editorial-poster-sop.md`
  - `skills/kaiwu-workbench/references/cli-and-rules.md`
- **严禁触碰**：`packages/**`、`rust/**`、`scripts/v37/colab/**`、`tests/v37/D07/**`、冻结目录。

## 3. 核心升级要求

### A. Live2D 舞台升级为真 WebGL2 高清原画画布（`LayerCanvasStage.tsx` & `EditorialStudio.tsx`）
1. 当文档处于 `family === 'live2d'` 或用户为任意角色海报开启 Live2D 动效时：
   - 舞台中央使用 **`<canvas>` 挂载 `mountWebGLLive2DStage`**（叠加轻量 SVG/DOM 图层边框用于直选拖拽文字/贴纸/背景层，实现「WebGL2 高清厚涂网格实时 60fps 变形 + 其余平面构成图层照样可拖拽改字」的无缝混合编辑！）；
   - 右上角诚实显示当前实时渲染引擎徽标（绿色 **`WebGL2 · 2880 三角面`** 或琥珀色 **`Canvas2D 降级`** + 实时帧耗时 ms，绝不静默伪装）；
   - 鼠标在画布上移动时实时驱动 `ParamParallaxX / Y` 与微弱视线跟随，60fps 丝滑响应；
   - 底部控制条保留并强化：播放/暂停、时间轴 `0.00s..7.13s`、表情预设（`甜蜜偏执循环` / `含泪闭眼` / `偏执心瞳` / `露虎牙微张`）、实时参数滑块（`呼吸` / `歪头 X` / `仰俯 Y` / `双眼开合` / `嘴型露牙` / `发丝摆幅` / `心光`）；
   - 「导出 WebM」直接从 WebGL2 主画布 `canvas.captureStream(60)` 录制真实 60fps 高清厚涂 Live2D 动画视频；「导出离线动态 HTML」输出包含 `buildWebGLLive2DRuntimeScript` 的零外链单文件 HTML（双击直接 WebGL2 自动播动！）。
2. **「导入 `.psd` 多层 / 任意二次元单图秒变 Live2D」一键入口**：
   - 在 Live2D 舞台右栏顶部新增醒目拖放区：**「拖入 .psd 多层立绘（兼容 See-Through / PS）或普通二次元单图」**；
   - 选入 `.psd` 时调用 `parsePsdBuffer` → `psdToLive2DMeshLayers`，立刻列出解析出的全部图层与自动识别的骨骼角色（用户可在右栏下拉微调任意图层的 `deformPreset` 与 `swayAmplitude`！）并实时在 WebGL2 动起来；
   - 选入普通 PNG/JPG/WebP 单图时自动去背并调用 `singleImageToLive2DMeshLayers`，1 秒获得呼吸+歪头+发丝飘动效果！

### B. 单文件 HTML 冷开优化与实拍脚本校准
1. 在 `EditorialStudio.tsx` 与 `build-standalone-editorial-html.mjs` 中，对 16 套母版左栏缩略图实行 `requestIdleCallback` / 分帧懒渲染（首帧优先渲染当前激活母版，压低冷开首帧时间）；
2. 更新 `scripts/v37/render-editorial-gallery.mjs`：
   - 严格遵循 `SPEC_00` 第 5 节分级口径：将冷开时间写入报告 `advisory` 栏（不因 450~600ms 误触发硬失败 exit 1），硬阻断仅针对报错/外网/溢出/WebGL2 失效/像素无变化；
   - 重拍高颜值厚涂版 `live_0.14.png`、`live_2.85.png`、`live_5.70.png`、`studio_live.png`、`cherry-kiss.webm`（核验 `telemetry.backend === 'webgl2'` 且 `meshTriangleCount >= 2000` 且三帧 SHA-256 两两互异！）；
   - 新增真机穿刺实拍 **`studio_psd_import.png`**：在 `file://` 单文件 HTML 中真实上传 Wave 0 产出（或脚本校验用）的真实多层 `.psd`，断言解析出分层图层并渲染出 WebGL2 画面零报错！
   - 重拍 **`ark-branch-bird.png`** 验证枯枝内孔白洞清零！
3. 更新 `skills/kaiwu-workbench/{SKILL.md,references/editorial-poster-sop.md,references/cli-and-rules.md}`（**严守 `check:arch` 全部锚点：`<!-- kaiwu-version: 3.6.0 -->`、`4360`、`4361`、`kaiwu-mcp`**），完整记录 Colab `See-Through` 拆层命令、`kaiwu_live2d_decompose` 工具与 WebGL2 `.psd` 导入流程。

## 4. 极轻自检（≤ 30 秒）
1. `pnpm --filter @kaiwu/workbench typecheck`
2. `pnpm check:arch`
3. `node --check scripts/v37/build-standalone-editorial-html.mjs`
