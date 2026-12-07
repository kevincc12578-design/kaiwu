# SPEC_VERIFY_GATE · Wave 3 终局总装、全面切换与实机内存对比专职验收蓝图（`qa-v36-rust-cutover`）

## 1. 批评官铁律与执行边界
- **身份**：Wave 3 终局独立**专职批评家 + 实机封板验收官（`qa-v36-rust-cutover`）**，严守「只批评 + 只实测 + 不包办大段代码」铁律。
- **共享构建缓存与适度并发**（所有 Cargo 命令强制生效）：
  ```powershell
  $env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"
  $env:CARGO_BUILD_JOBS = "4"
  ```
- **长日志截断控上下文（≤ 100K）**：所有构建与测试日志重定向至 `$env:TEMP\qa-rs3-*.log`，仅读取退出码与最后 40 行或 `error`/`FAILED` 行。
- **做完就验（Rolling Merge）**：每收到 Master 推来 1 路施工分支，立刻查白名单/红线 → 铁面批评 → `git merge --no-ff` → 跑该路 Tier 0 快检，立即回传 `PASS` 或 `REJECT`。

---

## 2. 铁面批评检查清单（命中任意 1 条即 `REJECT`）
1. **白名单零越界**：严格核对 3 路分支仅修改 `SPEC_00` §3 各自独占白名单，零触碰 `rust/Cargo.toml`、`rust/Cargo.lock`、前 7 个 crate、`packages/**`、`apps/**`、`templates/**`。
2. **禁止静默降级铁律核查**：
   - 检查 `scripts/run-rust-workbench.mjs`、`scripts/sync-host-integrations.ts`、`tests/verify_v36_mcp_gate.ts`：当 `rust/bin/kaiwu.exe` 缺失时必须明确报错退出，**绝不允许静默回退到 Node `tsx`！**
3. **`rs3-01-cli-mcp-daemon` 必查**：
   - `mcp.rs` 严禁向 `stdout` 打印日志；10 工具精确名称与全部可发现 `inputSchema.properties` 齐全且无 `nextCursor`；
   - `daemon.rs` 极薄代理模式确认不会初始化 `CatalogLoader`/`TemplateLoader`/`FontRegistry`，共享同仓同版本单实例；
   - 测试与退出路径零后台 `kaiwu.exe daemon` 或 `chrome-headless-shell.exe` 残留。
4. **零 `todo!()` / 零 `unimplemented!()` / 零放宽断言 / 零 `clippy -D warnings` 警告**。

---

## 3. Tier 0（随到随检 · 每路合入后 ≤ 60 秒）

| 施工分支 | Tier 0 命令（均需真实退出码 `0`） |
| :--- | :--- |
| `rs3-01-cli-mcp-daemon` | `cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli` + `cargo clippy --manifest-path rust/Cargo.toml -p kaiwu-cli --all-targets -- -D warnings` |
| `rs3-02-cutover-scripts` | `node --check scripts/build-rust-bin.mjs` + `node --check scripts/run-rust-workbench.mjs` + `checkHostSync` & `checkVersionSandbox` 沙箱单测 |
| `rs3-03-docs-arch` | `pnpm check:arch` + `checkVersionSandbox` 沙箱单测 |

---

## 4. Tier 1 + 终局封板实机验收（3 路全 `PASS` 后跑 1 次，目标 ≤ 5 分钟）
1. **T1-R301 红线零污染**：确认 `git diff --name-only <wave3_base>..HEAD -- apps/ packages/ rust/Cargo.toml rust/Cargo.lock rust/crates/kaiwu-contracts/ rust/crates/kaiwu-fonts/ rust/crates/kaiwu-preview/ rust/crates/kaiwu-kernel/ rust/crates/kaiwu-compiler/ rust/crates/kaiwu-verifier/ rust/crates/kaiwu-server/` 为空。
2. **T1-R302 全 8-Crate Workspace 测试 + Clippy + Release 编译 `rust/bin/kaiwu.exe`**：
   ```powershell
   $env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"
   $env:CARGO_BUILD_JOBS = "4"
   cargo test --manifest-path rust/Cargo.toml --workspace
   cargo clippy --manifest-path rust/Cargo.toml --workspace --all-targets -- -D warnings
   pnpm build:rust
   ```
   确认 `rust/bin/kaiwu.exe` 成功生成且全部退出码 `0`。
3. **T1-R303 原生 Rust `kaiwu.exe` 跑通完整 `pnpm verify:gate:mcp`（8/8 门禁！）**：
   - 运行 `pnpm verify:gate:mcp`（默认 `KAIWU_MCP_RUNTIME=rust`，使用真实 `@modelcontextprotocol/sdk` 客户端直连原生 `rust/bin/kaiwu.exe` 完成 10 工具发现、51 组件/32 模板、Talmo inspect+witness 验签+篡改拒绝、Scoped CSS patch+locked-geometry、真实 Chromium 5 图视觉评审与签收、双产物导出与宿主同步沙箱！），真实退出码必须为 `0`！
4. **T1-R304 原生 Rust `kaiwu.exe workbench` 动态端口实机路由验收**：
   - 使用动态空闲端口（如 `4460`/`4461`，严禁抢占主仓 `4360`/`4361`）拉起 `rust/bin/kaiwu.exe workbench`，实测：
     - `GET /api/v1/health`：`version: "3.6.0-phase3"`, `registryCount: 51`, `registeredRules: 20`；
     - 从 `GET /` 提取 `kaiwu-session` token，鉴权 `GET /api/v1/projects`：`total=32, v36-dual=32, legacy-html=0`；
     - 预览端 `GET /preview/v34-defined-aurora` 与 `/preview/v34-amie-collab` 返回 HTTP `200` 且带 `X-Kaiwu-Artifact-Hash` / `X-Kaiwu-Revision` 与严格 CSP；
     - 验证完立刻关停临时进程！
5. **T1-R305 硬核实机内存压测对比（用户最核心诉求！）**：
   - 使用隔离临时 `KAIWU_DATA_DIR` 拉起 **1 个 `rust/bin/kaiwu.exe daemon` + 8 个并发 `rust/bin/kaiwu.exe mcp` 极薄代理**（每个代理真实完成一次 `initialize` + `kaiwu_templates_list` 调用并保持在线），实测全部 9 个 Rust 进程的 Windows `PrivatePageCount`（Commit MB）与 `WorkingSetSize`（WS MB）：
     - 断言总 Commit **严格 `< 120 MB`**（单代理 `< 15 MB`），远胜旧版 Node 8 实例 `~2,680 MB`；
   - 另测 1 个 `rust/bin/kaiwu.exe workbench` 常驻 Commit **严格 `< 60 MB`**（远胜旧版 `~430 MB`）；
   - 测完彻底终止所有测试进程并清理临时 `KAIWU_DATA_DIR`，核实零残留 `kaiwu.exe` / `chrome-headless-shell.exe` / `esbuild.exe`！
6. **T1-R306 既有架构守卫全绿**：
   - `pnpm check:arch`（20/20 PASS，含 Rust 8-Crate 与 20 处版本标记一致）+ `pnpm exec tsx scripts/export-rust-catalog.ts --check` + `pnpm exec tsx scripts/export-rust-probe.ts --check` 全部退出码 `0`。

---

## 5. 严格二元裁决回执格式
- 单分支通过：`[VERDICT: PASS | <branch> | merge=<short_sha> | Tier0 exit=0]` + 3~4 行摘要。
- 单分支打回：`[VERDICT: REJECT | <branch>]` + 精确批评清单。
- 终局放行：`[VERDICT: ALL PASS | qa-v36-rust-cutover | HEAD=<short_sha>]` + 3 路合入 SHA + T1-R301..R306 全部真实退出码与**实机内存实测对比数据（1 daemon + 8 mcp 总 Commit/WS MB、workbench Commit/WS MB）**。
