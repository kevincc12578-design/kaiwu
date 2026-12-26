# 施工单 01：可编辑多图层文档内核与 24 枚平面构成原语（`kw37v4-layer-kernel`）

## 1. 任务目标与模型约束
- **唯一目标**：在 `@kaiwu/graphic-engine/editorial` 中建立零外网、强类型、全图层可独立编辑的文档内核 `EditorialLayerDocV2`、24 枚工业级平面构成原语（含真实 `mix-blend-mode`、文字填充图形剪影、路径弯曲文字、Win95 弹窗瀑布、莫比乌斯环、波普射线等）以及无损 SVG/离线 HTML 编译器与安全审计器，并 100% 兼容 v1 API。
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`packages/graphic-engine/src/editorial/{schema.ts,primitives.ts,render.ts,templates.ts,matting.ts}`
- **独占写入白名单**：
  - `packages/graphic-engine/src/editorial/doc-schema.ts`（新建）
  - `packages/graphic-engine/src/editorial/blend-primitives.ts`（新建）
  - `packages/graphic-engine/src/editorial/doc-renderer.ts`（新建）
  - `packages/graphic-engine/src/editorial/index-v2.ts`（新建）
  - `packages/graphic-engine/src/editorial.ts`
  - `packages/graphic-engine/package.json`
  - `tests/v37/EDITORIAL/doc-kernel.test.ts`（新建）
- **严禁触碰**：`packages/graphic-engine/src/editorial/packs/**`、`packages/graphic-engine/src/editorial/{style-dna.ts,style-composer.ts}`、`packages/live2d-runtime/**`、`apps/workbench/**`、`rust/**`、`scripts/**`。

## 3. 现状与精确代码锚点
- `packages/graphic-engine/src/editorial.ts:1-5` 已导出 v1 全部接口；
- `packages/graphic-engine/src/editorial/primitives.ts:1-287` 已有确定性伪随机 `mulberry32`、XML 转义 `escapeXml`、基础 `AstrolabeDial` / `HalftoneMatrix` / `GlassCardOverlay`；
- `packages/graphic-engine/src/editorial/matting.ts` 已提供 `inspectRgbaAlpha` / `autoMatteRgba` / `autoMattePngDataUri`。

## 4. 零省略契约与假 API 熔断条款
- 严格实现 `SPEC_00` 第 3.1 节全部类型（`BlendMode`、`TemplateFamily`、`EditorialPackTemplateId`、`LayerKind`、`LayerTransform`、`LayerOutlineEffect`、`EditorialLayerNodeV2`、`EditorialLayerDocV2`）与第 4 节内核导出。
- **`index-v2.ts` 注册表钩子**：为避免与 Wave 1 并行分支 `02/03/04` 冲突，`index-v2.ts` 提供 `registerEditorialPack(entries: EditorialPackEntry[])` 与 `getRegisteredPacks()`（在 `02/03/04` 合入后由 `ctrl-kw37` 或 `index-v2.ts` 接入 3 行静态 import 注册，保证本分支独立可编译通过！）。
- **假 API 熔断**：若 `@kaiwu/graphic-engine` 现有 `tsconfig.json` 或依赖缺失所需 API，立即 `ask` 总管，严禁强塞第三方 npm 包或伪造实现。

## 5. 逐步施工步骤
1. **Step 1 (`doc-schema.ts`)**：定义全量类型、5 种画幅尺寸常量 `DOC_V2_DIMENSIONS`（含 `21:9` 宽银幕 `1680×720` 用于 Live2D 原片比例与长联画幅支持）、合法性校验函数 `auditEditorialDocV2(doc)`（核验外链=0、每个图层 ID 唯一、transform 数值有限且合理、blendMode 合法、至少 1 个未隐藏图层）。
2. **Step 2 (`blend-primitives.ts`)**：实现全部 24 种 `LayerKind` 的确定性纯净 SVG 渲染器（每个图层包在 `<g data-layer-id="..." data-layer-kind="..." data-eu-role="..." data-locked="..." style="mix-blend-mode:${layer.blendMode};opacity:${layer.opacity}" transform="...">` 中，方便画布直选与鼠标交互！），重点攻坚：
   - `astrolabe-dial`：支持标准星盘与**怀表表冠+粗罗马刻度盘**（搭配 `blendMode: 'difference'` 即可实现章章晴子原画“黑白斜分底上自动反相”效果！）；
   - `clipped-text-silhouette`：用真实 `<clipPath>` 将飞鸟/蝴蝶/圆盘/心形等矢量剪影填满密集排布的诗句文字；
   - `path-ring-text`：用 `<textPath href="#ringPath_...">` 实现《拾贝》双环圆周弯曲文字；
   - `subject-image`：支持 `outline` 克莱因蓝/纯白实心轮廓偏移描边（利用 SVG `<feMorphology operator="dilate">` + `<feFlood>` + `<feComposite>` 实时生成任意透明主体的清晰锐利色边，**不写死单个图形，换任何透明图都自动长出克莱因蓝或纯白描边！**）；
   - `win95-cascade`：程序化绘制可调数量、错位步长、标题栏文案与弹窗提示语的经典 Windows 95 报错窗口瀑布；
   - `wave-landscape` & `mountain-silhouette`：程序化像素拉丝波浪山水与锋利黑白雪山剪影；
   - `mobius-ribbon` & `pop-rays` & `palace-wave-motif` & `orbit-stars` & `vinyl-disc` & `glass-player-card` & `glitch-bands`：全参数矢量渲染，支持改文案、色板、密度与种子。
3. **Step 3 (`doc-renderer.ts`)**：实现 `renderEditorialDocSvg(doc)` 与 `renderEditorialDocHtml(doc, opts)`（支持离线下钻单页预览、极性一键切换与 SVG/PNG 导出；若 `doc.live2d` 启用则输出内联 Live2D 驱动脚本容器锚点）。
4. **Step 4 (`editorial.ts` & `doc-kernel.test.ts`)**：在不破坏任何 v1 导出的前提下透出全部 v2 符号；编写 `doc-kernel.test.ts` 覆盖：24 种 `LayerKind` 零报错渲染、`difference` 混合模式输出断言、`<clipPath>` 文字填充剪影断言、`<feMorphology>` 轮廓描边断言、图层坐标/显隐/顺序变更导致确定性 SVG 变化断言、非法外链与越界 transform 负测拦错断言。

## 6. 严禁事项
- 严禁修改 v1 `schema.ts`/`render.ts` 破坏已有测试；严禁引入外部网络 URL 或 CDN 字体；严禁跑全仓构建或重回归。

## 7. 极轻自检（≤ 30 秒）
1. `pnpm --filter @kaiwu/graphic-engine typecheck`
2. `pnpm exec vitest run tests/v37/EDITORIAL/doc-kernel.test.ts tests/v37/EDITORIAL/engine.test.ts`

## 8. 完工回执
干净 commit 后以 ≤ 5 行摘要汇报 `ctrl-kw37`。
