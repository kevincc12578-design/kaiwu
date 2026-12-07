# SPEC_VERIFY_GATE — `v36-mcp-builtin` 全量验收标准

> **执行者**：`ctrl-v36-mcp-sync`（管控与验收总管）  
> **通过门槛**：全部 9 条命令退出码 `0` + 3 处只读旧仓零改动 + 零临时目录泄漏 + 零真实 `$HOME` 污染（真实宿主同步留待 Master 合入主线后在 `D:\orca库\开物v3.6` 执行）。

| 序号 | 命令 | 必达验收标准 |
| --- | --- | --- |
| 1 | `pnpm typecheck` | 全仓 16/16 包 0 Error |
| 2 | `pnpm test` | 全仓测试包 0 失败（含 `@kaiwu/mcp-server` 全 10 工具单测与 Stdio 实测） |
| 3 | `pnpm build` | 前端工作台构建退出 0 |
| 4 | `pnpm bump:version --check` | 根包 + 全部 16 个 workspace 子包 + `KAIWU_VERSION` + `skills/kaiwu-workbench/SKILL.md` 版本锚点 100% 严格等于 `3.6.0-phase2` |
| 5 | `pnpm check:arch` | 全部架构守卫全绿（含新增全仓版本一致守卫、内置 Skill 守卫、10 个 MCP 工具注册守卫、以及既有的模板/编译器/引擎零特判守卫） |
| 6 | `pnpm verify:gate:mcp` | 全新 Stdio MCP 端到端门禁 `tests/verify_v36_mcp_gate.ts` **8/8 PASSED**（详列下表） |
| 7 | `pnpm verify:gate:w12` | 历史 Wave 1-2 门禁 **14/14 PASSED**（含 `VG-36-14` Stdio MCP 0 回归） |
| 8 | `pnpm verify:gate:w34` | 历史 Wave 3-4 门禁 **12/12 PASSED**（0 回归） |
| 9 | `pnpm verify:gate` | Phase 2 门禁 **10/10 PASSED**（0 回归） |

### `tests/verify_v36_mcp_gate.ts` 8 项必验条款（`VG-MCP-01` ~ `VG-MCP-08`）

- **`VG-MCP-01`**：通过真实 `StdioClientTransport` 启动 `packages/mcp-server/src/cli.ts mcp`，校验 `listTools()` 精确返回全部 10 个标准化工具且每个工具都有有效输入 schema，`serverVersion === KAIWU_VERSION === '3.6.0-phase2'`。
- **`VG-MCP-02`**：通过 Stdio 调用 `kaiwu_registry_search`（返回 20 枚组件 + 2 套 Recipe）与 `kaiwu_templates_list`（返回 32 套单源模板，按 `format: 'v36-dual'` 精准筛选出 `flagship-veltrix-revenue` 与 `flagship-talmo-studio`）。
- **`VG-MCP-03`**：通过 Stdio 调用 `kaiwu_project_inspect` 巡检内置模板 `flagship-talmo-studio`（返回 `source: 'template'`, `format: 'v36-dual'`, `lockedEuIds` 含 `eu_L2_tm_kpi_strip` 与 `eu_L2_tm_next_up`, `witnessVerifiedOffline: true`）并调用 `kaiwu_witness_verify` 离线验签其 `witness.json` 通过，且篡改 1 字段后离线验签必失败。
- **`VG-MCP-04`**：通过 Stdio 调用 `kaiwu_artifact_export` 导出 `flagship-talmo-studio` 的 `react-source`（0 条 `from '@kaiwu/'` 残留）与 `single-file-html`（`renderMode: 'prerender'`, `fontMode: 'inline'`, 0 外链），以及导出 `v34-defined-aurora`（`legacy-html`）离线单文件 HTML。
- **`VG-MCP-05`**：通过 Stdio 对 `flagship-talmo-studio` 执行 `kaiwu_contract_patch`：
  1. 禁用 CSS（如 `:root { color: red; }` 或 `!important`）被 `STYLE_PATCH_FORBIDDEN` 拒收；
  2. 合法局部 `@scope` 补丁在开放 EU（`eu_L2_tm_planner_board`）经真机锁区几何验证无漂移后成功落盘；
  3. 破坏锁区几何的补丁（或连续相同失败签名）触发 `LOCKED_GEOMETRY_DRIFT` 与 2 轮同签名熔断器（`CIRCUIT_BREAKER_REPEATED_SIGNATURE`）并保留原修订！
- **`VG-MCP-06`**：通过 Stdio 调用 `kaiwu_verify_run`（带 `shotsDir`）在临时目录采集并校验 5 张哈希 PNG 与 `visual-report.json`，随后调用 `kaiwu_visual_review_signoff` 提交审图签收，实证返回 `adjudicationTier: 'tier0_readjudicate'`、`visual: 'APPROVED'` 且 `witnessVerifiedOffline: true`！
- **`VG-MCP-07`**：在隔离临时沙箱目录执行 `scripts/sync-host-integrations.ts`（含预置 `solidworks-automation`/`gezhi-mcp`/`nx-mcp` 等模拟真实配置），验证：
  1. 初次 `--check` 返回非 0；
  2. 执行同步后自动产生时间戳备份、完整保留全部其他既有 MCP 与 TOML 注释、精准 upsert `kaiwu-mcp` 与 `skills/kaiwu-workbench/**`；
  3. 二次同步幂等（不产生多余备份）、随后 `--check` 返回 0；
  4. 执行 `bump-version.ts --check` 返回 0。
- **`VG-MCP-08`**：核实 Stdio 进程关闭后专属 `TEMP` 目录 0 泄漏（忽略 `tsx-*`），且三处只读旧仓与两份原始基准 `template.html` 零改动。
