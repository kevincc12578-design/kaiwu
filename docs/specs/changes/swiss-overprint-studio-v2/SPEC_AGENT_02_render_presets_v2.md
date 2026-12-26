# SPEC AGENT 02 · v2 双模 Schema、AI 精修渲染与彻底重做版离线瑞士版画引擎

- **Worker Branch**: `sw2-render-presets`
- **Model & Effort**: `--agent codex --model gpt-6.3-astra --effort high`（核心图形渲染与审美算法重构，显式 high；标准服务档 `service_tier = "default"`、`fast_mode = false`）
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务唯一目标

彻底根治 v1 渲染丑点，升级 `src/types.ts`、`src/presets.ts`、`src/renderer.ts` 及其单测：
1. 扩展 `src/types.ts` 支持 v2 双模（`ai-studio` / `local-collage`）、`AiPolishConfig`、`AiGenerationSettings`、`PhotoClipConfig`、`PosterAspectId`（`2:3` & `3:4`）并 100% 保持对 `src/analyzer.ts` 与 `schemaVersion: '1.0.0'` 的向后兼容；
2. 升级 `src/renderer.ts`：
   - **AI 成品精修模式（`ai-studio`）**：高保真渲染 AI 现代主义海报，支持与原实拍底图丝滑卷帘对比、可选暖白博物馆纸框（`frameMargin`）、底部暖白盖字重排带（`footerCoverHeight`，用于干净盖住 AI 原图底字并重排纤细无衬线自定义标题）、可选叠加极细瑞士几何线与轻纸纹、支持精确 `2000×3000 (2:3)` 与 `1800×2400 (3:4)` 无损 PNG 导出；
   - **彻底重做纯离线瑞士版画拼贴模式（`local-collage`）**：**严禁再出现任何硬阈值像素碎渣白斑、锯齿撕裂色块与死板均匀四边框！** 落地非矩形几何大裁切照片（`photoClip`: `arch-portal` / `twin-disc` / `diagonal-split` / `step-frame` / `medallion-oval`）释放大片暖白纸呼吸留白 + 平滑双色丝网版画梯度映射（Smooth Risograph Duotone Split，轮廓 100% 连贯零噪点）+ 清透柔和印刷套印 + 纤细 300/400 Light-Regular 宽字距几何标题！
3. 升级 `src/presets.ts`：
   - `BUILTIN_SAMPLES` 绑定 4 组「原创实拍底图 + 已实审封神 AI 成品图」；
   - 所有默认预设切换为开屏 `studioMode: 'ai-studio'`，同时为 `local-collage` 6 大拓扑与 4 套样片提供脱胎换骨的干净构图（大裁切暖白留白 + 平滑双色丝网版画 + 纤细 400 字重宽字距标题）；
   - 导出 `buildGflowCooperPrompt(doc, settings, analysis)` 生成最适配本机 `gflow` Nano Banana 的高质量 Cooper 现代主义海报提示词（支持无文字纯净版开关、自定义英文标题与细节补充）。

---

## 2. 文件边界（100% 互斥白名单）

- **必读上下文**：
  - `docs/specs/changes/swiss-overprint-studio-v2/SPEC_00_MASTER_CONTRACT.md`
  - 现有只读文件：`demos/swiss-overprint-studio/src/analyzer.ts`（**严禁修改**，必须确保对其 100% 兼容！）
  - 现有待升级文件：`src/types.ts`、`src/presets.ts`、`src/renderer.ts`、`tests/renderer.test.ts`、`tests/analyzer.test.ts`
- **独占写入白名单（严禁写入其他任何文件）**：
  - `demos/swiss-overprint-studio/src/types.ts`
  - `demos/swiss-overprint-studio/src/presets.ts`
  - `demos/swiss-overprint-studio/src/renderer.ts`
  - `demos/swiss-overprint-studio/tests/renderer.test.ts`
  - `demos/swiss-overprint-studio/tests/analyzer.test.ts`
- **严禁触碰黑名单**：
  - 严禁修改 `src/analyzer.ts`、`src/styles.css`、`src/ui.ts`、`src/main.ts`、`build.mjs`、`index.html`、`studio-server.mjs`、`Start-Studio.cmd`、`tests/server.test.ts`、`tests/verify-e2e.mjs`；
  - 严禁触碰 `packages/`、`apps/`、`rust/`、`ctrl-kw37/`、`package.json`、`pnpm-lock.yaml`。

---

## 3. 现状与已实核的依赖锚点

- `src/analyzer.ts`（第 1–2 行）导入：`import { isValidHex, PAPER_PRESETS, SCHEMA_VERSION, type ImageAnalysisResult, type PosterDocument, type TopologyId, type PaperTextureConfig } from './types'` 以及 `import { applyTopologyToDocument } from './presets'`。因此 `src/types.ts` 必须继续导出这些符号且 `SCHEMA_VERSION` 合法兼容 `validatePosterDocument`（接受 `'1.0.0' | '2.0.0'`）。
- 4 张高颜值 AI 成品图与 4 张原创实拍图均已存放在 `demos/swiss-overprint-studio/assets/`（832×1248）。

---

## 4. 零省略算法与接口契约

### 4.1 `src/types.ts`
按 `SPEC_00` 第 3.2 节完整新增导出：
- `StudioMode`, `PosterAspectId`, `GflowModelId`, `GflowAspectId`, `PhotoClipKind`, `PhotoClipConfig`, `AiPolishConfig`, `AiGenerationSettings`, `BridgeStatusResponse`
- `DEFAULT_AI_POLISH: AiPolishConfig`（`aspectId: '2:3', frameMargin: 0, footerCoverHeight: 0, titleOverlayEnabled: false, hairlinesOverlayEnabled: false, extraPaperGrain: 0.12`）
- `DEFAULT_AI_SETTINGS: AiGenerationSettings`（`model: 'nano2', aspect: '3:4', count: 1, noEmbeddedText: false, customNotes: '', customTitleHint: '', projectId: null`）
- `DEFAULT_PHOTO_CLIP: PhotoClipConfig`（`kind: 'arch-portal', inset: 0.045, cutStrength: 0.55, flipX: false`）
- `getExportDimensions(aspectId: PosterAspectId): { width: number; height: number }`（`'2:3' -> { width: 2000, height: 3000 }`, `'3:4' -> { width: 1800, height: 2400 }`）
- `validatePosterDocument` 兼容 `'1.0.0'` 与 `'2.0.0'`，并校验可选的 `studioMode`、`aiPolish`（`frameMargin ∈ [0,0.15]`, `footerCoverHeight ∈ [0,0.28]`）、`photoClip` 合法性。

### 4.2 `src/presets.ts`
- `BUILTIN_SAMPLES` 每项必须附带 `aiAssetKey`：
  - `bridge-maples` → `assetKey: 'bridge-maples'`, `aiAssetKey: 'bridge-maples-ai'`
  - `window-cat` → `assetKey: 'window-cat'`, `aiAssetKey: 'window-cat-ai'`
  - `ginkgo-eaves` → `assetKey: 'ginkgo-eaves'`, `aiAssetKey: 'ginkgo-eaves-ai'`
  - `alpine-steeple` → `assetKey: 'alpine-steeple'`, `aiAssetKey: 'alpine-steeple-ai'`
- `createBuiltinSampleDocument(sampleId)`：
  - 默认 `schemaVersion: '2.0.0'`, `studioMode: 'ai-studio'`, `aiPolish: { ...DEFAULT_AI_POLISH }`；
  - 同时内置彻底美学重设计后的 `photoClip`、`shapes`、`boundaryZones`、`lines`、`title`（供用户切换到 `local-collage` 纯离线模式时立见干净高级效果！）：
    - **禁止再给内置默认配方配置易产生白斑碎渣的 `paper-knockout` 硬阈值区或易撕裂雪山的 `behind` 蓝天硬扣！**
    - 改为使用 `photoClip`（如 `bridge-maples` 用 `'arch-portal'`、`window-cat` 用 `'step-frame'`、`ginkgo-eaves` 用 `'diagonal-split'`、`alpine-steeple` 用 `'twin-disc'`）直接在暖白纸上塑出雕塑感留白 + 干净平滑的双色丝网版画（`effectMode: 'duotone-print'`）跨界区 + 清透低饱和专色叠印（`opacity: 0.42..0.62`, `textureBleed: 0.55..0.75`）+ 优雅纤细的几何细线 + **轻盈纤细标题（`fontWeight: 400`, `trackingEm: 0.20`, `fontSizeNorm: 0.045`）**！
- `applyTopologyToDocument(doc, topologyId, analysis)`：
  - 为 6 大拓扑各自配置协调的 `photoClip`（告别死板四边框！）与平滑双色版画跨界区，并将 `title.fontWeight` 设为 `400`、`title.trackingEm` 设为 `0.20`（纠正 `analyzer.ts` 传入的粗体 `700`）。
- 导出新函数 `buildGflowCooperPrompt(doc: PosterDocument, settings: AiGenerationSettings, analysis?: ImageAnalysisResult | null): string`：
  - 输出完整 6 段 Cooper 中文提示词，且：
    - 当 `settings.noEmbeddedText === true` 时，把【完成印刷与排版】中的标题指令替换为：「在自然形成的暖白纸留白区保持完全纯净空白，不要渲染任何文字、字母或编号，以便后期独立排版。」；
    - 当 `settings.noEmbeddedText === false` 时，精准填入标题 `settings.customTitleHint.trim() || doc.title.text.replace(/\n/g, ' ')`，要求使用「纤细优雅的现代几何无衬线字体（Light/Regular 细体 + 宽字距），与画面边线对齐」；
    - 注入当前提取的专色建议（作为风格参考而非强硬替换原图色彩）以及 `settings.customNotes`（若非空）。
  - 保留旧导出 `generateCooperPrompt(doc, analysis)`（内部委托 `buildGflowCooperPrompt(doc, DEFAULT_AI_SETTINGS, analysis)` 保持兼容）。

### 4.3 `src/renderer.ts`
更新 `RenderOptions` 与 `renderPosterToCanvas` / `exportPosterPngDataUrl`：
```ts
export interface RenderOptions {
  width: number;
  height: number;
  aiArtworkImage?: (CanvasImageSource & { width: number; height: number }) | null;
  showGuides?: boolean;
  selectedTarget?: DraggableTarget | null;
  compareSplit?: number | null;
  pixelRatio?: number;
}
```
1. **当 `(doc.studioMode ?? 'ai-studio') === 'ai-studio'` 且 `options.aiArtworkImage` 存在时（主模式）**：
   - 铺暖白棉纸底色；
   - 按 `aiPolish.frameMargin` 将 `options.aiArtworkImage` 以高质量双三次/平滑抗锯齿（`imageSmoothingQuality = 'high'`）cover 绘制进画框内；
   - 若 `aiPolish.footerCoverHeight > 0`：在画幅底部铺一条高度为 `height * footerCoverHeight` 的暖白纸盖字带（平滑顶边与可选 1px 极细炭墨分割线），用于干净盖掉 AI 底部文字；
   - 若 `aiPolish.hairlinesOverlayEnabled`：在 AI 成品上叠加用户配置的精密几何细线；
   - 若 `aiPolish.extraPaperGrain > 0`：叠加极轻柔的确定性暖白棉纸微纹；
   - 若 `aiPolish.titleOverlayEnabled`（或 `footerCoverHeight > 0 && doc.title.enabled`）：用纤细精确字距（`fontWeight` 默认 400）渲染本地标题；
   - 若 `compareSplit !== null`：左侧 `0..compareSplit` 绘制纯净 `sourceImage`（原实拍底图，按相同画框对齐），中间画 1.5px 瑞士卷帘线与顶部简洁小标签 `ORIGINAL` / `POSTER`。
2. **当 `studioMode === 'local-collage'` 或无 `aiArtworkImage` 时（彻底洗心革面的离线版画模式）**：
   - **步骤 A（非矩形雕塑感裁切）**：先铺满哑光暖白纸底色，再根据 `doc.photoClip`（`arch-portal` / `twin-disc` / `diagonal-split` / `step-frame` / `medallion-oval` / `none`）构造高精度几何裁切路径，将底图摄影和套印层约束在该艺术外轮廓内，使暖白纸与照片自然咬合出 20%–35% 呼吸留白！
   - **步骤 B（平滑双色丝网版画跨界，零像素碎渣！）**：
     - 当 `zone.effectMode === 'duotone-print'`：使用**S 曲线平滑对比度 + 柔和亮度映射到 `duotoneDarkRole ↔ duotoneLightRole` + 极细有机印刷颗粒**，保留原图每一处自然明暗轮廓，**0 锯齿、0 白斑碎渣**；
     - 当用户手动选择 `'paper-knockout'` 或 `'flat-silhouette'` 时：在 `computeBoundaryMask` 后追加 2 次轻量平滑滤波（形态学去碎点 + 高斯近似软化），极大消除单像素麻点，保证干净版画感；
   - **步骤 C（清透专色套印 + 优雅细线 + 纤细 400 标题）**：
     - `multiply` 套印增加柔和纸色缓冲，防止黄/绿/红叠暗部发黑发脏；
     - 标题使用轻盈 `400` 字重 + 宽字距手动排版，支持 `flank-lines` / `underline` / `accent-block`。
3. **`exportPosterPngDataUrl(sourceImage, doc, targetWidth?, targetHeight?, aiArtworkImage?)`**：
   - 当未显式传 `targetWidth/targetHeight` 时，自动调用 `getExportDimensions(doc.aiPolish?.aspectId ?? '2:3')`（`2000×3000` 或 `1800×2400`）；
   - 强制 `showGuides: false, compareSplit: null`，透传 `aiArtworkImage`，输出无损 `data:image/png;base64,...`。

---

## 5. 逐步施工步骤

1. 升级 `demos/swiss-overprint-studio/src/types.ts`（零破坏旧导出 + 全量新增 v2 类型与校验）。
2. 升级 `demos/swiss-overprint-studio/src/presets.ts`（绑定 4 组 AI 成品图 + 全面重做干净离线版画默认配方 + `buildGflowCooperPrompt`）。
3. 升级 `demos/swiss-overprint-studio/src/renderer.ts`（实现 `ai-studio` 精修渲染 + 重做 `local-collage` 非矩形大裁切与平滑双色丝网版画 + 纤细标题排版 + 双比例高清导出）。
4. 更新 `demos/swiss-overprint-studio/tests/analyzer.test.ts` 与 `demos/swiss-overprint-studio/tests/renderer.test.ts`：
   - 验证 `v1.0.0` 与 `v2.0.0` 文档双兼容校验与非法参数负测；
   - 验证 `buildGflowCooperPrompt` 在 `noEmbeddedText: true/false` 与自定义标题/笔记下的精确输出；
   - 验证 `computeBoundaryMask`、`computeBackdropMask`、新增 `buildPhotoClipPath` 几何裁切与平滑双色丝网映射的数学正确性及去碎点平滑度。

---

## 6. 严禁事项（Don'ts）

- 严禁修改 `src/analyzer.ts` 或白名单外任何文件。
- 严禁在默认内置预设中放会产生白色碎渣斑点的硬抠配置或粗黑 `fontWeight: 700` 标题。
- 严禁使用 `Math.random()`。

---

## 7. 极轻自检指令（≤ 30 秒）

```powershell
pnpm exec tsc --noEmit --target ES2022 --module ESNext --moduleResolution bundler --strict --skipLibCheck demos/swiss-overprint-studio/src/renderer.ts demos/swiss-overprint-studio/src/presets.ts demos/swiss-overprint-studio/src/analyzer.ts
pnpm exec vitest run demos/swiss-overprint-studio/tests/analyzer.test.ts demos/swiss-overprint-studio/tests/renderer.test.ts
```

---

## 8. 极简完工回执格式

干净 `git commit` 仅白名单内 5 文件，向 `ctrl-swiss-v2` 发送 `worker_done`（≤ 5 行）：Commit SHA、改动文件、2 条自检退出码与单测通过数、风险提示（无则 `None`）。
