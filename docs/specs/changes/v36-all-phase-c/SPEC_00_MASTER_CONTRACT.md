# SPEC_00 · 开物 v3.6 全量重做 Phase C 收官总契约（`v36-all-phase-c` · 达成 32/32 全仓 `v36-dual` 满贯）

- **Status**: `Done`（已合入 `main` 提交 `c5073f6` / QA 签发基线 `c29d050`，全仓 32/32 `v36-dual` 100/100 语义与双产物 Ed25519 Tier 2 离线验签全绿，51 枚活体组件，0 `HTML-only` 残留）
- **Owner**: Orca Master（架构总设计师 & 扁平直管调度汇报官）
- **Version Baseline**: `3.6.0-phase3`（保持全仓 18 处版本标记一致）
- **Execution Architecture**: **扁平直管 5 分支 + 专职批评验收官** —— Master 单命令直发 4 路互斥 Astramax（`codex / gpt-6.2-astra / max`）施工分支，首路完工立拉专职批评验收官 `qa-v36-all-phase-c`（`antigravity --keep-open`）做完就验。
- **Scope**: 将全仓最后 **8 套 `legacy-html` 模板**原地升格为 `v36-dual` 双轨全语义旗舰，最终达成 **全仓 32 / 32 套 100% `v36-dual`（0 套 `HTML-only` 残留！）**、**51 枚活体组件**、32/32 全部 `100/100` 语义健康分与双产物 Ed25519 Tier 2 离线验签通过。

---

## 1. 核心目标、非目标与绝对红线

### 1.1 最后 8 套升格清单
1. `v34-amie-collab`（Amie AI 会议纪要与日程协同，`APP_WORKBENCH`, 12/12）
2. `v34-weeksync-paper`（WeekSync 奶油纸感排班沙盒，`APP_WORKBENCH`, 12/12）
3. `v34-daylight-eink`（Daylight DC-1 琥珀墨水屏工作台，`APP_WORKBENCH`, 12/12）
4. `v34-knob-hardware`（KNOB 工业机械键盘发布站，`NARRATIVE_SITE`, 14/14）
5. `v34-nogood-brutal`（NoGood 酸性绿新粗野网格站，`NARRATIVE_SITE`, 14/14）
6. `fluxbeam-kinetix`（FluxBeam · 暗金光路，`APP_WORKBENCH`, 12/12，中文界面）
7. `v34-data-charts-12`（One Dataset 十二幅动态图谱，`NARRATIVE_SITE`, 14/14，绝不启 `kit`）
8. `v34-live-activities`（Live Activities OLED 灵动微件墙，`NARRATIVE_SITE`, 14/14，绝不启 `kit`）

### 1.2 绝对红线（违者由专职批评官直接 `REJECT`）
1. **全部 32 份历史 `template.html` 零字节不可改动**！Phase C 最后 8 套规范化 LF SHA-256 锁定如下：
   - `v34-amie-collab`: `51685049c4603a88d9ee5b3d5246a745054c7e3ccfd30854c2b5fea67fc37b8d`
   - `v34-weeksync-paper`: `89cdc6a509f2f5874a964843d4375449de2161d7d109352685985c3ad6e1f96b`
   - `v34-daylight-eink`: `5b935217018e6941bc9c67b6efe3b15c746f78285c7950f8ed67f22e1b56b210`
   - `v34-knob-hardware`: `184f5f74767eaaa4a725bb2fa0a27969b4f8e0149d91d4d3295267b477238a0d`
   - `v34-nogood-brutal`: `11d7c5ba4777c7cb5acf09c1a734580827d556da5c1314f153e5ce1bf0dde202`
   - `v34-data-charts-12`: `31e1763e0514a7ad64bc86f35f45fdac1ea443928d3122bf8b63ed5ca3cb2223`
   - `v34-live-activities`: `85ef49fbe424cb556118de65db4b3eef8b4e48bf144fd5f30262b9f466c46bc7`
   - `fluxbeam-kinetix`: `34d932c8f66644f5f90c4abc609b0b7a71f8edaf75a034bc187f3f9c638caa15`
2. **三处本地只读历史旧仓零污染** & **严禁触碰 `apps/workbench/server/*`、`packages/compiler/*`、`packages/theme-engine/*`、`packages/layout-engine/*`**。
3. **零外链与零依赖铁律**：全部 8 套 `dependencies: ['react']`（禁 `lucide-react`/`three`），**严禁出现任何 `https?://` 字面量**（除 SVG `xmlns="http://www.w3.org/2000/svg"` —— 重点警惕 `fluxbeam-kinetix` 示例链接必须改用站内虚拟域名与 `#link-*` 锚点！），0 位图贴皮、0 禁词、0 `!important`、0 锁区及其祖先 `position: fixed`、0 `.kaiwu-data` 入库。
4. **视觉与降级避坑铁律**：
   - 4 套 `APP_WORKBENCH`（`amie`/`weeksync`/`daylight`/`fluxbeam`）严控 `1440×900` 顶栏 `<= 68px`、首屏文档总高 `<= 1160px`（`<= 1.29×`）；全部 8 套 3 断点（1440/768/390）0 水平溢出，浅/深双模正文对比度 `>= 5.0:1`、大字 `>= 3.5:1`（`nogood-brutal` 商店/电台朱红加深至 `#c92a1b` 配白字 ≥5.6:1，`amie` 珊瑚红按钮 `#e11d48` 配白字或加深至 `#be123c` ≥5.9:1）；
   - `data-charts-12` 与 `live-activities` 严禁启用 `kit` 域（统一 `["uiux", "web", "visual"]` 14/14），`prefers-reduced-motion: reduce` / `html[data-reduced-motion="true"]` 时必须彻底停用 `rAF` 与 CSS 循环动效保持静态首帧！
   - 每个 `rendered: true` EU 在默认首屏必须精确挂载 1 次（含常驻 `<dialog data-eu-id="eu_L1_<xx>_dialog">` 与 `<div data-eu-id="eu_L1_<xx>_toast">`），严禁给 `.skip-link` 建 EU 节点。
   - **保留引擎内部对 `'legacy-html'` 格式的兼容代码**（用于外部/测试 fixture），绝不删除 `TemplateFormatSchema` 中的 `'legacy-html'` 分支。

---

## 2. Phase C 最后 8 套冻结精确数值与接线总表（单一真相源）

> **全部 4 路施工分支与专职批评验收官必须逐字精确对齐本表！所有 8 套统一：`category: 'shell-patterns'`, `spatialTier: '2D'`, `tokenCount: 20`, `htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' }`, 5 条可回放因果边，WAAPI FLIP `duration: 460` on `[data-eu-id="eu_L1_<xx>_stage"]`。**

| `projectId` | 组件 ID / 主导出 | `manifest` / `TOKENS` / `STYLES` 符号 | `styleId` / `styleFilename` / `lang` | `branch` / `domains` / 规则数 | 默认 `theme` / `palette` / `layout`（3 态 FLIP） | `euCount` / 根 EU / 舞台 EU | 2 锁区 EU（无 fixed） | 2 枚 `atoms.narrative` Key | 锚点 / 主题钮 / 弹窗触发 / 报告名 | `registryDependencies` |
|---|---|---|---|---|---|---:|---|---|---|---|
| `v34-amie-collab` | `@kaiwu/amie-collab-workspace` / `AmieCollabWorkspace` | `amieCollabWorkspaceManifest` / `AMIE_TOKENS_REQUIRED` / `AMIE_STYLES_CSS` | `kaiwu-amie-styles` / `amie.css` / `en` | `APP_WORKBENCH` / `uiux,visual` / **`12`** | `light` / `coral-paper` / `['split','planner','compact']` | **`22`** / `eu_L0_am_workspace` / `eu_L1_am_stage` | `eu_L2_am_route_dock`, `eu_L3_am_transcript_card` | `am.narrative.workspace_title`, `am.narrative.sync_summary` | `#am-workspace-title` / `#am-theme-toggle` / `#am-new-block-trigger` / `amie-dual-bench.json` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel']` |
| `v34-weeksync-paper` | `@kaiwu/weeksync-paper-workspace` / `WeeksyncPaperWorkspace` | `weeksyncPaperWorkspaceManifest` / `WEEKSYNC_TOKENS_REQUIRED` / `WEEKSYNC_STYLES_CSS` | `kaiwu-weeksync-styles` / `weeksync.css` / `en` | `APP_WORKBENCH` / `uiux,visual` / **`12`** | `light` / `oat-cream` / `['weeks','days','compact']` | **`22`** / `eu_L0_ws_workspace` / `eu_L1_ws_stage` | `eu_L2_ws_route_dock`, `eu_L3_ws_planner_grid` | `ws.narrative.workspace_title`, `ws.narrative.week_summary` | `#ws-workspace-title` / `#ws-theme-toggle` / `#ws-schedule-trigger` / `weeksync-dual-bench.json` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel']` |
| `v34-daylight-eink` | `@kaiwu/daylight-eink-workspace` / `DaylightEinkWorkspace` | `daylightEinkWorkspaceManifest` / `DAYLIGHT_TOKENS_REQUIRED` / `DAYLIGHT_STYLES_CSS` | `kaiwu-daylight-styles` / `daylight.css` / `en` | `APP_WORKBENCH` / `uiux,visual` / **`12`** | `light` / `amber-paper` / `['reader','analytics','compact']` | **`22`** / `eu_L0_dl_workspace` / `eu_L1_dl_stage` | `eu_L2_dl_route_dock`, `eu_L3_dl_reader_card` | `dl.narrative.workspace_title`, `dl.narrative.study_summary` | `#dl-workspace-title` / `#dl-theme-toggle` / `#dl-annotate-trigger` / `daylight-dual-bench.json` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel']` |
| `v34-knob-hardware` | `@kaiwu/knob-hardware-showcase` / `KnobHardwareShowcase` | `knobHardwareShowcaseManifest` / `KNOB_TOKENS_REQUIRED` / `KNOB_STYLES_CSS` | `kaiwu-knob-styles` / `knob.css` / `en` | `NARRATIVE_SITE` / `uiux,web,visual` / **`14`** | `dark` / `anodized-volt` / `['showcase','specs','compact']` | **`18`** / `eu_L0_kb_site` / `eu_L1_kb_stage` | `eu_L2_kb_hardware_rig`, `eu_L2_kb_specs_band` | `kb.narrative.hero_title`, `kb.narrative.hardware_tagline` | `#kb-hero-title` / `#kb-theme-toggle` / `#kb-order-trigger` / `knob-dual-bench.json` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel']` |
| `v34-nogood-brutal` | `@kaiwu/nogood-brutal-site` / `NogoodBrutalSite` | `nogoodBrutalSiteManifest` / `NOGOOD_TOKENS_REQUIRED` / `NOGOOD_STYLES_CSS` | `kaiwu-nogood-styles` / `nogood.css` / `en` | `NARRATIVE_SITE` / `uiux,web,visual` / **`14`** | `light` / `acid-signal` / `['bento','manifesto','compact']` | **`18`** / `eu_L0_ng_site` / `eu_L1_ng_stage` | `eu_L2_ng_artwork_hero`, `eu_L2_ng_shop_card` | `ng.narrative.hero_title`, `ng.narrative.radio_banner` | `#ng-hero-title` / `#ng-theme-toggle` / `#ng-cart-trigger` / `nogood-dual-bench.json` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel']` |
| `fluxbeam-kinetix` | `@kaiwu/fluxbeam-kinetix-workspace` / `FluxbeamKinetixWorkspace` | `fluxbeamKinetixWorkspaceManifest` / `FLUXBEAM_TOKENS_REQUIRED` / `FLUXBEAM_STYLES_CSS` | `kaiwu-fluxbeam-styles` / `fluxbeam.css` / `zh-CN` | `APP_WORKBENCH` / `uiux,visual` / **`12`** | `dark` / `honey-obsidian` / `['split','focus','compact']` | **`20`** / `eu_L0_fb_workspace` / `eu_L1_fb_stage` | `eu_L2_fb_optics_hero`, `eu_L2_fb_chat_panel` | `fb.narrative.workspace_title`, `fb.narrative.link_summary` | `#fb-workspace-title` / `#fb-theme-toggle` / `#fb-links-trigger` / `fluxbeam-dual-bench.json` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel']` |
| `v34-data-charts-12` | `@kaiwu/data-charts-gallery` / `DataChartsGallery` | `dataChartsGalleryManifest` / `DATA_CHARTS_TOKENS_REQUIRED` / `DATA_CHARTS_STYLES_CSS` | `kaiwu-data-charts-styles` / `data-charts.css` / `en` | `NARRATIVE_SITE` / `uiux,web,visual` / **`14`** | `dark` / `midnight-spectrum` / `['gallery','spotlight','compact']` | **`18`** / `eu_L0_dc_gallery` / `eu_L1_dc_stage` | `eu_L2_dc_hero_morph`, `eu_L2_dc_matrix_band` | `dc.narrative.gallery_title`, `dc.narrative.dataset_summary` | `#dc-gallery-title` / `#dc-theme-toggle` / `#dc-specs-trigger` / `data-charts-dual-bench.json` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel']` |
| `v34-live-activities` | `@kaiwu/live-activities-wall` / `LiveActivitiesWall` | `liveActivitiesWallManifest` / `LIVE_ACTIVITIES_TOKENS_REQUIRED` / `LIVE_ACTIVITIES_STYLES_CSS` | `kaiwu-live-activities-styles` / `live-activities.css` / `en` | `NARRATIVE_SITE` / `uiux,web,visual` / **`14`** | `dark` / `oled-signal` / `['wall','focus','compact']` | **`18`** / `eu_L0_la_wall` / `eu_L1_la_stage` | `eu_L2_la_media_grp`, `eu_L2_la_delivery_grp` | `la.narrative.wall_title`, `la.narrative.telemetry_summary` | `#la-wall-title` / `#la-theme-toggle` / `#la-specs-trigger` / `live-activities-dual-bench.json` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel']` |

> **命名与模块统一约定**：每个组件目录包含 `manifest.ts`、`<short>-theme.ts`、`<short>-data.ts`、`styles.ts`、`index.tsx`（`data-charts-gallery` 另含纯 TS `charts-geometry.ts`），弹窗均挂载为 `dialog[data-eu-id="eu_L1_<xx>_dialog"]`（打开态 `[open]`）。

---

## 3. 100% 互斥文件归属矩阵与依赖顺序（扁平 5 分支：4 施工 + 1 专职批评验收官）

| 序号 | 分支名 | Agent / 模型 | 独占可写文件白名单 | 验收与合入依赖 |
|---|---|---|---|---|
| 1 | `pc-01-collab-triad` | Codex `gpt-6.2-astra` `max` | `packages/registry/src/components/{amie-collab-workspace,weeksync-paper-workspace,daylight-eink-workspace}/*`, `apps/workbench/templates/v34/{v34-amie-collab,v34-weeksync-paper,v34-daylight-eink}/contract.json` | 无前置依赖（随到随送 `qa` 验合） |
| 2 | `pc-02-brand-optics` | Codex `gpt-6.2-astra` `max` | `packages/registry/src/components/{knob-hardware-showcase,nogood-brutal-site,fluxbeam-kinetix-workspace}/*`, `apps/workbench/templates/v34/{v34-knob-hardware,v34-nogood-brutal,fluxbeam-kinetix}/contract.json` | 无前置依赖（随到随送 `qa` 验合） |
| 3 | `pc-03-matrix-galleries` | Codex `gpt-6.2-astra` `max` | `packages/registry/src/components/{data-charts-gallery,live-activities-wall}/*`, `apps/workbench/templates/v34/{v34-data-charts-12,v34-live-activities}/contract.json` | 无前置依赖（随到随送 `qa` 验合） |
| 4 | `pc-04-wire-32-full` | Codex `gpt-6.2-astra` `max` | `packages/registry/src/runtime.ts`, `packages/registry/tests/registry.test.ts`, `apps/workbench/templates/v34/manifest.json`, `scripts/dual-export-probes.ts`, `scripts/template-agnostic.ts`, `tests/v36-rebirth-flagships.ts`, `tests/v36-rebirth-browser.ts`, `tests/verify_v36_rebirth_gate.ts`, `skills/kaiwu-workbench/SKILL.md`, `skills/kaiwu-workbench/references/cli-and-rules.md`, `README.md` | **依赖 1/2/3 全部 `PASS` 并合入 `qa` 后再合入 `qa`**（施工本身 4 路并发！） |
| 5 | `qa-v36-all-phase-c` | Antigravity (`--keep-open`) | **专职批评与验收官**（首路施工完工时启动，只批评只验真不包办大改；末路合入后执行 Tier 1 跨模块联调 + 8 套增量 Witness 签发 + 8 套动态端口实拍审图，全绿后向 Master 发终局 `ALL PASS`） | 首路施工 `worker_done` 即启动 |
