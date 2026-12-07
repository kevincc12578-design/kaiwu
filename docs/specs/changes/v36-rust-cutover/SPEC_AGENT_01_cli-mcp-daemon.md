# SPEC_AGENT_01 · 单一原生 Rust 二进制 `kaiwu.exe`（引擎总装 + 10 工具 MCP + 共享 Daemon 代理 + CLI）（`rs3-01-cli-mcp-daemon`）

## 1. 任务唯一目标
在 `rust/crates/kaiwu-cli` 中总装前 7 个 Rust crate，交付单一原生二进制 **`kaiwu`（`kaiwu.exe`）**，100% 实现：
1. 完整 `KaiwuEngine`（同时驱动 `kaiwu-server` 4360/4361 工作台后端与全部 10 个 MCP 工具）；
2. 100% 兼容 `@modelcontextprotocol/sdk` 的 Stdio JSON-RPC 2.0 MCP Server（全部 10 工具发现、调用、`structuredContent` 与结构化错误）；
3. 单实例共享本地 `kaiwu daemon` + `kaiwu mcp` 极薄代理模式（多开 8 个 Agent 会话共享 1 份内核与资产，每代理进程 Commit `< 15 MB`）；
4. 全量 CLI 子命令（`workbench`, `daemon`, `mcp`, `registry list`, `templates list`, `add`, `verify`, `audit-semantics`, `verify-witness`）及完备集成测试。

## 2. 文件边界
- **必读上下文（只读参考源）**：
  - `docs/specs/changes/v36-rust-cutover/SPEC_00_MASTER_CONTRACT.md`
  - 全部 7 个已落地 Rust crate 入口：`rust/crates/kaiwu-{contracts,fonts,preview,kernel,compiler,verifier,server}/src/lib.rs` 及 `kaiwu-server/src/backend.rs`
  - TS 行为逐项对照参考：
    - `apps/workbench/server/real-backend.ts`、`dual-project-runner.ts`、`template-store.ts`
    - `packages/mcp-server/src/server.ts`、`runtime.ts`、`live-runtime.ts`、`project-runtime.ts`、`scoped-patch.ts`、`witness-runtime.ts`、`cli.ts`
    - `tests/verify_v36_mcp_gate.ts`（确保每一个工具的入参字段名、输出 JSON 结构与错误码 100% 通过此门禁！）
- **独占白名单**：`rust/crates/kaiwu-cli/src/**`、`rust/crates/kaiwu-cli/tests/**`
- **严禁触碰黑名单**：`rust/Cargo.toml`、`rust/Cargo.lock`、前 7 个 crate、`scripts/**`、`tests/**`、`package.json`、`packages/**`、`apps/**`。

## 3. 现状与精确代码锚点
- `rust/crates/kaiwu-cli/Cargo.toml` 已锁定全部依赖与 `[[bin]] name = "kaiwu"`。
- 若当前分支 HEAD 未包含 Wave 3.0 基线提交，请先执行 `git merge --ff-only <wave3_base>` 对齐基线再施工。
- 环境变量约定（严格与 TS 兼容）：
  - `KAIWU_REPO_ROOT`（默认当前目录或其向上包含 `apps/workbench/templates/v34` 的仓库根）
  - `KAIWU_TEMPLATES_ROOT`（默认 `<repoRoot>/apps/workbench/templates/v34`）
  - `KAIWU_DATA_DIR`（工作台默认 `<repoRoot>/.kaiwu-data/workbench-store`，MCP 默认 `<repoRoot>/.kaiwu-data/mcp-store`，传 `KAIWU_DATA_DIR` 时直接使用，便于测试沙箱隔离！）
  - `KAIWU_TRUST_ROOT_DIR`（传给 `kaiwu_contracts::resolve_trust_root_dir`）
  - `KAIWU_CONTROL_PORT`（默认 `4360`）、`KAIWU_PREVIEW_PORT`（默认 `4361`）
  - `KAIWU_MCP_STANDALONE`（设为 `1`/`true` 时禁用 Daemon 代理，直连就地运行）

## 4. 精确架构与模块设计（零省略）

### 4.1 `engine.rs`（核心统一引擎，懒加载 + 零冗余常驻）
1. `EngineConfig { repo_root, templates_root, store_dir, trust_root_dir, bundle_cache_dir }`
2. `KaiwuEngine`（内部用 `OnceLock` / `tokio::sync::RwLock` 按需懒加载 `CatalogLoader`、`TemplateLoader`、`FontRegistry`、`RevisionStore`、`Mutex<HashMap<String, PatchCircuitBreaker>>`）：
   - 实现 `kaiwu_server::WorkbenchBackend` 全部 10 个方法，严格对齐 `apps/workbench/server/real-backend.ts`：
     - `health`: 返回 `{ version: "3.6.0-phase3", controlPort, previewOrigin, activeDomains: ["uiux","web","3d","kit","visual"], registeredRules: 20, registryCount: 51, policyIds: ["standard_v36","flagship_strict_v36"], trustRootKeyId }`；
     - `list_projects`: 合并磁盘 32 套模板（按 `sortOrder` + `projectId` 排序）与 `RevisionStore` 状态（支持模板 `contentDigest` 自动同步；若 `witness.json` 存在则离线验签填充 `witnessVerifiedOffline`, `admission`, `policyId`, `engineering`, `visual`, `permissions`）；
     - `get_project`: 返回 `{ contract, latestWitness, previewUrl: "${previewOrigin}/preview/${id}", witnessVerifiedOffline, format, policyId }`；
     - `patch_project`: 首次写入若在模板库中先原子初始化入 `RevisionStore`，解析 `ChangeInputEU`（强设 `actorRole = patch_agent`），若有 `stylePatches` 则写入 `.scoped-css/<sha>.css` 并绑定 `evidence['kaiwu-workbench-scoped-css']`、校验 `locked-geometry`（如适用），调 `kaiwu_kernel::apply_patch`，落盘新 revision，返回 `{ contract, deltaLedger, previewUrl: "${previewOrigin}/preview/${id}?rev=...", artifactHash }`；
     - `verify_project`: 对双轨项目用 `normalize_artifact_contract` 编译单文件 HTML（`fontMode: inline`, `includeBridge: false`）写入临时 artifact 目录，调用原生 `kaiwu_verifier::verify_run` + `kaiwu_kernel::admit`，落盘 observation 与 witness，返回 `{ witness, witnessVerifiedOffline, observationSummary: { executedProbes, durationMs, consoleErrorCount } }`；
     - `manage_assumptions`: 调 `kaiwu_kernel::manage_assumptions`，返回 `{ revision, assumptions, admission, engineering, visual, permissions, witnessVerifiedOffline, witness }`；
     - `signoff_visual_review`: 调 `kaiwu_kernel::signoff_visual_review`（Tier 0 零浏览器重判！），返回 `{ contract, witness, permissions, witnessVerifiedOffline, revision, engineering, visual }`；
     - `search_registry`: 调 `CatalogLoader::search_registry`；
     - `export_registry`:
       - 单组件：`react-source` 调 `install_components`；`single-file-html` 工作台调 `render_component_preview_html_with_revision`；
       - 项目：`v36-dual` 在工作台导出前**强制检查 `witness.permissions.productionExport == true` 且离线验签匹配当前 `standalone.artifactHash`**（未通过必须返回 `403 PRODUCTION_EXPORT_BLOCKED`！），通过后按 `target` 调 `compile_project_scaffold` 或 `build_single_file_html`；
     - `render_preview`:
       - `id` 以 `comp-` 或 `component-` 开头 → 调 `kaiwu_preview::render_component_preview_html`；
       - `v36-dual` 项目 → 调 `kaiwu_compiler::build_single_file_html(font_mode = Link, include_bridge = true, control_origin, scoped_patch_css)`；
       - `legacy-html` 项目 → 调 `kaiwu_preview::render_legacy_template_html`；
       - 通用合成契约 → 调 `kaiwu_preview::render_contract_preview_html`。
   - 同时实现全部 **10 个 MCP 工具处理函数**，**逐字段严格对齐 `packages/mcp-server/src/live-runtime.ts`、`runtime.ts` 与 `tests/verify_v36_mcp_gate.ts`**！特别核对以下高频坑点：
     1. `kaiwu_templates_list`: 返回 `{ version, totalCount, templates }`，且每项字段顺序与值严格对齐 `apps/workbench/templates/v34/manifest.json`（`verify_v36_mcp_gate.ts:L87` 做了 `assert.deepEqual(templates.templates, manifest.templates)`！）；
     2. `kaiwu_project_inspect`: 精确返回 `{ version, source("stored"|"template"), projectId, revision, format, title, primaryBranch, activeDomains, lockedEuIds, euCount, openAssumptionsCount, semanticHealth?, contentDigest?, latestWitness, witnessVerifiedOffline, permissions, capabilities: { totalRules: 20, registryCount: 51, supportsScopedCssPatch: true, supportsVisualReviewSignoff: true } }`；
     3. `kaiwu_witness_verify`: 严查互斥入参（`bundlePath` vs `witness+contract`）；支持篡改签名返回 `{ ok: false, errors: [...] }`（非抛 `isError`！见 `verify_v36_mcp_gate.ts:L119-120` `assert.equal(rejected.ok, false)`！）；
     4. `kaiwu_contract_patch`: 校验 `scopedPatchDigest` / `lockedGeometryVerified` / `circuitBreakerHalted` 并在 `stylePatches` 写盘 `.scoped-css` 后通过 `verify_run` + `locked-geometry` 校验确保 `LOCKED` 几何零漂移（严格参考 `packages/mcp-server/src/scoped-patch.ts` 与 `tests/verify_v36_mcp_gate.ts` 中对 `flagship-talmo-studio` 的 patch 验收流程！）；
     5. `kaiwu_verify_run`: 完整支持两种互斥输入（`{ projectId, forceRebuild?, policyId?, shotsDir? }` 与 `{ contract, artifactDir, artifactHash?, sourceDir?, policyId?, timeoutMs?, includeKitSliderExtremes?, shotsDir? }`），返回完整 `ScopedProofWitness`；
     6. `kaiwu_visual_review_signoff`: 接收 `{ projectId, reviewer, decision: "approved"|"rejected", notes?, shotsChecked: string[] }`（注意 MCP 用 `decision: approved|rejected`，而 Workbench HTTP 用 `status: SIGNED_OFF|REJECTED`！），映射落盘并做 Tier 0 复判，返回 `{ visualReview: { ...record, decision, shotsChecked }, admission, witness, witnessVerifiedOffline: true, permissions }`；
     7. `kaiwu_artifact_export`: 支持 `projectId` 或 `componentId`，`target: "react-source"|"single-file-html"`，`renderMode`, `fontMode`（MCP 单组件 `single-file-html` 构造单节点契约走 `build_single_file_html`，参考 `live-runtime.ts:L215-217`）。

### 4.2 `mcp.rs`（原生 Stdio JSON-RPC 2.0 MCP Server）
- 严禁向 `stdout` 输出任何非 JSON-RPC 内容；所有日志通过 `tracing_subscriber` 写到 `stderr`！
- 支持标准换行分隔 JSON-RPC 2.0 消息（`@modelcontextprotocol/sdk` `StdioClientTransport` 标准格式），处理：
  - `initialize` → 返回 `protocolVersion`、`capabilities: { tools: { listChanged: false } }`、`serverInfo: { name: "kaiwu", version: KAIWU_VERSION }`；
  - `notifications/initialized` / `notifications/cancelled` → 静默接收（无响应）；
  - `ping` → 返回 `{}`；
  - `tools/list` → 返回 10 个工具定义（精确名称、description、annotations、`inputSchema` 覆盖全部可发现属性、**无 `nextCursor`**）；
  - `tools/call` → 分发给本地 `KaiwuEngine` 或远端共享 `DaemonClient`，成功返回 `{ structuredContent, content: [{ type: "text", text }] }`，业务错误返回 `{ isError: true, content: [{ type: "text", text }] }`。

### 4.3 `daemon.rs`（单实例共享守护进程 + 极薄代理模式）
- `DaemonDescriptor { pid: u32, port: u16, token: String, version: String, repo_root: String, templates_root: String, store_dir: String, trust_root_dir: String }` 持久化在 `<store_dir>/daemon.json`（用原子写入 + 目录/文件锁防并发竞态双启）。
- **服务端 (`kaiwu daemon`)**：
  - 绑定 `127.0.0.1:<port>`（默认 `0` 动态端口，或 `--port`），提供极简本地行协议 / HTTP POST `/rpc`（校验 `x-kaiwu-daemon-token`）：
    - `GET /health` → 返回 `{ ok: true, pid, version, repoRoot, templatesRoot, storeDir, trustRootDir }`；
    - `POST /mcp/call` → `{ "name": "<tool>", "arguments": { ... } }` → 在唯一共享 `KaiwuEngine` 上执行并返回工具结果；
    - 优雅停机（`Ctrl+C` 或空载可选超时）自动删除自己的 `daemon.json`。
- **客户端极薄代理 (`kaiwu mcp`)**：
  - 当未传 `--standalone` 且未设 `KAIWU_MCP_STANDALONE=1` 且使用默认共享目录（或显式启用 `--use-daemon`）时：
    - 读取 `<store_dir>/daemon.json`，探测 `127.0.0.1:<port>/health` 校验 `version` + `repoRoot` + `templatesRoot` + `storeDir` + `trustRootDir` 全部匹配；
    - 若不存在或进程已死，自动以无窗口后台子进程拉起 `current_exe() daemon --repo-root ... --data-dir ...`（Windows 上用 `CREATE_NO_WINDOW | DETACHED_PROCESS`），最多等待 3 秒直至健康检查就绪；
    - 之后当前 `kaiwu mcp` 进程**彻底不初始化 `KaiwuEngine`、`CatalogLoader`、`TemplateLoader`、`FontRegistry`**，仅持有一个轻量 TCP 客户端与静态 10 工具 Schema 表，把所有 `tools/call` 透明转发给唯一的 `kaiwu daemon`！
    - 若连接 Daemon 失败且不是显式要求直连，**向 `stderr` 打印清晰诊断原因后仅在 `--standalone` 下运行，或仅在无法拉起子进程时按清晰错误信息报告**（测试沙箱设 `KAIWU_DATA_DIR` 时，如检测到独立临时 `KAIWU_DATA_DIR` 亦可自动直连以免向系统留下测试用常驻守护进程！——**非常重要**：当 `KAIWU_DATA_DIR` 指向系统临时目录或未显式开启共享池，或设 `KAIWU_MCP_STANDALONE=1` 时走直连模式，保证测试结束零后台守护进程残留；默认常规用户场景指向 `<repoRoot>/.kaiwu-data/mcp-store` 时启用单实例共享 `kaiwu daemon`！）。

### 4.4 `main.rs`（`clap` 完整子命令）
完整实现 `SPEC_00` §2.1 全部 9 个子命令，错误退出码非 0 且错误信息写到 `stderr`。

- **契约冲突熔断条款**：若在对接前 7 个 crate 时发现某个私有字段或函数签名阻碍总装，严禁私自修改前 7 个黑名单 crate，立刻通过 `orca orchestration ask` 向 Master 汇报精确符号与位置申请授权。

## 5. 逐步施工步骤
1. 先检查并熟悉前 7 个 crate 的全部公共导出与 `tests/verify_v36_mcp_gate.ts` 全文（确认 10 工具所有断言细节，尤其 `kaiwu_contract_patch` 对 `talmo` 的 scoped CSS + locked-geometry 验证链路！）。
2. 实现 `engine.rs`（WorkbenchBackend + 10 工具逻辑）、`mcp.rs`（Stdio JSON-RPC 2.0 + 10 工具 Schema）、`daemon.rs`（共享守护进程 + 极薄代理）、`main.rs`（9 个 CLI 子命令）。
3. 编写全面集成测试 `rust/crates/kaiwu-cli/tests/cli_mcp_daemon.rs`：
   - 测试 CLI 子命令：`registry list`（51）、`templates list`（32）、`audit-semantics --strict`（32/32 100/100）、`verify-witness`（Aurora 离线验签通过）；
   - 测试 Stdio `kaiwu mcp --standalone`：`initialize` -> `tools/list`（10 工具名 + 必填字段）-> `kaiwu_registry_search` -> `kaiwu_templates_list` -> `kaiwu_project_inspect` -> `kaiwu_witness_verify`（正例 + 篡改反例）-> `kaiwu_artifact_export`；
   - 测试共享 Daemon + 多路 `kaiwu mcp` 代理：拉起 1 个 `daemon` + 2 个并发代理连接均正常调用工具，结束后干净销毁测试 daemon 零残留；
   - 测试 `kaiwu workbench`（动态端口 `0`）：真实访问 `/api/v1/health`（`registryCount == 51`）、`/api/v1/projects`（`32 v36-dual, 0 legacy-html`）与 `/preview/v34-defined-aurora`（HTTP 200）。

## 6. 边界条件与严禁事项（Don'ts）
- 严禁修改前 7 个 crate、`rust/Cargo.toml`、`rust/Cargo.lock`、`packages/**`、`apps/**`、`scripts/**`。
- 严禁向 `stdout` 打印调试日志（会破坏 MCP Stdio JSON-RPC 流）。
- 测试不得占死 `4360`/`4361` 端口，也不得在结束后遗留任何常驻后台 `kaiwu.exe daemon` 进程！
- 共享缓存强制配置：`$env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"`, `$env:CARGO_BUILD_JOBS = "4"`。

## 7. 轻量自检指令（≤ 60 秒）
```powershell
$env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"
$env:CARGO_BUILD_JOBS = "4"
cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli
cargo clippy --manifest-path rust/Cargo.toml -p kaiwu-cli --all-targets -- -D warnings
```
两条命令真实退出码均必须为 `0`。

## 8. 极简完工回执格式
白名单改动干净 `git commit` 后发送 `worker_done`（3~6 行中文摘要：提交 SHA、变更文件数、单测通过数、Stdio MCP 10 工具与共享 Daemon 实测结论）。
