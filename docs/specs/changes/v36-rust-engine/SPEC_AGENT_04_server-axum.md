# SPEC_AGENT_04 · 纯 Rust Axum 双端口工作台服务端（`rs2-04-server-axum`）

## 1. 任务唯一目标
在 `rust/crates/kaiwu-server` 中使用 `axum 0.8` + `tokio` 实现 100% 契约兼容现有 `apps/workbench/server/{index.ts,security.ts}` 的**双端口三域隔离原生 Rust HTTP 服务端**（`127.0.0.1:4360` 控制端 + `127.0.0.1:4361` 预览端），彻底淘汰 Node/tsx 工作台后端，并通过覆盖全部路由与安全边界的 HTTP 集成测试。

## 2. 文件边界
- **必读上下文（只读参考源）**：
  - `docs/specs/changes/v36-rust-engine/SPEC_00_MASTER_CONTRACT.md`
  - `rust/crates/kaiwu-contracts/src/**`、`rust/crates/kaiwu-fonts/src/**`、`rust/crates/kaiwu-preview/src/**`
  - `apps/workbench/server/index.ts`、`apps/workbench/server/security.ts`、`apps/workbench/server/verify-route.test.ts`
  - `apps/workbench/src/lib/api-client.ts`（确认前端对每个接口的真实请求头与 JSON 解析预期）
- **独占白名单**：`rust/crates/kaiwu-server/src/**`、`rust/crates/kaiwu-server/tests/**`
- **严禁触碰黑名单**：`rust/Cargo.toml`、`rust/Cargo.lock`、其他 6 个 crate、`packages/**`、`apps/**`。

## 3. 现状与精确代码锚点
- `rust/crates/kaiwu-server/Cargo.toml` 已冻结依赖：`kaiwu-contracts`, `kaiwu-fonts`, `kaiwu-preview`, `axum`, `bytes`, `getrandom`, `hex`, `http`, `mime`, `percent-encoding`, `serde`, `serde_json`, `thiserror`, `tokio`, `tower`, `tower-http`, `tracing` 及 dev 依赖 `http-body-util`, `tempfile`。
- 若当前子分支 HEAD 未包含 Wave 2.0 基线提交，先执行 `git merge --ff-only main` 对齐基线再施工。

## 4. 精确接口与路由契约（零省略）
在 `rust/crates/kaiwu-server/src/` 中模块化实现并从 `lib.rs` 统一导出：

1. **`backend.rs`**：
   - `ServerApiError { pub status: StatusCode, pub code: String, pub message: String, pub details: Option<Value> }`（提供 `.into_response()` 输出 `{ "ok": false, "error": { "code", "message", "details"? } }` 并附标准安全响应头）。
   - `RenderedPreview { pub html: String, pub artifact_hash: String, pub revision: String }`。
   - `WorkbenchBackend` async trait（与 `SPEC_00` §2.2 完全一致，采用 `Pin<Box<dyn Future<Output = Result<...>> + Send + '_>>` 或 Rust 2024 `async fn` + `Arc<dyn WorkbenchBackend>`，注意对象安全以便 `axum::extract::State` 承载！推荐使用返回 `BoxFuture<'_, Result<..., ServerApiError>>` 或 `#[async_trait]` 手写 `Pin<Box<dyn Future<...> + Send + '_>>` 保持零额外依赖且 100% dyn-compatible！）。

2. **`security.rs`**：
   - `MAX_BODY_BYTES: usize = 2 * 1024 * 1024`（超限返回 `413 PAYLOAD_TOO_LARGE`）；
   - `generate_session_token() -> String`：用 `getrandom::fill` 生成 32 字节 -> 64 位小写 hex；
   - `constant_time_eq(a: &[u8], b: &[u8]) -> bool`（常量时间字节比较防时序侧信道）；
   - `is_allowed_control_host(host: &str, control_port: u16) -> bool`（仅允许 `127.0.0.1:<port>` 与 `localhost:<port>`，否则 `403 FORBIDDEN_HOST`）；
   - `is_allowed_origin(origin: &str, control_origin: &str) -> bool`（`origin.trim() == control_origin`，否则 `403 FORBIDDEN_ORIGIN`）；
   - `inject_index_meta(html: &str, session_token: &str, preview_origin: &str) -> String`：准确注入 `<meta name="kaiwu-session" content="..."/>` 与 `<meta name="kaiwu-preview-origin" content="..."/>`（无 `dist/index.html` 时回退 `FALLBACK_SHELL_HTML`）；
   - `resolve_safe_static_path(dist_dir: &Path, req_path: &str) -> Option<PathBuf>`：严格 URL 解码并拒绝 `..`、`\`、NUL 字节、符号链接越界；
   - 通用安全响应头：`X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer`、`Cache-Control: no-store`（字体资产按需覆盖 Cache-Control 并加 `Access-Control-Allow-Origin: *` + `Cross-Origin-Resource-Policy: cross-origin`）。

3. **`control.rs`（4360 控制端 Router 全路由）**：
   - 全局校验 Host 白名单（`403 FORBIDDEN_HOST`）；
   - `/api/v1/health`：仅 `GET`（其余 `405 METHOD_NOT_ALLOWED`），免 Session；
   - 其余 `/api/v1/*`：强制校验 `x-kaiwu-session`（`401 UNAUTHORIZED_SESSION`）；任何带 `Origin` 头或写方法（`POST`/`PUT`/`PATCH`/`DELETE`）强制校验 `Origin == control_origin`（`403 FORBIDDEN_ORIGIN`）；空请求体按 `{}` 解析，非法 JSON 返回 `400 INVALID_JSON`；
   - 全部 9 条 API 路由：
     1. `GET /api/v1/health`
     2. `GET /api/v1/projects`
     3. `GET /api/v1/registry`（Query: `category`, `tier`, `q`）
     4. `POST /api/v1/registry/export`
     5. `GET /api/v1/projects/{id}`（先校验 `is_valid_project_id`，否则 `400 INVALID_PROJECT_ID`）
     6. `POST /api/v1/projects/{id}/patch`（服务端强制覆盖 JSON 内 `actorRole = "patch_agent"`！）
     7. `POST /api/v1/projects/{id}/verify`（严格校验 `forceRebuild?: bool`, `policyId?: 'standard_v36'|'flagship_strict_v36'`，多余/非法字段返 `400 INVALID_VERIFY_BODY`）
     8. `POST /api/v1/projects/{id}/assumptions`
     9. `POST /api/v1/projects/{id}/visual-review`（严格 `.strict()` 校验：仅允许 `expectedRevision`, `status('SIGNED_OFF'|'REJECTED')`, `reviewer(1..=64)`, `notes(0..=500, default "")`，多余字段如 `artifactHash` 必须返回 `400 INVALID_VISUAL_REVIEW_BODY`！）
   - 静态与字体路由：
     10. `GET/HEAD /` 与 `/index.html`：读 `dist/index.html` 注入双 `<meta>` 返回 `text/html; charset=utf-8`；
     11. `GET/HEAD /favicon.ico`：`204 No Content`；
     12. `GET/HEAD /fonts/{*rest}`：对原始未规范化路径做防穿越检查，交 `kaiwu-fonts::FontRegistry::resolve_font_asset` 返回；
     13. `GET/HEAD /{*path}`：静态托管 `apps/workbench/dist/*`（完整 MIME 映射：`.html/.js/.mjs/.css/.json/.svg/.png/.ico/.woff2`），缺失返回 `404 NOT_FOUND`。

4. **`preview.rs`（4361 预览端 Router 全路由）**：
   - 所有响应强制带 `X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer`、`Cache-Control: no-store` 与严格 CSP：`default-src 'self' 'unsafe-inline' blob: data:; connect-src 'none'; frame-ancestors http://127.0.0.1:<controlPort>;`；
   - 任意 `/api` 或 `/api/{*rest}`：强制返回 `404` `{ ok: false, error: { code: "PREVIEW_API_FORBIDDEN", message: "..." } }`；
   - 非 `GET`/`HEAD`：`405 Method Not Allowed`；
   - `GET/HEAD /fonts/{*rest}`：同字体服务（含 `ACAO: *`, `CORP: cross-origin`）；
   - `GET/HEAD /preview/{id}`（可选 query `mode`, `rev`）：以 `comp-` / `component-` 开头直接放行，否则校验 `is_valid_project_id`；调用 `backend.render_preview(...)`，返回 `text/html; charset=utf-8` 并附响应头 **`X-Kaiwu-Artifact-Hash`** 与 **`X-Kaiwu-Revision`**。

5. **`lib.rs`（双端口服务器启动器与优雅停机）**：
   - `WorkbenchServerConfig { pub control_port: u16, pub preview_port: u16, pub dist_dir: PathBuf, pub session_token: Option<String> }`（支持传入 `0` 动态分配空闲端口，方便测试与并发运行！）；
   - `WorkbenchServerHandle { pub control_port: u16, pub preview_port: u16, pub control_origin: String, pub preview_origin: String, pub session_token: String, ... }` + `pub async fn shutdown(self)`；
   - `pub async fn start_workbench_servers(config: WorkbenchServerConfig, backend: Arc<dyn WorkbenchBackend>, fonts: Arc<FontRegistry>) -> Result<WorkbenchServerHandle, ServerStartError>`：分别绑定 `127.0.0.1:<control_port>` 与 `127.0.0.1:<preview_port>`，打印与旧版兼容的就绪信息（`[kaiwu-workbench] Control Server: ...` / `[kaiwu-workbench] Preview Origin: ...`）。

- **契约冲突熔断条款**：注意 `axum 0.8` 路由路径语法已从 `:id`/`*rest` 升级为 **`{id}` / `{*rest}`**（`axum 0.8` 严格要求花括号，写 `:id` 会 panic！），务必使用 `{id}` 和 `{*rest}`。

## 5. 逐步施工步骤
1. 通读 `apps/workbench/server/{index.ts,security.ts,verify-route.test.ts}` 与 `apps/workbench/src/lib/api-client.ts`。
2. 实现 `backend.rs`、`security.rs`、`control.rs`、`preview.rs`、`lib.rs`。
3. 编写完备的集成测试 `rust/crates/kaiwu-server/tests/server_routes.rs`（用 Mock `WorkbenchBackend` + 真实 `FontRegistry` + 动态端口 `0` 真实启动双端口 TCP 服务，或 `tower::ServiceExt::oneshot` + 真实双端口 TCP 测试）：
   - 覆盖全部 12 控制端路由 + 4 预览端路由；
   - 严测 `403 FORBIDDEN_HOST`、`401 UNAUTHORIZED_SESSION`、`403 FORBIDDEN_ORIGIN`、`413 PAYLOAD_TOO_LARGE`、`400 INVALID_JSON`、`400 INVALID_VISUAL_REVIEW_BODY`（多余字段 `artifactHash` / reviewer > 64 / notes > 500）、`patch` 强制覆写 `actorRole = "patch_agent"`；
   - 严测 4361 预览端 `/api/v1/health` 必返 `404 PREVIEW_API_FORBIDDEN`、CSP `frame-ancestors` 精确绑定 `controlPort`、`X-Kaiwu-Artifact-Hash` & `X-Kaiwu-Revision` 头存在；
   - 严测 `/fonts/kaiwu-fonts.css` 与 `/fonts/inter/../package.json` 路径穿越拦截；
   - 严测 `GET /` 注入双 `<meta>` 标签与静态 `dist` 路径穿越拦截。

## 6. 边界条件与严禁事项（Don'ts）
- 严禁固定硬编码 `4360`/`4361` 端口在测试中运行（测试一律使用端口 `0` 动态分配，绝不抢占用户主工作台端口！）。
- 严禁修改黑名单内任何文件（`rust/Cargo.toml`、`packages/**`、`apps/**`）。
- 共享缓存强制配置：`$env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"`, `$env:CARGO_BUILD_JOBS = "4"`。

## 7. 轻量自检指令（≤ 60 秒）
```powershell
$env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"
$env:CARGO_BUILD_JOBS = "4"
cargo test --manifest-path rust/Cargo.toml -p kaiwu-server
cargo clippy --manifest-path rust/Cargo.toml -p kaiwu-server --all-targets -- -D warnings
```
两条命令真实退出码均必须为 `0`。

## 8. 极简完工回执格式
白名单改动干净 `git commit` 后发送 `worker_done`（3~6 行中文摘要：提交 SHA、变更文件数、路由与安全防线单测通过数、clippy 零警告确认）。
