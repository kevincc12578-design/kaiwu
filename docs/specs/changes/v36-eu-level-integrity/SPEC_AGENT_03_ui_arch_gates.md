# SPEC_AGENT_03_ui_arch_gates — 工作台 EU 树层级展示、架构守卫与全门禁反例验真

> **施工分支**：`eu-03-ui-arch-gates`（3 路 Codex 并发之一）  
> **执行代理**：Codex (`gpt-6.2-sol`, effort `max`)  
> **上位契约**：[SPEC_00_MASTER_CONTRACT.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-eu-level-integrity/SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务目标

1. 核查并增强工作台前端 `LeftExplorer.tsx` 的 EU 树等级徽章辨识度与错级告警护栏（并核查 `apps/workbench/src/fixtures/seed-projects.ts` 是否存在跳级 fixture）；
2. 在 `scripts/check-architecture.ts` 增加永久硬守卫：强制校验全仓 32 套模板满足严格 EU 等级连续性（`root=L0`、`child.level === parent.level + 1`、`maxDepth <= L5`）；
3. 核查 `tests/**` 中所有测试 fixture 的 EU 层级合规性，并在 `tests/verify_v36_wave12_gate.ts`（`VG-36-03`）与 `tests/verify_v36_rebirth_gate.ts`（`VG-RB-02`）中补强 EU 跳级/同级嵌套/倒挂的真机反例拦截验证！

## 2. 独占写白名单（越界 1 行即判违规）

- **允许修改**：
  - `apps/workbench/src/**`
  - `scripts/**`
  - `tests/**`
- **绝对禁止触碰**：`packages/**`、`apps/workbench/templates/**`、`apps/workbench/server/**`、`skills/**`、根 `package.json`、任何只读旧仓。

## 3. 详细技术规格（零省略）

### 3.1 工作台前端 `apps/workbench/src/**`

1. **`apps/workbench/src/components/LeftExplorer.tsx`**：
   - 保持现有全部 `role="tree"` / `treeitem` / 键盘无障碍行为与 `data-testid` 100% 不变；
   - 为 `L0..L5` 等级徽章增加清晰可读的 `title` 与轻量语义色阶区分（使用既有 `--kw-*` CSS 变量，不引入硬编码浅/深冲突颜色），并增加显式错级防御提示：
     - 计算 `expectedLevel = row.depth <= 5 ? \`L${row.depth}\` : 'OVERFLOW'`；
     - 当 `row.node.level !== expectedLevel` 时，在徽章处显式以告警色标出 `${row.node.level}≠${expectedLevel}` 并设 `data-level-mismatch="true"`（绝不静默掩盖层级异常！正常合规契约下永远不触发）。
2. **`apps/workbench/src/fixtures/seed-projects.ts`**：
   - 全文件排查所有内置演示项目契约节点，若存在任何跳级（如 `L2 under L0`）或倒挂，全部校正为严格 `L0 → L1 → L2 ...` 连续递增。

### 3.2 永久架构守卫 `scripts/check-architecture.ts`

- 新增独立检查函数 `checkTemplateEuLevels()` 并加入底部检查数组：
  - 遍历 `loadTemplateManifestEntries()` 全部 32 套模板；
  - 读取并解析每份 `contract.json`，验证：
    1. 根节点存在且 `parentId === null` 且 `level === 'L0'`；
    2. 从 `rootId` 遍历全树：无环、无孤立节点、深度 `<= 5`、每个可达节点严格满足 `node.level === \`L${depth}\``；
  - 全部 32 套通过时打印：`[PASS] All ${entries.length} templates satisfy strict EU level continuity (L0 -> L1 -> ... <= L5)`；
  - 任一模板存在跳级、同级嵌套或倒挂则列出精确模板与节点清单并失败退出 `1`。

### 3.3 全量门禁 Fixture 核查与反例增强 `tests/**`

1. 排查 `tests/**/*.ts` 中所有构造测试 `EUContractGraph` 的辅助函数（如 `v36-gate-fixtures.ts`、`v36-phase2-*.ts`、`v36-rebirth-*.ts`、`verify_v36_*.ts`），确保全部合法测试契约均满足严格 `L0 -> L1 -> ...` 递增；
2. **`tests/verify_v36_wave12_gate.ts`（`VG-36-03`）**：
   - 在非法图拦截用例表中追加 2 条反例：`['level skip', ...]`（将某 `L1` 子节点改为 `L3`）与 `['level inversion', ...]`（将某 `L2` 节点改为 `L1`），断言均被 `EUContractGraphSchema.parse` 抛出 `ZodError`；
3. **`tests/verify_v36_rebirth_gate.ts`（`VG-RB-02`）**：
   - 追加对 5 套 `v36-dual` 旗舰及全仓 32 套模板 0 层级违例的断言，并验证将任意子节点改为同级（`L2 under L2`）时 `EUContractGraphSchema.parse` 精准拦截！

## 4. 局部自检命令

```powershell
pnpm --filter @kaiwu/workbench typecheck
git diff --stat
```

## 5. 完成交付标准

- 全部改动严格位于 `apps/workbench/src/**`、`scripts/**`、`tests/**` 内，零越界，提交干净 commit 后汇报 `orca orchestration worker-done`。
