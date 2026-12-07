# SPEC_AGENT_04 · `v34-code-xr` 全量升格 `v36-dual` 双轨全语义旗舰（Wave 2）

## 1. 任务唯一目标
将经典旗舰 `v34-code-xr`（Code XR 折光玻璃工作台）原地升格为 **100/100 语义健康度 `v36-dual` 双轨旗舰**：
1. 在 `packages/registry/src/components/code-xr-workspace/` 打造自包含壳层组件 **`@kaiwu/code-xr-workspace`**（导出 `CodeXrWorkspace`），复用 `@kaiwu/refractive-glass-dock`（8 个侧栏路由全部独立 `L4` EU 节点 + 精确点击冒泡选中）与 `@kaiwu/exact-glyph-reel`，消费 `@kaiwu/theme-engine`（3 色板 + 浅/深双模）与 `@kaiwu/layout-engine`（真实 WAAPI FLIP 布局重排），并实时消费 `semanticContent.narrativeAtoms`；
2. 将 `apps/workbench/templates/v34/v34-code-xr/contract.json` 重写为 **41 节点、20 `cssVar` Token、5 条可回放因果边、2 锁区** 的 `3.6.0` 全语义契约；
3. 严守 `apps/workbench/templates/v34/v34-code-xr/template.html` **零字节不动**！

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：
  - `docs/specs/changes/v36-batch2-full-upgrade/SPEC_00_MASTER_CONTRACT.md`（重点第 1.3、3.3、3.4.A、5.2 节）
  - `packages/registry/src/components/refractive-glass-dock/index.tsx`（Wave 1 已合入）
  - `packages/registry/src/components/edith-swarm-monitor/{manifest.ts,edith-theme.ts,styles.ts,index.tsx}`（参照现行双轨旗舰范式）
  - `apps/workbench/templates/v34/flagship-edith-monitor/contract.json`（参照 100/100 契约写法）
- **独占白名单（仅允许创建/修改以下文件）**：
  - `packages/registry/src/components/code-xr-workspace/manifest.ts`
  - `packages/registry/src/components/code-xr-workspace/code-xr-theme.ts`
  - `packages/registry/src/components/code-xr-workspace/code-xr-data.ts`
  - `packages/registry/src/components/code-xr-workspace/styles.ts`
  - `packages/registry/src/components/code-xr-workspace/index.tsx`
  - `apps/workbench/templates/v34/v34-code-xr/contract.json`
- **严禁触碰黑名单**：
  - **严禁修改 `apps/workbench/templates/v34/v34-code-xr/template.html`**（LF SHA-256 锁定 `b65439ec51c10f110ea2c55ba46e4571121e591daab5f78f8fac76447f5c1df4`）；
  - 严禁修改 `packages/registry/src/runtime.ts`、`apps/workbench/templates/v34/manifest.json`、`scripts/*`、`tests/*`（归 Worker 7）。

## 3. 现状与精确代码锚点
- 现有 `v34-code-xr/contract.json` 为 `3.5.0` 旧契约，全用禁用 `region.semantic`，且侧栏 8 路由中只有 2 枚挂了 EU；
- 本次升级后全部 8 路由（`dashboard` 总览 / `analytics` 数据分析 / `team` 团队成员 / `schedule` 日程安排 / `media` 媒体与文件 / `inbox` 收件箱 / `activity` 动态日志 / `settings` 偏好设置）全部拆为 `L4` 节点挂在 3 个 `L3` 分组下。

## 4. 精确接口、视觉与语义契约（零省略）

### 4.1 `manifest.ts`
- 导出 `CODE_XR_TOKENS_REQUIRED`（20 个 `--cx-*` CSS 变量名）与 `codeXrWorkspaceManifest`：
  - `id`: `'@kaiwu/code-xr-workspace'`，`slug`: `'code-xr-workspace'`，`name`: `'Code XR Refractive Glass Workspace'`，`category`: `'shell-patterns'`，`spatialTier`: `'2D'`，`entryFile`: `'index.tsx'`
  - `dependencies`: `['react']`，`registryDependencies`: `['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel']`
  - `tokensRequired`: 标准 10 个 `--kw-*` 令牌（同 `edithSwarmMonitorManifest`）
  - `controls`:
    - `theme`: `['light', 'dark']` (default `'light'`)
    - `palette`: `['terracotta-glass', 'cobalt-frost', 'jade-linen']` (default `'terracotta-glass'`)
    - `layout`: `['studio', 'focus', 'compact']` (default `'studio'`)
  - `physicsPresets`: `{ snappy: { theme: 'light', palette: 'terracotta-glass', layout: 'studio' }, 'heavy-glass': { theme: 'dark', palette: 'cobalt-frost', layout: 'focus' }, silk: { theme: 'light', palette: 'jade-linen', layout: 'compact' } }`
  - `assertions`: `['UI-01', 'UI-02', 'UI-03', 'UI-04', 'V-01', 'V-02', 'V-03']`
  - `shellMeta`: `{ selfContained: true, styleId: 'kaiwu-code-xr-styles', styleFilename: 'code-xr.css', layered: true, htmlLang: 'zh-CN', htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' }, defaultHtmlAttrs: { 'data-theme': 'light', 'data-palette': 'terracotta-glass', 'data-layout': 'studio' } }`

### 4.2 `code-xr-theme.ts` & `styles.ts`
- `code-xr-theme.ts`：消费 `@kaiwu/theme-engine`（`applyDocumentThemeState`），定义 `CODE_XR_PALETTES`（`terracotta-glass` 暖陶玻璃 / `cobalt-frost` 钴蓝雾玻璃 / `jade-linen` 青玉亚麻玻璃）× 浅/深双模共 6 套高对比色板（正文 `>= 5.0:1`，大字 `>= 3.5:1`），导出 `applyCodeXrDocumentTheme`、`isCodeXrThemeMode`、`isCodeXrPaletteId`、`isCodeXrLayoutId`。
- `styles.ts`：导出 `CODE_XR_STYLES_CSS`，采用标准 5 层 `@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;`（0 `!important`、0 外部 URL、0 base64 位图）：
  - 在 `@layer base-layout` 引入/合并 `REFRACTIVE_GLASS_DOCK_CSS` 并将 `--kw-dock-*` 映射到 `--cx-dock-*` 变量；
  - 暖木景深背景用纯 CSS 多层渐变实现（绝不放 `data:image/webp`）；
  - 三种布局模式 `[data-layout="studio"]` / `[data-layout="focus"]` / `[data-layout="compact"]` 改变主舞台内 4 大区块（`hero-band`、`kpi-strip`、`quick-actions`、`revenue-band`）的真实网格排布与顺序，驱动 WAAPI FLIP 动画；
  - 控制 `1440×900` 桌面默认首屏总高 `<= 1160px`（`<= 1.29×` 视口）、顶栏 `<= 68px`，`768×1024` 与 `390×844` 零水平溢出，严禁对 `LOCKED` 节点及其祖先使用 `position: fixed`。

### 4.3 `code-xr-data.ts` & `index.tsx`
- 导出 `CodeXrWorkspace` 与 `CodeXrWorkspaceProps`（`euId?`, `theme?`, `palette?`, `layout?`, `reducedMotion?`, `lowGpu?`, `semanticContent?`）；
- **叙事直驱**：读取 `semanticContent?.narrativeAtoms?.['cx.narrative.greeting_title']`（默认 `'下午好，Code XR'`）渲染在 `#cx-greeting-title`；读取 `semanticContent?.narrativeAtoms?.['cx.narrative.sprint_summary']`（默认 `'第 24 期冲刺稳定交付 · 核心里程碑按期推进'`）渲染在可见副标题；
- **左侧折光磁吸侧栏**：使用 `<RefractiveGlassDock>`（`mode="collapsible-sidebar"`），完整传入 `SPEC_00` 第 3.4.A 节的 `eu_L1_cx_nav_dock`、`eu_L2_cx_brand_head`（内含 `eu_L3_cx_brand_identity`、`eu_L3_cx_rail_collapse`）、`eu_L2_cx_search_orb`、`eu_L2_cx_route_dock`、3 个 `L3` 分组与 **全部 8 个独立 `L4` 路由项**（含 `inbox` 角标 `3`）、以及 `eu_L2_cx_sidebar_footer`（内含 `eu_L3_cx_notifications_btn` 未读角标 `2` 与 `eu_L3_cx_profile_btn`）。所有图标均为内联矢量 SVG，头像为彩色矢量首字母 SVG；
- **主舞台交互**：
  - 顶栏含 `#cx-greeting-title`、`#cx-theme-toggle`（明暗切换并调用 `applyCodeXrDocumentTheme` 同步 `document.documentElement.dataset.theme` 与 `colorScheme`）、3 色板切换按钮、3 布局切换按钮 `button[data-layout-choice="studio"|"focus"|"compact"]`（切换前 `captureChildRects`，切换后 `playFlipFromRects`）；
  - **重要 DOM 唯一性保障**：为保证全部 41 个 `rendered: true` 的 EU 在默认首屏（`dashboard` 视图）中均精确出现 1 次，首屏默认渲染 `dashboard` 全部主舞台 EU（`eu_L2_cx_hero_band` 含焦糖冲刺主卡 + `OrbitProgressArc` 68% 环轨 + 工作室周历 7 天切换、`eu_L2_cx_kpi_strip` 4 指标卡消费 `ExactGlyphReel`、`eu_L2_cx_quick_actions` 6 快捷操作、`eu_L2_cx_revenue_band` 含 `SlidingSegmentedControl` `3M/6M/12M` 周期切换 + 利润成本双柱图 + 渠道四色环）；切换到其他 7 个路由（`analytics`/`team`/`schedule`/`media`/`inbox`/`activity`/`settings`）时在主舞台渲染对应真实交互视图，并支持切换回 `dashboard`；
  - 全局检索/商机录入/通知详情 `<dialog data-eu-id="eu_L1_cx_dialog" data-state={dialogOpen ? 'open' : 'closed'}>`：常驻 DOM，打开用 `showModal()` 或 `open` 属性，支持键盘 Tab/Shift+Tab 焦点陷阱 + `Escape` 关闭并把焦点精准归还触发按钮；
  - Toast 提示条 `<div data-eu-id="eu_L1_cx_toast" role="status" aria-live="polite">` 常驻 DOM。

### 4.4 `apps/workbench/templates/v34/v34-code-xr/contract.json`
严格按 `SPEC_00` 第 3.3 & 3.4.A 节编写：
- `schemaVersion: "3.6.0"`, `projectId: "v34-code-xr"`, `revision: "v36-0001"`, `activeDomains: ["uiux", "visual"]`, `primaryBranch: "APP_WORKBENCH"`, `recipeId: "tactile-editorial"`, `rootId: "eu_L0_cx_workspace"`；
- 精确 **41 个节点**（全部使用 `SPEC_00` 第 3.4.A 节的精确 `id`、中文 `name`、连续 `level`、标准 `nodeKind`、合法 `contentBrief`；2 个 `LOCKED` 节点 `eu_L2_cx_route_dock` 与 `eu_L3_cx_sprint_hero` 均有清晰 `lockRationale`）；
- `atoms`：精确 **20 个带 `cssVar` 的原子**（对应 `CODE_XR_TOKENS_REQUIRED` 全部 `--cx-*`），与节点 `atomRefs`/`usedBy` 100% 双向等价；`atoms.narrative` 包含 `cx.narrative.greeting_title` 与 `cx.narrative.sprint_summary`；`atoms.evidence` 含历史来源证据；
- `edges`：**5 条带可执行 `replayPlan.steps` 的因果边**（1. 侧栏折叠 `TRIGGERS_STATE`；2. 点选 `eu_L4_cx_route_team` 切换团队视图 `FILTERS_VIEW`；3. 周期分段器 `eu_L4_cx_range_segments` 切换重算营收双柱 `FILTERS_VIEW`；4. 点 `eu_L2_cx_search_orb` 打开全局检索弹窗 `TRIGGERS_STATE`；5. 按 `Escape` 关闭弹窗归还焦点 `RESTORES_FOCUS`）；
- `flagshipSemantics`：完整填写 `domain`、`audience`、`narrativeArc`、`artDirectionThesis`、`contentQualityBar`（全 `true`）、`slotComposition`（声明 `@kaiwu/refractive-glass-dock` 绑定 `eu_L1_cx_nav_dock` 与 `@kaiwu/exact-glyph-reel` 绑定 `eu_L2_cx_kpi_strip`）。

## 5. 逐步施工步骤
1. 依次创建 `manifest.ts`、`code-xr-theme.ts`、`code-xr-data.ts`、`styles.ts`、`index.tsx`；
2. 编写 `apps/workbench/templates/v34/v34-code-xr/contract.json`；
3. 运行秒级自检验证契约 Zod 解析、EU 连续性、`auditContractSemantics(..., { strict: true }) === 100/100`、精确 41 EU 与 20 cssVar token、以及 TypeScript 零报错。

## 6. 边界条件与严禁事项（Don'ts）
- 严禁修改 `v34-code-xr/template.html`；
- 严禁在服务端/SSR 渲染期间无保护访问 `window`/`document`；
- 严禁面向用户出现禁词、外网链接、base64 位图、`!important`、`position: fixed` 于锁区或其祖先；
- 免跑全量构建与长耗时门禁。

## 7. 秒级自检指令
```powershell
pnpm --filter @kaiwu/registry typecheck; npx tsx -e "import fs from 'node:fs'; import { EUContractGraphSchema, auditContractSemantics, findRawEuDisplayNameViolations } from './packages/core-contracts/src/index.ts'; const c = EUContractGraphSchema.parse(JSON.parse(fs.readFileSync('apps/workbench/templates/v34/v34-code-xr/contract.json','utf8'))); const h = auditContractSemantics(c, { strict: true }); const { evidence, ...rest } = c.atoms; const tok = Object.values(rest).flatMap(s => Object.values(s)).filter(a => a.cssVar).length; console.log({ eu: c.nodes.length, tok, score: h.score, ok: h.ok, rawNames: findRawEuDisplayNameViolations(c).length, issues: h.issues }); if (!h.ok || h.score !== 100 || c.nodes.length !== 41 || tok !== 20) process.exit(1);"
```

## 8. 极简完工回执格式
完工后在当前子分支将白名单 6 个文件 `git add` & `git commit -m "feat(flagship): upgrade v34-code-xr to v36-dual full-semantic flagship"`，确认 `git status --short` 干净，向管控 AGY 发 `worker_done`（3~5 行：分支名、commit SHA、新增/修改文件数、自检 `eu=41/tok=20/score=100` 结果）。
