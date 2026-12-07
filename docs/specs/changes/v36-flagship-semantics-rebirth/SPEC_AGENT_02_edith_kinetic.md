# SPEC_AGENT_02_edith_kinetic — 重做 Edith 集群判别台与 Kinetic Loaders 18 展馆，并补齐 Veltrix & Talmo 深语义

> **施工分支**：`rb-02-edith-kinetic`（Sub-wave B 并发三路之一，基于已合入 `#1` 的集成分支）  
> **执行代理**：Antigravity（视觉美学 + 旗舰组件精雕主场）  
> **上位契约**：[SPEC_00_MASTER_CONTRACT.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-flagship-semantics-rebirth/SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务目标与美学标准

交付 **4 套旗舰的深语义与次世代内容升级**（2 套全新重做升格 `v36-dual` + 2 套既有 `v36-dual` 深语义与契约驱动升级），让每一套作品的视觉张力、信息层次与交互深度都明显超越 v3.5 原版：

1. **全新重做 `flagship-edith-monitor`（`@kaiwu/edith-swarm-monitor`）** — AI Swarm 集群轨迹判别指挥台；
2. **全新重做 `flagship-kinetic-loaders-18`（`@kaiwu/kinetic-loaders-gallery`）** — 18 款工业物理加载器瑞士展馆（组合复用 `@kaiwu/industrial-kinetic-loaders`）；
3. **深语义补齐 `flagship-veltrix-revenue` & `flagship-talmo-studio`** — 补全 `flagshipSemantics`、全节点 `contentBrief`、`slotComposition`、全部 4/4 `replayPlan`，并消费 `semanticContent` prop 实现“改契约即改文案内容”且像素 0 回归。

## 2. 独占写白名单（越界 1 行即判违规）

- **允许新建与修改**：
  - `packages/registry/src/components/edith-swarm-monitor/**`（全新组件）
  - `packages/registry/src/components/kinetic-loaders-gallery/**`（全新组件）
  - `packages/registry/src/components/veltrix-revenue-dashboard/index.tsx`
  - `packages/registry/src/components/talmo-studio-workspace/index.tsx`
  - `apps/workbench/templates/v34/flagship-edith-monitor/contract.json`
  - `apps/workbench/templates/v34/flagship-kinetic-loaders-18/contract.json`
  - `apps/workbench/templates/v34/flagship-veltrix-revenue/contract.json`
  - `apps/workbench/templates/v34/flagship-talmo-studio/contract.json`
- **绝对禁止触碰**：
  - **任何原始 `template.html`**（只读历史基准，严禁改动 1 字节！）
  - `packages/registry/src/runtime.ts`、`packages/registry/tests/registry.test.ts`（由管控总管统一接线防冲突！）
  - `packages/registry/src/components/quadrupole-field-stage/**`、`manifest.json`、`scripts/**`、`tests/**`

---

## 3. 详细视觉与技术规格（零省略）

### 3.1 全新重做旗舰：`@kaiwu/edith-swarm-monitor` + `flagship-edith-monitor/contract.json`

> 先只读研读 `apps/workbench/templates/v34/flagship-edith-monitor/template.html`，保留其“AI 集群轨迹判别与异常诊断”灵魂，在以下 5 个维度实现代际飞跃：

1. **视觉气质与 `@kaiwu/theme-engine`（4 套专业光学/仪器色板 + 深浅双模）**：
   - `obsidian-emerald`（默认深色 `#090B0E` 底、`#11151B` 卡片、`#10B981` 正常轨迹绿、`#F59E0B` 漂移警告、`#F43F5E` 幻觉阻断红，WCAG AA ≥ 4.5:1）；
   - `telemetry-amber`（温暖琥珀终端）、`ice-cobalt`（精密航空蓝）、`paper-ink`（高对比浅色工程纸面 `#F5F4F0` / `#FFFFFF` / `#121417`）；
   - 修正 5 层级联 `@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;`，0 `!important`，双减动效守卫；
   - `1440×900` 下顶栏高度 `<= 64px`（`headerRatio < 0.08`），首屏文档高度 `<= 1050px`（`firstFoldDocRatio < 1.18`，稳过 `V-01`！）。
2. **`@kaiwu/layout-engine` FLIP 三视图布局重排**：
   - 提供 `button[data-view-choice="hall|trace|matrix"]` 三视图切换，触发真实 WAAPI FLIP `fill: 'none'`：
     - **Hall（集群指挥总览）**：左侧多智能体频道与异常过滤列表 + 中央主轨迹 DAG 因果泳道与实时判断流 + 右侧实时指标读数（复用 `@kaiwu/exact-glyph-reel` 展示 p95 延迟、幻觉拦截率、活跃上下文数）与 Token / Tool-Call 耗时火焰条；
     - **Trace（因果轨迹深钻）**：展开完整单条 Multi-Agent 决策树（Planner → Retriever → Verifier → Critic）与每步证据引用/置信度条；
     - **Matrix（判别评估矩阵）**：6 组基准集群通道的通过率、延迟、漂移率、成本横向对比矩阵。
3. **更深交互与真实内容**：
   - 实时流控制按钮（`Live / Paused` + 单步回放 `Step +1`）；
   - 置信度/状态筛选（`All / Verified / Drift / Blocked`）+ 实时搜索框过滤通道与轨迹；
   - 点击任意轨迹或顶部 `Inspect Trace` 触发 `eu_L1_ed_inspector` 焦点陷阱抽屉（展示完整推理步骤、原始工具载荷摘要、`Escape` 关闭并精确还原焦点）；
   - 消费 `semanticContent.narrativeAtoms`（如 `ed.narrative.title`、`ed.narrative.subtitle`、`ed.narrative.verdict_banner`）实时驱动页面标题与态势摘要！
4. **重做 `flagship-edith-monitor/contract.json`（语义健康分 100/100）**：
   - `schemaVersion: '3.6.0'`, `revision: 'v36-0001'`, `activeDomains: ['uiux', 'visual']`；
   - 全节点淘汰旧 `product`/`territory`/`region`，采用标准 `nodeKind` 词典；
   - 完整 `flagshipSemantics`（含 `slotComposition` 显式声明 `@kaiwu/exact-glyph-reel`）；
   - 100% 渲染节点配齐 `contentBrief`；
   - 锁定 2 处核心区 `mutable: 'LOCKED'`（含 `lockRationale`）：核心判别指标区 + 主轨迹流视图区；
   - 配齐 4 条真机可执行 `replayPlan`（暂停/恢复流、过滤通道、打开抽屉、Escape 还原焦点）；
   - `manifest.ts` 声明完整 `shellMeta`（`styleId: 'kaiwu-edith-styles'`, `styleFilename: 'edith.css'`, `layered: true`, `selfContained: true`）。

### 3.2 全新重做旗舰：`@kaiwu/kinetic-loaders-gallery` + `flagship-kinetic-loaders-18/contract.json`

> 先只读研读 `apps/workbench/templates/v34/flagship-kinetic-loaders-18/template.html` 与已有原语 `packages/registry/src/components/industrial-kinetic-loaders/`。

1. **视觉气质（瑞士工业设计图谱 × Dieter Rams 仪表美学）**：
   - 消费 `@kaiwu/theme-engine` 4 套色板 + 深浅双模：`swiss-paper`（默认浅灰白纸 `#F5F4F0` / `#FFFFFF` / `#141517` / `#D9462F` 瑞士信号红）、`anodized-dark`（阳极氧化暗黑 `#0C0D10` / `#15171C` / `#F3F4F6` / `#F97316`）、`oscilloscope`（示波器磷绿 `#080E0C` / `#101B17` / `#34D399`）、`blueprint`（工程蓝图）；
   - 顶栏克制 `<= 68px`，全部文字对比度真过 WCAG AA（`V-02`）；修正 5 层 `@layer`，0 `!important`。
2. **复用 `@kaiwu/industrial-kinetic-loaders` + `@kaiwu/layout-engine` FLIP 三排布 + 交互检视抽屉**：
   - 提供 `button[data-layout-choice="matrix|compare|blueprint"]` 触发 WAAPI FLIP 布局重排：
     - **Matrix**：3 组 × 6 款 = 18 枚工业加载器标本卡片网格（每枚标注精确编号 `01..18`、物理模型分类、频率周期与单 rAF 同步驱动）；
     - **Compare**：并排双标本同频/倍速对比舞台（支持勾选任意 2 款标本放大同屏对比运动学曲线）；
     - **Blueprint**：等宽参数规格目录视图（一目了然全部 18 款的几何图元数、周期、SVG 字节数）；
   - 全局物理时钟条：倍速切换（`0.5× / 1.0× / 1.5× / 2.0×`）、分组筛选（`All / Orbital / Mechanical / Signals`）、`Still` 静帧对照开关（一键进入/退出减动效代表帧）；
   - **代码与动效检视抽屉（`eu_L1_kl_inspector`）**：点击任意 18 枚标本打开焦点陷阱抽屉（`Escape` 还原焦点），实时展示放大 SVG 标本、实时切换并复制 **64 帧纯 CSS `@keyframes`** 代码（调用 `exportLoaderCssKeyframes(id)`）与 **独立 React 组件代码片段**，彻底超越旧版！
   - 消费 `semanticContent.narrativeAtoms` 驱动展馆标题与策展导语。
3. **重做 `flagship-kinetic-loaders-18/contract.json`（语义健康分 100/100）**：
   - **100% 清除 29 个 `region.semantic / semantic.group / semantic.button` 旧方言**，全部迁移至标准 `nodeKind` 词典；
   - `schemaVersion: '3.6.0'`, `activeDomains: ['uiux', 'web', 'visual']`；
   - 完整 `flagshipSemantics`（`slotComposition` 显式绑定 `@kaiwu/industrial-kinetic-loaders`）；
   - 2 处 `LOCKED` 核心区（全局物理时钟栏 + 主展台网格容器）附 `lockRationale`；
   - 4 条可执行 `replayPlan`（倍速切换、分类筛选、打开标本检视抽屉、Escape 还原焦点）；
   - `manifest.ts` 声明完整 `shellMeta`（`styleId: 'kaiwu-kinetic-loaders-styles'`, `styleFilename: 'kinetic-loaders.css'`, `layered: true`, `selfContained: true`），`registryDependencies: ['@kaiwu/industrial-kinetic-loaders']`。

### 3.3 既有双旗舰深语义升格（Veltrix & Talmo）

- **`flagship-veltrix-revenue/contract.json` & `veltrix-revenue-dashboard/index.tsx`**：
  - 补全 `flagshipSemantics`（`slotComposition` 显式关联 `@kaiwu/segmented-arc-gauge` & `@kaiwu/rounded-stacked-bars`）、全部 17 EU 的 `contentBrief`（2 处 `LOCKED` 附 `lockRationale`）、补齐 `edge-vx-filter-movements` 与 `edge-vx-customize-focus` 的 `replayPlan`（达到 4/4）、添加 `atoms.narrative` 品牌/周期洞察原子；
  - `VeltrixRevenueDashboard` 接收可选 `semanticContent?: SemanticContentPayload`，优先读取 `narrativeAtoms` 中的品牌/标题/摘要（默认文本与 Phase 2 100% 相同，像素 0 回归！）。
- **`flagship-talmo-studio/contract.json` & `talmo-studio-workspace/index.tsx`**：
  - 补全 `flagshipSemantics`（`slotComposition` 显式关联 `@kaiwu/dependency-gantt-board`）、全部 14 EU 的 `contentBrief`（2 处 `LOCKED` 附 `lockRationale`）、添加 `atoms.narrative` 工作室元数据原子；
  - `TalmoStudioWorkspace` 接收可选 `semanticContent?: SemanticContentPayload` 并优雅消费，像素 0 回归！

## 4. 局部自检命令

```powershell
npx tsx scripts/audit-flagship-semantics.ts --project flagship-edith-monitor
npx tsx scripts/audit-flagship-semantics.ts --project flagship-kinetic-loaders-18
npx tsx scripts/audit-flagship-semantics.ts --project flagship-veltrix-revenue
npx tsx scripts/audit-flagship-semantics.ts --project flagship-talmo-studio
```
（并检查新建两个组件目录自身无 TypeScript 报错。）

## 5. 完成交付标准

- 全部改动严格位于白名单内，4 份契约语义健康分 100/100，原始 `template.html` 零字节改动；
- 提交干净 commit 后汇报 `orca orchestration worker-done`。
