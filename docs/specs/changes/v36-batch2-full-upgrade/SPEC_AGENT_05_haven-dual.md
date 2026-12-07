# SPEC_AGENT_05 · `v34-haven-admin` 全量升格 `v36-dual` 双轨全语义旗舰（Wave 2）

## 1. 任务唯一目标
将经典旗舰 `v34-haven-admin`（Haven 空间玻璃管理台）原地升格为 **100/100 语义健康度 `v36-dual` 双轨旗舰**：
1. 在 `packages/registry/src/components/haven-admin-workspace/` 打造自包含壳层组件 **`@kaiwu/haven-admin-workspace`**（导出 `HavenAdminWorkspace`），复用 `@kaiwu/refractive-glass-dock`（`mode="icon-rail"`，9 个图标路由保序拆 3 组全部独立 `L4` EU 节点 + 精确点击冒泡选中）与 `@kaiwu/exact-glyph-reel`，消费 `@kaiwu/theme-engine`（3 色板 + 深/浅双模）与 `@kaiwu/layout-engine`（真实 WAAPI FLIP 布局重排），并实时消费 `semanticContent.narrativeAtoms`；
2. 将 `apps/workbench/templates/v34/v34-haven-admin/contract.json` 重写为 **41 节点、20 `cssVar` Token、5 条可回放因果边、2 锁区** 的 `3.6.0` 全语义契约；
3. 严守 `apps/workbench/templates/v34/v34-haven-admin/template.html` **零字节不动**！

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：
  - `docs/specs/changes/v36-batch2-full-upgrade/SPEC_00_MASTER_CONTRACT.md`（重点第 1.3、3.3、3.4.B、5.2 节）
  - `packages/registry/src/components/refractive-glass-dock/index.tsx`（含 `useGlassSheen`, `SlidingSegmentedControl`, `OrbitProgressArc`）
  - `packages/registry/src/components/edith-swarm-monitor/{manifest.ts,edith-theme.ts,styles.ts,index.tsx}`
  - `apps/workbench/templates/v34/flagship-edith-monitor/contract.json`
- **独占白名单（仅允许创建/修改以下文件）**：
  - `packages/registry/src/components/haven-admin-workspace/manifest.ts`
  - `packages/registry/src/components/haven-admin-workspace/haven-theme.ts`
  - `packages/registry/src/components/haven-admin-workspace/haven-data.ts`
  - `packages/registry/src/components/haven-admin-workspace/styles.ts`
  - `packages/registry/src/components/haven-admin-workspace/index.tsx`
  - `apps/workbench/templates/v34/v34-haven-admin/contract.json`
- **严禁触碰黑名单**：
  - **严禁修改 `apps/workbench/templates/v34/v34-haven-admin/template.html`**（LF SHA-256 锁定 `2dc631a3182f5662a94137248cb584e033607dd122d6dcd4532d11362e875de3`）；
  - 严禁修改 `packages/registry/src/runtime.ts`、`apps/workbench/templates/v34/manifest.json`、`scripts/*`、`tests/*`（归 Worker 7）。

## 3. 现状与精确代码锚点
- 现有 `v34-haven-admin/contract.json` 为 `3.5.0` 旧契约，9 枚图标路由完全未拆出独立 EU 节点；
- 本次按原版 `RAIL_ITEMS` 保序拆成 3 个 L3 逻辑组（`core`: overview/search/orders，`commerce`: products/customers/apps，`collab`: messages/calendar/analytics），满足 `GN-01` 出度 `<= 7` 且每枚图标均对应独立 `L4` 节点。

## 4. 精确接口、视觉与语义契约（零省略）

### 4.1 `manifest.ts`
- 导出 `HAVEN_TOKENS_REQUIRED`（20 个 `--hv-*` CSS 变量名）与 `havenAdminWorkspaceManifest`：
  - `id`: `'@kaiwu/haven-admin-workspace'`，`slug`: `'haven-admin-workspace'`，`name`: `'Haven Spatial Glass Admin'`，`category`: `'shell-patterns'`，`spatialTier`: `'2D'`，`entryFile`: `'index.tsx'`
  - `dependencies`: `['react']`，`registryDependencies`: `['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel']`
  - `tokensRequired`: 标准 10 个 `--kw-*` 令牌
  - `controls`:
    - `theme`: `['dark', 'light']` (default `'dark'`)
    - `palette`: `['glacier-glass', 'obsidian-mint', 'alabaster-ice']` (default `'glacier-glass'`)
    - `layout`: `['bento', 'focus', 'ops']` (default `'bento'`)
  - `physicsPresets`: `{ snappy: { theme: 'dark', palette: 'glacier-glass', layout: 'bento' }, 'heavy-glass': { theme: 'dark', palette: 'obsidian-mint', layout: 'focus' }, silk: { theme: 'light', palette: 'alabaster-ice', layout: 'ops' } }`
  - `assertions`: `['UI-01', 'UI-02', 'UI-03', 'UI-04', 'V-01', 'V-02', 'V-03']`
  - `shellMeta`: `{ selfContained: true, styleId: 'kaiwu-haven-styles', styleFilename: 'haven.css', layered: true, htmlLang: 'en', htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' }, defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'glacier-glass', 'data-layout': 'bento' } }`

### 4.2 `haven-theme.ts` & `styles.ts`
- `haven-theme.ts`：消费 `@kaiwu/theme-engine`（`applyDocumentThemeState`），定义 `HAVEN_PALETTES`（`glacier-glass` 冰川灰玻璃 / `obsidian-mint` 曜石薄荷玻璃 / `alabaster-ice` 雪花冰白玻璃）× 深/浅双模共 6 套高对比色板（正文 `>= 5.0:1`，大字 `>= 3.5:1`），导出 `applyHavenDocumentTheme`、`isHavenThemeMode`、`isHavenPaletteId`、`isHavenLayoutId`。
- `styles.ts`：导出 `HAVEN_STYLES_CSS`，采用标准 5 层 `@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;`（0 `!important`、0 外部 URL、0 位图）：
  - 合并 `REFRACTIVE_GLASS_DOCK_CSS` 并将 `--kw-dock-*` 映射到 `--hv-dock-*`；
  - 还原 visionOS 灰暖空间房间渐变 + 整窗大圆角磨砂外壳 + 冷蓝棱面高光与 `useGlassSheen` 指针跟随边框光斑；
  - 三种布局 `[data-layout="bento"]`（3 列 Bento）/ `[data-layout="focus"]`（目标与营收主双列）/ `[data-layout="ops"]`（遥测审批优先排布）真实重排 3 大列（`col-target`、`col-commercial`、`col-telemetry`）触发 WAAPI FLIP；
  - 控制 `1440×900` 默认首屏总高 `<= 1160px`、顶栏 `<= 68px`，三断点 0 水平溢出，严禁对 `LOCKED` 节点及其祖先使用 `position: fixed`。

### 4.3 `haven-data.ts` & `index.tsx`
- 导出 `HavenAdminWorkspace` 与 `HavenAdminWorkspaceProps`；
- **叙事直驱**：读取 `semanticContent?.narrativeAtoms?.['hv.narrative.stage_title']`（默认 `'Haven Spatial Operations'`）渲染在 `#hv-stage-title`；读取 `semanticContent?.narrativeAtoms?.['hv.narrative.target_summary']`（默认 `'Quarterly telemetry aligned across 4 commercial streams'`）渲染在可见副标题；
- **左侧 68px 图标磁吸导轨**：使用 `<RefractiveGlassDock>`（`mode="icon-rail"`，`physics={{ kernel: 'gaussian', radiusPx: 46, maxScale: 1.34 }}`），绑定 `eu_L1_hv_nav_rail`、`eu_L2_hv_route_dock`、3 个 `L3` 组 + **全部 9 个独立 `L4` 图标路由**（`messages` 带动态未读角标初始 `3`）+ `eu_L2_hv_rail_utilities`（`eu_L3_hv_settings_btn` 打开目标编辑弹窗、`eu_L3_hv_reset_btn` 重置会话并 Toast）；
- **主舞台交互**：
  - 顶栏含 `#hv-stage-title`、4 业务领域 `SlidingSegmentedControl`（`Overview / Sales / Marketing / Support`，`eu_L3_hv_domain_tabs`，切换联动全局营收/目标/审批/KPI 读数）、`eu_L3_hv_top_actions`（含 `#hv-theme-toggle` 明暗切换、3 色板切换、3 布局切换 `button[data-layout-choice="bento"|"focus"|"ops"]` 触发 WAAPI FLIP、SC 账户徽章）；
  - 默认 `overview` 首屏完整挂载全部 3 列 EU（保证 41 EU 100% 唯一存在）：
    - 左列 `eu_L2_hv_col_target`：Team 在线卡（矢量头像 + 在线状态）+ 锁区季度目标表盘（`eu_L3_hv_target_dial`，`OrbitProgressArc` 36 刻度 + `ExactGlyphReel` `%` + `±4%` 步进与 Forecast 外环开关）；
    - 中列 `eu_L2_hv_col_commercial`：营收面积曲线卡（`Today/Week/Month` 切换）+ 新增线索迷你柱 + Approvals 3 条待审队列（支持逐条 Approve/Reject 更新计数）+ 7 日 Sales 柱状图（`Week/Month/Year` 切换）；
    - 右列 `eu_L2_hv_col_telemetry`：2×2 Live KPI 独立开关矩阵 + Discovery Call 音频波形播放器（可点击/键盘 `ArrowLeft/ArrowRight` 拖拽进度、播放/暂停、`1x/1.5x/2x` 倍速）；
  - 切换到其余 8 个路由（`search`、`orders`、`products`、`customers`、`apps`、`messages`、`calendar`、`analytics`）时渲染各自真实可交互工作视图（搜索过滤、订单状态变更、SKU/集成模块开关、消息阅读清零未读角标同步导轨、周历排班与 Focus Shield、深度分析周期切换）；
  - 弹窗 `<dialog data-eu-id="eu_L1_hv_dialog" data-state={dialogOpen ? 'open' : 'closed'}>`：常驻 DOM，由 `#hv-settings-btn`（`[data-eu-id="eu_L3_hv_settings_btn"]`）打开目标数值编辑表单，支持 Tab/Shift+Tab 焦点陷阱 + `Escape` 关闭精确归还焦点；
  - Toast `<div data-eu-id="eu_L1_hv_toast" role="status" aria-live="polite">` 常驻 DOM。

### 4.4 `apps/workbench/templates/v34/v34-haven-admin/contract.json`
严格按 `SPEC_00` 第 3.3 & 3.4.B 节编写：
- `schemaVersion: "3.6.0"`, `projectId: "v34-haven-admin"`, `revision: "v36-0001"`, `activeDomains: ["uiux", "visual"]`, `primaryBranch: "APP_WORKBENCH"`, `recipeId: "tactile-editorial"`, `rootId: "eu_L0_hv_workspace"`；
- 精确 **41 个节点**（逐一对应 `SPEC_00` 第 3.4.B 节；2 个 `LOCKED` 节点 `eu_L2_hv_route_dock` 与 `eu_L3_hv_target_dial` 均有清晰 `lockRationale`）；
- `atoms`：精确 **20 个带 `cssVar` 的原子**（对应 `HAVEN_TOKENS_REQUIRED` 全部 `--hv-*`）双向一致；`atoms.narrative` 含 `hv.narrative.stage_title` 与 `hv.narrative.target_summary`；
- `edges`：**5 条带可执行 `replayPlan.steps` 的因果边**（1. 切换业务领域 Tab `FILTERS_VIEW`；2. 点选 `eu_L4_hv_route_orders` 切换订单视图 `FILTERS_VIEW`；3. 审批操作 `eu_L4_hv_approve_action` 推进队列 `TRIGGERS_STATE`；4. 点 `eu_L3_hv_settings_btn` 打开目标编辑弹窗 `TRIGGERS_STATE`；5. 按 `Escape` 关闭弹窗归还焦点 `RESTORES_FOCUS`）；
- `flagshipSemantics`：完整填写，并在 `slotComposition` 声明 `@kaiwu/refractive-glass-dock`（`eu_L1_hv_nav_rail`）与 `@kaiwu/exact-glyph-reel`（`eu_L3_hv_target_dial`）。

## 5. 逐步施工步骤
1. 依次创建 `manifest.ts`、`haven-theme.ts`、`haven-data.ts`、`styles.ts`、`index.tsx`；
2. 编写 `apps/workbench/templates/v34/v34-haven-admin/contract.json`；
3. 运行秒级自检确认 `eu=41`、`tok=20`、`score=100`、`ok=true`、`rawNames=0` 与 TS 零报错。

## 6. 边界条件与严禁事项（Don'ts）
- 严禁修改 `v34-haven-admin/template.html`；
- 严禁无 SSR 守卫访问 `window`/`document`；严禁禁词、外网链接、位图、`!important`、`position: fixed` 于锁区或其祖先；
- 免跑全量构建与长耗时门禁。

## 7. 秒级自检指令
```powershell
pnpm --filter @kaiwu/registry typecheck; npx tsx -e "import fs from 'node:fs'; import { EUContractGraphSchema, auditContractSemantics, findRawEuDisplayNameViolations } from './packages/core-contracts/src/index.ts'; const c = EUContractGraphSchema.parse(JSON.parse(fs.readFileSync('apps/workbench/templates/v34/v34-haven-admin/contract.json','utf8'))); const h = auditContractSemantics(c, { strict: true }); const { evidence, ...rest } = c.atoms; const tok = Object.values(rest).flatMap(s => Object.values(s)).filter(a => a.cssVar).length; console.log({ eu: c.nodes.length, tok, score: h.score, ok: h.ok, rawNames: findRawEuDisplayNameViolations(c).length, issues: h.issues }); if (!h.ok || h.score !== 100 || c.nodes.length !== 41 || tok !== 20) process.exit(1);"
```

## 8. 极简完工回执格式
完工后在当前子分支将白名单 6 个文件 `git add` & `git commit -m "feat(flagship): upgrade v34-haven-admin to v36-dual full-semantic flagship"`，确认 `git status --short` 干净，向管控 AGY 发 `worker_done`（3~5 行：分支名、commit SHA、改动文件数、自检 `eu=41/tok=20/score=100` 结果）。
