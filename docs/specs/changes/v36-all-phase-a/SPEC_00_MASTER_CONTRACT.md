# SPEC_00 · 开物 v3.6 全量重做 Phase A 总契约（`v36-all-phase-a` · 7 套顶级旗舰升格 `v36-dual`）

- **Status**: `Done`（合入 Commit `11333fb`，34 活体组件 / 15 套 `v36-dual` 旗舰 100/100 语义与双产物 Ed25519 签发通过，含首席旗舰 `v34-defined-aurora` 严苛 18/18）
- **Owner**: Orca Master（架构总设计师）
- **Version Baseline**: `3.6.0-phase3`（保持主版本号 `3.6.0-phase3` 全部 18 处标记一致）
- **Execution Engine**: 全部 Codex 施工分支统一使用 **`--agent codex --model "gpt-6.2-astra" --effort "max"`**（Astramax）
- **Scope**: 将全仓剩余全部 **7 套顶级旗舰**（1 首席 + 4 原创 + 2 经典）升格为 `v36-dual` 双轨全语义旗舰（全仓 `v36-dual` `8 → 15`，活体组件 `27 → 34`），同步落地 32/32 全量升格必备的测试与脚本基础设施升级。

---

## 1. 核心目标、非目标与绝对红线

### 1.1 核心目标
1. **7 套顶级旗舰 100% 重做为双轨全语义 React 19 壳层**（高保真还原每套原版视觉美学、3D 着色器与核心交互，同时升级多色板 × 深浅双模、WAAPI FLIP 布局重排、叙事直驱、零外链、零位图贴皮与 100/100 语义健康分）：
   - `v34-defined-aurora`（首席旗舰，严苛通过 **`flagship_strict_v36`** 18/18！）
   - `flagship-kevin-fde`（18/18，3D+Visual）
   - `flagship-atelier-os`（12/12，暖玉折光 + `@kaiwu/refractive-glass-dock` 6 独立 L4 路由）
   - `flagship-kinetix-studio`（12/12，暗金光学 + `@kaiwu/refractive-glass-dock` 6 独立 L4 路由）
   - `flagship-spatial-editorial`（18/18，3D+Visual 1-draw-call 132-tri 镂空双核棱晶）
   - `flagship-scrolltide-3d`（14/14，6 大 CSS 3D 触感交互舞台，复用 `@kaiwu/magnetic-folder-card` / `@kaiwu/lifting-bookmark-deck` / `@kaiwu/cylinder-3d-carousel`）
   - `v34-ui-moments-36`（14/14，36 枚完整活体微交互卡片矩阵，复用 `@kaiwu/kinetic-micro-pack`）
2. **为 Phase B / C 32/32 全量升格升级 4 项基础设施**：
   - `packages/mcp-server/tests/mcp.test.ts`：legacy-html 样式补丁单测改用临时 `scratch` fixture（彻底解耦真实 manifest）；
   - `scripts/sign-manifest-witnesses.ts`：新增可选 `--project <id1,id2,...>` 增量签发支持（不传则全量签发）；
   - `scripts/benchmark-dual-export.ts`：每 8 套自动重启干净 Chromium 实例（保持同一个 `benchmarkRunId`），防 SwiftShader GPU OOM；
   - `tests/v36-gate-entrypoints.ts` L155：`v34-defined-aurora` 的 `flagship_strict_v36` 预期规则数 `15 → 18`。

### 1.2 绝对红线（违者直接拒收）
1. **全部 32 份历史 `template.html` 零字节不可改动**！以下 15 套 `v36-dual` 规范化 LF SHA-256 全部锁定：
   - 既有 8 套（同前）：
     - `flagship-veltrix-revenue`: `7cd71f0218a0f3ef0289f24d10c89aefdcb646150d23d63542e3ccde1e08f241`
     - `flagship-talmo-studio`: `50d47dc12353c561cafa5e750f1e2b8a9ccd2aa9937347486a653dd343614284`
     - `flagship-edith-monitor`: `47a6305a47ddf7bdc516d537fea78054197a68b497b143f53b309840b9fd5625`
     - `flagship-quadrupole-field`: `2a29da5aa0cc7d6c5317ffe5b5851744689a845c7cba9e725eee286c7df173b6`
     - `flagship-kinetic-loaders-18`: `f82ace4e774d572305f834b4667d14b451371fd9bd214804840af2881a394927`
     - `v34-code-xr`: `b65439ec51c10f110ea2c55ba46e4571121e591daab5f78f8fac76447f5c1df4`
     - `v34-haven-admin`: `2dc631a3182f5662a94137248cb584e033607dd122d6dcd4532d11362e875de3`
     - `v34-refract-crm`: `c014f3ccbc6441d784dae593dd034432d5ee369e8fd3cf4fc6fd7bf5ebd5bcee`
   - Phase A 新增 7 套：
     - `v34-defined-aurora`: `deac7951395acb26b12bd8b4ee5cff298c364f5c73da4cb31ad533c6a1b18973`
     - `flagship-kevin-fde`: `5cfb014743b7fee77db9273c4747a1ff4483c0941eb7b8a5983f2e244910f274`
     - `flagship-atelier-os`: `b2332577763078c5c903da90cb08ba4cd3148acc57ebd0aafcb34d090d1b4272`
     - `flagship-kinetix-studio`: `708d000f6f346d981e3e8b4c3246473f2ed9708849ebdb3abaaf3e0755ed28c8`
     - `flagship-spatial-editorial`: `7fcb4bb8de339481be64163f9390e91d6f1c2f1a4be0f54092fcede0e3c5f5bc`
     - `flagship-scrolltide-3d`: `fe210d506ceb4ec9234cef08a7c4b51656765510467b2c41c196bc3c02f71300`
     - `v34-ui-moments-36`: `cfe1b8be38ca8a11d14ff98aaa1d939298a278d2af051691b788c35a5c742263`
2. **三处只读历史旧仓零污染**：`开物v3.3` (`2557835e...`)、`开物v3.5` (`bfc3736d...` + 仅 `?? docs/KAIWU_V36_KICKOFF.md\0`)、`Scrolltide3DComponents.tsx` (`18dbcd1f...`)。
3. **零模板特判 & 服务端 550 行红线**：严禁修改 `apps/workbench/server/*`；严禁在 `packages/compiler/src`、`packages/theme-engine/src`、`packages/layout-engine/src` 出现任何模板标识；`scripts/template-agnostic.ts` 同步扩展追加 Phase A 全部 7 套标识符与 `--(?:df|kf|at|kx|ae|st|um)-` 前缀。
4. **脱壳便携与 0 外部依赖红线**：全部 7 套新旗舰 `dependencies: ['react']`（严禁引入 `lucide-react` 或 `three`！），图标与矢量降级全部纯内联 SVG；严禁出现任何 `https?://` 字面量（除 SVG `xmlns="http://www.w3.org/2000/svg"`）、0 位图贴皮、0 禁词、0 `!important`、0 锁区及其祖先 `position: fixed`。
5. **WebGL2 三套旗舰（Aurora / Kevin / Aether）硬指标**：
   - 均通过 `getSharedWebGLManager()` + `CustomStageBinding` 管理全页唯一活跃 WebGL2 Context（`S3D-01`：`activeContexts <= 1`，`requireWebGL2: true`）；
   - 均声明 `spatial.renderBudgetTier: "shader_single_pass"`，每帧 `drawCalls === 1`（`<= 4`）、隐藏页签立即暂停 `rAF`、`onDispose` 彻底释放 `program`/`shader`/`buffer`/`vao` 令 `undisposedResourcesDelta === 0`（`S3D-02`）；
   - 全部 `DOM_SYNCED_3D` 节点在渲染与 resize/scroll 时精准调用 `getBoundingClientRect()` 写入 `data-3d-projected-rect`（JSON `{x,y,width,height}`），同步误差 `<= 0.5px`（远严于 `flagship_strict_v36` 的 `<= 1px`！`S3D-03`），且 0 文本遮挡；
   - `webglcontextlost`、`lowGpu` 或 WebGL 不可用时，**同步**切换容器 `data-gpu-fallback="true"` 并立即显示非零尺寸精密 SVG 矢量降级（时延 `< 15ms`，远严于 `flagship_strict_v36` 的 `<= 50ms`！`S3D-04`），同时支持通过 UI 按钮模拟 GPU 失联；
   - `prefers-reduced-motion: reduce` / `html[data-reduced-motion="true"]` 时绘制单帧静态画后彻底停止 `rAF` 动画循环。

---

## 2. Phase A 7 套旗舰冻结精确数值与接线总表（单一真相源）

> **Wave 1/2 全部 8 路施工分支必须逐字精确对齐本表！**

| 维度 | `v34-defined-aurora` | `flagship-kevin-fde` | `flagship-atelier-os` | `flagship-kinetix-studio` | `flagship-spatial-editorial` | `flagship-scrolltide-3d` | `v34-ui-moments-36` |
|---|---|---|---|---|---|---|---|
| 组件 ID | `@kaiwu/defined-aurora-stage` | `@kaiwu/kevin-fde-chronicle` | `@kaiwu/atelier-os-workspace` | `@kaiwu/kinetix-compute-studio` | `@kaiwu/aether-spatial-editorial` | `@kaiwu/scrolltide-tactile-studio` | `@kaiwu/ui-moments-matrix` |
| 导出主符号 | `DefinedAuroraStage` | `KevinFdeChronicle` | `AtelierOsWorkspace` | `KinetixComputeStudio` | `AetherSpatialEditorial` | `ScrolltideTactileStudio` | `UiMomentsMatrix` |
| `category` / `spatialTier` | `tactile-3d` / `DOM_SYNCED_3D` | `tactile-3d` / `DOM_SYNCED_3D` | `shell-patterns` / `2D` | `shell-patterns` / `2D` | `tactile-3d` / `DOM_SYNCED_3D` | `shell-patterns` / `CSS_3D` | `shell-patterns` / `2D` |
| `manifest` 导出名 | `definedAuroraStageManifest` | `kevinFdeChronicleManifest` | `atelierOsWorkspaceManifest` | `kinetixComputeStudioManifest` | `aetherSpatialEditorialManifest` | `scrolltideTactileStudioManifest` | `uiMomentsMatrixManifest` |
| `TOKENS` / `STYLES` 常量 | `AURORA_TOKENS_REQUIRED` / `AURORA_STYLES_CSS` | `KEVIN_TOKENS_REQUIRED` / `KEVIN_STYLES_CSS` | `ATELIER_TOKENS_REQUIRED` / `ATELIER_STYLES_CSS` | `KINETIX_TOKENS_REQUIRED` / `KINETIX_STYLES_CSS` | `AETHER_TOKENS_REQUIRED` / `AETHER_STYLES_CSS` | `SCROLLTIDE_TOKENS_REQUIRED` / `SCROLLTIDE_STYLES_CSS` | `UI_MOMENTS_TOKENS_REQUIRED` / `UI_MOMENTS_STYLES_CSS` |
| `styleId` / `styleFilename` | `kaiwu-aurora-styles` / `aurora.css` | `kaiwu-kevin-styles` / `kevin.css` | `kaiwu-atelier-styles` / `atelier.css` | `kaiwu-kinetix-styles` / `kinetix.css` | `kaiwu-aether-styles` / `aether.css` | `kaiwu-scrolltide-styles` / `scrolltide.css` | `kaiwu-ui-moments-styles` / `ui-moments.css` |
| `htmlLang` | `en` | `zh-CN` | `zh-CN` | `zh-CN` | `zh-CN` | `zh-CN` | `en` |
| `defaultHtmlAttrs` | `dark` / `magnetic-aurora` / `editorial` | `dark` / `cobalt-gold` / `chronicle` | `light` / `warm-jade` / `studio` | `dark` / `obsidian-amber` / `telemetry` | `dark` / `obsidian-titanium` / `monograph` | `dark` / `studio-slate` / `gallery` | `dark` / `oled-mono` / `matrix` |
| `controls.layout`（3 态 FLIP） | `['editorial','matrix','compact']` | `['chronicle','matrix','compact']` | `['studio','focus','compact']` | `['telemetry','focus','compact']` | `['monograph','matrix','compact']` | `['gallery','focus','compact']` | `['matrix','spotlight','compact']` |
| `primaryBranch` | `NARRATIVE_SITE` | `NARRATIVE_SITE` | `APP_WORKBENCH` | `APP_WORKBENCH` | `NARRATIVE_SITE` | `NARRATIVE_SITE` | `NARRATIVE_SITE` |
| `activeDomains` / 规则数 | `uiux,web,3d,visual` / **`18`** | `uiux,web,3d,visual` / **`18`** | `uiux,visual` / **`12`** | `uiux,visual` / **`12`** | `uiux,web,3d,visual` / **`18`** | `uiux,web,visual` / **`14`** | `uiux,web,visual` / **`14`** |
| 精确 `euCount` / `tokenCount` | **`24`** / **`20`** (`--df-*`) | **`24`** / **`20`** (`--kf-*`) | **`22`** / **`20`** (`--at-*`) | **`24`** / **`20`** (`--kx-*`) | **`24`** / **`20`** (`--ae-*`) | **`18`** / **`20`** (`--st-*`) | **`18`** / **`20`** (`--um-*`) |
| 根 EU ID（`rootId`） | `eu_L0_df_site` | `eu_L0_kf_site` | `eu_L0_at_workspace` | `eu_L0_kx_workspace` | `eu_L0_ae_site` | `eu_L0_st_studio` | `eu_L0_um_gallery` |
| 主舞台 FLIP 容器 `data-eu-id` | `eu_L1_df_stage` | `eu_L1_kf_stage` | `eu_L1_at_stage` | `eu_L1_kx_stage` | `eu_L1_ae_stage` | `eu_L1_st_stage` | `eu_L1_um_stage` |
| 锁区 EU（均 ≥2，无 `position:fixed`） | `eu_L2_df_hero`, `eu_L2_df_network` | `eu_L2_kf_hero`, `eu_L2_kf_sandbox` | `eu_L2_at_route_dock`, `eu_L3_at_sprint_card` | `eu_L2_kx_route_dock`, `eu_L3_kx_throughput_card` | `eu_L2_ae_sculpture`, `eu_L2_ae_gallery` | `eu_L2_st_folder`, `eu_L2_st_slider` | `eu_L2_um_controls`, `eu_L2_um_loaders_grp` |
| 必填 2 枚 `atoms.narrative` Key | `df.narrative.hero_title`, `df.narrative.thesis_summary` | `kf.narrative.hero_title`, `kf.narrative.mission_summary` | `at.narrative.workspace_title`, `at.narrative.sprint_summary` | `kx.narrative.studio_title`, `kx.narrative.cluster_summary` | `ae.narrative.hero_title`, `ae.narrative.manifesto_summary` | `st.narrative.studio_title`, `st.narrative.craft_summary` | `um.narrative.gallery_title`, `um.narrative.motion_summary` |
| 锚点选择器 `probe.anchor` | `#df-hero-title` | `#kf-hero-title` | `#at-workspace-title` | `#kx-studio-title` | `#ae-hero-title` | `#st-studio-title` | `#um-gallery-title` |
| 主题切换按钮 `themeSelectors` | `#df-theme-toggle` | `#kf-theme-toggle` | `#at-theme-toggle` | `#kx-theme-toggle` | `#ae-theme-toggle` | `#st-theme-toggle` | `#um-theme-toggle` |
| 弹窗触发器 / 打开态选择器 | `#df-lab-trigger` / `dialog[data-eu-id="eu_L1_df_dialog"][open]` | `#kf-lab-trigger` / `dialog[data-eu-id="eu_L1_kf_dialog"][open]` | `#at-cmd-trigger` / `dialog[data-eu-id="eu_L1_at_dialog"][open]` | `#kx-cmd-trigger` / `dialog[data-eu-id="eu_L1_kx_dialog"][open]` | `#ae-cmd-trigger` / `dialog[data-eu-id="eu_L1_ae_dialog"][open]` | `#st-jsx-trigger` / `dialog[data-eu-id="eu_L1_st_dialog"][open]` | `#um-specs-trigger` / `dialog[data-eu-id="eu_L1_um_dialog"][open]` |
| `bench:dual` 报告文件名 | `aurora-dual-bench.json` | `kevin-dual-bench.json` | `atelier-dual-bench.json` | `kinetix-dual-bench.json` | `aether-dual-bench.json` | `scrolltide-dual-bench.json` | `ui-moments-dual-bench.json` |
| `registryDependencies` | `['@kaiwu/exact-glyph-reel']` | `['@kaiwu/exact-glyph-reel']` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel']` | `['@kaiwu/refractive-glass-dock','@kaiwu/exact-glyph-reel']` | `['@kaiwu/exact-glyph-reel']` | `['@kaiwu/magnetic-folder-card','@kaiwu/lifting-bookmark-deck','@kaiwu/cylinder-3d-carousel']` | `['@kaiwu/kinetic-micro-pack']` |

> **重要防坑**：
> 1. 所有 7 套新旗舰的 `htmlAttrMap` 均统一为 `{ theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' }`；
> 2. 主题按钮 `#<xx>-theme-toggle` 点击必须通过 `@kaiwu/theme-engine` 的 `applyDocumentThemeState` 同时切换 `document.documentElement.dataset.theme`（`light <-> dark`）与 `document.documentElement.style.colorScheme`；
> 3. 布局切换按钮统一带 `button[data-layout-choice="<layoutId>"]`，点击前调用 `captureChildRects(stageRef.current)`，布局状态变更后调用 `playFlipFromRects(stageRef.current, prevRects, { duration: 460 })`（确保 WAAPI 多帧稳定采样通过 `bench:dual`！），并给主舞台元素 `[data-eu-id="eu_L1_<xx>_stage"]` 设置 `data-layout={layout}`；
> 4. `APP_WORKBENCH` 两套（`flagship-atelier-os`、`flagship-kinetix-studio`）必须严控 `1440×900` 顶栏高度 `<= 68px`、首屏文档总高 `<= 1160px`（`<= 1.29x`，稳过 `V-01 <= 1.45`），全部 7 套浅/深双模正文对比度 `>= 5.0:1`、大字 `>= 3.5:1`，1440/768/390 三断点 `0` 水平溢出。

---

## 3. 100% 互斥文件归属矩阵（2 Wave × 4 路并发，全员 `gpt-6.2-astra max`）

### Wave 1（4 路并发，合入并清理后再启 Wave 2）
| 序号 | 分支名 | Agent / 模型 | 独占可写文件白名单 | 合入顺序 |
|---|---|---|---|---|
| 1 | `pa-01-aurora-dual` | Codex `gpt-6.2-astra` `max` | `packages/registry/src/components/defined-aurora-stage/*`, `apps/workbench/templates/v34/v34-defined-aurora/contract.json` | W1-#1 |
| 2 | `pa-02-kevin-dual` | Codex `gpt-6.2-astra` `max` | `packages/registry/src/components/kevin-fde-chronicle/*`, `apps/workbench/templates/v34/flagship-kevin-fde/contract.json` | W1-#2 |
| 3 | `pa-03-atelier-dual` | Codex `gpt-6.2-astra` `max` | `packages/registry/src/components/atelier-os-workspace/*`, `apps/workbench/templates/v34/flagship-atelier-os/contract.json` | W1-#3 |
| 4 | `pa-04-kinetix-dual` | Codex `gpt-6.2-astra` `max` | `packages/registry/src/components/kinetix-compute-studio/*`, `apps/workbench/templates/v34/flagship-kinetix-studio/contract.json` | W1-#4 |

### Wave 2（从合入 Wave 1 后的集成分支切出，4 路并发）
| 序号 | 分支名 | Agent / 模型 | 独占可写文件白名单 | 合入顺序 |
|---|---|---|---|---|
| 5 | `pa-05-spatial-dual` | Codex `gpt-6.2-astra` `max` | `packages/registry/src/components/aether-spatial-editorial/*`, `apps/workbench/templates/v34/flagship-spatial-editorial/contract.json` | W2-#1 |
| 6 | `pa-06-scrolltide-dual` | Codex `gpt-6.2-astra` `max` | `packages/registry/src/components/scrolltide-tactile-studio/*`, `apps/workbench/templates/v34/flagship-scrolltide-3d/contract.json` | W2-#2 |
| 7 | `pa-07-uimoments-dual` | Codex `gpt-6.2-astra` `max` | `packages/registry/src/components/ui-moments-matrix/*`, `apps/workbench/templates/v34/v34-ui-moments-36/contract.json` | W2-#3 |
| 8 | `pa-08-wire-infra-gates` | Codex `gpt-6.2-astra` `max` | `packages/registry/src/runtime.ts`, `packages/registry/tests/registry.test.ts`, `packages/mcp-server/tests/mcp.test.ts`, `apps/workbench/templates/v34/manifest.json`, `scripts/sign-manifest-witnesses.ts`, `scripts/benchmark-dual-export.ts`, `scripts/dual-export-probes.ts`, `scripts/template-agnostic.ts`, `tests/v36-gate-entrypoints.ts`, `tests/v36-rebirth-flagships.ts`, `tests/v36-rebirth-browser.ts`, `tests/verify_v36_rebirth_gate.ts`, `skills/kaiwu-workbench/SKILL.md`, `skills/kaiwu-workbench/references/cli-and-rules.md`, `README.md` | W2-#4 |
