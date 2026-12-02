# 开物 v3.6 空间流体与动效旗舰 SOP

`v34-defined-aurora` 的单三角形多幕流体是 Stage 0 的历史实证。`flagship-veltrix-revenue` 与 `flagship-talmo-studio` 用于核对同契约 React 源码与离线 HTML 的双轨行为、签名和五态截图。

## 1. 从画幅、契约和真实视窗开始

- 有参考站时做 1440 / 768 / 390 实测，记录首屏切口、中段媒介转换、滚动章节边界、交互抽屉与移动端真实排版。给每个 DOM 与空间构件分配稳定的 `data-eu-id`，为 `DOM_SYNCED_3D` 记录投影 Proxy、预算级别、回退与减弱动效约定。
- 全页使用一个固定在底部的 WebGL2 画布与 Context。画布用 `position: fixed; inset: 0; z-index: 0; pointer-events: none`，内容层用 `position: relative; z-index: 2`。流体、半调或装置幕打开透明视窗，其余段用实色遮盖底层。收起抽屉和弹窗用 `[hidden]`，保持 DOM 文本可读。
- 每帧读取视窗和 `[data-eu-3d-proxy]` 边界，将归一化的 `vec4(x0, y0, x1, y1)` 交给同一 Context。把 CSS 像素矩形 `JSON.stringify([x, y, width, height])` 写到 `data-3d-projected-rect`，由 `S3D-03` 实测对齐和遮挡。Defined Aurora 的高精度复刻目标是 `<= 0.001px`，策略阈值以生效 policy 为准。

## 2. 声明单 WebGL2 预算

| 舞台 | 适用场景 | 实现与核验 |
| --- | --- | --- |
| Stage 0 `shader_single_pass` | 连续流体、光束、点阵、可由像素着色器表达的多幕空间 | 复用 `@kaiwu/single-pass-webgl2-stage`。用 `[-1, -1, 3, -1, -1, 3]` 全屏大三角形目标实现每帧 1 draw call / 1 triangle。初始化配置 Buffer、Texture 和程序，渲染循环只更新 uniform 和绘制。 |
| Stage 1 `instanced_mesh` | 必须使用真正网格的展陈、重复结构与装置 | 在同一 Context 合批实例，缓存缓冲区和纹理。实测 draw call、三角形、未释放资源增长和 DOM 对齐，反复挂载卸载后回读资源计数。 |

从 `packages/core-contracts/policies/kaiwu-policies.json` 的 `spatialBudgetsByTier` 读取当前策略。`standard_v36` 的 Stage 0 / 1 上限为 4 / 32 draw calls，`flagship_strict_v36` 为 4 / 24。两档三角形上限均为 150,000，未回收资源增量为 0，隐藏须停绘。`@kaiwu/theme-engine`、`@kaiwu/layout-engine` 和 registry 元数据在 React 与离线 HTML 两轨复用，保持编译器模板无关。

- `document.hidden`、画布隐藏或视窗宽度为 0 时停止 `rAF`。释放时清理 GPU 资源和监听器。
- `webglcontextlost` 时 `preventDefault()`，与 `html[data-low-gpu="true"]` 共用降级路径。目标在 `<20ms` 隐藏画布，显示 `[data-kaiwu-fallback]` SVG 并上报 `data-webgl-active-contexts="0"`。
- `prefers-reduced-motion: reduce` 或 `html[data-reduced-motion="true"]` 时仅绘制一帧构图，同时停 CSS 动画。用两次实拍证实逐像素静帧。滚动章节进度按 `clamp((scrollRatio - start) / (end - start), 0, 1)` 单调推进，各 `data-scroll-chapter` 到底时达 `1.000`。

## 3. 复用动效与矢量资源

- **`@kaiwu/exact-glyph-reel`** 在两轨复用。启动前以 `document.createRange()` 量取单字 `(x, y, w, h)`，按祖先缩放修正坐标。原字在文档流中保持 `display: inline`，滚动位临时 `visibility: hidden`。覆盖字槽使用共享 `rAF` 与 2D `translateY`，伪元素承载滚动数字。结束卸载覆盖层并恢复原字，核查 `dW / dH / dX / dY <= 0.05px`。
- **`@kaiwu/industrial-kinetic-loaders`** 提供 18 种工业加载构型及参数声明。复用注册组件的矢量动效与减弱动效状态，通过 slider 极值和实际截图验证。随宿主状态保持真实 DOM 标签与可辨的静态状态。
- 案例画幅用原创几何与光学内联 SVG，例如芯片、晶圆、轨道。矢量人物用高反差半调点阵，标识可用 5×5 点阵图标与响应式 `viewBox` 字标。内联 WOFF2 与 `data:image/svg+xml` favicon 让交付文件零外网，实机记录请求与控制台。
- 开放 EU 的 CSS 经审计后放进 `@layer patch-eu` 与 `@scope … to ([data-eu-mutable="LOCKED"])`，用三断点验证锁区几何与实际样式。锁区漂移回滚到上一通过修订。

## 4. 隔离证伪和五态审图

在 `D:\orca库\开物v3.6` 执行以下命令。

```powershell
pnpm verify:template <projectId> --shots-dir <截图目录>
pnpm verify:gate
pnpm verify:gate:mcp
pnpm workbench
```

Chromium 可用 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指向本机可执行文件。控制域检查 `http://127.0.0.1:4360/api/v1/health`，预览检查 `http://127.0.0.1:4361/preview/<projectId>`。自动化起独立动态端口。

逐张核对 `1440_default`、`1440_interactive`、`1440_alt_theme`、`768_tablet`、`390_mobile`。查看首屏比例、半调溶解和幕间衔接、Proxy 对齐、可实际打开和关闭的抽屉/弹窗，以及移动端滚动和读字。空间项目另取 Low GPU 的矢量降级与 reduced-motion 定格证据。核对 `visual-report.json` 的截图哈希、`artifactHash`、`visualContractHash` 和离线验签后再签收。
