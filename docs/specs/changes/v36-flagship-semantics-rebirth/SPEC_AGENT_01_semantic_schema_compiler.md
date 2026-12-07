# SPEC_AGENT_01_semantic_schema_compiler — 旗舰语义本体、契约内容透传、MCP 语义体检与审计脚本

> **施工分支**：`rb-01-semantics-compiler`（Sub-wave A，优先合入 `ctrl-v36-flagship-rebirth`）  
> **推荐代理**：Codex (`gpt-6.2-sol`, effort `max`)  
> **上位契约**：[SPEC_00_MASTER_CONTRACT.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-flagship-semantics-rebirth/SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务目标

建立“语义驱动内容生成”的底层全链路基础设施：
1. 在 `@kaiwu/core-contracts` 中冻结标准 `nodeKind` 语义词典、`ContentBriefSchema`、`FlagshipSemanticsSchema`、`SemanticContentPayload` 与 `auditContractSemantics()` 纯函数，并在 `EUContractGraphSchema.superRefine` 中对启用 `flagshipSemantics` 的 `3.6.0` 契约启用强语义校验（100% 向后兼容 30 套既有旧契约）；
2. 在 `@kaiwu/compiler` 中实现零模板特判的 `extractSemanticContent(contract)`，自动向所有 `SELF_CONTAINED_SHELL_IDS` 组件注入 `semanticContent` prop（离线单文件 HTML 经 `runtime-entry.tsx` 注入，脱壳 React 工程生成 `src/lib/semantic-content.ts` 注入，0 `@kaiwu/*` 运行时依赖泄漏）；
3. 在 `@kaiwu/mcp-server` 的 `kaiwu_project_inspect` 中自动附带 `semanticHealth` 体检摘要；
4. 新建 `scripts/audit-flagship-semantics.ts`（`pnpm audit:semantics`）支持批量体检全部 `v36-dual` 旗舰并输出 0~100 语义健康分。

## 2. 独占写白名单（越界 1 行即判违规）

- **允许新建与修改**：
  - `packages/core-contracts/**`
  - `packages/compiler/**`
  - `packages/mcp-server/**`
  - `scripts/audit-flagship-semantics.ts`（仅此新建脚本，勿改 `scripts/check-architecture.ts` 等其他脚本）
- **绝对禁止触碰**：`packages/registry/**`、`packages/domains/**`、`packages/verifier/**`、`packages/kernel/**`、`apps/**`、`skills/**`、`tests/**`、根 `package.json`、任何只读旧仓。

## 3. 详细技术规格（零省略）

### 3.1 `packages/core-contracts` 语义本体扩展

1. **新建 `packages/core-contracts/src/semantics.ts`**（并从 `src/index.ts` 全量 re-export）：
   - 导出 `STANDARD_SEMANTIC_NODE_KINDS`（精确包含 `SPEC_00` §2.1 冻结的 28 个标准 `nodeKind`）与 `DISALLOWED_LEGACY_NODE_KINDS`（`['region.semantic', 'semantic.group', 'semantic.button', 'product', 'territory', 'region']`）；
   - 导出 `ContentDensitySchema`、`VisualPrioritySchema`、`ContentBriefSchema`、`SlotCompositionEntrySchema`、`FlagshipSemanticsSchema`、`SemanticContentPayload` 接口；
   - 导出纯函数 `extractSemanticContent(contract: EUContractGraph): SemanticContentPayload`：
     - 提取 `title: contract.title`、`domain: contract.flagshipSemantics?.domain`、`artDirectionThesis: contract.flagshipSemantics?.artDirectionThesis`；
     - 遍历 `contract.atoms.narrative` 按 key 排序提取 `{ [atomId]: entry.value }`；
     - 遍历 `contract.nodes` 提取每个带 `contentBrief` 的节点摘要 `{ name, intent, dataBindingKey, mutable }`；
   - 导出纯函数 `auditContractSemantics(contract: EUContractGraph, options?: { strict?: boolean })`：
     - 返回 `{ ok: boolean; score: number; issues: Array<{ code: string; path: string; message: string; severity: 'error' | 'warning' }>; stats: { euCount: number; briefedEuCount: number; lockedCount: number; lockedWithRationaleCount: number; replayableEdgeCount: number; disallowedKinds: string[]; slotCompositionCount: number; hasVisualDomain: boolean; hasFlagshipSemantics: boolean } }`；
     - `strict: true`（适用于所有 `v36-dual` 旗舰）检查 8 条硬条件：
       1. `schemaVersion === '3.6.0'`；
       2. `activeDomains.includes('visual')`；
       3. `flagshipSemantics` 存在；
       4. 无任何 `DISALLOWED_LEGACY_NODE_KINDS`；
       5. 100% `rendered` 节点均含 `contentBrief`；
       6. `lockedCount >= 2` 且 100% `LOCKED` 节点均含 `contentBrief.lockRationale`；
       7. 带有效 `replayPlan.steps.length > 0` 的因果边 `>= 3`；
       8. 所有已渲染 `DOM_SYNCED_3D` / `SCROLL_STAGE_3D` 节点均声明 `spatial.renderBudgetTier`；
     - `score` 按满足项比例折算 `0..100`（8 项全过为 `100` 且 `ok: true`）。

2. **升级 `packages/core-contracts/src/contract.ts`**：
   - `EUContractNodeSchema` 追加可选字段 `contentBrief: ContentBriefSchema.optional()`；
   - `graphObject` 追加可选字段 `flagshipSemantics: FlagshipSemanticsSchema.optional()`；
   - 在 `refinedGraph.superRefine` 中追加条件强校验（仅当 `graph.flagshipSemantics !== undefined` 时触发，确保既有 30 套 `legacy-html` 零破坏）：
     - 任意 `node.mutable === 'LOCKED'` 若缺少 `node.contentBrief?.lockRationale` 则报 `issue`；
     - 任意 `node.nodeKind` 落在 `DISALLOWED_LEGACY_NODE_KINDS` 中则报 `issue`；
     - 任意 `slotComposition` 项的 `slotEuId` 不存在或 `!rendered` 则报 `issue`；
     - 任意已渲染 GPU 节点（`DOM_SYNCED_3D` / `SCROLL_STAGE_3D`）缺少 `spatial.renderBudgetTier` 则报 `issue`。
   - 补齐 `packages/core-contracts/tests/contracts.test.ts` 对上述 4 类正反例与 `extractSemanticContent` / `auditContractSemantics` 的完整单测。

### 3.2 `packages/compiler` 契约驱动内容透传（0 模板硬编码！）

1. **`packages/compiler/src/runtime-entry.tsx`**：
   - 从 `@kaiwu/core-contracts` 导入 `extractSemanticContent`；
   - 在 `KaiwuRuntimeApp` 中用 `useMemo(() => extractSemanticContent(contract), [contract])` 计算 `semanticContent`；
   - 在渲染 `SELF_CONTAINED_SHELL_IDS.has(node.componentRef.registryId)` 时将 `mergedProps.semanticContent = semanticContent` 透传给壳层组件！
2. **`packages/compiler/src/scaffold.ts`**：
   - 从 `@kaiwu/core-contracts` 导入 `extractSemanticContent`；
   - 当存在自包含壳层组件（`Boolean(rootShellBundle)`）时：
     - 生成独立文件 `src/lib/semantic-content.ts`（纯常量导出 `export const SEMANTIC_CONTENT = ... as const;`，**0 处 `@kaiwu/*` import**！）；
     - 在 `src/App.tsx` 导入 `SEMANTIC_CONTENT` 并透传 `semanticContent={SEMANTIC_CONTENT}` 给根壳层组件！
   - 严格保证 `packages/compiler/src/**` 0 处单旗舰 ID 硬编码！
3. **`packages/compiler/tests/compiler.test.ts`**：
   - 补充单测验证：修改 `contract.atoms.narrative` 后，脱壳工程 `src/lib/semantic-content.ts` 与单文件离线 HTML 均即时反映最新叙事内容且 0 `@kaiwu/*` 泄漏。

### 3.3 `packages/mcp-server` 附带 `semanticHealth`

- 在 `packages/mcp-server/src/runtime.ts` 的 `ProjectInspectResultSchema` 中新增可选 `semanticHealth` 字段（与 `auditContractSemantics` 结构一致）；
- 在 `packages/mcp-server/src/project-runtime.ts` / `live-runtime.ts` 的 `projectInspect` 中调用 `auditContractSemantics(contract, { strict: format === 'v36-dual' })` 填充 `semanticHealth`；
- 更新 `packages/mcp-server/tests/mcp.test.ts` 校验 `projectInspect` 返回 `semanticHealth`。

### 3.4 新建语义审计 CLI：`scripts/audit-flagship-semantics.ts`

- 遍历 `apps/workbench/templates/v34/manifest.json`：
  - 对所有 `format === 'v36-dual'` 旗舰执行 `auditContractSemantics(contract, { strict: true })`，任何一项 `!ok` 或 `score < 100` 则打印详细失配清单并 `process.exitCode = 1`；
  - 对其余 `legacy-html` 旗舰打印可读的语义健康巡检表（不阻断，仅作为 Batch 2 路线图参考）；
  - 支持 `--project <id>` 单项体检。

## 4. 局部自检命令

```powershell
pnpm --filter @kaiwu/core-contracts typecheck
pnpm --filter @kaiwu/core-contracts test
pnpm --filter @kaiwu/compiler typecheck
pnpm --filter @kaiwu/compiler test
pnpm --filter @kaiwu/mcp-server typecheck
pnpm --filter @kaiwu/mcp-server test
```

## 5. 完成交付标准

- 全部改动位于白名单内，0 模板硬编码，局部自检全绿，提交干净 commit 后回报 `orca orchestration worker-done`。
