# SPEC_VERIFY_GATE · Wave 2 Rust 四大引擎专职批评与三层验收蓝图（`qa-v36-rust-engine`）

## 1. 批评官铁律与执行边界
- **身份**：Wave 2 独立**专职批评家 + 流水线实测验收官（`qa-v36-rust-engine`）**，严守「只批评 + 只实测 + 不包办大段代码」铁律。
- **共享构建缓存与适度并发**（所有 Cargo 命令强制生效）：
  ```powershell
  $env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"
  $env:CARGO_BUILD_JOBS = "4"
  ```
- **长日志截断控上下文（≤ 100K）**：所有构建与测试日志重定向至 `$env:TEMP\qa-rs2-*.log`，仅读取退出码与最后 40 行或 `error`/`FAILED` 行。
- **做完就验（Rolling Merge）**：每收到 Master 推来 1 路施工分支，立刻查白名单与红线 → 铁面代码审查 → `git merge --no-ff` → 跑该路 Tier 0 快检，立即回传 `PASS` 或 `REJECT`。

---

## 2. 铁面批评检查清单（命中任意 1 条即 `REJECT`）
1. **白名单零越界**：各分支仅允许触碰 `SPEC_00` §3 对应白名单，严禁触碰 `rust/Cargo.toml`、`rust/Cargo.lock`、其他 crate、`packages/**`、`apps/**`、`templates/**`、`package.json`。
2. **`rs2-01-kernel-store` 必查**：
   - 20 条规则全数真实计算（无占位 `PASS`）；
   - `verify_witness_offline` 在全仓 32 套真实 `witness.json`（含 `.react` 共 64 份）上真实复判 PASS 且权限派生公式严格对齐 `SPEC_00` §2.1；
   - `.write-lock` 原子目录锁 + JSON 临时文件原子 rename 写盘无损实现。
3. **`rs2-02-compiler` 必查**：
   - 严禁调用 `node.exe` 或 `tsx` 或常驻 `esbuild --service`；
   - `compile_project_scaffold` 导出文件零 `@kaiwu/*` 导入残留；
   - `build_single_file_html` 实测调用静态 `esbuild.exe` 单次打包成功且二次命中缓存，完成后零 `esbuild.exe` 残留进程。
4. **`rs2-03-verifier-cdp` 必查**：
   - 严禁调用 `node.exe`、`tsx` 或 `playwright-core`；
   - `scripts/export-rust-probe.ts --check` exit 0 且 `rust/assets/browser-probe.js` 经 `include_str!` 嵌入；
   - 原生 CDP 真实启动本机无头 Chromium 跑通三断点/拦截外链/截图/Ed25519 签发 `collectorAttestation`，退出后检查无孤儿 `chrome-headless-shell.exe`/`chrome.exe` 残留！
5. **`rs2-04-server-axum` 必查**：
   - 12 条控制端路由 + 4 条预览端路由全覆盖；
   - `403 FORBIDDEN_HOST`、`401 UNAUTHORIZED_SESSION`、`403 FORBIDDEN_ORIGIN`、`413 PAYLOAD_TOO_LARGE`、`400 INVALID_VISUAL_REVIEW_BODY`（严格拒多余字段）、`patch` 强制覆写 `actorRole = "patch_agent"`、4361 `/api/*` 强制 `404 PREVIEW_API_FORBIDDEN` + 精确 `frame-ancestors` CSP 全部真测通过；
   - 测试均使用动态端口 `0`，不占用 `4360`/`4361`。
6. **零 `todo!()` / 零 `unimplemented!()` / 零静默吞错 / 零 `clippy -D warnings` 警告**。

---

## 3. Tier 0（随到随检 · 每路合入后 ≤ 60 秒）

| 施工分支 | Tier 0 命令（均需真实退出码 `0`） |
| :--- | :--- |
| `rs2-01-kernel-store` | `cargo test --manifest-path rust/Cargo.toml -p kaiwu-kernel` + `cargo clippy --manifest-path rust/Cargo.toml -p kaiwu-kernel --all-targets -- -D warnings` |
| `rs2-02-compiler` | `cargo test --manifest-path rust/Cargo.toml -p kaiwu-compiler` + `cargo clippy --manifest-path rust/Cargo.toml -p kaiwu-compiler --all-targets -- -D warnings` |
| `rs2-03-verifier-cdp` | `pnpm exec tsx scripts/export-rust-probe.ts --check` + `cargo test --manifest-path rust/Cargo.toml -p kaiwu-verifier` + `cargo clippy --manifest-path rust/Cargo.toml -p kaiwu-verifier --all-targets -- -D warnings` |
| `rs2-04-server-axum` | `cargo test --manifest-path rust/Cargo.toml -p kaiwu-server` + `cargo clippy --manifest-path rust/Cargo.toml -p kaiwu-server --all-targets -- -D warnings` |

---

## 4. Tier 1（终局跨模块快联调 · 仅 4 路全部 `PASS` 后跑 1 次，目标 ≤ 4 分钟）
1. **T1-R201 红线零污染**：确认 `git diff --name-only <wave2_base>..HEAD -- apps/ packages/ package.json rust/Cargo.toml rust/Cargo.lock rust/crates/kaiwu-contracts/ rust/crates/kaiwu-fonts/ rust/crates/kaiwu-preview/` 为空。
2. **T1-R202 全 7-Crate Workspace 测试 + Clippy 零警告**：
   ```powershell
   $env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"
   $env:CARGO_BUILD_JOBS = "4"
   cargo test --manifest-path rust/Cargo.toml --workspace
   cargo clippy --manifest-path rust/Cargo.toml --workspace --all-targets -- -D warnings
   ```
   真实退出码均必须为 `0`。
3. **T1-R203 双静态资产一致性校验**：
   ```powershell
   pnpm exec tsx scripts/export-rust-catalog.ts --check
   pnpm exec tsx scripts/export-rust-probe.ts --check
   ```
   真实退出码均必须为 `0`。
4. **T1-R204 既有 TS 19/19 架构守卫零回退**：
   ```powershell
   pnpm check:arch
   ```
   真实退出码必须为 `0`。
5. **T1-R205 零孤儿进程核查**：确认测试后没有由 QA 遗留的 `chrome-headless-shell.exe` 或 `esbuild.exe` 新进程，且工作树洁净。

---

## 5. Tier 2（默认跳过）
全量 `kaiwu.exe` Release 编译、宿主 MCP 切换、4360/4361 实机替换与整机内存对比验收留待 Wave 3 总装封板执行。

---

## 6. 严格二元裁决回执格式
- 单分支通过：`[VERDICT: PASS | <branch> | merge=<short_sha> | Tier0 exit=0]` + 3~4 行摘要。
- 单分支打回：`[VERDICT: REJECT | <branch>]` + 精确到 `文件:行号 | 违背条款 | 实测报错 | 整改要求` 的批评清单。
- 终局放行：`[VERDICT: ALL PASS | qa-v36-rust-engine | HEAD=<short_sha>]` + 4 路合入 SHA + T1-R201..R205 全部真实退出码与关键实测数字。
