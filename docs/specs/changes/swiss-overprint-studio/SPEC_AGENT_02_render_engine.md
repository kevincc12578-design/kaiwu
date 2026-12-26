# SPEC AGENT 02 · 高保真瑞士现代主义套印与跨界材质突变渲染内核

- **Worker Branch**: `sw-render-engine`
- **Model & Effort**: `--agent codex --model gpt-6.3-astra --effort high`（复杂核心图形像素算法，显式 high；标准服务档 `service_tier = "default"`、`fast_mode = false`）
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务唯一目标

在 `demos/swiss-overprint-studio/src/renderer.ts` 实现决定本工坊视觉艺术高度的核心 Canvas 2D 确定性渲染内核：
1. 严格 2:3 竖幅取景与自然轻胶片基调（绝不糊滤镜）；
2. **前后遮挡分层**（`behind` 背景/天空软边键控让色块真实藏在主体后、`overprint` 真实油墨套印透出底图摄影质感、`paper-cutout` 刀切暖白纸留白与阶梯角）；
3. **跨色块边界像素级材质突变引擎**（`paper-knockout` 纸白剪影 / `duotone-print` 双色专色版画 / `flat-silhouette` 平涂剪影，支持矩形/圆弧/斜切多边形与 4 类像素特征靶向提取 + 反锯齿边缘平滑 + 孤立噪点抑制，确保原图前景轮廓跨过边界时像素级严丝合缝衔接！）；
4. **精密瑞士几何细线系统**（6 类线/弧/放射/微点，支持虚线与圆点端头）；
5. **程序化哑光暖白棉纸纤维纹 + 轻微专色油墨微颗粒**（确定性无缝贴图缓存）；
6. **现代无衬线英文标题精准字距排版**（支持手动 tracking、多行对齐、两端细线/底线/色块锚标）；
7. **2000×3000 印刷级高清 PNG 导出** + **画布交互命中检测 `hitTestPosterElement`** + **卷帘对比渲染**。

并编写独立核心像素算法单测 `demos/swiss-overprint-studio/tests/renderer.test.ts`。

---

## 2. 文件边界（100% 互斥白名单）

- **必读上下文**：
  - `docs/specs/changes/swiss-overprint-studio/SPEC_00_MASTER_CONTRACT.md`（完整契约，特别是第 3 节与第 4.3 节）
- **独占写入白名单（严禁写入其他任何文件）**：
  - `demos/swiss-overprint-studio/src/renderer.ts`
  - `demos/swiss-overprint-studio/tests/renderer.test.ts`
- **严禁触碰黑名单**：
  - 严禁创建或修改 `src/types.ts`、`src/analyzer.ts`、`src/presets.ts`、`src/ui.ts`、`src/styles.css`、`src/main.ts`、`build.mjs`、`index.html`、`tests/analyzer.test.ts`、`tests/verify-e2e.mjs`；
  - 严禁触碰 `packages/`、`apps/`、`rust/`、`ctrl-kw37/`、`package.json`、`pnpm-lock.yaml`。

> **并发隔离说明**：本分支与 `sw-core-analyzer` 并发执行，开工时本 worktree 尚未合入 `src/types.ts`。在 `src/renderer.ts` 中请用 `import type { ... } from './types.js';` 引用 `SPEC_00` 第 3 节冻结的全部类型，**严禁在 `src/renderer.ts` 中运行时导入 `./types.js` 的值**（把简单的内部 `hexToRgbTuple` / `resolveColor` / `clamp` 写在 `renderer.ts` 私有工具函数里），确保本分支无运行时跨文件依赖、合并后与 `src/types.ts` 100% 零冲突通过严格 TS 检查！

---

## 3. 现状与已实核的依赖锚点

- 根仓库已有 `vitest` (`3.2.7`) 与 `typescript` (`5.9.3`)，`packages/compiler` 下可解析 `esbuild@0.25.12`。
- 浏览器渲染运行于纯原生 HTML5 Canvas 2D API（无需 WebGL 依赖，杜绝驱动/上下文丢失兼容坑，同时离屏缓冲操作在 1000×1500 预览态保持 ≤ 50ms、2000×3000 导出态 ≤ 300ms！）。

---

## 4. 零省略算法契约与视觉质量红线

严格导出 `SPEC_00` 第 4.3 节的全部符号：
- `RenderOptions`, `PixelSurface`
- `computeBoundaryMask(rgba, width, height, zone, bounds): Float32Array`
- `computeBackdropMask(rgba, width, height, key, bounds): Float32Array`
- `renderPosterToCanvas(canvas, sourceImage, doc, options): void`
- `exportPosterPngDataUrl(sourceImage, doc, targetWidth = 2000, targetHeight = 3000): string`
- `hitTestPosterElement(doc, normX, normY): DraggableTarget | null`
- 额外实用导出：`samplePosterSourceHex(sourceImage, doc, normX, normY, sampleSize?): string`（供 UI 吸管工具从原图在海报坐标系下的精确位置读取 `#RRGGBB`，让用户一点枫叶/果枝/蓝天就能拿真实原色做跨界突变或背景键控！）

### 核心算法质量硬要求
1. **`computeBackdropMask`（主体后遮挡键控）**：
   - 在 `bounds` 矩形内逐像素计算与 `key.targetHex` 的感知色距（轻量 OKLab 或加权 RGB/YCbCr 感知距，归一化 0..1）及相对亮度 `lum`；
   - 当 `lum >= key.minLuminance` 且 `dist <= key.tolerance` 时输出接近 `1.0`（允许色块印在该背景像素上），边缘按 `key.softness` 做 smoothstep 柔过渡，并执行 1 次轻量 3×3 盒式软化减少锯齿；若 `key.invert` 为 true 则反转 `1 - m`。
   - 效果保证：在 `alpine-steeple` 中暖橘太阳圆盘稳稳藏在白石尖塔与暗绿秋树背后；在 `ginkgo-eaves` 中青瓷斜块稳稳只印在蓝天背后不盖金檐！
2. **`computeBoundaryMask`（跨界材质突变核心算法 — 决胜细节！）**：
   - 支持 4 种 `targetMode`：
     - `'color'`：计算像素与 `zone.targetHex` 的色相+饱和度+亮度加权感知相似度（偏向捕获同色系高饱和特征，如红枫、红冬青果、金银杏）；
     - `'dark-silhouette'`：捕获低亮度前景轮廓（如枝条、建筑剪影、树影倒影，`score = 1 - lum`）；
     - `'bright-highlight'`：捕获高光细节（如雪脊、白浪、明亮花瓣，`score = lum`）；
     - `'high-chroma'`：捕获高色度鲜艳主体（`score = chroma * (1 - Math.abs(lum - 0.52))`）。
   - 使用 `zone.threshold` 与 `zone.crispness` 构建陡峭可调的 smoothstep 激活函数（高 `crispness` 接近清晰丝网印刷刀口，同时保留 1px 反锯齿抗锯齿边缘！），再做 1 轮极轻量 3×3 中值/孤点过滤，去除单像素麻点保留干净枝叶/轮廓剪影！
   - 若 `zone.invert` 为 true 则取 `1 - mask`。
3. **跨界区域混合渲染（`boundaryZones`）**：
   - 先用 `zone.shape`（`rect` / `circle` / `polygon`）做精确几何裁切；
   - 若 `zone.fillBackdrop` 为 true，在裁切区内用 `backdropInkRole` 铺底（按 `backdropOpacity`）；
   - 按 `effectMode` 逐像素合成至离屏缓冲再绘入主画布：
     - `'paper-knockout'`：将选中的轮廓像素平滑替换成 `silhouetteInkRole`（默认暖白纸色），未选中部分保持底色/实景不变；
     - `'duotone-print'`：在裁切区域内将原图局部对比拉伸后的灰度映射到 `duotoneDarkRole` ↔ `duotoneLightRole` 双色专色版画，并叠加极细腻丝网微粒；
     - `'flat-silhouette'`：选中轮廓替换为干净专色平涂（`silhouetteInkRole`）。
4. **真实油墨套印混合（`overprint`）**：
   - 严禁直接画死板不透明色块盖死照片！
   - 当 `blendMode === 'multiply'`：利用 Canvas `globalCompositeOperation = 'multiply'` 叠加专色（同时当 `textureBleed > 0` 时保留柔和纸色提亮防暗部发黑死黑，还原真实丝网专色半透明油墨质感！）；
   - 支持全部 6 种 `ShapeKind`：`circle`、`semicircle`、`rect`、`sector`（圆心到圆弧闭环扇形）、`polygon`、`step-corner`（可配置 `steps: 2..5` 与 `corner: 'tl'|'tr'|'bl'|'br'` 的精准瑞士阶梯裁切角！）。
5. **精密瑞士几何细线（`lines`）**：
   - 支持 `arc`（带起止角度与 `endDots` 实心圆点端头）、`vertical`、`horizontal`、`diagonal`、`radial-bundle`（从 `(x1,y1)` 向 `(x2,y2)` 方向展开 `rayCount` 根等夹角细射线）、`accent-dot`（实心专色小圆点，支持独立半径 `dotRadius`）；
   - 线宽按 `widthPx * (canvasWidth / 1000)` 比例缩放，保证预览与 2000×3000 导出粗细比例 100% 一致！
6. **程序化哑光暖白棉纸纤维纹 + 油墨颗粒**：
   - 用确定性 Mulberry32 PRNG 在 256×256 离屏 Canvas 生成无缝暖纸微纤维（细短柔和纤维 + 极轻有机斑点）并缓存复用，按 `paper.fiberStrength` 与 `paper.inkGrain` 克制叠印，确保画幅有美术馆版画纸的高级触感，绝不灰暗发脏。
7. **现代无衬线标题排版**：
   - 支持 `text.split('\n')` 多行排版、手动字距 `trackingEm`（逐字 `measureText` + 精确步进，确保跨浏览器和导出 100% 稳定，不依赖不统一的 `ctx.letterSpacing`！）；
   - 支持 `ruleStyle`：
     - `'flank-lines'`：标题左右两侧延伸优雅 1px 细横线至画幅边距；
     - `'underline'`：标题下方精准对齐 1.2px 瑞士墨线；
     - `'accent-block'`：标题左侧配一枚高度匹配字高的专色小矩形色标（复刻 *THE WINDOW WATCH* 左下朱红方块！）。
8. **高清导出**：
   - `exportPosterPngDataUrl(sourceImage, doc, 2000, 3000)` 内部创建离屏 `<canvas width="2000" height="3000">`，强制 `showGuides: false, compareSplit: null` 完整走同一套渲染管线，返回 `canvas.toDataURL('image/png')`。若导出失败或空结果，抛出显式 `[EXPORT_PNG_FAILED]` 错误，绝不静默返回空串。
9. **假 API 熔断条款**：若遇任何 Canvas API 或契约字段疑问，立即 `ask` `ctrl-swiss-overprint`。

---

## 5. 逐步施工步骤

1. 在 `demos/swiss-overprint-studio/src/renderer.ts` 编写纯像素算法模块（`computeBoundaryMask`、`computeBackdropMask`、确定性 PRNG 纹理生成器、内部色距与形状路径生成器），确保纯像素函数在 Node/Vitest 无 DOM 环境下可直接单测。
2. 在 `src/renderer.ts` 实现完整 11 步 `renderPosterToCanvas` 管线、`samplePosterSourceHex`、`hitTestPosterElement` 与 `exportPosterPngDataUrl`。
3. 在 `demos/swiss-overprint-studio/tests/renderer.test.ts` 编写纯像素算法与命中检测单测（不依赖浏览器 DOM）：
   - 测试 1：`computeBoundaryMask` 在合成红果绿叶图上以 `targetMode: 'color', targetHex: '#C02420'` 精确选出红果像素（红果区均值 > 0.75，背景区均值 < 0.15），且开启 `invert: true` 后准确反相；
   - 测试 2：`computeBoundaryMask` 在暗色剪影图上以 `targetMode: 'dark-silhouette'` 精确分离深色树枝与亮背景；
   - 测试 3：`computeBackdropMask` 在上半蓝天+下半深色教堂图上，蓝天像素掩膜 > 0.80，深色尖塔前景像素掩膜 < 0.15（证明太阳圆盘真实藏于主体后！）；
   - 测试 4：`hitTestPosterElement` 对标题、跨界突变区、色块（圆/矩形/阶梯角）的精准命中与空白处返回 `null`。

---

## 6. 严禁事项（Don'ts）

- 严禁修改白名单外任何文件；严禁在本分支创建 `src/types.ts` 副本导致后续合并冲突。
- 严禁使用 `Math.random()` 生成纸纹或噪点（必须用确定性种子保证前后渲染与导出 100% 稳定一致）。
- 严禁给整个画面套统一暖黄/棕褐老旧滤镜。
- 严禁跑全仓重测试、启常驻服务或残留临时文件。

---

## 7. 极轻自检指令（≤ 30 秒）

仅执行以下 2 条命令，退出码均须 `0`（注意 `esbuild` 仅做单文件语法与导出检查，忽略未合入的 `import type`）：
```powershell
node -e "const path=require('path'); const esbuild=require(require.resolve('esbuild',{paths:[path.resolve('packages/compiler')]})); esbuild.buildSync({entryPoints:['demos/swiss-overprint-studio/src/renderer.ts'],bundle:false,write:false,format:'esm',loader:'ts'}); console.log('RENDERER_SYNTAX_OK');"
pnpm exec vitest run demos/swiss-overprint-studio/tests/renderer.test.ts
```

---

## 8. 极简完工回执格式

完成后将仅白名单内 2 个文件干净 `git commit`，向 `ctrl-swiss-overprint` 发送 `worker_done`，回执 ≤ 5 行：
- Commit SHA 与改动文件列表
- 2 条自检命令退出码与单测通过数
- 是否有任何契约风险提示（无则写 `None`）
