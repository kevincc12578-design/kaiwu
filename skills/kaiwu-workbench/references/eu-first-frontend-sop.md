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

先查原型、组件和可运行实案。用 `kaiwu_registry_search` 搜目标构件，`kaiwu_templates_list` 定位同类工作台，打开模板实际页面或现成成品，核对相同宽度、状态、长名称和操作路径。可直接复用已注册的实现时优先复用。只借布局时将其映射回现有原型、令牌和交互。记录适用范围，不把参考图、组件名或工程解释放到业务页上。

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

可从[来料质检装配单](../assets/incoming-inspection.eu3.json)复制一份作为表格起点。它保留了原样例的 14 个单元和 12 条声明关系，含筛选、封样锁定、详情、新建和联动计数。换成实际业务时同步更换工程编号、数据、锁定依据和指标口径。试用数据不得用于正式验收。数值表单字段可按业务需要显式声明 `min`、`max`、`integer`，避免把无法入账的值计入汇总。

**表格组合实例**。在 `eu.work.app` 的 `config` 中选择 `"layout": "ledger"`。已有工程省略即可保留原组合。仅用于表格，不能套用到看板。 完整原型目录的 `layoutPresets` 提供样例相对仓库的路径和 `references` 对应的模板编号。`reuse: "shared"` 表示共用组件，`reuse: "layout"` 仅表示参考布局。

- Talmo Studio 的反相首项和分段筛选用现有 `MetricCardStrip`、`FilterBar` 承载。将主读数放在首项，筛选不重写全量指标。在输入框外按 `/` 聚焦搜索，窄屏保留筛选和排序。
- Refract / Haven 与台账共用 `OrbitProgressGraphic`。放行比例的分子和分母来自同一 `verified_ratio` 关系。零样本显示无样本，和有样本但零通过分开。Veltrix 短柱只比较原始记录里的数量，禁止附会时间走势。
- Linear 的层级用于行内编号、名称和状态。可给 `support.table.columns[]` 中的文本或等宽列配置 `secondaryField`，仅引用该表已声明的详情字段，不重复主列或另一副字段。批次下显示到货日，物料下显示规格。只有应参与搜索的字段才加入搜索关系。
- 本地模板见 `apps/workbench/templates/v34/` 下的 `flagship-talmo-studio`、`v34-refract-crm`、`v34-linear-workspace`、`flagship-veltrix-revenue`。可在规范「改版对照」展开「查看库内原件」。用本项目数据验收，模板的演示数字、趋势与权限不带入。

改名时区分工程名 `title`、页面标题 `support.header.title`、投影树根节点 `units` 中 L0 的 `label` 和应用栏 `eu.surface.shell.config.brandTitle`。逐个核对真正需要变化的地方。装配单的登记属于工程保存，试用页里的新增批次属于页面内存。两者的重开结果不同。

严格遵循 `schemaVersion: "3.0.0-eu-assembly"`，严格遵守 **支撑 (`support`) ⊥ 作用 (`edges` / `mutability`) ⊥ 表达 (`skin` / `theme` / 16 原型)** 三元正交分离：

1. **`units`**：唯一 L0 根（`parentEid: null`）→ L1 `eu.surface.shell`（`LOCKED`）→ 严格逐级连续 `L2..L5`、单父无环、全用白名单 `archetypeId`、人类可读 `label`（严禁裸 `eu_L*` 展示名）；凡 `mutability: "LOCKED"` 必须提供 `lockRationale`（≥ 4 字）。
2. **`edges`**：声明完整交互与约束闭环；严禁对同一指标重复建立 `account` 边（防双计）；严禁无 `approvalChannel` 指向 `LOCKED` 节点的写动作边。
3. **`support`**：纯业务 JSON 数据；**严禁**在 `support` 或 `unit.config` 中塞入任何颜色字面量（`#hex` / `rgb()` / `oklch()`）、像素尺寸、CSS 属性名（`customCss` / `style` / `backgroundColor` / `fontSize` / `padding` 等）。

---

### Step 3 · 提交原版联合验收并按精准归因收敛

调用 `kaiwu_eu_assembly_verify({ document })`（或 `{ assemblyPath }`，CLI 为 `kaiwu eu verify --file <path>`）。
检查返回的 `ok`，同时看 `issues` 与 `projectionValidation`。预检不通过时会跳过投影。空单元、空边和错型字段要对照报错位置修原稿，不能在提交前直接丢弃。文件支持带或不带 BOM 的 UTF-8 JSON。

单独读取 `designReview`。它只查装配单声明的文字，用 `findings[].path` 定位工程说明、重复副标题、统计范围误标为涨跌、重置误称同步等情况。状态 `review` 提示按业务语义复核，`skipped` 表示装配未满足检查条件。即使是 `no-findings`，也要在实际页面检查排版、明暗、可达性、错误恢复与交付操作。保持原有用户事实和限制，不要为消除提示自动删改来源。

| 归因 (`attribution`) | 视觉桶 | 典型触发原因 | 唯一合法修正方式 |
| --- | --- | --- | --- |
| `support_infeasible` | `⊥_D` | 标题 > 36 字、KPI > 4 张、表列 > 6 列、看板 > 4 列、字段超限 | 精简业务信息密度，切回 `EU_BASELINE_LIMITS` 最小充分支撑 |
| `joint_infeasible` | `⊥_D` | 缺失根骨架/数据载体或父子联合布局冲突 | 补齐 `eu.work.app + eu.surface.shell + eu.region.header` 与 `table/board` 载体 |
| `action_forbidden` | `⊥_A` | 无 `approvalChannel` 直写 `LOCKED` 节点，或 `LOCKED` 缺 `lockRationale` | 补齐受控 `approvalChannel` 约束边与清晰锁定理由，绝不私自把锁区改为 `OPEN` |
| `update_pollution` | `⊥_A` | `unit.config` 或 `support` 夹带 `customCss` / `color` / `#hex` / 内联 CSS | 彻底清除样式覆写键与色值，仅保留原型白名单语义键 |
| `H_bind` | `H_bind` | 悬空 `supportKey`、悬空边端点、或同一 KPI 重复 `account` 双计 | 核对端点 `eid` 与 `supportKey` 绑定；消除重复计账边（见第 3 节） |
| `H_cut` | `H_cut` | 使用了不在 16 原型池内的私造 `archetypeId` 或结构越界 | **立即停止私造原型**，触发第 3 节 `H_cut` 受控扩池演化规程 |

---

### Step 4 · 编译、核验和登记

新建工程使用未占用的 `assemblyId`。复用同一工程前，用 `kaiwu_project_inspect` 核对 `projectId`、`format`、`revision`、`contentDigest` 和 `assemblyFilePath` 指向的原稿。复制到登记目录之外编辑，保留登记文件作为冲突检查的基准。已有工程的派生契约不接受通用补丁，修改副本后把上次读取的修订和原稿摘要分别填入 `expectedBaseRevision` 与 `expectedContentDigest`。两个目录可能同时存在同编号、同修订的不同作品。不要用导出文件的摘要或本次修改后的摘要代填原稿摘要。保留用户指定的技术栈、成品格式与已有作品。

```json
{
  "assemblyPath": "/abs/path/to/inspection.eu3.json",
  "target": "dual",
  "outDir": "/abs/path/to/output",
  "fontMode": "inline",
  "renderMode": "prerender",
  "runVerify": true,
  "shotsDir": "/abs/path/to/private-review",
  "registerInWorkbench": true
}
```

- `document` 与 `assemblyPath` 二选一。预检失败返回 `EU_ASSEMBLY_REJECTED`，不写成品。明确要求文件时指定 `outDir`。双轨文件位于 `react-source/` 和 `single-file-html/`。按交付需求选用对应轨道。
- `runVerify` 核验 HTML。检查 `verification.ok`、`witnessVerifiedOffline`、`engineering`、`scope` 和 `verifiesOutputHtml`。只有最后一项为真，证据才对应本次实际返回的 HTML。只出 React 或开启预览桥接时另验独立 HTML。React 轨仍需单独构建、运行并检查 `pnpm check:eu-app --root <目录>`。
- 工作台核验以无桥接、预渲染、内联字体的 HTML 为准。`workbenchRegistration.verificationSaved` 表明本次凭证是否写入工程。其他 HTML 变体的证据只用于对应导出。实机失败返回 `EU_VERIFICATION_FAILED`，检查失败规则与诊断目录后修正，保留原有成品。
- `PROJECT_ID_CONFLICT` 表示模板或其他工程占用编号。改用新编号，保留旧工程。`REVISION_CONFLICT` 时核对数据目录并读取最新稿，合并必要改动，保留修订和摘要条件。已登记工程若缺失原稿，先从受信副本恢复对应装配单，再核定摘要。禁止改用普通模板导出或补丁。`reused: true` 表示复用了相同内容的修订。

### Step 5 · 从回执重开，复查交互和权限

1. 使用 `kaiwu_witness_verify({bundlePath: verification.bundlePath})` 离线复验。使用与生成时一致的信任根。核对五态 PNG 的内容和摘要，交互态应有真实操作结果，替代主题应实际变化。检查报告和见证包包含工程内容，保留在本机授权范围。
2. 调用 `kaiwu_project_inspect({projectId})` 读取相同数据根下的工程，核对 `format: "eu3-assembly"`、修订、摘要与权限。仅给编译请求传自定义 `dataDir` 不会切换其余工具的数据根。隔离任务要先为 MCP 与工作台共同设置 `KAIWU_DATA_DIR`、`KAIWU_TRUST_ROOT_DIR`。
3. 启动 `pnpm workbench`。默认原生控制域与预览域分别为 `4360` 和 `4361`。默认工作台补充显示同仓 MCP 工程，同编号时保留工作台自己的工程。核对回执中的修订和摘要，避免同名误开。指定数据目录时只读取该目录。把回执的 `checkedWorkbenchPath` 拼到实际控制域，或确认 `controlOrigin` 后使用 `checkedWorkbenchUrl`。工作台读取实际原稿后核对摘要，不一致时拒绝打开。先查目录与修订，切勿为通过检查而删除摘要。早期回执中 `workbenchPath` 和 `workbenchUrl` 只定位编号，需额外核对原稿。回执不表示服务器已启动。
4. 在工作台核对投影树、锁定依据、真实预览与双向选择。在滚动或按键前检查首屏能看到真实记录，核对内页实际宽高与画布预设。实测筛选、锁定、编辑、撤销、保存失败后重试和重开。多节点单独回写后应能撤销其他节点，网页与海报的草稿互不清空。按影响范围复查导出。静态装配示例新增记录只在当前页面内存生效。按[前端规范](frontend-design-standard.md)的八项复核真实界面。开发回归可用 `pnpm verify:eu-handoff`，需已构建前端和原生入口、可用本机 Chrome。
5. 工程核验、人工视觉签收、生产导出许可分别检查。只有实际审图人明确授权并提供决定后才可使用 `kaiwu_visual_review_signoff`。其他审批沿用工作台的人类核准入口。 即使 `productionExport` 为真，`visual: "PENDING"` 仍表示未签收。组件或编译器更新可改变相同原稿的产物摘要。旧凭证失效时在新产物上重新核验。
6. 对来料质检样例，在仓库运行 `pnpm verify:inspection --html <交付页路径> --shots-dir <截图目录>`。核对 1440、1280、1024、768、390、320 宽度与明暗主题。脚本会实际输入错误数量、创建试用记录、操作状态、检查汇总和刷新还原，仅用于配套样例。共享组件更新时执行 `pnpm sync:design-example` 并打开规范页的「改版对照」，以 `pnpm sync:design-example --check` 核对当前示例与编译结果一致。切换原样例、上一版和库内组件版，查看实拍，确认未改写历史版本。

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
  1. **先查复用库**　用 `kaiwu_registry_search` 检索主注册表的 88 个组件，其中包含 [20 个作品组件](work-components.md)。检查 `DependencyGanttBoard`、`SegmentedArcGauge`、`ExactGlyphReel` 等现有组件能否满足需求。
  2. **登记内核契约**：在 `packages/core-contracts/src/eu3/archetypes.ts` 登记新 `EuArchetypeSpec`（明确 `metaSlot` / `defaultLevel` / `supportContract` / `limits` / `allowedFutureActions` / `falsifiers`），并在 `assembly-bridge.ts` 映射标准 `nodeKind`；
  3. **落位隔离实现**：在 `packages/registry/src/eu3-baseline/` 实现 `.kwb-*` 隔离组件（100% 消费 `--kw-*` 令牌，0 硬编码色，6 组皮肤对比度 `>= 4.5:1`，0 `transition: all`）；
  4. **正反双测与门禁合入**：在 `joint-verifier.ts` 与测试中补齐正反例验收规则，跑通 `pnpm check:arch` 与 `node scripts/check-uiux-guards.mjs --strict-no-island` 后，所有后续 AI 立即共享新原语。

---

## 4. 错题沉淀回基线与反孤岛铁律

- **错题必须改规则**：凡实机证伪或审图打回的缺陷（如对比度不足、紧凑列折行、指标双计），必须按「事实 → 最小反例 Fixture → 条件规则 → 归因」入账，并反向硬化进 `theme-engine`、`eu3-baseline`、`joint-verifier` 或看门狗门禁，配正反双测永久防复发。
- **永久反孤岛红线（`NO_ISOLATED_BASELINE_STARTER`）**：严禁在主仓旁再建孤立演示目录、外部脚手架初始化脚本或独立演示端口入口；全部 EU-First 基线能力均由原版核心包、双轨编译器、原版 MCP/CLI 与 `4360/4361` 单壳工作台统一承载。
