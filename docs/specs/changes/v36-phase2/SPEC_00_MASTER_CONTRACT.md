# SPEC_00_MASTER_CONTRACT — 开物 v3.6 Phase 2（独立引擎包、双旗舰泛化、6 大原语反哺与单 WebGL2 预算分级）

> **变更 ID**：`v36-phase2`  
> **状态**：Done（已合入 `master@16740a8`，全量 10/10 门禁与双旗舰肉眼审图通过，于 2026-12-02 归档）  
> **目标仓**：`D:\orca库\开物v3.6`（独立仓，控制端口 `4360` / 预览端口 `4361`，目标版本 `3.6.0-phase2`）  
> **架构上位依据**：[KAIWU_V36_ARCHITECTURE.md](file:///D:/orca库/开物v3.6/docs/KAIWU_V36_ARCHITECTURE.md) §12 Phase 2

---

## 0. 绝对红线与旧仓只读冻结基线

1. **三处历史只读旧仓绝对零改动（每个门禁首尾双检）**：
   - `D:\gemini库\开物v3.3`：`HEAD = 2557835e013e898bf61414165bb83e0811e214d7`
   - `D:\orca库\开物v3.5\开物v3.5`：`HEAD = bfc3736d81f9789cb39a87677e463c75b5a38828`，`git status --porcelain -z` 精确为 `?? docs/KAIWU_V36_KICKOFF.md\0`
   - `D:\gemini库\开物v3.2代码审查\Scrolltide3DComponents.tsx`：`SHA-256 = 18dbcd1f3cdd02649ab7cc9efc2b989e1a8d91eec951aa1b8a21cda6df1e43d4`
2. **现存旗舰原始 HTML 基准冻结**：
   - 严禁修改 `apps/workbench/templates/v34/flagship-veltrix-revenue/template.html` 与 `apps/workbench/templates/v34/flagship-talmo-studio/template.html`，两份历史单文件 HTML 永久保留作同机性能与视觉对比基准。
3. **禁止静默降级、禁止模板硬编码特判、禁止离线泄漏**：
   - `packages/compiler/src/**` 不得出现任何单旗舰/模板硬编码标识（如 `veltrix`、`talmo`、`VELTRIX_`、`TALMO_`、`WEBGL_REGISTRY_IDS`），由 `scripts/check-architecture.ts` 静态门禁强制校验。
   - 导出的独立 React 19 工程（`compileProjectScaffold` 输出）必须在空白临时目录脱离 monorepo 独立通过 `tsc --noEmit && vite build`，严禁残留 `from '@kaiwu/...'` workspace 运行时导入。
   - 所有单文件 HTML 与 React 产物保持零外链 `http(s)://`（SVG `xmlns` 除外）、零禁用兜底文案、零 `eval`/`new Function`。

---

## 1. Phase 2 核心目标与量化退出条件（EARS 句式）

- **P2-G1（独立零特判引擎包）**：`WHEN` 任意两套结构迥异的旗舰工作台（`flagship-veltrix-revenue` 金融营收驾驶舱与 `flagship-talmo-studio` 建筑排程甘特工作室）接入主题与布局能力时，`THE SYSTEM SHALL` 共同消费独立 workspace 包 `@kaiwu/theme-engine`（`@property` 过渡色板 + 双模切换 + 减动效守卫）与 `@kaiwu/layout-engine`（WAAPI `fill: 'none'` FLIP + 容器断点测量 + 零模板硬编码 CSS 变量回退），且两包源码中**零 Veltrix/Talmo 专属字符串或默认值**。
- **P2-G2（第 2 套结构迥异旗舰 `v36-dual` 落地与编译器泛化）**：`WHEN` 编译与实机验证 `flagship-veltrix-revenue` 与 `flagship-talmo-studio` 时，`THE SYSTEM SHALL` 通过 `@kaiwu/registry` 的声明式 `shellMeta` 与 `SHELL_STYLE_BUNDLES` 驱动 `@kaiwu/compiler` 产出等价的离线单文件 HTML（CSR / Prerender + 内联 WOFF2 字体）与脱壳 React 19 源码工程，双旗舰均通过 Tier 2 Ed25519 验签（`sign:manifest`）、锁区几何漂移拒收（Veltrix 锁 `eu_L2_vx_hero_mrr` & `eu_L2_vx_pipeline`；Talmo 锁 `eu_L2_tm_kpi_strip` & `eu_L2_tm_next_up`）与肉眼审美审图。
- **P2-G3（6 大旗舰高价值原语反哺 `@kaiwu/registry`）**：`WHEN` 查询 `@kaiwu/registry` 时，`THE SYSTEM SHALL` 提供 **20 枚**通过 `ComponentManifestSchema` 的活体组件（原 13 枚 + 新增 6 枚原语 + 新增 `@kaiwu/talmo-studio-workspace`），其中 Veltrix 实际复用 `@kaiwu/segmented-arc-gauge` 与 `@kaiwu/rounded-stacked-bars`（像素与锁区 0 漂移），Talmo 实际复用 `@kaiwu/dependency-gantt-board`，其余 3 枚独立旗舰原语 `@kaiwu/exact-glyph-reel`（`dW/dH/dX/dY <= 0.05px` 零畸变）、`@kaiwu/industrial-kinetic-loaders`（18 款 SVG 工业加载器 + 单 rAF + `still` 减动效）与 `@kaiwu/single-pass-webgl2-stage`（单 WebGL2 Context Stage 0/Stage 1 预算分级 + `<20ms` SVG 降级）全部通过 390px 与 `KT-01/KT-02` 门禁。
- **P2-G4（单 WebGL2 预算分级与扩展探针）**：`WHEN` 3D 节点在契约中声明 `spatial.renderBudgetTier`（`'shader_single_pass' | 'instanced_mesh'`）时，`THE SYSTEM SHALL` 保持全页单一活跃 WebGL Context 铁律（`S3D-01 = 1`），由 `kaiwu-policies.json` 的 `spatialBudgetsByTier` 向 `S3D-02` 注入分级 `max_draw_calls` / `max_triangles` 阈值，并在 `verifier` 中追踪 WebGL2 `drawRangeElements` 以及 `Buffer` / `Texture` / `VertexArray` / `Framebuffer` / `Renderbuffer` 完整资源泄漏。

---

## 2. 冻结契约与跨包精确接口（所有 Agent 严格遵守，禁止私自改名或省略字段）

### 2.1 协议与版本号（`packages/core-contracts/src/protocol.ts`）
- `KAIWU_VERSION = '3.6.0-phase2'`
- `KAIWU_PROTOCOL_VERSION = 'kaiwu-3.6'`（保持不变）
- `DEFAULT_CONTROL_PORT = 4360`、`DEFAULT_PREVIEW_PORT = 4361`（保持不变）

### 2.2 独立包 `@kaiwu/theme-engine` 精确契约（`packages/theme-engine/src/index.ts`）
> **架构要求**：零运行时第三方依赖，**单文件纯 TS 源码实现**（`packages/theme-engine/src/index.ts`，≤380 行），便于 `@kaiwu/registry` 的 `getComponentSourceFiles()` 直接内联拷入导出工程的 `engines/theme-engine.ts` 并重写 import，彻底消除脱壳工程的 `@kaiwu/*` 运行时依赖。不得包含 `veltrix`、`talmo`、`--vx-`、`--tm-` 等模板专属字面量。

```ts
export type ThemeMode = 'dark' | 'light';

export interface ThemeColorPropertyDef {
  readonly name: `--${string}`;
  readonly initialValue: string;
  readonly inherits?: boolean; // default true
}

export interface ThemePaletteDefinition<TId extends string = string> {
  readonly id: TId;
  readonly label: string;
  readonly tokens: Readonly<Record<`--${string}`, string>>;
  readonly swatches?: readonly string[];
}

export interface ThemeCompoundOverride {
  readonly selector: string; // e.g. 'html[data-theme="light"][data-palette="ember"]'
  readonly tokens: Readonly<Record<`--${string}`, string>>;
}

export interface ThemeConfig<TPaletteId extends string = string> {
  readonly defaultMode: ThemeMode;
  readonly defaultPalette: TPaletteId;
  readonly themeAttr?: string;        // default 'data-theme'
  readonly paletteAttr?: string;      // default 'data-palette'
  readonly reducedMotionAttr?: string;// default 'data-reduced-motion'
  readonly colorProperties: readonly ThemeColorPropertyDef[];
  readonly staticTokens?: Readonly<Record<`--${string}`, string>>;
  readonly modes: Readonly<Record<ThemeMode, Readonly<Record<`--${string}`, string>>>>;
  readonly palettes: Readonly<Record<TPaletteId, ThemePaletteDefinition<TPaletteId>>>;
  readonly paletteOrder?: readonly TPaletteId[];
  readonly compoundOverrides?: readonly ThemeCompoundOverride[];
  readonly transitionDurationMs?: number; // default 460
  readonly transitionEasing?: string;     // default 'cubic-bezier(0.22, 1, 0.36, 1)'
  readonly wrapInTokensLayer?: boolean;   // default true -> wraps inside `@layer tokens { ... }`
  readonly includeReducedMotionGuard?: boolean; // default true
}

export interface DocumentThemePatch {
  readonly theme?: ThemeMode;
  readonly palette?: string;
  readonly layout?: string;
  readonly reducedMotion?: boolean;
  readonly attrs?: Readonly<Record<string, string | undefined>>;
}

export function isThemeMode(value: unknown): value is ThemeMode;
export function isPaletteInConfig<TPaletteId extends string>(
  config: ThemeConfig<TPaletteId>,
  value: unknown,
): value is TPaletteId;
export function buildThemeCss<TPaletteId extends string>(
  config: ThemeConfig<TPaletteId>,
): string;
export function applyDocumentThemeState(
  doc: Document | null | undefined,
  patch: DocumentThemePatch,
): void;
export function readDocumentThemeState(
  doc: Document | null | undefined,
  defaults?: { theme?: ThemeMode; palette?: string; layout?: string },
): { theme: ThemeMode; palette: string; layout: string; reducedMotion: boolean };
```

**行为不变量**：
1. `buildThemeCss(config)`：
   - 对每个 `colorProperties` 生成 `@property <name> { syntax: "<color>"; inherits: <inherits>; initial-value: <initialValue>; }`；
   - 在 `:root` 中输出 `color-scheme: <defaultMode>;`、`modes[defaultMode]` tokens、默认 `palettes[defaultPalette]` tokens、`staticTokens`，以及 `transition-property: <colorProperties names>; transition-duration: <ms>ms; transition-timing-function: <easing>;`；
   - 对非默认模式输出 `html[<themeAttr>="<otherMode>"] { color-scheme: <otherMode>; ... }`；
   - 对所有调色板按 `paletteOrder ?? Object.keys(palettes)` 输出 `html[<paletteAttr>="<id>"] { ... }`；
   - 输出所有 `compoundOverrides`；
   - 若 `includeReducedMotionGuard !== false`，在块尾输出 `@media (prefers-reduced-motion: reduce) { :root { transition-duration: 0.01ms; } }` 与 `html[<reducedMotionAttr>="true"] { transition-duration: 0.01ms; }`（**绝对禁止使用 `!important`**！）；
   - 若 `wrapInTokensLayer !== false`，全部包在 `@layer tokens { ... }` 中。
2. `applyDocumentThemeState(doc, patch)`：仅当对应键有非空字符串值时设置 `root.dataset.theme` / `palette` / `layout` / `reducedMotion` 及任意 `patch.attrs`（如 `data-view`、`data-board-mode`）；`doc` 为空时安全无操作（兼容 SSR）。

### 2.3 独立包 `@kaiwu/layout-engine` 精确契约（`packages/layout-engine/src/index.ts`）
> **架构要求**：零运行时第三方依赖，**单文件纯 TS 源码实现**（`packages/layout-engine/src/index.ts`，≤280 行），不得硬编码 `--vx-ease` 或任何 Veltrix/Talmo 标识符。

```ts
export type ContainerBreakpoint = 'compact' | 'medium' | 'wide';

export interface BreakpointThresholds {
  readonly compactMaxPx?: number; // default 640
  readonly mediumMaxPx?: number;  // default 1080
}

export interface LayoutPresetOption<TId extends string = string> {
  readonly id: TId;
  readonly label: string;
  readonly description: string;
}

export interface FlipPlaybackOptions {
  readonly durationMs?: number;             // default 460
  readonly easing?: string;
  readonly easingCssVar?: `--${string}`;    // optional CSS var lookup, e.g. '--kw-ease-standard' or '--vx-ease'
  readonly fallbackEasing?: string;         // default 'cubic-bezier(0.22, 1, 0.36, 1)'
  readonly reducedMotion: boolean;
  readonly keyAttribute?: string;           // optional custom flip key attribute checked before data-eu-id
  readonly thresholdPx?: number;            // default 0.5
  readonly scaleEpsilon?: number;           // default 0.01
}

export function resolveContainerBreakpoint(
  widthPx: number,
  thresholds?: BreakpointThresholds,
): ContainerBreakpoint;
export function observeContainerBreakpoint(
  container: HTMLElement | null | undefined,
  onChange: (bp: ContainerBreakpoint, widthPx: number) => void,
  thresholds?: BreakpointThresholds,
): () => void;
export function isLayoutPresetId<TId extends string>(
  presets: readonly LayoutPresetOption<TId>[],
  value: unknown,
): value is TId;
export function cancelFlipAnimations(container: HTMLElement | null | undefined): void;
export function captureChildRects(
  container: HTMLElement,
  keyAttribute?: string,
): Map<string, DOMRect>;
export function playFlipFromRects(
  container: HTMLElement,
  firstRects: Map<string, DOMRect>,
  options: FlipPlaybackOptions,
): number; // returns count of started WAAPI animations (0 if reducedMotion or no delta)
```

**行为不变量**：
1. 严格遵守 DOM 所有权隔离：仅使用 `child.animate(..., { duration, easing, fill: 'none' })`，**绝不修改 DOM 节点结构或 inline `style`**。
2. 缓动解析顺序：`options.easing` -> (`options.easingCssVar` 从 `documentElement` 读取) -> `--kw-ease-standard` 从 `documentElement` 读取 -> `options.fallbackEasing ?? 'cubic-bezier(0.22, 1, 0.36, 1)'`。
3. `reducedMotion === true` 或 `firstRects.size === 0` 时，先取消旧动画，直接返回 `0`，绝不调用 `child.animate`。

### 2.4 `core-contracts` 新增契约字段
1. **`packages/core-contracts/src/contract.ts`**：
   - 新增：
     ```ts
     export const RenderBudgetTierSchema = z.enum(['shader_single_pass', 'instanced_mesh']);
     export type RenderBudgetTier = z.infer<typeof RenderBudgetTierSchema>;
     ```
   - `SpatialContractSchema` 追加可选字段：`renderBudgetTier: RenderBudgetTierSchema.optional()`。
2. **`packages/core-contracts/src/registry.ts`**：
   - 新增：
     ```ts
     export const ShellMetaSchema = z.object({
       selfContained: z.boolean(),
       styleId: z.string().min(1),
       styleFilename: z.string().min(1),
       layered: z.boolean(),
       htmlLang: z.string().min(1).default('en'),
       htmlAttrMap: z.record(z.string().min(1)).default({}),
       defaultHtmlAttrs: z.record(z.string()).default({}),
     });
     export type ShellMeta = z.infer<typeof ShellMetaSchema>;
     ```
   - `ComponentManifestSchema` 追加可选字段：`shellMeta: ShellMetaSchema.optional()`。
3. **`packages/core-contracts/src/policy.ts` & `packages/core-contracts/policies/kaiwu-policies.json`**：
   - 新增 `SpatialRenderBudgetSchema`:
     ```ts
     export const SpatialRenderBudgetSchema = z.object({
       max_draw_calls: z.number().int().positive(),
       max_triangles: z.number().int().positive(),
       max_undisposed_resources_delta: z.number().int().min(0),
       require_pause_when_hidden: z.boolean(),
     });
     export type SpatialRenderBudget = z.infer<typeof SpatialRenderBudgetSchema>;
     ```
   - `KaiwuPolicySchema` 新增 `spatialBudgetsByTier`（`Record<RenderBudgetTier, SpatialRenderBudget>`，带完整 default 防止外源缺失报错），并在 `kaiwu-policies.json` 为两个 preset 显式配置：
     - `standard_v36`:
       - `shader_single_pass`: `{ "max_draw_calls": 4, "max_triangles": 150000, "max_undisposed_resources_delta": 0, "require_pause_when_hidden": true }`
       - `instanced_mesh`: `{ "max_draw_calls": 32, "max_triangles": 150000, "max_undisposed_resources_delta": 0, "require_pause_when_hidden": true }`
     - `flagship_strict_v36`:
       - `shader_single_pass`: `{ "max_draw_calls": 4, "max_triangles": 150000, "max_undisposed_resources_delta": 0, "require_pause_when_hidden": true }`
       - `instanced_mesh`: `{ "max_draw_calls": 24, "max_triangles": 150000, "max_undisposed_resources_delta": 0, "require_pause_when_hidden": true }`
   - **`admit.ts` 注入规则（确保 100% 向后兼容既有 `kernel.test.ts`）**：
     - 仅当 `contract.nodes` 中存在已渲染 GPU 节点（`rendered && (spatial?.tier === 'DOM_SYNCED_3D' || spatial?.tier === 'SCROLL_STAGE_3D')`）**显式声明了 `spatial.renderBudgetTier`** 时，`admit.ts` 才按如下优先级向 `S3D-02` 注入 `policy.policy.spatialBudgetsByTier[tier]`：
       - 若存在任意显式 `'instanced_mesh'` 节点且未全部为 `'shader_single_pass'`，使用 `instanced_mesh` 档；若全部显式节点均为 `'shader_single_pass'`，使用 `shader_single_pass` 档；
       - 若契约未显式声明 `renderBudgetTier`，则完全沿用既有 `thresholdOverrides['S3D-02']` 与 `domain-3d` 默认阈值（保证 `kernel.test.ts` 中 `maxDrawCallsPerFrame = 61` 等现有单测零破坏！）。
     - 注入合并顺序：`{ ...rule.thresholds, ...overrides, ...tierBudget }`（tierBudget 优先于 `thresholdOverrides['S3D-02']`，而节点级 `node.spatial.maxDrawCalls` / `maxTriangles` 在 `domain-3d` 内部仍以 `Math.min` 进一步收紧）。

### 2.5 `@kaiwu/registry` 泛化元数据与 20 枚活体组件清单
1. **泛化壳层样式注册表导出（`packages/registry/src/runtime.ts`）**：
   ```ts
   export interface ShellStyleBundle {
     readonly componentId: string;
     readonly styleId: string;
     readonly styleFilename: string;
     readonly css: string;
     readonly layered: boolean;
     readonly htmlLang: string;
     readonly htmlAttrMap: Readonly<Record<string, string>>;
     readonly defaultHtmlAttrs: Readonly<Record<string, string>>;
   }

   export const SHELL_STYLE_BUNDLES: Readonly<Record<string, string>>;
   export const SELF_CONTAINED_SHELL_IDS: ReadonlySet<string>;
   export function getShellStyleBundle(idOrSlug: string): ShellStyleBundle | undefined;
   ```
2. **20 枚组件完整 ID 列表（13 枚既有 + 7 枚 Phase 2 新增）**：
   - 既有 13 枚：`@kaiwu/command-palette`、`@kaiwu/data-metric-card`、`@kaiwu/filter-table-panel`、`@kaiwu/kinetic-micro-pack`、`@kaiwu/halo-gain-dial`、`@kaiwu/magnetic-folder-card`、`@kaiwu/lifting-bookmark-deck`、`@kaiwu/cylinder-3d-carousel`、`@kaiwu/synced-prism-stage`、`@kaiwu/scroll-story-hero`、`@kaiwu/bento-reveal-grid`、`@kaiwu/adaptive-workbench-shell`、`@kaiwu/veltrix-revenue-dashboard`。
   - 新增 6 枚旗舰高价值原语：
     1. `@kaiwu/exact-glyph-reel`（`primitives`, `2D`）— 源自 `v34-defined-aurora`，`document.createRange()` 精确字形测量 + `scaleX/scaleY` 补偿 + `span::before` 零多余文本节点 + 共享 rAF + `dW/dH/dX/dY <= 0.05px`；
     2. `@kaiwu/segmented-arc-gauge`（`primitives`, `2D`）— 自 Veltrix 抽炼，支持自定义分段弧、居中数字/标题、键盘/悬浮聚焦、透传 `euId`/IDs/className 供 Veltrix 零漂移消费；
     3. `@kaiwu/rounded-stacked-bars`（`primitives`, `2D`）— 自 Veltrix 抽炼，支持平滑圆角四层堆叠柱、ResizeObserver 精准坐标 Tooltip、透传 `euId`/IDs/className 供 Veltrix 零漂移消费；
     4. `@kaiwu/dependency-gantt-board`（`shell-patterns`, `2D`）— 自 Talmo 抽炼，08:00–19:00 多成员多子泳道甘特排程 + SVG 贝塞尔依赖连线 + 祖先/后代 BFS 高亮 + 级联拖拽与键盘 ±15m 微调 + Undo/Redo 历史栈；
     5. `@kaiwu/industrial-kinetic-loaders`（`primitives`, `2D`）— 源自 `flagship-kinetic-loaders-18`，3 组 × 6 款 = 18 款 `viewBox="0 0 96 72"` SVG 工业物理加载器 + 单一共享 rAF 倍速时钟 + `still` 减动效静态代表帧 + 64 帧纯 CSS 导出器；
     6. `@kaiwu/single-pass-webgl2-stage`（`tactile-3d`, `DOM_SYNCED_3D`）— 单活跃 WebGL2 Context 预算分级舞台，通过 `getSharedWebGLManager()` 复用单一 Context，支持 `budgetTier: 'shader_single_pass' | 'instanced_mesh'`（Stage 0 全屏单 Pass 场着色器 1 draw / 1~2 tri；Stage 1 `drawArraysInstanced`/`drawElementsInstanced` 实例化几何体 ≤24 draw）、`IntersectionObserver` + `document.hidden` 隐藏停绘、`<20ms` `[data-kaiwu-fallback]` SVG 矢量降级、以及 `reducedMotion` 静帧。
   - 新增第 2 套结构迥异 `v36-dual` 旗舰组件：
     7. `@kaiwu/talmo-studio-workspace`（`shell-patterns`, `2D`, `shellMeta.selfContained = true`）— 消费 `@kaiwu/theme-engine` + `@kaiwu/layout-engine` + `@kaiwu/dependency-gantt-board`，完整呈现 Talmo 建筑工作室排程台（14 个原始 `data-eu-id` 1:1 对齐，支持 4 套工作室色板 + Light/Dark 双模、Studio / Planner / Reports 三视图与 Timeline / Agenda FLIP 切换、实时搜索筛选、新建排程弹窗含焦点陷阱与 `Escape` 焦点还原、撤销/重做 Toast，并将 `eu_L2_tm_kpi_strip` 与 `eu_L2_tm_next_up` 标为 `data-eu-mutable="LOCKED"`）。
3. **跨组件与独立引擎包的脱壳源码导出规则（`packages/registry/src/index.ts`）**：
   - `getComponentSourceFiles(idOrSlug)` 必须：
     1. 递归收集 `manifest.registryDependencies` 与源码中通过相对路径 `../<other-slug>/...` 引用的兄弟组件文件；
     2. 检测任何文件中对 `'@kaiwu/theme-engine'` 或 `'@kaiwu/layout-engine'` 的导入（含 `import type` 与值 `import`），自动读取 `packages/theme-engine/src/index.ts` -> 写入导出表 `engines/theme-engine.ts`、读取 `packages/layout-engine/src/index.ts` -> 写入导出表 `engines/layout-engine.ts`，并将所有引用处的 `'@kaiwu/theme-engine'` / `'@kaiwu/layout-engine'` 改写为该文件所在目录到 `engines/{theme,layout}-engine.js` 的精确 POSIX 相对路径；
     3. 保持 `internal/*`（含薄适配器 `internal/theme-engine.ts`、`internal/layout-engine.ts`、`internal/veltrix-metrics.ts`）的递归收集，确保 Veltrix 脱壳导出零断裂且 `0` 条 `from '@kaiwu/...'` 泄漏。

---

## 3. 100% 物理互斥分工与两段式并发拓扑（1 管控 + 4 施工 = 5 分支）

| 阶段 | 分支名 | 执行代理 / 模型 | 独占写白名单（0 文件交叉） | 核心交付 |
| --- | --- | --- | --- | --- |
| 管控 | `ctrl-v36-phase2` | Antigravity | 仅集成胶水 + 根 `package.json` + `pnpm-lock.yaml` + `sign:manifest` 产物 | 调度 Sub-wave A/B、审查合入、全量门禁与双旗舰肉眼审图 |
| Sub-wave A (`#1`) | `p2-engines-contracts` | Codex (`gpt-6.2-sol max`) | `packages/theme-engine/**`、`packages/layout-engine/**`、`packages/core-contracts/**`、`packages/kernel/**` | 新建双独立引擎包 + 扩展契约/策略 + `admit.ts` 3D 分级阈值注入 |
| Sub-wave B (`#2`) | `p2-3d-verifier` | Codex (`gpt-6.2-sol max`) | `packages/domains/**`、`packages/verifier/**` | `S3D-02` 分级评估 + `browser-probe.ts` WebGL2 资源/绘制扩充 + Exact-Glyph-Rect 与 20 组件验证辅助 |
| Sub-wave B (`#3`) | `p2-registry-talmo` | Antigravity | `packages/registry/**`、`apps/workbench/templates/v34/flagship-talmo-studio/contract.json` | 6 大原语反哺 + Veltrix 零漂移重接 + Talmo `v36-dual` 旗舰与 14 EU 契约升级 + 泛化壳层注册表与脱壳源码重写 |
| Sub-wave B (`#4`) | `p2-compiler-gate` | Codex (`gpt-6.2-sol max`) | `packages/compiler/**`、`apps/workbench/templates/v34/manifest.json`、`apps/workbench/server/**`、`apps/workbench/src/**`、`scripts/**`、`tests/**` | 彻底清零 compiler 模板特判 + 双旗舰 `manifest`/`sign:manifest`/`bench:dual` + 架构守卫 + Phase 2 门禁与历史回归适配 |

> **为什么拆 Sub-wave A (`#1`) → Sub-wave B (`#2`/`#3`/`#4` 并发)**：  
> `#1` 新建了两个新 workspace 包（`@kaiwu/theme-engine`、`@kaiwu/layout-engine`）及新契约字段，仅需 3~5 分钟即可合入 `ctrl-v36-phase2` 并 `pnpm install --offline` 链接生效；随后 `#2`、`#3`、`#4` 基于最新集成分支三路同时并发，每一路都在本地直接看到完整真实类型与独立包，**0 盲写、0 垫片、0 冲突**，总可视化分支数严格 ≤ 5！
