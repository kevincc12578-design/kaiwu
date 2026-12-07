# SPEC_00 · 开物 v3.6 Batch 2 全量升级总契约（`v36-batch2-full-upgrade`）

- **Status**: `Done`（合入 Commit `48845a5`，14/14 门禁实测全绿，8/8 `v36-dual` 100/100 语义与双产物 Ed25519 签发通过，全仓 32 模板 0 裸名）
- **Owner**: Orca Master（架构总设计师）
- **Version Baseline**: `3.6.0-phase3`（保持主版本号 `3.6.0-phase3` 不漂移，所有 `checkVersionConsistency` 18 处标记维持一致）
- **Scope**: 方案 2 · 全量升级（全仓 32 套模板语义名与 EU 树 UI 六档色阶治理 + Batch 2 三套经典折光玻璃侧栏旗舰全量升格为 `v36-dual` 双轨全语义旗舰）

---

## 1. 架构总览、核心目标、非目标与绝对红线

### 1.1 核心目标
1. **彻底根治全仓裸 ID 展示名与模糊重名**：
   - 全仓 32 套模板中全部 **92 个裸 `/eu_L\d+_/` 展示名**、**34 组同模板模糊重名**（如 3 个同名 `"Code XR"`）与 **13 个泛化 `分组 #N`** 全部升级为清晰、唯一、人类可读的中文语义名；
   - 在 `packages/core-contracts` 新增 `findRawEuDisplayNameViolations()` 并在 `scripts/check-architecture.ts` 固化为第 19 条架构硬守卫（全仓 32 套 `0` 裸 ID 展示名）。
2. **EU 语义骨架可视化升级**：
   - 将工作台左侧 `EU 语义骨架 (L0~L5)`（`LeftExplorer.tsx` + `styles.css`）的 6 档层级徽章从单色粉红透明渐变升级为高辨识度 **6 档语义色系**（浅/深双模精确量化），附单行 `L0–L5` 色阶图例条与完整 `level · label | nodeKind | id` tooltip。
3. **反哺可复用折光玻璃原语 `@kaiwu/refractive-glass-dock`**：
   - 零模板特判抽离公共折光玻璃磁吸侧栏与共享微件工具（`useGlassSheen`、`SlidingSegmentedControl`、`OrbitProgressArc`），全部放置于 `packages/registry/src/components/refractive-glass-dock/` 目录以保证 `getComponentSourceFiles()` 自动脱壳打包，零 `@kaiwu/*` 泄漏。
4. **Batch 2 三套折光玻璃旗舰全量升格 `v36-dual`（总数 `5 → 8`，组件总数 `23 → 27`）**：
   - 原地升格 `v34-code-xr`（`@kaiwu/code-xr-workspace`）、`v34-haven-admin`（`@kaiwu/haven-admin-workspace`）、`v34-refract-crm`（`@kaiwu/refract-crm-workspace`）；
   - **彻底解决侧栏导航点击粒度问题**：三套旗舰的侧栏全部路由图标（Code XR 8 枚、Haven 9 枚、Refract 9 枚）全部拥有独立 `L4` 中文语义 EU 节点，严格遵循 `L0 → L1 → L2 → L3 → L4` 连续层级与 `GN-01` 出度 `<= 7`，点击任意路由图标既切换主舞台视图，又向工作台精准冒泡选中对应 `L4` 节点；
   - 三套旗舰均支持多色板 + 深浅双模（消费 `@kaiwu/theme-engine`）、真实 WAAPI FLIP 布局重排（消费 `@kaiwu/layout-engine`）、零畸变数字滚轮（复用 `@kaiwu/exact-glyph-reel`）、改 `atoms.narrative` 实时驱动双轨生成内容变化、语义健康分 **`100/100`**、双产物（离线 HTML + 脱壳 React 19）**Ed25519 Tier 2 离线验签通过**、`12/12` 规则全绿。

### 1.2 非目标
- 不升级除 `v34-code-xr` / `v34-haven-admin` / `v34-refract-crm` 外的其他 24 套 `legacy-html` 模板为 `v36-dual`（其余 24 套本轮只清洗 `contract.json` 的展示名 `name`，不动其 `id`、`level` 与 `template.html`）。
- 不修改全局版本号 `3.6.0-phase3`。
- 不修改工作台常驻端口 `4360/4361` 进程（自动化验真一律使用动态端口 `0`）。

### 1.3 绝对红线（违者直接拒收）
1. **全部 32 份 `template.html` 零字节不可改动**！特别是 8 套 `v36-dual` 旗舰的规范化 LF SHA-256 必须 100% 恒等：
   - `flagship-veltrix-revenue`: `7cd71f0218a0f3ef0289f24d10c89aefdcb646150d23d63542e3ccde1e08f241`
   - `flagship-talmo-studio`: `50d47dc12353c561cafa5e750f1e2b8a9ccd2aa9937347486a653dd343614284`
   - `flagship-edith-monitor`: `47a6305a47ddf7bdc516d537fea78054197a68b497b143f53b309840b9fd5625`
   - `flagship-quadrupole-field`: `2a29da5aa0cc7d6c5317ffe5b5851744689a845c7cba9e725eee286c7df173b6`
   - `flagship-kinetic-loaders-18`: `f82ace4e774d572305f834b4667d14b451371fd9bd214804840af2881a394927`
   - `v34-code-xr`: `b65439ec51c10f110ea2c55ba46e4571121e591daab5f78f8fac76447f5c1df4`
   - `v34-haven-admin`: `2dc631a3182f5662a94137248cb584e033607dd122d6dcd4532d11362e875de3`
   - `v34-refract-crm`: `c014f3ccbc6441d784dae593dd034432d5ee369e8fd3cf4fc6fd7bf5ebd5bcee`
2. **三处本地只读历史旧仓零污染**：
   - `D:\gemini库\开物v3.3` `HEAD = 2557835e013e898bf61414165bb83e0811e214d7`
   - `D:\orca库\开物v3.5\开物v3.5` `HEAD = bfc3736d81f9789cb39a87677e463c75b5a38828` 且 `git status --porcelain -z === "?? docs/KAIWU_V36_KICKOFF.md\0"`
   - `D:\gemini库\开物v3.2代码审查\Scrolltide3DComponents.tsx` `SHA-256 = 18dbcd1f3cdd02649ab7cc9efc2b989e1a8d91eec951aa1b8a21cda6df1e43d4`
3. **零模板特判红线**：严禁在 `packages/compiler/src`、`packages/theme-engine/src`、`packages/layout-engine/src`、`packages/registry/src/components/refractive-glass-dock` 中出现 `code[-_]?xr|haven|refract` 或 `--(?:cx|hv|rf)-` 等任何旗舰特判标识符。
4. **工作台服务端模块行数红线**：严禁修改 `apps/workbench/server/index.ts`（549/550）、`preview-renderer.ts`（148/150）、`preview/shell-renderer.ts`（524/550）及其他服务端文件（新 3 套 `v36-dual` 旗舰自动走通用 `SELF_CONTAINED_SHELL_IDS` 渲染链路，无需触碰任何服务端文件）。
5. **零外网、零非允许位图、零禁词、零 `!important`、零 `.kaiwu-data` 入库**：所有新组件 0 外部 URL、0 `data:image/webp` / `png` 位图贴皮（背景纯 CSS 渐变、头像纯 SVG 矢量首字母）、0 面向用户的 `lorem ipsum`/`placeholder`/`仅供演示`/`示例数据`/`todo`/`mock` 字样、5 层 CSS 严禁 `!important`。
6. **锁区几何流防坑铁律**：严禁对任何 `LOCKED` EU 节点或其祖先使用 `position: fixed`，保证 `checkLockedGeometry` 在给可修补祖先加 `:scope { margin-block-start: 140px; }` 时被锁节点必然产生 `> 100px` 矩形位移并被后端准确 422 拒收。
7. **首屏 DOM 唯一性与高比底线**：
   - 每个 `rendered: true` 的 EU 节点在默认首屏 DOM 中必须**精确出现 1 次**（含默认闭合态 `<dialog>` / toast 容器，用 `data-state="closed"` 挂载但不可卸载）；
   - `1440×900` 默认首屏下：文档高比 `<= 1.45`（目标 `<= 1.32`，即文档高 `<= 1188px`）、顶栏高比 `<= 0.10`（目标 `<= 72px`）、正文对比度 `>= 5.0:1`（超 WCAG AA 4.5:1）、大字 `>= 3.5:1`、0 水平溢出（1440 / 768 / 390）、0 零尺寸可交互控件。

---

## 2. 冻结路由与目录拓扑契约

### 2.1 新增组件包目录（全部在 `packages/registry/src/components/` 下）
| 组件 ID | 目录路径 | 导出主符号（严格等于 `toPascalCase(slug)`） | 类别 | `shellMeta.selfContained` |
|---|---|---|---|---|
| `@kaiwu/refractive-glass-dock` | `packages/registry/src/components/refractive-glass-dock/` | `RefractiveGlassDock` | `primitives` | `false`（省略 `shellMeta`） |
| `@kaiwu/code-xr-workspace` | `packages/registry/src/components/code-xr-workspace/` | `CodeXrWorkspace` | `shell-patterns` | `true` |
| `@kaiwu/haven-admin-workspace` | `packages/registry/src/components/haven-admin-workspace/` | `HavenAdminWorkspace` | `shell-patterns` | `true` |
| `@kaiwu/refract-crm-workspace` | `packages/registry/src/components/refract-crm-workspace/` | `RefractCrmWorkspace` | `shell-patterns` | `true` |

### 2.2 共享微件放置约束（极其重要！）
- `useGlassSheen`、`SlidingSegmentedControl`、`OrbitProgressArc` **必须放置于** `packages/registry/src/components/refractive-glass-dock/glass-primitives.tsx` 并由 `components/refractive-glass-dock/index.tsx` 重导出。
- 原因：`packages/registry/src/index.ts` 的 `getComponentSourceFiles()` 自动递归收集 `components/<slug>/**/*.{ts,tsx,css}` 与 `registryDependencies` 目录下的全部文件，不自动扫描 `shared/` 下新增文件。三套旗舰均声明 `registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel']` 并通过 `../refractive-glass-dock/index.js` 导入，即可 100% 零改动通过脱壳独立 React 19 构建。

---

## 3. 全量零省略数据 Schema 与冻结契约

### 3.1 新增内核展示名校验函数（`packages/core-contracts/src/eu-level.ts`）
```ts
export interface RawEuDisplayNameViolation {
  euId: string;
  name: string;
  message: string;
}

export const RAW_EU_ID_NAME_PATTERN = /\beu_L\d+_[a-zA-Z0-9_]+/;

export function findRawEuDisplayNameViolations(
  graph: Pick<EUContractGraph, 'nodes'>,
): RawEuDisplayNameViolation[]
```
- 规则：遍历 `graph.nodes`，凡 `RAW_EU_ID_NAME_PATTERN.test(node.name)` 为 `true`（或 `node.name.trim().length === 0`），记录一条 `RawEuDisplayNameViolation`。
- 从 `packages/core-contracts/src/index.ts` 导出 `RAW_EU_ID_NAME_PATTERN`、`findRawEuDisplayNameViolations` 与 `type RawEuDisplayNameViolation`。
- `scripts/check-architecture.ts` 新增 `checkTemplateEuDisplayNames()`：遍历 `manifest.json` 全部 32 套模板的 `contract.json`，断言 `findRawEuDisplayNameViolations(graph).length === 0`，全部通过后打印 `[PASS] All 32 templates use human-readable EU display names (0 raw eu_L* identifiers)`。

### 3.2 `@kaiwu/refractive-glass-dock` 精确 Props & CSS 令牌契约
```ts
export interface DockRouteItem {
  readonly id: string;
  readonly label: string;
  readonly icon: React.ReactNode;
  readonly euId: string;
  readonly badge?: number | string;
  readonly badgeTone?: 'neutral' | 'hot' | 'accent';
  readonly disabled?: boolean;
}

export interface DockRouteGroup {
  readonly id: string;
  readonly label?: string;
  readonly euId: string;
  readonly showHeader?: boolean;
  readonly items: readonly DockRouteItem[];
}

export interface DockSearchAction {
  readonly label: string;
  readonly shortcut?: string;
  readonly icon?: React.ReactNode;
  readonly euId: string;
  readonly onClick: () => void;
}

export interface DockPhysicsConfig {
  readonly kernel?: 'gaussian' | 'smoothstep';
  readonly radiusPx?: number;
  readonly maxScale?: number;
  readonly backplateScaleGain?: number;
}

export interface RefractiveGlassDockProps {
  readonly euId?: string;
  readonly navEuId?: string;
  readonly groups: readonly DockRouteGroup[];
  readonly activeRouteId: string;
  readonly onSelectRoute: (routeId: string) => void;
  readonly mode?: 'collapsible-sidebar' | 'icon-rail';
  readonly collapsed?: boolean;
  readonly onToggleCollapse?: (next: boolean) => void;
  readonly collapseToggleEuId?: string;
  readonly collapseLabels?: { readonly expand: string; readonly collapse: string };
  readonly brandSlot?: React.ReactNode;
  readonly brandEuId?: string;
  readonly searchAction?: DockSearchAction;
  readonly footerSlot?: React.ReactNode;
  readonly footerEuId?: string;
  readonly physics?: DockPhysicsConfig;
  readonly ariaLabel?: string;
  readonly className?: string;
  readonly reducedMotion?: boolean;
  readonly lowGpu?: boolean;
}
```
- **事件与 DOM 绑定铁律**：
  1. `<aside data-eu-id={euId} className={...} data-dock-mode={mode} data-collapsed={collapsed ? 'true' : 'false'}>`；
  2. 品牌区（若传 `brandSlot`）包裹 `<div data-eu-id={brandEuId}>`；折叠按钮（若传 `onToggleCollapse`）渲染 `<button type="button" data-eu-id={collapseToggleEuId} data-state={collapsed ? 'collapsed' : 'expanded'} aria-expanded={!collapsed}>`；
  3. 搜索按钮（若传 `searchAction`）渲染 `<button type="button" data-eu-id={searchAction.euId}>`；
  4. 路由容器 `<nav data-eu-id={navEuId} aria-label={ariaLabel}>` 内渲染每个 `<section data-eu-id={group.euId}>`，内部每个路由渲染 `<button type="button" data-eu-id={item.euId} data-route={item.id} aria-current={active ? 'page' : undefined}>`；
  5. **严禁**在任何路由按钮 `onClick` 中调用 `event.stopPropagation()`，确保事件自然冒泡至工作台 `preview-bridge` 精准选中该 `L4` 节点；按钮内图标、文字、角标与发光背板均不得携带 `data-eu-id` 且背板 `pointer-events: none`；
  6. 折叠态下所有路由按钮保持 `min-width: 44px; min-height: 40px` 非零尺寸（仅隐藏 `.kw-dock-label` / `.kw-dock-group-title` 文本，保留 `title` 和 `aria-label` 与悬浮 tooltip）。
- **公共 `--kw-dock-*` CSS 变量**（无任何模板前缀）：
  `--kw-dock-bg`, `--kw-dock-border`, `--kw-dock-shadow`, `--kw-dock-blur`, `--kw-dock-radius`, `--kw-dock-ink`, `--kw-dock-ink-muted`, `--kw-dock-hover-bg`, `--kw-dock-active-bg`, `--kw-dock-active-ink`, `--kw-dock-active-border`, `--kw-dock-backplate-bg`, `--kw-dock-badge-bg`, `--kw-dock-badge-ink`, `--kw-dock-badge-hot-bg`, `--kw-dock-badge-hot-ink`, `--kw-dock-w-expanded`, `--kw-dock-w-collapsed`, `--kw-dock-dur`。

### 3.3 Batch 2 三套 `v36-dual` 旗舰冻结精确数值与接线契约

> **以下数值表为 Wave 2 四路分支共享的单一真相源！Worker 4/5/6/7 必须逐字精确对齐，不得私自更改任何 ID、导出名、选择器、布局值或计数！**

| 维度 | `v34-code-xr` | `v34-haven-admin` | `v34-refract-crm` |
|---|---|---|---|
| `projectId` | `v34-code-xr` | `v34-haven-admin` | `v34-refract-crm` |
| 组件 ID / 导出符号 | `@kaiwu/code-xr-workspace` / `CodeXrWorkspace` | `@kaiwu/haven-admin-workspace` / `HavenAdminWorkspace` | `@kaiwu/refract-crm-workspace` / `RefractCrmWorkspace` |
| `manifest.ts` 常量 | `CODE_XR_TOKENS_REQUIRED`, `codeXrWorkspaceManifest` | `HAVEN_TOKENS_REQUIRED`, `havenAdminWorkspaceManifest` | `REFRACT_TOKENS_REQUIRED`, `refractCrmWorkspaceManifest` |
| `styles.ts` 常量 | `CODE_XR_STYLES_CSS` | `HAVEN_STYLES_CSS` | `REFRACT_STYLES_CSS` |
| `shellMeta.styleId` / `styleFilename` | `kaiwu-code-xr-styles` / `code-xr.css` | `kaiwu-haven-styles` / `haven.css` | `kaiwu-refract-styles` / `refract.css` |
| `shellMeta.htmlLang` | `zh-CN` | `en` | `en` |
| `shellMeta.htmlAttrMap` | `{ theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' }` | `{ theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' }` | `{ theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' }` |
| `shellMeta.defaultHtmlAttrs` | `{ 'data-theme': 'light', 'data-palette': 'terracotta-glass', 'data-layout': 'studio' }` | `{ 'data-theme': 'dark', 'data-palette': 'glacier-glass', 'data-layout': 'bento' }` | `{ 'data-theme': 'dark', 'data-palette': 'prism-amber', 'data-layout': 'pipeline' }` |
| `controls.theme` / `palette` / `layout` | `['light','dark']` / `['terracotta-glass','cobalt-frost','jade-linen']` / `['studio','focus','compact']` | `['dark','light']` / `['glacier-glass','obsidian-mint','alabaster-ice']` / `['bento','focus','ops']` | `['dark','light']` / `['prism-amber','cyan-quartz','linen-coral']` / `['pipeline','focus','compact']` |
| `schemaVersion` / `revision` | `3.6.0` / `v36-0001` | `3.6.0` / `v36-0001` | `3.6.0` / `v36-0001` |
| `activeDomains` / 规则数 | `['uiux', 'visual']` / `12 / 12` | `['uiux', 'visual']` / `12 / 12` | `['uiux', 'visual']` / `12 / 12` |
| 精确 EU 节点总数 `euCount` | **`41`**（含 8 独立 L4 侧栏路由） | **`41`**（含 9 独立 L4 侧栏路由） | **`38`**（含 9 独立 L4 侧栏路由） |
| 精确 `cssVar` 原子总数 `tokenCount` | **`20`**（均为 `--cx-*`） | **`20`**（均为 `--hv-*`） | **`20`**（均为 `--rf-*`） |
| 可回放因果边数量 | **`5`**（>= 4） | **`5`**（>= 4） | **`5`**（>= 4） |
| 锁区节点（`mutable: 'LOCKED'`，均≥2） | `eu_L2_cx_route_dock`, `eu_L3_cx_sprint_hero` | `eu_L2_hv_route_dock`, `eu_L3_hv_target_dial` | `eu_L2_rf_route_dock`, `eu_L3_rf_revenue_chart` |
| 必填可编辑 `atoms.narrative` Key（共 2 对直驱验收） | `cx.narrative.greeting_title`, `cx.narrative.sprint_summary` | `hv.narrative.stage_title`, `hv.narrative.target_summary` | `rf.narrative.stage_title`, `rf.narrative.quota_summary` |
| 主锚点选择器（`probe.anchor`） | `#cx-greeting-title` | `#hv-stage-title` | `#rf-stage-title` |
| 主题切换按钮选择器（`themeSelectors`） | `#cx-theme-toggle` | `#hv-theme-toggle` | `#rf-theme-toggle` |
| 布局切换按钮选择器（`flipSteps.trigger`） | `button[data-layout-choice="focus"]`, `button[data-layout-choice="compact"]` | `button[data-layout-choice="focus"]`, `button[data-layout-choice="ops"]` | `button[data-layout-choice="focus"]`, `button[data-layout-choice="compact"]` |
| FLIP 作用域选择器（`flipSteps.scope` & `stateScope`） | `[data-eu-id="eu_L1_cx_stage"]` | `[data-eu-id="eu_L1_hv_stage"]` | `[data-eu-id="eu_L1_rf_stage"]` |
| `bench:dual` 报告文件名 | `code-xr-dual-bench.json` | `haven-dual-bench.json` | `refract-dual-bench.json` |
| 弹窗触发器 & 打开态选择器（用于 `interactiveShot` & 交互门禁） | 触发：`[data-eu-id="eu_L2_cx_search_orb"]`，弹窗：`dialog[data-eu-id="eu_L1_cx_dialog"][open]` | 触发：`[data-eu-id="eu_L3_hv_settings_btn"]`，弹窗：`dialog[data-eu-id="eu_L1_hv_dialog"][open]` | 触发：`[data-eu-id="eu_L3_rf_cmd_trigger"]`，弹窗：`dialog[data-eu-id="eu_L1_rf_dialog"][open]` |

### 3.4 三套旗舰精准 EU 树节点清单（全部 `rendered: true`，全部满足 `GN-01` 出度 `<= 7` & 连续 `L0..L4`）

#### A. `v34-code-xr`（41 节点，根 `eu_L0_cx_workspace`）
- `L0`: `eu_L0_cx_workspace`（Code XR 折光玻璃工作台，`workspace.shell`，`SLOT_ONLY`，`templateSlot: "slot-root"`，`componentRef: @kaiwu/code-xr-workspace`）
  - `L1`: `eu_L1_cx_nav_dock`（左侧折光磁吸侧栏，`chrome.nav`，`OPEN`）
    - `L2`: `eu_L2_cx_brand_head`（侧栏品牌与折叠头，`chrome.brand`，`OPEN`）
      - `L3`: `eu_L3_cx_brand_identity`（Code XR 品牌标识，`chrome.brand`，`OPEN`）
      - `L3`: `eu_L3_cx_rail_collapse`（侧栏收起展开键，`chrome.action`，`OPEN`）
    - `L2`: `eu_L2_cx_search_orb`（虹彩光球全局检索，`chrome.search`，`OPEN`）
    - `L2`: `eu_L2_cx_route_dock`（侧栏路由磁吸分组坞，`chrome.nav`，`LOCKED`）
      - `L3`: `eu_L3_cx_grp_primary`（主导航路由组，`chrome.nav`，`OPEN`）
        - `L4`: `eu_L4_cx_route_dashboard`（总览，`chrome.action`，`OPEN`）
        - `L4`: `eu_L4_cx_route_analytics`（数据分析，`chrome.action`，`OPEN`）
        - `L4`: `eu_L4_cx_route_team`（团队成员，`chrome.action`，`OPEN`）
        - `L4`: `eu_L4_cx_route_schedule`（日程安排，`chrome.action`，`OPEN`）
      - `L3`: `eu_L3_cx_grp_workspace`（工作区协作组，`chrome.nav`，`OPEN`）
        - `L4`: `eu_L4_cx_route_media`（媒体与文件，`chrome.action`，`OPEN`）
        - `L4`: `eu_L4_cx_route_inbox`（收件箱，`chrome.action`，`OPEN`）
        - `L4`: `eu_L4_cx_route_activity`（动态日志，`chrome.action`，`OPEN`）
      - `L3`: `eu_L3_cx_grp_system`（系统设置组，`chrome.nav`，`OPEN`）
        - `L4`: `eu_L4_cx_route_settings`（偏好设置，`chrome.action`，`OPEN`）
    - `L2`: `eu_L2_cx_sidebar_footer`（侧栏通知与账户底栏，`chrome.nav`，`OPEN`）
      - `L3`: `eu_L3_cx_notifications_btn`（消息通知入口，`chrome.action`，`OPEN`）
      - `L3`: `eu_L3_cx_profile_btn`（工作室账户入口，`chrome.action`，`OPEN`）
  - `L1`: `eu_L1_cx_stage`（折光玻璃主工作台，`workbench.stage`，`OPEN`，`templateSlot: "primary_surface"`）
    - `L2`: `eu_L2_cx_page_header`（工作台问候与控制顶栏，`chrome.topbar`，`OPEN`）
      - `L3`: `eu_L3_cx_heading_copy`（当前视图标题与摘要，`chrome.brand`，`OPEN`）
      - `L3`: `eu_L3_cx_heading_actions`（主题色板与布局切换栏，`chrome.action`，`OPEN`）
    - `L2`: `eu_L2_cx_hero_band`（冲刺与周历首屏带，`workbench.stage`，`OPEN`）
      - `L3`: `eu_L3_cx_sprint_hero`（第 24 期冲刺主视觉卡，`workbench.focal_metric`，`LOCKED`）
        - `L4`: `eu_L4_cx_sprint_stats`（冲刺交付率与成员统计，`workbench.kpi_strip`，`OPEN`）
        - `L4`: `eu_L4_cx_orbit_wheel`（冲刺进度轨道环，`workbench.focal_metric`，`OPEN`）
      - `L3`: `eu_L3_cx_studio_calendar`（工作室周历卡片，`workbench.timeline_board`，`OPEN`）
        - `L4`: `eu_L4_cx_week_picker`（当周日期选择器，`chrome.nav`，`OPEN`）
        - `L4`: `eu_L4_cx_event_list`（当日日程事件流，`workbench.feed_list`，`OPEN`）
    - `L2`: `eu_L2_cx_kpi_strip`（核心经营指标四联卡，`workbench.kpi_strip`，`OPEN`）
    - `L2`: `eu_L2_cx_quick_actions`（高频快捷操作网格，`workbench.feed_list`，`OPEN`）
    - `L2`: `eu_L2_cx_revenue_band`（营收与渠道双图分析带，`workbench.stage`，`OPEN`）
      - `L3`: `eu_L3_cx_revenue_chart`（月度利润与成本双柱卡，`workbench.chart_panel`，`OPEN`）
        - `L4`: `eu_L4_cx_range_segments`（统计周期分段器，`chrome.nav`，`OPEN`）
        - `L4`: `eu_L4_cx_dual_bars`（利润与成本柱状图画布，`workbench.chart_panel`，`OPEN`）
      - `L3`: `eu_L3_cx_channel_donut`（各渠道营收分布环形卡，`workbench.chart_panel`，`OPEN`）
  - `L1`: `eu_L1_cx_dialog`（全局检索与表单弹窗，`overlay.dialog`，`OPEN`）
  - `L1`: `eu_L1_cx_toast`（工作台实时反馈提示条，`feedback.toast`，`OPEN`）

> 节点总数复核：`1 + (1+4+9+8) + (1+5+6+4) + 2 = 1 + 22 + 16 + 2 = 41`。完美匹配！

#### B. `v34-haven-admin`（41 节点，根 `eu_L0_hv_workspace`）
- `L0`: `eu_L0_hv_workspace`（Haven 空间玻璃管理台，`workspace.shell`，`SLOT_ONLY`，`templateSlot: "slot-root"`，`componentRef: @kaiwu/haven-admin-workspace`）
  - `L1`: `eu_L1_hv_nav_rail`（左侧空间图标磁吸导轨，`chrome.nav`，`OPEN`）
    - `L2`: `eu_L2_hv_route_dock`（九路图标导航导轨区，`chrome.nav`，`LOCKED`）
      - `L3`: `eu_L3_hv_grp_core`（核心运营导航组，`chrome.nav`，`OPEN`）
        - `L4`: `eu_L4_hv_route_overview`（首页总览，`chrome.action`，`OPEN`）
        - `L4`: `eu_L4_hv_route_search`（全局检索，`chrome.action`，`OPEN`）
        - `L4`: `eu_L4_hv_route_orders`（订单履约，`chrome.action`，`OPEN`）
      - `L3`: `eu_L3_hv_grp_commerce`（商业目录导航组，`chrome.nav`，`OPEN`）
        - `L4`: `eu_L4_hv_route_products`（产品目录，`chrome.action`，`OPEN`）
        - `L4`: `eu_L4_hv_route_customers`（客户健康，`chrome.action`，`OPEN`）
        - `L4`: `eu_L4_hv_route_apps`（集成模块，`chrome.action`，`OPEN`）
      - `L3`: `eu_L3_hv_grp_collab`（协同分析导航组，`chrome.nav`，`OPEN`）
        - `L4`: `eu_L4_hv_route_messages`（消息收件箱，`chrome.action`，`OPEN`）
        - `L4`: `eu_L4_hv_route_calendar`（团队日程，`chrome.action`，`OPEN`）
        - `L4`: `eu_L4_hv_route_analytics`（深度分析，`chrome.action`，`OPEN`）
    - `L2`: `eu_L2_hv_rail_utilities`（导轨底部工具区，`chrome.nav`，`OPEN`）
      - `L3`: `eu_L3_hv_settings_btn`（快捷目标设置键，`chrome.action`，`OPEN`）
      - `L3`: `eu_L3_hv_reset_btn`（重置会话状态键，`chrome.action`，`OPEN`）
  - `L1`: `eu_L1_hv_stage`（空间玻璃三列工作舞台，`workbench.stage`，`OPEN`，`templateSlot: "primary_surface"`）
    - `L2`: `eu_L2_hv_topbar`（业务域标签与操作顶栏，`chrome.topbar`，`OPEN`）
      - `L3`: `eu_L3_hv_domain_tabs`（业务领域滑动标签组，`chrome.nav`，`OPEN`）
      - `L3`: `eu_L3_hv_top_actions`（主题布局与快捷操作栏，`chrome.action`，`OPEN`）
    - `L2`: `eu_L2_hv_col_target`（团队与季度目标左列，`workbench.stage`，`OPEN`）
      - `L3`: `eu_L3_hv_team_card`（在线协作团队卡，`workbench.feed_list`，`OPEN`）
      - `L3`: `eu_L3_hv_target_dial`（季度目标进度表盘卡，`workbench.focal_metric`，`LOCKED`）
        - `L4`: `eu_L4_hv_dial_gauge`（36 刻度环形进度仪表，`workbench.focal_metric`，`OPEN`）
        - `L4`: `eu_L4_hv_dial_controls`（目标步进与预测开关，`chrome.action`，`OPEN`）
    - `L2`: `eu_L2_hv_col_commercial`（营收审批与销量中列，`workbench.stage`，`OPEN`）
      - `L3`: `eu_L3_hv_revenue_area`（营收趋势面积曲线卡，`workbench.chart_panel`，`OPEN`）
        - `L4`: `eu_L4_hv_rev_range`（营收周期分段器，`chrome.nav`，`OPEN`）
      - `L3`: `eu_L3_hv_new_leads`（新增线索迷你柱卡，`workbench.kpi_strip`，`OPEN`）
      - `L3`: `eu_L3_hv_approvals`（待办审批队列卡，`workbench.feed_list`，`OPEN`）
        - `L4`: `eu_L4_hv_approve_action`（审批通过驳回操作栏，`chrome.action`，`OPEN`）
      - `L3`: `eu_L3_hv_sales_bars`（七日销售额柱状图卡，`workbench.chart_panel`，`OPEN`）
        - `L4`: `eu_L4_hv_sales_filter`（销售周期分段器，`chrome.nav`，`OPEN`）
    - `L2`: `eu_L2_hv_col_telemetry`（实时遥测与语音右列，`workbench.stage`，`OPEN`）
      - `L3`: `eu_L3_hv_live_kpis`（2x2 实时 KPI 开关矩阵，`workbench.kpi_strip`，`OPEN`）
      - `L3`: `eu_L3_hv_call_player`（客户访谈波形播放器，`workbench.inspector_panel`，`OPEN`）
        - `L4`: `eu_L4_hv_wave_playback`（波形拖拽与倍速控制条，`chrome.action`，`OPEN`）
  - `L1`: `eu_L1_hv_dialog`（目标订单与日程弹窗，`overlay.dialog`，`OPEN`）
  - `L1`: `eu_L1_hv_toast`（管理台状态反馈提示条，`feedback.toast`，`OPEN`）

> 节点总数复核：`1 + (1+2+5+9) + (1+4+10+6) + 2 = 1 + 17 + 21 + 2 = 41`。完美匹配！

#### C. `v34-refract-crm`（38 节点，根 `eu_L0_rf_workspace`）
- `L0`: `eu_L0_rf_workspace`（Refract 液态玻璃 CRM 工作台，`workspace.shell`，`SLOT_ONLY`，`templateSlot: "slot-root"`，`componentRef: @kaiwu/refract-crm-workspace`）
  - `L1`: `eu_L1_rf_nav_dock`（左侧液态色散磁吸侧栏，`chrome.nav`，`OPEN`）
    - `L2`: `eu_L2_rf_brand_head`（侧栏棱镜品牌与折叠头，`chrome.brand`，`OPEN`）
      - `L3`: `eu_L3_rf_brand_prism`（Refract CRM 品牌标识，`chrome.brand`，`OPEN`）
      - `L3`: `eu_L3_rf_rail_collapse`（侧栏收起展开键，`chrome.action`，`OPEN`）
    - `L2`: `eu_L2_rf_route_dock`（九路销售路由磁吸坞，`chrome.nav`，`LOCKED`）
      - `L3`: `eu_L3_rf_grp_workspace`（工作区协作路由组，`chrome.nav`，`OPEN`）
        - `L4`: `eu_L4_rf_route_overview`（总览，`chrome.action`，`OPEN`）
        - `L4`: `eu_L4_rf_route_inbox`（收件箱，`chrome.action`，`OPEN`）
        - `L4`: `eu_L4_rf_route_calendar`（日程安排，`chrome.action`，`OPEN`）
        - `L4`: `eu_L4_rf_route_tasks`（跟进任务，`chrome.action`，`OPEN`）
      - `L3`: `eu_L3_rf_grp_sales`（销售管线路由组，`chrome.nav`，`OPEN`）
        - `L4`: `eu_L4_rf_route_pipeline`（商机管线，`chrome.action`，`OPEN`）
        - `L4`: `eu_L4_rf_route_leads`（线索池，`chrome.action`，`OPEN`）
        - `L4`: `eu_L4_rf_route_contacts`（客户联系人，`chrome.action`，`OPEN`）
        - `L4`: `eu_L4_rf_route_quotes`（报价单，`chrome.action`，`OPEN`）
      - `L3`: `eu_L3_rf_grp_insights`（洞察报表路由组，`chrome.nav`，`OPEN`）
        - `L4`: `eu_L4_rf_route_reports`（营收报表，`chrome.action`，`OPEN`）
    - `L2`: `eu_L2_rf_sidebar_footer`（侧栏配额与销售主管底栏，`chrome.nav`，`OPEN`）
      - `L3`: `eu_L3_rf_quota_card`（Q4 销售配额进度卡，`workbench.focal_metric`，`OPEN`）
      - `L3`: `eu_L3_rf_profile_row`（销售负责人账户栏，`chrome.brand`，`OPEN`）
  - `L1`: `eu_L1_rf_stage`（液态色散主工作舞台，`workbench.stage`，`OPEN`，`templateSlot: "primary_surface"`）
    - `L2`: `eu_L2_rf_topbar`（标题检索与商机顶栏，`chrome.topbar`，`OPEN`）
      - `L3`: `eu_L3_rf_greeting`（当前视图标题与配额摘要，`chrome.brand`，`OPEN`）
      - `L3`: `eu_L3_rf_cmd_trigger`（全局命令检索框，`chrome.search`，`OPEN`）
      - `L3`: `eu_L3_rf_top_actions`（主题布局与新建商机栏，`chrome.action`，`OPEN`）
    - `L2`: `eu_L2_rf_kpi_strip`（销售业绩四联指标卡，`workbench.kpi_strip`，`OPEN`）
    - `L2`: `eu_L2_rf_mid_band`（营收面积图与拨号台中区，`workbench.stage`，`OPEN`）
      - `L3`: `eu_L3_rf_revenue_chart`（营收与目标双线面积图卡，`workbench.chart_panel`，`LOCKED`）
        - `L4`: `eu_L4_rf_rev_filter`（营收周期分段与导出栏，`chrome.nav`，`OPEN`）
      - `L3`: `eu_L3_rf_call_desk`（客户外呼拨号台，`workbench.inspector_panel`，`OPEN`）
        - `L4`: `eu_L4_rf_dialer_ctrl`（客户切换与通话控制条，`chrome.action`，`OPEN`）
    - `L2`: `eu_L2_rf_bottom_band`（重点商机与今日任务底区，`workbench.stage`，`OPEN`）
      - `L3`: `eu_L3_rf_hot_deals`（高意向重点商机卡，`workbench.feed_list`，`OPEN`）
        - `L4`: `eu_L4_rf_pipeline_route`（进入商机管线入口，`chrome.action`，`OPEN`）
      - `L3`: `eu_L3_rf_today_tasks`（今日跟进任务勾选卡，`workbench.feed_list`，`OPEN`）
  - `L1`: `eu_L1_rf_dialog`（命令面板与新建商机弹窗，`overlay.dialog`，`OPEN`）
  - `L1`: `eu_L1_rf_toast`（CRM 实时操作提示条，`feedback.toast`，`OPEN`）

> 节点总数复核：`1 + (1+3+7+9) + (1+4+7+3) + 2 = 1 + 20 + 15 + 2 = 38`。完美匹配！
> **最终冻结精确 `euCount` 权威值**：`v34-code-xr = 41`、`v34-haven-admin = 41`、`v34-refract-crm = 38`（三套 `tokenCount` 均为 `20`）。

---

## 4. 冻结全局 API 签名与事件契约

1. **`packages/registry/src/runtime.ts`**：
   - `REGISTRY_MANIFESTS.length === 27`（原 23 + `refractiveGlassDockManifest` + `codeXrWorkspaceManifest` + `havenAdminWorkspaceManifest` + `refractCrmWorkspaceManifest`）
   - `Object.keys(COMPONENT_EXPORTS).length === 27`
   - `SELF_CONTAINED_SHELL_IDS.size === 8`（原 5 + 新 3）
   - `Object.keys(SHELL_STYLE_BUNDLES).length === 8`（原 5 + 新 3）
   - 命名重导出 4 个新组件、4 个 manifest、3 个 `*_TOKENS_REQUIRED`、3 个 `*_STYLES_CSS`、以及 3 套纯 TS `*-theme.ts` & `*-data.ts` 与 `useGlassSheen` / `SlidingSegmentedControl` / `OrbitProgressArc`。
2. **`scripts/template-agnostic.ts`**：
   - `compilerTemplateIdentifiers`: `/veltrix|talmo|edith|quadrupole|kinetic[-_]?loaders|code[-_]?xr|haven|refract|\bWEBGL_REGISTRY_IDS\b/i`
   - `engineTemplateIdentifiers`: `/veltrix|talmo|edith|quadrupole|kinetic[-_]?loaders|code[-_]?xr|haven|refract|--(?:vx|tm|ed|qp|kl|cx|hv|rf)-/i`
3. **`tests/v36-rebirth-flagships.ts`**：
   - 新增 `codeXrId = 'v34-code-xr'`, `havenId = 'v34-haven-admin'`, `refractId = 'v34-refract-crm'`，`batch2FlagshipIds = [codeXrId, havenId, refractId] as const`，`allFlagshipIds = [...flagshipIds, ...rebuiltFlagshipIds, ...batch2FlagshipIds] as const`（共 8 套），`ruleCounts` 扩展 3 套均为 `12`。
4. **语义直驱契约**：
   - 三套新旗舰均通过 `semanticContent?: SemanticContentPayload` 读取各自冻结的 2 对 `atoms.narrative` Key，并在首屏可见标题与摘要区域直接渲染；`verify_v36_rebirth_gate.ts` 的 `checkNarrative` 扩展验证至少 1 套 Batch 2 旗舰（`v34-code-xr`）改契约文案实时驱动双轨产物更新。

---

## 5. 跨端视觉 Token / 量化规范（含浅/深双模精确色值与断点）

### 5.1 工作台 `LeftExplorer` 六档 EU 层级语义色系（`apps/workbench/src/styles.css`）

彻底替换原有单一砖红透明度渐变，采用 **6 档高辨识度语义色系**（浅色与深色模式均保证徽章文字对比度 `>= 5.5:1`）：

| 层级 | 角色 | Light 模式（文字 / 边框 / 背景） | Dark 模式（文字 / 边框 / 背景） |
|---|---|---|---|
| `L0` | 产品根 | `#FFFFFF` / `#1E293B` / `#1E293B`（实心深曜石） | `#0F172A` / `#F8FAFC` / `#F1F5F9`（实心高对比冷白） |
| `L1` | 主分区 | `#1D4ED8` / `#93C5FD` / `#DBEAFE`（钴蓝） | `#93C5FD` / `#2563EB` / `#172554` |
| `L2` | 功能区 | `#0F766E` / `#5EEAD4` / `#CCFBF1`（翡翠青） | `#5EEAD4` / `#0D9488` / `#134E4A` |
| `L3` | 组件块 | `#B45309` / `#FCD34D` / `#FEF3C7`（暖琥珀） | `#FCD34D` / `#D97706` / `#451A03` |
| `L4` | 交互项 | `#6D28D9` / `#C4B5FD` / `#EDE9FE`（紫罗兰） | `#C4B5FD` / `#7C3AED` / `#2E1065` |
| `L5` | 原子粒 | `#475569` / `#CBD5E1` / `#F1F5F9`（冷石板灰） | `#CBD5E1` / `#475569` / `#1E293B` |
| `mismatch` | 异常告警 | `#B91C1C` / `#DC2626` / `#FEE2E2`（保持醒目红警） | `#FCA5A5` / `#EF4444` / `#450A0A` |

### 5.2 三套旗舰双模与多色板底线
- **Code XR**：默认 `light + terracotta-glass`（暖木渐变底 `#916650 -> #b49378`、陶棕折光侧栏 `#8F4B39`、暖白高对比玻璃卡 `#FFF8F2` 配深棕墨 `#221611` 对比度 `>12:1`、焦糖陶红主卡 `#B83B29` 配纯白 `#FFFFFF` 对比度 `>5.7:1`）；深色模式 `dark` 切换为深胡桃木 `#171210` + 暖炭玻璃卡 `#261D19` + 象牙白字 `#FAF2EB`；3 色板 `terracotta-glass` / `cobalt-frost` / `jade-linen`。
- **Haven Admin**：默认 `dark + glacier-glass`（暖灰空间底 `#4E4C4A -> #6D6A64`、深炭玻璃窗 `rgba(30,29,28,0.88)`、玻璃卡 `rgba(42,41,40,0.84)`、纯白主字 `#F7F8FC`、冰川蓝强调 `#60A5FA` / 反色按钮 `#081326`）；浅色模式 `light` 切换为清冷雾白玻璃 `#EEF2F6` + 玻璃卡 `#FFFFFF` + 深墨 `#111827`；3 色板 `glacier-glass` / `obsidian-mint` / `alabaster-ice`。
- **Refract CRM**：默认 `dark + prism-amber`（暖棕光影底 `#221814 -> #4F3A2D`、深棕液态玻璃卡 `rgba(34,27,24,0.86)` 带左青 `#38BDF8` / 右珊瑚 `#FF6B3D` 双边光学内晕、暖白字 `#F7F3EF`）；浅色模式 `light` 切换为暖亚麻玻璃 `#F5EFE9` + 乳白玻璃卡 `#FFFDFB` + 深咖墨 `#1F1714`；3 色板 `prism-amber` / `cyan-quartz` / `linen-coral`。
- **三断点硬约束**：`1440×900`（桌面主工作台，0 溢出，文档高 `<= 1188px`，顶栏 `<= 72px`）、`768×1024`（平板折叠侧栏/双列网格，0 溢出）、`390×844`（移动顶部横条导航 + 单列卡片，0 溢出）。

---

## 6. 100% 互斥文件归属矩阵与合入依赖顺序

> 严守 **≤ 5 可视化分支上限**：分 **Wave 1（3 路并发，总活跃 4 分支）** 与 **Wave 2（4 路并发，总活跃 5 分支）**。同波所有分支文件白名单 100% 物理互斥。

### Wave 1（3 路并发，合入并清理后再启 Wave 2）
| 序号 | 分支名 | Agent / 档位 | 独占可写文件白名单 | 合入顺序 |
|---|---|---|---|---|
| 1 | `b2-01-glass-dock-prim` | Codex `max` | `packages/registry/src/components/refractive-glass-dock/*`（新建 `index.tsx`, `manifest.ts`, `styles.ts`, `glass-primitives.tsx`） | W1-#1 |
| 2 | `b2-02-clean-legacy-names` | Codex `max` | `packages/core-contracts/src/eu-level.ts`, `packages/core-contracts/src/index.ts`, `packages/core-contracts/tests/eu-level.test.ts`（或既有 contract 测试）, 以及 **17 套非 Batch 2 含缺陷模板**的 `apps/workbench/templates/v34/<id>/contract.json`（明确排除 `v34-code-xr`/`v34-haven-admin`/`v34-refract-crm`） | W1-#2 |
| 3 | `b2-03-explorer-ui-levels` | Antigravity | `apps/workbench/src/components/LeftExplorer.tsx`, `apps/workbench/src/styles.css`, `apps/workbench/tests/*`（仅 LeftExplorer 相关测试） | W1-#3 |

### Wave 2（从合入 Wave 1 后的 `ctrl-v36-batch2-full` 切出，4 路并发）
| 序号 | 分支名 | Agent / 档位 | 独占可写文件白名单 | 合入顺序 |
|---|---|---|---|---|
| 4 | `b2-04-codexr-dual` | Codex `max` | `packages/registry/src/components/code-xr-workspace/*`, `apps/workbench/templates/v34/v34-code-xr/contract.json` | W2-#1 |
| 5 | `b2-05-haven-dual` | Codex `max` | `packages/registry/src/components/haven-admin-workspace/*`, `apps/workbench/templates/v34/v34-haven-admin/contract.json` | W2-#2 |
| 6 | `b2-06-refract-dual` | Codex `max` | `packages/registry/src/components/refract-crm-workspace/*`, `apps/workbench/templates/v34/v34-refract-crm/contract.json` | W2-#3 |
| 7 | `b2-07-wire-gates-docs` | Codex `max` | `packages/registry/src/runtime.ts`, `packages/registry/tests/registry.test.ts`, `apps/workbench/templates/v34/manifest.json`, `scripts/check-architecture.ts`, `scripts/template-agnostic.ts`, `scripts/dual-export-probes.ts`, `tests/v36-rebirth-flagships.ts`, `tests/v36-rebirth-browser.ts`, `tests/verify_v36_rebirth_gate.ts`, `skills/kaiwu-workbench/SKILL.md`, `skills/kaiwu-workbench/references/cli-and-rules.md`, `README.md` | W2-#4 |

> **收尾由管控 AGY 在 `ctrl-v36-batch2-full` 集成分支统一执行**：合入 Wave 2 全部 4 路 → `pnpm typecheck` / `pnpm test` / `pnpm build` → `pnpm sign:manifest`（重签全部 8 套 `v36-dual` 双产物 Ed25519 Witness 并提交）→ `pnpm bench:dual`（单次运行生成同 `runId` 的全部 8 份 benchmark 报告）→ 逐条跑完 `SPEC_VERIFY_GATE.md` + 动态端口实拍肉眼审图 → 清理全部 Wave 2 施工分支 → 向 Master 回报 `worker_done`。
