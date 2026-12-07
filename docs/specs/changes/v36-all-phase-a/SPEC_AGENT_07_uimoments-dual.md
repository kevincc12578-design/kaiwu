# SPEC_AGENT_07 · `v34-ui-moments-36` 升格 `v36-dual`（Wave 2 · 14/14 36 枚微交互矩阵）

## 1. 任务唯一目标
将经典旗舰 `v34-ui-moments-36`（UI Moments 36 微交互矩阵）重做为 **14/14 规则、100/100 语义健康度 `v36-dual` 双轨旗舰**：
1. 在 `packages/registry/src/components/ui-moments-matrix/` 打造 `@kaiwu/ui-moments-matrix`（导出 `UiMomentsMatrix`），完整呈现全部 **36 枚可交互微动效标本卡片**（Loaders 12 + Controls 9 + Feedback 8 + Workspace 7），含 5 分类筛选、Auto Cycle 自动巡演、`Slow Mo 1.0x ↔ 0.25x` 全局 4 倍慢动作、每卡 `↗` 规格与代码检查弹窗，同时在 `slotComposition` 组合关联 `@kaiwu/kinetic-micro-pack`；
2. 将 `apps/workbench/templates/v34/v34-ui-moments-36/contract.json` 重写为 **18 节点、20 `--um-*` Token、5 条可回放因果边、2 锁区** 的 `3.6.0` 全语义契约（100% `rendered: true`，彻底清除原有 6 个伪分组！）；
3. 严守 `apps/workbench/templates/v34/v34-ui-moments-36/template.html` **零字节不动**！

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：
  - `docs/specs/changes/v36-all-phase-a/SPEC_00_MASTER_CONTRACT.md`
  - `apps/workbench/templates/v34/v34-ui-moments-36/template.html`（只读！完整对照 36 枚标本编号 `01..36`、名称、分类与动效细节）
  - `packages/registry/src/components/kinetic-loaders-gallery/{manifest.ts,index.tsx,styles.ts}`（参照同类 14/14 标本画廊双轨旗舰范式）
  - `packages/registry/src/components/kinetic-micro-pack/manifest.ts`（核查其 `dependencies`）
- **独占白名单**：
  - `packages/registry/src/components/ui-moments-matrix/manifest.ts`
  - `packages/registry/src/components/ui-moments-matrix/ui-moments-theme.ts`
  - `packages/registry/src/components/ui-moments-matrix/ui-moments-data.ts`
  - `packages/registry/src/components/ui-moments-matrix/styles.ts`
  - `packages/registry/src/components/ui-moments-matrix/index.tsx`
  - `apps/workbench/templates/v34/v34-ui-moments-36/contract.json`
- **严禁触碰黑名单**：严禁改动 `v34-ui-moments-36/template.html`、`runtime.ts`、`manifest.json`、`scripts/*`、`tests/*`。

## 3. 精确契约（严格对齐 `SPEC_00` 第 2 节）
1. **`manifest.ts`**：导出 `UI_MOMENTS_TOKENS_REQUIRED`（20 个 `--um-*`）与 `uiMomentsMatrixManifest`：`id: '@kaiwu/ui-moments-matrix'`, `slug: 'ui-moments-matrix'`, `category: 'shell-patterns'`, `spatialTier: '2D'`, `registryDependencies: ['@kaiwu/kinetic-micro-pack']`（核查并集 `dependencies` 确保脱壳构建零缺失）, `controls: theme(['dark','light']), palette(['oled-mono','cobalt-craft','alabaster-studio']), layout(['matrix','spotlight','compact'])`, `shellMeta: { selfContained: true, styleId: 'kaiwu-ui-moments-styles', styleFilename: 'ui-moments.css', layered: true, htmlLang: 'en', htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' }, defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'oled-mono', 'data-layout': 'matrix' } }`。
2. **完整 36 枚微交互与全局实验控制**：
   - 顶栏：`#um-gallery-title`（读 `um.narrative.gallery_title`）、副标题（读 `um.narrative.motion_summary`）、5 分类筛选按钮（`All 36 / Loaders / Controls / Feedback / Workspace`）、`Auto Cycle`、`Slow Mo 1.0x / 0.25x`（改 `--um-slow-scale`）、`#um-theme-toggle`、3 色板、3 布局 `button[data-layout-choice="matrix"|"spotlight"|"compact"]`（驱动 `[data-eu-id="eu_L1_um_stage"]` WAAPI FLIP `duration: 460`）、`#um-specs-trigger`（打开规格检查弹窗）；
   - 全部 36 枚标本卡片（`data-moment-id="01".."36"`）全部真实可点击交互并具备独特矢量/CSS 动效，且在 `reducedMotion` 时所有 CSS 动画清零保持静姿；每卡右上角 `↗` 按钮打开规格与 CSS/React 代码弹窗；
   - 底部 4 大家族分类统计与 Token/CSV 规范导出；
   - 常驻 `<dialog data-eu-id="eu_L1_um_dialog" data-state={open ? 'open' : 'closed'}>`（标本编号、缓动曲线、代码片段复制、切换 0.25x 慢动作，带 Tab 焦点陷阱 + `Escape` 焦点归还）；常驻 `<div data-eu-id="eu_L1_um_toast">`。
3. **`contract.json`**：`schemaVersion: "3.6.0"`, `projectId: "v34-ui-moments-36"`, `revision: "v36-0001"`, `activeDomains: ["uiux", "web", "visual"]`, `primaryBranch: "NARRATIVE_SITE"`, `rootId: "eu_L0_um_gallery"`；**精确 18 节点**（L0–L3 连续、全部 `rendered: true`、出度 `<= 7`、0 裸名）、**20 `--um-*` Token**、2 锁区（`eu_L2_um_controls`, `eu_L2_um_loaders_grp` 无 `position: fixed`）、**5 条可回放因果边**（分类筛选 `Controls`、切换 Slow Mo 0.25x、卡片点赞/开关交互、打开 Specs 弹窗、Escape 归还焦点）。

## 4. 秒级自检与完工提交
```powershell
pnpm --filter @kaiwu/registry typecheck; npx tsx -e "import fs from 'node:fs'; import { EUContractGraphSchema, auditContractSemantics, findRawEuDisplayNameViolations } from './packages/core-contracts/src/index.ts'; const c = EUContractGraphSchema.parse(JSON.parse(fs.readFileSync('apps/workbench/templates/v34/v34-ui-moments-36/contract.json','utf8'))); const h = auditContractSemantics(c, { strict: true }); const { evidence, ...rest } = c.atoms; const tok = Object.values(rest).flatMap(s => Object.values(s)).filter(a => a.cssVar).length; console.log({ eu: c.nodes.length, tok, score: h.score, ok: h.ok, rawNames: findRawEuDisplayNameViolations(c).length, issues: h.issues }); if (!h.ok || h.score !== 100 || c.nodes.length !== 18 || tok !== 20) process.exit(1);"
```
通过后 `git commit -m "feat(flagship): upgrade v34-ui-moments-36 to v36-dual (14/14)"`，回报 `worker_done`。
