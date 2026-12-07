# SPEC_AGENT_03 · 纯 Rust 原生隔离浏览器 CDP 证伪器与静态源码审计器（`rs2-03-verifier-cdp`）

## 1. 任务唯一目标
在 `rust/crates/kaiwu-verifier` 中实现 **100% 脱离 Playwright 与 Node 子进程** 的纯 Rust 隔离浏览器证伪引擎，并附带 `scripts/export-rust-probe.ts` 将 `packages/verifier/src/browser-probe.ts` 预编译为确定性资产 `rust/assets/browser-probe.js`（由 `kaiwu-verifier` 编译期 `include_str!` 直接注入）：
1. 本地回环静态服兼黑洞代理（`127.0.0.1:0`）；
2. 纯 Rust 静态源码安全与 `data-eu-id` / `prefers-reduced-motion` 审计器；
3. 原生 CDP WebSocket 客户端（`tokio-websockets` 直连本机 `chrome-headless-shell.exe` / `chrome.exe`），完整执行全部探针、5 张视觉评审 PNG 截图与 Tier 1 探针复用；
4. 用本机 Ed25519 Trust Root 签发 `collectorAttestation` 并自验签名，输出 100% 符合 `kaiwu-contracts` 的 `RuntimeObservation`。

## 2. 文件边界
- **必读上下文（只读参考源）**：
  - `docs/specs/changes/v36-rust-engine/SPEC_00_MASTER_CONTRACT.md`
  - `rust/crates/kaiwu-contracts/src/**`
  - `packages/verifier/src/**`（全部核心文件：`index.ts`, `worker-entry.ts`, `artifact-server.ts`, `static-ast.ts`, `browser-probe.ts`, `chromium.ts`, `interactions.ts`, `phase-probes.ts`, `reuse.ts`, `visual-review.ts`, `observation.ts`）
- **独占白名单**：
  - `scripts/export-rust-probe.ts`
  - `rust/assets/browser-probe.js`
  - `rust/crates/kaiwu-verifier/src/**`
  - `rust/crates/kaiwu-verifier/tests/**`
- **严禁触碰黑名单**：`rust/Cargo.toml`、`rust/Cargo.lock`、其他 6 个 crate、`packages/**`、`apps/**`。

## 3. 现状与精确代码锚点
- `rust/crates/kaiwu-verifier/Cargo.toml` 已冻结依赖：`kaiwu-contracts`, `axum`, `base64`, `bytes`, `chrono`, `futures-util`, `hex`, `http`, `regex`, `serde`, `serde_json`, `sha2`, `tempfile`, `thiserror`, `tokio`, `tokio-websockets`, `tracing`, `uuid`, `walkdir`。
- 本机已安装 Playwright Chromium：
  - `%LOCALAPPDATA%\ms-playwright\chromium_headless_shell-*\chrome-headless-shell-win64\chrome-headless-shell.exe`
  - `%LOCALAPPDATA%\ms-playwright\chromium-*\chrome-win64\chrome.exe`
- `VERIFIER_REV = "kaiwu-verifier@3.6.0-p2"`（或保留与 `observation.ts:L5` 一致的版本常量以兼容现有规则与证物结构）。
- 若当前子分支 HEAD 未包含 Wave 2.0 基线提交，先执行 `git merge --ff-only main` 对齐基线再施工。

## 4. 精确接口与模块设计（零省略）

### 4.1 预编译浏览器探针资产
- `scripts/export-rust-probe.ts`：使用仓内 `esbuild` 将 `packages/verifier/src/browser-probe.ts` 编译为无依赖浏览器初始化脚本写入 `rust/assets/browser-probe.js`（LF 换行，支持 `--check` 并在读取时规范化 CRLF→LF 比对）。
- `kaiwu-verifier` 通过 `pub const BROWSER_PROBE_JS: &str = include_str!("../../../assets/browser-probe.js");` 直接编译期嵌入，运行时零文件 IO、零 TS 转译！

### 4.2 `rust/crates/kaiwu-verifier/src/` 模块结构
1. **`static_audit.rs`**：
   - `run_static_ast_audit(source_dir: &Path, artifact_dir: &Path) -> Result<AstAuditResult, VerifierError>`：
     - 递归扫描 JS/TS/JSX/TSX/CSS/HTML/`_headers`（排除 `node_modules`/`.git`）；
     - 提取所有静态 `data-eu-id`（含 HTML 属性、JSX 属性、对象字面量）；
     - 检测正向 `@media (prefers-reduced-motion: reduce)` 存在性；
     - 严格捕获 3 类禁令模式：`__KAIWU_PROBE__` 赋值/删除/重定义、`Access-Control-Allow-Origin: *`（在 `_headers`/JS/HTML 中）、`postMessage(..., '*')`；
     - 返回精确对齐 `AstAuditResult { passed, static_trace_ids, forbidden_patterns_found, has_reduced_motion_query }`。
2. **`artifact_server.rs`**：
   - `LoopbackArtifactServer::start(artifact_dir: PathBuf) -> Result<Self, VerifierError>`：
     - 绑定 `127.0.0.1:0`（`axum` / `tokio::net::TcpListener`）；
     - 仅放行 `Host: 127.0.0.1:<port>` 的 `GET`/`HEAD` 静态资源请求，严防 `..` 与符号链接目录逃逸；
     - 非本机 Host、代理 `CONNECT` 或非法 `Upgrade` 请求一律返回 `403 Forbidden` 并计数记录。
3. **`chromium.rs`**：
   - `discover_chromium_executable(override_path: Option<&Path>) -> Result<PathBuf, VerifierError>`：优先 `override_path` -> `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` -> `%LOCALAPPDATA%\ms-playwright` 最新 `chrome-headless-shell.exe` -> `chrome.exe` -> 系统常见 Chrome/Edge 路径。
   - `BrowserProcess::launch(...)`：以隔离参数启动无头浏览器：
     - `--headless=new`（或 headless-shell 默认无头）、`--remote-debugging-port=0`、`--user-data-dir=<tempdir>`、`--no-first-run`、`--no-default-browser-check`、`--disable-gpu-sandbox=false`、`--proxy-server=<artifact_origin>`、`--proxy-bypass-list=<-loopback>;<artifact_host>`、`--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1`、`--disable-quic`、`--use-angle=swiftshader`、`--enable-unsafe-swiftshader`；
     - 从子进程 stderr 读取 `DevTools listening on ws://127.0.0.1:<port>/devtools/browser/...`；
     - `Drop` 时强制终止整个浏览器进程树（Windows 下清理子进程防孤儿 Chrome 残留占用虚拟内存！）。
4. **`cdp.rs`（原生 CDP WebSocket 引擎）**：
   - 基于 `tokio-websockets` 连接到页面 target（通过 `Target.createTarget` + `Target.attachToTarget(flatten=true)` 或直接连接 page ws）；
   - 实现强类型超时控制（默认 45s，可配 `timeout_ms`）的 `call(method, params) -> Result<Value>`、`eval_js(expression, await_promise)`、事件订阅（`Runtime.consoleAPICalled`、`Runtime.exceptionThrown`、`Fetch.requestPaused`）；
   - 启用 `Fetch.enable` 拦截一切非 `artifact_origin`（且非 `data:`/`blob:`/`about:`）请求，`Fetch.failRequest(reason="BlockedByClient")` 并记入 `externalRequestsBlocked`！
   - 导航前调用 `Page.addScriptToEvaluateOnNewDocument(source = BROWSER_PROBE_JS)` 注入不可写 `window.__KAIWU_PROBE__`。
5. **`probes.rs` & `lib.rs`**：
   - `VerifyRunOptions { contract, artifact_dir, source_dir, artifact_hash, trust_root_dir, timeout_ms, executable_path, include_kit_slider_extremes, shots_dir, selected_probes, base_observation }`；
   - `pub async fn verify_run(options: VerifyRunOptions) -> Result<RuntimeObservation, VerifierError>`：
     1. 跑 `run_static_ast_audit`；
     2. 启 `LoopbackArtifactServer` + `BrowserProcess` + CDP；
     3. 三断点视口测量（`Emulation.setDeviceMetricsOverride`: `1440x900`, `768x1024`, `390x844`）：采集 `viewports`、`tokens`、`visualComposition`、`lockedGeometry`、1440 下 `visualContrast`、以及 WebGL + DOM projection 漂移；
     4. 交互回放（遍历 `contract.edges` 中含 `replayPlan` 或可交互边，或无边时做键盘 Tab 可达性检查）；
     5. 滚动单调性（5 档 `0/25/50/75/100%` 采样）+ WebGL2 隐藏停绘 / `WEBGL_lose_context` 300ms 降级 / `Emulation.setEmulatedMedia(prefers-reduced-motion: reduce)`；
     6. 可选 `kit-extremes` 滑块极值探测；
     7. 可选 `shotsDir` 通过 `Page.captureScreenshot` 落盘 5 张 PNG（`1440_default.png`, `1440_interactive.png`, `1440_alt_theme.png`, `768_tablet.png`, `390_mobile.png`）与 `visual-report.json`；
     8. Tier 1 探针复用逻辑（对比三断点 `lockedGeometry.sentinelDigest` 一致时复用 `base_observation` 的 `scroll`/`webgl`/`interactions`）；
     9. 计算 `observationHash`、调用 `kaiwu_contracts::sign_payload_value` 签发 `collectorAttestation`、立刻调用 `verify_collector_attestation_value` 自验通过后返回，并确保关闭销毁 Chromium 进程与临时目录！

- **契约冲突熔断条款**：若 `tokio-websockets 0.13.3` 在构造无 TLS 纯明文 `ws://127.0.0.1` 连接时遇到 API 差异，先查阅本地 `~/.cargo/registry/src/*/tokio-websockets-0.13.3/examples/client.rs` 核实真实 API；确有阻塞立刻 `ask` Master。

## 5. 逐步施工步骤
1. 通读 `packages/verifier/src/**` 并编写 `scripts/export-rust-probe.ts` 生成 `rust/assets/browser-probe.js`（确认 `--check` exit 0）。
2. 实现 `static_audit.rs`、`artifact_server.rs`、`chromium.rs`、`cdp.rs`、`probes.rs`、`lib.rs`。
3. 编写单元测试（静态审计正负例、黑洞代理路径穿越与 403、探针复用判定）+ **1 个真实无头浏览器端到端集成测试**（用一个简单的本地 HTML + 契约，真实启动本机 `chrome-headless-shell.exe`，跑通 CDP 注入 `browser-probe.js`、三断点采样、拦截外链阻断计数、截图生成、Ed25519 签发 `collectorAttestation` 并验证浏览器进程彻底退出零残留！）。

## 6. 边界条件与严禁事项（Don'ts）
- **严禁调用 `node.exe`、`tsx` 或 `playwright-core`**：浏览器必须由 Rust 原生直接启动并通过原生 CDP WebSocket 驱动！
- **绝不残留孤儿 Chromium 进程**：测试与正常/超时退出路径都必须确保关闭并清理整个浏览器进程树和临时 `user-data-dir`。
- 严禁修改黑名单内任何文件（`rust/Cargo.toml`、`packages/**`、`apps/**`、`templates/**`）。
- 共享缓存强制配置：`$env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"`, `$env:CARGO_BUILD_JOBS = "4"`。

## 7. 轻量自检指令（≤ 60 秒）
```powershell
pnpm exec tsx scripts/export-rust-probe.ts --check
$env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"
$env:CARGO_BUILD_JOBS = "4"
cargo test --manifest-path rust/Cargo.toml -p kaiwu-verifier
cargo clippy --manifest-path rust/Cargo.toml -p kaiwu-verifier --all-targets -- -D warnings
```
三条命令真实退出码均必须为 `0`。

## 8. 极简完工回执格式
白名单改动干净 `git commit` 后发送 `worker_done`（3~6 行中文摘要：提交 SHA、变更文件数、单测与真实无头 Chromium CDP 端到端证伪实测结果、零孤儿进程确认）。
