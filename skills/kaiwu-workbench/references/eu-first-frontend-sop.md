# 开物 v3.7 · AI 强制 EU-First 前端施工与演化 SOP

> **适用对象**：所有在开物 v3.7 体系下承接后台应用、运营工作台、管理中台、数据看板、表单审批等前端 / UI/UX 任务的 AI 智能体（Antigravity / Codex / Claude / 自动化子代理）与验收工程师。  
> **唯一事实源**：`@kaiwu/core-contracts/eu3`（16 枚封闭原型 + 联合验收器）× `@kaiwu/theme-engine`（3×2 官方冻结皮肤）× `@kaiwu/registry/eu3-baseline`（17 枚 `.kwb-*` 隔离组件与 `EuAssemblyRenderer`）× `@kaiwu/compiler`（双轨编译）× `@kaiwu/verifier`（真机隔离证伪）× `apps/workbench`（`4360/4361` 人类单壳验收台）。

---

## 1. 接单第 0 秒 · 跨媒介总路由规则

开工前先判定目标媒介，严禁走错通道或另建平行孤岛目录：

| 用户任务类型 | 强制走的原版通道 | 绝对禁止的做法 |
| --- | --- | --- |
| **后台应用 / 工作台 / 管理中台 / 数据看板 / 表单审批** (`APP_WORKBENCH`) | **EU-First 装配单通道**：`kaiwu_eu_archetypes_list` → 纯 JSON `.eu3.json` → `kaiwu_eu_assembly_verify` → `kaiwu_eu_assembly_compile` | 严禁手写裸 React/Vue 页面壳；严禁新建孤立 starter 演示目录；严禁硬编码 `#hex`/`rgb`/`oklch` 色值或自由 CSS |
| **平面海报 / 风格 DNA 再创造 / 多尺寸社媒套图** (`GRAPHIC_DESIGN` / `EDITORIAL`) | `kaiwu_editorial_list` / `kaiwu_style_analyze` / `kaiwu_style_create` / `kaiwu_editorial_render` + 主体防膏药透明审计 | 严禁绕过 `midSubject` 锁区；严禁塞入未去背白底贴图 |
| **动态壁纸 / 2.5D HeadRig / 角色舞台** (`MOTION` / `LIVE2D`) | `kaiwu_scene_motion_render` / `kaiwu_live2d_decompose` + 透孔/补底/CCS 包络质检 | 严禁跳过 `dryRun: true` 或忽略 `NEEDS_INPAINT` 摆角限幅 |
| **重度空间 3D 官网 / 自定义微交互标本** (`NARRATIVE_SITE` / `SPATIAL_3D`) | `kaiwu_templates_list` + `kaiwu_registry_search` + `kaiwu_contract_lift` / `kaiwu_contract_patch` + `kaiwu_artifact_export` + `kaiwu_verify_run` | 严禁新造自包含巨石壳；严禁破坏一画布一 WebGL2 Context 与 `<20ms` SVG 降级 |

---

## 2. AI 强制 5 步硬施工闭环（`APP_WORKBENCH`）

### Step 1 · 查原版原型池与硬容量上限（严禁凭记忆编造）

调用原版 MCP（需启用完整模式 `KAIWU_V37_MCP=1`）或 CLI：

```json
// MCP: kaiwu_eu_archetypes_list
{ "mediaFamily": "APP_WORKBENCH", "includeSkinCatalog": true, "includeLimits": true }
```

```bash
# CLI 等价命令
kaiwu eu archetypes
```

确认返回的四份冻结事实：
1. **16 枚封闭原型池（`EU_ARCHETYPE_CATALOG`）**，永久归属 6 个封闭元槽（`work` / `surface` / `region` / `subject` / `content` / `decorator`）：
   - `work (L0)`：`eu.work.app`
   - `surface (L1)`：`eu.surface.shell`（必须 `LOCKED` 且附 ≥ 4 字 `lockRationale`）
   - `region (L2)`：`eu.region.nav`、`eu.region.header`、`eu.region.filter`、`eu.region.section`、`eu.region.detail`
   - `subject (L3)`：`eu.subject.metrics`、`eu.subject.table`、`eu.subject.board`
   - `content (L3–L4)`：`eu.content.tabs`、`eu.content.form`
   - `decorator (L4–L5)`：`eu.decorator.modal`、`eu.decorator.badge`、`eu.decorator.empty`、`eu.decorator.toast`
2. **硬容量上限（`EU_BASELINE_LIMITS`）**：
   - 标题 `≤ 36` 字、副标题 `≤ 72` 字；
   - KPI 指标卡 `1..4` 张；数据表 `1..6` 列；看板 `1..4` 列；
   - Tab `≤ 5` 项；筛选选项 `≤ 6` 项；表单域 `≤ 8` 个；详情元数据 `≤ 10` 项；状态动作 `≤ 4` 项；导航项 `≤ 12` 项。
3. **3 套官方冻结皮肤 × 明暗 6 组**：`kaiwu-paper`（默认开物宣纸）、`linear-obsidian`（深墨冷靛）、`daylight-ink`（纸墨护眼），均支持 `light` / `dark`，对比度全部实测 `>= 4.5:1`。
4. **5 类标准工程边与 7 类确定性绑定**：
   - 边类型：`compose`、`constrain`、`reference`、`account`、`joint_verify`；
   - 边绑定：`header_opens_modal`、`tab_filter`、`filter_target`、`row_opens_drawer`、`modal_appends_record`、`lock_protects_record`、`metric_accounts_records`（5 公式：`count` / `sum` / `pending_count` / `blocked_count` / `verified_ratio`）。

---

### Step 2 · 编写纯 JSON EU 3.0 装配单（`*.eu3.json` · 0 行 TSX / 0 行 CSS）

**先执行 [前端基础设计规范](frontend-design-standard.md)。** 可选的 `support.header.subtitle`、区块 `config.subtitle`、指标 `caption` 默认省略。仅在单位、范围、时区或统计口径影响判断时补充。保留必填空态描述、表格的读屏标题和锁定依据。核对组件自动生成的提示和计数。

严格遵循 `schemaVersion: "3.0.0-eu-assembly"`，严格遵守 **支撑 (`support`) ⊥ 作用 (`edges` / `mutability`) ⊥ 表达 (`skin` / `theme` / 16 原型)** 三元正交分离：

1. **`units`**：唯一 L0 根（`parentEid: null`）→ L1 `eu.surface.shell`（`LOCKED`）→ 严格逐级连续 `L2..L5`、单父无环、全用白名单 `archetypeId`、人类可读 `label`（严禁裸 `eu_L*` 展示名）；凡 `mutability: "LOCKED"` 必须提供 `lockRationale`（≥ 4 字）。
2. **`edges`**：声明完整交互与约束闭环；严禁对同一指标重复建立 `account` 边（防双计）；严禁无 `approvalChannel` 指向 `LOCKED` 节点的写动作边。
3. **`support`**：纯业务 JSON 数据；**严禁**在 `support` 或 `unit.config` 中塞入任何颜色字面量（`#hex` / `rgb()` / `oklch()`）、像素尺寸、CSS 属性名（`customCss` / `style` / `backgroundColor` / `fontSize` / `padding` 等）。

---

### Step 3 · 提交原版联合验收并按精准归因收敛

调用 `kaiwu_eu_assembly_verify({ document })`（或 `{ assemblyPath }`，CLI 为 `kaiwu eu verify --file <path>`）。
**严禁带着红灯尝试编译！** 若 `ok: false`，严格按 `attribution` 分类收敛后复验：

| 归因 (`attribution`) | 视觉桶 | 典型触发原因 | 唯一合法修正方式 |
| --- | --- | --- | --- |
| `support_infeasible` | `⊥_D` | 标题 > 36 字、KPI > 4 张、表列 > 6 列、看板 > 4 列、字段超限 | 精简业务信息密度，切回 `EU_BASELINE_LIMITS` 最小充分支撑 |
| `joint_infeasible` | `⊥_D` | 缺失根骨架/数据载体或父子联合布局冲突 | 补齐 `eu.work.app + eu.surface.shell + eu.region.header` 与 `table/board` 载体 |
| `action_forbidden` | `⊥_A` | 无 `approvalChannel` 直写 `LOCKED` 节点，或 `LOCKED` 缺 `lockRationale` | 补齐受控 `approvalChannel` 约束边与清晰锁定理由，绝不私自把锁区改为 `OPEN` |
| `update_pollution` | `⊥_A` | `unit.config` 或 `support` 夹带 `customCss` / `color` / `#hex` / 内联 CSS | 彻底清除样式覆写键与色值，仅保留原型白名单语义键 |
| `H_bind` | `H_bind` | 悬空 `supportKey`、悬空边端点、或同一 KPI 重复 `account` 双计 | 核对端点 `eid` 与 `supportKey` 绑定；消除重复计账边（见第 3 节） |
| `H_cut` | `H_cut` | 使用了不在 16 原型池内的私造 `archetypeId` 或结构越界 | **立即停止私造原型**，触发第 3 节 `H_cut` 受控扩池演化规程 |

---

### Step 4 · 原版双轨编译 + 隔离真机证伪 + 注入原版工作台

验收 `ok: true` 后，调用 `kaiwu_eu_assembly_compile`：

```json
{
  "assemblyPath": "/abs/path/to/my-app.eu3.json",
  "target": "dual",
  "outDir": "/abs/path/to/dist-eu-app",
  "fontMode": "inline",
  "renderMode": "prerender",
  "runVerify": true,
  "shotsDir": "/abs/path/to/shots",
  "registerInWorkbench": true
}
```

编译器内部执行 4 重不可绕过闭环：
1. **短路复验**：再次运行唯一内核 `verifyEuAssembly(doc)`，任何违规直接返回 `isError: true, code: "EU_ASSEMBLY_REJECTED"`，**0 文件落盘**；
2. **轨道 A（独立 React + Vite 源码包，`<outDir>/react-source`）**：内联自包含 `src/baseline/**`、`src/eu3/**`、`src/engines/theme-engine.ts`、真 SHA-256 `src/baseline/baseline.lock.json` 与零依赖守卫 `scripts/check-eu-lock.mjs`，强断言 **0 `@kaiwu/*` 导入与依赖**，可通过 `pnpm check:eu-app --root <outDir>/react-source` 全门禁；
3. **轨道 B（零外链离线单文件 HTML，`<outDir>/single-file-html`）**：SSR 首屏直出 + 客户端水合 + 离线 WOFF2 内联字体 + 0 外网请求；
4. **真机证伪 & 工作台直开登记**：自动复用 `@kaiwu/verifier` 跑 1440 / 768 / 390 三断点 0 溢出、顶栏 48px、0 `duplicateEuIds`、WCAG AA 对比度并签发 Ed25519 Witness；同时原子写入 `<dataDir>/eu-assemblies/<projectId>.eu3.json` 与原版 `RevisionStore`，立即可在 `http://127.0.0.1:4360` 顶栏「AI 装配工程」首位直开审查！

---

### Step 5 · 离线验签、实拍审图与人类单壳验收签收

在最终界面按 [前端基础设计规范](frontend-design-standard.md) 第 5 节逐项复核。装配通过不代表文案和视觉已签收。

1. AI 逐张查验 `shotsDir` 产出的 5 张真实截图（`1440_default` / `1440_interactive` / `1440_alt_theme` / `768_tablet` / `390_mobile`），并调用 `kaiwu_witness_verify` 确认 Ed25519 离线验签通过；
2. 在原版工作台 `http://127.0.0.1:4360`（预览隔离域 `4361`）打开该项目，供人类核对 6 槽 EU 骨相、8 组 `TraitCardStack`、5 态证据与皮肤切换效果；
3. 通过 `kaiwu_visual_review_signoff` 与全应用唯一 `<dialog>`（`BoundaryApprovalSheet`）完成最终人工视觉签收与边界放行。

---

## 3. `H_cut`（切分未定）与 `H_bind`（绑定未定）演化规程

当业务需求与既有 16 枚封闭原型池或边绑定关系出现张力时，**严禁静默降级、绕过基线手搓裸页面或私改锁区**，必须按 EU 3.0 演化规程处理：

### 3.1 `H_bind`（绑定未定）处置协议
- **识别信号**：单元边界清晰，但字段归属、口径聚合、或锁区写审批路径存在多种合理解释（例如“修改单价后是否同步重算已锁定历史单据”）。
- **处置动作**：
  1. 先判断是否存在在所有剩余解释下均安全的保守动作；
  2. 若不存在，提出 EU 3.0「最小区分一问」向人类确认绑定语义；
  3. 在获得确认前，将该单元 `evidenceState` 显式标为 `pending`（映射 `unknown`），保留草稿可视化试算，自动阻断正式导出与提交。

### 3.2 `H_cut`（切分未定）受控扩池协议
- **识别信号**：现有 16 枚标准原型组合确实无法表达某类高复用领域载体（例如需要可拖拽排程甘特图、实时拓扑画布等）。
- **处置动作（四步受控 PR 升级基线，绝不破墙）**：
  1. **先查复用库**：调用 `kaiwu_registry_search` 检查既有 68 枚原版活体组件（如 `DependencyGanttBoard` / `SegmentedArcGauge` / `ExactGlyphReel`）是否已提供现成原语；
  2. **登记内核契约**：在 `packages/core-contracts/src/eu3/archetypes.ts` 登记新 `EuArchetypeSpec`（明确 `metaSlot` / `defaultLevel` / `supportContract` / `limits` / `allowedFutureActions` / `falsifiers`），并在 `assembly-bridge.ts` 映射标准 `nodeKind`；
  3. **落位隔离实现**：在 `packages/registry/src/eu3-baseline/` 实现 `.kwb-*` 隔离组件（100% 消费 `--kw-*` 令牌，0 硬编码色，6 组皮肤对比度 `>= 4.5:1`，0 `transition: all`）；
  4. **正反双测与门禁合入**：在 `joint-verifier.ts` 与测试中补齐正反例验收规则，跑通 `pnpm check:arch` 与 `node scripts/check-uiux-guards.mjs --strict-no-island` 后，所有后续 AI 立即共享新原语。

---

## 4. 错题沉淀回基线与反孤岛铁律

- **错题必须改规则**：凡实机证伪或审图打回的缺陷（如对比度不足、紧凑列折行、指标双计），必须按「事实 → 最小反例 Fixture → 条件规则 → 归因」入账，并反向硬化进 `theme-engine`、`eu3-baseline`、`joint-verifier` 或看门狗门禁，配正反双测永久防复发。
- **永久反孤岛红线（`NO_ISOLATED_BASELINE_STARTER`）**：严禁在主仓旁再建孤立演示目录、外部脚手架初始化脚本或独立演示端口入口；全部 EU-First 基线能力均由原版核心包、双轨编译器、原版 MCP/CLI 与 `4360/4361` 单壳工作台统一承载。
