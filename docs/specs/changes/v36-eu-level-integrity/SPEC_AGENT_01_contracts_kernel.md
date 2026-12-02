# SPEC_AGENT_01_contracts_kernel — 封堵 Schema、GN-01 与语义审计的 EU 等级连续性硬防线

> **施工分支**：`eu-01-contracts-kernel`（3 路 Codex 并发之一）  
> **执行代理**：Codex (`gpt-6.2-sol`, effort `max`)  
> **上位契约**：[SPEC_00_MASTER_CONTRACT.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-eu-level-integrity/SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务目标

从契约解析（Zod `superRefine`）、内核门禁（`GN-01 treeIntegrity`）与语义体检（`auditContractSemantics`）三处同时封堵 EU 等级校验盲区，彻底根绝跳级（`L0→L3` / `L1→L3`）、同级嵌套（`L2→L2` / `L3→L3`）与层级倒挂（`L3→L1`）。

## 2. 独占写白名单（越界 1 行即判违规）

- **允许修改**：
  - `packages/core-contracts/**`
  - `packages/kernel/**`
  - `packages/compiler/tests/**`（仅修正 `createSampleContract` 中 `eu_folder_deck` 的跳级 fixture）
- **绝对禁止触碰**：`apps/**`、`packages/registry/**`、`packages/compiler/src/**`、`packages/domains/**`、`packages/verifier/**`、`packages/mcp-server/**`、`scripts/**`、`tests/**`、根 `package.json`。

## 3. 详细技术规格（零省略）

### 3.1 统一辅助函数：`packages/core-contracts/src/contract.ts`

1. 新增并导出纯辅助函数 `euLevelIndex(level: EULevel): number`（`L0 -> 0, ..., L5 -> 5`）与 `findEuLevelViolations(graph: Pick<EUContractGraph, 'rootId' | 'nodes'>): Array<{ nodeId: string; actualLevel: EULevel; expectedLevel: EULevel | 'OVERFLOW'; parentId: string | null; reason: string }>`：
   - 核实根节点 `nodes.get(rootId)` 必须 `level === 'L0'`；
   - 对每个非根节点 `node`：若 `parent = nodes.get(node.parentId)` 存在，期望层级序号 `expectedIdx = euLevelIndex(parent.level) + 1`；若 `expectedIdx > 5` 则报 `'OVERFLOW'`，否则期望 `expectedLevel = 'L' + expectedIdx`，凡 `node.level !== expectedLevel` 一律记录违例；
   - 同步沿 `rootId` 向下遍历检验真实树深度 `depth`，确保无孤立环逃逸且每个可达节点均满足 `node.level === 'L' + depth`。
2. 在 `refinedGraph.superRefine`（`packages/core-contracts/src/contract.ts#L199-229`）中接入该检查：
   - 若根节点 `level !== 'L0'`，在 `['nodes', rootIdx, 'level']` 添加 `ZodIssue`（提示 `'The root EU must have level L0.'`）；
   - 对任意非根节点 `node`，若 `parent` 存在且 `euLevelIndex(node.level) !== euLevelIndex(parent.level) + 1`，在 `['nodes', i, 'level']` 添加 `ZodIssue`（提示 `EU ${node.id} has level ${node.level}, expected L${expectedIdx} under parent ${parent.id} (${parent.level}).`）。

### 3.2 语义审计同步：`packages/core-contracts/src/semantics.ts`

- 在 `auditContractSemantics()` 中调用 `findEuLevelViolations(contract)`：
  - 将发现的每处层级违例以 `code: 'EU_LEVEL_HIERARCHY_INVALID'`, `severity: 'error'` 写入 `issues`；
  - 在 `stats` 中新增 `levelViolationCount: number`；
  - 将“0 处层级违例”纳入严格模式评分门槛（有任意层级违例时 `ok` 必为 `false` 且无法达到 `100/100`！）。

### 3.3 内核 `GN-01` 独立复检：`packages/kernel/src/general-rules.ts`

- 在 `treeIntegrity()`（第 23-72 行）中：
  - 遍历 `nodes` 与 `visited` 时，记录根节点及每个节点的树深度 `depth`：
    - 根节点若 `node.level !== 'L0'`，将 `node.id` 加入 `violations`；
    - 任意子节点 `child` 若 `euLevelIndex(child.level) !== euLevelIndex(parent.level) + 1` 或 `depth > 5`，将 `child.id` 加入 `violations`；
  - `detail` 清晰提示层级连续性违例（如包含 `level hierarchy`）。

### 3.4 全面排查并修复单测与补充反例覆盖

1. **`packages/core-contracts/tests/contracts.test.ts`**：
   - 新增单测验证 `EUContractGraphSchema.parse` 精准拦截 4 类非法层级：
     - 根节点非 `L0`（如 `L1`）；
     - 跳级（`L0 -> L2` / `L1 -> L3`）；
     - 同级嵌套（`L2 -> L2` / `L3 -> L3`）；
     - 倒挂（`L3 -> L1`）与越界（`L5` 下挂子节点）；
   - 验证 `auditContractSemantics` 对非法层级返回 `ok: false` 与 `EU_LEVEL_HIERARCHY_INVALID`。
2. **`packages/kernel/tests/kernel.test.ts`**：
   - 新增 `narrowerCounterexamples` 测试 `GN-01` 在内存绕过 parse 直接传入跳级/同级嵌套/倒挂图时必定判定 `FAIL` + `BLOCKED`。
3. **`packages/compiler/tests/compiler.test.ts`**：
   - 将第 109-128 行 `eu_folder_deck`（`parentId: 'eu_root_shell'`，根为 `L0`）的 `level` 从 `'L2'` 修正为 `'L1'`（使其符合 `L0 -> L1` 严格递增）。
   - 同时检查 `packages/core-contracts/tests/**` 与 `packages/kernel/tests/**` 中是否存在其他跳级 fixture 并全部修正。

## 4. 局部自检命令

```powershell
pnpm --filter @kaiwu/core-contracts typecheck
pnpm --filter @kaiwu/core-contracts test
pnpm --filter @kaiwu/kernel typecheck
pnpm --filter @kaiwu/kernel test
```

## 5. 完成交付标准

- 全部修改位于白名单内，局部自检全绿，提交干净 commit 后汇报 `orca orchestration worker-done`。
