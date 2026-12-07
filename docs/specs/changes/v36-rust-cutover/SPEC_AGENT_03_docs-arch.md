# SPEC_AGENT_03 · Rust 架构守卫升级、版本一致性纳入与文档/Skill 同步（`rs3-03-docs-arch`）

## 1. 任务唯一目标
将原生 Rust 8-Crate Workspace 纳入开物 v3.6 的工程架构守卫、版本一致性体系与官方 Skill/README 文档，确保 `pnpm check:arch` 全部绿灯且不破坏任何既有沙箱测试。

## 2. 文件边界
- **必读上下文（只读参考源）**：
  - `docs/specs/changes/v36-rust-cutover/SPEC_00_MASTER_CONTRACT.md`
  - `scripts/check-architecture.ts`
  - `scripts/bump-version.ts`
  - `tests/v36-mcp-sync-sandbox.ts`（重点看 L20-L57 `checkVersionSandbox` 断言！）
  - `README.md`
  - `skills/kaiwu-workbench/SKILL.md`
  - `skills/kaiwu-workbench/references/cli-and-rules.md`
  - `rust/Cargo.toml`
- **独占白名单（仅允许修改）**：
  - `README.md`
  - `skills/kaiwu-workbench/SKILL.md`
  - `skills/kaiwu-workbench/references/cli-and-rules.md`
  - `scripts/check-architecture.ts`
  - `scripts/bump-version.ts`
- **严禁触碰黑名单**：
  - `rust/**`、`package.json`、`scripts/sync-host-integrations.ts`、`tests/**`、`packages/**`、`apps/**`。

## 3. 现状与精确代码锚点
- `scripts/bump-version.ts:L18-L30` 的 `workspacePackageFiles(repoRoot)` 目前收集 `package.json`、各子包 `package.json`、`packages/core-contracts/src/protocol.ts`、`skills/kaiwu-workbench/SKILL.md`（全仓 18 处，均为 `3.6.0-phase3`）。
- **关键兼容约束（防踩坑！）**：`tests/v36-mcp-sync-sandbox.ts:L20-L57` 在临时沙箱目录运行 `checkVersionSandbox`，沙箱内**不包含** `rust/Cargo.toml` 与 `rust/crates/kaiwu-contracts/src/protocol.ts`，且断言 `first.versions.length === initial.size`！因此 `bump-version.ts` 必须在检测到 `rust/Cargo.toml` / `rust/crates/kaiwu-contracts/src/protocol.ts` **实际存在于 `repoRoot`** 时才将其纳入版本列表与 bump 目标（在真实仓库将自动纳入为 20 处并保持全部 `3.6.0-phase3` 一致；在无 `rust/` 的旧沙箱中保持原数量完全不破坏测试！）。
- `skills/kaiwu-workbench/SKILL.md` 必须保留顶部 YAML frontmatter + `<!-- kaiwu-version: 3.6.0-phase3 -->` 以及 `4360`、`4361`、`kaiwu-mcp` 关键词（供 `checkVersionAndBuiltinSkill` 校验）。

## 4. 精确改动契约（零省略）
1. **`scripts/bump-version.ts`**：
   - 在 `workspacePackageFiles(repoRoot)` 中按存在性动态追加：
     - 若 `rust/Cargo.toml` 存在 → 追加 `'rust/Cargo.toml'`，匹配 `[workspace.package]` 下的 `version = "..."`（精确替换不破坏其他 TOML 字段）；
     - 若 `rust/crates/kaiwu-contracts/src/protocol.ts` 对应路径——注意实际是 **`rust/crates/kaiwu-contracts/src/protocol.rs`**！若存在则追加 `'rust/crates/kaiwu-contracts/src/protocol.rs'`，匹配 `pub const KAIWU_VERSION: &str = "...";`！
   - 确保 `checkVersionConsistency(repoRoot)` 与 `bumpRepoVersion(repoRoot, target)` 均支持这两处 Rust 文件，同时 `checkVersionSandbox` 100% 通过！
2. **`scripts/check-architecture.ts`**：
   - 保留既有全部 19 条守卫零弱化；
   - 新增 1 项 Rust 原生资产守卫 `checkRustWorkspaceAndAssets()`：
     - 检查 `rust/Cargo.toml` 声明全部 8 个 crate 且目录存在；
     - 检查 `rust/assets/registry-catalog.json` 存在且 `componentCount === 51 && recipeCount === 2 && shellStyleCount === 32`；
     - 检查 `rust/assets/browser-probe.js` 存在且非空；
     - 打印 `[PASS] Rust 8-crate workspace and static assets (51 components, 32 shells, probe) verified`。
3. **`README.md`、`skills/kaiwu-workbench/SKILL.md`、`skills/kaiwu-workbench/references/cli-and-rules.md`**：
   - 清晰补充 **原生 Rust 引擎架构** 说明：8-Crate Workspace（`kaiwu-contracts` / `kaiwu-fonts` / `kaiwu-preview` / `kaiwu-kernel` / `kaiwu-compiler` / `kaiwu-verifier` / `kaiwu-server` / `kaiwu-cli`）、单二进制 `rust/bin/kaiwu.exe`、单实例共享 Daemon 多路复用（消灭 Node/tsx/esbuild 虚拟内存膨胀）、原生 CDP 隔离浏览器证伪器、常用命令（`pnpm build:rust`、`pnpm workbench`、`pnpm test:rust`、`kaiwu mcp`、`kaiwu daemon`、`kaiwu audit-semantics`）；
   - 严守版本号 `3.6.0-phase3` 及 `<!-- kaiwu-version: 3.6.0-phase3 -->`、51 枚活体组件、32/32 `v36-dual`、`4360`/`4361`/`kaiwu-mcp` 等全部契约锚点。

## 5. 逐步施工步骤
1. 通读 5 个白名单文件及 `tests/v36-mcp-sync-sandbox.ts`。
2. 升级 `scripts/bump-version.ts` 与 `scripts/check-architecture.ts`。
3. 更新 `README.md`、`skills/kaiwu-workbench/SKILL.md`、`skills/kaiwu-workbench/references/cli-and-rules.md`。
4. 执行轻量自检确认 `pnpm check:arch` 与 `checkVersionSandbox` 全部通过。

## 6. 边界条件与严禁事项（Don'ts）
- 严禁修改 `rust/**`、`package.json`、`tests/**`、`packages/**`、`apps/**`。
- 严禁删除或放宽 `check-architecture.ts` 中任何已有守卫。

## 7. 轻量自检指令（≤ 60 秒）
```powershell
pnpm check:arch
pnpm exec tsx -e "import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import path from 'node:path'; import { checkVersionSandbox } from './tests/v36-mcp-sync-sandbox.ts'; const d = mkdtempSync(path.join(tmpdir(), 'kw-ver-')); try { await checkVersionSandbox(d); console.log('VER_SANDBOX_OK'); } finally { rmSync(d, { recursive: true, force: true }); }"
```
两条命令真实退出码均必须为 `0`。

## 8. 极简完工回执格式
白名单改动干净 `git commit` 后发送 `worker_done`（3~6 行中文摘要：提交 SHA、变更文件数、`pnpm check:arch` 通过条数与版本标记一致性结论）。
