# SPEC_00 · 开物 v3.6 全面 Rust 化 Wave 3 终局总装与全面切换总契约（`v36-rust-cutover`）

- **Status**: `Done`（已合入 `main` 提交 `6397938`，8-Crate 全 Workspace 98/98 测试 + `clippy -D warnings` 0 警告，Release `rust/bin/kaiwu.exe` 13.05 MB，原生 Rust `verify:gate:mcp` 8/8 PASS，`pnpm check:arch` 20/20 PASS；实机压测 1 Daemon + 8 MCP 代理总 Commit 仅 12.54 MiB [较旧 Node 2,680 MiB 降 99.53%]、原生双端口 Workbench Commit 仅 5.52 MiB [较旧 430 MiB 降 98.72%]）
- **Owner**: Orca Master（架构总设计师 & 扁平直管调度汇报官）
- **Version Baseline**: `3.6.0-phase3`（含全仓 TS + Skill + Rust `rust/Cargo.toml` + `rust/crates/kaiwu-contracts/src/protocol.rs` 一致）
- **Rust Toolchain**: `rustc 1.99.1` / `cargo 1.99.1` / `stable-x86_64-pc-windows-msvc` / Edition `2024`
- **Shared Build Cache**: `$env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"`，`$env:CARGO_BUILD_JOBS = "4"`
- **Execution Architecture**: **扁平直管 4 分支（3 路真并发施工 + 1 路专职批评验收官 `qa-v36-rust-cutover` 做完就验）**。Wave 1（基石层，`7acfeba`）与 Wave 2（四大核心引擎，`cf0a7d8`，87/87 单测全绿）均已合入 `main`，Wave 3 完成总装单一原生二进制 **`rust/bin/kaiwu.exe`**、单实例共享 Daemon 多路复用（消灭多开 8 份 Node MCP 的 2.68 GB 虚拟内存膨胀）、宿主全面切换与全门禁/实机内存验收！

---

## 1. 核心目标、架构拓扑与绝对红线

### 1.1 Wave 3 终局目标
1. **单一原生零依赖二进制 `rust/bin/kaiwu.exe`（Crate: `kaiwu-cli`）**：
   - 将全部 7 个 Rust 底层引擎（`kaiwu-contracts`、`kaiwu-fonts`、`kaiwu-preview`、`kaiwu-kernel`、`kaiwu-compiler`、`kaiwu-verifier`、`kaiwu-server`）总装为唯一执行入口 `kaiwu.exe`；
   - 原生支持全部子命令：`workbench`、`daemon`、`mcp`、`registry list`、`templates list`、`add <slug> --out <dir>`、`verify --contract <file> --artifact <dir> [--source <dir>]`、`audit-semantics`、`verify-witness <bundlePath>`；
   - 原生实现全部 **10 个 MCP 工具** 的 Stdio JSON-RPC 2.0 协议，与 `@modelcontextprotocol/sdk` 客户端 100% 互通，跑通 `pnpm verify:gate:mcp` 全部 8/8 门禁！
   - 原生实现 `RealRustWorkbenchBackend`（实现 `kaiwu_server::WorkbenchBackend`），100% 无缝托管现有 React 前端 `apps/workbench/dist`、32/32 `v36-dual` 双轨预览与实时调参、51 枚活体组件与导出！
2. **单实例共享 Daemon + 极薄 Rust Stdio MCP 代理（彻底终结虚拟内存膨胀）**：
   - `kaiwu daemon` 在 `127.0.0.1` 监听本地内部 JSON-RPC 端口（默认动态或 `KAIWU_DAEMON_PORT`），通过 `<dataDir>/daemon.json`（`{ pid, port, token, version, repoRoot, templatesRoot, trustRootDir }`）发布连接凭证，进程退出自动清理陈旧锁文件；
   - `kaiwu mcp` 默认检查是否存在同仓、同版本、同 `dataDir`/`templatesRoot`/`trustRootDir` 且存活的本地 `kaiwu daemon`：
     - 存在（或默认在共享模式下自动拉起 1 个后台无窗 `kaiwu daemon`）→ 当前 `kaiwu mcp` 退化为 **极薄 Stdio ↔ TCP JSON-RPC 代理（不加载 51 组件、不加载 32 模板、不加载字体，进程 Commit 仅 ~3~6 MB！）**；
     - 若传入 `--standalone`、或环境设置了隔离测试 `KAIWU_MCP_STANDALONE=1` / 自定义隔离 `KAIWU_DATA_DIR`（未复用共享池），则以极轻直连模式就地运行（同样懒加载，空转 Commit 仅 **~8~15 MB**！）。
   - **硬性内存验收目标**：并发运行 `1 个 kaiwu.exe daemon + 8 个 kaiwu.exe mcp`（模拟 8 个 Agent 会话同时在线）总 Commit 内存 **必须 `< 120 MB`**（对比原 8 份 Node/tsx/esbuild 的 `2,680 MB`，直降 **> 95%**！）；单 `kaiwu.exe workbench` 常驻 Commit **必须 `< 60 MB`**（对比原 Node/tsx/pnpm/esbuild 的 `430 MB`，直降 **> 85%**！）。
3. **宿主与脚本全面切换为 Rust 原生入口**：
   - `scripts/build-rust-bin.mjs` + `package.json` `"build:rust"`：跨平台编译 Release `kaiwu.exe` 并原子复制到 `rust/bin/kaiwu.exe`；
   - `package.json` `"workbench"` 正式指向原生 Rust `rust/bin/kaiwu.exe workbench`（无静默降级，缺失二进制给出明确报错提示运行 `pnpm build:rust`；保留 `"workbench:ts"` 作为历史对照）；
   - `scripts/sync-host-integrations.ts` 正式将 Antigravity `mcp_config.json` 与 Codex `config.toml` 的 `kaiwu-mcp` 切换为原生 `rust/bin/kaiwu.exe` + `args: ['mcp']`（移除 `node.exe`、`cli.ts` 和 `TSX_DISABLE_CACHE`！）；
   - `tests/verify_v36_mcp_gate.ts` 与 `tests/v36-mcp-sync-sandbox.ts` 默认直接验证原生 Rust `rust/bin/kaiwu.exe` 全套 8/8 门禁（支持 `KAIWU_MCP_RUNTIME=ts` 回放历史对照）。

### 1.2 绝对红线
1. **禁止静默降级掩盖构建/运行失败**：当 `rust/bin/kaiwu.exe` 不存在或启动失败时，严禁静默回退到旧 Node `tsx` 进程！必须显式报错暴露真实阻断原因并提示执行 `pnpm build:rust`。
2. **32 份历史 `apps/workbench/templates/v34/*/template.html`、`contract.json`、`witness.json` 零字节不可修改**。
3. **严禁修改 `rust/Cargo.toml`、`rust/Cargo.lock` 与 Wave 1/2 已封板的 7 个库 crate**（仅允许在 `rust/crates/kaiwu-cli/**` 总装）。
4. **严禁破坏既有 TS 前端（`apps/workbench/src/**`）与 19+ 条架构守卫（`pnpm check:arch` 必须全绿）**；`apps/workbench/server/**` 保持原样不超行数上限。

---

## 2. 冻结接口与协议契约

### 2.1 `kaiwu.exe` 命令行全契约
| 命令 | 行为与关键环境变量 |
| :--- | :--- |
| `kaiwu workbench [--control-port 4360] [--preview-port 4361] [--repo-root <dir>] [--data-dir <dir>]` | 启动原生 Rust 双端口工作台（读 `KAIWU_CONTROL_PORT`/`KAIWU_PREVIEW_PORT`/`KAIWU_REPO_ROOT`/`KAIWU_TEMPLATES_ROOT`/`KAIWU_DATA_DIR`/`KAIWU_TRUST_ROOT_DIR`），打印 `[kaiwu-workbench] Control Server: ...` 与 `[kaiwu-workbench] Preview Origin: ...` |
| `kaiwu daemon [--port 0] [--repo-root <dir>] [--data-dir <dir>]` | 启动单实例共享本地 RPC 守护进程（仅绑定 `127.0.0.1` + 64位随机 token），写入 `<dataDir>/daemon.json`，处理 `SIGINT`/`Ctrl+C` 清理锁文件 |
| `kaiwu mcp [--standalone] [--repo-root <dir>] [--data-dir <dir>]` | 启动 Stdio JSON-RPC 2.0 MCP Server（10 工具全注册）；未设 `--standalone` 且未设 `KAIWU_MCP_STANDALONE=1` 时优先复用/自动拉起同仓 `kaiwu daemon` 做极薄代理 |
| `kaiwu registry list` | 输出 `{ "components": [...], "recipes": [...] }`（51 组件 + 2 配方）JSON 到 stdout |
| `kaiwu templates list` | 输出 `{ "version": "3.6.0-phase3", "totalCount": 32, "templates": [...] }` JSON 到 stdout |
| `kaiwu add <slug> --out <dir>` | 正则校验 slug，调用 `install_components` 写入目标目录并输出 `ArtifactExportOutput` JSON |
| `kaiwu verify --contract <file> --artifact <dir> [--source <dir>] [--policy <id>] [--shots-dir <dir>]` | 运行原生 Rust `verify_run` + `admit`，输出 `ScopedProofWitness` JSON |
| `kaiwu audit-semantics [--strict]` | 对全仓 32 套 `v36-dual` 模板跑语义健康审计并输出报告（非 100/100 退出码 1） |
| `kaiwu verify-witness <bundlePath>` | 离线验证 `witness.json`（顶层 + `.react`）Ed25519 签名与 20 规则复判 |

### 2.2 MCP Stdio 协议与 10 工具精确契约（必须 100% 通过 `tests/verify_v36_mcp_gate.ts`）
- 传输层：Stdio 换行分隔 JSON-RPC 2.0（同时兼容带 `Content-Length` 头与纯 NDJSON 单行 JSON，优先按 `@modelcontextprotocol/sdk` `StdioClientTransport` 标准的 **换行分隔 JSON** 读写，绝不往 `stdout` 打任何日志——所有诊断日志只走 `stderr`！）。
- `initialize` 响应必须包含：
  - `protocolVersion`: 回显客户端请求的 `protocolVersion`（支持 `"2024-11-05"` / `"2025-03-26"` 等）
  - `capabilities`: `{ "tools": { "listChanged": false } }`
  - `serverInfo`: `{ "name": "kaiwu", "version": "3.6.0-phase3" }`
- `tools/list`：返回全部 **10 个工具**（字母序：`kaiwu_artifact_export`, `kaiwu_assumptions_manage`, `kaiwu_contract_lift`, `kaiwu_contract_patch`, `kaiwu_project_inspect`, `kaiwu_registry_search`, `kaiwu_templates_list`, `kaiwu_verify_run`, `kaiwu_visual_review_signoff`, `kaiwu_witness_verify`），**严禁返回 `nextCursor`**，每个工具的 `inputSchema` 必须 `type: "object"` 且包含 `tests/verify_v36_mcp_gate.ts:L34-L45` 要求的所有可发现 `properties` 字段！
- `tools/call`：
  - 成功返回：`{ "structuredContent": <outputObj>, "content": [{ "type": "text", "text": "<JSON>" }] }`；
  - 业务/校验错误返回：`{ "isError": true, "content": [{ "type": "text", "text": "{\"ok\":false,\"error\":{\"code\":\"...\",\"message\":\"...\",\"details\":...}}" }] }`。

### 2.3 宿主集成与 `scripts/build-rust-bin.mjs` 契约
- 标准二进制路径：`<repoRoot>/rust/bin/kaiwu.exe`（Windows）或 `<repoRoot>/rust/bin/kaiwu`（Unix）。
- `scripts/sync-host-integrations.ts` 写入的 `kaiwu-mcp` 条目：
  ```json
  {
    "command": "<repoRoot>\\rust\\bin\\kaiwu.exe",
    "args": ["mcp"],
    "cwd": "<repoRoot>",
    "env": {
      "KAIWU_REPO_ROOT": "<repoRoot>",
      "KAIWU_TEMPLATES_ROOT": "<repoRoot>\\apps\\workbench\\templates\\v34",
      "PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH": "<detected-chrome-if-present>"
    }
  }
  ```
  （注意：**不再写入 `TSX_DISABLE_CACHE`**！`SyncHostOptions` 新增 `kaiwuExecutable?: string` 覆盖项供测试与脚本使用，并兼容保留 `nodeExecutable` 类型字段但不再用于默认路径）。

---

## 3. 100% 互斥文件归属矩阵与调度配置

| 分支名 | Agent / 模型 / 强度 | 独占白名单 | 严禁触碰黑名单 | 前置依赖 |
| :--- | :--- | :--- | :--- | :--- |
| `rs3-01-cli-mcp-daemon` | `codex / gpt-6.2-sol / max` | `rust/crates/kaiwu-cli/src/**`、`rust/crates/kaiwu-cli/tests/**` | `rust/Cargo.toml`、`rust/Cargo.lock`、前 7 个 crate、`scripts/**`、`tests/**`、`package.json`、`README.md`、`skills/**` | 无（Wave 3 并发） |
| `rs3-02-cutover-scripts` | `codex / gpt-6.2-sol / high` | `scripts/build-rust-bin.mjs`、`scripts/run-rust-workbench.mjs`、`scripts/sync-host-integrations.ts`、`package.json`、`tests/v36-mcp-sync-sandbox.ts`、`tests/verify_v36_mcp_gate.ts`、`tests/verify_v36_wave34_gate.ts` | `rust/**`、`README.md`、`skills/**`、`scripts/check-architecture.ts`、`scripts/bump-version.ts`、`packages/**`、`apps/**` | 无（Wave 3 并发） |
| `rs3-03-docs-arch` | `codex / gpt-6.2-sol / high` | `README.md`、`skills/kaiwu-workbench/SKILL.md`、`skills/kaiwu-workbench/references/cli-and-rules.md`、`scripts/check-architecture.ts`、`scripts/bump-version.ts` | `rust/**`、`package.json`、`scripts/sync-host-integrations.ts`、`tests/**`、`packages/**`、`apps/**` | 无（Wave 3 并发） |
| `qa-v36-rust-cutover` | `antigravity`（`--keep-open`） | 仅滚动合入并执行全部终局门禁与实机内存验收，不包办大段代码 | 32 套模板、`packages/**`、`apps/workbench/{src,server}/**` | 首路完工即启动 |
