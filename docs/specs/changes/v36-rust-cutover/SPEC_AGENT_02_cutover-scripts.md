# SPEC_AGENT_02 · Rust 构建脚本、工作台与宿主集成全面切换及门禁对接（`rs3-02-cutover-scripts`）

## 1. 任务唯一目标
将开物 v3.6 的构建脚本、工作台启动入口、本机宿主 MCP 同步脚本（Antigravity + Codex）以及端到端 MCP / Workbench 验收门禁全面切换为**原生 Rust `rust/bin/kaiwu.exe`**，彻底摆脱 Node/tsx/`TSX_DISABLE_CACHE` 常驻运行，且绝不静默降级掩盖二进制缺失。

## 2. 文件边界
- **必读上下文（只读参考源）**：
  - `docs/specs/changes/v36-rust-cutover/SPEC_00_MASTER_CONTRACT.md`
  - `package.json`
  - `scripts/sync-host-integrations.ts`
  - `tests/v36-mcp-sync-sandbox.ts`
  - `tests/verify_v36_mcp_gate.ts`
  - `tests/verify_v36_wave34_gate.ts`
- **独占白名单（仅允许创建/修改）**：
  - `scripts/build-rust-bin.mjs`
  - `scripts/run-rust-workbench.mjs`
  - `scripts/sync-host-integrations.ts`
  - `package.json`
  - `tests/v36-mcp-sync-sandbox.ts`
  - `tests/verify_v36_mcp_gate.ts`
  - `tests/verify_v36_wave34_gate.ts`
- **严禁触碰黑名单**：
  - `rust/**`、`README.md`、`skills/**`、`scripts/check-architecture.ts`、`scripts/bump-version.ts`、`packages/**`、`apps/**`。

## 3. 现状与精确代码锚点
- `package.json:L10-L28` 定义了全部 npm 脚本；保持 `"version": "3.6.0-phase3"` 绝对不动！
- `scripts/sync-host-integrations.ts:L283-L308` 当前将 `kaiwu-mcp` 指向 `node.exe packages/mcp-server/src/cli.ts mcp` 并附 `TSX_DISABLE_CACHE: '1'`。
- `tests/v36-mcp-sync-sandbox.ts:L115-L125` 断言 `syncHostIntegrations` 产出的 `command` 和 `args`；`tests/verify_v36_mcp_gate.ts` 通过 `StdioClientTransport` 拉起 `kaiwu-mcp` 跑 8 大真实端到端门禁。

## 4. 精确接口与脚本设计（零省略）

### 4.1 `scripts/build-rust-bin.mjs`
- 功能：调用 `cargo build --manifest-path rust/Cargo.toml --release -p kaiwu-cli`（若未设 `CARGO_TARGET_DIR` 则默认使用 `<repoRoot>/.shared-target` 复用共享缓存、默认 `CARGO_BUILD_JOBS=4`），将生成的 `release/kaiwu(.exe)` 原子复制到 `<repoRoot>/rust/bin/kaiwu(.exe)`（Windows 下若旧文件被占用给出明确错误提示，绝不静默忽略！）。
- 支持 `--debug` 可选参数以便开发调试；默认构建 `--release`。

### 4.2 `scripts/run-rust-workbench.mjs`
- 功能：定位 `<repoRoot>/rust/bin/kaiwu(.exe)`；
  - 若二进制不存在：**严禁静默降级回 Node！** 立刻向 stderr 输出明确错误（`[kaiwu] Native Rust binary not found at <path>. Run "pnpm build:rust" first.`）并以退出码 `1` 退出；
  - 若存在：直接以 `stdio: 'inherit'` 启动 `<kaiwuBin> workbench` 并透传命令行参数和环境变量（`KAIWU_CONTROL_PORT`/`KAIWU_PREVIEW_PORT` 等），把子进程退出码原样返回。

### 4.3 `package.json`（保持 `"version": "3.6.0-phase3"` 与既有脚本全兼容）
- 更新 / 新增脚本：
  - `"build:rust": "node scripts/build-rust-bin.mjs"`
  - `"test:rust": "cargo test --manifest-path rust/Cargo.toml --workspace"`
  - `"workbench": "node scripts/run-rust-workbench.mjs"`（正式切原生 Rust！）
  - `"workbench:ts": "pnpm --filter @kaiwu/workbench start"`（保留历史 TS 对照）
  - `"export:rust-assets": "tsx scripts/export-rust-catalog.ts && tsx scripts/export-rust-probe.ts"`

### 4.4 `scripts/sync-host-integrations.ts`
- `SyncHostOptions` 新增可选 `kaiwuExecutable?: string` 与 `allowMissingBinary?: boolean`（默认 `false` 仅测试沙箱或 `--dry-run` 时可按需放行，或更清晰：若未显式传入 `kaiwuExecutable`，解析默认路径 `path.join(repoRoot, 'rust', 'bin', process.platform === 'win32' ? 'kaiwu.exe' : 'kaiwu')`；当实际写入模式 `!options.dryRun && !options.checkOnly && !options.allowMissingBinary` 且文件不存在时抛出明确错误提示先执行 `pnpm build:rust`，**严禁静默回退到 `node.exe`！**）。
- 生成的 `entry` 严格为：
  ```ts
  {
    command: kaiwuExecutable,
    args: ['mcp'],
    cwd: repoRoot,
    env: {
      KAIWU_REPO_ROOT: repoRoot,
      KAIWU_TEMPLATES_ROOT: path.join(repoRoot, 'apps', 'workbench', 'templates', 'v34'),
      ...(chrome ? { PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: chrome } : {}),
    },
  }
  ```
  **彻底移除 `TSX_DISABLE_CACHE: '1'`！**
- 保持原子写入、`.bak-<timestamp>` 备份、保留其他 MCP server（`solidworks-automation`、`gezhi-mcp`、`nx-mcp`）与 TOML 注释/多行字符串完好无损。

### 4.5 门禁测试全面对接原生 Rust
1. `tests/v36-mcp-sync-sandbox.ts`：
   - 更新 `checkHostSync` 断言：`entry.command` 为原生 `rust/bin/kaiwu(.exe)`、`entry.args` 为 `['mcp']`、`entry.env` 不含 `TSX_DISABLE_CACHE`、保留 `KAIWU_REPO_ROOT` 与 `KAIWU_TEMPLATES_ROOT`（在沙箱中传入 `allowMissingBinary: true` 或校验当二进制存在时的完整链路，同时增加 1 条负测试断言缺失二进制时报错而非静默回退 Node！）。
2. `tests/verify_v36_mcp_gate.ts`：
   - 支持环境变量 `KAIWU_MCP_RUNTIME`（默认 `'rust'`；传 `'ts'` 可对照旧版 TS）；
   - 当为 `'rust'` 时，直接用 `StdioClientTransport({ command: rustBinPath, args: ['mcp', '--standalone'], ... })`（若 `rustBinPath` 缺失立即明确报错，绝不静默回退！），并透传临时沙箱 `KAIWU_DATA_DIR` 以免污染主仓 `.kaiwu-data`！
3. `tests/verify_v36_wave34_gate.ts`：
   - 检查是否硬编码了旧启动方式；如支持环境变量或需增加原生 Rust 工作台实测入口，确保不破坏既有 `verify:gate:w34` 逻辑且兼容原生 Rust 服务端验证。

- **契约冲突熔断条款**：若阅读 `tests/verify_v36_mcp_gate.ts` 发现某条断言强依赖 TS 内部模块无法在纯 Rust 模式下直接通过，立刻 `ask` Master 说明具体行号，严禁悄悄删弱任何门禁断言！

## 5. 逐步施工步骤
1. 通读白名单内全部现有文件，核清每条现有断言。
2. 编写 `scripts/build-rust-bin.mjs` 与 `scripts/run-rust-workbench.mjs`，更新 `package.json`。
3. 更新 `scripts/sync-host-integrations.ts`、`tests/v36-mcp-sync-sandbox.ts`、`tests/verify_v36_mcp_gate.ts`（及按需兼容 `tests/verify_v36_wave34_gate.ts`）。
4. 在本分支运行轻量自检（语法检查 + `checkHostSync` 沙箱单测 + `pnpm typecheck` 核验无 TS 编译错误）。

## 6. 边界条件与严禁事项（Don'ts）
- 严禁修改 `rust/**`（本分支只负责脚本、配置与测试切换，不编译完整 `kaiwu-cli`，等 QA 合入 `rs3-01` 后统一编 Release 实测）。
- 严禁放宽 `verify_v36_mcp_gate.ts` 中任何一条安全/验签/截图/工具发现断言。
- 严禁静默降级回 Node/tsx！
- 严禁实际改写用户本机 `~/.gemini/config/mcp_config.json` 或 `~/.codex/config.toml`（本分支只跑临时沙箱测试，真实本机宿主同步留给 Master/QA 终局合入后执行）。

## 7. 轻量自检指令（≤ 60 秒）
```powershell
node --check scripts/build-rust-bin.mjs
node --check scripts/run-rust-workbench.mjs
pnpm exec tsc --noEmit scripts/sync-host-integrations.ts --target es2022 --module nodenext --moduleResolution nodenext --skipLibCheck
pnpm exec tsx -e "import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import path from 'node:path'; import { checkHostSync, checkVersionSandbox } from './tests/v36-mcp-sync-sandbox.ts'; const d = mkdtempSync(path.join(tmpdir(), 'kw-sync-')); try { await checkVersionSandbox(d); await checkHostSync(process.cwd(), d); console.log('SANDBOX_OK'); } finally { rmSync(d, { recursive: true, force: true }); }"
```
全部命令真实退出码均必须为 `0`。

## 8. 极简完工回执格式
白名单改动干净 `git commit` 后发送 `worker_done`（3~6 行中文摘要：提交 SHA、变更文件数、沙箱单测与无静默降级校验结论）。
