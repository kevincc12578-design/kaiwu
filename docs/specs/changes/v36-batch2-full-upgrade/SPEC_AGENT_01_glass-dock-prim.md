# SPEC_AGENT_01 · 反哺通用折光玻璃侧栏原语 `@kaiwu/refractive-glass-dock`（Wave 1）

## 1. 任务唯一目标
在 `@kaiwu/registry` 下新建零模板特判、可被多套空间/折光玻璃工作台直接复用的通用活体组件 **`@kaiwu/refractive-glass-dock`** 以及配套共享折光微件工具 `glass-primitives.tsx`，供 Wave 2 的 `CodeXrWorkspace`、`HavenAdminWorkspace`、`RefractCrmWorkspace` 直接消费，且 100% 兼容 `getComponentSourceFiles()` 自动脱壳打包。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：
  - `docs/specs/changes/v36-batch2-full-upgrade/SPEC_00_MASTER_CONTRACT.md`（重点第 2、3.2 节）
  - `packages/registry/src/components/exact-glyph-reel/manifest.ts`（参考原语 manifest 写法）
  - `packages/registry/src/shared/hooks.ts`（`useReducedMotion`）
  - `packages/registry/src/index.ts`（了解 `getComponentSourceFiles()` 自动扫描规则）
- **独占白名单（仅允许创建/修改以下文件）**：
  - `packages/registry/src/components/refractive-glass-dock/manifest.ts`
  - `packages/registry/src/components/refractive-glass-dock/styles.ts`
  - `packages/registry/src/components/refractive-glass-dock/glass-primitives.tsx`
  - `packages/registry/src/components/refractive-glass-dock/index.tsx`
- **严禁触碰黑名单**：
  - 严禁修改 `packages/registry/src/runtime.ts`、`packages/registry/src/index.ts`、`packages/registry/tests/*`（留给 Wave 2 Worker 7 统一注册，避免冲突）；
  - 严禁触碰 `apps/`、`scripts/`、`tests/` 及其他组件目录；
  - 严禁在新增代码中出现 `code[-_]?xr|haven|refract|veltrix|talmo|edith` 或 `--(?:cx|hv|rf)-` 等任何具体模板标识！

## 3. 现状与精确代码锚点
- `packages/registry/src/shared/hooks.ts` 导出 `useReducedMotion(override?: boolean): boolean`。
- `packages/compiler/src/installer.ts` 要求组件主导出名严格等于 `toPascalCase(manifest.slug)`，即 `slug: 'refractive-glass-dock'` → 命名导出 `RefractiveGlassDock`。
- `packages/registry/src/index.ts` L126 自动递归收集 `components/refractive-glass-dock/**/*.{ts,tsx,css}`，所以把共享折光微件放在同目录 `glass-primitives.tsx` 内可实现零配置脱壳便携导出。

## 4. 精确接口与实现契约（零省略）

### 4.1 `manifest.ts`
- 使用 `ComponentManifestSchema.parse({...})` 导出 `refractiveGlassDockManifest`：
  - `id`: `'@kaiwu/refractive-glass-dock'`
  - `slug`: `'refractive-glass-dock'`
  - `name`: `'Refractive Glass Dock'`
  - `version`: `'3.6.0'`
  - `category`: `'primitives'`
  - `spatialTier`: `'2D'`
  - `entryFile`: `'index.tsx'`
  - `dependencies`: `['react']`
  - `registryDependencies`: `[]`
  - `tokensRequired`: `['--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink', '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono']`
  - `controls`:
    - `mode`: `select` (`['collapsible-sidebar', 'icon-rail']`, default `'collapsible-sidebar'`)
    - `collapsed`: `boolean` (default `false`)
    - `magnifyGain`: `range` (`min: 0, max: 0.45, step: 0.05, defaultValue: 0.28`)
  - `physicsPresets`: `{ snappy: { mode: 'collapsible-sidebar', collapsed: false, magnifyGain: 0.24 }, 'heavy-glass': { mode: 'icon-rail', collapsed: true, magnifyGain: 0.34 }, silk: { mode: 'collapsible-sidebar', collapsed: false, magnifyGain: 0.16 } }`
  - `degradation`: `{ reducedMotion: '清零近场磁吸缩放与过渡，保留精准焦点轮廓与即时视图切换。', lowGpu: '关闭 backdrop-filter 模糊并提升实底不透明度以维持高对比度。' }`
  - `assertions`: `['UI-01', 'UI-02', 'UI-03', 'UI-04', 'V-02', 'V-03']`
  - `defaultEuRole`: `'navigation'`
  - 不设置 `shellMeta`（它是可复用原语而非整页壳层）。

### 4.2 `styles.ts`
- 导出 `REFRACTIVE_GLASS_DOCK_CSS: string`（纯 `--kw-dock-*` 作用域类 `.kw-rg-dock*`，严禁 `!important`）：
  - 消费默认兜底值（允许外层壳层在各自 `@layer tokens` 覆写 `--kw-dock-*`）；
  - 包含：展开/折叠态宽度平滑过渡（`.kw-rg-dock[data-collapsed="true"]`）、磁吸背板 `.kw-rg-dock-backplate`（`pointer-events: none`）、悬浮标签 `.kw-rg-dock-tip`、高对比度 `:focus-visible` 焦点环、激活态 `[data-eu-id][data-kaiwu-active="true"]` 轮廓、`[data-reduced-motion="true"]` 与 `@media (prefers-reduced-motion: reduce)` 过渡清零、`[data-low-gpu="true"]` 关闭 `backdrop-filter`、移动端 `@media (max-width: 740px)` 自动降级为横向滚动导航条（0 水平溢出，保持每个路由按钮 `min-width: 44px; min-height: 40px`）。
  - **禁止对 `.kw-rg-dock` 使用 `position: fixed`**（避免破坏锁区几何偏移检测）。

### 4.3 `glass-primitives.tsx`
导出 3 个通用工具/子组件（纯 React + TypeScript，0 外部依赖）：
1. `useGlassSheen(reducedMotion: boolean)`: 返回 `{ onPointerMove, onPointerLeave }` 回调，将指针在卡片内的相对坐标写入元素的 `--kw-sheen-x` / `--kw-sheen-y` 并切换 `data-sheen="active"`（`reducedMotion` 为真时直接 no-op）。
2. `SlidingSegmentedControl`:
   ```ts
   export interface SegmentedOption<T extends string = string> {
     readonly id: T;
     readonly label: string;
   }
   export interface SlidingSegmentedControlProps<T extends string = string> {
     readonly options: readonly SegmentedOption<T>[];
     readonly value: T;
     readonly onChange: (next: T) => void;
     readonly ariaLabel: string;
     readonly euId?: string;
     readonly variant?: 'pill' | 'underline';
     readonly className?: string;
     readonly reducedMotion?: boolean;
   }
   ```
   实现 `role="tablist"` + 按钮 `role="tab"` `aria-selected` + 键盘 `ArrowLeft/ArrowRight/Home/End` 切换 + 平滑高亮选中态。
3. `OrbitProgressArc`:
   ```ts
   export interface OrbitProgressArcProps {
     readonly percent: number;
     readonly size?: number;
     readonly strokeWidth?: number;
     readonly label: string;
     readonly caption?: string;
     readonly euId?: string;
     readonly trackColor?: string;
     readonly valueColor?: string;
     readonly pointColor?: string;
     readonly className?: string;
   }
   ```
   实现高精度 SVG 轨道进度环（`pathLength="100"`）+ 精确三角函数计算的端点头发光圆点 + 中心读数，0 外链位图。

### 4.4 `index.tsx`
- 严格实现 `SPEC_00` 第 3.2 节的 `RefractiveGlassDockProps`（所有可选 prop 均有合理默认值，使无参 `<RefractiveGlassDock />` 也能安全渲染用于注册表组件预览或单测！默认提供 2 组示例通用分组如 Overview / Telemetry，禁用任何禁词）。
- 导出：`RefractiveGlassDock`、`REFRACTIVE_GLASS_DOCK_CSS`、`useGlassSheen`、`SlidingSegmentedControl`、`OrbitProgressArc` 以及全部 Props/Item/Group TypeScript 类型。
- **指针磁吸物理（仅当 `mode === 'icon-rail'` 或 `collapsed === true` 且 `!reducedMotion` 时激活）**：
  - 监听 `<nav>` 的 `onPointerMove` / `onPointerLeave`，根据 `physics.kernel`（`'gaussian'` 用 `Math.exp(-0.5 * (d / r) ** 2)`，`'smoothstep'` 用 `t = clamp(1 - d / r, 0, 1); t * t * (3 - 2 * t)`）计算每枚路由图标的 `scale = 1 + (maxScale - 1) * influence`，通过内联 CSS 变量 `--kw-dock-scale` 仅作用于图标 wrapper（不改变按钮自身盒模型以免引发布局抖动）。
- **DOM 与事件冒泡铁律**：
  - `<aside data-eu-id={euId}>` -> 可选 `<div data-eu-id={brandEuId}>` + 折叠 `<button type="button" data-eu-id={collapseToggleEuId}>` -> 可选搜索 `<button type="button" data-eu-id={searchAction.euId}>` -> `<nav data-eu-id={navEuId}>` -> `<section data-eu-id={group.euId}>` -> `<button type="button" data-eu-id={item.euId} data-route={item.id} aria-current={active ? 'page' : undefined}>` -> 可选 `<div data-eu-id={footerEuId}>`；
  - 绝不在任何按钮 `onClick` 中调用 `stopPropagation()`；内部 `<span>` / `<svg>` / 角标 / 背板绝不设 `data-eu-id`。
  - 当检测到 document 中未挂载 `style#kaiwu-refractive-glass-dock-styles` 时自动用 `<style id="kaiwu-refractive-glass-dock-styles">`（或 `useEffect` / 渲染内联 `<style>`）提供基础层样式，保证无论脱离壳层还是嵌入壳层都能正常样式化。

## 5. 逐步施工步骤
1. 创建 `packages/registry/src/components/refractive-glass-dock/manifest.ts`；
2. 创建 `packages/registry/src/components/refractive-glass-dock/styles.ts`；
3. 创建 `packages/registry/src/components/refractive-glass-dock/glass-primitives.tsx`；
4. 创建 `packages/registry/src/components/refractive-glass-dock/index.tsx` 并重导出 `glass-primitives.tsx` 与 `REFRACTIVE_GLASS_DOCK_CSS`；
5. 检查 TypeScript 严格模式零报错、零 `any`、零 `@kaiwu/*` 违规导入（除 `manifest.ts` 导入 `@kaiwu/core-contracts` 外，组件文件不得导入 `@kaiwu/core-contracts` 运行时值）。

## 6. 边界条件与严禁事项（Don'ts）
- 严禁使用 `window` / `document` 时未做 `typeof window !== 'undefined'` SSR/prerender 守卫（因为 `buildSingleFileHtml` 会在 Node 中 `renderToStaticMarkup` 预渲染组件！）；
- 严禁在 CSS 中写 `!important` 或外部 `url(http...)`；
- 严禁出现禁词（`lorem ipsum`、`placeholder`、`仅供演示`、`示例数据`、`todo`、`mock`）；
- 免跑全量构建与长耗时门禁。

## 7. 秒级自检指令
```powershell
pnpm --filter @kaiwu/registry typecheck
```
（确认 0 TS 错后即刻 commit，不跑 `verify:gate` 或 `bench:dual`。）

## 8. 极简完工回执格式
完工后在当前子分支将白名单 4 个新文件 `git add` & `git commit -m "feat(registry): add refractive-glass-dock primitive and glass utilities"`，确认 `git status --short` 干净，向管控 AGY 发送 `worker_done`（3~5 行：分支名、commit SHA、新建 4 个文件路径、typecheck 结果）。
