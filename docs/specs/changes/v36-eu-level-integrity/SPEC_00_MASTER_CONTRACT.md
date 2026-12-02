# SPEC_00_MASTER_CONTRACT — 全仓 EU 层级严格连续性治理与内核防线封堵（`v36-eu-level-integrity`）

> **变更 ID**：`v36-eu-level-integrity`  
> **状态**：Done（已合入 `master@2d962fa`，3 路 Codex 全绿、10/10 门禁与实拍验收通过，于 2026-12-02 归档）  
> **目标仓**：`D:\orca库\开物v3.6`（保持版本 `3.6.0-phase3` 补丁修复，完成后全仓 32 套模板 + 内核 + 语义审计 + 前端 100% 严密对齐）

---

## 0. 实证根因摘要

对全仓 32 套模板与内核规则逐一排查后，确认 EU 等级错乱来自 3 个叠加缺陷：

1. **内核校验盲区**：
   - `packages/core-contracts/src/contract.ts`（`EUContractGraphSchema.superRefine`）与 `packages/kernel/src/general-rules.ts`（`GN-01 treeIntegrity`）仅验证了“单父无环、双向链接、度 ≤ 7、禁 `interaction.*` 前缀”，**未校验根节点必为 `L0` 且任意子节点必须严格满足 `child.level === 'L' + (parentLevel + 1)`**；
   - `packages/core-contracts/src/semantics.ts`（`auditContractSemantics`）同样未将层级连续性列为阻断校验项。
2. **历史与新契约波及面（共 24 套模板受影响，其中全部最大深度均 `<= L5`，与 `slotSchemas` 0 冲突）**：
   - **23 套旧版 `legacy-html` 模板**存在 `L0→L3` / `L1→L3` / `L1→L4` 跳级或 `L3→L3` 同级嵌套（含 `v34-code-xr` 10 处、`v34-haven-admin` 12 处、`v34-refract-crm` 14 处、`v34-defined-aurora` 28 处、`flagship-kevin-fde` 29 处）；
   - **`v34-poolsuite-os`** 存在严重倒挂：`eu_L1_ps_nav`（`semantic.aside` 侧栏）被错挂在 `eu_L3_ps_desktop_stage` 下，扶正挂回 `eu_L0_ps_workspace` 后整树深度从 `L5` 收敛为优雅的 `L0→L1→L2→L3`；
   - **`flagship-edith-monitor`**（`v36-dual`）漏网 **4 处 `L2→L2` 同级嵌套**（`eu_L2_ed_channel_filter`、`eu_L2_ed_channel_list`、`eu_L2_ed_trace_feed`、`eu_L2_ed_telemetry_reel` 实为 `L2` 面板的子节点，应为 `L3`）；
   - 另发现测试 fixture `packages/compiler/tests/compiler.test.ts#L109-128` 的 `eu_folder_deck` 为 `L2 under L0` 跳级。
3. **绝对红线**：
   - **严禁改动三处只读旧仓**（v3.3、v3.5、Scrolltide）；
   - **严禁改动任何模板的 `template.html`**（含全部 32 份原始 HTML，1 字节都不改！）；
   - **严禁改动既有 `node.id`**（保持 DOM 中 `data-eu-id`、选择器、`replayPlan`、`atomRefs` 与 `usedBy` 100% 稳定零断链，只严格修正 `node.level` 与 `v34-poolsuite-os` 中 `eu_L1_ps_nav` 的父子归属！）。

---

## 1. 冻结不变量（EARS 句式）

- **EL-01（Schema 硬防线）**：`WHEN` 任意 `EUContractGraph` 被 `EUContractGraphSchema.parse()` 解析时，`THE SYSTEM SHALL` 强制验证：
  1. 根节点 `nodes.get(rootId).level === 'L0'`；
  2. 任意非根节点 `node` 的 `levelIndex(node.level) === levelIndex(parent.level) + 1`（其中 `L0=0, L1=1, L2=2, L3=3, L4=4, L5=5`，且树最大深度不超过 `L5`）；
  否则直接抛出 `ZodError` 拒收非法层级契约。
- **EL-02（内核 `GN-01` 硬防线）**：`WHEN` `kernel.admit()` 执行 `GN-01`（`treeIntegrity`）时，`THE SYSTEM SHALL` 独立复检根节点 `L0` 与全树 `child.level === parent.level + 1`（防止绕过 Zod parse 的内存篡改对象混入），违例节点全部记入 `violatedNodeIds` 并判定 `FAIL` + `BLOCKED`。
- **EL-03（语义审计与架构门禁硬防线）**：`WHEN` 执行 `auditContractSemantics()` 或 `pnpm check:arch` 时，`THE SYSTEM SHALL` 对全部 32 套模板校验 `0` 处层级跳级/同级嵌套/倒挂，任一模板违规立即红灯拦截。
- **EL-04（全仓 32 套模板 100% 合规 + 0 HTML 改动）**：`WHEN` 校正完成时，`THE SYSTEM SHALL` 使全仓全部 32 套 `apps/workbench/templates/v34/*/contract.json` 均满足 `EL-01..03`（`fixCount === 0`），`flagship-edith-monitor/witness.json` 重新签发并通过离线 Ed25519 验签，且全部 32 份 `template.html` 零字节改动。
- **EL-05（工作台左侧树清晰层级区分）**：`WHEN` 工作台 `LeftExplorer` 渲染 EU 树时，`THE SYSTEM SHALL` 按 `L0..L5` 展示高辨识度层级徽章；若异常数据意外出现 `node.level !== 'L' + depth`，显式标红警告而不静默隐藏。

---

## 2. 3 路纯 Codex 100% 目录互斥分工（1 管控 AGY + 3 Codex `gpt-6.2-sol max` = 4 可视化分支）

> **全并发零等待**：3 路 Codex 施工分支物理目录 100% 零交叉，管控总管启动后第 1 秒即可同时并发拉起全部 3 路！

| 角色 / 分支名 | 执行代理 / 模型 | 独占写白名单（0 文件交叉） | 核心交付 |
| --- | --- | --- | --- |
| 管控验收 `ctrl-v36-eu-level-fix` | Antigravity | 仅集成胶水 + `pnpm sign:manifest` 刷新 `flagship-edith-monitor/witness.json` | 单条 PowerShell 并发拉起 3 路 Codex、按序合入、重签 Edith witness、跑通全量门禁 + 截图核验工作台 EU 树 |
| `#1 eu-01-contracts-kernel` | **Codex (`gpt-6.2-sol max`)** | `packages/core-contracts/**`、`packages/kernel/**`、`packages/compiler/tests/**` | 封堵 `EUContractGraphSchema.superRefine`、`GN-01 treeIntegrity`、`auditContractSemantics` 三道层级硬防线 + 补齐跳级/同级/倒挂反例单测 + 修复 `compiler.test.ts` fixture |
| `#2 eu-02-templates-norm` | **Codex (`gpt-6.2-sol max`)** | `apps/workbench/templates/v34/*/contract.json` | 扶正 `v34-poolsuite-os` 倒挂 + 修正 `flagship-edith-monitor` 4 处 `L2→L3` + 校正其余 22 套 `legacy-html` 跳级/同级节点至严格 `L0..L5`（绝对 0 触碰任何 `template.html`） |
| `#3 eu-03-ui-arch-gates` | **Codex (`gpt-6.2-sol max`)** | `apps/workbench/src/**`、`scripts/**`、`tests/**` | `LeftExplorer.tsx` 分层色阶与错级告警 + 核查 `seed-projects.ts` + `check-architecture.ts` 32 模板层级硬守卫 + `tests/**` 核查 fixture 并在门禁补充跳级/倒挂阻断实测 |
