# SPEC_VERIFY_GATE · Wave 1 Rust 基石层专职批评与三层验收蓝图（`qa-v36-rust-foundation`）

## 1. 批评官铁律与执行边界
- **身份**：专职批评家 + 流水线实测验收官（`qa-v36-rust-foundation`），**只批评 + 只实测 + 不替施工分支包办大段代码**（仅极微小 1~2 行显而易见拼写/import 偏差可酌情记录后决策；逻辑缺陷、假实现、越界改动一律发 `REJECT`）。
- **共享构建缓存与适度并发**（所有 Cargo 命令强制生效）：
  ```powershell
  $env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"
  $env:CARGO_BUILD_JOBS = "4"
  ```
- **长日志截断控上下文（≤ 100K）**：测试/构建输出重定向到 `$env:TEMP\qa-rs1-*.log`，仅读取退出码与最后 40 行或 `error`/`FAILED` 行。
- **做完就验（Rolling Merge）**：每收到 Master 推来 1 路完工分支，立刻执行白名单/红线检查 → `git merge --no-ff` → 铁面批评代码审计 → 该路 Tier 0 增量快检，立即回传 `PASS` 或 `REJECT`。

---

## 2. 铁面批评检查清单（命中任意 1 条即 `REJECT`）
1. **白名单零越界**：`git diff --name-only main..<branch>` 中严禁出现任何黑名单文件（`rust/Cargo.toml`、`packages/**`、`apps/**`、`package.json`、任意 `template.html`/`contract.json`/`witness.json`）。
2. **真密码学验签核查（重点盯 `rs1-01`）**：
   - 检查 `signing.rs` 是否真实调用 `ed25519_dalek::VerifyingKey::verify_strict` 或 `verify` 对 **71 字节 `payload_hash` ASCII 字符串** 验签，严禁跳过验签或静默跳过 Trust Root 缺失；
   - 检查 `hash.rs` 是否真实实现 UTF-16 排序与 JS 兼容数字序列化（无 `1.0` 误序列化）；
   - 检查 `semantics.rs` 是否完整覆盖 8 桶 + `L0-L5` 连续性 + 裸名正则。
3. **静态资产与安全防线核查（重点盯 `rs1-02`）**：
   - 检查 `rust/assets/registry-catalog.json` 中 `componentCount == 51`、`recipeCount == 2`、`shellStyleCount == 32`，且 `pnpm exec tsx scripts/export-rust-catalog.ts --check` exit 0；
   - 检查 `kaiwu-fonts` 路径穿越防护（canonicalize 后前缀校验）；
   - 检查 `kaiwu-preview` 生成的脚本中 **零 `postMessage(..., '*')`** 且包含 `kaiwu-3.6` 协议与 `window.origin === 'null'` 握手逻辑。
4. **零占位符 / 零静默吞错 / 零 `todo!()` / 零 `unimplemented!()`**。

---

## 3. Tier 0（随到随检 · 每路合入后 ≤ 60 秒）

| 施工分支 | Tier 0 命令（均需真实退出码 `0`） |
| :--- | :--- |
| `rs1-01-contracts-crypto` | `cargo test --manifest-path rust/Cargo.toml -p kaiwu-contracts`（核验 32/32 语义 100/100 + 64/64 真实 Ed25519 证物验签 + 篡改负测试全绿） |
| `rs1-02-catalog-fonts` | `pnpm exec tsx scripts/export-rust-catalog.ts --check` + `cargo test --manifest-path rust/Cargo.toml -p kaiwu-fonts -p kaiwu-preview` |

---

## 4. Tier 1（终局跨模块快联调 · 仅两路均 `PASS` 后跑 1 次，目标 ≤ 3 分钟）
1. **T1-R101 红线零污染**：确认 `git diff --name-only main..HEAD -- apps/workbench/templates/ packages/ apps/workbench/server/ apps/workbench/src/` 输出为空。
2. **T1-R102 全 Workspace Rust 测试 + Clippy 零警告检查**：
   ```powershell
   $env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"
   $env:CARGO_BUILD_JOBS = "4"
   cargo test --manifest-path rust/Cargo.toml --workspace
   ```
   真实退出码必须为 `0`。
3. **T1-R103 跨模块资产互读验真**：确认 `kaiwu-contracts` 的 `RegistryCatalogSnapshot` 结构能反序列化 `rust/assets/registry-catalog.json` 且计数严格为 `51 / 2 / 32`（可在 `cargo test` 输出或最小验证测试中核实）。
4. **T1-R104 既有 TS 19/19 架构守卫零回退**：
   ```powershell
   pnpm check:arch
   ```
   真实退出码必须为 `0`（19/19 PASS，`All 32 v36-dual flagships scored 100/100`）。

---

## 5. Tier 2（默认跳过）
全仓 TS Playwright/MCP 回归与 Release 编译留待 Wave 3 总装封板阶段执行，本波默认跳过。

---

## 6. 严格二元裁决回执格式
- 单分支通过：
  `[VERDICT: PASS | <branch> | merge=<short_sha> | Tier0 exit=0]` + 3~4 行核查摘要（含关键实测数字）。
- 单分支打回：
  `[VERDICT: REJECT | <branch>]` + 逐条批评清单（`文件:行号 | 违背 Spec 条款 | 失败命令/实测报错 | 明确整改要求`）。
- 终局放行：
  `[VERDICT: ALL PASS | qa-v36-rust-foundation | HEAD=<short_sha>]` + 两路合入 SHA + T1-R101..R104 每条真实退出码与关键实测摘要。
