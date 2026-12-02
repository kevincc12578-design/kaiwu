# SPEC_AGENT_03 · 工作台 EU 语义树六档语义色阶与图例升级（Wave 1）

## 1. 任务唯一目标
升级开物工作台左侧 `EU 语义骨架 (L0~L5)` 面板的视觉层级区分度与信息可读性：
1. 将 `apps/workbench/src/styles.css` 中的 `.kw-eu-level[data-level="L0..L5"]` 从原先同色砖红透明渐变升级为 **6 档高辨识度语义色系**（严格按 `SPEC_00` 第 5.1 节的浅/深双模精确 Hex 色值）；
2. 在 `apps/workbench/src/components/LeftExplorer.tsx` 投影树顶部新增紧凑单行 `L0–L5` 色阶图例条（产品/分区/区域/组件/功能/原子），并强化每个节点与徽章的悬浮 `title`（含 `nodeKind` 与 `id`）；
3. 同步补充/核对工作台前端单元测试。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：
  - `docs/specs/changes/v36-batch2-full-upgrade/SPEC_00_MASTER_CONTRACT.md`（重点第 5.1 节）
  - `apps/workbench/src/components/LeftExplorer.tsx`
  - `apps/workbench/src/styles.css`
  - `apps/workbench/tests/` 中现有前端单测
- **独占白名单（仅允许修改以下文件）**：
  - `apps/workbench/src/components/LeftExplorer.tsx`
  - `apps/workbench/src/styles.css`
  - `apps/workbench/tests/` 中与 `LeftExplorer` 相关的测试文件（或新增 `apps/workbench/tests/left-explorer-levels.test.ts`）
- **严禁触碰黑名单**：
  - 严禁触碰 `apps/workbench/server/*`、`apps/workbench/templates/*`、`packages/*`、`scripts/*`、`tests/*`。

## 3. 现状与精确代码锚点
- `apps/workbench/src/styles.css` L268–L285：当前 `.kw-eu-level[data-level="L0..L4"]` 仅通过 `--kw-eu-level-tint: 45%..9%` 混入同一种 `--kw-accent`，导致 `L0~L5` 肉眼几乎都是同色粉红，且 `L5` 未独立定义。
- `apps/workbench/src/components/LeftExplorer.tsx` L39–L46 定义 `EU_LEVEL_LABELS`，L243–L313 渲染 `L0~L5` 投影树。

## 4. 精确视觉与交互契约（零省略）

### 4.1 `apps/workbench/src/styles.css` 精确双模色值
在 `.kw-eu-level` 区块实现浅色（默认 / `:root` / `html[data-theme="light"]`）与深色（`html[data-theme="dark"]`）完整 6 档语义色系：

- **Light 模式**：
  - `L0`: `color: #ffffff; border-color: #1e293b; background-color: #1e293b;`
  - `L1`: `color: #1d4ed8; border-color: #93c5fd; background-color: #dbeafe;`
  - `L2`: `color: #0f766e; border-color: #5eead4; background-color: #ccfbf1;`
  - `L3`: `color: #b45309; border-color: #fcd34d; background-color: #fef3c7;`
  - `L4`: `color: #6d28d9; border-color: #c4b5fd; background-color: #ede9fe;`
  - `L5`: `color: #475569; border-color: #cbd5e1; background-color: #f1f5f9;`
  - `mismatch`: `color: #b91c1c; border-color: #dc2626; background-color: #fee2e2;`
- **Dark 模式**（`[data-theme="dark"] .kw-eu-level[data-level="..."]`）：
  - `L0`: `color: #0f172a; border-color: #f8fafc; background-color: #f1f5f9;`
  - `L1`: `color: #93c5fd; border-color: #2563eb; background-color: #172554;`
  - `L2`: `color: #5eead4; border-color: #0d9488; background-color: #134e4a;`
  - `L3`: `color: #fcd34d; border-color: #d97706; background-color: #451a03;`
  - `L4`: `color: #c4b5fd; border-color: #7c3aed; background-color: #2e1065;`
  - `L5`: `color: #cbd5e1; border-color: #475569; background-color: #1e293b;`
  - `mismatch`: `color: #fca5a5; border-color: #ef4444; background-color: #450a0a;`
- 补充紧凑图例条类 `.kw-eu-legend`（flex wrap 紧凑单行，`gap: 4px`，`padding: 5px 10px`，`border-bottom: 1px solid var(--kw-border)`，字体 `10px`，绝不挤占主树区域高度）。

### 4.2 `apps/workbench/src/components/LeftExplorer.tsx`
1. 在 `activeDomains + 7 区段原子计数` 区块与 `L0~L5 投影树` 之间，新增只读语义层级图例栏 `<div className="kw-eu-legend" aria-label="EU 层级色阶说明">`，遍历 `(['L0', 'L1', 'L2', 'L3', 'L4', 'L5'] as const)` 渲染小胶囊：`<span className="kw-eu-level kw-mono text-[9.5px] font-semibold px-1 py-0.25 rounded border" data-level={lv}>{lv} {EU_LEVEL_LABELS[lv]}</span>`；
2. 保留既有 `mismatch` 校验逻辑（`data-level-mismatch={mismatch ? 'true' : undefined}` 与 `${level}≠${expectedLevel}` 显式红警）；
3. 强化节点名称悬浮提示：`title={`${row.node.name} · ${row.node.nodeKind} (${row.node.id})`}`，方便用户在只看简洁中文名的同时，鼠标悬浮一眼看到 `nodeKind` 与底层 `id`。

## 5. 逐步施工步骤
1. 先查阅 `apps/workbench/src/styles.css` 顶部的 `[data-theme="dark"]` 选择器写法，确保与工作台现有深色主题机制 100% 一致；
2. 更新 `apps/workbench/src/styles.css` 中的 `.kw-eu-level` 六档双模色值及 `.kw-eu-legend` 样式；
3. 更新 `apps/workbench/src/components/LeftExplorer.tsx`，加入 `L0~L5` 图例条与增强 tooltip；
4. 在 `apps/workbench/tests/` 中新增或更新单测，验证 `styles.css` 含全部 `L0..L5` 浅/深双模规则且各档色值互不相同、`LeftExplorer` 保留 `mismatch` 告警与 `L0..L5` 图例。

## 6. 边界条件与严禁事项（Don'ts）
- 严禁在 CSS 中写 `!important`；
- 严禁破坏工作台左栏 `220px`~`280px` 宽度下的布局溢出（图例允许自然 wrap 且 0 水平滚动条）；
- 严禁修改 `TopBar.tsx` 或任何服务端文件；免跑全量构建与重门禁。

## 7. 秒级自检指令
```powershell
pnpm --filter @kaiwu/workbench typecheck; pnpm --filter @kaiwu/workbench test
```

## 8. 极简完工回执格式
完工后在当前子分支将白名单改动 `git add` & `git commit -m "feat(workbench): upgrade LeftExplorer EU L0-L5 semantic palette and legend"`，确认 `git status --short` 干净，向管控 AGY 发 `worker_done`（3~5 行：分支名、commit SHA、改动文件清单与 workbench typecheck/test 结果）。
