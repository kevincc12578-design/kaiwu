# SPEC_AGENT_06 · `v34-refract-crm` 全量升格 `v36-dual` 双轨全语义旗舰（Wave 2）

## 1. 任务唯一目标
将经典旗舰 `v34-refract-crm`（Refract 液态玻璃 CRM 工作台）原地升格为 **100/100 语义健康度 `v36-dual` 双轨旗舰**：
1. 在 `packages/registry/src/components/refract-crm-workspace/` 打造自包含壳层组件 **`@kaiwu/refract-crm-workspace`**（导出 `RefractCrmWorkspace`），复用 `@kaiwu/refractive-glass-dock`（`mode="collapsible-sidebar"`，3 组共 9 个销售路由全部独立 `L4` EU 节点 + 精确点击冒泡选中）与 `@kaiwu/exact-glyph-reel`，消费 `@kaiwu/theme-engine`（3 色板 + 深/浅双模）与 `@kaiwu/layout-engine`（真实 WAAPI FLIP 布局重排），并实时消费 `semanticContent.narrativeAtoms`；
2. 将 `apps/workbench/templates/v34/v34-refract-crm/contract.json` 重写为 **38 节点、20 `cssVar` Token、5 条可回放因果边、2 锁区** 的 `3.6.0` 全语义契约；
3. 严守 `apps/workbench/templates/v34/v34-refract-crm/template.html` **零字节不动**！

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：
  - `docs/specs/changes/v36-batch2-full-upgrade/SPEC_00_MASTER_CONTRACT.md`（重点第 1.3、3.3、3.4.C、5.2 节）
  - `packages/registry/src/components/refractive-glass-dock/index.tsx`（含 `useGlassSheen`, `SlidingSegmentedControl`, `OrbitProgressArc`）
  - `packages/registry/src/components/edith-swarm-monitor/{manifest.ts,edith-theme.ts,styles.ts,index.tsx}`
  - `apps/workbench/templates/v34/flagship-edith-monitor/contract.json`
- **独占白名单（仅允许创建/修改以下文件）**：
  - `packages/registry/src/components/refract-crm-workspace/manifest.ts`
  - `packages/registry/src/components/refract-crm-workspace/refract-theme.ts`
  - `packages/registry/src/components/refract-crm-workspace/refract-data.ts`
  - `packages/registry/src/components/refract-crm-workspace/styles.ts`
  - `packages/registry/src/components/refract-crm-workspace/index.tsx`
  - `apps/workbench/templates/v34/v34-refract-crm/contract.json`
- **严禁触碰黑名单**：
  - **严禁修改 `apps/workbench/templates/v34/v34-refract-crm/template.html`**（LF SHA-256 锁定 `c014f3ccbc6441d784dae593dd034432d5ee369e8fd3cf4fc6fd7bf5ebd5bcee`）；
  - 严禁修改 `packages/registry/src/runtime.ts`、`apps/workbench/templates/v34/manifest.json`、`scripts/*`、`tests/*`（归 Worker 7）。

## 3. 现状与精确代码锚点
- 现有 `v34-refract-crm/contract.json` 为 `3.5.0` 旧契约，9 个销售路由完全未拆出独立 EU 节点；
- 本次将 3 个原始分组（`WORKSPACE` 4 项 / `SALES` 4 项 / `INSIGHTS` 1 项，共 9 项）完整建模为 `L3` 分组 + `L4` 独立路由节点，完美契合 `GN-01` 出度 `<= 7`。

## 4. 精确接口、视觉与语义契约（零省略）

### 4.1 `manifest.ts`
- 导出 `REFRACT_TOKENS_REQUIRED`（20 个 `--rf-*` CSS 变量名）与 `refractCrmWorkspaceManifest`：
  - `id`: `'@kaiwu/refract-crm-workspace'`，`slug`: `'refract-crm-workspace'`，`name`: `'Refract Liquid-Glass CRM'`，`category`: `'shell-patterns'`，`spatialTier`: `'2D'`，`entryFile`: `'index.tsx'`
  - `dependencies`: `['react']`，`registryDependencies`: `['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel']`
  - `tokensRequired`: 标准 10 个 `--kw-*` 令牌
  - `controls`:
    - `theme`: `['dark', 'light']` (default `'dark'`)
    - `palette`: `['prism-amber', 'cyan-quartz', 'linen-coral']` (default `'prism-amber'`)
    - `layout`: `['pipeline', 'focus', 'compact']` (default `'pipeline'`)
  - `physicsPresets`: `{ snappy: { theme: 'dark', palette: 'prism-amber', layout: 'pipeline' }, 'heavy-glass': { theme: 'dark', palette: 'cyan-quartz', layout: 'focus' }, silk: { theme: 'light', palette: 'linen-coral', layout: 'compact' } }`
  - `assertions`: `['UI-01', 'UI-02', 'UI-03', 'UI-04', 'V-01', 'V-02', 'V-03']`
  - `shellMeta`: `{ selfContained: true, styleId: 'kaiwu-refract-styles', styleFilename: 'refract.css', layered: true, htmlLang: 'en', htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' }, defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'prism-amber', 'data-layout': 'pipeline' } }`

### 4.2 `refract-theme.ts` & `styles.ts`
- `refract-theme.ts`：消费 `@kaiwu/theme-engine`（`applyDocumentThemeState`），定义 `REFRACT_PALETTES`（`prism-amber` 棱镜珊瑚暖棕 / `cyan-quartz` 冰青石英玻璃 / `linen-coral` 亚麻暖珊瑚）× 深/浅双模共 6 套高对比色板（正文 `>= 5.0:1`，大字 `>= 3.5:1`），导出 `applyRefractDocumentTheme`、`isRefractThemeMode`、`isRefractPaletteId`、`isRefractLayoutId`。
- `styles.ts`：导出 `REFRACT_STYLES_CSS`，采用标准 5 层 `@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;`（0 `!important`、0 外部 URL、0 位图）：
  - 合并 `REFRACTIVE_GLASS_DOCK_CSS` 并将 `--kw-dock-*` 映射到 `--rf-dock-*`；
  - 还原暖棕竖向光影百叶纯 CSS 背景 + 液态玻璃卡片标志性的左青/右珊瑚双边光学色散内晕 + `useGlassSheen` 指针跟随暖青光斑；
  - 三种布局 `[data-layout="pipeline"]` / `[data-layout="focus"]` / `[data-layout="compact"]` 真实重排主舞台区块（`kpi-strip`、`mid-band`、`bottom-band`）触发 WAAPI FLIP；
  - 控制 `1440×900` 默认首屏总高 `<= 1160px`、顶栏 `<= 68px`，三断点 0 水平溢出，严禁对 `LOCKED` 节点及其祖先使用 `position: fixed`。

### 4.3 `refract-data.ts` & `index.tsx`
- 导出 `RefractCrmWorkspace` 与 `RefractCrmWorkspaceProps`；
- **叙事直驱**：读取 `semanticContent?.narrativeAtoms?.['rf.narrative.stage_title']`（默认 `'Refract Revenue Pipeline'`）渲染在 `#rf-stage-title`；读取 `semanticContent?.narrativeAtoms?.['rf.narrative.quota_summary']`（默认 `'Q4 quota 92% · $386k closed of $420k target'`）渲染在可见副标题；
- **左侧液态折光侧栏**：使用 `<RefractiveGlassDock>`（`mode="collapsible-sidebar"`，`physics={{ kernel: 'gaussian', radiusPx: 40, maxScale: 1.36 }}`），绑定 `eu_L1_rf_nav_dock`、`eu_L2_rf_brand_head`（含 `eu_L3_rf_brand_prism`、`eu_L3_rf_rail_collapse`）、`eu_L2_rf_route_dock`、3 个 `L3` 分组 + **全部 9 个独立 `L4` 路由**（`inbox` 角标 `3`、`tasks` 角标 `5`、`leads` 角标 `6`，均随操作实时同步）+ `eu_L2_rf_sidebar_footer`（含 `eu_L3_rf_quota_card` Q4 92% 进度条与 `eu_L3_rf_profile_row` Leah Moreno 账户）；
- **主舞台交互**：
  - 顶栏含 `#rf-stage-title`、`eu_L3_rf_cmd_trigger`（`⌘K` 命令面板按钮，亦支持 `Ctrl/Cmd+K`）、`eu_L3_rf_top_actions`（含 `#rf-theme-toggle` 明暗切换、3 色板切换、3 布局切换 `button[data-layout-choice="pipeline"|"focus"|"compact"]` 触发 WAAPI FLIP、`+ New deal` 按钮）；
  - 默认 `overview` 首屏完整挂载全部 38 EU（100% 唯一存在）：
    - `eu_L2_rf_kpi_strip`：4 枚 KPI 指标卡（Won `$229k`、Open pipeline `$846k`、Win rate `36%` 配 `OrbitProgressArc`、Leads `14`，均消费 `ExactGlyphReel`）；
    - `eu_L2_rf_mid_band`：锁区双线营收面积图卡（`eu_L3_rf_revenue_chart`，含 `SlidingSegmentedControl` `7D/30D/12M` 切换 + 实线/目标虚线对比 + CSV 导出）+ 外呼拨号台（`eu_L3_rf_call_desk`，3 位客户切换、一键拨号绿态/挂断并累加完成数）；
    - `eu_L2_rf_bottom_band`：重点商机卡（`eu_L3_rf_hot_deals`，含 `Pipeline ›` 跳转 `eu_L4_rf_pipeline_route`）+ 今日任务勾选卡（`eu_L3_rf_today_tasks`，勾选同步更新进度环与侧栏 `Tasks` 角标）；
  - 切换到其余 8 个路由（`inbox`/`calendar`/`tasks`/`pipeline`/`leads`/`contacts`/`quotes`/`reports`）时渲染对应真实可交互 CRM 视图（收件箱消未读、5 日日程、6 条任务勾选、3 列商机管线、6 条线索定级同步角标、客户一键跳转拨号、报价单状态切换、营收报表）；
  - 弹窗 `<dialog data-eu-id="eu_L1_rf_dialog" data-state={dialogOpen ? 'open' : 'closed'}>`：常驻 DOM，支持 `cmd`（命令面板实时检索 + Enter 执行）与 `deal`（新建商机入管线）双模式，带 Tab/Shift+Tab 焦点陷阱 + `Escape` 关闭精确归还焦点；
  - Toast `<div data-eu-id="eu_L1_rf_toast" role="status" aria-live="polite">` 常驻 DOM。

### 4.4 `apps/workbench/templates/v34/v34-refract-crm/contract.json`
严格按 `SPEC_00` 第 3.3 & 3.4.C 节编写：
- `schemaVersion: "3.6.0"`, `projectId: "v34-refract-crm"`, `revision: "v36-0001"`, `activeDomains: ["uiux", "visual"]`, `primaryBranch: "APP_WORKBENCH"`, `recipeId: "tactile-editorial"`, `rootId: "eu_L0_rf_workspace"`；
- 精确 **38 个节点**（逐一对应 `SPEC_00` 第 3.4.C 节；2 个 `LOCKED` 节点 `eu_L2_rf_route_dock` 与 `eu_L3_rf_revenue_chart` 均有清晰 `lockRationale`）；
- `atoms`：精确 **20 个带 `cssVar` 的原子**（对应 `REFRACT_TOKENS_REQUIRED` 全部 `--rf-*`）双向一致；`atoms.narrative` 含 `rf.narrative.stage_title` 与 `rf.narrative.quota_summary`；
- `edges`：**5 条带可执行 `replayPlan.steps` 的因果边**（1. 侧栏折叠 `TRIGGERS_STATE`；2. 点选 `eu_L4_rf_route_pipeline` 进入商机管线 `FILTERS_VIEW`；3. 营收分段器 `eu_L4_rf_rev_filter` 切换周期 `FILTERS_VIEW`；4. 点 `eu_L3_rf_cmd_trigger` 打开命令面板 `TRIGGERS_STATE`；5. 按 `Escape` 关闭弹窗归还焦点 `RESTORES_FOCUS`）；
- `flagshipSemantics`：完整填写，并在 `slotComposition` 声明 `@kaiwu/refractive-glass-dock`（`eu_L1_rf_nav_dock`）与 `@kaiwu/exact-glyph-reel`（`eu_L2_rf_kpi_strip`）。

## 5. 逐步施工步骤
1. 依次创建 `manifest.ts`、`refract-theme.ts`、`refract-data.ts`、`styles.ts`、`index.tsx`；
2. 编写 `apps/workbench/templates/v34/v34-refract-crm/contract.json`；
3. 运行秒级自检确认 `eu=38`、`tok=20`、`score=100`、`ok=true`、`rawNames=0` 与 TS 零报错。

## 6. 边界条件与严禁事项（Don'ts）
- 严禁修改 `v34-refract-crm/template.html`；
- 严禁无 SSR 守卫访问 `window`/`document`；严禁禁词、外网链接、位图、`!important`、`position: fixed` 于锁区或其祖先；
- 免跑全量构建与长耗时门禁。

## 7. 秒级自检指令
```powershell
pnpm --filter @kaiwu/registry typecheck; npx tsx -e "import fs from 'node:fs'; import { EUContractGraphSchema, auditContractSemantics, findRawEuDisplayNameViolations } from './packages/core-contracts/src/index.ts'; const c = EUContractGraphSchema.parse(JSON.parse(fs.readFileSync('apps/workbench/templates/v34/v34-refract-crm/contract.json','utf8'))); const h = auditContractSemantics(c, { strict: true }); const { evidence, ...rest } = c.atoms; const tok = Object.values(rest).flatMap(s => Object.values(s)).filter(a => a.cssVar).length; console.log({ eu: c.nodes.length, tok, score: h.score, ok: h.ok, rawNames: findRawEuDisplayNameViolations(c).length, issues: h.issues }); if (!h.ok || h.score !== 100 || c.nodes.length !== 38 || tok !== 20) process.exit(1);"
```

## 8. 极简完工回执格式
完工后在当前子分支将白名单 6 个文件 `git add` & `git commit -m "feat(flagship): upgrade v34-refract-crm to v36-dual full-semantic flagship"`，确认 `git status --short` 干净，向管控 AGY 发 `worker_done`（3~5 行：分支名、commit SHA、改动文件数、自检 `eu=38/tok=20/score=100` 结果）。
