# SPEC_00 · 开物 v3.6 全量重做 Phase B 总契约（`v36-all-phase-b` · 9 套工作台与 HUD 升格 `v36-dual`）

- **Status**: `Done`（合入 Commit `b79d0b0`，43 活体组件 / 24 套 `v36-dual` 旗舰 100/100 语义与双产物 Ed25519 签发通过，9 张动态端口实拍审图全绿）
- **Owner**: Orca Master（架构总设计师）
- **Version Baseline**: `3.6.0-phase3`（保持全仓 18 处版本标记一致）
- **Execution Engine**: 全线 Codex 施工分支严格遵循用户指定启用 **`--agent codex --model "gpt-6.2-astra" --effort "max"`**（Astramax）；采用 **单波 4 路并发**（`1 管控 + 4 施工 = 5` 可视化分支）+ **Tier 1 增量快门禁** 极速闭环。
- **Scope**: 将 9 套应用工作台与极客 HUD 模板原地升格为 `v36-dual` 双轨全语义旗舰（`v36-dual` `15 → 24` 套，活体组件 `34 → 43` 枚）。

---

## 1. 核心目标、非目标与绝对红线

### 1.1 核心目标
将以下 **9 套 `APP_WORKBENCH`** 模板全部重做为 `12/12` 规则（`activeDomains: ["uiux", "visual"]`）、`100/100` 语义健康度、双产物 Ed25519 Tier 2 离线验签通过的 `v36-dual` 旗舰（均高保真保留其标志性视觉与核心交互，补齐 3 色板 × 深浅双模、WAAPI FLIP `duration: 460` 3 布局重排、叙事原子直驱、`@kaiwu/exact-glyph-reel` 滚轮与 V-02 高对比度校准）：
1. `v34-linear-workspace`（Linear 等轴测研发工作台）
2. `v34-screen-studio`（Screen Studio 多轨运镜剪辑台）
3. `v34-family-fluid`（Family 流体抽屉钱包台）
4. `v34-poolsuite-os`（Poolsuite OS 9 复古夏日桌面）
5. `v34-axiom-hud`（Axiom 极暗数据 HUD 与 APL 终端）
6. `v34-resend-dev`（Resend 开发者光束控制台）
7. `v34-raycast-cmd`（Raycast 命令面板与键阵 HUD）
8. `v34-nothing-dot`（Nothing OS 点阵控制 HUD）
9. `v34-rauno-craft`（Rauno 慢动作微交互实验台）

### 1.2 绝对红线（违者直接拒收）
1. **全部 32 份历史 `template.html` 零字节不可改动**！Phase B 9 套规范化 LF SHA-256 冻结如下：
   - `v34-linear-workspace`: `e72c9d409180f8159b641c094de129796ec6ff49f3d76e188dd8bb45d5b98513`
   - `v34-screen-studio`: `e430ad8c1b19d53d4542bbce92075d7652f459d5f9ac065e2d187ae49c0e68af`
   - `v34-family-fluid`: `6a52d58f5107981038a2d4e9b0e7a4285bea23f7af9250de15cc7653c8f9db2c`
   - `v34-poolsuite-os`: `f33bae281be6d863fd631a9fea85baa8aad3d077a897e86b6b2059f9f76878b7`
   - `v34-axiom-hud`: `bd112009d4b83fa3256b4388076b91577f69a609008a7c37853d0d7cceca0eed`
   - `v34-resend-dev`: `61b54e4ae15bfb862846f8e480691cb897058a798c1c44c07f356b79d961115d`
   - `v34-raycast-cmd`: `70e6ead576194317a6335d63644a752eae75fddd645b4f2042b902c1c234da98`
   - `v34-nothing-dot`: `ee4a3248e2202e0305ef6d32a3133fa0a83f7d08f45f70cc6d2aaffe73e82325`
   - `v34-rauno-craft`: `1113b642199f43d57e6e7c2f9ca48f41a43cdd76f9e1029d9ab71802cbfc55ee`
2. **三处只读历史旧仓零污染** & **严禁触碰 `apps/workbench/server/*`、`packages/compiler/*`、`packages/theme-engine/*`、`packages/layout-engine/*`**。
3. **纯 React 零外依赖 & 零外链红线**：全部 9 套新壳层 `dependencies: ['react']`，严禁引入 `lucide-react`/`three`；严禁出现 `https?://`（除 SVG `xmlns`）、0 位图贴皮、0 禁词、0 `!important`、0 锁区及其祖先 `position: fixed`、0 `.kaiwu-data` 入库。
4. **`V-01` & `V-02` & `UI-04` 强制避坑条款**：
   - 全部 9 套均为 `APP_WORKBENCH`：`1440×900` 顶栏高度 **`<= 68px`**（`<= 0.10`），首屏文档总高 **`<= 1160px`**（`<= 1.29×`，远低于 `1.45` 红线），3 断点（1440/768/390）0 水平溢出；
   - **V-02 对比度强制校准**（正文 `>= 5.0:1`，大字 `>= 3.5:1`）：
     - `linear` 主按钮靛蓝加深至 `#4c58c9` 配纯白字；
     - `screen-studio` 主按钮紫加深至 `#6d28d9` 配纯白字；
     - `family-fluid` 浅色按钮/胶囊文字加深至 `#0369a1` / `#065f46` / `#4b5563`；
     - `poolsuite-os` 经典系统蓝加深至 `#2553d6` 配纯白字，图标全部矢量 SVG；
     - `axiom-hud` 强调橙 `#e8642c` 配深黑字 `#050608`（或 `#c2410c` 配纯白字），行号提亮至 `#8b94a3`；
     - `resend-dev` 标题不用 `color: transparent`，改用高对比实体色 `#f4f4f6`，背景光束用纯 CSS 径向光晕（0 无休止 rAF 干扰）；
     - `raycast-cmd` 火焰按钮 `#ff6363` 配深黑字 `#160606`（或 `#c81e3a` 配白字），背景星尘改纯 CSS 粒子点阵；
   - **UI-04 100% 首屏唯一挂载**：每个 `rendered: true` EU 在默认首屏精确出现 1 次（含常驻 `<dialog data-eu-id="eu_L1_<xx>_dialog">` 与 `<div data-eu-id="eu_L1_<xx>_toast">`），严禁给 `.skip-link` 建 EU 节点；
   - **侧栏 4 套（`linear`/`screen-studio`/`family`/`poolsuite`）**：全部使用 `<RefractiveGlassDock>`，每个侧栏路由图标均为独立 `L4` 中文语义 EU 节点，点击不 `stopPropagation`。

---

## 2. Phase B 9 套工作台与 HUD 冻结精确数值与接线总表（单一真相源）

> **Wave 1 全部 4 路施工分支必须逐字精确对齐本表！所有 9 套统一：`category: 'shell-patterns'`, `spatialTier: '2D'`, `primaryBranch: 'APP_WORKBENCH'`, `activeDomains: ['uiux', 'visual']`, `passedRules: 12`, `totalRules: 12`, `tokenCount: 20`, `htmlLang: 'en'`, `htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' }`, 5 条可回放因果边。**

| `projectId` | 组件 ID / 主导出 | `manifest` / `TOKENS` / `STYLES` 符号 | `styleId` / `styleFilename` | 默认 `theme` / `palette` / `layout`（3 态 FLIP） | `euCount` / 根 EU / 舞台 EU | 2 锁区 EU（无 fixed） | 2 枚 `atoms.narrative` Key | 锚点 / 主题钮 / 弹窗触发 / 报告名 | `registryDependencies` |
|---|---|---|---|---|---:|---|---|---|---|
| `v34-linear-workspace` | `@kaiwu/linear-issue-workspace` / `LinearIssueWorkspace` | `linearIssueWorkspaceManifest` / `LINEAR_TOKENS_REQUIRED` / `LINEAR_STYLES_CSS` | `kaiwu-linear-styles` / `linear.css` | `dark` / `obsidian-indigo` / `['split','focus','compact']` | **`24`** / `eu_L0_ln_workspace` / `eu_L1_ln_stage` | `eu_L2_ln_route_dock`, `eu_L3_ln_isometric_card` | `ln.narrative.workspace_title`, `ln.narrative.cycle_summary` | `#ln-workspace-title` / `#ln-theme-toggle` / `#ln-new-issue-trigger` / `linear-dual-bench.json` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel']` |
| `v34-screen-studio` | `@kaiwu/screen-studio-editor` / `ScreenStudioEditor` | `screenStudioEditorManifest` / `SCREEN_STUDIO_TOKENS_REQUIRED` / `SCREEN_STUDIO_STYLES_CSS` | `kaiwu-screen-studio-styles` / `screen-studio.css` | `dark` / `violet-cinema` / `['studio','timeline','compact']` | **`24`** / `eu_L0_ss_workspace` / `eu_L1_ss_stage` | `eu_L2_ss_route_dock`, `eu_L3_ss_zoom_canvas` | `ss.narrative.studio_title`, `ss.narrative.capture_meta` | `#ss-studio-title` / `#ss-theme-toggle` / `#ss-export-trigger` / `screen-studio-dual-bench.json` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel']` |
| `v34-family-fluid` | `@kaiwu/family-wallet-workspace` / `FamilyWalletWorkspace` | `familyWalletWorkspaceManifest` / `FAMILY_TOKENS_REQUIRED` / `FAMILY_STYLES_CSS` | `kaiwu-family-styles` / `family.css` | `light` / `sky-ceramic` / `['portfolio','tray','compact']` | **`24`** / `eu_L0_fm_workspace` / `eu_L1_fm_stage` | `eu_L2_fm_route_dock`, `eu_L3_fm_morph_tray` | `fm.narrative.account_handle`, `fm.narrative.portfolio_caption` | `#fm-account-title` / `#fm-theme-toggle` / `#fm-vault-trigger` / `family-dual-bench.json` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel','@kaiwu/segmented-arc-gauge']` |
| `v34-poolsuite-os` | `@kaiwu/poolsuite-retro-desktop` / `PoolsuiteRetroDesktop` | `poolsuiteRetroDesktopManifest` / `POOLSUITE_TOKENS_REQUIRED` / `POOLSUITE_STYLES_CSS` | `kaiwu-poolsuite-styles` / `poolsuite.css` | `light` / `malibu-peach` / `['desktop','deck','compact']` | **`22`** / `eu_L0_ps_workspace` / `eu_L1_ps_stage` | `eu_L2_ps_shortcut_dock`, `eu_L3_ps_cassette_win` | `ps.narrative.os_title`, `ps.narrative.station_tagline` | `#ps-os-title` / `#ps-theme-toggle` / `#ps-about-trigger` / `poolsuite-dual-bench.json` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel','@kaiwu/segmented-arc-gauge']` |
| `v34-axiom-hud` | `@kaiwu/axiom-telemetry-hud` / `AxiomTelemetryHud` | `axiomTelemetryHudManifest` / `AXIOM_TOKENS_REQUIRED` / `AXIOM_STYLES_CSS` | `kaiwu-axiom-styles` / `axiom.css` | `dark` / `void-ember` / `['console','stream','compact']` | **`20`** / `eu_L0_ax_workspace` / `eu_L1_ax_stage` | `eu_L2_ax_query_hud`, `eu_L3_ax_apl_editor` | `ax.narrative.hero_title`, `ax.narrative.hero_lead` | `#ax-hero-title` / `#ax-theme-toggle` / `#ax-token-trigger` / `axiom-dual-bench.json` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel']` |
| `v34-resend-dev` | `@kaiwu/resend-dev-console` / `ResendDevConsole` | `resendDevConsoleManifest` / `RESEND_TOKENS_REQUIRED` / `RESEND_STYLES_CSS` | `kaiwu-resend-styles` / `resend.css` | `dark` / `oled-emerald` / `['console','preview','compact']` | **`20`** / `eu_L0_rs_workspace` / `eu_L1_rs_stage` | `eu_L2_rs_console_band`, `eu_L3_rs_sdk_panel` | `rs.narrative.hero_title`, `rs.narrative.hero_subtitle` | `#rs-hero-title` / `#rs-theme-toggle` / `#rs-key-trigger` / `resend-dual-bench.json` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel']` |
| `v34-raycast-cmd` | `@kaiwu/raycast-command-hud` / `RaycastCommandHud` | `raycastCommandHudManifest` / `RAYCAST_TOKENS_REQUIRED` / `RAYCAST_STYLES_CSS` | `kaiwu-raycast-styles` / `raycast.css` | `dark` / `flame-obsidian` / `['command','keymatrix','compact']` | **`20`** / `eu_L0_ry_workspace` / `eu_L1_ry_stage` | `eu_L2_ry_palette_hud`, `eu_L3_ry_keycap_matrix` | `ry.narrative.hero_kicker`, `ry.narrative.hero_title` | `#ry-hero-title` / `#ry-theme-toggle` / `#ry-hotkey-trigger` / `raycast-dual-bench.json` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel']` |
| `v34-nothing-dot` | `@kaiwu/nothing-dot-hud` / `NothingDotHud` | `nothingDotHudManifest` / `NOTHING_TOKENS_REQUIRED` / `NOTHING_STYLES_CSS` | `kaiwu-nothing-styles` / `nothing.css` | `dark` / `nothing-red` / `['matrix','telemetry','compact']` | **`22`** / `eu_L0_nd_workspace` / `eu_L1_nd_stage` | `eu_L3_nd_dot_chrono`, `eu_L3_nd_glyph_ring` | `nd.narrative.os_header`, `nd.narrative.node_subtitle` | `#nd-os-header` / `#nd-theme-toggle` / `#nd-diag-trigger` / `nothing-dual-bench.json` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel']` |
| `v34-rauno-craft` | `@kaiwu/rauno-craft-lab` / `RaunoCraftLab` | `raunoCraftLabManifest` / `RAUNO_TOKENS_REQUIRED` / `RAUNO_STYLES_CSS` | `kaiwu-rauno-styles` / `rauno.css` | `dark` / `amber-craft` / `['lab','spotlight','compact']` | **`20`** / `eu_L0_rn_workspace` / `eu_L1_rn_stage` | `eu_L3_rn_radial_menu`, `eu_L3_rn_precision_ruler` | `rn.narrative.hero_title`, `rn.narrative.hero_eyebrow` | `#rn-hero-title` / `#rn-theme-toggle` / `#rn-curves-trigger` / `rauno-dual-bench.json` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel']` |

> **命名与主题文件统一约定（供 Worker 4 同步接线）**：每个组件目录均含 `manifest.ts`、`<short>-theme.ts`、`<short>-data.ts`、`styles.ts`、`index.tsx`，弹窗统一挂载在 `dialog[data-eu-id="eu_L1_<xx>_dialog"]`（打开态 `[open]`）。

---

## 3. 100% 互斥文件归属矩阵（单波 4 路并发一次收完，全员 `gpt-6.2-astra max`）

| 序号 | 分支名 | Agent / 模型 | 独占可写文件白名单 | 合入顺序 |
|---|---|---|---|---|
| 1 | `pb-01-dock-workbenches` | Codex `gpt-6.2-astra` `max` | `packages/registry/src/components/{linear-issue-workspace,screen-studio-editor,family-wallet-workspace}/*`, `apps/workbench/templates/v34/{v34-linear-workspace,v34-screen-studio,v34-family-fluid}/contract.json` | #1 |
| 2 | `pb-02-desktop-hud-a` | Codex `gpt-6.2-astra` `max` | `packages/registry/src/components/{poolsuite-retro-desktop,axiom-telemetry-hud,resend-dev-console}/*`, `apps/workbench/templates/v34/{v34-poolsuite-os,v34-axiom-hud,v34-resend-dev}/contract.json` | #2 |
| 3 | `pb-03-huds-b` | Codex `gpt-6.2-astra` `max` | `packages/registry/src/components/{raycast-command-hud,nothing-dot-hud,rauno-craft-lab}/*`, `apps/workbench/templates/v34/{v34-raycast-cmd,v34-nothing-dot,v34-rauno-craft}/contract.json` | #3 |
| 4 | `pb-04-wire-phase-b` | Codex `gpt-6.2-astra` `max` | `packages/registry/src/runtime.ts`, `packages/registry/tests/registry.test.ts`, `apps/workbench/templates/v34/manifest.json`, `scripts/dual-export-probes.ts`, `scripts/template-agnostic.ts`, `tests/v36-rebirth-flagships.ts`, `tests/v36-rebirth-browser.ts`, `tests/verify_v36_rebirth_gate.ts`, `skills/kaiwu-workbench/SKILL.md`, `skills/kaiwu-workbench/references/cli-and-rules.md`, `README.md` | #4 |
