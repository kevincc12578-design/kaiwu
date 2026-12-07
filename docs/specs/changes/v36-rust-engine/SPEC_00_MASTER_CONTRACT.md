# SPEC_00 · 开物 v3.6 全面 Rust 化 Wave 2 核心引擎总契约（`v36-rust-engine`）

- **Status**: `Done`（已合入 `main` 提交 `cf0a7d8`，7-Crate 全 Workspace 87/87 单测通过、`clippy -D warnings` 0 警告、64/64 真实证物内核复判 + 真实无头 Chromium 156 原生 CDP 证伪 + 零孤儿 Chrome/esbuild + 19/19 TS 架构守卫全绿）
- **Owner**: Orca Master（架构总设计师 & 扁平直管调度汇报官）
- **Version Baseline**: `3.6.0-phase3`（保持全仓 18 处 TS/Skill 版本标记一致）
- **Rust Toolchain**: `rustc 1.99.1` / `cargo 1.99.1` / `stable-x86_64-pc-windows-msvc` / Edition `2024`
- **Shared Build Cache**: `$env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"`，`$env:CARGO_BUILD_JOBS = "4"`
- **Execution Architecture**: **扁平满编 5 分支（4 路真并发核心引擎施工 + 1 路专职批评验收官 `qa-v36-rust-engine` 做完就验）**。Wave 1 基石（`kaiwu-contracts` / `kaiwu-fonts` / `kaiwu-preview` / `rust/assets/registry-catalog.json`）已合入 `main`（`7acfeba`），Wave 2 全部 4 路均只依赖已冻结的 Wave 1 公共 API，**100% 零文件冲突、零编译期互相等待**。

---

## 1. 架构总览、核心目标、非目标与绝对红线

### 1.1 Wave 2 四大原生 Rust 引擎
1. **`kaiwu-kernel`（施工分支 01 · `rs2-01-kernel-store`）**：
   - 完整移植 20 条全领域规则（`GN-01..05`, `UI-01..04`, `WB-01..02`, `S3D-01..04`, `KT-01..02`, `V-01..03`）+ `kaiwu-policies.json`（`standard_v36` / `flagship_strict_v36` 策略与 `spatialBudgetsByTier` 动态阈值注入）；
   - 完整移植全部算子：`lift`、`patch`（含 `LOCKED` / `opaque` / `writeSet` / `scoped-css` / `PatchCircuitBreaker`）、`admit`（Ed25519 签发 `ScopedProofWitness` 与 `engineering/visual/permissions/admission` 派生）、`verify_witness`（离线验签与权限复算）、`assumptions_manage`、`visual_review_signoff`；
   - 完整移植 `.kaiwu-data` 原子磁盘 `RevisionStore`（完全兼容 `.scoped-css/<sha>.css`、`.write-lock/` 目录原子锁与 5s 超时/30s 过期清理、`index.json`、`revisions/<sha>.json`、`revisions/witness-<sha>.json`、`observations/obs-<sha>.json`）。
2. **`kaiwu-compiler`（施工分支 02 · `rs2-02-compiler`）**：
   - 零 Node 加载 `rust/assets/registry-catalog.json`（51 枚组件 / 2 配方 / 32 壳 CSS）与 `apps/workbench/templates/v34/manifest.json`（32 套模板 + `contentDigest`）；
   - 纯 Rust 实现 `search_registry`、`templates_list`、`install_components` 与 `compile_project_scaffold`（完整 `react-source` 导出：递归收集组件与依赖、内联 `theme-engine`/`layout-engine`/`SemanticContentPayload`、重写导入路径、零 `@kaiwu/*` 残留、`hashCanonical` 对齐）；
   - 原生 `build_single_file_html`（`v36-dual` 双轨打包）：内容寻址磁盘/内存 IIFE 缓存（按排序后的 `componentIds` + 源码摘要键入 `.kaiwu-data/bundle-cache/`），缓存未命中时按需**直接调用本机静态 `esbuild.exe` 单次短生命周期子进程打包并立刻退出（零 Node、零 `tsx`、零常驻守护进程）**，结合 `kaiwu-fonts` 完成 `inline` / `link` / `none` 字体注入与 `artifactHash` 计算（支持 `artifactContract` 规范化 `revision = visualContractHash, assumptions = []` 保持 Tier 0 不变性）。
3. **`kaiwu-verifier`（施工分支 03 · `rs2-03-verifier-cdp`）**：
   - **彻底摆脱 Playwright 与 Node 子进程**，纯 Rust 原生隔离浏览器证伪引擎：
     - 本地回环静态服兼黑洞代理（`127.0.0.1:0`，防目录穿越/符号链接，非本机 Host/`CONNECT`/非目标请求一律 403 并记录）；
     - 纯 Rust 静态源码审计器（扫描 `sourceDir`/`artifactDir` 下 JS/TS/JSX/CSS/HTML/`_headers`，捕获静态 `data-eu-id`、`@media (prefers-reduced-motion: reduce)` 以及 3 类禁令：`__KAIWU_PROBE__` 篡改、`Access-Control-Allow-Origin: *`、`postMessage(..., '*')`）；
     - 预编译探针脚本 `scripts/export-rust-probe.ts` -> `rust/assets/browser-probe.js`（由 `packages/verifier/src/browser-probe.ts` 经 `esbuild` 编成零依赖浏览器 IIFE，内嵌 `include_str!` 进 `kaiwu-verifier`）；
     - 原生 **CDP（Chrome DevTools Protocol）WebSocket 客户端**（`tokio-websockets` 直连无头 `chrome-headless-shell.exe` / `chrome.exe`），完整复现隔离沙箱启动参数、请求拦截计数、`Page.addScriptToEvaluateOnNewDocument` 注入 `browser-probe.js`、3 断点（`1440x900`/`768x1024`/`390x844`）测量、交互边回放/键盘可达性、5 档滚动、WebGL2 预算与 `WEBGL_lose_context` 降级、减动效检测、可选 `kit-extremes`、可选 `shotsDir` 5 张 PNG 截图 + `visual-report.json`、Tier 1 `locked-geometry` 探针复用，最后以 Ed25519 Trust Root 签发 `collectorAttestation` 并自验签名返回 `RuntimeObservation`！
4. **`kaiwu-server`（施工分支 04 · `rs2-04-server-axum`）**：
   - 纯 Rust `axum 0.8` 双端口 HTTP 服务端（**控制端 `127.0.0.1:4360`** + **预览端 `127.0.0.1:4361`**），定义清晰无耦合的 `WorkbenchBackend` async trait（供 Wave 3 注入真实 `kernel+compiler+verifier`）；
   - 100% 精确复现 `apps/workbench/server/{index.ts,security.ts}` 全部 **12 条控制端路由 + 4 条预览端路由**、Host 白名单、Origin 校验、`x-kaiwu-session` 常量时间比较（`timing-safe`）、2 MiB 请求体上限（`413 PAYLOAD_TOO_LARGE`）、`dist/index.html` 双 `<meta>` 注入、`/fonts/*` 跨域字体头、4361 严格 CSP 与 `/api/*` 强制 `404 PREVIEW_API_FORBIDDEN`、`X-Kaiwu-Artifact-Hash` & `X-Kaiwu-Revision` 响应头，并附全套端到端 HTTP 路由与安全防线集成测试！

### 1.2 绝对红线
1. **32 份 `apps/workbench/templates/v34/*/template.html`、`contract.json`、`witness.json`、以及所有既有 `packages/**`、`apps/workbench/**`、`package.json` 零字节不可修改**。
2. **Wave 2 严禁修改 `rust/Cargo.toml`、`rust/Cargo.lock` 与 Wave 1 的 3 个 crate（`kaiwu-contracts`、`kaiwu-fonts`、`kaiwu-preview`）**（所有依赖已在 Wave 2.0 基线冻结锁定）。
3. **19/19 既有 TS 架构守卫（`pnpm check:arch`）保持全绿**。
4. **零假实现 / 零静默降级**：20 条规则须真计算、`verify_witness` 须真验签、`kaiwu-verifier` 须真实拉起本机 Chromium 跑通至少 1 套真实旗舰端到端证伪、`kaiwu-server` 须真实校验 Session/Origin/Host/CSP。

---

## 2. 跨模块核心契约（Wave 2 冻结边界）

### 2.1 `kaiwu-kernel` 规则与错误码契约
- **规则注册清单（必须恰好 20 条，全 `BLOCKER`）**：
  - General (5): `GN-01`, `GN-02`, `GN-03`, `GN-04`, `GN-05`
  - `uiux` (4): `UI-01`, `UI-02`, `UI-03`, `UI-04`
  - `web` (2): `WB-01`, `WB-02`
  - `3d` (4): `S3D-01`, `S3D-02`, `S3D-03`, `S3D-04`
  - `kit` (2): `KT-01`, `KT-02`
  - `visual` (3): `V-01`, `V-02`, `V-03`
- **裁决不变量**（严格对齐 `packages/kernel/src/operators/verify-witness.ts:L71-L97`）：
  - `engineering = FAIL` 若存在任意 `FAIL` 规则、或 `uncoveredObligations` 非空、或 `edges.len() < policy.min_causal_edges_for_flagship`；否则若缺已验签 `observation` / 存在 `UNKNOWN` / `GN-05 != PASS` / 缺失激活规则 -> `UNKNOWN`；否则 `PASS`。
  - `permissions.preview = has_verified_observation && gn01_pass && gn05_pass`。
  - `permissions.staging_share = preview && engineering == PASS && has_witness_attestation`。
  - `permissions.production_export = staging_share && base_observation_tier == Tier2Full && adjudication_tier != Tier1Partial && reused_probes.is_empty() && parent_observation_hash.is_none() && (!policy.require_zero_open_assumptions_for_export || assumptions_closed) && visual != Rejected && (!policy.require_visual_signoff_for_export || visual == SignedOff)`。
  - `admission = if production_export { ReleaseReady } else if staging_share { Provisional } else { Blocked }`。
- **结构化错误码枚举**（与 MCP/HTTP 严格一致）：
  `REVISION_CONFLICT`, `WRITE_LOCK_TIMEOUT`, `LOCKED_NODE_VIOLATION`, `OPAQUE_REGION_VIOLATION`, `WRITE_SET_OUT_OF_BOUNDS`, `ASSERTION_TAMPER_FORBIDDEN`, `STYLE_PATCH_FORBIDDEN`, `CIRCUIT_BREAKER_REPEATED_SIGNATURE`, `CIRCUIT_BREAKER_MAX_ROUNDS`, `ASSUMPTION_REQUIRED`, `ASSUMPTION_NOT_FOUND`, `VISUAL_REVIEW_REQUIRES_WITNESS`, `VISUAL_REVIEW_SCOPE_MISMATCH`, `WITNESS_VERIFICATION_FAILED`, `SCOPED_CSS_DIGEST_MISMATCH`, `LOCKED_GEOMETRY_UNVERIFIED`, `LOCKED_GEOMETRY_DRIFT`。

### 2.2 `kaiwu-server` 的 `WorkbenchBackend` Trait 契约（Wave 3 无缝对接）
`kaiwu-server` 定义纯异步 trait `pub trait WorkbenchBackend: Send + Sync + 'static`（所有方法返回 `Result<T, ServerApiError>`，其中 `ServerApiError { status: StatusCode, code: String, message: String, details: Option<Value> }`）：
- `async fn health(&self, control_port: u16, preview_origin: &str) -> Result<Value, ServerApiError>`
- `async fn list_projects(&self) -> Result<Value, ServerApiError>`
- `async fn get_project(&self, project_id: &str, preview_origin: &str) -> Result<Value, ServerApiError>`
- `async fn patch_project(&self, project_id: &str, body: Value, preview_origin: &str) -> Result<Value, ServerApiError>`
- `async fn verify_project(&self, project_id: &str, body: Value) -> Result<Value, ServerApiError>`
- `async fn manage_assumptions(&self, project_id: &str, body: Value) -> Result<Value, ServerApiError>`
- `async fn signoff_visual_review(&self, project_id: &str, body: Value) -> Result<Value, ServerApiError>`
- `async fn search_registry(&self, category: Option<String>, tier: Option<String>, q: Option<String>) -> Result<Value, ServerApiError>`
- `async fn export_registry(&self, body: Value) -> Result<Value, ServerApiError>`
- `async fn render_preview(&self, id: &str, mode: Option<String>, rev: Option<String>, control_origin: &str) -> Result<RenderedPreview, ServerApiError>`（返回 `{ html: String, artifact_hash: String, revision: String }`）

---

## 3. 100% 互斥文件归属矩阵与调度配置

| 分支名 | Agent / 模型 / 强度 | 独占白名单 | 严禁触碰黑名单 | 前置依赖 |
| :--- | :--- | :--- | :--- | :--- |
| `rs2-01-kernel-store` | `codex / gpt-6.2-sol / max` | `rust/crates/kaiwu-kernel/src/**`、`rust/crates/kaiwu-kernel/tests/**` | `rust/Cargo.toml`、`rust/Cargo.lock`、其他 6 个 crate、`packages/**`、`apps/**` | 无（Wave 2 并发） |
| `rs2-02-compiler` | `codex / gpt-6.2-sol / max` | `rust/crates/kaiwu-compiler/src/**`、`rust/crates/kaiwu-compiler/tests/**` | `rust/Cargo.toml`、`rust/Cargo.lock`、其他 6 个 crate、`packages/**`、`apps/**` | 无（Wave 2 并发） |
| `rs2-03-verifier-cdp` | `codex / gpt-6.2-sol / max` | `rust/crates/kaiwu-verifier/src/**`、`rust/crates/kaiwu-verifier/tests/**`、`scripts/export-rust-probe.ts`、`rust/assets/browser-probe.js` | `rust/Cargo.toml`、`rust/Cargo.lock`、其他 6 个 crate、`packages/**`、`apps/**` | 无（Wave 2 并发） |
| `rs2-04-server-axum` | `codex / gpt-6.2-sol / max` | `rust/crates/kaiwu-server/src/**`、`rust/crates/kaiwu-server/tests/**` | `rust/Cargo.toml`、`rust/Cargo.lock`、其他 6 个 crate、`packages/**`、`apps/**` | 无（Wave 2 并发） |
| `qa-v36-rust-engine` | `antigravity`（`--keep-open`） | 仅滚动合入并验收以上 4 路，不包办大段代码 | 32 套模板、`packages/**`、`apps/**`、`rust/Cargo.toml` | 首路完工即启动 |
