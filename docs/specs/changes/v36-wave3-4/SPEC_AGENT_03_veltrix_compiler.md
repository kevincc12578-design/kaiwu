# SPEC_AGENT_03 — Veltrix 单旗舰路线 B（纯 TS 内核 + React 19 视图层）与 `@kaiwu/compiler` 双目标构建

- **Branch Name**: `w34-veltrix-compiler`
- **Agent**: Antigravity（专攻像素级视觉还原、微交互质感与 React 19 组件工程）
- **Master Contract**: 必先通读 `docs/specs/changes/v36-wave3-4/SPEC_00_MASTER_CONTRACT.md`

---

## 1. 任务唯一目标

彻底打破“活体组件库 vs 手写单文件旗舰”两张皮：
1. 在 `packages/registry/src/internal/` 孵化 3 个无框架纯 TS 内部引擎（`theme-engine.ts`、`layout-engine.ts`、`veltrix-metrics.ts`），**严守 Phase 2 再拆独立包纪律与 DOM 写入者唯一铁律**；
2. 将黄金标杆旗舰 **`flagship-veltrix-revenue`** 以 **React 19 + 修正 5 层 `@layer` CSS** 像素级还原为 `@kaiwu/registry` 正式组件 `@kaiwu/veltrix-revenue-dashboard`，并升级 `apps/workbench/templates/v34/flagship-veltrix-revenue/contract.json`（保留 17 个 `data-eu-id`，接入 `'visual'` 域、将 `eu_L2_vx_hero_mrr` 与 `eu_L2_vx_pipeline` 显式升级为 `mutable: 'LOCKED'`，绑定 `componentRef: { registryId: '@kaiwu/veltrix-revenue-dashboard', ... }`）；
3. 升级 `@kaiwu/compiler`（新增依赖 `@kaiwu/fonts`），让同一份 React 19 真源能够同时产出：**① 干净可 `tsc --noEmit` + `vite build` 的 React 源码工程（0 编辑器/IR/门禁胶水）** 与 **② 0 外链内联字体离线单文件 HTML（支持 `mode: 'csr' | 'prerender'` + 局部 `scopedPatchCss` 注入 + `includeBridge` 开关）**！

---

## 2. 文件边界（严守 100% 互斥）

- **必读上下文（只读）**：
  - `docs/specs/changes/v36-wave3-4/SPEC_00_MASTER_CONTRACT.md`
  - `apps/workbench/templates/v34/flagship-veltrix-revenue/template.html`（**像素级视觉参考蓝本，严禁修改或删除该文件，Wave 4 性能基准会拿它当 Vanilla 对照！**）
  - `packages/registry/src/{index,runtime,recipes}.ts`
  - `packages/compiler/src/{index,installer,scaffold,single-file,runtime-entry}.tsx/.ts`
  - `packages/fonts/src/{index,subset}.ts`
- **独占写白名单**：
  - `packages/registry/**`
  - `packages/compiler/**`
  - `apps/workbench/templates/v34/flagship-veltrix-revenue/contract.json`
- **严禁触碰黑名单**：
  - `apps/workbench/templates/v34/flagship-veltrix-revenue/template.html`（只读留作性能对照！）, `apps/workbench/templates/v34/manifest.json`, `apps/workbench/server/**`, `apps/workbench/src/**`, `packages/core-contracts/**`, `packages/kernel/**`, `packages/domains/**`, `packages/verifier/**`, `packages/mcp-server/**`, `scripts/**`, `tests/**`, 根目录 `package.json`, 以及任何历史只读旧仓。

---

## 3. 现状与精确代码锚点

1. `packages/registry/src/index.ts#L5-41`：`getComponentSourceFiles` 仅硬编码读取 `manifest.ts` + `entryFile` + `shared/hooks.ts` + 可选 `webgl-singleton.ts`；需支持打包 `internal/` 模块与组件子目录内全部 `.ts`/`.tsx`/`.css` 文件！
2. `packages/registry/src/runtime.ts#L38-66`：`REGISTRY_MANIFESTS` 与 `COMPONENT_EXPORTS` 当前注册 12 枚组件，需注册第 13 枚 `@kaiwu/veltrix-revenue-dashboard`（`slug: 'veltrix-revenue-dashboard'`）。
3. `packages/compiler/package.json#L1-24`：当前未依赖 `@kaiwu/fonts`，需新增 `"@kaiwu/fonts": "workspace:*"`。
4. `packages/compiler/src/single-file.ts#L25-189`：`buildSingleFileHtml` 未接入 `@kaiwu/fonts` 内联字体，无 `renderMode: 'csr' | 'prerender'`，无 `includeBridge: boolean`，无 `scopedPatchCss?: string`，且 `buildContractAtomCss` 会对对象值误做 `JSON.stringify` 产出非法 CSS！
5. `packages/compiler/src/scaffold.ts#L29-59, L148-325`：`compileProjectScaffold` 缺 `tsconfig.json`、`vite.config.ts`、`scripts: { dev, build, typecheck }`、`devDependencies`；`collectContractCssVars` 同样有对象值 `JSON.stringify` 隐患；`generateNodeJsx` 需把全壳旗舰组件（如 `veltrix-revenue-dashboard`）干净渲染为独立根组件而不带多余占位壳与 `preview-bridge.ts` 胶水（可选仅在 `includeBridge: true` 时生成桥接文件，生产导出默认 `includeBridge: false`！）。
6. `packages/compiler/src/runtime-entry.tsx#L265-308`：外层 `div.kw-root.kw-contract-stage` 硬编码 `padding: 16`，会导致 Veltrix 全出血单屏 `1440×900` 顶部及左右多出 16px 白/黑边并挤爆单屏高度！需对 `veltrix-revenue-dashboard`（或全壳模式）设为 `padding: 0`。

---

## 4. 精确视觉、行为与双编译契约（零省略）

### 4.1 无框架纯 TS 内部引擎（`packages/registry/src/internal/`，0 React 依赖）
1. **`internal/theme-engine.ts`**：
   - 精确内置 Veltrix 5 套调色板（`ember | glacier | mint | lilac | graphite`）与 Dark/Light 双模 Hex 色值（完全还原原 `template.html#L9-135` 精确值：`ember` `#EAB089/#F7E1CD/#FFFDF9/#F0A36C`、`glacier` `#8BC0F5/...`、`mint` `#7EE2BA/...`、`lilac` `#C9A4F5/...`、`graphite` `#B8CE8A/...`，Dark `#07080A/#111215/#F3F4F6`，Light `#F3F2EE/#FFFFFF/#141517`）；
   - 导出 `VELTRIX_COLOR_PROPERTIES`（9 个 `<color>` 属性名）与 `buildVeltrixThemeCss()`（生成 `@property` 声明 + `:root` / `html[data-palette=...]` / `html[data-theme="light"]` 变量规则，全部包在 `@layer tokens` 内！）；
   - 导出 `applyDocumentTheme(doc, { palette, theme })`（同步写入 `documentElement.dataset.palette` / `dataset.theme`）。
2. **`internal/layout-engine.ts`**：
   - 导出 `VeltrixLayoutId = 'classic' | 'spotlight' | 'analyst'`；
   - 导出 `captureChildRects(container: HTMLElement): Map<string, DOMRect>` 与 `playFlipFromRects(container: HTMLElement, firstRects: Map<string, DOMRect>, options: { durationMs?: number; easing?: string; reducedMotion: boolean }): void`；
   - **DOM 所有权铁律**：仅通过 `el.animate([{ transform: ... }, { transform: 'none' }], { duration, easing })` 播放合成动画，`reducedMotion === true` 时 0 动画直接跳过；绝不修改任何节点 DOM 结构或 React 托管属性！
3. **`internal/veltrix-metrics.ts`**：
   - 精确内置 `7D / 30D / 90D` KPI 与 MRR 数据（Net MRR、Active signups、Trial to paid、Monthly target、Expansion MRR、Avg. payback + 12 柱微图 + 28 根频谱柱）；
   - `computePipelineArcs(segments, pathLength = 180, gap = 6.5)`：返回 4 段纯矢量圆弧的 `dasharray` / `dashoffset` 与图例百分比（覆盖 `Stages / Channels / Tiers` 3 Tab）；
   - `computeRevenueMixColumns(months: 6 | 12)`：返回 6/12 月 4 段（Enterprise/Mid-market/Growth/Starter）堆叠柱比例与 Tooltip 数值；
   - `filterMovements(items, { filter: 'all' | 'growth' | 'churn', query: string })`；
   - `animateMetricText(el: HTMLElement | null, from: number, to: number, format: (v: number) => string, options: { durationMs?: number; reducedMotion: boolean }): () => void`（独立叶子节点 `textContent` 共享 `rAF` 缓动，返回清理函数，0 React 重渲染）。

### 4.2 Veltrix React 19 唯一视图层（`packages/registry/src/components/veltrix-revenue-dashboard/`）
- 拆分为清晰的模块化文件（每文件 `<= 450L`）：
  - `manifest.ts`：注册 `@kaiwu/veltrix-revenue-dashboard`（`slug: 'veltrix-revenue-dashboard'`、`defaultEuRole: 'application'`、声明控制项 `palette` / `layout` / `range` / `theme`、`tokensRequired` 包含关键 `--vx-*` 变量）；
  - `styles.ts`：导出 `VELTRIX_STYLES_CSS`（**严格 5 层 Cascade**：`@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;`！所有规则全部入层、0 无层规则、0 `!important`！在 `@layer locked-eu-guard` 中锁死 `[data-eu-mutable="LOCKED"]` 保护样式，在 `@layer base-layout` 中完整还原 `classic / spotlight / analyst` 三布局与 `<= 1120px` / `<= 640px` 断点、Topbar 高度 `<= 56px`（`<= 6.5%` 远低于 `10%` V-01 门槛）、`1440×900` 单屏三列齐底（`firstFoldDocRatio <= 1.15`）、全部文本对比度 `>= 4.5:1` / 大字 `>= 3:1`（`V-02` 0 违规）及零裁切（`V-03` 0 违规）！）；
  - `VeltrixCharts.tsx`：纯矢量半圆弧仪表（`eu_L2_vx_pipeline`，标 `data-eu-mutable="LOCKED"`）+ 圆角堆叠柱与智能防越界 Tooltip（`eu_L2_vx_revenue_mix`）；
  - `VeltrixCustomizeDialog.tsx`：Customize 弹窗（`eu_L1_vx_customize_dialog`，带双向 `Tab/Shift+Tab` 焦点环、`Escape` 与 Scrim 关闭并精确焦点归还至 `eu_L2_vx_customize_btn`、5 色板点 + 3 布局 SVG 缩略图 + Reset 按钮）；
  - `index.tsx`：主组件 `VeltrixRevenueDashboard`（完整挂载全部 17 个 `data-eu-id`，为 `eu_L2_vx_hero_mrr` 与 `eu_L2_vx_pipeline` 显式输出 `data-eu-mutable="LOCKED"`，其余卡片输出 `data-eu-mutable="OPEN"`，在 `useLayoutEffect` 中通过 `layout-engine` 执行布局切换 FLIP，支持 4 条因果边交互：`7D/30D/90D` Tablist、顶部搜索与 `All/Growth/Churn` 筛选、Customize 弹窗开关与焦点归还、Export CSV Toast 状态提示）。
- **升级 `apps/workbench/templates/v34/flagship-veltrix-revenue/contract.json`**：
  - `schemaVersion: "3.6.0"`, `revision: "v36-0001"`；
  - `activeDomains: ["uiux", "visual"]`（首个接入 `V-Gate` 黄金标杆旗舰！）；
  - 根节点 `eu_L0_vx_workspace` 绑定 `componentRef: { registryId: '@kaiwu/veltrix-revenue-dashboard', versionRange: '^3.6.0', variant: 'classic', paramOverrides: { palette: 'ember', layout: 'classic', range: '30D', theme: 'dark' } }`；
  - 将 **`eu_L2_vx_hero_mrr`** 与 **`eu_L2_vx_pipeline`** 的 `mutable` 设为 **`'LOCKED'`**（保持其余卡片 `'OPEN'`，根节点 `'SLOT_ONLY'`）；
  - 4 条因果边中至少 2 条附带精准 `replayPlan`（如 `edge-vx-range-state` 点击 `7D` Tab 断言 MRR 文本变化、`edge-vx-customize-open` 点击 Customize 按钮断言弹窗可见属性）以证明声明式回放！
  - 确保通过 `EUContractGraphSchema.parse()`（含 `superRefine` 全部 5 项校验）！

### 4.3 `@kaiwu/compiler` 双目标构建升级
1. `packages/compiler/package.json`：新增 `"@kaiwu/fonts": "workspace:*"`；
2. `packages/compiler/src/single-file.ts`：
   ```ts
   export interface BuildSingleFileOptions {
     contract: EUContractGraph;
     paramOverridesByEuId?: Record<string, Record<string, number | string | boolean>>;
     mode?: 'light' | 'dark';
     lowGpu?: boolean;
     renderMode?: 'csr' | 'prerender';       // 默认 'csr'
     fontMode?: 'inline' | 'link' | 'none';  // 默认 'inline'（自动通过 @kaiwu/fonts 精准裁剪内联）
     includeBridge?: boolean;                // 默认 false（生产离线导出零桥接胶水；工作台预览传 true）
     scopedPatchCss?: string;                // 可选注入的 @layer patch-eu { @scope ... } 局部 Patch CSS
     controlOrigin?: string;                 // 仅 includeBridge=true 时使用
   }
   ```
   - `renderMode === 'prerender'` 时，在 Node 侧用 `react-dom/server` `renderToString` 预渲染静态 HTML 写入 `#kaiwu-app`，客户端 `runtime-entry.tsx` 检测 `#kaiwu-app.childElementCount > 0` 时调用 `hydrateRoot` 否则 `createRoot`；
   - 若契约包含 `@kaiwu/veltrix-revenue-dashboard`，内联 `VELTRIX_STYLES_CSS` 并保留 `<!-- KAIWU_V35_FONTS -->` 经 `injectInlineFonts`（`fontMode === 'inline'`）或 `injectFontsLink`（`fontMode === 'link'`）自动嵌入精准裁剪的离线字体；
   - 剥离对象值 Atom（仅对 `string | number` 写 CSS 变量，防止非法 JSON 污染样式）；
   - `runtime-entry.tsx`：当根节点为 `@kaiwu/veltrix-revenue-dashboard` 时，`div.kw-contract-stage` 使用 `padding: 0` 全出血渲染，且当 `bootstrap.includeBridge === false` 时完全不初始化 `MessageChannel` 桥接。
3. `packages/compiler/src/scaffold.ts`：
   - `compileProjectScaffold(rawContract, options?: { includeBridge?: boolean; scopedPatchCss?: string })`（默认 `includeBridge: false`）：
     - 产出完整可直接 `pnpm/npm` 编译的 React 19 + Vite 6 + TypeScript 5 源码工程：`package.json`（含 `scripts: { dev, build, typecheck }`、`dependencies`、`devDependencies`）、`tsconfig.json`、`vite.config.ts`、`index.html`、`src/main.tsx`、`src/App.tsx`、`src/styles/kaiwu-tokens.css`（及如有 `scopedPatchCss` 则输出 `src/styles/kaiwu-patch.css` 并在 `main.tsx` 导入）、以及全部 `src/components/**` 与 `src/internal/**` 源码文件；
     - 严禁导出任何 `@kaiwu/kernel`、`@kaiwu/verifier`、`@kaiwu/core-contracts` 运行期解释器或工作台编辑器代码！

---

## 5. 逐步施工步骤

1. 在 `packages/registry/src/internal/` 创建 `theme-engine.ts`、`layout-engine.ts`、`veltrix-metrics.ts`。
2. 在 `packages/registry/src/components/veltrix-revenue-dashboard/` 创建 `manifest.ts`、`styles.ts`、`VeltrixCharts.tsx`、`VeltrixCustomizeDialog.tsx`、`index.tsx`；更新 `packages/registry/src/{runtime,index}.ts`（扩展 `getComponentSourceFiles` 支持递归收集组件目录与 `internal/` 模块）。
3. 更新 `apps/workbench/templates/v34/flagship-veltrix-revenue/contract.json`（`3.6.0`、`visual` 域、`LOCKED` 节点、绑定 `@kaiwu/veltrix-revenue-dashboard`、`replayPlan`）。
4. 更新 `packages/compiler/package.json` 与 `packages/compiler/src/{installer,scaffold,single-file,runtime-entry,index}.ts/.tsx` 打通双目标构建 + 离线字体子集内联 + `csr/prerender` + `scopedPatchCss`。
5. 更新/新增 `packages/registry/tests/` 与 `packages/compiler/tests/` 单元测试（确保原有 12 组件测试全过 + 新增 Veltrix 组件与双目标导出单测）。

---

## 6. 边界条件与严禁事项

- **绝对禁止修改或删除 `apps/workbench/templates/v34/flagship-veltrix-revenue/template.html`**（留作 Wave 4 性能基准 Vanilla 对照样本！）；
- **零外链 / 零占位词 / 零 `!important` / 零无层 CSS**；
- `VELTRIX_STYLES_CSS` 必须包含 `@media (prefers-reduced-motion: reduce)` 与 `html[data-reduced-motion="true"]` 动效清零规则；
- **免跑重验收**：严禁跑 Playwright 或 `pnpm verify:gate`（留给管控总管合入 4 路后统一跑）。

---

## 7. 秒级自检指令

```powershell
git status --short
git diff --stat
```

---

## 8. 完工回执要求

将白名单内全部改动做一次干净 `git commit` 到 `w34-veltrix-compiler` 分支，向管控总管发送 `worker_done`，3~5 行汇报分支名、commit SHA、改动文件列表与自检结果。
