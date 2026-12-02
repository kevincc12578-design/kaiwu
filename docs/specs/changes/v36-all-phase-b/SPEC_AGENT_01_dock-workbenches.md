# SPEC_AGENT_01 · 升格 3 套侧栏工作台（Linear + Screen Studio + Family Fluid）

## 1. 任务唯一目标
一次性将 3 套带左侧磁吸导轨的工作台原地升格为 **12/12 规则、100/100 语义健康度 `v36-dual` 双轨旗舰**：
1. `v34-linear-workspace` → `@kaiwu/linear-issue-workspace`（`LinearIssueWorkspace`，24 EU / 20 `--ln-*` Token）
2. `v34-screen-studio` → `@kaiwu/screen-studio-editor`（`ScreenStudioEditor`，24 EU / 20 `--ss-*` Token）
3. `v34-family-fluid` → `@kaiwu/family-wallet-workspace`（`FamilyWalletWorkspace`，24 EU / 20 `--fm-*` Token）

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：
  - `docs/specs/changes/v36-all-phase-b/SPEC_00_MASTER_CONTRACT.md`（逐字核对第 1.2 & 2 节全部冻结 ID/选择器/对比度校准！）
  - 只读原 `apps/workbench/templates/v34/{v34-linear-workspace,v34-screen-studio,v34-family-fluid}/template.html`
  - 参照现有同构壳层 `packages/registry/src/components/code-xr-workspace/` 与 `packages/registry/src/components/refractive-glass-dock/index.tsx`
- **独占白名单**：
  - `packages/registry/src/components/linear-issue-workspace/{manifest.ts,linear-theme.ts,linear-data.ts,styles.ts,index.tsx}`
  - `packages/registry/src/components/screen-studio-editor/{manifest.ts,screen-studio-theme.ts,screen-studio-data.ts,styles.ts,index.tsx}`
  - `packages/registry/src/components/family-wallet-workspace/{manifest.ts,family-theme.ts,family-data.ts,styles.ts,index.tsx}`
  - `apps/workbench/templates/v34/v34-linear-workspace/contract.json`
  - `apps/workbench/templates/v34/v34-screen-studio/contract.json`
  - `apps/workbench/templates/v34/v34-family-fluid/contract.json`
- **严禁触碰黑名单**：严禁改动任何 `template.html`、`runtime.ts`、`manifest.json`、`scripts/*`、`tests/*`。

## 3. 精确契约（逐套零省略，遇契约缺失立即 `ask` 熔断）
共性要求（3 套均须满足）：
- 纯 `dependencies: ['react']`，0 `https?://` 外链，0 位图，0 禁词，0 `!important`，0 锁区 `position: fixed`，`1440×900` 顶栏 `<= 68px` & 文档高 `<= 1160px`，3 断点 0 水平溢出，3 色板 × 深浅双模（正文 `>= 5.0:1`），3 布局 WAAPI FLIP（`duration: 460` on `eu_L1_<xx>_stage`），常驻 `<dialog data-eu-id="eu_L1_<xx>_dialog">`（Tab 焦点陷阱 + Escape 焦点归还）与 `<div data-eu-id="eu_L1_<xx>_toast">`；
- 左侧磁吸导轨均使用 `<RefractiveGlassDock>`，每个路由图标均为独立 `L4` 中文语义 EU 节点且点击不 `stopPropagation`；

1. **`v34-linear-workspace`（`@kaiwu/linear-issue-workspace` / `24 EU` / `20 --ln-*`）**：
   - 侧栏 4 独立 L4 路由（`issues`/`isometric`/`diff`/`cycles`）与顶栏 `SlidingSegmentedControl` 双向同步；
   - 标志性功能：3 菱形等轴测架构拓扑 SVG + 可调速流脉冲（`Pulse 1x/2.5x`，`reducedMotion` 静止）+ 活跃议题队列（点击切换 `In Progress ↔ Done`）+ `Linear Agent: On/Off` + Split/Unified 代码 Diff 检视与 3 主题（Obsidian/Nord/Mono）+ CSV 导出 + `Create New Issue` 弹窗（`#ln-new-issue-trigger` 提交实时头插新议题）；
   - 色板：`obsidian-indigo`（主按钮 `#4c58c9` 配纯白字 ≥5.3:1）/ `nord-frost` / `paper-graphite`；叙事 Key：`ln.narrative.workspace_title`（`#ln-workspace-title`）、`ln.narrative.cycle_summary`；锁区：`eu_L2_ln_route_dock`、`eu_L3_ln_isometric_card`；5 条可回放因果边。
2. **`v34-screen-studio`（`@kaiwu/screen-studio-editor` / `24 EU` / `20 --ss-*`）**：
   - 侧栏 4 独立 L4 模块路由（`recording`/`editing`/`cursor`/`sharing`）；
   - 标志性功能：局部自动变焦画布（3 个可点击 KPI 热区动态变焦 `transform-origin` + `scale` + 平滑光标 + 可左右换位 Camera PiP）+ 3 档音频处理与 40 根音频联动波形柱 + 3 轨时间轴（Video / Zoom Keyframes / Audio，支持关键帧跳转与轨道筛选）+ CSV 导出 + `Export Recording` 弹窗（`#ss-export-trigger`）；
   - 色板：`violet-cinema`（按钮紫加深 `#6d28d9` 配白字 ≥5.8:1）/ `teal-broadcast` / `studio-daylight`；叙事 Key：`ss.narrative.studio_title`（`#ss-studio-title`）、`ss.narrative.capture_meta`；锁区：`eu_L2_ss_route_dock`、`eu_L3_ss_zoom_canvas`；5 条可回放因果边。
3. **`v34-family-fluid`（`@kaiwu/family-wallet-workspace` / `24 EU` / `20 --fm-*`）**：
   - 侧栏 4 独立 L4 动作路由（`send`/`swap`/`speed`/`yield`）与右侧 Contextual Morphing Tray 变形抽屉双向同步；
   - 标志性功能：4 周期资产面积曲线（`1D/1W/1M/1Y` + `ExactGlyphReel` 总资产 `$148,920.40`）+ `@kaiwu/segmented-arc-gauge` 资产配比环（ETH/USDC/SOL）+ Gas 折线 + 4 态变形抽屉提交即写入底部链上回执卡阵 + 回执筛选与 CSV 导出 + `Family Recovery Vault` 弹窗（`#fm-vault-trigger`）；
   - 色板：`sky-ceramic`（浅色默认！强校准对比度：按钮/胶囊文字 `#0369a1`/`#065f46`/`#4b5563` 均 ≥5.2:1）/ `mint-vault` / `midnight-ledger`；叙事 Key：`fm.narrative.account_handle`（`#fm-account-title`）、`fm.narrative.portfolio_caption`；锁区：`eu_L2_fm_route_dock`、`eu_L3_fm_morph_tray`；5 条可回放因果边。

## 4. 秒级自检与完工提交（严禁启常驻服务或跑全量重验）
```powershell
pnpm --filter @kaiwu/registry typecheck; npx tsx -e "import fs from 'node:fs'; import { EUContractGraphSchema, auditContractSemantics, findRawEuDisplayNameViolations } from './packages/core-contracts/src/index.ts'; for (const [id, eu] of [['v34-linear-workspace',24],['v34-screen-studio',24],['v34-family-fluid',24]]) { const c = EUContractGraphSchema.parse(JSON.parse(fs.readFileSync('apps/workbench/templates/v34/'+id+'/contract.json','utf8'))); const h = auditContractSemantics(c, { strict: true }); const { evidence, ...rest } = c.atoms; const tok = Object.values(rest).flatMap(s => Object.values(s)).filter(a => a.cssVar).length; console.log(id, { eu: c.nodes.length, tok, score: h.score, ok: h.ok, raw: findRawEuDisplayNameViolations(c).length }); if (!h.ok || h.score !== 100 || c.nodes.length !== eu || tok !== 20) process.exit(1); }"
```
通过后 `git commit -m "feat(phase-b): upgrade linear, screen-studio and family-fluid to v36-dual"`，向管控 AGY 回报 `worker_done`。
