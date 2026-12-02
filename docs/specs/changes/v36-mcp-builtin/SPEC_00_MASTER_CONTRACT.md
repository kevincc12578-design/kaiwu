# SPEC_00_MASTER_CONTRACT — 开物 v3.6 MCP 全面升级、仓内内置 Skill 与版本自动同步基建

> **变更 ID**：`v36-mcp-builtin`  
> **状态**：Done（已合入 `master@7456b4e`，9/9 门禁全绿与本机宿主同步完成，于 2026-12-02 归档）  
> **目标仓**：`D:\orca库\开物v3.6`（当前版本 `3.6.0-phase2`）

---

## 0. 核心目标与工程红线

1. **仓内单源、随版本自动演进**：将 `kaiwu-workbench` Skill 与本机 AI 宿主（Antigravity + Codex CLI）MCP 注册机制彻底内置到 `D:\orca库\开物v3.6` 仓库内，并建立 `pnpm bump:version` + `pnpm sync:integrations` + `pnpm check:arch` 版本同步硬门禁——**未来每次开物升级新版本，全仓 16 个包、MCP 工具面、内置 Skill 与本机宿主配置强制同频同步，零掉队漂移**。
2. **MCP 工具面全量对齐 v3.6 Phase 2 能力**：将 `@kaiwu/mcp-server` 从 v3.5 时代的 6 工具升级为 **10 个强类型 v3.6 工具**，彻底补齐 32 套旗舰模板单源读取、作用域 CSS 补丁 + 锁区漂移阻断 + 3 轮/同签名 2 轮熔断器、5 态视觉截图与签收（Tier 0 重裁）、离线 Ed25519 Witness 验签与项目深度巡检。
3. **绝对红线**：
   - 三处只读历史旧仓（v3.3、v3.5、Scrolltide）零改动；
   - 两份原始旗舰基准 `template.html`（Veltrix & Talmo）零改动；
   - **向后兼容**：原有 6 个 MCP 工具的名称、核心入参、出参结构保持 100% 兼容，确保 `verify:gate:w12`（含 `VG-36-14`）、`verify:gate:w34`、`verify:gate` 全部 0 回归；
   - **宿主同步安全**：`scripts/sync-host-integrations.ts` 修改本机 `mcp_config.json` 或 `config.toml` 前必须自动生成时间戳备份，仅无损 upsert `kaiwu-mcp` 条目，**严禁损坏或覆盖任何其他既有 MCP（如 `solidworks-automation`、`supplier-lib`、`gezhi-mcp`、`nx-mcp`、`autoform-control`、`antd` 等）或注释/hooks**；自动化测试期间只能运行于临时沙箱目录，绝不直接改写用户真实 `$HOME` 配置文件（真实同步由 Master 合入 `master` 后显式执行）。

---

## 1. 冻结契约：10 个标准化 v3.6 MCP 工具清单（`packages/mcp-server`）

| 序号 | 工具名 | 性质 | 关键入参 / 出参契约 |
| --- | --- | --- | --- |
| 1 | `kaiwu_registry_search` | 只读（保持兼容） | `{ category?, spatialTier?, query? }` → `{ components (20枚), recipes (2套) }` |
| 2 | `kaiwu_templates_list` | **新增 · 只读** | `{ format?: 'legacy-html' \| 'v36-dual', tier?, primaryBranch?, query? }` → `{ version, totalCount, templates: TemplateManifestEntry[] }`（单源读 `apps/workbench/templates/v34/manifest.json`） |
| 3 | `kaiwu_project_inspect` | **新增 · 只读** | `{ projectId }` → `{ version, source: 'stored' \| 'template', projectId, revision, format, title, primaryBranch, activeDomains, lockedEuIds, euCount, openAssumptionsCount, contentDigest?, latestWitness, witnessVerifiedOffline, permissions, capabilities }` |
| 4 | `kaiwu_contract_lift` | 保持兼容 | `{ manifest, draftContract }` → `{ contract, coverage, activatedRuleIds, obligationsMissing }` |
| 5 | `kaiwu_contract_patch` | **升级** | `ChangeInputEUSchema`（含 `stylePatches`）→ `SparseDeltaLedgerSchema` 扩展可选字段 `{ nextRevision, scopedPatchDigest?, lockedGeometryVerified?, circuitBreaker? }`。打通 AST CSS 审计 + `.scoped-css` 持久化 + 针对存在锁区的 `v36-dual`/已验项目执行锁区几何漂移检测与 3 轮/同签名 2 轮熔断器；支持自动挂载 32 套内置模板 |
| 6 | `kaiwu_artifact_export` | **升级** | `{ projectId?, componentId?, paramOverrides?, target: 'react-source' \| 'single-file-html', renderMode?: 'csr' \| 'prerender', fontMode?: 'inline' \| 'link' \| 'none' }` → `{ target, files, artifactHash }`。支持 `mcp-store` 项目、32 套内置模板（`v36-dual` 与 `legacy-html`）及 20 枚单组件 |
| 7 | `kaiwu_verify_run` | **升级** | `projectId` 形态新增可选 `shotsDir?: string`；本地 `{ contract, artifactDir, ... }` 形态新增可选 `shotsDir?: string`。支持直接验证 32 套内置模板、`mcp-store` 项目（含其持久化的 `scopedPatchCss`）与本地目录；所有临时目录退出 100% 清理 |
| 8 | `kaiwu_witness_verify` | **新增 · 只读** | 二选一输入：`{ bundlePath }`（离线 JSON 文件路径）或 `{ witness, contract, observation?, artifactHash?, expectedPolicyId? }` → `{ ok, trustRootKeyId, witnessId, admission, permissions, errors }` |
| 9 | `kaiwu_assumptions_manage` | **升级** | `{ projectId, expectedRevision, action: 'confirm' \| 'confirm_all' \| 'reset', assumptionId? }` → `{ assumptions, admission, witness }`（支持内置模板自动挂载 + Tier 0 `<50ms` 重裁） |
| 10 | `kaiwu_visual_review_signoff` | **新增** | `{ projectId, reviewer, decision: 'approved' \| 'rejected', notes?, shotsChecked: string[] }` → `{ visualReview, admission, witness, witnessVerifiedOffline, permissions }`（校验与最新已验 Witness 的 `artifactHash` & `visualContractHash` 强绑定后落盘并触发 Tier 0 重裁） |

> **MCP 工具集合常量导出**：`packages/mcp-server/src/index.ts` 导出 `KAIWU_MCP_TOOL_NAMES: readonly string[]`（包含上述精确 10 个工具名，按字典序排列），供 `scripts/check-architecture.ts` 与单测直接消费校验。

---

## 2. 冻结契约：仓内内置 Skill、版本升级器与宿主同步器

### 2.1 内置 Skill 真源目录（`skills/kaiwu-workbench/`）
- `skills/kaiwu-workbench/SKILL.md`：
  - Frontmatter `name: kaiwu-workbench`，描述全面更新为 **开物 v3.6**（`4360/4361`、32 套模板、20 枚组件、双 `v36-dual` 旗舰 Veltrix & Talmo、10 个 `kaiwu-mcp` 工具）；
  - 正文顶部必须包含精确版本锚点：`<!-- kaiwu-version: 3.6.0-phase2 -->`（`bump-version.ts` 与 `check-architecture.ts` 机判唯一锚点！）；
- `skills/kaiwu-workbench/references/spatial-flagship-sop.md`：升级为 v3.6 标准（单 WebGL2 预算分级 `shader_single_pass` / `instanced_mesh` + Exact-Glyph-Rect `<= 0.05px` + `@kaiwu/theme-engine`/`@kaiwu/layout-engine` 零特判复用 + `4360/4361`）；
- `skills/kaiwu-workbench/references/cli-and-rules.md`：升级为 v3.6 速查（5 域 20 条规则 + 10 个 `kaiwu-mcp` 工具表 + `pnpm bump:version` / `pnpm sync:integrations` 命令 + 保留只读 v3.4/v3.5 参考仓库说明）。

### 2.2 版本同步器（`scripts/bump-version.ts`）
- CLI 契约：
  - `pnpm bump:version --check`：校验根 `package.json`、全部 workspace 包 `package.json`（含 `apps/*`、`packages/*`、`packages/domains/*`）、`packages/core-contracts/src/protocol.ts` 的 `KAIWU_VERSION`、以及 `skills/kaiwu-workbench/SKILL.md` 中的 `<!-- kaiwu-version: ... -->` **全部严格一致**，任一漂移非 0 退出并列出具体失配文件；
  - `pnpm bump:version <version>`（如 `3.6.0-phase2` 或 `3.6.0-phase3`）：原子更新上述全部位置至目标版本串；若附加 `--sync`，随后自动调用 `sync-host-integrations.ts` 刷新本机宿主配置。

### 2.3 宿主集成一键同步器（`scripts/sync-host-integrations.ts`）
- 导出可单测纯函数与 CLI 入口：
  - 支持参数：`--check`（只读校验宿主是否与当前仓最新同步，不同步则退出 1）、`--dry-run`（输出变更计划但不落盘）、`--antigravity-mcp <path>`（默认 `C:\Users\admin\.gemini\config\mcp_config.json`）、`--codex-config <path>`（默认 `C:\Users\admin\.codex\config.toml`）、`--skills-dir <path>`（默认 `C:\Users\admin\.gemini\config\skills\kaiwu-workbench`）；
- **Antigravity MCP 条目格式**（写入 `mcpServers["kaiwu-mcp"]`）：
  ```json
  {
    "command": "<process.execPath 或 node.exe>",
    "args": ["<repoRoot>\\packages\\mcp-server\\src\\cli.ts", "mcp"],
    "cwd": "<repoRoot>",
    "env": {
      "KAIWU_REPO_ROOT": "<repoRoot>",
      "KAIWU_TEMPLATES_ROOT": "<repoRoot>\\apps\\workbench\\templates\\v34",
      "TSX_DISABLE_CACHE": "1",
      "PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH": "<自动探测本机 Chrome 路径>"
    }
  }
  ```
- **Codex CLI MCP 条目格式**（无损 upsert 至 `[mcp_servers.kaiwu-mcp]` 与 `[mcp_servers.kaiwu-mcp.env]`）：
  ```toml
  [mcp_servers.kaiwu-mcp]
  command = '<node.exe>'
  args = ['<repoRoot>\packages\mcp-server\src\cli.ts', 'mcp']
  cwd = '<repoRoot>'
  startup_timeout_sec = 30.0
  tool_timeout_sec = 300.0

  [mcp_servers.kaiwu-mcp.env]
  KAIWU_REPO_ROOT = '<repoRoot>'
  KAIWU_TEMPLATES_ROOT = '<repoRoot>\apps\workbench\templates\v34'
  TSX_DISABLE_CACHE = "1"
  PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH = '<chrome.exe>'
  ```
  **TOML 无损更新纪律**：若已存在 `[mcp_servers.kaiwu-mcp]` 与 `[mcp_servers.kaiwu-mcp.env]` 节，仅替换这两个节到下一个 `[...]` 节之间的内容；若不存在，将其插入到末尾（前后补空行）。写前必建 `.bak-YYYYMMDDHHMMSS` 备份（仅当内容确实有变化时才写盘与备份，确保幂等！）。
- **Skill 同步纪律**：对比 `skills/kaiwu-workbench/` 下所有文件的 SHA-256 与目标目录，按相对路径递归同步并清理目标目录中不再存在于真源的过期文件（`--check` 模式仅比对不写盘）。

---

## 3. 100% 物理互斥分工（1 管控 + 2 施工 = 3 可视化分支）

| 分支名 | 代理 / 模型 | 独占写白名单（0 文件交叉） | 交付范围 |
| --- | --- | --- | --- |
| `ctrl-v36-mcp-sync` | Antigravity | 集成胶水 + 根 `package.json` + 执行 `bump:version 3.6.0-phase2` 对齐旧子包版本号 | 并发派发 2 路、审查合入、全量回归与新增 MCP 门禁验真 |
| `mcp-01-server-tools` | Codex (`gpt-6.2-sol max`) | `packages/mcp-server/**` | 升级 `@kaiwu/mcp-server` 6→10 全功能 v3.6 工具、模板读取、作用域补丁/锁区漂移/熔断、视觉签收、离线验签与全套单测 |
| `mcp-02-builtin-sync` | Codex (`gpt-6.2-sol max`) | `skills/**`、`scripts/**`、`tests/**` | 仓内 `skills/kaiwu-workbench/` 真源、`bump-version.ts`、`sync-host-integrations.ts`、`check-architecture.ts` 版本守卫、`tests/verify_v36_mcp_gate.ts` |
