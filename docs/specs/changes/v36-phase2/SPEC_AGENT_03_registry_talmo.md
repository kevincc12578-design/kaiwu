# SPEC_AGENT_03_registry_talmo — 6 大旗舰高价值原语反哺、Veltrix 零漂移重接与 Talmo 双轨旗舰精雕

> **施工分支**：`p2-registry-talmo`（Sub-wave B 并发三路之一，基于已合入 `#1` 的 `ctrl-v36-phase2` 分支，此时 `@kaiwu/theme-engine`、`@kaiwu/layout-engine`、`ShellMetaSchema`、`RenderBudgetTierSchema` 已在 workspace 生效）  
> **执行代理**：Antigravity（前端视觉美学 + 旗舰组件精雕主场）  
> **上位契约**：[SPEC_00_MASTER_CONTRACT.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-phase2/SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务目标与背景

这是 Phase 2 最核心的“资产复利 + 双旗舰审美标杆”交付件，完成以下 5 大任务：
1. **接入独立引擎包并建立脱壳重写机制**：`packages/registry/package.json` 声明依赖 `@kaiwu/theme-engine` 与 `@kaiwu/layout-engine`；将 `internal/theme-engine.ts`、`internal/layout-engine.ts` 瘦身为基于两独立包的薄适配器；升级 `packages/registry/src/index.ts` 的 `getComponentSourceFiles()`，使其自动递归收集跨组件依赖并内联拷贝 `engines/{theme,layout}-engine.ts` 且将所有 `'@kaiwu/theme-engine'` / `'@kaiwu/layout-engine'` import 改写为精确 POSIX 相对路径（确保脱壳导出工程零 `@kaiwu/*` 运行时依赖！）。
2. **反哺 6 大高价值旗舰原语入 `@kaiwu/registry`**（全部过 `ComponentManifestSchema`、min/default/max 极值、390px 零溢出、0 外链、0 禁用兜底文案）：
   - `@kaiwu/exact-glyph-reel`（源自 `v34-defined-aurora`）
   - `@kaiwu/segmented-arc-gauge`（抽炼自 Veltrix）
   - `@kaiwu/rounded-stacked-bars`（抽炼自 Veltrix）
   - `@kaiwu/dependency-gantt-board`（抽炼自 Talmo）
   - `@kaiwu/industrial-kinetic-loaders`（源自 `flagship-kinetic-loaders-18`）
   - `@kaiwu/single-pass-webgl2-stage`（单活跃 WebGL2 预算分级 Stage 0 / Stage 1 舞台）
3. **Veltrix 旗舰零漂移重接**：让 `@kaiwu/veltrix-revenue-dashboard` 真实消费独立 `@kaiwu/theme-engine`、`@kaiwu/layout-engine`、`@kaiwu/segmented-arc-gauge`、`@kaiwu/rounded-stacked-bars`，声明 `shellMeta`，**保持所有 17 个 `data-eu-id`、2 个 `LOCKED` 锁区与像素布局/对比度/DOM ID 100% 零回归**！
4. **打造第 2 套结构迥异 `v36-dual` 旗舰 `@kaiwu/talmo-studio-workspace` 与契约升级**：以建筑工作室纸张极简美学（Light `#F4F3EF/#FFFFFF/#121212/#1F8A5B` & Dark `#0E0F11/#16181C/#F4F4EF/#34D399` + 4 套工作室色板）像素级复刻并升格 `flagship-talmo-studio`，复用同一套 `@kaiwu/theme-engine`、`@kaiwu/layout-engine` 与 `@kaiwu/dependency-gantt-board`，升级 `apps/workbench/templates/v34/flagship-talmo-studio/contract.json`（**绝对禁止触碰 `template.html`！**）。
5. **导出泛化壳层样式注册表**（`SHELL_STYLE_BUNDLES`、`SELF_CONTAINED_SHELL_IDS`、`getShellStyleBundle`），彻底支撑 `@kaiwu/compiler` 消灭一切模板硬编码特判，并同步更新 `packages/registry/tests/registry.test.ts`（20 枚组件全绿）。

## 2. 独占写白名单（越界 1 行即判违规）

- **允许新建与修改**：
  - `packages/registry/**`
  - `apps/workbench/templates/v34/flagship-talmo-studio/contract.json`
- **绝对禁止触碰**：
  - **`apps/workbench/templates/v34/flagship-talmo-studio/template.html`**（只读历史基准，严禁改动哪怕 1 字节！）
  - `apps/workbench/templates/v34/flagship-veltrix-revenue/**`
  - `apps/workbench/templates/v34/manifest.json`（由 Agent 04 独占更新）
  - `packages/theme-engine/**`、`packages/layout-engine/**`、`packages/core-contracts/**`、`packages/kernel/**`、`packages/compiler/**`、`packages/domains/**`、`packages/verifier/**`、`scripts/**`、`tests/**`、根 `package.json`
  - 任何只读旧仓

---

## 3. 详细技术与视觉美学规格（零省略）

### 3.1 `packages/registry` 接入双独立引擎与脱壳导出重写

1. **`packages/registry/package.json`**：
   - 在 `dependencies` 中加入 `"@kaiwu/layout-engine": "workspace:*"` 与 `"@kaiwu/theme-engine": "workspace:*"`（`version` 同步为 `"3.6.0-phase2"`）。
2. **薄适配重构 `packages/registry/src/internal/theme-engine.ts` & `layout-engine.ts`**：
   - `internal/theme-engine.ts`：保留 `VeltrixPaletteId`、`VeltrixThemeMode`、`VELTRIX_COLOR_PROPERTIES`、`VELTRIX_PALETTE_ORDER`、`VELTRIX_PALETTES`、`VELTRIX_THEME_MODES`、`VELTRIX_LIGHT_EMBER_OVERRIDES` 数据定义，将 `VELTRIX_THEME_CONFIG: ThemeConfig<VeltrixPaletteId>` 交给 `import { buildThemeCss, applyDocumentThemeState, isThemeMode } from '@kaiwu/theme-engine'` 执行！`buildVeltrixThemeCss()` 直接返回 `buildThemeCss(VELTRIX_THEME_CONFIG)`（验证输出仍含 `@layer tokens`、`@property --vx-hero-from`、`html[data-palette="ember"]`、`html[data-theme="light"]`、复合覆盖与减动效双守卫，零 `!important`），`applyDocumentTheme` 直接委托 `applyDocumentThemeState`。
   - `internal/layout-engine.ts`：保留 `VELTRIX_LAYOUT_OPTIONS`、`isVeltrixLayoutId`，其余 `FlipPlaybackOptions`、`cancelFlipAnimations`、`captureChildRects`、`playFlipFromRects` 直接包装/re-export `@kaiwu/layout-engine`（其中 Veltrix 调用 `playFlipFromRects` 时显式传入 `easingCssVar: '--vx-ease'`）。
3. **升级 `packages/registry/src/index.ts` 的 `getComponentSourceFiles()`**：
   - 保持对 `components/<slug>/**/*.{ts,tsx,css}`、`shared/hooks.ts`、`shared/webgl-singleton.ts`、`internal/*.ts` 的收集；
   - **新增跨组件依赖递归收集**：不仅遍历 `manifest.registryDependencies`，还扫描源码中 `from '../<other-slug>/...'` 相对引用，递归将对应 `components/<other-slug>/**/*.{ts,tsx,css}` 收入 `fileMap`（同样保留 `manifest.ts` 给 `registry.test.ts`，`compiler/scaffold.ts` 会在导出工程阶段自动剔除 `manifest.ts`）；
   - **新增独立引擎内联与 import 重写**：
     - 扫描所有已收集文件（含 `components/*`、`internal/*`、`shared/*`）中匹配 `/(from\s+['"])(@kaiwu\/(?:theme-engine|layout-engine))(['"])/g` 的导入；
     - 若检测到 `@kaiwu/theme-engine`，读取 `path.resolve(srcDir, '../../theme-engine/src/index.ts')` 存入 `fileMap.set('engines/theme-engine.ts', content)`；
     - 若检测到 `@kaiwu/layout-engine`，读取 `path.resolve(srcDir, '../../layout-engine/src/index.ts')` 存入 `fileMap.set('engines/layout-engine.ts', content)`；
     - 对 `fileMap` 中每个文件（除 `manifest.ts` 外，或包含全部 `.ts`/`.tsx`），使用 `path.posix.relative(path.posix.dirname(filePath), 'engines/theme-engine.js')`（不以 `.` 开头时补 `./`）将 `'@kaiwu/theme-engine'` 与 `'@kaiwu/layout-engine'` 改写为精确相对路径！
     - 验证：当导出 `veltrix-revenue-dashboard` 或 `talmo-studio-workspace` 的文件清单时，除 `manifest.ts`（会被 scaffold 过滤）外，**任意 `.ts/.tsx` 文件中出现 `from '@kaiwu/` 的次数必须严格为 `0`**！

### 3.2 泛化壳层样式元数据注册表（`packages/registry/src/runtime.ts`）

- 严格按照 `SPEC_00_MASTER_CONTRACT.md` §2.5 导出：
  - `ShellStyleBundle` 接口
  - `SHELL_STYLE_BUNDLES: Readonly<Record<string, string>>`（注册 `'@kaiwu/veltrix-revenue-dashboard': VELTRIX_STYLES_CSS` 与 `'@kaiwu/talmo-studio-workspace': TALMO_STYLES_CSS`）
  - `SELF_CONTAINED_SHELL_IDS: ReadonlySet<string>`（由 `REGISTRY_MANIFESTS.filter(m => m.shellMeta?.selfContained).map(m => m.id)` 动态构建）
  - `getShellStyleBundle(idOrSlug: string): ShellStyleBundle | undefined`（合并 `manifest.shellMeta` 与 `SHELL_STYLE_BUNDLES[manifest.id]`）
- 同时更新 `veltrixRevenueDashboardManifest` 补充 `shellMeta`：
  ```ts
  shellMeta: {
    selfContained: true,
    styleId: 'kaiwu-veltrix-styles',
    styleFilename: 'veltrix.css',
    layered: true,
    htmlLang: 'en',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'ember', 'data-layout': 'classic' },
  }
  ```

### 3.3 反哺 6 大高价值旗舰原语（精确参考对应源码，严禁简陋占位符！）

> **必读参考文件**（Agent 03 动手前请只读核对细节，严禁修改原模板）：
> - `apps/workbench/templates/v34/v34-defined-aurora/template.html`（行 314-321、3628-3751，`Exact-Glyph-Rect` 精确字形滚轮）
> - `packages/registry/src/components/veltrix-revenue-dashboard/VeltrixCharts.tsx`（分段弧与圆角堆叠柱）
> - `apps/workbench/templates/v34/flagship-talmo-studio/template.html`（甘特排程、贝塞尔依赖、57 条建筑项目排程、视觉质感与双模色板）
> - `apps/workbench/templates/v34/flagship-kinetic-loaders-18/template.html`（18 款工业 SVG 加载器几何与数学时钟）

1. **`@kaiwu/exact-glyph-reel`**（`packages/registry/src/components/exact-glyph-reel/{index.tsx,manifest.ts}`）：
   - **类别**：`primitives`，`spatialTier: '2D'`，所有 `tokensRequired` 以 `--kw-` 开头且在两套 Recipe 中均存在；
   - **核心算法（源自 Aurora `Exact-Glyph-Rect`）**：
     - 渲染数字/度量字符串（如 `$148,400`、`99.4%`、`2026`），对每个数字位建立固定字形容器（`data-kaiwu-glyph-reel="true"`）；
     - 挂载后利用 `document.createRange()` 测量静态基线字形与滚轮目标字形的精确 `DOMRect`，将基线写入 `data-glyph-baseline-rect` JSON，计算并应用 `scaleX` / `scaleY` 补偿与亚像素对齐偏移，确保切换与落定后 `dW / dH / dX / dY <= 0.05px`；
     - 滚轮视觉轨使用 CSS `span::before` 伪元素（通过 `data-next-glyph` 或 CSS 变量传值）与单共享 `requestAnimationFrame` 时钟驱动，**槽内仅保留 1 个真实文本节点**（绝不克隆多余 `<span>0</span>..<span>9</span>` 污染文本节点树或屏幕阅读器！）；
     - 双重减动效守卫（`reducedMotion` prop + `matchMedia('(prefers-reduced-motion: reduce)')` + `html[data-reduced-motion="true"]`）：开启时立即 0ms 落定目标数字，不启 rAF；
     - Controls 支持：`value`（或 `presetValue` select）、`fontSizePx`（range 24..72）、`durationMs`（range 180..900）、`tabularMono`（boolean）；提供交互触发按钮供实时滚转演示（390px 下 0 溢出）。

2. **`@kaiwu/segmented-arc-gauge`**（`packages/registry/src/components/segmented-arc-gauge/{index.tsx,manifest.ts}`）：
   - **类别**：`primitives`，`spatialTier: '2D'`；
   - 自 `VeltrixCharts.tsx` 的 `PipelineArcChart` 抽炼而成，纯 React + SVG（零第三方图表库）：
     - Props 支持自定义 `segments: ReadonlyArray<{ label: string; share: number; color?: string; strokeVar?: string }>`、`totalLabel`、`centerValue`、`activeIndex`、`onActiveIndexChange`、`compact`、`embedded`（`embedded: true` 时仅输出 Veltrix 原卡片内部 DOM 结构并透传原 `className`/IDs 保证 Veltrix 像素 0 漂移；默认 `embedded: false` 作为独立可展示卡片消费 `--kw-*` tokens）；
     - 支持 hover/focus/click 分段高亮与键盘方向键切换，高对比度读数清晰；
     - 重构 `packages/registry/src/components/veltrix-revenue-dashboard/VeltrixCharts.tsx` 直接引入并渲染 `SegmentedArcGauge`，`veltrixRevenueDashboardManifest.registryDependencies` 加入 `'@kaiwu/segmented-arc-gauge'`。

3. **`@kaiwu/rounded-stacked-bars`**（`packages/registry/src/components/rounded-stacked-bars/{index.tsx,manifest.ts}`）：
   - **类别**：`primitives`，`spatialTier: '2D'`；
   - 自 `VeltrixCharts.tsx` 的 `RevenueMixChart` 抽炼而成，纯 React + SVG + `ResizeObserver` 精准浮层 Tooltip：
     - Props 支持 `columns`、`seriesLabels`、`valueFormatter`、`highlightIndex`、`embedded`（透传原 Veltrix 容器/Tooltip 类名与结构保证零漂移）；
     - 独立渲染态消费 `--kw-*` tokens，390px 下自动缩放不溢出；
     - 重构 `VeltrixCharts.tsx` 直接消费 `RoundedStackedBars`，`veltrixRevenueDashboardManifest.registryDependencies` 加入 `'@kaiwu/rounded-stacked-bars'`。

4. **`@kaiwu/dependency-gantt-board`**（`packages/registry/src/components/dependency-gantt-board/{index.tsx,manifest.ts}`）：
   - **类别**：`shell-patterns`，`spatialTier: '2D'`；
   - 自 `flagship-talmo-studio` 抽炼而成的通用多成员甘特排程与 SVG 依赖图引擎（同时导出纯 TS 排程计算模块 `gantt-engine.ts` 以便单测）：
     - 08:00–19:00 时间轴（`480..1140`, `daySpan = 660`, 步进 `quarter = 15` 分钟）；
     - 贪心多子泳道防重叠排布（同成员重叠任务自动分配子行）；
     - SVG 贝塞尔依赖连线层（`viewBox="0 0 1000 <height>"`，`vectorEffect="non-scaling-stroke"`，平滑三次贝塞尔曲线 + 终点小圆锚点）；
     - 祖先 + 后代双向 BFS 依赖链路高亮（hover/focus/select 任意任务立即高亮全链路并淡化非相关项）；
     - 级联拖拽与键盘无障碍操作（`ArrowLeft` / `ArrowRight` 精确 ±15m 调整时间，受上游依赖完成时间与工作时段上下界约束，必要时级联推移下游并记录快照入 Undo/Redo 栈，支持 Ctrl+Z / 撤销按钮一键回退）；
     - 支持 `embedded` 模式供 `@kaiwu/talmo-studio-workspace` 直接消费并透传 `euId` / 样式钩子；独立模式消费 `--kw-*` tokens，390px 下切为紧凑议程/可滚轨且 `scrollWidth <= clientWidth`（外层不溢出页面！）。

5. **`@kaiwu/industrial-kinetic-loaders`**（`packages/registry/src/components/industrial-kinetic-loaders/{index.tsx,manifest.ts}`）：
   - **类别**：`primitives`，`spatialTier: '2D'`；
   - 源自 `flagship-kinetic-loaders-18/template.html`：
     - 完整还原 **3 组 × 6 款 = 18 款** `viewBox="0 0 96 72"` 极简工业物理 SVG 加载器（如 Orbital / Pendulum / Piston / Helix / Lattice / Vernier 等 18 个精确编号与名称）；
     - **单一共享 `requestAnimationFrame` 时钟**驱动全部可见加载器（支持 `speed` 倍速控制 `0.25x ~ 2.5x` 与分组筛选 `all | group1 | group2 | group3`）；
     - **严谨 `still` 减动效守卫**：当 `reducedMotion === true`、`prefers-reduced-motion: reduce` 或 `html[data-reduced-motion="true"]` 生效时，不启 rAF，所有 18 款加载器直接渲染各自精准静态代表帧（标记 `data-loader-mode="still"`），零 CSS/WAAPI 运行动画；
     - 内置 64 帧纯 CSS `@keyframes` 导出器（导出纯函数 `exportLoaderCssKeyframes(loaderId)` 供单测与面板复制），零外链，390px 下自适应 2 列网格零溢出。

6. **`@kaiwu/single-pass-webgl2-stage`**（`packages/registry/src/components/single-pass-webgl2-stage/{index.tsx,manifest.ts}`）：
   - **类别**：`tactile-3d`，`spatialTier: 'DOM_SYNCED_3D'`；
   - **严格遵守单活跃 WebGL Context 铁律**：通过 `getSharedWebGLManager()` 登记/释放唯一活跃画布与 Context；
   - **双预算分级渲染管线**（由 `budgetTier: 'shader_single_pass' | 'instanced_mesh'` prop 控制，默认 `'shader_single_pass'`）：
     - **Stage 0 (`shader_single_pass`)**：全屏单三角形/双三角形单 Pass WebGL2 GLSL 300 es 电磁/流体场着色器 —— **1 次 `drawArrays(TRIANGLES, 0, 3)`，1 个三角形**（或 2 个三角形），极低 GPU 开销；
     - **Stage 1 (`instanced_mesh`)**：WebGL2 `createVertexArray()` + `drawArraysInstanced()`（或 `drawElementsInstanced()`）绘制参数化立体棱柱/粒子阵列（如 `instanceCount` 控件 `24..160`）—— 单次或极少数（`<= 4`）实例化绘制调用完成数百立体几何，且可按 `extraPassCount`（默认 `0`，用于预算门禁测试受控增压）严格受控；
   - **完整资源销毁与零泄漏**：组件 unmount 或切换 tier / context loss 时，显式调用 `gl.deleteVertexArray`、`gl.deleteBuffer`、`gl.deleteProgram`、`gl.deleteShader`、`gl.deleteTexture`、`gl.deleteFramebuffer`、`gl.deleteRenderbuffer`（若有），保证 `undisposedResourcesDelta === 0`；
   - **隐藏即停绘（`S3D-02 pausedWhenHidden`）**：同时监听 `document.visibilitychange`、`IntersectionObserver` 与绘制前检查 `canvas.offsetParent === null || getComputedStyle(document.body).display === 'none' || rect.width === 0 || rect.height === 0`，一旦隐藏立即停止调用任何 `gl.draw*`！
   - **DOM-3D 投影同步代理（`S3D-03`）**：包含带 `data-eu-3d-proxy` 与实时同步的 `data-3d-projected-rect`（精确对齐其 `getBoundingClientRect()` 漂移 `<= 0.5px`）以及无障碍文本镜像（`a11yMirror`），绝不遮挡任何可见文本；
   - **`<20ms` SVG 矢量降级（`S3D-04`）**：监听 `webglcontextlost`（立刻 `e.preventDefault()` 并同步切换 `fallbackActive = true` 将 `[data-kaiwu-fallback="true"]` 精密等距 SVG 矢量场显隐切出，实测 `< 20ms`；且 `lowGpu === true` 或无 WebGL2 支持时直接显示该 SVG 降级层）；
   - **`reducedMotion` 静帧守卫**：`reducedMotion` 时仅渲染单帧静态画面后立刻停止 rAF，确保 `measureMotion()` 零运行动画。

### 3.4 第 2 套结构迥异 `v36-dual` 旗舰：`@kaiwu/talmo-studio-workspace` + `contract.json` 升级

> **视觉审美要求（建筑工作室级精度）**：
> 请先完整阅读 `apps/workbench/templates/v34/flagship-talmo-studio/template.html`（只读！）汲取其极简瑞士建筑网格、暖灰纸面（`#F4F3EF`）、纯白浮卡（`#FFFFFF`）、柔和 hairline 描边（`#E4E2DC`）、墨黑胶囊选中态（`#121212` / `#FFFFFF`）、克制森林绿强调色（`#1F8A5B`）、以及等宽时间刻度字体气质，并在 React 19 架构下让它更精致、稳健、交互丝滑！

1. **目录结构**：`packages/registry/src/components/talmo-studio-workspace/`
   - `manifest.ts`：
     - `id: '@kaiwu/talmo-studio-workspace'`，`slug: 'talmo-studio-workspace'`，`category: 'shell-patterns'`，`spatialTier: '2D'`；
     - `registryDependencies: ['@kaiwu/dependency-gantt-board']`；
     - `dependencies: ['lucide-react']`（仅用本地 SVG 或 `lucide-react`，0 外链）；
     - `shellMeta`：
       ```ts
       shellMeta: {
         selfContained: true,
         styleId: 'kaiwu-talmo-styles',
         styleFilename: 'talmo.css',
         layered: true,
         htmlLang: 'en',
         htmlAttrMap: {
           theme: 'data-theme',
           palette: 'data-palette',
           view: 'data-view',
           boardMode: 'data-board-mode',
         },
         defaultHtmlAttrs: {
           'data-theme': 'light',
           'data-palette': 'studio-sage',
           'data-view': 'studio',
           'data-board-mode': 'timeline',
         },
       }
       ```
     - `controls`：支持 `theme`（`light | dark`）、`palette`（`studio-sage | blueprint-cobalt | terracotta-clay | graphite-mono`）、`view`（`studio | planner | reports`）、`boardMode`（`timeline | agenda`）；
   - `talmo-data.ts`：保留原始 6 名建筑工作室成员、5 天工作日与 57 条预置排程/依赖数据 + 工时/交付/费用报表派生纯函数；
   - `talmo-theme.ts`：构建 `TALMO_THEME_CONFIG: ThemeConfig<TalmoPaletteId>`，直接调用 `@kaiwu/theme-engine` 的 `buildThemeCss(TALMO_THEME_CONFIG)` 与 `applyDocumentThemeState(...)`；
     - **WCAG AA 对比度严检**：浅色模式（`#F4F3EF` 底、`#FFFFFF` 卡、`#121212` 主墨、`#52565E` 次要文字保证 ≥ 4.5:1、`#18704A` 森林绿保证白底 ≥ 4.5:1）与深色模式（`#0E0F11` 底、`#16181C` 卡、`#F4F4EF` 主墨、`#9EA4B0` 次要文字保证 ≥ 4.5:1、`#34D399` 强调色）所有可见文本均真过 `V-02`（≥ 4.5:1 / 大字 ≥ 3:1）！
   - `styles.ts`：导出 `TALMO_STYLES_CSS`：
     - 首行严格声明修正 5 层级联：`@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;`
     - 包含 `buildThemeCss(TALMO_THEME_CONFIG)`、`@layer reset`、`@layer base-layout`、`@layer locked-eu-guard`（保护 `[data-eu-mutable="LOCKED"]` 不被开放层穿透）；
     - 顶栏高度在 `1440×900` 下克制在 `<= 72px`（`headerRatio <= 0.08 < 0.10`），首屏文档高度在 `1440×900` 下克制在 `<= 1080px`（`firstFoldDocRatio <= 1.20 < 1.25`，真过 `flagship_strict_v36` 与 `standard_v36` 的 `V-01`！）；
     - **严禁出现 `!important`**；包含 `@media (prefers-reduced-motion: reduce)` 与 `html[data-reduced-motion="true"]` 双守卫；
   - `index.tsx`：导出 `TalmoStudioWorkspace`：
     - **严格保留全部 14 个 `data-eu-id`**（与 `contract.json` 1:1 绑定，零遗漏、零重复）：
       `eu_L0_tm_workspace`（`SLOT_ONLY`）、`eu_L1_tm_header`（`<header>`）、`eu_L2_tm_brand`、`eu_L2_tm_view_tabs`、`eu_L2_tm_search`、`eu_L2_tm_theme_toggle`、`eu_L2_tm_book_trigger`、`eu_L1_tm_stage`（`<main>`）、`eu_L2_tm_kpi_strip`（**`data-eu-mutable="LOCKED"`**）、`eu_L2_tm_planner_board`（消费 `DependencyGanttBoard`）、`eu_L2_tm_next_up`（**`data-eu-mutable="LOCKED"`**）、`eu_L2_tm_reports_panel`、`eu_L1_tm_toast`、`eu_L1_tm_book_dialog`；
     - 消费 `@kaiwu/layout-engine` 的 `captureChildRects` + `playFlipFromRects(..., { easingCssVar: '--tm-ease', reducedMotion })` 驱动 `Studio / Planner / Reports` 视图切换与 `Timeline / Agenda` 排程布局切换（注意遵循 Veltrix 修复经验：避免受控 prop 回弹 bug，用 `useRef` 仅在外部 prop 真变化时同步状态！）；
     - 完整交互：
       - 顶部主题切换按钮（`eu_L2_tm_theme_toggle`）一键切换 Light / Dark，同时在设置区或顶栏提供 4 套色板切换按钮（`data-palette-choice`）；
       - 视图导航（`eu_L2_tm_view_tabs`）切换 `Studio` / `Planner` / `Reports`（带有 `button[data-view-choice="studio|planner|reports"]` 清晰语义选择器供基准与回放使用！）；
       - 搜索框（`eu_L2_tm_search` 内 `input[type="search"]`）按议题/项目/成员实时过滤可见排程；
       - 新建排程弹窗（`eu_L2_tm_book_trigger` -> `eu_L1_tm_book_dialog`）：打开时自动聚焦议题输入框、Tab/Shift+Tab 焦点陷阱、`Escape` 关闭并严格将焦点还原回触发按钮、提交后新增排程至甘特板并弹出 Toast（含撤销按钮）；
       - 移动端 `390×844` 零水平溢出、所有交互控件尺寸 `> 0`、无裁剪文本（真过 `V-03`）。

2. **升级 `apps/workbench/templates/v34/flagship-talmo-studio/contract.json`**：
   - `schemaVersion: "3.6.0"`，`revision: "v36-0001"`；
   - `activeDomains: ["uiux", "visual"]`；
   - `eu_L0_tm_workspace` 绑定：
     ```json
     "componentRef": {
       "registryId": "@kaiwu/talmo-studio-workspace",
       "versionRange": "^3.6.0",
       "variant": "studio",
       "paramOverrides": {
         "theme": "light",
         "palette": "studio-sage",
         "view": "studio",
         "boardMode": "timeline"
       }
     }
     ```
   - 将 `eu_L2_tm_kpi_strip` 与 `eu_L2_tm_next_up` 的 `mutable` 设为 `"LOCKED"`；
   - 为 `edges` 补齐 **4 条可执行 `replayPlan`**（全部经真机 selector 精确对齐）：
     - `edge-tm-switch-view`：点击 `[data-eu-id="eu_L2_tm_theme_toggle"]` 切换主题验证 `data-fsm-state` 或属性变化；
     - `edge-tm-filter-board`：在 `[data-eu-id="eu_L2_tm_search"] input` 输入真实存在的项目关键词（如 `"Pavilion"` 或 `"Facade"`）验证 `[data-eu-id="eu_L2_tm_planner_board"]` 文本变化；
     - `edge-tm-dialog-open`：点击 `[data-eu-id="eu_L2_tm_book_trigger"]` 打开弹窗验证 `[data-eu-id="eu_L1_tm_book_dialog"]` `data-open="true"`（或 `open` 属性）；
     - `edge-tm-dialog-focus`：触发 `Escape` 关闭弹窗还原焦点；
   - 核实 `EUContractGraphSchema.parse(...)` 100% 合法，全部 `atomRefs` 与 `usedBy` 双向一致，所有 CSS 变量（`--tm-*`）均在 `TALMO_STYLES_CSS` 中真实声明且被非自定义属性 `var(...)` 消费（确保 `UI-02` 100% 通过！）。

### 3.5 更新 `packages/registry/tests/registry.test.ts`

- 将预期组件列表扩充为 **20 枚**，验证全部 20 枚通过 `ComponentManifestSchema`、min/default/max SSR 极值渲染含 `data-eu-id`、0 外链、0 禁用文案；
- 验证 `SHELL_STYLE_BUNDLES`、`SELF_CONTAINED_SHELL_IDS`、`getShellStyleBundle` 对 Veltrix 与 Talmo 均正确返回元数据；
- 验证 `getComponentSourceFiles('@kaiwu/veltrix-revenue-dashboard')` 与 `getComponentSourceFiles('@kaiwu/talmo-studio-workspace')` 均内联产出 `engines/theme-engine.ts` 与 `engines/layout-engine.ts`，且除 `manifest.ts` 外的源码文件 **0 处 `from '@kaiwu/` 残留**；
- 验证 `TalmoStudioWorkspace` SSR 包含全部 14 个 `data-eu-id` 与 2 个 `LOCKED` 节点、`TALMO_STYLES_CSS` 含修正 5 层 `@layer` 且 0 `!important`；
- 验证 `ExactGlyphReel`、`SegmentedArcGauge`、`RoundedStackedBars`、`DependencyGanttBoard`（含甘特防重叠/BFS/撤销重做纯函数测试）、`IndustrialKineticLoaders`（含 18 款加载器与 64 帧 CSS 导出函数）、`SinglePassWebgl2Stage`（含 Stage 0/Stage 1 渲染与 `lowGpu` SVG 降级）；
- 保持 Veltrix 全部原有断言 100% 通过。

## 4. 局部自检命令（禁止跑全仓重构建）

```powershell
pnpm --filter @kaiwu/registry typecheck
pnpm --filter @kaiwu/registry test
```
（额外可本地校验 Talmo 契约 schema 合法性：`npx tsx -e "import {readFileSync} from 'node:fs'; import {EUContractGraphSchema} from './packages/core-contracts/src/index.ts'; EUContractGraphSchema.parse(JSON.parse(readFileSync('apps/workbench/templates/v34/flagship-talmo-studio/contract.json','utf8'))); console.log('TALMO CONTRACT OK')"`）

## 5. 完成交付标准

- 全部改动严格位于 `packages/registry/**` 与 `apps/workbench/templates/v34/flagship-talmo-studio/contract.json` 内，**`flagship-talmo-studio/template.html` 零字节改动**；
- 20 枚组件单测全绿，提交干净 commit 后通过 `orca orchestration worker-done` 汇报 commit hash、新增文件清单与局部实测输出。
