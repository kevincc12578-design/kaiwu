# SPEC_AGENT_03 · Wave 2 三套深色工程/遥测/算力旗舰像素级复原（`fid2-03-linear-axiom-kinetix`）

> 适用施工分支：`fid2-03-linear-axiom-kinetix`（`codex / gpt-6.2-sol / max`）
> 负责 3 套深色工程工作台旗舰：`v34-linear-workspace`、`v34-axiom-hud`、`flagship-kinetix-studio`

---

## 1. 独占白名单与黑名单

- **允许修改（仅限以下路径）**：
  - `packages/registry/src/components/linear-issue-workspace/**`
  - `packages/registry/src/components/axiom-telemetry-hud/**`
  - `packages/registry/src/components/kinetix-compute-studio/**`
  - `apps/workbench/templates/v34/v34-linear-workspace/contract.json`
  - `apps/workbench/templates/v34/v34-axiom-hud/contract.json`
  - `apps/workbench/templates/v34/flagship-kinetix-studio/contract.json`
- **严禁触碰（违者直接 `REJECT`）**：
  - 全部 32 份 `apps/workbench/templates/v34/*/template.html`
  - 全部 `witness.json`（本地可跑 `pnpm sign:manifest` 实测，但提交前**必须** `git checkout -- apps/workbench/templates/v34/*/witness.json` 还原）
  - 其余组件目录、`apps/workbench/src/**`、`apps/workbench/server/**`、`rust/**`

---

## 2. 逐套像素级 1:1 复原规范

### 2.1 `v34-linear-workspace`（Linear · `https://linear.app`）
- **视觉真源**：
  - `apps/workbench/templates/v34/v34-linear-workspace/template.html`
  - `D:\gemini库\开物v3.3\cases\linear_workspace_web\frames\ref_ln_desktop.png`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-v34-linear-workspace.png`
- **必须根治的失真缺陷**：
  1. **恢复全高 100vh 贴边 `78px` 左窄栏 + 深墨黑配色**（根治 `styles.ts:41-68`、`linear-theme.ts:27-31`）：去掉根容器四周多余 padding 与悬浮 60px 卡片化改造，恢复贴边 `78px` 极黑窄栏（`#0b0c0e`、L 徽标 + 4 磁吸路由图标 `ISS/ISO/DIFF/CYC` + 底部 `42`）；恢复原版 `#08090a` 背景、`#101216` 面板、`#20232b` 1px 细线、`#5e6ad2` 靛蓝与顶部 `rgba(94,106,210,0.12)` 径向微晕；
  2. **清理顶栏侵入式 `<Appearance>` 切换条**（根治 `index.tsx:103-120, 262-271`）：顶栏仅保留原版标题 + 3/4 路由 Tab + `Linear Agent: On` & `New Issue` 按钮，外观/主题/色板/布局交由 props / `SET_PARAMS` 驱动；
  3. **100% 恢复底部全宽通栏 `Interactive Code Diff`**（根治 `styles.ts:147-156`、`index.tsx:272-301`）：中段保持 2 列 `1.05fr : 1fr`（左等轴系统拓扑 SVG + 右 Sprint Execution 议题队列），**底部通栏跨满两列呈现全宽左右分栏 `Interactive Code Diff`**（内置 All/In Progress/Done 筛选 + Diff Theme + Split View + Export Sprint CSV）；将原本强行并列砍掉半宽的 Cycle 统计块收敛进顶部精简指标徽章或底栏页脚/Cycle 视图中（保证所有 EU 唯一可见挂载且绝不切窄底部 Code Diff！）；
  4. **契约与因果边必保**：24 EU 全量挂载、5 条 `replayPlan`（`edge-ln-route-diff`, `edge-ln-isometric-card`, `edge-ln-diff-card`, `edge-ln-open-dialog`, `edge-ln-return-focus`）与 12/12 双产物门禁全绿。

### 2.2 `v34-axiom-hud`（Axiom · `https://axiom.co`）
- **视觉真源**：
  - `apps/workbench/templates/v34/v34-axiom-hud/template.html`
  - `D:\gemini库\开物v3.3\cases\axiom_hud_web\frames\ref_axiom_desktop.png`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-v34-axiom-hud.png`
- **必须根治的失真缺陷**：
  1. **恢复深黑 56×56px 坐标网格画布 + 透明无边框营销顶栏 + 大号左对齐 Hero**（根治 `index.tsx:106-124, 245-257`、`styles.ts:30-43, 68-74`）：
     - 背景恢复 `#050608` + 56×56px 暗线网格；
     - 顶栏彻底去除实体底框与硬塞的 `#ax-theme-toggle` / 3 色板圆点 / 3 布局切换条，恢复原版 `AXIOM` 三角橙横标 + 居中 5 链（`Platform / Solutions / Use cases / Pricing / Docs`）+ `Sign in` & 橙色 `#e8642c` `Start free →`；
     - Hero 恢复 `max-width: 720px` 大号标题 `The modern / machine data platform.`（`clamp(34px,4vw,54px)`）+ 副文案 + 橙色 `Start free →` & 暗色 `Talk to sales`，删除多余装饰性 `.ax-raster` SVG；
  2. **100% 复原一体化单外壳通栏 `.query-hud`（通栏 APL 编辑器 + 通栏 16 柱橙色直方图 + 通栏 6 列日志表）**（根治 `styles.ts:75-78, 106-115`、`index.tsx:253-291`）：
     - 彻底取消左右双栏拆分！单外壳从上到下垂直贯通：
       - 顶边 5 个 HUD Tabs（选中顶部 2px `#e8642c` 橙条）；
       - Controls 工具行（Builder/Editor 切换 + 时间窗 + 白底黑字 `▶ Run` + 右侧紧凑执行统计）；
       - **全宽通栏 APL 编辑器**（左 40px 行号 + `#93c5fd` 浅蓝 APL 语句）；
       - **全宽通栏 Results 区**（服务过滤栏 → **全宽 16 柱橙色直方图 `.bar-grid` `height: 92px`** → **全宽 6 列日志表**）；
     - 保持 `ExactGlyphReel` 零调试标，将扫描速率等指标紧凑排在 Results 标题右侧，严禁再次切分挤窄 16 柱橙色直方图；
  3. **契约与因果边必保**：20 EU 全量挂载、5 条 `replayPlan`（`edge-ax-run`, `edge-ax-builder`, `edge-ax-service`, `edge-ax-open`, `edge-ax-focus`）与 12/12 双产物门禁全绿。

### 2.3 `flagship-kinetix-studio`（Kinetix Studio · 推理与算力中枢）
- **视觉真源**：
  - `apps/workbench/templates/v34/flagship-kinetix-studio/template.html`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-flagship-kinetix-studio.png`
- **必须根治的失真缺陷**：
  1. **100% 复活独立 `64px` 简洁暗黑控制平面吸顶栏 + 剥离侵入切换条**（根治 `index.tsx:517-532`、`styles.ts:77-96, 270-276`）：
     - 左固定吸顶黑曜石导轨 `220px`（折叠 `68px`，过渡时长 `<= 200ms`）；
     - 右侧顶部恢复独立 `64px` 简洁暗黑控制平面顶栏：左侧 `控制平面 / 总览` + 呼吸绿点 `8/8 节点在线`，右侧仅留 3 枚业务按钮（`重播动效`、`命令盘 ⌘K`、琥珀主按钮 `#f2a950` `下发压测`）；
     - 彻底移除顶栏硬塞的 `#kx-theme-toggle` / `<select className="kx-palette">` / `.kx-layouts`（由 props / `SET_PARAMS` 驱动）；
  2. **恢复黑曜石暖琥珀/冰蓝径向光晕与 20px 点阵氛围、正确列比例与底栏队列双大号预测卡**（根治 `styles.ts:67-76, 97-108`、`index.tsx:178-197`）：
     - 恢复 `--obsidian: #0d0e11` + 暖琥珀/冰蓝径向光晕与 20px 微妙点阵底纹；
     - 主舞台 `max-width: 1560px`，恢复 `stage-heading` 东亚 3 可用区范围胶囊 + `hero-grid` **`1.7fr : 1fr`** + 4 列 KPI + 底部 `lower-grid` **`1.55fr : 1fr`**；
     - 底部右侧**推理队列卡**恢复原版 `.queue-predictions` 预计 P95 延迟 + 显存占比双大号仪表预测格 + P0/P1/P2 配额表 + 压测任务条；
  3. **契约与因果边必保**：24 EU 全量挂载、5 条 `replayPlan`（`kx-collapse-rail`, `kx-select-load`, `kx-toggle-acceleration`, `kx-open-nodes`, `kx-command-return-focus`）与 12/12 双产物门禁全绿。

---

## 3. 轻量自检与交付标准（必须全部退出码 `0`）

1. `pnpm --filter @kaiwu/registry typecheck`
2. 3 套严格语义审计全部 `100/100`
3. 实测 `pnpm sign:manifest -- --project v34-linear-workspace,v34-axiom-hud,flagship-kinetix-studio` 全部双产物 `12/12 PASS`，随后**务必执行 `git checkout -- apps/workbench/templates/v34/v34-linear-workspace/witness.json apps/workbench/templates/v34/v34-axiom-hud/witness.json apps/workbench/templates/v34/flagship-kinetix-studio/witness.json` 还原 witness**！
4. 确认三断点零横向溢出、零外链、零调试标、`git status` 洁净且 100% 落在白名单内；提交清晰 commit 后回报 SHA 与实测摘要（禁启常驻服务）。
