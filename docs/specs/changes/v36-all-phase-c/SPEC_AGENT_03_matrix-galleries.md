# SPEC_AGENT_03 · 升格 2 套高密度动态矩阵画廊（Data Charts 12 + Live Activities OLED）

## 1. 任务唯一目标
将全仓最后 2 套高密度动态可视化与实时微件矩阵原地升格为 **14/14 规则、100/100 语义健康度 `v36-dual` 双轨旗舰**：
1. `v34-data-charts-12` → `@kaiwu/data-charts-gallery`（`DataChartsGallery`, `NARRATIVE_SITE`, `uiux,web,visual`, 14/14, 18 EU / 20 `--dc-*`）
2. `v34-live-activities` → `@kaiwu/live-activities-wall`（`LiveActivitiesWall`, `NARRATIVE_SITE`, `uiux,web,visual`, 14/14, 18 EU / 20 `--la-*`）

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`docs/specs/changes/v36-all-phase-c/SPEC_00_MASTER_CONTRACT.md`、只读原 2 份 `template.html`、参照 `packages/registry/src/components/kinetic-loaders-gallery/` 与 `ui-moments-matrix/`。
- **独占白名单**：
  - `packages/registry/src/components/data-charts-gallery/{manifest.ts,charts-geometry.ts,data-charts-theme.ts,data-charts-data.ts,styles.ts,index.tsx}`
  - `packages/registry/src/components/live-activities-wall/{manifest.ts,live-activities-theme.ts,live-activities-data.ts,styles.ts,index.tsx}`
  - `apps/workbench/templates/v34/{v34-data-charts-12,v34-live-activities}/contract.json`
- **严禁触碰黑名单**：严禁修改任何 `template.html`、`runtime.ts`、`manifest.json`、`scripts/*`、`tests/*`。

## 3. 精确契约（遇假 API 立即 `ask` Master 熔断，严禁启用 `kit` 域！）
共性红线：纯 `dependencies: ['react']`，0 `https?://`，0 位图，0 禁词，0 `!important`，0 锁区 `position: fixed`，3 断点 0 溢出，3 色板 × 深浅双模（正文 `>= 5.0:1`），3 布局 WAAPI FLIP（`duration: 460` on `eu_L1_<xx>_stage`），常驻 `<dialog data-eu-id="eu_L1_<xx>_dialog">`（焦点陷阱 + Escape 焦点归还）与 `<div data-eu-id="eu_L1_<xx>_toast">`，**`reducedMotion` 时必须彻底停用 `rAF` 与所有 CSS 循环动画静帧呈现**！

1. **`v34-data-charts-12`（`@kaiwu/data-charts-gallery` / `18 EU` / `20 --dc-*`）**：
   - 独立 `charts-geometry.ts` 实现 **32 顶点闭合轮廓统一采样器**，驱动 24 小时昼夜色谱数据（总计 `121.1k`，峰值 `20:00 = 9.4k`）在 **全部 12 种图表形态**间平滑 Morph（01 Column / 02 Line / 03 Area / 04 Rose / 05 Radial bars / 06 Donut / 07 Bubbles / 08 Beeswarm / 09 Heatmap / 10 Treemap / 11 Ranked bars / 12 Waterfall）；
   - 顶栏 5 家族筛选（All 12 / Cartesian / Polar / Distribution / Hierarchy）+ `Auto Morph` + `Slow Mo 1.0x/0.25x` + `#dc-theme-toggle` + 3 布局 FLIP + `#dc-specs-trigger`；
   - Hero Morph 主舞台（悬停引线 Tooltip + `ExactGlyphReel` `121.1k` 与 `01 / 12` 计数 + 前后切换 + 12 段进度轴）+ 3×4 完整 12 枚独立迷你图卡（点击驱动 Hero Morph，`↗` 弹 JSON Spec 弹窗）+ 4 家族摘要卡与 CSV 导出；
   - 色板：`midnight-spectrum` / `ocean-telemetry` / `editorial-print`；叙事 Key：`dc.narrative.gallery_title`（`#dc-gallery-title`）、`dc.narrative.dataset_summary`；锁区：`eu_L2_dc_hero_morph`、`eu_L2_dc_matrix_band`；5 因果边。
2. **`v34-live-activities`（`@kaiwu/live-activities-wall` / `18 EU` / `20 --la-*`）**：
   - 顶栏 4 分类筛选（All 15 / Media / Delivery / Health）+ **Depth Focus 景深聚焦开关** + `Live 60fps` + `Slow Mo 1.0x/0.25x` + `#la-theme-toggle` + 3 布局 FLIP + `#la-specs-trigger`；
   - 完整实现 **15 枚 OLED 灵动微件卡片**（01 Now Playing 切歌+频谱 / 02 Order 4阶步进 / 03 Pasta Timer 倒计时+暂停/+1m / 04 Live Score 比分 / 05 Breathe 呼吸光晕 / 06 Flight 482 贝塞尔航线 / 07 Outdoor Run 配速心率 / 08 Rain Radar 降水柱 / 09 Package 5站滑轨 / 10 Voice Call 绿声波 / 11 Ride 小车接近 / 12 Coffee 冲煮环 / 13 Voice Memo 18柱录音 / 14 Battery 12格电量 / 15 Mini Live Pills 3×3 微状态墙），共享单 `rAF` 步进（`reducedMotion` 彻底停绘静帧），核心数字消费 `ExactGlyphReel`，每卡支持点击景深聚焦与 `↗` 弹出 Specs 检查器 + 3 家族摘要卡与 CSV 导出；
   - 色板：`oled-signal` / `amber-carbon` / `ceramic-light`；叙事 Key：`la.narrative.wall_title`（`#la-wall-title`）、`la.narrative.telemetry_summary`；锁区：`eu_L2_la_media_grp`、`eu_L2_la_delivery_grp`；5 因果边。

## 4. 轻量自检（≤ 60 秒，严禁启常驻服务或跑重回归）与完工提交
```powershell
pnpm --filter @kaiwu/registry typecheck; npx tsx -e "import fs from 'node:fs'; import { EUContractGraphSchema, auditContractSemantics, findRawEuDisplayNameViolations } from './packages/core-contracts/src/index.ts'; for (const [id, eu] of [['v34-data-charts-12',18],['v34-live-activities',18]]) { const c = EUContractGraphSchema.parse(JSON.parse(fs.readFileSync('apps/workbench/templates/v34/'+id+'/contract.json','utf8'))); const h = auditContractSemantics(c, { strict: true }); const { evidence, ...rest } = c.atoms; const tok = Object.values(rest).flatMap(s => Object.values(s)).filter(a => a.cssVar).length; console.log(id, { eu: c.nodes.length, tok, score: h.score, ok: h.ok, raw: findRawEuDisplayNameViolations(c).length }); if (!h.ok || h.score !== 100 || c.nodes.length !== eu || tok !== 20) process.exit(1); }"
```
通过后 `git commit -m "feat(phase-c): upgrade data-charts-12 and live-activities to v36-dual"`，向 Master 回报 `worker_done`。
