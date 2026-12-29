# 开物 v3.7 全栈（EU-First + 平面/动效 + v3.6 双轨）CLI、规则与工具速查

以当前检出的仓库为准。双轨协议与包版本锚点保留 `3.6.0`（24 处一致），EU 装配单为 `3.0.0-eu-assembly`，平面分层文档为 `3.7.2`，旧槽位规格为 `3.7.0`，全息闪卡为 `3.7.6-holocard`。工作台控制域 `4360`，预览沙箱 `4361`，套印海报工坊本地桥接 `4388`。

## 1. 六域 24 条规则

总规则 `GN-01..05` 加六域的 19 条规则。项目由主分支、激活域和生效 policy 决定适用规则与实际阈值。

| 规则 | 核查依据 |
| --- | --- |
| `GN-01` | EU 树单父、无环、出度 `≤ 7`，横向因果边独立。 |
| `GN-02` | 槽位、分支与探针挂载完整，断言关联正确。 |
| `GN-03` | 七区段原子双索引互证，来源与认知级别匹配。 |
| `GN-04` | 不透明、未解析或受保护区域保持边界与证据。 |
| `GN-05` | 静态 AST 审计、外网请求、控制台错误与完整性检查。 |
| `UI-01` | `uiux`，1440 / 768 / 390 视口真实排版无横溢。 |
| `UI-02` | `uiux`，计算样式消费 Token，减弱动效有证据。 |
| `UI-03` | `uiux`，FSM 因果回放、键盘与焦点闭环。 |
| `UI-04` | `uiux`，真实 DOM、唯一 EU 绑定，无位图贴皮和禁用文案。 |
| `WB-01` | `web`，滚动章节进度单调且到底闭合。 |
| `WB-02` | `web`，响应式叙事内容可见，无溢出。 |
| `S3D-01` | `3d`，全局最多一个活跃 GPU Context。 |
| `S3D-02` | `3d`，预算级别对应 draw call、三角形、资源释放与隐藏停绘。 |
| `S3D-03` | `3d`，`DOM_SYNCED_3D` 投影与真 DOM 对齐，文本无遮挡。 |
| `S3D-04` | `3d`，Context 丢失和 Low GPU 降级，减弱动效定格。 |
| `KT-01` | `kit`，滑杆极值、控制台、溢出与组件行为。 |
| `KT-02` | `kit`，局部样式隔离，无全局样式泄漏。 |
| `V-01` | `visual`，按主分支核验桌面首折与页头构图预算。 |
| `V-02` | `visual`，对真实采样文本核验对比度。 |
| `V-03` | `visual`，文本无剪切，交互控件可见且有尺寸。 |
| `M-01` | `motion`，合成层洁净度审计：0 条 `transition: all` 且 0 条布局重排几何属性动画。 |
| `M-02` | `motion`，交互期帧预算（`p95 <= 34ms`）与非目标相邻 EU 零抖动（`<= 1px`）。 |
| `M-03` | `motion`，快速连点可中断性（mid-flight retarget），零悬空卡死动画。 |
| `M-04` | `motion`，交互首帧响应时延（`<= 100ms`）、微交互收敛时长（`<= 850ms`）与 `reduced-motion` 静默收敛。 |

## 2. `kaiwu-mcp` Legacy 10 工具核心契约（v3.6 兼容红线）

v3.6 兼容模式（`--legacy` / `KAIWU_LEGACY_MCP=1` / 原生 `--standalone` 空库且未启用完整模式）严格只暴露以下 10 项；开启完整模式（`KAIWU_V37_MCP=1`）时叠加第 6 节的 12 项扩展工具，共 **22 项**。

| 工具 | 请求 | 结果与证据 |
| --- | --- | --- |
| `kaiwu_registry_search` | `category?`、`spatialTier?`、`query?` | `components`（全量 88）、`recipes`（全量 2），无分类和空间筛选时还可读取 `works`。 |
| `kaiwu_templates_list` | `format?`（`legacy-html` / `v36-dual`）、`tier?`、`primaryBranch?`、`query?` | `version`、`totalCount`、`templates: TemplateManifestEntry[]`。按格式筛选内置清单时，`v36-dual` 有 31 套，`legacy-html` 有 0 套。 |
| `kaiwu_project_inspect` | `projectId` | `version`、`source`（`stored` / `template` / `work`）、`projectId`、`revision`、`format`、`title`、`primaryBranch`、`activeDomains`、`lockedEuIds`、`euCount`、`openAssumptionsCount`、`contentDigest?`、`latestWitness`、`witnessVerifiedOffline`、`permissions`、`capabilities`。 |
| `kaiwu_contract_lift` | `manifest`、`draftContract` | `contract`、`coverage`、`activatedRuleIds`、`obligationsMissing`。 |
| `kaiwu_contract_patch` | `ChangeInputEU`，含 `projectId`、`expectedBaseRevision`、`writeSet` 与 `stylePatches?`（完整模式另支持 `{ command }` 工作室指令） | 原有 `SparseDeltaLedger` 含 `nextRevision`，成功写入样式时可有 `scopedPatchDigest`、`lockedGeometryVerified`。规则失败与熔断以错误码回报。 |
| `kaiwu_artifact_export` | `projectId?` 或 `componentId?`、`paramOverrides?`、`target`（`react-source` / `single-file-html`）、`renderMode?`（`csr` / `prerender`）、`fontMode?`（`inline` / `link` / `none`） | `target`、`files`、`artifactHash`。离线交付使用 `inline`。 |
| `kaiwu_verify_run` | `projectId` 形态或本地 `contract` + `artifactDir` 形态，均支持 `shotsDir?` | 返回已裁决 Witness，指定 `shotsDir` 时写入五态 PNG 和 `visual-report.json`。 |
| `kaiwu_witness_verify` | `bundlePath` 或内联 `witness`、`contract`、`observation?`、`artifactHash?`、`expectedPolicyId?` | `ok`、`trustRootKeyId`、`witnessId`、`admission`、`permissions`、`errors`。 |
| `kaiwu_assumptions_manage` | `projectId`、`expectedRevision`、`action`（`confirm` / `confirm_all` / `reset`）、`assumptionId?` | `assumptions`、`admission`、`witness`。已验观测仍适用时支持 Tier 0 重裁。 |
| `kaiwu_visual_review_signoff` | `projectId`、`reviewer`、`decision`（`approved` / `rejected`）、`notes?`、`shotsChecked` | `visualReview`、`admission`、`witness`、`witnessVerifiedOffline`、`permissions`。核对最新 `artifactHash` 和 `visualContractHash`。 |

## 3. 88 枚活体组件、17 枚 EU 基线组件与 31 套双轨旗舰

| 组件 | 组件 |
| --- | --- |
| `@kaiwu/adaptive-workbench-shell` | `@kaiwu/bento-reveal-grid` |
| `@kaiwu/code-xr-workspace` | `@kaiwu/command-palette` |
| `@kaiwu/cylinder-3d-carousel` | `@kaiwu/data-metric-card` |
| `@kaiwu/dependency-gantt-board` | `@kaiwu/edith-swarm-monitor` |
| `@kaiwu/exact-glyph-reel` | `@kaiwu/filter-table-panel` |
| `@kaiwu/halo-gain-dial` | `@kaiwu/haven-admin-workspace` |
| `@kaiwu/industrial-kinetic-loaders` | `@kaiwu/kinetic-loaders-gallery` |
| `@kaiwu/kinetic-micro-pack` | `@kaiwu/lifting-bookmark-deck` |
| `@kaiwu/magnetic-folder-card` | `@kaiwu/quadrupole-field-stage` |
| `@kaiwu/refract-crm-workspace` | `@kaiwu/refractive-glass-dock` |
| `@kaiwu/rounded-stacked-bars` | `@kaiwu/scroll-story-hero` |
| `@kaiwu/segmented-arc-gauge` | `@kaiwu/single-pass-webgl2-stage` |
| `@kaiwu/synced-prism-stage` | `@kaiwu/talmo-studio-workspace` |
| `@kaiwu/veltrix-revenue-dashboard` | `@kaiwu/defined-aurora-stage` |
| `@kaiwu/atelier-os-workspace` | `@kaiwu/kinetix-compute-studio` |
| `@kaiwu/aether-spatial-editorial` | `@kaiwu/scrolltide-tactile-studio` |
| `@kaiwu/ui-moments-matrix` | `@kaiwu/linear-issue-workspace` |
| `@kaiwu/screen-studio-editor` | `@kaiwu/family-wallet-workspace` |
| `@kaiwu/poolsuite-retro-desktop` | `@kaiwu/axiom-telemetry-hud` |
| `@kaiwu/resend-dev-console` | `@kaiwu/raycast-command-hud` |
| `@kaiwu/nothing-dot-hud` | `@kaiwu/rauno-craft-lab` |
| `@kaiwu/amie-collab-workspace` | `@kaiwu/weeksync-paper-workspace` |
| `@kaiwu/daylight-eink-workspace` | `@kaiwu/knob-hardware-showcase` |
| `@kaiwu/nogood-brutal-site` | `@kaiwu/fluxbeam-kinetix-workspace` |
| `@kaiwu/data-charts-gallery` | `@kaiwu/live-activities-wall` |
| `@kaiwu/morph-action-button` | `@kaiwu/blur-text-morph` |
| `@kaiwu/onboarding-checklist` | `@kaiwu/otp-morph-input` |
| `@kaiwu/sdk-code-switcher` | `@kaiwu/inline-stack-confirm` |
| `@kaiwu/commute-route-switcher` | `@kaiwu/holographic-checkout-card` |
| `@kaiwu/cover-drop-importer` | `@kaiwu/weather-curve-scrubber` |
| `@kaiwu/fluid-accordion` | `@kaiwu/subscription-pause-picker` |
| `@kaiwu/tab-group-bar` | `@kaiwu/breadcrumb-file-explorer` |
| `@kaiwu/ai-stream-citations` | `@kaiwu/secret-key-mask-row` |
| `@kaiwu/frosted-folder-archive` | `@kaiwu/inline-rewrite-draft` |
| `@kaiwu/mo-revenue-trend` | `@kaiwu/mo-metric-grid` |
| `@kaiwu/mo-agenda` | `@kaiwu/mo-target-bars` |
| `@kaiwu/mo-pipeline` | `@kaiwu/mo-seller-ranking` |
| `@kaiwu/mo-deal-editor` | `@kaiwu/sculpt-card-stack` |
| `@kaiwu/sculpt-score-dial` | `@kaiwu/sculpt-factor-grid` |
| `@kaiwu/sculpt-score-growth` | `@kaiwu/sculpt-balance` |
| `@kaiwu/sculpt-offers` | `@kaiwu/sculpt-utilization` |
| `@kaiwu/studio-glass-nav` | `@kaiwu/studio-space-switcher` |
| `@kaiwu/studio-command-search` | `@kaiwu/studio-project-grid` |
| `@kaiwu/studio-activity-feed` | `@kaiwu/studio-metric-strip` |

参见[作品组件索引与接入示例](work-components.md)，用原作编号查 7、7、6 个组件及其参数和回调。

- Recipe ID 为 `pro-workbench`、`tactile-editorial`。参数、默认值与空间级别从组件 manifest 或 `kaiwu_registry_search` 读取。
- **17 枚 EU-First 基线组件（独立子入口 `@kaiwu/registry/eu3-baseline`，独立于主入口 88 枚组件，全量 `.kwb-*` 前缀 + `@layer kaiwu-baseline`）**：
  - L1 壳与装配器（2 枚）：`EuAppShell`、`EuAssemblyRenderer`；
  - L2 区域功能件（8 枚）：`EuNavRail`、`EuPageHeader`、`EuFilterBar`、`EuMetricCardStrip`、`EuDataTable`、`EuBoardColumns`、`EuDetailDrawer`、`EuSectionCard`；
  - L3 原子原语（4 枚）：`EuTabSwitch`、`EuFormField`、`EuActionButton`、`EuEmptyState`；
  - L4 治理护栏（3 枚，另附只读 `Eu3InspectorDrawer`）：`EuStatusBadge`、`EuToastBar`、`EuConfirmModal`。

内置 31 / 31 套模板均为 `v36-dual` 双轨全语义旗舰，各有一枚自包含壳层，`HTML-only` 模板数为 0。

- 首席旗舰 `v34-defined-aurora` 使用 `flagship_strict_v36`，其双产物各验 18 条规则。
- 8 套原创旗舰为 `flagship-veltrix-revenue`、`flagship-talmo-studio`、`flagship-edith-monitor`、`flagship-quadrupole-field`、`flagship-kinetic-loaders-18`、`flagship-atelier-os`、`flagship-kinetix-studio`、`flagship-spatial-editorial`。
- 5 套经典旗舰为 `v34-code-xr`、`v34-haven-admin`、`v34-refract-crm`、`flagship-scrolltide-3d`、`v34-ui-moments-36`。
- Phase B 的 9 套工作台与 HUD 为 `v34-linear-workspace`、`v34-screen-studio`、`v34-family-fluid`、`v34-poolsuite-os`、`v34-axiom-hud`、`v34-resend-dev`、`v34-raycast-cmd`、`v34-nothing-dot`、`v34-rauno-craft`，每套核验 12 条规则。
- Phase C 的 `v34-amie-collab`、`v34-weeksync-paper`、`v34-daylight-eink`、`fluxbeam-kinetix` 各验 12 条工作台规则。`v34-knob-hardware`、`v34-nogood-brutal`、`v34-data-charts-12`、`v34-live-activities` 各验 14 条叙事站规则。

## 4. CLI（纯 C++20 原生总装 + `kaiwu eu`）

`cpp/` 原生引擎包含 **13 个分层无环的纯 C++20 模块**（0 Rust 源码、0 `.rustup`/Cargo 依赖、0 第三方库）：`base`、`contracts`、`fonts`、`preview`、`kernel`、`compiler`、`knowledge`、`media`、`motion`、`project`、`verifier`、`server` 和 `cli`。构建产物为单一原生主二进制 `cpp/bin/kaiwu.exe` 及三枚运维工具（`kaiwu-migrate.exe`、`kaiwu-readback.exe`、`kaiwu-recover.exe`）。下表的 `kaiwu` 可替换为 `cpp/bin/kaiwu.exe`，也可将 `cpp/bin` 加入 PATH。

宿主以 `kaiwu mcp` 注册 `kaiwu-mcp`。MCP 默认通过各自的 Stdio 代理将同配置会话多路复用到单实例 `kaiwu daemon`，消除重复常驻 Node/tsx/esbuild 带来的虚拟内存膨胀。`--standalone` 可用于隔离测试。原生证伪器用 CDP 控制隔离 Chromium，采集布局、交互与五态截图。可用 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指定浏览器。

| 命令 | 用途 |
| --- | --- |
| `pnpm build:cpp` | 调用 `cpp/scripts/build.ps1 -Target all` 编译纯 C++20 原生 CLI 及辅助工具并生成 `cpp/bin/kaiwu.exe`。 |
| `pnpm workbench` | 用原生 C++20 CLI 启动单壳 6 镜头工作台控制域（`4360`）与预览沙箱（`4361`）。 |
| `pnpm test:cpp` | 编译并运行纯 C++20 原生引擎全部 6 套测试（`build.ps1 -Target all -RunTests`）。 |
| `pnpm export:cpp-assets` | 从 TS 单源同步导出 `cpp/assets/registry-catalog.json` 与 `cpp/assets/browser-probe.js`。 |
| `pnpm build:editorial-html` | 编译单文件离线工作室至主仓 `build/开物v3.7-平面与Live2D创作工作室.html`（已通过 `resolveBuildRoot` 适配 worktree 与主仓）。 |
| `kaiwu eu archetypes [--meta-slot <slot>] [--media-family <family>]` | 列出 16 枚封闭 EU 3.0 原型池、`EU_BASELINE_LIMITS`、3×2 冻结皮肤与 5 边 7 绑定。 |
| `kaiwu eu verify --file <assembly.eu3.json>` | 用唯一内核联合验收纯 JSON 装配单，返回 `⊥_D / ⊥_A / H_cut / H_bind` 归因与 EU 投影摘要。 |
| `kaiwu eu compile --file <assembly.eu3.json> [--target dual\|react-source\|single-file-html] [--out <dir>] [--font-mode inline\|link\|external\|none] [--render-mode prerender\|csr] [--skin <skin>] [--theme light\|dark] [--register] [--expected-base-revision <修订>] [--control-origin <控制域>] [--data-dir <dir>] [--verify] [--shots-dir <dir>]` | 先验短路复验，通过后双轨编译零 `@kaiwu/*` React 源码包与离线单文件 HTML，可选自动真机证伪与原子入库工作台。 |
| `pnpm check:eu-app --root <dir>` | 对导出的独立 EU React 应用执行锁清单、零 `@kaiwu/*` 依赖、构建与隔离验收门禁。 |
| `kaiwu scene-motion <action> [选项] [--json]` | 驱动 C++20 动效引擎与自动绑定脚本（支持 `inspect`、`render-frames`、`render-video`、`audit-sheet`、`gen-depth`、`wallpaper-dry-run`、`pet-dry-run`、`auto-generate`、`headrig-generate`、`headrig-audit`、`nb3-split`）。 |
| `kaiwu mcp [--standalone\|--use-daemon] [--legacy]` | 启动 Stdio MCP，默认自动复用或启动同配置 Daemon；常规代理为 22 项，独立空库可设置 `KAIWU_V37_MCP=1` 开启完整模式。显式兼容模式优先。 |
| `kaiwu daemon` | 显式启动供 MCP 会话共享的本地 RPC 守护进程。 |
| `kaiwu audit-semantics` | 审计 31 套 `v36-dual` 旗舰语义健康度。 |
| `kaiwu registry list` / `kaiwu templates list` / `kaiwu add <slug> --out <dir>` | 列出组件和模板，或导出指定组件。 |
| `kaiwu verify --contract <file> --artifact <dir>` | 隔离浏览器证伪并输出 Witness。 |
| `pnpm verify:template <projectId> --shots-dir <dir>` | 对单个模板隔离实测并保存截图。 |
| `pnpm verify:witness <bundle>` | 用已有信任根离线验签。 |
| `pnpm sign:manifest` | 为 31 套双轨旗舰各自的 HTML 与 React 产物取证签发 Ed25519 Witness，并更新 manifest 引用。加 `--project <id1,id2>` 仅签发指定项目。 |
| `pnpm bench:dual` | 单次采集 31 套旗舰的 Vanilla / CSR / prerender 真机基准，每个 Chromium 实例最多测 8 套，报告共享 `benchmarkRunId`。 |
| `pnpm verify:gate` / `pnpm verify:gate:mcp` | Rebirth 与 MCP 端到端门禁（注：含外部历史 v3.5 / Scrolltide 基线比对项，详见 `HANDOFF.md`）。历史回归用 `pnpm verify:gate:w12`、`pnpm verify:gate:w34` 和 `pnpm verify:gate:p2`。 |
| `pnpm check:arch` | 架构总检：覆盖模板单源、31 套 EU 连续性与 0 裸 `eu_L*_`、模块行数上限、零模板特判、24 处版本锚点、内置技能、10 Legacy 工具、100/100 语义健康、纯 C++20 13 模块与 0 `rust/` 断言及 UI/UX EU 3.0 四项守卫（`G-CSS-01` / `G-SHELL-01` / `G-EU-01` / `G-EU-02`）。 |
| `pnpm bump:version --check` | 检查根清单、各 pnpm Workspace 包、TypeScript 与 C++20 的 `KAIWU_VERSION` / `kKaiwuVersion`、Skill 版本锚点（共 24 处一致）。 |
| `pnpm bump:version <ver> --sync` | 原子更新各版本文件后同步 Antigravity、Codex CLI 与宿主技能。 |
| `pnpm sync:integrations [--check\|--dry-run]` | 检查、预演或同步宿主。只同步技能用 `--skills-only --skills-dir <技能目录>`，先核对将写入和移除的文件，保护已有定制。沙箱用 `--antigravity-mcp`、`--codex-config` 指定配置路径。 |
| `pnpm verify:eu-handoff [--shots-dir <目录>]` | 隔离原生 MCP 与工作台，登记质检、原表格与看板，用 Chrome 核对摘要直达、首屏、视口、锁定、保存重试、多节点草稿、切换、重开与预览恢复。加 `--lamp-dir <Showcase/data/Lamp>` 用本机台灯样例的隔离副本复查海报和网页的撤销记录。可用 `KAIWU_BIN`、`KAIWU_CHROME_PATH` 指定程序路径。 |
| `pnpm verify:inspection --html <离线质检页> [--shots-dir <目录>]` | 用 Chrome 断网核对真实导出页。检查布局、明暗、键盘、触控、锁定与新建联动。 |
| `pnpm sync:design-example [--check]` | 由技能装配单重新生成规范内的当前样例，保留原样例作对照。`--check` 仅检查。 |

## 5. 只读历史速查

- **v3.5** `D:\orca库\开物v3.5\开物v3.5`。历史空间流体 `v34-defined-aurora`、暖玉折光 `flagship-atelier-os`、暗金光学 `flagship-kinetix-studio`、建筑展陈 `flagship-spatial-editorial`。查 `apps/workbench/templates/v34/` 与 `docs/standards/KAIWU_SPATIAL_REBUILD_SOP_v35.md`。
- **v3.4 / v3.3** `D:\gemini库\开物v3.3`。历史三模态工具入口 `backend/ai_tools_mcp.py`，按需查 `parse_url_live`、`inspect_image_som`、`inspect_video_diff`、`extract_skeleton`、`build_adaptive_eu` 与 `audit_three_layer_gates`。历史模板为 `tpl_uiux_workspace_v1`、`tpl_uiux_component_kit_v1`、`tpl_graphic_poster_v1`。
- **v3.4 `cases/`**。工作台和后台查 `code_xr_uiux`、`linear_workspace_web`、`haven_admin_web`、`refract_crm_web`、`weeksync_paper_web`、`amie_collab_web`。HUD 与开发者台查 `axiom_hud_web`、`resend_dev_web`、`raycast_cmd_web`。微交互查 `fps60_motion_video`、`rauno_craft_video`、`screen_studio_video`、`ui_moments_06_video`、`halo_light_09_video`。视觉风格查 `knob_hardware_web`、`nogood_brutal_web`、`defined_aurora_web`、`code_xr_poster`、`monolog_swiss_poster`。
- **v3.2 Scrolltide** `D:\gemini库\开物v3.2代码审查\Scrolltide3DComponents.tsx`。仅读历史空间组件实现。所有历史参考原地保持只读。

## 6. v3.7 Full 22 项 MCP 扩展工具与参数速查

`pnpm build:editorial-html` 将离线工作室直出至主仓 `build/开物v3.7-平面与Live2D创作工作室.html`，断网双击即开，无需控制域。**完整模式通过 `tools/list` 核对 22 项（Legacy 10 + 下表 12 项），兼容模式严格锁定 10 项。**

原生 `kaiwu mcp --standalone` 在无 `projects-v37` 的库中默认列出 v3.6 的 10 项；设置 `$env:KAIWU_V37_MCP='1'` 后再启动即可在纯 C++20 原生端与 TS 双端均发现全部 **22 项**。TS 的 `KAIWU_MCP_TOOL_NAMES` 固定 10 项，平面与 EU-First 扩展工具分别独立导出。可将 `KAIWU_STUDIO_BIN` 指向当前构建的 `cpp/bin/kaiwu.exe` 绝对路径，将 `KAIWU_MOTION_BIN` 指向 `kaiwu_motion.exe` 绝对路径，用 `KAIWU_REPO_ROOT` 指定含内置素材的仓库根。

### 6.1 12 项 v3.7 扩展工具总表（与 Legacy 10 项合计 22 项）

| 分类 | 工具名称 | 入参与产物契约 |
| --- | --- | --- |
| **EU-First 装配（3 项）** | `kaiwu_eu_archetypes_list` | 可选 `mediaFamily`、`metaSlot`、`includeSkinCatalog`、`includeLimits`；返回 16 枚封闭原型、`EU_BASELINE_LIMITS`、3×2 冻结皮肤与 5 边 7 绑定。 |
| | `kaiwu_eu_assembly_verify` | 传入内联 `document` 或 `assemblyPath`。检查 `ok`、`issues`、投影结果和 `designReview.findings`。静态文字建议与装配错误分开返回，最终界面仍需八项复核。 |
| | `kaiwu_eu_assembly_compile` | 传入 `document` 或 `assemblyPath`，可选 `target`、`outDir`、`fontMode`、`renderMode`、`skin`、`theme`、`includeBridge`、`controlOrigin`、`runVerify`、`shotsDir`、`registerInWorkbench` 和 `dataDir`。更新登记时传 `expectedBaseRevision` 与 `expectedContentDigest`，命令行对应 `--expected-base-revision` 与 `--expected-content-digest`。依[装配 SOP](eu-first-frontend-sop.md)核对 `workbenchRegistration.checkedWorkbenchPath`、`verification.bundlePath` 与凭证适用范围。 |
| **平面 / 风格 / 拆层（5 项）** | `kaiwu_editorial_list` | 可选 `templateId`、`includePacks`；返回 `version`、`primitiveCatalog`（12 原语）与母版/锁区清单。 |
| | `kaiwu_editorial_render` | 必填 `templateId`，详见 §6.2 参数表；离线编译返回 `spec`、`audit`、`svgSha256`、`htmlSha256` 及 `writtenFiles` 或内联内容。 |
| | `kaiwu_style_analyze` | `imagePath` 指向本地授权 PNG，返回 12 维风格基因与 Top-3 母版，损坏输入返 `INVALID_IMAGE`。 |
| | `kaiwu_style_create` | `referenceImagePath` 与 `styleDna` 二选一，必填 `title`、`outDir`，可选 `subjectImagePath`、`autoMatte`、`seed`、`subtitle`、`backdropWord`、`aspect`（含 `21:9`）；产出 `doc.json`、`poster.svg`、`poster.html`。 |
| | `kaiwu_live2d_decompose` | 授权 PNG 拆层：`gpu`（`L4`/`A100`/`T4`）+ `includeDepthMap`/`depthOnly`/`depthProvider` 走 Colab See-Through；或 `action: "nb3-split"` / `provider: "gflow-nano3"` 走四轮拆层（`stage`: `all`/`p1_body`/`p2_face`/`p3_hair`/`p4_eyes`、`resume`、`noRearHair`）；先以 `dryRun: true` 预检。 |
| **动效与透明桌宠（1 项）** | `kaiwu_scene_motion_render` | 必填 `action`，支持 `inspect`、`render-frames`、`render-video`、`audit-sheet`、`gen-depth`、`wallpaper-dry-run`、**`pet-dry-run`**、`auto-generate`、`headrig-generate`、`headrig-audit`、`nb3-split`。其中 **`pet-dry-run`** 必填 `projectPath`，可选 `width`（128..2048）、`height`（128..2048）、`clickThrough`、`forceWarp`，由引擎执行 `kaiwu_motion.exe pet --dry-run` 并严格断言 `ok: true, dryRun: true, mode: "pet", windowCreated: false`；桌面壁纸与透明桌宠通过 MCP 均仅允许 dry-run 探针。 |
| **受审本地作业（3 项）** | `kaiwu_media_analyze` | `projectId`、`baseRev`、`requestId`、`payloadRef`（64 位小写 hex）；提交受审本地分析任务，MCP 不代审批。 |
| | `kaiwu_image_generate` | `projectId`、`baseRev`、`requestId`、`payloadRef`；提交待审核主体生图请求，经回执查询派发态。 |
| | `kaiwu_job_inspect` | `projectId`、`jobId`；核对作业状态、用量与输出摘要。 |

### 6.2 `kaiwu_editorial_render` / `kaiwu editorial render` 参数对照

在仓库根目录用本次构建的原生 CLI 验证（每次落盘请换用空目录）：

```powershell
kaiwu editorial list --json
kaiwu editorial list --template ark-chronos --json
kaiwu editorial render --template kinetic-collage --aspect 3:4 --polarity inverted --title "SHIFT" --secondary-title "移形" --backdrop-display "PHASE" --accent "#1E3CFF" --out-dir proof/phase-01 --json
kaiwu editorial render --template anime-duality --aspect 16:9 --duality intense --out-dir proof/eyes-01 --json
```

两枚工具都拒绝表外字段。`kaiwu_editorial_render` 对应 `kaiwu editorial render --template <id> [选项] [--json]`，仅首项必填：

| MCP 字段 | CLI 选项 | 类型与取值 |
| --- | --- | --- |
| `templateId` | `--template` | `ark-chronos`、`kinetic-collage`、`anime-duality` |
| `aspect` | `--aspect` | `3:4` 900×1200、`16:9` 1280×720、`1:1` 1080×1080、`9:16` 900×1600 |
| `polarity` | `--polarity` | `dark`、`vivid`、`inverted` |
| `dualityState` | `--duality` | `sweet` 或 `intense`，双态默认前者 |
| `primaryTitle`、`secondaryTitle` | `--title`、`--secondary-title` | 主副标题字符串 |
| `backdropDisplay`、`tagline`、`microNote` | `--backdrop-display`、`--tagline`、`--micro-note` | 后景巨字、页脚短句、多行微字，JSON 中换行写作 `\n` |
| `accentColor` | `--accent` | 六位十六进制 `#RRGGBB`，命令行请加引号 |
| `halftoneDensity`、`glitchIntensity` | `--halftone-density`、`--glitch-intensity` | 0 到 1，含端点 |
| `stickerCount` | `--sticker-count` | 0 到 24 的整数 |
| `subjectImagePath`、`secondarySubjectImagePath` | `--subject-image`、`--secondary-subject-image` | 本地 PNG 或 JPG/JPEG，每张最多 20 MiB。第二张为 B 态 |
| `interactiveControls` | `--interactive-controls` | 布尔值，默认 `true`。传 `false` 移除 HTML 交互条 |
| `outDir` | `--out-dir` | 本地相对或绝对目录，禁止空路径、上级跳转和链接穿越 |

成功返回 `ok`、`templateId`、`aspect`、`width`、`height`、`polarity`、`dualityState`、`spec`、`audit`、`svgSha256`、`htmlSha256` 和 `htmlPreviewChars`。指定目录后 `writtenFiles.svg/html/specJson` 分别给出 `poster.svg`、`poster.html`、`spec.json` 的绝对路径，已有同名文件会拒写。复现步骤见 [平面海报 SOP](editorial-poster-sop.md)。

## 7. 海报工坊 v2.5、C++20 原生桌宠与 WebGL2 离线全息闪卡速查

### 7.1 现代主义套印海报工坊 v2.5（`demos/swiss-overprint-studio`）

```powershell
# 1. 编译零外链单文件离线版（同步写入 demos/swiss-overprint-studio/index.html 与 build/开物-现代主义套印海报工坊.html）
node demos/swiss-overprint-studio/build.mjs

# 2. 启动本机 gflow 桥接服务（仅监听 127.0.0.1:4388）
node demos/swiss-overprint-studio/studio-server.mjs --port 4388
```

- **AI 重绘（`POST /api/gflow/generate`）**：模型白名单 `nano3`（默认）、`nano2`、`nano2-lite`、`nano-pro`（附 2026-12-22 退役提示）；画幅 `2:3`（原生默认）、`3:4`、`9:16`、`1:1`、`4:3`；推理档位 `--thinking-level low|medium|high`（默认 `medium`）。
- **分层 SVG 直出（`POST /api/gflow/generate-svg`）**：调用 `gflow image svg --embed`，服务端 + 前端 `DOMParser` 双重零信任清洗（剔除 `<script>`、`<iframe>`、`<foreignObject>`、`<object>`、`<embed>`、SMIL、`on*=`、`javascript:`/`vbscript:`/`data:text/html` URI、`<!ENTITY>` 并返回 `warningCode: "SVG_XSS_STRIPPED"`），支持图层显隐、双击原地改字、导出洁净 `.svg` 与 `2000×3000` 2K 光栅 PNG。

### 7.2 C++20 D3D11 原生透明桌宠宿主（`kaiwu_motion.exe pet`）

```powershell
# 重编原生 C++20 引擎（产物落位 native/kaiwu-motion-engine/bin/）
powershell -NoProfile -ExecutionPolicy Bypass -File native\kaiwu-motion-engine\scripts\build.ps1

# 离线安全探针（零建窗、不改桌面壁纸，输出 JSON 遥测）
native\kaiwu-motion-engine\bin\kaiwu_motion.exe pet --project assets\v37\editorial\scene-motion\cherry-kiss-project.json --dry-run

# 交互运行（默认 480x640，分层置顶无焦点 + DirectComposition 预乘 Alpha，可选 --click-through）
native\kaiwu-motion-engine\bin\kaiwu_motion.exe pet --project assets\v37\editorial\scene-motion\cherry-kiss-project.json --width 480 --height 640
```

- 原生 CLI 尺寸约束 `64..4096`（MCP `kaiwu_scene_motion_render` 的 `pet-dry-run` 校验范围限定为安全子集 `128..2048`）；越界或缺失工程返回对应非零退出码（参数错误 `1`、缺文件 `2`、外链拦截 `6`）；`KM_ABI_VERSION = 1` 保持向后兼容。

### 7.3 WebGL2 离线全息 / SAR 闪卡（`@kaiwu/live2d-runtime` · `.sarcard.json`）

- **Schema**：`HOLO_CARD_SCHEMA_VERSION = "3.7.6-holocard"`；稀有度 `SAR | UR | SR | MUSEUM`；图层来源 `live2d-headrig | scene-motion | layered-png | procedural`；6 类景深图层角色 `background | midground | subject | foil-mask | foreground | frame`（深度 `depth` 范围 `-1..+1`）。
- **4 种全息箔膜预设**：`prism-rainbow`（棱镜彩虹）、`gold-etch`（鎏金蚀刻）、`cyber-scan`（赛博扫描）、`matte-museum`（博物馆哑光）。
- **核心 API**：`assertHoloCardProject`、`serializeSarCardJson` / `parseSarCardJson`（`.sarcard.json` 无损往返，严禁外链 URI、SVG 危险标签与 `__proto__/constructor/prototype` 原型污染键）及单文件零外链离线 HTML 导出（WebGL2 `#version 300 es` + Canvas 2D 自动降级 + 严格 CSP）。

## See-Through

先确认原画授权允许上传和使用计算额度。仓库根执行以下离线预检，核对 Python、Pillow、Colab CLI、源 PNG 和新输出目录。

```powershell
node scripts/v37/colab/decompose-seethrough.mjs --input assets/v37/editorial/duality-obsess.png --out proof/parts-01 --gpu L4 --dry-run --json
```

获得云端运行授权后去掉 `--dry-run` 实跑。也可用完整模式的 `kaiwu_live2d_decompose` 传入以下参数，执行时显式改成 `dryRun: false`。

```json
{"imagePath":"assets/v37/editorial/duality-obsess.png","outDir":"proof/parts-01","gpu":"L4","dryRun":true}
```

核对返回的 `manifestPath`、`psdPath`、透明 PNG 与实际 GPU。仅管理本次专属会话，保留 L4、A100 等高算力会话并报告会话名和型号，直到用户确认近期无需续用。T4 包括回退分配的 T4 在 finally 停机，检查停机结果。若遇 `COLAB_UNAVAILABLE` 或 `COLAB_AUTH_REQUIRED`，记录错误。预检计划无法证明云端拆层成功。将 PSD 拖到工作室 Live2D 右栏，按分层列表核验 WebGL2 预览。
