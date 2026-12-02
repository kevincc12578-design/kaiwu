# SPEC_00_MASTER_CONTRACT — 开物 v3.6 旗舰项目语义重做与次世代内容生成（`v36-flagship-semantics-rebirth`）

> **变更 ID**：`v36-flagship-semantics-rebirth`  
> **状态**：Done（已合入 `master@bf4506c`，12/12 门禁全绿、5 套旗舰 100/100 语义与新旧同屏双人肉眼审图通过，于 2026-12-02 归档）  
> **目标仓**：`D:\orca库\开物v3.6`（当前基线 `3.6.0-phase2`，完成后规划升级至 `3.6.0-phase3` 并自动 `pnpm bump:version 3.6.0-phase3 --sync`）

---

## 0. 实证诊断：为什么必须重做旗舰项目语义与生成内容？

基于对 `apps/workbench/templates/v34/manifest.json` 全量 **32 套模板**（含 1 套 `chief_flagship`、9 套 `original_flagship`、5 套 `classic_flagship`、17 套 `sample`）的逐文件实查，发现制约“生成更好内容”的四大结构性病灶：

| # | 现状实证（2026-12-02 主线扫描） | 对内容生成的实质制约 |
| --- | --- | --- |
| **1. 语义与生成脱节（Tag Tree 陷阱）** | 32 套模板中 **30 套仍是 `legacy-html`**（`contract.json` 与 `template.html` 两张皮）；即便已升级 `v36-dual` 的 Veltrix 与 Talmo 也仅在 `L0` 根绑定了 1 个大壳组件（`compRefs=1`），`L1/L2` 子节点缺少内容意图、数据绑定键与子原语映射。 | 修改契约无法驱动真实内容演进，AI 无法仅读契约就理解“每个模块要表达什么业务故事、可视化原语是什么、为什么锁定”。 |
| **2. 13 套旗舰停留在 `3.5.0` 贫血语义** | 除 Veltrix、Talmo 外，其余 **13 套旗舰全部缺失 `visual` 域、全部 `replayPlan = 0`、全部 `witnessFile = null`、全部 3D 旗舰未声明 `renderBudgetTier`**；首席旗舰 `v34-defined-aurora`、`flagship-edith-monitor`、`flagship-quadrupole-field`、`flagship-kinetic-loaders-18`、`flagship-atelier-os` 均 `LOCKED = 0`；`v34-code-xr` 甚至 `edges = 0`。 | 缺锁区导致 AI 局部精修无法防退化；缺 `replayPlan` 导致核心交互流无真机实证；缺 `visual` 域导致构图/对比度/裁剪无门禁守护。 |
| **3. EU 节点命名方言林立，无统一语义本体** | `aurora` 用 `document.site / chapter.hero`，`edith` 用 `product / territory / region`，`kinetic-loaders` 29 个节点全用空泛的 `region.semantic / semantic.group`，`veltrix` 用 `uiux.workspace / uiux.metrics`。 | 缺少统一语义词典（Taxonomy），编译器与 MCP 工具无法跨旗舰做语义级推理、原语推荐与自动化质量体检。 |
| **4. 生成内容停留在 v3.5 静态展品水平** | 多数旗舰（如 61KB 的 `edith-monitor`、68KB 的 `quadrupole-field`、56KB 的 `kinetic-loaders-18`）尚未接入 `@kaiwu/theme-engine` 多调色板、`@kaiwu/layout-engine` FLIP 视图切换、Phase 2 反哺的 20 枚活体组件与深度业务交互。 | 视觉张力、数据叙事深度、实时调参/钻取体验及脱壳可移植 React 19 工程产出均未达到开物 v3.6 引擎上限。 |

---

## 1. 核心设计目标（EARS 句式）

- **RB-G1（统一语义本体与契约驱动内容）**：`WHEN` 任意旗舰项目声明或修改 `EUContractGraph` 时，`THE SYSTEM SHALL` 支持标准化的 `FlagshipSemantics`（领域、叙事弧、美学论点、质量门槛、子槽位原语映射）与节点级 `ContentBrief`（意图、实体、密度、视觉层级、数据绑定键 `dataBindingKey`、锁区理由 `lockRationale`），并由 `@kaiwu/compiler` 将契约中的 `narrative` 原子与节点内容语义实时透传给 `v36-dual` 组件，使**改契约直接驱动生成内容更新**。
- **RB-G2（语义质量自动体检门禁）**：`WHEN` 执行 `pnpm audit:semantics` 或 MCP `kaiwu_project_inspect` 时，`THE SYSTEM SHALL` 输出结构化 `semanticHealth` 报告，强制校验全部 `v36-dual` 旗舰满足：`schemaVersion === '3.6.0'`、激活 `visual` 域、无空泛方言 `nodeKind`（禁止 `region.semantic` / 裸 `region`）、≥2 个带 `lockRationale` 的 `LOCKED` 核心区、≥3 条具备可执行 `replayPlan` 的因果边、100% 渲染节点含 `contentBrief`、3D 节点必声明 `renderBudgetTier`、以及有效离线 Ed25519 `witness.json`。
- **RB-G3（Batch 1 · 5 套异构全语义 `v36-dual` 旗舰矩阵与次世代内容）**：`WHEN` 完成 Batch 1 交付时，`THE SYSTEM SHALL` 形成覆盖 **金融营收 / 建筑排程 / AI 集群可观测 / 单 WebGL2 物理空间场 / 工业物理动效展馆** 五大迥异品类的 `v36-dual` 旗舰矩阵，且每套重做旗舰必须通过“旧版 `template.html` vs 新版 `v36-dual`”同屏视觉与交互对标审图，实证内容深度、美学完成度与交互维度显著优于旧版，同时永久冻结保留原始 `template.html` 作只读性能对照。
- **RB-G4（零回归与三旧仓只读冻结）**：`THE SYSTEM SHALL` 保持三处只读旧仓（v3.3、v3.5、Scrolltide）及所有原始旗舰 `template.html` 零字节改动，全仓既有门禁（`w12`、`w34`、`phase2`、`mcp`）全部 0 回归，且所有新旗舰 100% 遵守 `@kaiwu/compiler` / `@kaiwu/theme-engine` / `@kaiwu/layout-engine` 零模板硬编码铁律。

---

## 2. 冻结契约：v3.6 旗舰语义本体与契约驱动渲染（`packages/core-contracts` & `packages/compiler`）

### 2.1 标准 `nodeKind` 语义词典（`packages/core-contracts/src/semantics.ts`）
冻结 6 大命名空间标准词典，兼容旧 `legacy-html` 模板但对所有升级的 `v36-dual` 旗舰强制校验：
- **壳层与导航**：`workspace.shell`、`chrome.topbar`、`chrome.brand`、`chrome.nav`、`chrome.search`、`chrome.action`
- **应用工作台**：`workbench.stage`、`workbench.kpi_strip`、`workbench.focal_metric`、`workbench.chart_panel`、`workbench.timeline_board`、`workbench.feed_list`、`workbench.inspector_panel`、`workbench.report_panel`
- **叙事与展陈**：`narrative.stage`、`narrative.hero`、`narrative.chapter`、`narrative.manifesto`、`narrative.specimen_grid`、`narrative.specimen_card`、`narrative.comparison_deck`
- **空间与 3D 舞台**：`spatial.webgl_stage`、`spatial.dom_proxy`、`spatial.parameter_console`、`spatial.fallback_stage`
- **浮层与反馈**：`overlay.dialog`、`overlay.drawer`、`feedback.toast`、`feedback.status_bar`

禁止出现在 `v36-dual` 旗舰中的空泛旧方言：`region.semantic`、`semantic.group`、`semantic.button`、裸 `product`、裸 `territory`、裸 `region`。

### 2.2 `ContentBriefSchema`（挂于 `EUContractNodeSchema` 可选字段 `contentBrief`）
```ts
export const ContentDensitySchema = z.enum(['hero', 'editorial', 'dense_data', 'ambient']);
export const VisualPrioritySchema = z.enum(['focal', 'primary', 'secondary', 'chrome']);

export const ContentBriefSchema = z.object({
  intent: z.string().min(4),
  domainEntities: z.array(z.string().min(1)).default([]),
  density: ContentDensitySchema.default('editorial'),
  visualPriority: VisualPrioritySchema.default('primary'),
  dataBindingKey: z.string().min(1).optional(),
  lockRationale: z.string().min(4).optional(),
  upgradeNotes: z.string().min(4).optional(),
});
export type ContentBrief = z.infer<typeof ContentBriefSchema>;
```
**`superRefine` 语义约束（仅对含 `flagshipSemantics` 的 `3.6.0` 契约强校验，保持旧模板 100% 兼容）**：
- 若 `contract.flagshipSemantics` 存在：
  1. 任意 `mutable === 'LOCKED'` 节点必须提供 `contentBrief.lockRationale`；
  2. `flagshipSemantics.slotComposition` 中的每个 `slotEuId` 必须指向契约内存在的渲染节点，且 `primitiveId` 必须符合 `@kaiwu/[a-z0-9-]+` 格式；
  3. 任意已渲染的 `DOM_SYNCED_3D` / `SCROLL_STAGE_3D` 节点必须显式声明 `spatial.renderBudgetTier`。

### 2.3 `FlagshipSemanticsSchema`（挂于 `EUContractGraphSchema` 可选字段 `flagshipSemantics`）
```ts
export const SlotCompositionEntrySchema = z.object({
  slotEuId: z.string().min(1),
  primitiveId: z.string().regex(/^@kaiwu\/[a-z0-9-]+$/),
  role: z.string().min(1),
});

export const FlagshipSemanticsSchema = z.object({
  domain: z.string().min(2),
  audience: z.string().min(2),
  narrativeArc: z.array(z.string().min(4)).min(2).max(8),
  artDirectionThesis: z.string().min(8),
  contentQualityBar: z.object({
    minInteractiveFlows: z.number().int().min(1),
    minDistinctStates: z.number().int().min(2),
    supportsMultiPalette: z.boolean(),
    supportsDualTheme: z.boolean(),
    supportsLayoutFlip: z.boolean(),
  }),
  slotComposition: z.array(SlotCompositionEntrySchema).default([]),
});
export type FlagshipSemantics = z.infer<typeof FlagshipSemanticsSchema>;
```

### 2.4 契约驱动内容透传接口（`@kaiwu/compiler` 通用升级，零模板特判！）
- 定义通用只读投影类型 `SemanticContentPayload`（放在 `@kaiwu/core-contracts`）：
  ```ts
  export interface SemanticContentPayload {
    readonly title: string;
    readonly domain?: string;
    readonly artDirectionThesis?: string;
    readonly narrativeAtoms: Readonly<Record<string, string | number | boolean | Record<string, unknown>>>;
    readonly nodeBriefs: Readonly<Record<string, {
      readonly name: string;
      readonly intent: string;
      readonly dataBindingKey?: string;
      readonly mutable: 'LOCKED' | 'SLOT_ONLY' | 'OPEN';
    }>>;
  }
  ```
- `packages/compiler/src/runtime-entry.tsx` 与 `packages/compiler/src/scaffold.ts`：
  - 新增纯函数 `extractSemanticContent(contract): SemanticContentPayload`（零模板 ID 判断！），统一作为 `semanticContent` prop 透传给任何自包含壳层组件（`SELF_CONTAINED_SHELL_IDS`）；
  - 在 `compileProjectScaffold` 导出独立 React 源码工程时，将其序列化为干净的 `src/lib/semantic-content.ts` 常量（零 `@kaiwu/*` 运行时依赖泄漏！）并传入 `<Component semanticContent={SEMANTIC_CONTENT} ... />`；
  - 所有 5 套 `v36-dual` 旗舰组件优先从 `semanticContent.narrativeAtoms` 读取主标题、副标题、摘要洞察与领域文案（缺省时优雅回退默认精雕文案），**真正实现“改契约 `atoms.narrative` → 重新编译 → 页面内容实机变化”！**

---

## 3. Batch 1 旗舰重做矩阵（5 套全语义 `v36-dual` 旗舰，覆盖 5 种截然不同的产品形态）

| 序号 | 旗舰 ID | 业务品类 & 主分支 | 重做定位 | 语义升级要点 | 次世代内容与交互升级要点 |
| --- | --- | --- | --- | --- | --- |
| 1 | `flagship-veltrix-revenue` | SaaS 营收驾驶舱 · `APP_WORKBENCH` | 已有 `v36-dual` **深语义补全** | 补全 `flagshipSemantics`、17 EU `contentBrief`、`slotComposition`（显式关联 `segmented-arc-gauge` & `rounded-stacked-bars`）、补全 4/4 `replayPlan`、接入 `semanticContent` | 保持像素 0 回归，支持经 `atoms.narrative` 实时替换品牌/看板标题与核心周期洞察摘要 |
| 2 | `flagship-talmo-studio` | 建筑工作室排程台 · `APP_WORKBENCH` | 已有 `v36-dual` **深语义补全** | 补全 `flagshipSemantics`、14 EU `contentBrief`、`slotComposition`（显式关联 `dependency-gantt-board`）、接入 `semanticContent` | 保持像素 0 回归，支持经 `atoms.narrative` 定制工作室名称、城市时区与排程周标语 |
| 3 | **`flagship-edith-monitor`** | **AI Swarm 集群轨迹判别台** · `APP_WORKBENCH` | **彻底重做升格 `v36-dual`**（旧 61KB HTML 冻结留作对照） | 升至 `3.6.0` + `uiux,visual`（12 规则）；16~18 标准化语义 EU；2 处 `LOCKED`（实时判别指标条 + 主轨迹流视图）含 `lockRationale`；4 条完整 `replayPlan` | 全新 `@kaiwu/edith-swarm-monitor`：接入 `@kaiwu/theme-engine`（4 色板：Obsidian Emerald / Telemetry Amber / Ice Cobalt / Paper Ink + 双模）与 `@kaiwu/layout-engine`（FLIP 切换 `Hall / Trace / Matrix` 三视图）、复用 `@kaiwu/exact-glyph-reel` 实时延迟/准确率跳数、多 Agent 轨迹因果时间轴与节点钻取、Tool-Call / Token 耗时火焰条、置信度筛选与实时流暂停/步进回放、焦点陷阱 Trace Inspector 抽屉 |
| 4 | **`flagship-quadrupole-field`** | **Quadrupole 四极电磁场空间舞台** · `NARRATIVE_SITE + 3d` | **彻底重做升格 `v36-dual`**（全仓首套 3D+Visual 双轨旗舰！） | 升至 `3.6.0` + `uiux,web,3d,visual`（18 规则）；显式声明 `renderBudgetTier: 'shader_single_pass'`（支持实时切换 `instanced_mesh`）；2 处 `LOCKED`（主四极场幕 + 物理参数校准区）；5 条完整 `replayPlan` | 全新 `@kaiwu/quadrupole-field-stage`：组合复用 `@kaiwu/single-pass-webgl2-stage` + `@kaiwu/exact-glyph-reel` + `@kaiwu/theme-engine`（4 光谱色板 + 双模）+ `@kaiwu/layout-engine`；实装实时可控四极场物理参数台（场强/谐波阶数/阻尼/Stage 0 Shader vs Stage 1 Instanced 磁感线切换）、`DOM_SYNCED_3D` 精准探针代理与磁通读数滚轮、4 幕滚动叙事章节、`<20ms` 精密等势线 SVG 降级、`reduced-motion` 定格场图与规格弹窗 |
| 5 | **`flagship-kinetic-loaders-18`** | **18 工业物理加载器动效展馆** · `NARRATIVE_SITE + kit` | **彻底重做升格 `v36-dual`**（终结 29 个 `region.semantic` 空洞旧语义！） | 彻底清零 `region.semantic`，重建工业动效本体；`3.6.0` + `uiux,web,visual`；2 处 `LOCKED`（全局共享 rAF 物理时钟条 + 18 标本核心展台）；4 条完整 `replayPlan`；显式 `slotComposition` 绑定 `@kaiwu/industrial-kinetic-loaders` | 全新 `@kaiwu/kinetic-loaders-gallery`：组合复用 `@kaiwu/industrial-kinetic-loaders` + `@kaiwu/theme-engine`（Swiss Paper / Anodized Dark / Oscilloscope Phosphor / Braun Signal 4 色板 + 双模）+ `@kaiwu/layout-engine`（FLIP 切换 `Matrix / Compare / Blueprint` 三展陈排布）；点击任意标本打开工业检视抽屉：实时调节倍速 `0.25x~2.5x`、描边精度与 `still` 静帧对照、实时预览并一键复制 **64 帧纯 CSS `@keyframes`** 与 **React 独立片段代码** |

> **Batch 2 演进路线图（纳入后续阶段，不在 Batch 1 膨胀风险）**：
> - `v34-defined-aurora`（429KB 首席磁流体多幕官网）双轨组件化重构（因体量超大建议独立单开专题 Wave）；
> - `flagship-kevin-fde`、`flagship-atelier-os`、`flagship-kinetix-studio`、`flagship-spatial-editorial` 及 5 套经典旗舰样板分批升级至 `3.6.0` 语义本体与 `v36-dual`。

---

## 4. 100% 物理目录互斥分工拓扑（1 管控 + 4 施工 = 5 可视化分支，两段式并发）

| 阶段 | 分支名 | 执行代理 / 模型 | 独占写白名单（0 文件交叉） | 核心交付 |
| --- | --- | --- | --- | --- |
| 管控验收 | `ctrl-v36-flagship-rebirth` | Antigravity | 集成胶水 + `packages/registry/src/runtime.ts`（3 处新壳层接线）+ `packages/registry/tests/registry.test.ts` + 根 `package.json` + 执行 `pnpm bump:version 3.6.0-phase3` | 调度 Sub-wave A/B、审查合入、签发 5 旗舰 `witness.json`、全量门禁 + **新旧同屏肉眼审图** |
| Sub-wave A (`#1`) | `rb-01-semantics-compiler` | Codex (`gpt-6.2-sol max`) | `packages/core-contracts/**`、`packages/compiler/**`、`packages/mcp-server/**`、`scripts/audit-flagship-semantics.ts` | 语义本体 Schema + `superRefine` + `extractSemanticContent` 零特判契约透传 + MCP `semanticHealth` + `audit-flagship-semantics.ts` |
| Sub-wave B (`#2`) | `rb-02-edith-kinetic` | Antigravity | `packages/registry/src/components/edith-swarm-monitor/**`、`packages/registry/src/components/kinetic-loaders-gallery/**`、`packages/registry/src/components/veltrix-revenue-dashboard/index.tsx`、`packages/registry/src/components/talmo-studio-workspace/index.tsx`、`apps/workbench/templates/v34/flagship-{veltrix-revenue,talmo-studio,edith-monitor,kinetic-loaders-18}/contract.json` | 精雕 Edith 与 Kinetic Loaders 18 两大 `v36-dual` 旗舰组件与语义契约 + 升级 Veltrix & Talmo 深语义与 `semanticContent` 消费 |
| Sub-wave B (`#3`) | `rb-03-quadrupole-3d` | Antigravity | `packages/registry/src/components/quadrupole-field-stage/**`、`apps/workbench/templates/v34/flagship-quadrupole-field/contract.json` | 精雕全仓首套 3D+Visual `v36-dual` 旗舰 `@kaiwu/quadrupole-field-stage`（单 WebGL2 Stage 0/Stage 1 实时调谐 + `<20ms` SVG 等势线降级）与 18 规则语义契约 |
| Sub-wave B (`#4`) | `rb-04-manifest-bench-gate` | Codex (`gpt-6.2-sol max`) | `apps/workbench/templates/v34/manifest.json`、`scripts/check-architecture.ts`、`scripts/benchmark-dual-export.ts`、`scripts/dual-export-probes.ts`、`tests/**` | 5 套 `v36-dual` 清单升级 + 5 旗舰基准探针 + 架构语义守卫 + `tests/verify_v36_rebirth_gate.ts`（含契约改内容验真与新旧双拍） |
