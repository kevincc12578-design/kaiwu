# 开物 v3.7 EU 3.0 统一 UI/UX 设计理论与架构改造蓝图

> **Status**: Approved · 2026-12-17 · EU 3.0 统一设计宪法  
> **对齐基线**：本机权威 **EU 3.0** 原典（`D:\ai项目库\EU理论\` 0.1–0.3 + M1 工程化手册 + Agent 规范，见 `#5` `#8`） × 开物 v3.7 全量 UI/UX 与测试红线审计（`#7`） × TS/Rust 双端底层契约实勘  
> **唯一目标落点**：以 `kevincc/ctrl-kw37`（`D:\orca库\开物v3.7\ctrl-kw37` @ `8baf8db`）为唯一完整底座，施工前 Wave 0 先零冲突 `git merge master`（`1143d0e`，`git merge-tree` 已实测 0 冲突）同步 `demos/swiss-overprint-studio` v2，在派生工作分支 `feat/kw37-eu3-unified-uiux` 落地。**严禁**直接在停留在 v3.6 底座的 `master` 上开发。

---

## 一、病根诊断：用 EU 3.0 原典照出开物 v3.7 碎片化的本质

当前仓库中同时并存着 **7 套互不联通的 Schema** 与 **9 个割裂 UI 外壳**（详见 `#7` 与代码深勘）：

| # | 现存割裂模型 / 外壳 | 所在核心文件 | EU 3.0 原典视角下的结构病根 |
|---|---|---|---|
| 1 | `EUContractGraph` (`3.5.0`/`3.6.0`) | `packages/core-contracts/src/contract.ts` | 29 个写死偏 Web/3D 的 `STANDARD_SEMANTIC_NODE_KINDS`，将「具体表达种类」硬编码为本体类型 |
| 2 | `GraphicProject` (`3.7.0` Wire) | `packages/core-contracts/src/v37/generated.ts`<br>`rust/crates/kaiwu-contracts/src/v37/mod.rs` | `Layer` 只挂 `euId` 与 7 种画布 `kind`，UI 层把 `data-eu-id` 藏进 DOM 属性、界面完全失语 |
| 3 | `EditorialPosterSpecV1` (`3.7.0`) | `packages/graphic-engine/src/editorial/schema.ts` | 另造 `EditorialEuNode`（仅 `L0..L2` + 5 种固定 `layerRole`），与主 EU 树彻底脱钩 |
| 4 | `EditorialLayerDocV2` (`3.7.2`) | `packages/graphic-engine/src/editorial/doc-schema.ts` | 再造 24 种 `DOC_LAYER_KINDS`，连 `euId` 都丢弃，仅剩 5 种 `euRole` 枚举 |
| 5 | `SceneMotionProjectV1` (`3.7.4`) | `packages/live2d-runtime/src/scene-motion-schema.ts` | 独立深度/四通道遮罩/PuppetPin 文档，完全游离于 EU 与工作台状态之外 |
| 6 | `HeadRigProjectV1` (`3.7.5–3.7.7`) | `packages/live2d-runtime/src/headrig-schema.ts` | 独立 24 种 `Nb3Part` + `CcsAnchorsV1`，无 EU 身份与证据投影 |
| 7 | `LayeredWallpaperV1` (`3.7.7`) | `packages/live2d-runtime/src/layered-wallpaper-schema.ts` | 独立 8 种 `WallpaperLayerRole` + 透孔/补底审计 + 隔离 ROI，与主工作台门禁断联 |
| 8 | `swiss-overprint-studio` v2 | `master: demos/swiss-overprint-studio/` | 独立 Vanilla TS/Canvas + 端口 `4388` + 7 组 `<details>` + 暗朱红 `#B93F26` 无暗色 |
| 9 | 3 层 `<dialog>` 套娃与 6 套主色 | `apps/workbench/src/v37/**`（18 份 CSS） | 违反 EU 3.0「合并停拆 + 上移联合检查 + 守住后果入口」，造成 42 处 `<details>`、5 套断流核准码、TopBar 1440px 溢出 |

**核心理论归因（四条 EU 3.0 铁律）**：
1. **混同三对象**（`00-总纲.md#L11-L19`）：将**支撑（Support）**、**作用（Role/Function）**与**表达（Representation）**糊成一团——每加一个新领域表达，就被迫重造一套新 Schema 与新外壳。
2. **丢失绝对参照与四维身份**（`kaiwu.mjs#L7-L49`、`EU工程化手册.md#L145-L153`）：只存相对层差 `gap=1` 在 `FUTURE/UPDATE` 下 5/5 全部分叉；跨视图复用必须守住四维身份 `(eid, rid, chash, oid)` 与绝对参照 `(parent, level)`。
3. **多余字段破坏自更新与认知负荷**（`01-识别与有效性.md#L54,L79`）：把非当前任务所需的 8 层手风琴、常驻 105px 三红卡、210px 统计块硬塞进界面，既污染视觉又衍生冗余状态维护义务。
4. **混淆草稿试算与后果边界**（`EU工程化手册.md#L221,L232-L243`）：EU 3.0 明确要求「生产依据不足挡住发放，同时保留试算工作」「守住真正产生后果的入口（`COMMIT`/`REQUEST_EXPORT`）」，而非在每次微小拖拽/改字时弹出第 3 层模态核准码打断心流。

---

## 二、EU 3.0 统一设计理论：L0 → L1 → L2 一屏骨相矩阵

### L0（1 行总公式）
> **`多域原始支撑 (Support) × 封闭元槽位与正交特征 (6 MetaSlots × 8 Traits) × 单壳多镜 (One Shell · 6 Lenses) ⊥ 平静护栏与边界高仪式 (5-State Epistemic Guard)`**

### L1 → L2 一屏骨相映射矩阵（5 主干 · 16 单元 · 全 7 场景对齐）

> 图例：`●` 原生直承 ｜ `◐` 无损投影适配（不改磁盘/Wire 字节） ｜ `○` 旧类分裂缺口（显式标 `unknown`，禁止静默伪造）

| L1 主干 | L2 单元 | 网页/3D (`v3.6`) | 平面/多尺寸 (`v3.7`) | 母版/DNA (`Editorial`) | 动效/壁纸 (`Motion`) | 角色/骨骼 (`Live2D`) | 套印工坊 (`Swiss v2`) | 工作台自身 (`Shell`) |
|---|---|---|---|---|---|---|---|---|
| **本体与身份** | 四维身份键 | `●` `euId`+`rev` | `●` `id`+`payloadRef` | `◐` `docId`+`layerId` | `◐` `projectId`+`sha` | `◐` `part`+`packRef` | `◐` `preset`+`seed` | `●` 镜头/对象锚点 |
| | 封闭六元槽 | `◐` 29种→6槽 | `◐` 7层→6槽 | `◐` 5role→6槽 | `◐` 8role→6槽 | `◐` 24件→6槽 | `◐` 底/主/字→6槽 | `●` 壳/栏/镜→6槽 |
| | 绝对参照树 | `●` `L0..L5`校验 | `●` `euTree`校验 | `◐` 补齐父子锚 | `◐` `zIndex`+`parent` | `◐` `CCS`骨骼父子 | `◐` 显式图层序 | `●` 唯一大纲树 |
| | 五类关系边 | `●` 因果+组成 | `●` 约束+引用 | `◐` 组+锁区约束 | `●` 单向锚+ROI | `●` 骨骼单向链 | `◐` 滤镜+叠印边 | `●` 联检+核算边 |
| **支撑与特征** | 几何与排版 | `◐` 视口+字Token | `●` `matrix`+字体 | `●` `transform`+字 | `●` `bbox`+`pin` | `●` `CCS`+`pivot` | `●` 网格+排字 | `●` 三栏容器断点 |
| | 外观与材质 | `●` `Atom`色板 | `◐` `path`+品牌色 | `●` 混合+DNA | `●` 氛围+粒子 | `●` `StyleRecipe` | `●` 专色+套印 | `●` 唯一Token源 |
| | 动效与骨骼 | `●` `FSM`+物理 | `●` `Timeline`轨 | `●` `Live2D`参数 | `●` 四通道+弹簧 | `●` 6DoF+口型 | `○` 静态标不适用 | `●` 弹簧/FLIP引擎 |
| | 联动与变体 | `◐` 双模/多色板 | `●` 7尺寸+`links` | `●` 5画幅+双态 | `◐` 周期无缝循环 | `◐` 表情预设切换 | `●` 双模+对照 | `●` 亮暗全局同步 |
| **单壳与多镜** | 统一单壳框 | `●` 主工作台镜 | `●` 创作/标准镜 | `●` 母版/DNA镜 | `●` 动效/壁纸镜 | `●` 角色/骨骼镜 | `◐` 嵌套/直连镜 | `●` 0嵌套`<dialog>` |
| | 顶栏零溢出 | `●` 紧凑3区段 | `●` 同顶栏切镜 | `●` 同顶栏切镜 | `●` 同顶栏切镜 | `●` 同顶栏切镜 | `◐` 同语义顶条 | `●` 1440px 0px溢 |
| | 上下文检视 | `●` Trait动态卡 | `●` 消8层手风琴 | `●` 统一属性栏 | `●` 遮罩/引脚卡 | `●` 骨骼/物理卡 | `◐` 参数卡对齐 | `●` ≤3展开区 |
| **护栏与证伪** | 锁区平护栏 | `●` 琥珀框+理由 | `●` 画布内联锁标 | `●` 锁区直观可解 | `●` 补底摆角限幅 | `●` 安全偏航包络 | `○` 无锁区标`N/A` | `●` 0先错后报 |
| | 五态证据徽 | `●` `Epistemic` | `●` `Finding`4态 | `◐` 透明/外链审计 | `●` 透孔/残影审计 | `●` `CCS`证据4级 | `◐` 桥接态映射 | `●` 5态统一色阶 |
| | 来源与错题 | `●` `Assumptions` | `●` 原片+`Notebook` | `◐` 风格DNA溯源 | `●` 隔离ROI溯源 | `●` 生成来源溯源 | `◐` 提示词溯源 | `●` 治理一等镜头 |
| **草稿与交付** | 草稿变更集 | `●` 本地草稿缓 | `●` `Changeset`堆 | `●` 本地实时编辑 | `●` 实时刷涂/拖拽 | `●` 实时调参预览 | `●` 即时画布反馈 | `●` 草稿0弹窗 |
| | 边界高仪式 | `●` 证伪+双签 | `●` 单层`Approval` | `●` 离线审计导出 | `●` 离线/C++导出 | `●` RigQA门禁导出 | `●` 2K无外链导出 | `●` 1套核准Sheet |

---

## 三、EU 3.0 统一正交本体架构与向后兼容设计

### 1. 正交设计语法（4 个核心维度，绝不耦合）

```mermaid
flowchart LR
  subgraph S["1. 原始支撑 (7+1 存量 Schema 零破坏保留)"]
    S1["v3.6 EUContractGraph"]
    S2["v3.7 GraphicProject Wire"]
    S3["Editorial V1 / V2"]
    S4["SceneMotion / HeadRig / LayeredWallpaper"]
    S5["Swiss Overprint v2"]
  end

  subgraph P["2. @kaiwu/core-contracts/eu3 无损投影层"]
    ID["四维身份 (eid, rid, chash, oid)"]
    SLOT["封闭 6 元槽位 (Eu3MetaSlot)"]
    TRAIT["8 组正交特征 (Eu3Trait)"]
    EDGE["5 类工程边 (compose/constrain/reference/account/joint_verify)"]
    EPI["显式 5 态证据 (verified/unknown/not_evaluated/conflict/stale + ⊥_D/⊥_A)"]
  end

  subgraph UI["3. 单壳多镜 UI 消费 (One Shell · 6 Lenses)"]
    L["统一 LeftExplorer (骨相/树)"]
    C["统一 Canvas 平静护栏"]
    R["Trait 驱动 RightInspector"]
    B["Pending Changeset → 唯一 BoundaryApprovalSheet"]
  end

  S --> P --> UI
```

### 2. 封闭 6 元槽位（`Eu3MetaSlot`，全系统永久封闭）

禁止任何新模板/新领域自造 `euRole` / `WallpaperLayerRole` / `Nb3Part` 作为 EU 槽位类型；所有实体必须归入以下 6 槽之一，领域细类存入 `domainTag` 与 `traits`：

| 元槽位 | 默认层级 | 语义定义（支撑 ⊥ 作用） | 各领域存量映射示例 |
|---|---|---|---|
| `work` | `L0` | 根交付作品与联合验收父级 | `EUContractGraph.rootId` / `GraphicProject` / `EditorialLayerDocV2` / `SceneMotionProjectV1` / `HeadRigProjectV1` / `LayeredWallpaperV1` |
| `surface` | `L1` | 空间承载画布、画板、视口舞台 | `workspace.shell` / `workbench.stage` / `Board` / `backdrop` / `background_clean` / `background` |
| `region` | `L2` | 布局分区、编组、景深分层 | `chrome.*` / `narrative.chapter` / `Layer(group)` / `bgTypography` / `fgTypography` / `overlay.*` |
| `subject` | `L3` | 核心业务/视觉主体、受保护焦点 | `workbench.focal_metric` / `spatial.webgl_stage` / `midSubject` / `subject-image` / `subject_body` / `faceBase` |
| `content` | `L3–L4` | 可编辑文字、矢量、位图、控件、部件 | `Layer(text/path/bitmap/character)` / `text-block` / `hair_*` / `eye*` / `mouth` / `Timeline.Track` |
| `decorator` | `L4–L5` | 饰件、氛围粒子、遮罩、标尺、状态徽 | `fgAccent` / `particle-flock` / `foreground_deco` / `pendant_*` / `PuppetPin` / `feedback.*` |

### 3. 可组合正交 Traits（`Eu3Trait`，驱动检视器与验证器）

每个 `Eu3Unit` 按实际能力挂载 `traits: Partial<Eu3TraitMap>`，UI 检视器**只渲染已挂载的 Trait 卡片**（践行 EU 3.0 `01-识别与有效性.md#L54,L79`）：

1. `geometry`：归一化/像素坐标、变换矩阵、安全区/出血、视口锚点、非透明包围盒。
2. `typography`：字族、字号、字重、排版约束、授权字体指纹（`fontHash`）。
3. `appearance`：色板语义 Token、不透明度、混合模式（`BlendMode`）、描边辉光、风格 DNA 溯源。
4. `lockGuard`：`mutability: 'LOCKED' | 'SLOT_ONLY' | 'OPEN'`、`rationale`（锁定理由）、受保护子项标记、补底摆角上限（`maxAllowedSwingScale`）、安全偏航包络。
5. `provenance`：四维身份 `(eid, rid, chash, oid)`、授权原件 `Asset`/`Source` 切片、业务事实 `Finding`、关联错题 `IncidentRule`、显式 5 态证据。
6. `motionRig`：时间轴关键帧 `Track`、物理弹簧参数、视差深度、四通道遮罩、Puppet Pin、CCS 骨骼与口型绑定。
7. `variantLink`：多尺寸通道规格、主副链接态（`linked` / `detached` / `conflict`）、双态切换（`sweet`/`intense`）。
8. `interactionFsm`：有限状态机 `FSMContract`、因果边 `CausalEdge`、组件引用 `ComponentRef`、3D 渲染预算。

### 4. 核心 TypeScript 契约规范（落于 `packages/core-contracts/src/eu3/`）

```ts
export type Eu3MetaSlot = 'work' | 'surface' | 'region' | 'subject' | 'content' | 'decorator';
export type Eu3Level = 'L0' | 'L1' | 'L2' | 'L3' | 'L4' | 'L5';
export type Eu3EdgeKind = 'compose' | 'constrain' | 'reference' | 'account' | 'joint_verify';

/** EU 3.0 显式状态（严禁混同未知、未评估、不可行与动作禁止） */
export type Eu3EpistemicStatus =
  | 'verified'          // 已核对：在声明范围内成立
  | 'unknown'           // 待核/缺证：不得静默当作通过或禁止
  | 'not_evaluated'     // 未评估：当前检查器缺对应能力
  | 'conflict'          // 冲突：保留双方原文与来源
  | 'infeasible'        // ⊥_D：搭配本身不可行
  | 'action_forbidden'  // ⊥_A：当前状态明确禁止某动作
  | 'stale';            // 已失效：依赖版本/绑定已变更

export interface Eu3Identity {
  readonly eid: string;           // 持续身份（跨修订追踪同一概念对象）
  readonly rid: string;           // 修订号（如 "r12" 或 revision string）
  readonly chash: string;         // 规范内容摘要（sha256）
  readonly oid: string;           // 出现位置（如 boardId/layerId 或 nodeId）
}

export interface Eu3EpistemicGuard {
  readonly status: Eu3EpistemicStatus;
  readonly reason: string;
  readonly allowedActions: readonly ('preview' | 'draft_edit' | 'commit' | 'export')[];
  readonly blockedActions: readonly ('preview' | 'draft_edit' | 'commit' | 'export')[];
  readonly sourceRefs: readonly string[];
  readonly missingKind?: 'H_cut' | 'H_bind' | 'missing_evidence' | 'capability_gap';
}

export interface Eu3Unit {
  readonly identity: Eu3Identity;
  readonly displayName: string;       // 严禁裸 eu_L* 标识符
  readonly metaSlot: Eu3MetaSlot;
  readonly level: Eu3Level;           // 保留绝对参照，严禁只存相对层差 gap
  readonly parentEid: string | null;
  readonly childrenEids: readonly string[];
  readonly domainSource:
    | 'v36_contract' | 'v37_graphic' | 'editorial_v1' | 'editorial_v2'
    | 'scene_motion' | 'headrig' | 'layered_wallpaper' | 'swiss_overprint' | 'workbench_shell';
  readonly domainTag: string;         // 保留原领域细类（如 "astrolabe-dial" / "hair_left"）
  readonly guard: Eu3EpistemicGuard;
  readonly traits: Partial<Eu3TraitMap>;
}

export interface Eu3Edge {
  readonly id: string;
  readonly kind: Eu3EdgeKind;
  readonly fromEid: string;
  readonly toEid: string;
  readonly label: string;
  readonly operator?: 'all_of' | 'one_of' | 'at_least_k';
  readonly guard: Eu3EpistemicGuard;
}

export interface Eu3Projection {
  readonly schemaVersion: '3.0.0-eu3-projection';
  readonly rootEid: string;
  readonly units: readonly Eu3Unit[];
  readonly edges: readonly Eu3Edge[];
  /** EU 3.0 迁移诚实性记录：列出旧类映射时的分裂缺口与未对齐项 */
  readonly migrationGaps: readonly { eid: string; field: string; status: 'unknown' | 'not_evaluated'; detail: string }[];
}
```

### 5. 双端兼容红线保障（0 老数据爆炸）
- **Rust `v37` 严格 Wire 零改动**：`rust/crates/kaiwu-contracts/src/v37/mod.rs`（`#[serde(deny_unknown_fields)]`）与 `packages/core-contracts/src/v37/generated.ts` 保持 **100% 字节级兼容**，`node scripts/v37/contracts/rust.mjs --verify` 持续绿灯。
- **v3.6 `EUContractGraph` 零改动**：31 套模板 `contract.json` 与 `eu-level.ts` 原样保留，通过纯函数 `projectContractToEu3(graph)` 无损投影；`kaiwu.mjs` 656/656 变异检出率 100% 保持。
- **Editorial / Live2D / Swiss 存量 JSON 零破坏**：通过 `projectEditorialV1ToEu3` / `projectEditorialV2ToEu3` / `projectGraphicToEu3` / `projectSceneMotionToEu3` / `projectHeadRigToEu3` / `projectLayeredWallpaperToEu3` / `projectSwissToEu3` 统一投影；无法从旧字段推导出的信息（如 Editorial V2 缺失 `lockRationale`）显式落入 `migrationGaps` 并标 `unknown`，**绝不静默伪造假绿灯**。

---

## 四、统一单壳工作台布局规范（One Shell · Many Lenses）

### 1. 全局单壳拓扑（彻底消灭 3 层 `<dialog>` 模态套娃）

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ TopBar (48px · 1440px 下 0px 溢出 · 严格 ≤ 8 一级控件)                       │
│ [开物 v3.7] [镜头: 工作台 | 组件库 | 创作工程 | 平面动态 | 治理]             │
│             [项目/工程选择▾] [画幅/视口▾]  [状态: ENG·VIS] [偏好⚙] [证伪][导出]│
├──────────────────┬───────────────────────────────────┬───────────────────────┤
│ LeftExplorer     │ Main Lens Stage (单壳平铺·无黑幕) │ RightInspector (320px)│
│ (264px · 可折叠) │                                   │                       │
│ ┌──────────────┐ │ ┌───────────────────────────────┐ │ [预览·分享·导出 32px] │
│ │ 紧凑头 ≤96px │ │ │ 画布顶条: 待提交变更(N) [审阅] │ │ ───────────────────── │
│ │ 骨相/树 切换 │ │ │          [锁区护栏] [来源锚]  │ │ [属性|门禁|来源与错题]│
│ │ L0..L5 图例  │ │ ├───────────────────────────────┤ │ ┌───────────────────┐ │
│ └──────────────┘ │ │                               │ │ │ EU 3.0 身份+5态卡 │ │
│  统一 Eu3Outline │ │ │  当前镜头原生画布 / 舞台     │ │ ├───────────────────┤ │
│  (元槽+Trait标+  │ │ │  (Web预览/SVG/母版/WebGL2)   │ │ │ Trait 驱动动态卡  │ │
│   锁区+5态微点)  │ │ │  内联: 琥珀锁框 / 来源小圆点 │ │ │ (仅渲染已挂载项,  │ │
│                  │ │ │        / 相关错题微标        │ │ │  同时展开 ≤ 3 块) │ │
│                  │ │ └───────────────────────────────┘ │ └───────────────────┘ │
│                  │ [按需滑出底托盘: 时间轴 / 变体矩阵] │                       │
└──────────────────┴───────────────────────────────────┴───────────────────────┘
                   ▲ 唯一边界确认层 (≤1 层 dialog · 仅 COMMIT/EXPORT/GRANT/ADOPT 时拉起)
                   └─ BoundaryApprovalSheet (变更集 Diff + 联合验收 + 唯一核准码输入)
```

### 2. 六大平级镜头（Lenses）归位映射

| 镜头 ID | 顶栏入口 / URL 兼容 | 承载的既有功能（合并去重） | 消灭的割裂痛点 |
|---|---|---|---|
| `web` | 工作台项目（默认） | 主工作台 v3.6 `EUContractGraph` + iframe 预览 | 1440px 导出不再裁切；左栏头 210px→≤96px；右栏许可 105px→≤32px |
| `registry` | 活体组件库 | 68 枚组件与 2 套配方交互试玩 | 复用完全一致的 `TraitInspector` |
| `graphic` | 创作工程（兼容 `?studio=<id>`） | 合并原 `StudioOpen` + `authoring/Editor` + `StandardStudio` + `VariantBoard` + `ArtDirections`（页内子模式：`简报海报 / 标准精修 / 多尺寸矩阵`） | **彻底消灭 `StudioOpen → StandardStudio → Confirm` 3 层 `<dialog>` 套娃**；消灭 8 层 `<details>` 堆叠；释放孤岛组件 |
| `editorial` | 平面母版（兼容 `?editorial=<id>`） | 16 套母版 + `StyleDnaLabPanel` + `Swiss Overprint v2` 联动入口 | 移除全屏 `<dialog>` 与纯白锁死，全面支持墨夜暗色 Chrome；图层树接入 EU 3.0 |
| `motion` | 动态与角色（子模式切分） | `TimelineEditor` + `SceneMotionCanvas` + `HeadRigCanvas` + `CharacterStage` | 终结 `EditorialStudio` 内 4 态过载与 `CharacterStage` 孤岛 |
| `govern` | 治理中心（一等镜头） | `Notebook`（错题本）+ `Metrics` + `BatchWorkspace` + `ProviderPanel` + `AssetTray` | 彻底消灭 38px 畸形底部 `kw-studio-dock` 与海报右栏正则强滚；全镜头任意 EU 一键跳转关联错题与原件 |

### 3. 单一事实源 CSS Token 表（`packages/theme-engine` → `apps/workbench/src/styles/tokens.css`）

彻底收敛 **6 套主色 → 1 套朱砂主色**、**8 套报错色 → 5 态 EU 3.0 语义色**、**4 套暗色机制 → 唯一 `[data-theme="light"|"dark"]`**、**17 种圆角 → 4 档变量**、**5 套字体栈 → 2 族**：

| 语义分组 | CSS Token | 宣纸日间 (`light`) | 墨夜夜间 (`dark`) | 强制约束与禁止事项 |
|---|---|---|---|---|
| **表面阶梯** | `--kw-bg` | `#F5F4F0` | `#0E1014` | 仅 `tokens.css` 定义；严禁业务 CSS 覆写 |
| | `--kw-surface` | `#FFFFFF` | `#161922` | 面板/卡片唯一底色 |
| | `--kw-surface-elevated` | `#FAF9F6` | `#1D222E` | 顶栏/次级工具条/输入底 |
| | `--kw-canvas-stage` | `#EAE8E1` | `#090B0F` | 画布周围中性台面（作品画布本身按文档色板渲染） |
| **线条阶梯** | `--kw-border` | `#E2DFD7` | `#272D3D` | 1px 瑞士网格主细线 |
| | `--kw-border-strong` | `#CFCAC0` | `#3A4359` | 激活态/分割强线 |
| **墨色阶梯** | `--kw-ink` | `#171513` | `#F1F4F9` | 主文字（对比度 ≥ 12:1） |
| | `--kw-ink-muted` | `#5C564E` | `#94A0B8` | 辅文/标签（对比度 ≥ 4.8:1） |
| | `--kw-ink-subtle` | `#7A736A` | `#6B7791` | 元数据/禁用占位 |
| **唯一主品牌色** | `--kw-accent` | `#C84B31` | `#E8684A` | **唯一主行动色**（彻底废除 `#1358b3`/`#114e91`/`#2058e8`/`#116354`/`#B93F26`） |
| | `--kw-accent-hover` | `#AD3E27` | `#F07C60` | 主按钮悬停 |
| | `--kw-accent-soft` | `rgba(200,75,49,0.10)` | `rgba(232,104,74,0.18)` | 选中胶囊柔和底 |
| | `--kw-accent-ink` | `#FFFFFF` | `#120C0A` | 主色上高对比文字 |
| **画布选框辅助** | `--kw-focus-guide` | `#2563EB` | `#60A5FA` | **仅限**画布几何选框/吸附参考线/焦点环，禁作普通按钮背景 |
| **EU 3.0 五态色** | `--kw-state-verified` | `#1B7A4E` | `#34D399` | 已核对 / 工程通过 / 视觉签收（兼映射 `--kw-pass`） |
| | `--kw-state-unknown` | `#9A5B06` | `#FBBF24` | 待核 / 开放假设 / 视觉待签（兼映射 `--kw-warn`） |
| | `--kw-state-unevaluated` | `#5C564E` | `#94A0B8` | 未评估 / 缺检查器能力 |
| | `--kw-state-blocked` | `#B42318` | `#F87171` | 冲突 / `⊥_D` / `⊥_A` / 阻断（兼映射 `--kw-fail`） |
| | `--kw-state-stale` | `#6D28D9` | `#A78BFA` | 已失效 / 旧版证据过期 |
| **锁区平静护栏** | `--kw-lock-ink` | `#8A5A0A` | `#F5C451` | 锁区徽章与虚线框（平静琥珀，非刺眼红） |
| | `--kw-lock-bg` | `rgba(154,91,6,0.08)` | `rgba(251,191,36,0.12)` | 锁区悬停轻罩层 |
| **字体与圆角** | `--kw-font-sans` / `--kw-font-mono` | `Inter, Noto Sans SC...` / `JetBrains Mono` | 同左 | 消灭 `Microsoft YaHei UI` / 裸 `system-ui` 漂移 |
| | `--kw-radius-sm/md/lg/pill` | `6px / 10px / 14px / 999px` | 同左 | 17 种裸圆角全量收敛至这 4 个变量 |

> **关键红线保护**：`apps/workbench/src/styles.css` 中 `.kw-eu-level[data-level="L0".."L5"]`、`.kw-eu-level[data-level-mismatch="true"]` 与 `.kw-eu-legend` 的字面 Hex 色值与选择器必须原封不动保留（不得替换为 `var(...)` 或引入 `--kw-eu-level-tint`），以确保 `apps/workbench/tests/left-explorer-levels.test.ts` 100% 绿灯。

### 4. 平静护栏（Epistemic UX）与草稿低摩擦 / 边界高仪式交互规范

1. **画布内联平静护栏（3 个轻元素，平时隐退、悬停/选中显现）**：
   - **锁区框（`LockGuardOverlay`）**：选中或悬停 `T.lockGuard.mutability === 'LOCKED'` 单元时，画布呈现 1px 琥珀虚线框 + 角标锁徽与锁定理由（如「主体锁区：保护五官构图」）；允许显式解锁的场景在角标旁提供克制的「解锁」动作，绝不等用户拖拽报错才底部弹红字。
   - **来源小锚点（`ProvenancePin`）**：绑定了 `Source`/`Finding`/风格 DNA 溯源的单元在角点呈 8px 低饱和五态微点，点击直达右侧「来源与错题」并定位原片时间码或切片框。
   - **关联错题微标（`IncidentPill`）**：当选中 `EuUnit` 或当前工程存在匹配 `Notebook` 回归案例时，画布顶角显示 `N 条相关错题`，点击一键跳转复现验证，废弃正则 `/kb|notebook/i` 强制滚动。
2. **草稿低摩擦 × 边界高仪式（`PendingChangeset` → 唯一 `BoundaryApprovalSheet`）**：
   - **草稿区（0 弹窗）**：在图形/标准/网页/动效镜头中，用户的拖拽位移、改字、字体排版、调色、锁层、路径微调全部写入 `usePendingChangeset(baseRev)` 队列，提供本地实时画布反馈 + 无限局部 Undo/Redo + 顶条平静计数胶囊 `待提交变更 (N 项) · [撤销] [审阅并提交]`。
   - **边界区（1 次高仪式核准）**：仅当执行真正产生外部/持久化后果的边界指令（`COMMIT` 落库、`REQUEST_EXPORT` 导出交付、`GRANT` 外发授权、`ADOPT` 素材入库、批次签发）时，拉起全应用**唯一的 `BoundaryApprovalSheet`**（`role="dialog" aria-label="人工核准"`），同屏展示：① 合并变更清单（`writeSet` / `preservedLockedIds` / 冲突项）；② EU 3.0 联合验收与未决项阻断范围；③ 统一的核准码输入框（10 位终端核准码 / `GRANT` / `ADOPT`）。彻底整合原来的 5 套分散核准 UI，清零全部 `window.confirm`。

### 5. 红线测试兼容策略（零盲目破坏 9+ 套大型 E2E）

面对 `#7` 审计报告指出的 26 个必保 `data-testid`、`left-explorer-levels.test.ts` 与 9+ 套 E2E（`R03`, `C08`, `C08APP`, `STAGE`, `STANDARD`, `KBWIRE`, `OUTBOUND`, `BATCHAPP`, `VERIFY`）：
- **26 个 `data-testid`、`data-eu-id`、`data-layer`、`data-row`、`data-panel`、`data-inspector`、`data-marker`、`meta[name="kaiwu-session"]`、RigQA 选择器、Swiss v2 全局句柄**：**100% 保留，0 删减**。
- **URL 参数兼容**：`/?studio=<id>` 自动路由至 `lens=graphic` 并加载对应工程；`/?editorial=<id>` 自动路由至 `lens=editorial` 并选中对应母版；`standalone-editorial.html?template=<id>&rigQA=1` 离线构建不受影响。
- **去模态弹窗与 E2E 兼容切换策略（明确双轨）**：
  - **核心原则**：视觉与交互上彻底取消 `showModal()` 黑幕盖层与 2/3 层嵌套；`LENS_GRAPHIC` 在主单壳内全展呈现，且保留 `.poster-open`、`.standard-open`、`.standard`、`.kw-notebook`、`.kw-providers`、`.kw-batches` 等结构锚点类与 `Escape` 返回焦点到 `创作工程` 按钮（保 `R03/workbench.mjs:L70-72`）。
  - **唯一边界确认弹窗**：`BoundaryApprovalSheet` 保留 `role="dialog" aria-label="人工核准"` 与 `code` + `终端核准码` + `确认写入`，100% 兼容后端核准与全部核准流程；
  - **关于旧测试中 `getByRole('dialog', { name: '创作工程' })`**：在施工阶段将对应 E2E 断言同步升级为单壳语义定位（`getByRole('region', { name: '创作工程' })` 或 `[data-lens="graphic"]`）并留痕验证，**禁止**为了偷懒继续保留 3 层 `<dialog>` 套娃！
- **版本号红线**：`scripts/bump-version.ts` 强制全仓包与 Rust manifest 版本一致（当前统一 `3.6.0`），本轮 UI/UX 改造不私自单改 `apps/workbench/package.json` 版本，待 v3.7 封板时统一运行 `tsx scripts/bump-version.ts 3.7.0`。

---

## 五、可量化验收的反腐化工程门禁（6 项硬指标）

新增 `scripts/check-uiux-guards.mjs` 并接入 `scripts/v37/boundaries/check.mjs` 与 `pnpm check:arch`：

| 门禁 ID | 核验维度 | 量化通过阈值（0 容忍） | 自动化校验命令 / 载体 |
|---|---|---|---|
| **G-EU-01** | EU 3.0 封闭元槽与无损投影 | 8 源投影覆盖率 `= 100%`；所有投影节点 `metaSlot ∈ 6 封闭槽`；`kaiwu.mjs` 绝对参照变异检出 `= 656/656`；投影交换律单测 100% 通过；0 处静默伪造 `verified` | `pnpm --filter @kaiwu/core-contracts test` |
| **G-CSS-01** | 单一事实源 Token 与零色板冲突 | 业务 CSS 中旧冲突色（`#1358b3`, `#0e4691`, `#114e91`, `#2058e8`, `#116354`, `#a72843`, `#b42135`）命中 `= 0`；`@media (prefers-color-scheme: dark)` 命中 `= 0`；组件级 `color-scheme: light` 锁死 `= 0`；私自重定义 `--kw-bg/ink/border/accent` 命中 `= 0`（豁免 `tokens.css` 与 `styles.css` 红线块） | `node scripts/check-uiux-guards.mjs` |
| **G-SHELL-01** | 零套娃弹窗与防手风琴腐化 | `apps/workbench/src` 原生 `<dialog` 声明数 `<= 1`（仅 `BoundaryApprovalSheet`），嵌套层数 `= 0`；`window.confirm` 调用 `= 0`；全仓 `<details>` 从 35 处压降至 `<= 8` 且单屏 `<= 2` | `node scripts/check-uiux-guards.mjs` |
| **G-VIEW-01** | 1440×900 视觉与暗色双模实测 | TopBar `banner` `scrollWidth - clientWidth === 0`；左栏头部非树区高度 `<= 96px`（现状 210px）；右栏许可条高度 `<= 44px`（现状 105px）；全 6 镜头在 `[data-theme="dark"]` 下主 Chrome 亮度全部低于暗色阈值、0 刺眼白屏、正文对比度 `>= 4.5:1` | 隔离端口 Playwright 验收 + Before/After 截图比对 |
| **G-FLOW-01** | 草稿零打断 + 边界原子核准 | 连续 3 次草稿编辑弹窗次数 `= 0`、`PendingChangeset.count === 3`；点击 1 次「审阅并提交」经唯一 `BoundaryApprovalSheet` 1 次核准码原子写入，后端 `revision` 递增且 `approvalRef` 硬校验通过 | Playwright 端到端实机脚本 |
| **G-COMPAT-01** | 既有契约、边界与红线全绿 | `scripts/v37/contracts/rust.mjs --verify` 通过；`scripts/v37/boundaries/check.mjs` 通过（已放行 `@kaiwu/theme-engine` 与 `@kaiwu/layout-engine`）；`left-explorer-levels.test.ts`、26 个 `data-testid`、`pnpm check:arch`、`build:editorial-html`、Swiss v2 单测全绿 | 全量门禁脚本联跑 |

---

## 六、施工任务拆分方案（Wave 0 + 4 互不碰撞施工 Worker + 1 Verifier）

### Wave 0（集成前置 · 由 Coordinator / 集成方在施工前执行）
- 在 `D:\orca库\开物v3.7\ctrl-kw37`（`kevincc/ctrl-kw37` @ `8baf8db`）切出工作分支 `feat/kw37-eu3-unified-uiux`，执行零冲突 `git merge master`（`1143d0e`），将 `demos/swiss-overprint-studio` v2 合入同一完整工作区。
- 确认基线命令可用：`pnpm typecheck`、`node scripts/v37/contracts/rust.mjs --verify`、`node scripts/v37/boundaries/check.mjs`。

### 施工 Worker 分工与互不碰撞文件所有权矩阵

> **依赖编排**：`worker-1 (eu3-contracts)` 与 `worker-2 (shell-tokens)` 可立即并行启动（先冻结 `eu3` 导出签名与 `BoundaryApprovalSheet`/`tokens.css` 契约）；`worker-3 (inspector-graphic)` 与 `worker-4 (editorial-motion)` 各自拥有完全不相交目录，待 Wave 1 接口合入后并行实施；最后由 `verifier (uiux-verifier)` 隔离实机全量验收。

| 角色 | 核心职责 | 独占文件所有权（严禁越界） | 禁止触碰 | 核心验收门槛 |
|---|---|---|---|---|
| **Worker 1**<br>`eu3-contracts` | 1. 落盘 `@kaiwu/core-contracts/eu3`（6 封闭元槽位、8 正交 Traits、四维身份、5 态证据、8 源无损投影器）；<br>2. 在 `@kaiwu/theme-engine` 沉淀模板中立的 `KAIWU_WORKBENCH_THEME_CONFIG`；<br>3. 更新 `scripts/v37/boundaries/check.mjs` 放行 `theme-engine`/`layout-engine` 给 workbench，新增 `scripts/check-uiux-guards.mjs` 反腐化门禁。 | `packages/core-contracts/src/eu3/**`<br>`packages/core-contracts/src/index.ts`<br>`packages/core-contracts/tests/eu3-projection.test.ts`<br>`packages/theme-engine/src/workbench-theme.ts`<br>`packages/theme-engine/src/index.ts`<br>`packages/theme-engine/tests/workbench-theme.test.ts`<br>`scripts/v37/boundaries/check.mjs`<br>`scripts/check-uiux-guards.mjs` | `apps/workbench/src/**`<br>`rust/**`<br>`packages/core-contracts/src/v37/generated.ts` | G-EU-01 全绿；`rust.mjs --verify` 通过；`theme-engine` 模板中立检查通过；`pnpm --filter @kaiwu/core-contracts test` & `theme-engine test` 全绿 |
| **Worker 2**<br>`shell-tokens` | 1. 建立唯一事实源 `apps/workbench/src/styles/tokens.css` 并在 `main.tsx` 首行加载；<br>2. 重构 `App.tsx` 为 6 镜头单壳路由（保 `?studio=`/`?editorial=`）；<br>3. 重构 `TopBar.tsx`（1440px 零溢出）、`LeftExplorer.tsx`（≤96px 紧凑头 + L0→L2 骨相/L0~L5 树双视图 + 通用 `Eu3OutlineList`）；<br>4. 实现 `PreviewStage.tsx` 画布平静护栏叠层、`BoundaryApprovalSheet.tsx`（唯一确认层）与 `usePendingChangeset`。 | `apps/workbench/package.json`（仅加 workspace 依赖，**禁改 version**）<br>`apps/workbench/src/styles/tokens.css`<br>`apps/workbench/src/styles.css`（**严守红线 1 字面 Hex 块**）<br>`apps/workbench/src/main.tsx`<br>`apps/workbench/src/App.tsx`<br>`apps/workbench/src/components/TopBar.tsx`<br>`apps/workbench/src/components/LeftExplorer.tsx`<br>`apps/workbench/src/components/PreviewStage.tsx`<br>`apps/workbench/src/components/ShellLensBar.tsx`<br>`apps/workbench/src/components/BoundaryApprovalSheet.tsx`<br>`apps/workbench/src/lib/pending-changeset.ts` | `packages/**`<br>`apps/workbench/src/components/RightInspector.tsx`<br>`apps/workbench/src/v37/**` | `left-explorer-levels.test.ts` 100% 通过；1440px `banner` 零溢出；`pnpm --filter @kaiwu/workbench typecheck` 与 `build` 通过 |
| **Worker 3**<br>`inspector-graphic` | 1. 改造 `RightInspector.tsx`（105px 三红卡→32px 紧凑胶囊条，保 `kw-perm-*`；落地 `TraitCardStack` 上下文检视器）；<br>2. 彻底去弹窗化 `StudioOpen` / `StandardStudio` / `authoring/Editor` / `Forms` 并接入 `LENS_GRAPHIC` 单壳、`PendingChangeset` 草稿缓冲与唯一 `BoundaryApprovalSheet`；<br>3. 把 `Notebook`/`Metrics`/`BatchWorkspace`/`ProviderPanel`/`AssetTray` 迁出畸形底抽屉升格至 `LENS_GOVERN`；<br>4. 清理 `v37/studio/*`、`v37/providers/*`、`v37/knowledge/*` 共 12+ 份 CSS 的所有硬编码蓝/白/冲突报错色与 `prefers-color-scheme`，接入 `tokens.css` 与画布平静护栏。 | `apps/workbench/src/components/RightInspector.tsx`<br>`apps/workbench/src/components/InspectorGatesTab.tsx`<br>`apps/workbench/src/components/InspectorAssumptionsTab.tsx`<br>`apps/workbench/src/components/TraitCardStack.tsx`<br>`apps/workbench/src/components/AssetTray.tsx`<br>`apps/workbench/src/v37/studio/**`<br>`apps/workbench/src/v37/providers/**`<br>`apps/workbench/src/v37/knowledge/**` | `packages/**`<br>`apps/workbench/src/App.tsx`<br>`TopBar.tsx`<br>`LeftExplorer.tsx`<br>`apps/workbench/src/v37/editorial/**`<br>`apps/workbench/src/v37/motion/**` | `window.confirm === 0`；`<dialog>` 嵌套 `=== 0`；8 层 `<details>` 清零；`G-CSS-01` & `G-FLOW-01` 通过；`kw37-studio`/`kw37-board` 等全部红线锚点保留 |
| **Worker 4**<br>`editorial-motion` | 1. 去弹窗化 `EditorialStudio.tsx`，按 `LENS_EDITORIAL`（16 母版+风格 DNA）与 `LENS_MOTION`（场景动效+HeadRig+时间轴+角色）融入单壳（同时保障 `standalone-editorial.html` 离线包零破损 & `tests/v37/EDITORIAL/boundaries.mjs` 全绿）；<br>2. 彻底根治 `editorial.css` 强锁白底与 `#2058e8` 电光蓝，接入 `tokens.css` 墨夜暗色 Chrome；<br>3. `LayerInspectorPanel` 接入 EU 3.0 投影与锁区平静护栏；将孤岛组件 `CharacterStage`/`ArtDirections`/`VariantBoard` 接入对应镜头；<br>4. 将 `demos/swiss-overprint-studio/src/styles.css` 视觉 Token 对齐朱砂/宣纸并补全 `[data-theme="dark"]`（保全部 17 个 testid 与 `verify-e2e.mjs`）。 | `apps/workbench/src/v37/editorial/**`<br>`apps/workbench/src/v37/motion/**`<br>`apps/workbench/src/components/CharacterStage.tsx`<br>`apps/workbench/src/components/ArtDirections.tsx`<br>`apps/workbench/src/components/VariantBoard.tsx`<br>`demos/swiss-overprint-studio/src/styles.css` | `packages/**`<br>`apps/workbench/src/App.tsx`<br>`TopBar.tsx`<br>`LeftExplorer.tsx`<br>`apps/workbench/src/v37/studio/**` | `tests/v37/EDITORIAL/boundaries.mjs`、`pnpm run build:editorial-html`、RigQA 选择器、Swiss v2 单测与 E2E 全绿；暗色下零白屏 |
| **Verifier**<br>`uiux-verifier` | 只读验收 + 隔离实机 Playwright 核验：跑通全部 6 项反腐化门禁（G-EU-01 ~ G-COMPAT-01）、更新/确认 E2E 回归（隔离数据根 + `--control-port 0 --preview-port 0`），采集 1440×900 After 基准截图并与 `#7` 的 2 张 Before 截图逐项对照签收。 | 验收报告与隔离截图（仅写 Artifact 目录；如需同步 E2E 单壳断言需经管控批准） | 业务源码只读 | 6 项硬指标 100% 达标 + Before/After 实机截图视觉对比通过 |

---

## 七、已批准生效决议

1. **Wave 0 底座同步（已批准并执行）**：在 `D:\orca库\开物v3.7\ctrl-kw37` 从 `kevincc/ctrl-kw37` (`8baf8db`) 派生施工分支 `feat/kw37-eu3-unified-uiux` 并零冲突 `git merge master`（`1143d0e`，同步 Swiss Overprint v2）。
2. **E2E `dialog[name="创作工程"]` 单壳断言迁移（已批准）**：按本宪法彻底去模态化后，同步将 `R03/C08/STANDARD` 中过时的 `getByRole('dialog', { name: '创作工程' })` 更新为单壳语义定位（`role="region"` / `[data-lens="graphic"]`），同时保留 `role="dialog" aria-label="人工核准"` 作为全局唯一边界核准层。
