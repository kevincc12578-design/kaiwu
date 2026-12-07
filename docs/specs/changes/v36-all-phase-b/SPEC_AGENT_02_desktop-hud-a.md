# SPEC_AGENT_02 · 升格 3 套桌面与开发者 HUD（Poolsuite OS + Axiom HUD + Resend Dev）

## 1. 任务唯一目标
一次性将 3 套风格鲜明的工作台与开发者 HUD 原地升格为 **12/12 规则、100/100 语义健康度 `v36-dual` 双轨旗舰**：
1. `v34-poolsuite-os` → `@kaiwu/poolsuite-retro-desktop`（`PoolsuiteRetroDesktop`，22 EU / 20 `--ps-*` Token）
2. `v34-axiom-hud` → `@kaiwu/axiom-telemetry-hud`（`AxiomTelemetryHud`，20 EU / 20 `--ax-*` Token）
3. `v34-resend-dev` → `@kaiwu/resend-dev-console`（`ResendDevConsole`，20 EU / 20 `--rs-*` Token）

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：
  - `docs/specs/changes/v36-all-phase-b/SPEC_00_MASTER_CONTRACT.md`
  - 只读原 `apps/workbench/templates/v34/{v34-poolsuite-os,v34-axiom-hud,v34-resend-dev}/template.html`
  - `packages/registry/src/components/refractive-glass-dock/index.tsx`（复用 `RefractiveGlassDock`, `SlidingSegmentedControl`, `useGlassSheen`）
- **独占白名单**：
  - `packages/registry/src/components/poolsuite-retro-desktop/{manifest.ts,poolsuite-theme.ts,poolsuite-data.ts,styles.ts,index.tsx}`
  - `packages/registry/src/components/axiom-telemetry-hud/{manifest.ts,axiom-theme.ts,axiom-data.ts,styles.ts,index.tsx}`
  - `packages/registry/src/components/resend-dev-console/{manifest.ts,resend-theme.ts,resend-data.ts,styles.ts,index.tsx}`
  - `apps/workbench/templates/v34/v34-poolsuite-os/contract.json`
  - `apps/workbench/templates/v34/v34-axiom-hud/contract.json`
  - `apps/workbench/templates/v34/v34-resend-dev/contract.json`
- **严禁触碰黑名单**：严禁改动任何 `template.html`、`runtime.ts`、`manifest.json`、`scripts/*`、`tests/*`。

## 3. 精确契约（逐套零省略，遇契约缺失立即 `ask` 熔断）
共性要求（3 套均须满足）：纯 `dependencies: ['react']`，0 `https?://`，0 位图，0 禁词，0 `!important`，0 锁区 `position: fixed`，`1440×900` 顶栏 `<= 68px` & 文档高 `<= 1160px`，3 断点 0 溢出，3 色板 × 深浅双模（正文 `>= 5.0:1`），3 布局 WAAPI FLIP（`duration: 460` on `eu_L1_<xx>_stage`），常驻 `<dialog data-eu-id="eu_L1_<xx>_dialog">`（焦点陷阱 + Escape 焦点归还）与 `<div data-eu-id="eu_L1_<xx>_toast">`。

1. **`v34-poolsuite-os`（`@kaiwu/poolsuite-retro-desktop` / `22 EU` / `20 --ps-*`）**：
   - 左侧 `<RefractiveGlassDock>`（`mode="icon-rail"`，3 枚独立 L4 桌面快捷图标：`cassette` / `stats` / `system`，全矢量 SVG 无系统 Emoji 差异，点击置顶对应 OS 9 窗口并冒泡选中 L4）；
   - 标志性功能：Mac OS 9 2px 硬边条纹标题栏三窗桌面（磁带机 Prev/Play-Pause/Next + 16 柱频谱 SVG；HyperStats 听众折线 + `ExactGlyphReel` `14,820` + `@kaiwu/segmented-arc-gauge` 曲风环；System 9 资源条 + 21 天热力矩）+ 底部 Channel Queue 4 频道筛选/切台与 CSV 导出 + `About Poolsuite OS` 弹窗（`#ps-about-trigger`）；
   - 色板：`malibu-peach`（默认浅色，经典蓝加深 `#2553d6` 配白字 ≥5.8:1）/ `tokyo-mint` / `platinum-nine`；叙事 Key：`ps.narrative.os_title`（`#ps-os-title`）、`ps.narrative.station_tagline`；锁区：`eu_L2_ps_shortcut_dock`、`eu_L3_ps_cassette_win`；5 条可回放因果边。
2. **`v34-axiom-hud`（`@kaiwu/axiom-telemetry-hud` / `20 EU` / `20 --ax-*`）**：
   - 56px 极暗坐标网格 + 紧凑工作台头（压低纵高稳过 V-01）+ 5 视图 Tab（`query/stream/dashboards/monitors/datasets`，用 `SlidingSegmentedControl`）+ `Builder / </> Editor` 切换 + 时间窗下拉（15m/30m/6h/24h）+ `▶ Run` 实时更新 16 桶事件分布柱阵与 `ExactGlyphReel` 扫描指标 + 可编辑行号 APL 编辑器 + 4 服务筛选 6 列遥测日志表与 CSV 导出 + `Provision Workspace Token` 弹窗（`#ax-token-trigger`）；
   - 色板：`void-ember`（强调橙 `#e8642c` 配深黑字 `#050608` 对比度 6.3:1，行号 `#8b94a3`）/ `cobalt-trace` / `paper-console`；叙事 Key：`ax.narrative.hero_title`（`#ax-hero-title`）、`ax.narrative.hero_lead`；锁区：`eu_L2_ax_query_hud`、`eu_L3_ax_apl_editor`；5 条可回放因果边。
3. **`v34-resend-dev`（`@kaiwu/resend-dev-console` / `20 EU` / `20 --rs-*`）**：
   - 纯 CSS 顶部白/翡翠柔光束（替代旧 `<canvas>` 避免 rAF 负担，确保 `reducedMotion` 零动画）+ 顶栏 3 模式 Tab（`testmode/webhooks/reactemail`，用 `SlidingSegmentedControl`）+ 4 语言 SDK 滑动代码块（`Node.js/Python/Go/Rust`）+ `Send Test Email` 实时推入 HTTP 200 流式日志并刷新 `ExactGlyphReel` 延迟读数 + 4 态 Modular Webhooks 列表与 CSV 导出 + React Email 独立暗/亮预览卡 + `Sandbox API Key` 弹窗（`#rs-key-trigger`）；
   - 色板：`oled-emerald`（标题实体白 `#f4f4f6` 严禁 `color: transparent`）/ `cobalt-relay` / `porcelain-mail`；叙事 Key：`rs.narrative.hero_title`（`#rs-hero-title`）、`rs.narrative.hero_subtitle`；锁区：`eu_L2_rs_console_band`、`eu_L3_rs_sdk_panel`；5 条可回放因果边。

## 4. 秒级自检与完工提交（严禁启常驻服务或跑全量重验）
```powershell
pnpm --filter @kaiwu/registry typecheck; npx tsx -e "import fs from 'node:fs'; import { EUContractGraphSchema, auditContractSemantics, findRawEuDisplayNameViolations } from './packages/core-contracts/src/index.ts'; for (const [id, eu] of [['v34-poolsuite-os',22],['v34-axiom-hud',20],['v34-resend-dev',20]]) { const c = EUContractGraphSchema.parse(JSON.parse(fs.readFileSync('apps/workbench/templates/v34/'+id+'/contract.json','utf8'))); const h = auditContractSemantics(c, { strict: true }); const { evidence, ...rest } = c.atoms; const tok = Object.values(rest).flatMap(s => Object.values(s)).filter(a => a.cssVar).length; console.log(id, { eu: c.nodes.length, tok, score: h.score, ok: h.ok, raw: findRawEuDisplayNameViolations(c).length }); if (!h.ok || h.score !== 100 || c.nodes.length !== eu || tok !== 20) process.exit(1); }"
```
通过后 `git commit -m "feat(phase-b): upgrade poolsuite-os, axiom-hud and resend-dev to v36-dual"`，向管控 AGY 回报 `worker_done`。
