# SPEC_AGENT_02_builtin_sync — 仓内内置 Skill、版本升级器、宿主一键同步器与 MCP 端到端门禁

> **施工分支**：`mcp-02-builtin-sync`（并发两路之一）  
> **推荐代理**：Codex (`gpt-6.2-sol`, effort `max`)  
> **上位契约**：[SPEC_00_MASTER_CONTRACT.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-mcp-builtin/SPEC_00_MASTER_CONTRACT.md)  
> **验收清单**：[SPEC_VERIFY_GATE.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-mcp-builtin/SPEC_VERIFY_GATE.md)

---

## 1. 任务目标与背景

把开物 v3.6 的 Skill 文档、本机宿主（Antigravity + Codex CLI）MCP 注册与版本统一防漂移机制全部**内置到本仓库中**，使其成为项目的一等公民，以后每次版本演进只需一条命令就能让全仓 16 个包、内置 Skill 与本机宿主配置同频升级；并编写全链路真机 Stdio MCP 端到端门禁 `tests/verify_v36_mcp_gate.ts`。

## 2. 独占写白名单（越界 1 行即判违规）

- **允许新建与修改**：
  - `skills/**`（全新仓内内置技能目录）
  - `scripts/**`
  - `tests/**`
- **绝对禁止触碰**：
  - `packages/**`、`apps/**`、根 `package.json`、`pnpm-lock.yaml`
  - **用户真实 `$HOME` 目录下的任何文件**（如 `C:\Users\admin\.gemini\...`、`C:\Users\admin\.codex\...`——本分支只写脚本与沙箱测试，真实宿主同步由 Master 合入主线后显式运行！）
  - 任何只读历史旧仓

## 3. 详细技术规格（零省略）

### 3.1 新建仓内内置 Skill 真源：`skills/kaiwu-workbench/`

请先只读参考 `C:\Users\admin\.gemini\config\skills\kaiwu-workbench\` 现有三份文件，继承其工程铁律精华并全面升级为 **开物 v3.6**（严禁丢弃核心空间流体 SOP 和只读旧仓速查）：

1. **`skills/kaiwu-workbench/SKILL.md`**：
   - YAML frontmatter：
     ```yaml
     ---
     name: kaiwu-workbench
     description: >-
       开物 v3.6（Kaiwu Adaptive-EU Design Engine）标准使用指南、双旗舰双轨开发、10 工具 kaiwu-mcp 协同、
       20 枚活体组件原语与单 WebGL2 预算分级空间旗舰重构 SOP。
       当用户要求使用“开物”或“Kaiwu”解析/重构网页、打造空间叙事 3D/WebGL 官网旗舰、开发双轨 React+离线 HTML 工作台、
       应用 Exact-Glyph-Rect 零畸变数字滚轮、调用 kaiwu-mcp 工具或启动 v3.6 工作台（4360/4361）回检时，必须激活本技能。
     ---
     ```
   - 正文首行必须紧跟精确版本锚点：`<!-- kaiwu-version: 3.6.0-phase2 -->`（`bump-version.ts` 与 `check-architecture.ts` 机判锚点，格式不可破坏！）；
   - 完整呈现：
     - **仓库定位与代际分工表**：
       - **开物 v3.6（现行主力）**：`D:\orca库\开物v3.6`，控制域 `4360` / 预览沙箱 `4361`，5 域 20 规则（`uiux`/`web`/`3d`/`kit`/`visual`）、Ed25519 写域外签发 Witness、32 套单源模板（含双 `v36-dual` 旗舰 `flagship-veltrix-revenue` & `flagship-talmo-studio`）、20 枚活体组件、独立 `@kaiwu/theme-engine` & `@kaiwu/layout-engine`、10 工具 `kaiwu-mcp`；
       - **开物 v3.5（只读历史仓）**：`D:\orca库\开物v3.5\开物v3.5`（严禁修改）；
       - **开物 v3.4 / v3.3（只读参考仓）**：`D:\gemini库\开物v3.3`（严禁修改）；
     - **核心工程铁律**（保留并升级至 v3.6：先建契约树后写视觉、5 层 `@layer` + `@scope` 锁区零穿透 + 几何漂移拒收、独立引擎零模板特判复用、一画布一 Context 分级预算 `shader_single_pass`/`instanced_mesh` + `<20ms` SVG 降级、Exact-Glyph-Rect `<= 0.05px`、零外网零禁用文案、Ed25519 诚实证伪 + 5 态肉眼审图）；
     - **`kaiwu-mcp` 10 工具快速索引表**（与 `SPEC_00` §1 严格一致）；
     - **标准执行流与版本随升命令**：`pnpm workbench`、`pnpm sign:manifest`、`pnpm bench:dual`、`pnpm verify:gate`、`pnpm verify:gate:mcp`、`pnpm bump:version <ver> --sync`、`pnpm sync:integrations`。
2. **`skills/kaiwu-workbench/references/spatial-flagship-sop.md`**：
   - 在原 v3.5 SOP 基础上升级：补充 v3.6 单 WebGL2 预算分级（Stage 0 `shader_single_pass` vs Stage 1 `instanced_mesh` + `spatialBudgetsByTier`）、`@kaiwu/single-pass-webgl2-stage`、`@kaiwu/exact-glyph-reel` 与 `@kaiwu/industrial-kinetic-loaders` 直接复用说明、以及 `D:\orca库\开物v3.6` 的 `4360/4361` 门禁命令。
3. **`skills/kaiwu-workbench/references/cli-and-rules.md`**：
   - 主体更新为开物 v3.6 的 5 域 20 条规则（`GN-01..05`、`UI-01..04`、`WB-01..02`、`S3D-01..04`、`KT-01..02`、`V-01..03`）、10 个 `kaiwu-mcp` 工具详表、20 枚组件 ID 清单与 CLI 命令；末尾保留只读 v3.4/v3.5 历史参考案例索引供按需查阅。

### 3.2 新建版本统一升级器：`scripts/bump-version.ts`

1. 导出纯函数 + CLI 入口（通过 `fileURLToPath(import.meta.url) === path.resolve(process.argv[1]!)` 判定主入口，方便单测导入）：
   - 自动发现仓库内所有目标文件（零硬编码子包列表！动态扫描根 `package.json`、`apps/*/package.json`、`packages/*/package.json`、`packages/domains/*/package.json`），以及 `packages/core-contracts/src/protocol.ts`（`export const KAIWU_VERSION = '...'`）与 `skills/kaiwu-workbench/SKILL.md`（`<!-- kaiwu-version: ... -->`）；
   - **`checkVersionConsistency(repoRoot)`**：
     - 读取上述全部文件中的版本号，核实全部严格一致；返回 `{ ok: boolean; expectedVersion: string; versions: Array<{ file: string; version: string | null }>; mismatches: Array<{ file: string; actual: string | null; expected: string }> }`；
   - **`bumpRepoVersion(repoRoot, targetVersion)`**：
     - 校验 `targetVersion` 符合 `/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/`；
     - 原子更新全部 `package.json` 的 `"version"`、`protocol.ts` 的 `KAIWU_VERSION`、以及 `skills/kaiwu-workbench/SKILL.md` 的 `<!-- kaiwu-version: ... -->`；
   - CLI 支持：
     - `tsx scripts/bump-version.ts --check`（不一致则打印所有失配文件并 `process.exitCode = 1`）
     - `tsx scripts/bump-version.ts <targetVersion> [--sync]`（若传 `--sync`，调用 `syncHostIntegrations({ repoRoot })`）。

### 3.3 新建宿主一键同步器：`scripts/sync-host-integrations.ts`

1. 导出纯函数 `syncHostIntegrations(options)` 与辅助函数（便于在临时沙箱单测和门禁中直接调用，绝不硬编码只能改真实 `$HOME`）：
   ```ts
   export interface SyncHostOptions {
     repoRoot?: string;
     checkOnly?: boolean;
     dryRun?: boolean;
     antigravityMcpPath?: string;   // default C:\Users\admin\.gemini\config\mcp_config.json (or path.join(os.homedir(), '.gemini', 'config', 'mcp_config.json'))
     codexConfigPath?: string;      // default path.join(os.homedir(), '.codex', 'config.toml')
     skillsTargetDir?: string;      // default path.join(os.homedir(), '.gemini', 'config', 'skills', 'kaiwu-workbench')
     nodeExecutable?: string;       // default process.execPath
     chromeExecutable?: string | null; // default resolveLocalChromiumPath()
     skipAntigravity?: boolean;
     skipCodex?: boolean;
     skipSkills?: boolean;
   }
   ```
2. **三项同步严格实现（幂等 + 无损 + 时间戳备份）**：
   - **① Antigravity `mcp_config.json`**：
     - 若文件存在则解析 JSON，保留所有既有 `mcpServers` 项，仅 upsert `mcpServers['kaiwu-mcp']`；
     - 对比规范化文本与现存文本：完全一致则标记 `changed: false`（不写盘、不建多余备份！）；
     - 若有变化且非 `checkOnly`/`dryRun`：先拷贝原文件到 `${filePath}.bak-${timestamp}`，再用临时文件 + `rename` 原子替换。
   - **② Codex `config.toml`**：
     - 编写严谨的 TOML 段落 upsert 纯函数 `upsertCodexMcpToml(existingToml: string, serverName: string, entry: { command: string; args: string[]; cwd: string; startupTimeoutSec: number; toolTimeoutSec: number; env: Record<string, string> }): string`：
       - 使用单引号 TOML 字面量路径避免 Windows 反斜杠转义地狱（仿照用户本机 `config.toml` 第 122-135 行 `[mcp_servers.gezhi-mcp]` 的风格！）；
       - 若文件中已存在 `[mcp_servers.<serverName>]` 或 `[mcp_servers.<serverName>.env]`，精准定位其起始行到下一个 `[...]` 节头（不含）替换原段，绝不误删前后任何其他 `[mcp_servers.*]`、`[projects.*]`、`[hooks.*]` 或注释行；
       - 若文件原本不含该节，在文件末尾补空行追加这两个标准段；
       - 同样检查文本是否变化，有变化才生成 `.bak-${timestamp}` 并原子写盘（幂等！）。
   - **③ 全局 Skill 目录（`skills/kaiwu-workbench/` -> `skillsTargetDir`）**：
     - 递归枚举真源目录所有文件与相对路径，逐文件比对内容字节；
     - 若有新增/修改或目标目录存在真源已删除的多余文件，标记 `changed: true`；
     - 非 `checkOnly`/`dryRun` 时递归写入变更文件并删除目标中已废弃文件。
3. CLI 退出码规则：
   - `--check` 模式下若任一目标 `changed === true`，打印明确差异摘要并 `process.exitCode = 1`；全部一致则打印 `[PASS]` 并退出 `0`；
   - 默认模式打印每项变更状态（`updated` / `unchanged` / `backupPath`）并退出 `0`。

### 3.4 升级 `scripts/check-architecture.ts`

在保留现有全部 5 项检查（`checkManifest`、`checkRegistryConsumers`、`checkModuleSizes`、`checkCompilerTemplateAgnostic`、`checkEnginesTemplateAgnostic`）的基础上，新增 **2 项永久架构守卫**：
1. `checkVersionAndBuiltinSkill()`：
   - 调用 `checkVersionConsistency(repoRoot)` 断言全仓根包 + 全部 workspace 子包 + `KAIWU_VERSION` + `skills/kaiwu-workbench/SKILL.md` 版本锚点 100% 一致；
   - 断言 `skills/kaiwu-workbench/SKILL.md`、`skills/kaiwu-workbench/references/spatial-flagship-sop.md`、`skills/kaiwu-workbench/references/cli-and-rules.md` 均存在且非空，并验证 `SKILL.md` 包含 `4360`、`4361`、`kaiwu-mcp`。
2. `checkMcpToolRegistration()`：
   - 导入 `KAIWU_MCP_TOOL_NAMES`（或直接从 `packages/mcp-server/src/index.ts` 导入——注意并行期间按 `SPEC_00` §1 冻结的精确导出名 `KAIWU_MCP_TOOL_NAMES`），断言长度 === `10` 且包含全部 10 个标准化工具名。

### 3.5 新建端到端 Stdio MCP 门禁：`tests/verify_v36_mcp_gate.ts`

严格实现 `SPEC_VERIFY_GATE.md` 的 **`VG-MCP-01` ~ `VG-MCP-08`** 全部 8 项端到端实机检验：
- 全程使用独立临时目录（`dataDir`、`trustRootDir`、`TEMP`/`TMP`/`TMPDIR`、`shotsDir`、宿主同步沙箱目录），结束 `finally` 彻底清理；
- 通过 `@modelcontextprotocol/sdk` 的 `Client` + `StdioClientTransport` 真实拉起 `packages/mcp-server/src/cli.ts mcp`（传入 `TSX_DISABLE_CACHE=1`、`KAIWU_TRUST_ROOT_DIR`、`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`、`KAIWU_TEMPLATES_ROOT`），真机端到端调用全部 10 个工具：
  - `VG-MCP-01`：`listTools()` 精确 10 工具 + `getServerVersion()?.version === '3.6.0-phase2'`；
  - `VG-MCP-02`：`kaiwu_registry_search` 返回 20 枚组件 + `kaiwu_templates_list` 返回 32 套模板与 2 套 `v36-dual`；
  - `VG-MCP-03`：`kaiwu_project_inspect` 巡检 `flagship-talmo-studio`（含锁区列表与离线验签）+ `kaiwu_witness_verify` 验签其 `witness.json` 通过 & 篡改拷贝后验签失败；
  - `VG-MCP-04`：`kaiwu_artifact_export` 导出 `flagship-talmo-studio` 的 `react-source`（0 `from '@kaiwu/'` 残留）与 `single-file-html`（`prerender` + `inline` WOFF2 + 0 外链），以及 `v34-defined-aurora` 离线单文件 HTML；
  - `VG-MCP-05`：`kaiwu_contract_patch` 在 `flagship-talmo-studio` 上实证禁用 CSS 被 `STYLE_PATCH_FORBIDDEN` 拦截、开放 EU 合法 `@scope` 补丁通过锁区几何验证并持久化、以及篡改/影响锁区几何的补丁连续 2 次触发 `LOCKED_GEOMETRY_DRIFT` → `CIRCUIT_BREAKER_REPEATED_SIGNATURE` 熔断且原修订完好；
  - `VG-MCP-06`：`kaiwu_verify_run`（带 `shotsDir`）在临时目录产出 5 态高清 PNG + `visual-report.json`，随后 `kaiwu_visual_review_signoff` 提交审图签收，返回 `adjudicationTier: 'tier0_readjudicate'`、`visual: 'APPROVED'` 且离线验签通过；
  - `VG-MCP-07`：在隔离临时沙箱调用 `syncHostIntegrations` 测试初始 `--check` 失败、首次同步生成备份并保留 `solidworks-automation`/`gezhi-mcp`/`nx-mcp`、二次同步幂等不新建备份、再次 `--check` 通过；以及调用 `checkVersionConsistency(repoRoot)`；
  - `VG-MCP-08`：关闭 Stdio 客户端后检查临时 `TEMP` 目录零残留（忽略 `tsx-*`），并复用 `legacyState()` 与基准 HTML SHA-256 核实三处旧仓及两份原始 `template.html` 零改动！

## 4. 局部自检命令（禁止跑全仓重构建）

> 注意：本分支与 `#1 mcp-01-server-tools` 同步并发，当前本分支中的 `packages/mcp-server` 尚为旧版 6 工具，且部分旧子包 `package.json` 版本号将在 `ctrl-v36-mcp-sync` 合入后由 `bump:version` 统一对齐。请确保：
> 1. `scripts/bump-version.ts`、`scripts/sync-host-integrations.ts` 自身可独立通过语法/沙箱运行测试；
> 2. 与 `#1` 的交互接口 100% 严格按 `SPEC_00_MASTER_CONTRACT.md` §1 冻结签名对齐；
> 3. 切勿触碰 `packages/**` 或根 `package.json` 或真实 `$HOME`。

```powershell
git diff --stat
```

## 5. 完成交付标准

- 全部改动严格位于 `skills/**`、`scripts/**`、`tests/**` 内，零越界、零污染用户真实宿主配置；
- 提交干净 commit 后通过 `orca orchestration worker-done` 汇报 commit hash、新建/修改文件清单与沙箱自测结论。
