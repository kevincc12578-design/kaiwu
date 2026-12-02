# SPEC_AGENT_02_templates_norm — 全仓 32 套模板契约 EU 层级严格校正

> **施工分支**：`eu-02-templates-norm`（3 路 Codex 并发之一）  
> **执行代理**：Codex (`gpt-6.2-sol`, effort `max`)  
> **上位契约**：[SPEC_00_MASTER_CONTRACT.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-eu-level-integrity/SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务目标

一次性严格校正全仓全部 **32 套模板** `apps/workbench/templates/v34/*/contract.json` 的 EU 层级树，使其 100% 满足：
- `root.level === 'L0'`；
- 全树所有节点严格满足 `child.level === 'L' + (parentLevelIndex + 1)` 且深度 `<= L5`；
- 扶正 `v34-poolsuite-os` 的父子倒挂结构；
- 修正 `flagship-edith-monitor`（`v36-dual`）的 4 处 `L2→L2` 同级嵌套为 `L3`；
- **绝对不触碰任何模板的 `template.html`（0 字节改动）**，且**绝对不改动任何 `node.id`**（保持 DOM `data-eu-id`、选择器、`replayPlan`、`atomRefs` / `usedBy` 与 `edges` 100% 稳定零断链！）。

## 2. 独占写白名单（越界 1 行即判违规）

- **允许修改**：仅 `apps/workbench/templates/v34/*/contract.json`
- **绝对禁止触碰**：
  - **任何 `apps/workbench/templates/v34/*/template.html`**（1 字节都不能改！）
  - **任何 `witness.json`**（`flagship-edith-monitor/witness.json` 由总管合入后统一执行 `pnpm sign:manifest` 重签！）
  - `manifest.json`、`packages/**`、`scripts/**`、`tests/**`、`apps/workbench/src/**`、`apps/workbench/server/**`。

## 3. 详细校正规范（零省略）

### 3.1 特殊结构扶正：`v34-poolsuite-os/contract.json`
- 现状问题：`eu_L1_ps_nav`（`semantic.aside` 左侧导轨）被错误挂在 `eu_L3_ps_desktop_stage`（深度 2）之下，导致倒挂（`L1 under L3`）且树深冗余拉至 `L5`；
- 精确修复：
  1. 将 `eu_L1_ps_nav` 从 `eu_L3_ps_desktop_stage.childrenIds` 移除；
  2. 将 `eu_L1_ps_nav` 的 `parentId` 改为 `"eu_L0_ps_workspace"`，并在 `eu_L0_ps_workspace.childrenIds` 中加入 `"eu_L1_ps_nav"`（检查此时 `eu_L0_ps_workspace.childrenIds.length <= 7`：共 4 个子节点 `eu_L3_ps_skip_entry`、`eu_L1_ps_nav`、`eu_L1_ps_stage`、`eu_L3_ps_system_dialog`，远小于上限 7！）；
  3. 同步更新 `eu_L1_ps_nav.epistemic.lineage.parentRefs` 为 `["eu_L0_ps_workspace"]`；
  4. 随后与其他模板一样按严格树深度重算全树 `level`（`eu_L1_ps_nav` → `L1`，`eu_L3_ps_rail_dock` → `L2`，`eu_L4_ps_rail_proximity` → `L3`）。

### 3.2 双轨旗舰 `flagship-edith-monitor/contract.json`
- 现状问题：4 个面板子控件被标为 `L2` 并挂在 `L2` 面板下：
  - `eu_L2_ed_channel_filter`（父 `eu_L2_ed_channel_panel: L2`）→ 校正 `level` 为 `"L3"`
  - `eu_L2_ed_channel_list`（父 `eu_L2_ed_channel_panel: L2`）→ 校正 `level` 为 `"L3"`
  - `eu_L2_ed_trace_feed`（父 `eu_L2_ed_primary_stage: L2`）→ 校正 `level` 为 `"L3"`
  - `eu_L2_ed_telemetry_reel`（父 `eu_L2_ed_metrics_dock: L2`）→ 校正 `level` 为 `"L3"`
- 保持 4 个节点的 `id`、`contentBrief`、`atomRefs`、`edges`、`replayPlan`、`LOCKED` 标记完全不变，确保前端 DOM 绑定、选择器与 100/100 语义健康分全部无缝衔接。

### 3.3 全量其余 22 套存在跳级/同级嵌套的 `legacy-html` 模板
涵盖全部 22 套：`v34-defined-aurora`、`flagship-kevin-fde`、`v34-code-xr`、`v34-haven-admin`、`v34-refract-crm`、`v34-ui-moments-36`、`v34-linear-workspace`、`v34-screen-studio`、`v34-family-fluid`、`v34-axiom-hud`、`v34-resend-dev`、`v34-raycast-cmd`、`v34-nothing-dot`、`v34-rauno-craft`、`v34-amie-collab`、`v34-weeksync-paper`、`v34-daylight-eink`、`v34-knob-hardware`、`v34-nogood-brutal`、`v34-data-charts-12`、`v34-live-activities`（以及已在 §3.1 处理的 `v34-poolsuite-os`）：
- 从 `rootId` 出发执行确定性树遍历（`depth(rootId) = 0`，`depth(child) = depth(parent) + 1`），将每个节点的 `level` 严格写为 `'L' + depth`；
- **逐套校验不变量**：
  1. 全树无孤立节点、无环、`childrenIds` 与 `parentId` 严格互逆；
  2. 全树最大深度 `<= 5`（`L0..L5`）；
  3. 任意显式 `templateSlot` 或匹配域 `slotSchemas` 角色的节点层级不变（`slot-root` 仍在 `L0`，`primary_surface` / `spatial_stage` / `scroll_narrative` / `widget_root` 仍在 `L1`）；
  4. 其余 8 套原本已完全合规的模板（如 `flagship-veltrix-revenue`、`flagship-talmo-studio`、`flagship-quadrupole-field`、`flagship-kinetic-loaders-18`、`flagship-atelier-os`、`flagship-kinetix-studio`、`flagship-spatial-editorial`、`flagship-scrolltide-3d`、`fluxbeam-kinetix`）保持原样零多余改动；
  5. 保持标准 2 空格 JSON 格式化与末尾换行。

## 4. 局部自检命令

运行纯 Node 自检脚本验证全仓 32 套模板 0 违规且 `git diff --name-only` 仅含 `contract.json`：
```powershell
node -e "
const fs = require('fs');
const path = require('path');
const root = 'apps/workbench/templates/v34';
const m = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
let totalViolations = 0;
for (const t of m.templates) {
  const c = JSON.parse(fs.readFileSync(path.join(root, t.projectId, 'contract.json'), 'utf8'));
  const byId = new Map(c.nodes.map(n => [n.id, n]));
  const seen = new Set();
  const walk = (id, d) => {
    if (seen.has(id)) throw new Error('cycle in ' + t.projectId);
    seen.add(id);
    const n = byId.get(id);
    if (!n || d > 5 || n.level !== 'L' + d) {
      totalViolations++;
      console.error('BAD', t.projectId, id, n?.level, 'expected L' + d);
    }
    for (const cid of n.childrenIds) walk(cid, d + 1);
  };
  walk(c.rootId, 0);
  if (seen.size !== c.nodes.length) throw new Error('orphan in ' + t.projectId);
}
if (totalViolations !== 0) process.exit(1);
console.log('ALL 32 TEMPLATES PASS STRICT EU LEVEL CONTINUITY');
"
git diff --name-only
```

## 5. 完成交付标准

- 全部 32 套模板自检 0 违规，仅修改 `apps/workbench/templates/v34/*/contract.json`（0 份 `template.html` 改动），提交干净 commit 后汇报 `orca orchestration worker-done`。
