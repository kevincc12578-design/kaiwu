# SPEC_AGENT_01 · 升格 3 套协作排班工作台（Amie + WeekSync + Daylight E-Ink）

## 1. 任务唯一目标
将 3 套协作与排班工作台原地升格为 **12/12 规则、100/100 语义健康度 `v36-dual` 双轨旗舰**：
1. `v34-amie-collab` → `@kaiwu/amie-collab-workspace`（`AmieCollabWorkspace`, 22 EU / 20 `--am-*`）
2. `v34-weeksync-paper` → `@kaiwu/weeksync-paper-workspace`（`WeeksyncPaperWorkspace`, 22 EU / 20 `--ws-*`）
3. `v34-daylight-eink` → `@kaiwu/daylight-eink-workspace`（`DaylightEinkWorkspace`, 22 EU / 20 `--dl-*`）

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`docs/specs/changes/v36-all-phase-c/SPEC_00_MASTER_CONTRACT.md`、只读原 3 份 `template.html`、参照 `packages/registry/src/components/linear-issue-workspace/`。
- **独占白名单**：
  - `packages/registry/src/components/amie-collab-workspace/{manifest.ts,amie-theme.ts,amie-data.ts,styles.ts,index.tsx}`
  - `packages/registry/src/components/weeksync-paper-workspace/{manifest.ts,weeksync-theme.ts,weeksync-data.ts,styles.ts,index.tsx}`
  - `packages/registry/src/components/daylight-eink-workspace/{manifest.ts,daylight-theme.ts,daylight-data.ts,styles.ts,index.tsx}`
  - `apps/workbench/templates/v34/{v34-amie-collab,v34-weeksync-paper,v34-daylight-eink}/contract.json`
- **严禁触碰黑名单**：严禁修改任何 `template.html`、`runtime.ts`、`manifest.json`、`scripts/*`、`tests/*`。

## 3. 精确契约（遇假 API 立即 `ask` Master 熔断，严禁硬编假实现）
共性红线：纯 `dependencies: ['react']`，0 `https?://`，0 位图，0 禁词，0 `!important`，0 锁区 `position: fixed`，`1440×900` 顶栏 `<= 68px` & 文档高 `<= 1160px`，3 断点 0 溢出，3 色板 × 深浅双模（正文 `>= 5.0:1`），3 布局 WAAPI FLIP（`duration: 460` on `eu_L1_<xx>_stage`），常驻 `<dialog data-eu-id="eu_L1_<xx>_dialog">`（焦点陷阱 + Escape 焦点归还）与 `<div data-eu-id="eu_L1_<xx>_toast">`，3 套均复用 `<RefractiveGlassDock>`（全部 4 枚侧栏路由独立 `L4` EU，点击冒泡不 `stopPropagation`）与 `@kaiwu/exact-glyph-reel`。

1. **`v34-amie-collab`（22 EU / 20 `--am-*`）**：
   - 4 枚 L4 侧栏路由（`notes`/`week`/`onboarding`/`faq`）+ 总工时 `ExactGlyphReel` `26h`；
   - AI 会议转写卡（3 条带时间戳 `00:14/00:31/00:47` 行点击高亮推入日程 + `Advance Highlight`）+ 可折叠 `Ask Amie Capsule`（2 快捷 Prompt）+ `Week 47 Schedule Matrix`（All/Focus/Sync/Deep Work 4 筛选 + 4 日程卡 + CSV 导出）+ 新建日程弹窗（`#am-new-block-trigger`）；
   - 色板：`coral-paper`（主按钮珊瑚红加深 `#be123c` 配纯白字 ≥5.9:1）/ `indigo-calm` / `meadow-night`；叙事 Key：`am.narrative.workspace_title`（`#am-workspace-title`）、`am.narrative.sync_summary`；锁区：`eu_L2_am_route_dock`、`eu_L3_am_transcript_card`；5 因果边。
2. **`v34-weeksync-paper`（22 EU / 20 `--ws-*`）**：
   - 燕麦/奶油纸感双模 + 4 枚 L4 侧栏路由（`weeks`/`days`/`team`/`notes`）+ 总工时 `ExactGlyphReel` `92h`；
   - `Days / Weeks` 分段切换 + 3 成员 × 5 工作日排班矩阵（每格 `+ 4h` 加块、块内 `×` 删除、`Weekly Load` 负荷进度条超 40h 红警）+ 项目筛选（All/Brand/Core/Design）+ 3 汇总 KPI 卡 + CSV 导出 + 排程弹窗（`#ws-schedule-trigger`）；
   - 色板：`oat-cream`（默认浅纸）/ `sage-linen` / `charcoal-vellum`；叙事 Key：`ws.narrative.workspace_title`（`#ws-workspace-title`）、`ws.narrative.week_summary`；锁区：`eu_L2_ws_route_dock`、`eu_L3_ws_planner_grid`；5 因果边。
3. **`v34-daylight-eink`（22 EU / 20 `--dl-*`）**：
   - 粗墨线电子纸美学 + 4 枚 L4 侧栏路由（`read`/`notes`/`focus`/`log`）；
   - **实时琥珀背光滑块**（0%–100% 动态 `color-mix` 色温）+ E-Ink Refresh 按钮（`reducedMotion` 下静默无闪屏）+ 衬线批注阅读器（翻页 + 3 摘录点击剪藏至台账 + 25:00 番茄钟启停）+ 墨线三联图（7 天阅读时长 SVG 柱图 `ExactGlyphReel` `410`、Deep Focus `88%` 圆环、28 天 7×4 墨阶热力矩阵）+ `Paper Study Ledger` 4 筛选与 CSV 导出 + 批注弹窗（`#dl-annotate-trigger`）；
   - 色板：`amber-paper`（默认浅色）/ `snow-ink` / `inverted-obsidian`；叙事 Key：`dl.narrative.workspace_title`（`#dl-workspace-title`）、`dl.narrative.study_summary`；锁区：`eu_L2_dl_route_dock`、`eu_L3_dl_reader_card`；5 因果边。

## 4. 轻量自检（≤ 60 秒，严禁启常驻服务或跑重回归）与完工提交
```powershell
pnpm --filter @kaiwu/registry typecheck; npx tsx -e "import fs from 'node:fs'; import { EUContractGraphSchema, auditContractSemantics, findRawEuDisplayNameViolations } from './packages/core-contracts/src/index.ts'; for (const [id, eu] of [['v34-amie-collab',22],['v34-weeksync-paper',22],['v34-daylight-eink',22]]) { const c = EUContractGraphSchema.parse(JSON.parse(fs.readFileSync('apps/workbench/templates/v34/'+id+'/contract.json','utf8'))); const h = auditContractSemantics(c, { strict: true }); const { evidence, ...rest } = c.atoms; const tok = Object.values(rest).flatMap(s => Object.values(s)).filter(a => a.cssVar).length; console.log(id, { eu: c.nodes.length, tok, score: h.score, ok: h.ok, raw: findRawEuDisplayNameViolations(c).length }); if (!h.ok || h.score !== 100 || c.nodes.length !== eu || tok !== 20) process.exit(1); }"
```
通过后 `git commit -m "feat(phase-c): upgrade amie-collab, weeksync-paper and daylight-eink to v36-dual"`，向 Master 回报 `worker_done`（含分支名、commit SHA、文件数与轻量自检结果）。
