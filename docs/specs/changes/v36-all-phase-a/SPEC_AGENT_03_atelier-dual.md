# SPEC_AGENT_03 · `flagship-atelier-os` 升格 `v36-dual`（Wave 1 · 12/12 暖玉折光工作台）

## 1. 任务唯一目标
将原创旗舰 `flagship-atelier-os`（霁云 Atelier OS 暖玉折光工作台）重做为 **12/12 规则、100/100 语义健康度 `v36-dual` 双轨旗舰**：
1. 在 `packages/registry/src/components/atelier-os-workspace/` 打造 `@kaiwu/atelier-os-workspace`（导出 `AtelierOsWorkspace`），复用 `@kaiwu/refractive-glass-dock`（6 个完整 SPA 业务路由全部独立 `L4` EU 节点 + 精确点击冒泡选中）与 `@kaiwu/exact-glyph-reel`，还原东方宣纸暖玉折光美学（朱砂/青玉/古铜/宣纸）并补齐深焙暗夜双模、3 色板与 3 布局 WAAPI FLIP；
2. 将 `apps/workbench/templates/v34/flagship-atelier-os/contract.json` 重写为 **22 节点、20 `--at-*` Token、5 条可回放因果边、2 锁区** 的 `3.6.0` 全语义契约；
3. 严守 `apps/workbench/templates/v34/flagship-atelier-os/template.html` **零字节不动**！

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：
  - `docs/specs/changes/v36-all-phase-a/SPEC_00_MASTER_CONTRACT.md`
  - `apps/workbench/templates/v34/flagship-atelier-os/template.html`（只读！）
  - `packages/registry/src/components/code-xr-workspace/{manifest.ts,index.tsx,styles.ts}`（参照刚完成的同构 `APP_WORKBENCH` + `RefractiveGlassDock` 旗舰范式）
- **独占白名单**：
  - `packages/registry/src/components/atelier-os-workspace/manifest.ts`
  - `packages/registry/src/components/atelier-os-workspace/atelier-theme.ts`
  - `packages/registry/src/components/atelier-os-workspace/atelier-data.ts`
  - `packages/registry/src/components/atelier-os-workspace/styles.ts`
  - `packages/registry/src/components/atelier-os-workspace/index.tsx`
  - `apps/workbench/templates/v34/flagship-atelier-os/contract.json`
- **严禁触碰黑名单**：严禁改动 `flagship-atelier-os/template.html`、`runtime.ts`、`manifest.json`、`scripts/*`、`tests/*`。

## 3. 精确契约（严格对齐 `SPEC_00` 第 2 节）
1. **`manifest.ts`**：导出 `ATELIER_TOKENS_REQUIRED`（20 个 `--at-*`）与 `atelierOsWorkspaceManifest`：`id: '@kaiwu/atelier-os-workspace'`, `slug: 'atelier-os-workspace'`, `category: 'shell-patterns'`, `spatialTier: '2D'`, `dependencies: ['react']`, `registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel']`, `controls: theme(['light','dark']), palette(['warm-jade','cinnabar-porcelain','celadon-ink']), layout(['studio','focus','compact'])`, `shellMeta: { selfContained: true, styleId: 'kaiwu-atelier-styles', styleFilename: 'atelier.css', layered: true, htmlLang: 'zh-CN', htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' }, defaultHtmlAttrs: { 'data-theme': 'light', 'data-palette': 'warm-jade', 'data-layout': 'studio' } }`。
2. **左侧折光侧栏与 6 路由全部独立 L4**：
   - 使用 `<RefractiveGlassDock>`（`mode="collapsible-sidebar"`），深朱漆暖玉折光侧栏，挂载 2 个 `L3` 导航分组（核心业务组：`overview` 经营总览 / `studio` 项目冲刺 / `finance` 营收账务；团队与资产组：`team` 主创团队 / `archive` 交付资产 / `settings` 工作区设置），**6 枚路由按钮全部拥有独立 `L4` EU 节点**（`eu_L4_at_route_overview`..`eu_L4_at_route_settings`），点击不 `stopPropagation`，精准联动工作台左树高亮！
3. **主舞台与 V-01/V-02 严控**：
   - 顶栏（`<= 68px`）：`#at-workspace-title`（读 `at.narrative.workspace_title`）、副标题（读 `at.narrative.sprint_summary`）、`#at-theme-toggle`、3 色板、3 布局 `button[data-layout-choice="studio"|"focus"|"compact"]`（驱动 `[data-eu-id="eu_L1_at_stage"]` WAAPI FLIP `duration: 460`）、`#at-cmd-trigger`（`⌘K` 命令盘与新建委任）；
   - 默认 `overview` 首屏紧凑 Bento 布局（**1440×900 总文档高 `<= 1160px`**，绝不超 `1.45` 门禁！）：季度交付冲刺主卡（锁区 `eu_L3_at_sprint_card` + `OrbitProgressArc` 轨道环）+ 本周审稿日历（7 天切换联动日程）+ 4 枚 KPI 指标卡（`ExactGlyphReel` + SVG 走势）+ 营收与成本双柱图（`SlidingSegmentedControl` 周期切换 + CSV 导出）+ 业务线占比环；切至其余 5 路由呈现对应真实交互视图；
   - 常驻 `<dialog data-eu-id="eu_L1_at_dialog" data-state={open ? 'open' : 'closed'}>`（命令盘检索 + 新建委任表单，Tab 焦点陷阱 + `Escape` 焦点归还）；常驻 `<div data-eu-id="eu_L1_at_toast">`。
4. **`contract.json`**：`schemaVersion: "3.6.0"`, `projectId: "flagship-atelier-os"`, `revision: "v36-0001"`, `activeDomains: ["uiux", "visual"]`, `primaryBranch: "APP_WORKBENCH"`, `rootId: "eu_L0_at_workspace"`；**精确 22 节点**（L0–L4 连续、全部 `rendered: true`、出度 `<= 7`、0 裸名）、**20 `--at-*` Token**、2 锁区（`eu_L2_at_route_dock`, `eu_L3_at_sprint_card` 无 `position: fixed`）、**5 条可回放因果边**（侧栏折叠、切 `studio` 路由、营收周期切换、打开命令盘、Escape 归还焦点）。

## 4. 秒级自检与完工提交
```powershell
pnpm --filter @kaiwu/registry typecheck; npx tsx -e "import fs from 'node:fs'; import { EUContractGraphSchema, auditContractSemantics, findRawEuDisplayNameViolations } from './packages/core-contracts/src/index.ts'; const c = EUContractGraphSchema.parse(JSON.parse(fs.readFileSync('apps/workbench/templates/v34/flagship-atelier-os/contract.json','utf8'))); const h = auditContractSemantics(c, { strict: true }); const { evidence, ...rest } = c.atoms; const tok = Object.values(rest).flatMap(s => Object.values(s)).filter(a => a.cssVar).length; console.log({ eu: c.nodes.length, tok, score: h.score, ok: h.ok, rawNames: findRawEuDisplayNameViolations(c).length, issues: h.issues }); if (!h.ok || h.score !== 100 || c.nodes.length !== 22 || tok !== 20) process.exit(1);"
```
通过后 `git commit -m "feat(flagship): upgrade flagship-atelier-os to v36-dual (12/12)"`，回报 `worker_done`。
