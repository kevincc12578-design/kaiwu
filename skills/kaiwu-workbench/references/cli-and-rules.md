# 开物 v3.6 CLI、规则和组件速查

现行真源为 `D:\orca库\开物v3.6`，版本为 `3.6.0`。工作台控制域 `4360`，预览沙箱 `4361`。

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

## 2. `kaiwu-mcp` 十工具契约

| 工具 | 请求 | 结果与证据 |
| --- | --- | --- |
| `kaiwu_registry_search` | `category?`、`spatialTier?`、`query?` | `components`（全量 68）、`recipes`（全量 2）。 |
| `kaiwu_templates_list` | `format?`（`legacy-html` / `v36-dual`）、`tier?`、`primaryBranch?`、`query?` | `version`、`totalCount`、`templates: TemplateManifestEntry[]`。按格式筛选内置清单时，`v36-dual` 有 31 套，`legacy-html` 有 0 套。 |
| `kaiwu_project_inspect` | `projectId` | `version`、`source`（`stored` / `template`）、`projectId`、`revision`、`format`、`title`、`primaryBranch`、`activeDomains`、`lockedEuIds`、`euCount`、`openAssumptionsCount`、`contentDigest?`、`latestWitness`、`witnessVerifiedOffline`、`permissions`、`capabilities`。 |
| `kaiwu_contract_lift` | `manifest`、`draftContract` | `contract`、`coverage`、`activatedRuleIds`、`obligationsMissing`。 |
| `kaiwu_contract_patch` | `ChangeInputEU`，含 `projectId`、`expectedBaseRevision`、`writeSet` 与 `stylePatches?` | 原有 `SparseDeltaLedger` 含 `nextRevision`，成功写入样式时可有 `scopedPatchDigest`、`lockedGeometryVerified`。规则失败与熔断以错误码回报。 |
| `kaiwu_artifact_export` | `projectId?` 或 `componentId?`、`paramOverrides?`、`target`（`react-source` / `single-file-html`）、`renderMode?`（`csr` / `prerender`）、`fontMode?`（`inline` / `link` / `none`） | `target`、`files`、`artifactHash`。离线交付使用 `inline`。 |
| `kaiwu_verify_run` | `projectId` 形态或本地 `contract` + `artifactDir` 形态，均支持 `shotsDir?` | 返回已裁决 Witness，指定 `shotsDir` 时写入五态 PNG 和 `visual-report.json`。 |
| `kaiwu_witness_verify` | `bundlePath` 或内联 `witness`、`contract`、`observation?`、`artifactHash?`、`expectedPolicyId?` | `ok`、`trustRootKeyId`、`witnessId`、`admission`、`permissions`、`errors`。 |
| `kaiwu_assumptions_manage` | `projectId`、`expectedRevision`、`action`（`confirm` / `confirm_all` / `reset`）、`assumptionId?` | `assumptions`、`admission`、`witness`。已验观测仍适用时支持 Tier 0 重裁。 |
| `kaiwu_visual_review_signoff` | `projectId`、`reviewer`、`decision`（`approved` / `rejected`）、`notes?`、`shotsChecked` | `visualReview`、`admission`、`witness`、`witnessVerifiedOffline`、`permissions`。核对最新 `artifactHash` 和 `visualContractHash`。 |

## 3. 68 枚活体组件与 31 套双轨旗舰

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

Recipe ID 为 `pro-workbench`、`tactile-editorial`。参数、默认值与空间级别从组件 manifest 或 `kaiwu_registry_search` 读取。

内置 31 / 31 套模板均为 `v36-dual` 双轨全语义旗舰，各有一枚自包含壳层，`HTML-only` 模板数为 0。

- 首席旗舰 `v34-defined-aurora` 使用 `flagship_strict_v36`，其双产物各验 18 条规则。
- 8 套原创旗舰为 `flagship-veltrix-revenue`、`flagship-talmo-studio`、`flagship-edith-monitor`、`flagship-quadrupole-field`、`flagship-kinetic-loaders-18`、`flagship-atelier-os`、`flagship-kinetix-studio`、`flagship-spatial-editorial`。
- 5 套经典旗舰为 `v34-code-xr`、`v34-haven-admin`、`v34-refract-crm`、`flagship-scrolltide-3d`、`v34-ui-moments-36`。
- Phase B 的 9 套工作台与 HUD 为 `v34-linear-workspace`、`v34-screen-studio`、`v34-family-fluid`、`v34-poolsuite-os`、`v34-axiom-hud`、`v34-resend-dev`、`v34-raycast-cmd`、`v34-nothing-dot`、`v34-rauno-craft`，每套核验 12 条规则。
- Phase C 的 `v34-amie-collab`、`v34-weeksync-paper`、`v34-daylight-eink`、`fluxbeam-kinetix` 各验 12 条工作台规则。`v34-knob-hardware`、`v34-nogood-brutal`、`v34-data-charts-12`、`v34-live-activities` 各验 14 条叙事站规则。

## 4. CLI

`rust/` 的 Cargo Workspace 包含 `kaiwu-contracts`、`kaiwu-fonts`、`kaiwu-preview`、`kaiwu-kernel`、`kaiwu-compiler`、`kaiwu-verifier`、`kaiwu-server` 和 `kaiwu-cli`。构建产物为单一原生二进制 `rust/bin/kaiwu.exe`（Unix 为 `rust/bin/kaiwu`）。下表的 `kaiwu` 可替换为该路径，也可将 `rust/bin` 加入 PATH。

宿主以 `kaiwu mcp` 注册 `kaiwu-mcp`。MCP 默认通过各自的 Stdio 代理将同配置会话多路复用到单实例 `kaiwu daemon`，消除重复常驻 Node/tsx/esbuild 带来的虚拟内存膨胀。`--standalone` 可用于隔离测试。原生证伪器用 CDP 控制隔离 Chromium，采集布局、交互与五态截图。可用 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指定浏览器。

| 命令 | 用途 |
| --- | --- |
| `pnpm build:rust` | 编译原生 CLI 并生成 `rust/bin/kaiwu.exe`。 |
| `pnpm workbench` | 用原生 CLI 启动工作台控制域与预览沙箱。 |
| `pnpm test:rust` | 运行 Rust Workspace 测试。 |
| `kaiwu mcp` | 启动十工具 Stdio MCP，默认自动复用或启动同配置 Daemon。 |
| `kaiwu daemon` | 显式启动供 MCP 会话共享的本地 RPC 守护进程。 |
| `kaiwu audit-semantics` | 审计 31 套 `v36-dual` 旗舰语义健康度。 |
| `kaiwu registry list` / `kaiwu templates list` / `kaiwu add <slug> --out <dir>` | 列出组件和模板，或导出指定组件。 |
| `kaiwu verify --contract <file> --artifact <dir>` | 隔离浏览器证伪并输出 Witness。 |
| `pnpm verify:template <projectId> --shots-dir <dir>` | 对单个模板隔离实测并保存截图。 |
| `pnpm verify:witness <bundle>` | 用已有信任根离线验签。 |
| `pnpm sign:manifest` | 为 31 套双轨旗舰各自的 HTML 与 React 产物取证签发 Ed25519 Witness，并更新 manifest 引用。加 `--project <id1,id2>` 仅签发指定项目。 |
| `pnpm bench:dual` | 单次采集 31 套旗舰的 Vanilla / CSR / prerender 真机基准，每个 Chromium 实例最多测 8 套，报告共享 `benchmarkRunId`。 |
| `pnpm verify:gate` / `pnpm verify:gate:mcp` | Rebirth 的 19 项门禁检查 31 套旗舰的语义、脱壳构建、基准和五态实拍，并对 Phase A 等指定旗舰执行锁区漂移拒收与双产物交互回放。MCP 门禁验证十工具 Stdio 协议。历史回归用 `pnpm verify:gate:w12`、`pnpm verify:gate:w34` 和 `pnpm verify:gate:p2`。 |
| `pnpm check:arch` | 执行 20 项架构检查，覆盖模板单源、31 套 EU 层级连续性及 0 个裸 `eu_L*_` 展示名、模块边界、零模板特判、版本锚点、内置技能、MCP 工具、旗舰语义健康和 Rust Workspace 及静态资产。 |
| `pnpm bump:version --check` | 检查根清单、各 pnpm Workspace 包、TypeScript 与 Rust 的 `KAIWU_VERSION`、Skill 版本锚点和 Cargo Workspace 版本。 |
| `pnpm bump:version <ver> --sync` | 原子更新各版本文件后同步 Antigravity、Codex CLI 与宿主技能。 |
| `pnpm sync:integrations [--check\|--dry-run]` | 独立检查、预演或同步宿主，沙箱用 `--antigravity-mcp`、`--codex-config`、`--skills-dir` 指定路径。 |

## 5. 只读历史速查

- **v3.5** `D:\orca库\开物v3.5\开物v3.5`。历史空间流体 `v34-defined-aurora`、暖玉折光 `flagship-atelier-os`、暗金光学 `flagship-kinetix-studio`、建筑展陈 `flagship-spatial-editorial`。查 `apps/workbench/templates/v34/` 与 `docs/standards/KAIWU_SPATIAL_REBUILD_SOP_v35.md`。
- **v3.4 / v3.3** `D:\gemini库\开物v3.3`。历史三模态工具入口 `backend/ai_tools_mcp.py`，按需查 `parse_url_live`、`inspect_image_som`、`inspect_video_diff`、`extract_skeleton`、`build_adaptive_eu` 与 `audit_three_layer_gates`。历史模板为 `tpl_uiux_workspace_v1`、`tpl_uiux_component_kit_v1`、`tpl_graphic_poster_v1`。
- **v3.4 `cases/`**。工作台和后台查 `code_xr_uiux`、`linear_workspace_web`、`haven_admin_web`、`refract_crm_web`、`weeksync_paper_web`、`amie_collab_web`。HUD 与开发者台查 `axiom_hud_web`、`resend_dev_web`、`raycast_cmd_web`。微交互查 `fps60_motion_video`、`rauno_craft_video`、`screen_studio_video`、`ui_moments_06_video`、`halo_light_09_video`。视觉风格查 `knob_hardware_web`、`nogood_brutal_web`、`defined_aurora_web`、`code_xr_poster`、`monolog_swiss_poster`。
- **v3.2 Scrolltide** `D:\gemini库\开物v3.2代码审查\Scrolltide3DComponents.tsx`。仅读历史空间组件实现。所有历史参考原地保持只读。
