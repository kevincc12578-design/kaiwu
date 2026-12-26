# 开物 v3.7 UI/UX 全量架构总定义（EU-First 原版融合版）

> **版本状态**：Master Architecture v1.0 · 2026-12-18 · 架构总设计师（`arch-chief`）融合定稿（正式落盘至主仓）  
> **对齐基线**：本机 EU 3.0 原典（`D:\ai项目库\EU理论\` 0.1–0.3 + M1 工程化手册）× 开物 v3.7 宪法（[KAIWU_V37_EU3_UIUX_CONSTITUTION.md](file:///D:/orca库/开物v3.7/ctrl-kw37/docs/design/KAIWU_V37_EU3_UIUX_CONSTITUTION.md)）× `ctrl-kw37` 全仓 TS/Rust 源码实勘（`#87` `@arch-components` + `#88` `@arch-pipeline` + `#89` 接口对齐）  
> **唯一目标仓与分支**：`D:\orca库\开物v3.7\ctrl-kw37`（分支 `feat/kw37-eu3-unified-uiux`）  
> **实机编译诚实标注（Rust 工具链待恢复说明）**：当前宿主机 `.rustup` 工具链处于悬空状态，因此本轮 **TypeScript 全链路（唯一 EU 3.0 内核、3×2 冻结皮肤引擎、17 枚可复用基线组件、双轨编译器、原版真机证伪器、Node MCP/CLI、单壳工作台及统一看门狗）100% 实机落地并验真**；Rust 端 `rust/crates/kaiwu-cli` 薄桥接（调用共享唯一 TS 内核）的二进制重建（`pnpm build:rust` / `rust/bin/kaiwu.exe`）与 `cargo test` 显式记为待恢复宿主机 `.rustup` 工具链后补编译验收，绝不以假绿或跳过冒充已编。

---

## 第一篇 · 第一性原理与一屏骨相（L0 → L1 → L2）

### 1.1 两次根本纠偏与「双面一体」终极定位

本总定义从根上终结前期演进中的两个结构偏差：

1. **纠偏一 · 彻底消灭「孤岛两张皮」**：此前在仓库旁新建的 `baseline-starter/` 与 `scripts/init-baseline-app.mjs`（含 `4375`/`4390` 独立玩具入口）导致 EU-First 装配内核、15 枚标准组件与 3 套冻结皮肤游离于开物原版之外，形成第二套维护成本极高的平行世界。**开物 v3.7 的唯一合法形态是将 EU-First 基线 100% 焊进原版核心包、双轨编译器、真机证伪器、MCP/CLI 通道、单壳工作台与内置 Skill，随后零残留彻底拆除 `baseline-starter/` 孤岛。**
2. **纠偏二 · 认清主客关系，确立「双面一体」架构**：
   - **第一主体（AI 强制施工底座）**：这套 EU 3.0 UI/UX 基线、封闭原型池、冻结皮肤与联合验收引擎，**首先是写给 AI（包括我们自己和全部研发 Agent）做前端/设计时强制走的工程轨道**。AI 不再自由编造零散 TSX、硬编码色值或随机布局，而是查原版原型池 → 交纯 JSON 声明式装配单 → 接受联合验收（精确 `⊥_D / ⊥_A / H_cut / H_bind` 打回）→ 经原版双轨编译器直出零漂移产物与 Ed25519 证伪凭证。
   - **第二主体（人类单壳多镜验收台）**：原版 `apps/workbench`（控制域 `4360` + 隔离预览域 `4361`）不是点假数据按钮的玩具展厅，而是**人类审图、核对 EU 骨相、审阅 Trait 与来源/错题、精修与边界签发（`BoundaryApprovalSheet`）的唯一控制台**——直连消费 AI 经 MCP 产出并入库的真实项目。

### 1.2 EU 3.0 第一性原理如何统摄开物全量 UI/UX

源自本机 EU 3.0 总纲与工程化手册的四条铁律，直接决定开物 v3.7 全栈 UI/UX 的每一根边界：

| EU 3.0 原典铁律 | 开物 v3.7 UI/UX 工程转译 | 彻底根治的传统前端/设计顽疾 |
|---|---|---|
| **三元正交分离**<br>`支撑 (Support) ⊥ 作用 (Action/Role) ⊥ 表达 (Representation)` | 业务事实与容量归 **Support**（纯 JSON 支撑与密度上限）；交互/写权/锁区/核算归 **Action**（5 类工程边 + `FUTURE` 动作集）；皮肤/布局/组件形态归 **Representation**（冻结 3×2 皮肤 + L1–L4 组件库）。 | 消灭“每做一个新业务/新媒介就重造一套 Schema 和一套页面壳”、消灭业务数据里偷塞颜色/像素/CSS（更新污染）。 |
| **四维身份与绝对参照**<br>`(eid, rid, chash, oid)` + `(parentEid, L0..L5)` | 每个 UI/设计实体同时拥有持续身份 `eid`、修订 `rid`、真 SHA-256 内容摘要 `chash`（`hashCanonical`）与出现位置 `oid`；层级强制绝对连续 `L0→L5`、单父无环、0 裸 `eu_L*` 展示名。 | 消灭 `gap=1` 相对层差在未来改版下分叉、消灭汇总数对但实例错位（EU 手册 `E-01`）、消灭跨视图失联。 |
| **显式七细态与五视觉桶**<br>`verified / unknown / not_evaluated / conflict / ⊥_D / ⊥_A / stale` | 严禁把“缺证据（`unknown`）”“缺检查器（`not_evaluated`）”“搭配不可行（`⊥_D`）”“动作被禁止（`⊥_A`）”混为一谈；缺证时保留试算但阻断提交与导出。 | 消灭“静默降级报假绿灯”、消灭拖拽撞墙后底部弹红字、消灭无证放行。 |
| **草稿低摩擦 × 边界高仪式**<br>`守住真正产生后果的入口` | 草稿编辑零弹窗写入 `PendingChangeset`；仅在 `COMMIT` / `EXPORT` / `GRANT` / `ADOPT` 等后果边界拉起全应用唯一 `<dialog>`（`BoundaryApprovalSheet`），并检验事前固定行动抗撤回稳健性。 | 消灭 3 层 `<dialog>` 套娃、42 处 `<details>` 手风琴与 5 套割裂核准码。 |

### 1.3 一屏全显骨相矩阵（L0 → L1 → L2）

#### L0（1 行总公式）
> **`多域支撑 (Support) × 封闭六元槽与八特征 (6 MetaSlots × 8 Traits) × 原版单源装配编译 (EU-First Kernel & Dual Compiler) ⊥ 实机证伪与单壳签收 (CDP Witness × One Shell 6 Lenses)`**

#### L1 → L2 全量骨相总图（6 主干 · 18 单元 · 全媒介 × 双面向一屏对齐）

> 图例：`●` 原版原生承载 ｜ `▲` Phase 2 焊入原版收编 ｜ `◐` 兼容投影过渡（零破坏存量）

| L1 主干 | L2 本体单元 | AI 强制施工面（MCP / CLI / 编译器） | 人类验收台面（`apps/workbench`） | 应用工作台 (`APP`) | 叙事空间 (`SITE/3D`) | 平面多尺寸 (`GRAPHIC`) | 动态角色 (`MOTION`) |
|---|---|---|---|---|---|---|---|
| **本体与契约** | 封闭六元槽 | `●` 6 槽永久封闭 | `●` 唯一大纲骨相 | `●` 16 原型归 6 槽 | `◐` 29 类→6 槽 | `◐` 7/24 层→6 槽 | `◐` 8/24 件→6 槽 |
| | 四维身份链 | `▲` 真 SHA-256 哈希 | `●` `eid/rid/chash/oid` | `▲` 唯一 `data-eu-id` | `●` 节点双向索引 | `●` 图层+原件指纹 | `●` 部位+包指纹 |
| | 绝对参照树 | `▲` L0→L5 连续校验 | `●` 红线六档色阶 | `▲` 单父无环树 | `●` 31 旗舰全绿 | `◐` 补齐父子锚 | `◐` 单向深度 1 锚 |
| **支撑与表达** | 声明装配单 | `▲` `.eu3.json` 纯数据 | `▲` 直载真实工程 | `▲` 0 行手写 TSX | `◐` 首批 5 标杆 | `●` 母版/DNA 规格 | `●` 动效/骨骼工程 |
| | 冻结皮肤层 | `▲` 3×2 单文件引擎 | `●` 唯一 `--kw-*` 源 | `▲` 3 肤×明暗 6 组 | `●` 3 肤+2 配方 | `●` Chrome⊥画布色 | `●` Chrome⊥舞台色 |
| | 物理动效层 | `●` 弹簧+可中断 FLIP | `●` 0 `transition:all` | `●` 邻居抖动≤1px | `●` 20ms SVG 降级 | `●` 多尺寸约束求解 | `●` BigInt 微秒轴 |
| **组件与复用** | L1 媒介壳 | `▲` `@kaiwu/registry` | `●` 4361 沙箱渲染 | `▲` `EuAppShell` | `●` 叙事/WebGL2 壳 | `●` 多画板/5 景深 | `●` 同步/骨骼舞台 |
| | L2 区域件 | `▲` 8 基线+12 专业 | `▲` 组件库分类浏览 | `▲` 表/看板/抽屉 | `●` Bento/流式引用 | `●` 矢量/混色原语 | `●` 四通道/引脚 |
| | L3-4 原语护栏 | `▲` 4 原语+3 护栏 | `●` 平静琥珀锁区 | `●` ExactGlyphReel | `●` 玻璃坞/微交互 | `●` 防膏药去背 | `●` 透孔/补底审计 |
| **联合与编译** | 联合验收器 | `▲` `verifyEuAssembly` | `▲` 红牌归因展示 | `▲` 14 错码全拦截 | `●` 语义 100/100 | `●` 不可满足显报 | `●` 安全包络校验 |
| | 双轨编译器 | `▲` React + 单文件 | `▲` Bridge 实时预览 | `▲` 0 `@kaiwu/*` 包 | `●` 31 双轨零破坏 | `●` 离线 HTML/SVG | `●` 离线/D3D11 导 |
| | 孤岛清零锁 | `▲` 禁建独立 Starter | `●` 仅真实工作区 | `▲` 删 `4375/4390` | `●` 禁新增巨石壳 | `●` 零外链资源 | `●` 零孤岛阶段 |
| **证伪与进化** | 真机证伪器 | `●` CDP 3 断点+AA | `●` `ENG` 硬门禁 | `●` 顶栏 48px+0 溢 | `●` 0 泄漏+降级 | `●` 透明≥35% 审计 | `●` 残影≤0.18 ROI |
| | 离线验签链 | `●` Ed25519 Witness | `●` 验签态绑定 | `●` 产物哈希互锁 | `●` 双产物签发 | `●` 字体哈希溯源 | `●` 4×3 RigQA 证 |
| | 错题沉淀环 | `▲` 反例→规则固化 | `●` `govern` 一等镜 | `▲` 错题进看门狗 | `●` 回归用例锁定 | `●` 错题直跳原片 | `●` 盲测重放验证 |
| **通道与签收** | AI 施工通道 | `▲` 22 枚 MCP(双端) | `●` 10 工具兼容锁 | `▲` 3 枚 EU 工具 | `●` 模板/组件检索 | `●` 母版/DNA 工具 | `●` 拆层/壁纸工具 |
| | 单壳六镜头 | `▲` `registerInWorkbench` | `●` 6 镜零套娃 | `●` `web/registry` | `●` `web/registry` | `●` `graphic/edit` | `●` `motion` 镜头 |
| | 边界高仪式 | `●` 草稿 0 弹窗队列 | `●` 唯一核准 Sheet | `●` 锁区 `⊥_A` 阻断 | `●` 视觉签收重裁 | `●` 原子写入/导出 | `●` 签发/撤回入口 |

---

## 第二篇 · 开物 v3.7 UI/UX 五层原版全量架构

### 2.1 五层全栈包落位与严格依赖流向图

开物 v3.7 的全部 UI/UX 能力**100% 落位在原版 Monorepo 既有包体系内**，严禁在包外另建第二套内核、第二套样式或第二套验证脚本。

```mermaid
flowchart TB
  subgraph L1["Layer 1 · 本体与契约层 (唯一事实源 · 零 UI/DOM 依赖)"]
    CC["@kaiwu/core-contracts<br/>• eu3/types,validator,projectors (6槽×8Traits×7细态)<br/>• eu3/archetypes,assembly-schema,joint-verifier,assembly-bridge (Phase 2 焊入)<br/>• contract.ts (v3.6 零改动) & v37/generated.ts (Wire 零改动)"]
    RCC["rust/crates/kaiwu-contracts<br/>• v37 Wire 严格 serde(deny_unknown_fields) 零改动"]
  end

  subgraph L2["Layer 2 · 表达与动效基础引擎 (单文件自包含 · 模板中立)"]
    TE["@kaiwu/theme-engine/src/index.ts<br/>• 单文件 0 import 自包含<br/>• 3 冻结皮肤 × 明暗 6 组 + renderFrozenSkinsCss<br/>• verifyFrozenSkinsContrast (>=4.5:1)"]
    LE["@kaiwu/layout-engine/src/index.ts<br/>• 单文件 0 import 自包含<br/>• 闭式物理弹簧 + 可中断反缩放 FLIP + 容器断点"]
  end

  subgraph L3["Layer 3 · 四大媒介原语与可复用组件层"]
    REG["@kaiwu/registry<br/>• 主入口: 68 既有组件 / 2 配方 / 31 壳 (永久冻结计数)<br/>• 子入口 /eu3-baseline: 17 枚标准组件 + EuAssemblyRenderer<br/>  + .kwb-* 隔离样式 + collectEu3BaselineSourceFiles()"]
    GE["@kaiwu/graphic-engine<br/>• 24 图层文档 / 多尺寸约束求解 / 防膏药透明审计 / 风格 DNA"]
    L2D["@kaiwu/live2d-runtime<br/>• 四通道遮罩 / 透孔与补底审计 / CCS 骨骼包络 / 弹簧物理"]
    FN["@kaiwu/fonts & @kaiwu/brand-kit"]
  end

  subgraph L4["Layer 4 · 双轨编译、真机证伪与 AI 强制施工通道"]
    CMP["@kaiwu/compiler<br/>• v36 双轨导出 (零破坏)<br/>• 新增 compileEuAssemblyProject():<br/>  轨道A 独立 React 源码包 (0 @kaiwu/*)<br/>  轨道B 离线单文件 HTML (含 MessageChannel Bridge)"]
    VER["@kaiwu/verifier (白名单仅依赖 core-contracts)<br/>• 静态 AST + 原生/CDP 三断点探针 + WCAG AA<br/>• 锁区几何 + 因果交互回放 + Ed25519 Witness"]
    MCP["@kaiwu/mcp-server + rust/crates/kaiwu-cli<br/>• Legacy 10 工具红线 100% 保留<br/>• v3.7 完整模式 19 → 22 工具 (+3 EU-First 工具)<br/>• CLI: kaiwu eu archetypes|verify|compile<br/>• 统一门禁: check-uiux-guards / check-eu-app / check:arch"]
  end

  subgraph L5["Layer 5 · 人类单壳验收台 & AI 施工宪法"]
    WB4360["apps/workbench 控制面 (4360)<br/>• 严禁直引 @kaiwu/registry (守 boundaries 白名单)<br/>• 6 平级镜头 + Eu3OutlineList + TraitCardStack<br/>• PendingChangeset → 唯一 BoundaryApprovalSheet"]
    WB4361["apps/workbench 预览沙箱 (4361)<br/>• 隔离 iframe 渲染单文件产物<br/>• MessageChannel 双向点选 data-eu-id"]
    SKL["skills/kaiwu-workbench<br/>• SKILL.md + references/eu-first-frontend-sop.md<br/>• AI 强制 5 步施工协议与 H_cut/H_bind 规程"]
  end

  CC --> TE
  CC --> LE
  CC --> REG
  TE --> REG
  LE --> REG
  CC --> GE
  CC --> L2D
  CC --> CMP
  TE --> CMP
  REG --> CMP
  FN --> CMP
  CC --> VER
  CC --> MCP
  CMP --> MCP
  VER --> MCP
  REG --> MCP
  CC --> WB4360
  TE --> WB4360
  LE --> WB4360
  GE --> WB4360
  L2D --> WB4360
  CMP --> WB4361
  MCP -->|registerInWorkbench 写入 RevisionStore| WB4360
  WB4360 <-->|同源安全 MessageChannel| WB4361
  SKL -.强制约束 AI 调用.-> MCP
```

### 2.2 逐层精确职责与源码级落点

| 层级 | 原版包 / 目录 | 核心职责 | Phase 2 精确增量（焊进原版） |
|---|---|---|---|
| **Layer 1** | `packages/core-contracts` | 全系统唯一 EU 3.0 本体、v3.6 契约、v3.7 Wire 类型与 FIPS 180-4 同步 SHA-256（`hashCanonical`） | 在 `src/eu3/` 焊入 `archetypes.ts`、`assembly-schema.ts`、`joint-verifier.ts`、`assembly-bridge.ts`；废除孤岛伪哈希与重复枚举；`package.json` 导出 `"./eu3"` |
| **Layer 2** | `packages/theme-engine`<br>`packages/layout-engine` | 模板中立、单文件自包含的视觉 Token 引擎与物理弹簧/FLIP 布局引擎 | 在 `theme-engine/src/index.ts` 内联 3 套冻结皮肤 × 明暗 6 组、`renderFrozenSkinsCss`、`verifyFrozenSkinsContrast`；`KAIWU_WORKBENCH_THEME_TOKENS` 改从 `kaiwu-paper` 零副本派生 |
| **Layer 3** | `packages/registry`<br>`packages/graphic-engine`<br>`packages/live2d-runtime` | 四大媒介共享可复用组件库、平面多尺寸/防膏药引擎、动态壁纸/HeadRig 运行时 | **冻结 68 既有注册表计数不动**；新增子入口 `packages/registry/src/eu3-baseline/**`（`./eu3-baseline`），收编 17 枚冻结组件 + `EuAssemblyRenderer` + `.kwb-*` 样式（`@layer kaiwu-baseline`）+ `collectEu3BaselineSourceFiles()` |
| **Layer 4** | `packages/compiler`<br>`packages/verifier`<br>`packages/mcp-server`<br>`rust/crates/kaiwu-cli` | 双轨编译导出、真机隔离证伪与 Ed25519 签发、Node/Rust 双端 MCP & CLI、架构看门狗 | `compiler` 新增 `compileEuAssemblyProject`；`verifier` 零新依赖复用全部探针；`mcp-server`（Node 端本轮 100% 实机落地）与 `kaiwu-cli`（Rust 薄桥接，待当前宿主机悬空 `.rustup` 恢复后补编译 `kaiwu.exe`）在 v3.7 模式同步注册 3 枚 EU 工具（共享 TS 唯一内核）；`check-uiux-guards` + `check-eu-app` + `check:arch` 统一看门狗 |
| **Layer 5** | `apps/workbench`<br>`skills/kaiwu-workbench` | 人类单壳 6 镜验收控制台（4360 控制面 + 4361 沙箱面）与 AI 施工宪法 Skill | `server/eu-assembly-store.ts` 接入 `RevisionStore` 与 `4361` 隔离渲染；`TopBar` 工作区真实工程置顶 + 预览皮肤切换；`LeftExplorer` 组件库增加「EU 基线」分类；更新 `SKILL.md` 与 `eu-first-frontend-sop.md` |

### 2.3 十条不可逾越的源码级架构红线（实勘锚点）

任何 Phase 2 及后续施工都必须 100% 遵守以下 10 条实测红线：

1. **红线 R1 · 31 份 v3.6 模板与语义健康 100/100 零破坏**：[check-architecture.ts](file:///D:/orca库/开物v3.7/ctrl-kw37/scripts/check-architecture.ts#L15-L88) 与 `eu3-projection.test.ts:L782-799` 严检 31 目录、`L0..L5` 连续性、0 裸 `eu_L*` 与 100/100 健康分。
2. **红线 R2 · 既有 68 枚注册表计数零污染**：[check-architecture.ts](file:///D:/orca库/开物v3.7/ctrl-kw37/scripts/check-architecture.ts#L194-L197)、[verify_v36_mcp_gate.ts](file:///D:/orca库/开物v3.7/ctrl-kw37/tests/verify_v36_mcp_gate.ts#L78-L81)、[cli_mcp_daemon.rs](file:///D:/orca库/开物v3.7/ctrl-kw37/rust/crates/kaiwu-cli/tests/cli_mcp_daemon.rs#L71-L76) 均硬断言 `components.length === 68 / recipes === 2 / shellStyles === 31`。**EU-First 17 枚基线组件必须归属独立子入口 `@kaiwu/registry/eu3-baseline`，绝不插入 `REGISTRY_MANIFESTS`。**
3. **红线 R3 · v3.6 10 枚 MCP 工具与 Rust Legacy 发现红线**：[mcp-tool-contract.ts](file:///D:/orca库/开物v3.7/ctrl-kw37/scripts/mcp-tool-contract.ts#L1-L14)、[check-architecture.ts](file:///D:/orca库/开物v3.7/ctrl-kw37/scripts/check-architecture.ts#L154-L160) 与 [mcp_tools.rs](file:///D:/orca库/开物v3.7/ctrl-kw37/rust/crates/kaiwu-cli/src/mcp_tools.rs#L53-L82) 锁死 legacy 模式严格 10 工具。**所有新增 EU-First 工具仅在 v3.7 完整模式（`KAIWU_V37_MCP=1` / 非 legacy）暴露，且同步在 Rust `discovery(true)` 屏蔽。**
4. **红线 R4 · Rust `v37` Wire 字节级零改动**：`rust/crates/kaiwu-contracts/src/v37/mod.rs`（`#[serde(deny_unknown_fields)]`）与 `packages/core-contracts/src/v37/generated.ts` 保持 100% 字节兼容，`node scripts/v37/contracts/rust.mjs --verify` 持续绿灯。
5. **红线 R5 · `theme-engine` & `layout-engine` 单文件自包含与模板中立**：[check-uiux-guards.mjs](file:///D:/orca库/开物v3.7/ctrl-kw37/scripts/check-uiux-guards.mjs#L397-L443) 与 [template-agnostic.ts](file:///D:/orca库/开物v3.7/ctrl-kw37/scripts/template-agnostic.ts#L5-L14) 强制 `packages/theme-engine/src/index.ts` 与 `packages/layout-engine/src/index.ts` **零 import/export from 任何文件**，且严禁出现任何旧旗舰名（`kaiwu-paper` / `linear-obsidian` / `daylight-ink` 已实测不撞正则，但注释亦不得提及旧旗舰名）。
6. **红线 R6 · 4360 控制面与 4361 预览沙箱依赖隔离**：[boundaries/check.mjs](file:///D:/orca库/开物v3.7/ctrl-kw37/scripts/v37/boundaries/check.mjs#L23-L38) 锁死 `apps/workbench/src`（不含 `@kaiwu/registry`）与 `packages/verifier/src`（仅允许 `@kaiwu/core-contracts` 及 Node 标准库）。工作台渲染装配单产物统一走 4361 隔离 iframe + `MessageChannel`，不破边界白名单。
7. **红线 R7 · CSS 前缀隔离与 `LeftExplorer` 色阶红线**：[styles.css](file:///D:/orca库/开物v3.7/ctrl-kw37/apps/workbench/src/styles.css) 的 `.kw-eu-level[data-level="L0".."L5"]` / `mismatch` / `.kw-eu-legend` 精确色值与 0 `!important` 不可触碰（保 `left-explorer-levels.test.ts`）；收编的基线组件样式统一切换 `.kwb-*` 前缀 + `@layer kaiwu-baseline`，彻底消灭实测的 11 处 `.kw-*` 重名冲突。
8. **红线 R8 · 导出 React 源码包 0 `@kaiwu/*` 依赖**：所有经 `@kaiwu/compiler` 导出的独立 React 项目必须通过 `assertNoWorkspaceImports`，脱离开物 Monorepo 可独立 `npm install && npm run build`。
9. **红线 R9 · `apps/workbench/server/**` 严格模块行数上限**：[check-architecture.ts](file:///D:/orca库/开物v3.7/ctrl-kw37/scripts/check-architecture.ts#L105-L125) 实测现状 `index.ts` 已 `549/550` 行、`preview-renderer.ts` 已 `148/150` 行、`real-backend.ts` 已 `491/550` 行。新增 EU 装配单后端路由与仓储必须拆入独立模块（`eu-assembly-store.ts` / `eu-assembly-routes.ts`），严禁撑爆 550/150 行上限。
10. **红线 R10 · 版本一致性与反孤岛永久红线**：全仓版本号保持 `scripts/bump-version.ts --check` 一致（本轮不私改单个 `package.json` 版本）；Phase 2 拆除孤岛后，`scripts/check-uiux-guards.mjs` 永久断言仓库根不存在 `baseline-starter/` 且不存在 `scripts/init-baseline-app.mjs`。

---

## 第三篇 · 四大媒介统一 EU 基线与组件复用体系

### 3.1 四大媒介统一底座（6 元槽 × 8 Traits × 5 工程边 × 5 视觉桶）

无论 AI 接手的是后台中台、品牌空间官网、多尺寸海报还是动态角色壁纸，全部映射到同一套正交语法：

- **永久封闭 6 元槽（`Eu3MetaSlot`）**：`work (L0)` · `surface (L1)` · `region (L2)` · `subject (L3)` · `content (L3–L4)` · `decorator (L4–L5)`。
- **8 组正交特征（`Eu3TraitKey`）**：`geometry` · `typography` · `appearance` · `lockGuard` · `provenance` · `motionRig` · `variantLink` · `interactionFsm`（检视器只渲染已挂载卡片，同时展开 ≤ 3 块）。
- **5 类标准工程边（`Eu3EdgeKind`）**：`compose`（组成，单父无环）· `constrain`（约束/锁区防护）· `reference`（引用/筛选联动）· `account`（核算计数，严格防父子/同指标双计）· `joint_verify`（联合验收）。
- **显式 7 细态 → 5 视觉桶（`Eu3VisualBucket`）**：`verified`（绿）· `unknown`（琥珀，映射原装配单 `pending`）· `unevaluated`（中性灰，映射 `not_evaluated`/`muted`）· `blocked`（红，汇总 `conflict` / `infeasible(⊥_D)` / `action_forbidden(⊥_A)`）· `stale`（紫）。

#### 四大媒介专属基线与硬不变量矩阵

| 媒介家族 (`mediaFamily`) | L1 媒介骨架壳 | 共享 L2 / L3 可复用组件 | 独立冻结皮肤 / 材质层 | 媒介专属硬质量不变量（0 容忍） |
|---|---|---|---|---|
| **① 应用工作台**<br>`APP_WORKBENCH` | `EuAppShell`（48px 顶栏 + 240px 可折叠导航）<br>`EuAssemblyRenderer`<br>`AdaptiveWorkbenchShell` | 15 枚 `eu3-baseline` + `ExactGlyphReel` / `SlidingSegmentedControl` / `SegmentedArcGauge` / `RoundedStackedBars` / `DependencyGanttBoard` / `CommandPalette` | `@kaiwu/theme-engine` 3×2 冻结皮肤（`kaiwu-paper` / `linear-obsidian` / `daylight-ink` × light/dark） | • 6 组皮肤对比度 **≥ 4.5:1**<br>• 1440/768/390 横向溢出 **=== 0**，顶栏 **48±1px**<br>• 密度上限 `⊥_D`：标题 ≤36 字、KPI 1~4、表列 1~6、看板列 1~4、筛选 ≤6、表单 ≤8<br>• 邻居几何抖动 **≤ 1px**，0 `duplicateEuIds`<br>• 锁区 `⊥_A` 禁无审批通道直写；单层 `<dialog> <= 1`、0 `window.confirm` |
| **② 叙事与空间官网**<br>`NARRATIVE_SITE`<br>`SPATIAL_3D` | `ScrollStoryHero`<br>`SinglePassWebgl2Stage`<br>`SyncedPrismStage` | `BentoRevealGrid`、`BlurTextMorph`、`ExactGlyphReel`、`RefractiveGlassDock`、`HaloGainDial`、`MagneticFolderCard`、`LiftingBookmarkDeck`、`Cylinder3dCarousel`、`IndustrialKineticLoaders` | 3×2 冻结皮肤 + `ART_DIRECTION_RECIPES`（`pro-workbench` / `tactile-editorial` 折射与弹簧预设） | • 一画布一 WebGL2 Context；Stage 0 单 Pass / Stage 1 实例化<br>• 隐藏停绘 **0 drawCalls** + 0 GPU 资源泄漏<br>• Context 丢失 / Low GPU **≤ 20ms** 切高精 SVG（`data-kaiwu-fallback`）<br>• `data-scroll-progress` 严格单调达 ≥0.995；减动效 0 像素漂移 |
| **③ 平面与多尺寸画板**<br>`GRAPHIC_DESIGN`<br>`EDITORIAL` | `GraphicStudio` 多画板壳<br>`EditorialLayerDocV2` 5 景深画布<br>`SwissOverprint` 套印画布 | 宿主控制面统一用 `EuSectionCard` / `EuTabSwitch` / `EuFormField` / `EuActionButton` / `EuStatusBadge`；画布内复用 `graphic-engine` 24 类原语与 `proposeChannel` 求解器 | 工作台 Chrome 锁定 `kaiwu-paper`（light/dark），与画布内部文档色板 / 12 维 `StyleDnaProfileV1` / 专色叠印严格解耦 | • **主体防膏药审计**：`borderTransparencyRatio >= 0.35` 且 `likelyOpaqueBox === false`<br>• **多尺寸约束求解**：安全区/出血区/固定锁区不越界，不可满足显报 `UNSATISFIABLE`<br>• `midSubject` 锁区不可批量清除；离线零外链 SVG/HTML 与 `fontHash` 溯源 |
| **④ 动态与角色舞台**<br>`MOTION`<br>`LIVE2D` | `SynchronizedStage`<br>`TimelineEditor`<br>`SceneMotionCanvas`<br>`HeadRigCanvas`<br>`LayeredWallpaperStage` | 宿主控制面复用 `EuStatusBadge` / `EuDetailDrawer` / `EuActionButton` / `EuTabSwitch`；舞台内复用 `live2d-runtime` 弹簧物理、`one-euro-filter`、`ccs-surface`、四通道遮罩 | Chrome 锁定 `kaiwu-paper`（light/dark）；舞台由 `HeadRigStyleRecipe` / 四通道遮罩 / C++20 D3D11 着色器驱动 | • **BigInt 微秒整数时间轴**（`durationUs` + 有理帧率零浮点漂移）<br>• **透孔与补底双审计**：0 未修补内洞、残影 **≤ 0.18**、`NEEDS_INPAINT` 强限 `maxAllowedSwingScale <= 0.25`、配准残差 **≤ 1.5px**<br>• 深度 1 单向父子锚 + 隔离 ROI 证伪 + HeadRig CCS 安全偏航包络 |

### 3.2 L1–L4 全量可复用组件分层与增强衔接协议

将收编的 **17 枚 EU-First 冻结基线件**（`@kaiwu/registry/eu3-baseline`）与既有 **37 枚非巨石高价值原语**（`@kaiwu/registry` 主入口）统一编入四层体系，彻底终结孤立重写：

| 组件层级 | 对应元槽 | EU-First 冻结默认件（17 枚，落于 `packages/registry/src/eu3-baseline/`） | 既有 37 枚高价值非巨石原语归位 | 确定性增强衔接协议 |
|---|---|---|---|---|
| **L1 · 媒介骨架壳** | `surface` | `EuAppShell`（内含 `Eu3InspectorDrawer`）、`EuAssemblyRenderer`（总装配引擎） | `AdaptiveWorkbenchShell`、`ScrollStoryHero`、`SinglePassWebgl2Stage`、`SyncedPrismStage` | `EuAssemblyRenderer` 消费 `EuAssemblyDocument`，将每个 `unit.eid` 原样唯一透传至 `data-eu-id`（0 `duplicateEuIds`），同步注入 `data-meta-slot` / `data-eu-level` / `data-eu-mutable` / `data-eu-evidence` |
| **L2 · 区域功能件** | `region` / `subject` | `EuNavRail`、`EuPageHeader`、`EuFilterBar`、`EuMetricCardStrip`、`EuDataTable`、`EuBoardColumns`、`EuDetailDrawer`、`EuSectionCard` | `DataMetricCard`、`FilterTablePanel`、`BentoRevealGrid`、`DependencyGanttBoard`、`SegmentedArcGauge`、`RoundedStackedBars`、`OnboardingChecklist`、`BreadcrumbFileExplorer`、`AiStreamCitations`、`CoverDropImporter`、`HolographicCheckoutCard`、`WeatherCurveScrubber` | `EuSectionCard` 作通用容器槽承载专业图表/甘特图；`EuMetricCardStrip` 数值槽支持 `enhancement: 'exact-glyph-reel'`；`EuNavRail` 支持 `variant: 'refractive-glass-dock'` 升级 |
| **L3 · 原子微交互原语** | `content` | `EuTabSwitch`、`EuFormField`、`EuActionButton`、`EuEmptyState` | `ExactGlyphReel`、`BlurTextMorph`、`MorphActionButton`、`RefractiveGlassDock`（含 `SlidingSegmentedControl`）、`TabGroupBar`、`CommandPalette`、`SdkCodeSwitcher`、`OtpMorphInput`、`FluidAccordion`、`SecretKeyMaskRow`、`InlineRewriteDraft` 等 21 枚 | 共享 `@kaiwu/layout-engine` 物理弹簧与可中断 FLIP；`SlidingSegmentedControl` 赋能 `EuTabSwitch`；`MorphActionButton` 赋能 `EuActionButton` 原地无抖动态变 |
| **L4 · 护栏与治理饰件** | `decorator` | `EuStatusBadge`、`EuToastBar`、`EuConfirmModal` | `InlineStackConfirm` + 工作台级 `BoundaryApprovalSheet` / `LockGuardOverlay` / `ProvenancePin` / `IncidentPill` | 强绑 5 视觉桶 `--kw-state-*` 与平静琥珀锁区；禁止任何 L3/L4 件触发 `window.confirm` 或第 2 层 `<dialog>` |

### 3.3 三套冻结皮肤单一事实源与 CSS 隔离规范

- **唯一定义落点**：全部内联于 `packages/theme-engine/src/index.ts`（0 相对 import，同步在 `workbench-theme.ts` 重导出），包含 `KAIWU_FROZEN_SKINS = ['kaiwu-paper', 'linear-obsidian', 'daylight-ink'] as const` × `light | dark` 共 6 组完整 Token。
- **单一事实源消重**：`KAIWU_WORKBENCH_THEME_TOKENS` 改由 `KAIWU_FROZEN_SKIN_TOKENS['kaiwu-paper']` 直接派生（0 副本）；五态主 Token 统一为 `--kw-state-{verified,unknown,unevaluated,blocked,stale}`，提供只读兼容别名 `--kw-state-pending` / `--kw-state-muted` / `--kw-pass` / `--kw-warn` / `--kw-fail`。
- **样式前缀与层级隔离**：`packages/registry/src/eu3-baseline/baseline.css` 全部类名前缀切为 `.kwb-*` 并包裹于 `@layer kaiwu-baseline`，彻底消除与工作台 `styles.css`（`.kw-*`）实测的 11 处重名碰撞（`kw-badge`, `kw-brand`, `kw-btn`, `kw-input`, `kw-mono`, `kw-select`, `kw-shell`, `kw-topbar`, `kw-topbar-center`, `kw-topbar-left`, `kw-topbar-right`）。
- **固化已验真视觉修复（防止回退）**：
  1. 激活态计数徽标 `.kwb-filter-chip-count` 与 `.kwb-tab-count` 固定 `opacity: 1`（确保 `kaiwu-paper/light` 朱砂底 `#C84B31` 上纯白对比度 `4.66:1 >= 4.5:1`）；
  2. 数据表紧凑列 `.kwb-col--compact` 宽度 `148px`，等宽单号单元格 `.kwb-td--mono` 强制 `white-space: nowrap`；
  3. 全样式表 0 硬编码色值、0 `transition: all`、0 `width/height/top/left` 过渡、0 `@media (prefers-color-scheme: dark)`。

### 3.4 31 套存量巨石模板渐进退役路线

| 阶段 | 策略 | 精确执行项 | 兼容保障 |
|---|---|---|---|
| **Phase A（立即冻结）** | 止血不再新增巨石 | 31 套既有 `v36-dual` 模板保留不动并标记历史巨石身份；门禁禁止新增非 `eu-assembly-renderer` 的 `selfContained: true` 巨石壳，所有新页面 100% 走 EU 装配单或 L1–L4 组合。 | 31/31 既有 `v36-dual` 回归与 `audit:semantics` 100/100 零触碰 |
| **Phase B（首批 5 标杆对照投影）** | 用真实等价投影验证表达力 | 挑选 5 套典型旗舰建立对照 `.eu3.json` 装配单并验真：① `v34-linear-workspace`（`linear-obsidian` 看板/列表）；② `flagship-veltrix-revenue`（`kaiwu-paper` + `ExactGlyphReel` + 图表）；③ `v34-daylight-eink`（`daylight-ink` 纸墨工作区）；④ `flagship-talmo-studio`（`EuAppShell` + 专业 L2 `DependencyGanttBoard`）；⑤ `v34-defined-aurora`（叙事+WebGL2 组合原型）。 | 与原巨石并行双测，实机 Playwright + 视觉对比全绿后方才替换默认源 |
| **Phase C（批量降格收编）** | 从万行巨石降维至 ~120 行装配单 | 21 套 `APP_WORKBENCH` 陆续降格为声明式 `.eu3.json`；10 套 `NARRATIVE_SITE` 拆为 L1–L3 组合，定制 GLSL 沉淀为 `SinglePassWebgl2Stage` 着色器预设。 | 每次迁移走 `verify:template` + Ed25519 重签，零功能退化 |

### 3.5 错题沉淀回基线的工程闭环（EU 3.0 手册 §15–§16 落地）

> *“一条错误记录只有改到了下一次的提问、接口、检查或撤回动作，才真正改变了工程流程。”* —— `EU工程化手册.md#L424`

在开物 v3.7 中，错题不是只躺在 `Notebook` 里给人看的日记，而是通过 **四步自动硬化闭环** 直接升级 AI 施工基线：

```mermaid
flowchart LR
  A["1. 真实故障 / 审图打回<br/>(例: 激活徽标 opacity:0.9 致对比度 4.07:1<br/>或单号列过窄折行、或指标双计)"] --> B["2. 四分入账 (Notebook 错题本)<br/>• 项目事实 (原图/实测值/来源)<br/>• 最小反例 Fixture (.eu3.json / CSS)<br/>• 条件规则 (适用边界+否决条件)<br/>• 失败归因 (⊥_D / ⊥_A / H_cut / H_bind)"]
  B --> C["3. 硬化回原版唯一基线<br/>• 视觉/CSS 错 → 改 theme-engine / eu3-baseline CSS + verifyFrozenSkinsContrast()<br/>• 结构/绑定错 → 增补 verifyEuAssembly() 规则与 EU_BASELINE_LIMITS<br/>• 壳/门禁错 → 增补 check-uiux-guards.mjs / verifier 探针"]
  C --> D["4. 正反双测锁定防复发<br/>• 错例进 tests/fixtures/ 必须红灯拦截<br/>• 修正例必须绿灯放行<br/>• 关联 unit.traits.provenance.incidentRuleRefs<br/>  供工作台 IncidentPill 实时高亮"]
```

---

## 第四篇 · 写给 AI 自己用的原版强制施工协议

本篇直接作为 `skills/kaiwu-workbench/SKILL.md` 及配套 `references/eu-first-frontend-sop.md` 的核心执行规范——**任何 AI（Antigravity / Codex / Claude / 未来子代理）在开物内接手前端或 UI/UX 任务时，必须按以下硬协议施工**。

### 4.1 跨媒介总路由规则（接单第 0 秒先判媒介）

| 用户任务类型 | 强制走的原版通道 | 严禁的错误做法 |
|---|---|---|
| **后台应用 / 工作台 / 管理中台 / 数据看板 / 表单审批** (`APP_WORKBENCH`) | **EU-First 装配单通道**：`kaiwu_eu_archetypes_list` → 写 `.eu3.json` → `kaiwu_eu_assembly_verify` → `kaiwu_eu_assembly_compile` | 严禁手写裸 React/Vue 页面壳、严禁新建独立 starter 目录、严禁自造十六进制颜色或自由 CSS |
| **平面海报 / 风格 DNA 再创造 / 多尺寸社媒套图** (`GRAPHIC_DESIGN` / `EDITORIAL`) | `kaiwu_editorial_list` / `kaiwu_style_analyze` / `kaiwu_style_create` / `kaiwu_editorial_render` + 主体防膏药透明审计 | 严禁绕过锁区、严禁把白底不透明贴图直接塞进主体 |
| **动态壁纸 / 2.5D HeadRig / 角色舞台** (`MOTION` / `LIVE2D`) | `kaiwu_scene_motion_render` / `kaiwu_live2d_decompose` + 透孔/补底/CCS 包络质检 | 严禁跳过 `dryRun: true` 或忽略 `NEEDS_INPAINT` 摆角限幅 |
| **重度空间 3D 官网 / 自定义微交互标本** (`NARRATIVE_SITE` / `SPATIAL_3D`) | `kaiwu_templates_list` + `kaiwu_registry_search` + `kaiwu_contract_lift` / `kaiwu_contract_patch` + `kaiwu_artifact_export` + `kaiwu_verify_run` | 严禁新造自包含巨石壳、严禁破坏一画布一 WebGL2 Context 与 20ms SVG 降级 |

### 4.2 AI 强制 5 步硬施工闭环（EU-First 前端主干）

1. **Step 1 · 查原版原型池与容量上限（严禁凭记忆瞎编）**
   - 调用原版 MCP **`kaiwu_eu_archetypes_list({ mediaFamily: 'APP_WORKBENCH', includeSkinCatalog: true, includeLimits: true })`**（或 CLI `kaiwu eu archetypes`）。
   - 读取返回的 16 枚封闭原型白名单（`eu.work.app`、`eu.surface.shell`、`eu.region.*`、`eu.subject.*`、`eu.content.*`、`eu.decorator.*`）、`EU_BASELINE_LIMITS`（标题 ≤36 字、KPI ≤4、表列 ≤6、看板 ≤4 等）、3 套冻结皮肤（`kaiwu-paper` / `linear-obsidian` / `daylight-ink`）、7 类合法边绑定与 5 类核算公式。
2. **Step 2 · 编写纯 JSON EU 装配单（`*.eu3.json` · 0 行 TSX / 0 行 CSS）**
   - 严格遵循 `schemaVersion: '3.0.0-eu-assembly'`，只声明三件正交事实：
     1. `units`：L0→L5 连续、单父无环、全引用白名单 `archetypeId`、人类可读 `label`（0 裸 `eu_L*`）、显式 `mutability`（凡 `LOCKED` 必写 `lockRationale`）；
     2. `edges`：5 类标准工程边（`compose / constrain / reference / account / joint_verify`）及确定性 `binding`（严禁对同一指标重复 `account`、严禁无 `approvalChannel` 直写 `LOCKED` 节点）；
     3. `support`：纯业务 JSON 数据（严禁在 `support` 或 `config` 中塞入任何颜色值、像素、CSS 属性名或样式覆写键）。
3. **Step 3 · 提交原版联合验收并执行精准归因收敛**
   - 调用 **`kaiwu_eu_assembly_verify({ document })`**（或 `assemblyPath`）。
   - 若返回 `ok: false`，必须按精准归因逐类修正后复验，**严禁带着红灯强行编译**：
     - `support_infeasible (⊥_D)` → 精简超限标题/列数/指标数，切回最小充分支撑；
     - `action_forbidden / update_pollution (⊥_A)` → 移除非法视觉键/色值，或为锁区写动作补齐受控 `approvalChannel` 边；
     - `joint_infeasible (⊥_D)` → 消除容器与内容搭配冲突；
     - `H_bind` → 补齐悬空 `supportKey` / 边端点，或消除 KPI 双计边；
     - `H_cut` → 立即触发 §4.3 `H_cut` 演化规程，**严禁在装配单中私造未知原型名**！
4. **Step 4 · 原版双轨编译 + 自动真机证伪 + 注入工作台**
   - 调用 **`kaiwu_eu_assembly_compile({ document, target: 'dual', outDir, renderMode: 'prerender', fontMode: 'inline', runVerify: true, shotsDir, registerInWorkbench: true })`**。
   - 工具内部强制复跑 `verifyEuAssembly`（短路防绕过）→ 同时产出：
     - **轨道 A**：独立零 `@kaiwu/*` 依赖 React + Vite 源码包（含 `baseline.lock.json` 与极简 `scripts/check-eu-lock.mjs`）；
     - **轨道 B**：零外链离线单文件 HTML（支持 SSR 首屏直出 + 客户端水合）；
     - **真机证伪**：自动串联 `@kaiwu/verifier` 跑 1440/768/390 三断点 0 溢出、顶栏 48px、0 `duplicateEuIds`、WCAG AA 对比度、锁区几何与因果交互回放，并签发 Ed25519 `ScopedProofWitness` + 5 张实拍 PNG；
     - **工作台登记**：原子写入 `RevisionStore` 与 `eu-assemblies/<projectId>.eu3.json`，立即可在 `http://127.0.0.1:4360` 下拉列表首位直开。
5. **Step 5 · 独立离线验签与人类工作台验收签收**
   - AI 逐张肉眼审看 `shotsDir` 产出的 5 张真实截图（桌面默认、交互后、替代主题、768 平板、390 移动），并调用 `kaiwu_witness_verify` 核对离线签名。
   - 交付给人类在原版 `apps/workbench`（`4360/4361`）单壳控制台中审阅 EU 骨相、Trait 卡、5 态证据与真机实拍，通过 `kaiwu_visual_review_signoff` 与 `BoundaryApprovalSheet` 完成最终视觉签收与正式放行。

### 4.3 `H_cut`（切分未定）与 `H_bind`（绑定未定）演化规程

遵循 EU 3.0 手册 §03 & §05，当业务需求与既有封闭原型池或绑定关系出现张力时，AI **严禁擅自妥协、静默降级或绕过基线手搓页面**，必须按以下规程精准演化：

1. **判定类型**：
   - **`H_bind`（绑定未定）**：单元边界清晰，但某个字段、状态、数据源归属或锁区审批通道存在多种合理解释（例如“修改单价后是否同步重算历史已锁定账单”）。
   - **`H_cut`（切分未定）**：现有 16 枚标准原型确实无法承载某个高复用领域部件（例如需要引入可拖拽甘特图或三维剖面视口），或现有单元粒度需要拆分/上移联合检查。
2. **`H_bind` 处置协议（先保底或提最小区分一问）**：
   - 先问：是否存在一个在所有剩余解释下都合法的保守动作？若无，则用 EU 3.0「最小区分一问」向人类确认归属，并在未确认前将该单元 `evidenceState` 显式标为 `unknown`（保留草稿预览，自动阻断 `commit/export`）。
3. **`H_cut` 演化提案协议（受控扩池，绝不破墙）**：
   - 任何新原型必须走 **基线升级 PR 流程** 而非在业务交付里偷塞自由 JSX：
     1. 先检查 `@kaiwu/registry` 既有 37 枚非巨石原语中是否已有现成高价值组件（如 `DependencyGanttBoard` / `SegmentedArcGauge` / `ExactGlyphReel`）可直接挂入 L2/L3 增强槽；
     2. 确需新增原型时，按 4 步一次性落盘：① 在 `packages/core-contracts/src/eu3/archetypes.ts` 登记新 `EuArchetypeSpec`（声明 `metaSlot` / `supportContract` / `limits` / `allowedFutureActions` / `falsifiers`）；② 在 `packages/registry/src/eu3-baseline/` 实现对应 `.kwb-*` 隔离组件（消费 `--kw-*` Token，0 硬编码色，过 6 组对比度 ≥4.5:1）；③ 在 `joint-verifier.ts` 补齐正反例验收规则与单测；④ 通过 `pnpm check:arch` 与 `check-uiux-guards` 后，所有后续 AI 立即共享该新原语！

---

## 第五篇 · 立刻落地的 Phase 2「焊进原版 + 拆除孤岛」零碰撞施工蓝图

### 5.1 施工波次与依赖拓扑

```mermaid
flowchart LR
  subgraph W1["Wave 1 · 底座双路并行 (冻结唯一内核与皮肤组件契约)"]
    WA["Worker A<br/>kw37-eu-kernel-guards<br/>• core-contracts/src/eu3<br/>• 迁出 3 份 Golden .eu3.json<br/>• check-uiux-guards & check-eu-app"]
    WB["Worker B<br/>kw37-skins-registry<br/>• theme-engine 单文件 3×2 皮肤<br/>• registry/src/eu3-baseline (17件+.kwb-*)"]
  end

  subgraph W2["Wave 2 · 链路合龙与孤岛清零 (Wave 1 合并后并行)"]
    WC["Worker C<br/>kw37-compiler-mcp-cleanup<br/>• compiler/eu-assembly 双轨编译<br/>• mcp-server & Rust CLI (+3 工具)<br/>• skills/kaiwu-workbench 升级<br/>• 彻底删除 baseline-starter/ 与 init 脚本"]
    WD["Worker D<br/>kw37-workbench-console<br/>• workbench/server/eu-assembly-store<br/>• 4360 骨相/Trait + 4361 沙箱直开预览<br/>• 组件库 EU 基线分组 + 预览皮肤切换"]
  end

  subgraph W3["Wave 3 · 独立真机端到端终审"]
    VE["Verifier E (纯只读)<br/>kw37-e2e-verifier<br/>• 模拟 AI 调原版 MCP 全链路红绿双测<br/>• Playwright 3 断点 + 工作台直开审图<br/>• 全仓架构/边界/Rust/MCP 门禁清零"]
  end

  WA --> WC
  WB --> WC
  WA --> WD
  WB --> WD
  WC --> VE
  WD --> VE
```

> **接口冻结约定（Wave 1 并行零撞车保障）**：
> - `Worker A` 与 `Worker B` 共享 3 条先冻签名：① 皮肤枚举 `KAIWU_FROZEN_SKINS = ['kaiwu-paper', 'linear-obsidian', 'daylight-ink'] as const`；② `packages/core-contracts/src/eu3` 导出 `EuAssemblyDocument` / `verifyEuAssembly` / `projectAssemblyToEu3` / `evaluateAccountFormula` / `EU_ARCHETYPE_CATALOG`；③ `packages/registry/src/eu3-baseline` 仅从 `@kaiwu/core-contracts/eu3` 和 `@kaiwu/theme-engine` 按契约消费（Wave 1 合并瞬间即可全仓 `pnpm typecheck` 验证咬合）。
> - **孤岛保留至 Wave 2 收尾**：`Worker A` 和 `Worker B` 施工期间只读参考 `baseline-starter/` 抽取优质代码并升级（真 SHA-256、`.kwb-*` 前缀、去除重复校验）；待 `Worker A`、`Worker B` 全部合入并通过单测后，由 **`Worker C`** 在 Wave 2 完成所有迁移核对后执行物理删除 `git rm -r baseline-starter/ scripts/init-baseline-app.mjs`，并由 `Worker A` 已预埋的 `NO_ISOLATED_BASELINE_STARTER` 门禁（Wave 2 后切换严格模式）永久防回流！

### 5.2 零碰撞文件白名单与任务卡矩阵（4 施工 Worker + 1 独立验收官）

| 角色 | 核心施工任务 | 独占文件白名单（绝对零交叠） | 严格禁区（绝不可触碰） | 本路完成硬标准 |
|---|---|---|---|---|
| **Worker A**<br>`kw37-eu-kernel-guards`<br>*(Wave 1)* | 1. 将 `baseline-starter/src/eu-kernel/{archetypes,assembly-schema,joint-verifier}.ts` 原生焊入 `packages/core-contracts/src/eu3/`，删除重复 `EU3_*` 枚举，升级为原版真 SHA-256 `hashCanonical`，打通 `EuAssemblyTone ↔ Eu3EpistemicStatus` 无损映射，并在 `types.ts` 追加 `domainSource: 'eu3_assembly'` 与 `coordinateSpace: 'grid'`；<br>2. 新增 `packages/core-contracts/src/eu3/assembly-bridge.ts` 实现 `compileAssemblyToContractGraph(doc)`（遵守单节点 ≤7 子节点、29 标准 `nodeKind`、确定性 `CausalEdge` 与皮肤 Atom 注入）；<br>3. 将原 3 份真实 `.eu3.json` 装配单（`supply-chain-ops` / `ai-eval-console` / `customer-success-hub`）迁移至 `tests/fixtures/eu3-assemblies/` 作永久 Golden Fixture；<br>4. 升级 `scripts/check-uiux-guards.mjs`（新增 `G-EU-02` 扫描主仓 `**/*.eu3.json`、增强 `G-EU-01` 校验 3×2 皮肤与 `.kwb-*` 0 冲突、支持 `NO_ISOLATED_BASELINE_STARTER` 孤岛清零断言）并接入 `scripts/check-architecture.ts`；新增 `scripts/check-eu-app.ts`（收编原 Gate 1/2/3/5 + 调 `@kaiwu/verifier` 替代原 Gate 4）并在根 `package.json` 加 `"check:eu-app"` 脚本。 | `packages/core-contracts/package.json`<br>`packages/core-contracts/src/eu3/**`<br>`packages/core-contracts/tests/eu3-assembly.test.ts`<br>`packages/core-contracts/tests/eu3-projection.test.ts`<br>`tests/fixtures/eu3-assemblies/**`<br>`scripts/check-uiux-guards.mjs`<br>`scripts/check-eu-app.ts`<br>`scripts/check-architecture.ts`<br>`package.json` | `packages/core-contracts/src/v37/**`<br>`packages/theme-engine/**`<br>`packages/registry/**`<br>`packages/compiler/**`<br>`packages/mcp-server/**`<br>`apps/workbench/**`<br>`rust/**`<br>`baseline-starter/**`（只读） | `pnpm --filter @kaiwu/core-contracts test` 全绿（含原 14 项 `eu-kernel` 规则正反例 + 3 份 Golden Fixture + `assembly-bridge` 单测）；`node scripts/v37/contracts/rust.mjs --verify` 通过；`pnpm check:arch` 通过 |
| **Worker B**<br>`kw37-skins-registry`<br>*(Wave 1)* | 1. 在 `packages/theme-engine/src/index.ts`（**严格保持单文件 0 import 自包含与模板中立**）内联 3 套冻结皮肤 × 明暗 6 组（`KAIWU_FROZEN_SKINS` / `KAIWU_FROZEN_SKIN_CATALOG` / `KAIWU_FROZEN_SKIN_TOKENS` / `KAIWU_FROZEN_SKIN_STATIC_TOKENS` / `renderFrozenSkinsCss` / `verifyFrozenSkinsContrast`），将 `KAIWU_WORKBENCH_THEME_TOKENS` 改由 `kaiwu-paper` 零副本派生，扩展 `applyDocumentThemeState`/`readDocumentThemeState` 支持 `skin`，同步更新 `workbench-theme.ts` 重导出；<br>2. 将 `AppShell` + 15 枚标准组件 + `EuAssemblyRenderer` + `eu3Runtime` 原生收编到 `packages/registry/src/eu3-baseline/**`，在 `packages/registry/package.json` 暴露子入口 `"./eu3-baseline": "./src/eu3-baseline/index.ts"`；<br>3. 全量切换基线 CSS 类名前缀为 `.kwb-*` 并裹入 `@layer kaiwu-baseline`，共享 `@kaiwu/theme-engine` 的 `--kw-*` 变量，固化 `opacity: 1` / `148px` / `nowrap` 修复，0 硬编码色、0 `transition: all`；<br>4. 确保 `EuAssemblyRenderer` 将每个 `unit.eid` 原样唯一透传至 `data-eu-id`（**0 `duplicateEuIds`**）并输出 `data-meta-slot`/`data-eu-level`/`data-eu-mutable`/`data-eu-evidence`；实现 `collectEu3BaselineSourceFiles()` 与 `EU3_BASELINE_CSS` 供编译器打包；暴露 `EU3_BASELINE_MANIFESTS`（17 枚清单，含 L1–L4 分层与媒介元数据）。 | `packages/theme-engine/src/index.ts`<br>`packages/theme-engine/src/workbench-theme.ts`<br>`packages/theme-engine/tests/**`<br>`packages/registry/package.json`<br>`packages/registry/src/eu3-baseline/**`<br>`packages/registry/tests/eu3-baseline.test.ts` | `packages/registry/src/runtime.ts`<br>`packages/registry/src/index.ts`<br>`packages/registry/src/components/**`（不动 68 既有目录）<br>`rust/assets/registry-catalog.json`<br>`packages/core-contracts/**`<br>`apps/workbench/**`<br>`baseline-starter/**`（只读） | `verifyFrozenSkinsContrast()` 6 组全 `>= 4.5:1`；`theme-engine` 单文件自包含与模板中立通过；`pnpm --filter @kaiwu/theme-engine test` 与 `pnpm --filter @kaiwu/registry test` 全绿（既有 68/2/31 测试 0 破坏） |
| **Worker C**<br>`kw37-compiler-mcp-cleanup`<br>*(Wave 2)* | 1. 在 `packages/compiler/src/` 新增 `eu-assembly.ts` 与 `eu-assembly-runtime-entry.tsx`，在 `index.ts` 导出 `compileEuAssemblyProject(doc, opts)`：联合验收短路 → 轨道 A 独立 React 源码包（内联 `eu3` 内核+`eu3-baseline`+皮肤 CSS+极简 `check-eu-lock.mjs`+`baseline.lock.json`，过 `assertNoWorkspaceImports` 保证 0 `@kaiwu/*`）+ 轨道 B 离线单文件 HTML（SSR `prerender` + 内联字体 + `includeBridge` MessageChannel）；<br>2. 在 `packages/mcp-server/src/`（`index.ts`、`server.ts`、`cli.ts`、新增 `eu-assembly-tools.ts`）于 v3.7 `if (full)` 块注册 3 枚新工具：`kaiwu_eu_archetypes_list`、`kaiwu_eu_assembly_verify`、`kaiwu_eu_assembly_compile`（支持 `runVerify: true` 串联 `@kaiwu/verifier` + `registerInWorkbench: true` 原子写 `RevisionStore` 与 `eu-assemblies/`）及 CLI `kaiwu eu archetypes\|verify\|compile`；**严守 `KAIWU_MCP_TOOL_NAMES` 严格 10 工具不变**；<br>3. 在 Rust 端 `rust/crates/kaiwu-cli/src/{mcp,mcp_tools,main,eu_assembly}.rs` 对等注册 3 枚工具（薄桥接 `scripts/v37/eu-assembly-bridge.ts`，0 重复 Rust 校验逻辑），在 `discovery(true)` 屏蔽这 3 枚保 legacy=10，更新 `tests/v37/D07/tools.rs`（19→22）并重建 `rust/bin/kaiwu.exe`；按需更新 `scripts/sync-host-integrations.ts` 注入 `KAIWU_V37_MCP: '1'`；<br>4. 更新 `skills/kaiwu-workbench/SKILL.md`、`references/cli-and-rules.md` 并新增 `references/eu-first-frontend-sop.md`（写入第四篇 AI 强制 5 步施工协议与 `H_cut`/`H_bind` 规程，保留 `4360`/`4361`/`kaiwu-mcp` 必检锚点）；<br>5. **彻底拆除孤岛**：执行 `git rm -r baseline-starter/ scripts/init-baseline-app.mjs`，全仓 grep 核查 0 `baseline-starter`/`init-baseline-app`/`4375`/`4390`/`4391` 残留。 | `packages/compiler/src/index.ts`<br>`packages/compiler/src/eu-assembly.ts`<br>`packages/compiler/src/eu-assembly-runtime-entry.tsx`<br>`packages/compiler/tests/eu-assembly.test.ts`<br>`packages/mcp-server/src/**`<br>`packages/mcp-server/tests/**`<br>`scripts/v37/eu-assembly-bridge.ts`<br>`scripts/sync-host-integrations.ts`<br>`rust/crates/kaiwu-cli/src/{mcp,mcp_tools,main,eu_assembly}.rs`<br>`tests/v37/D07/tools.rs`<br>`skills/kaiwu-workbench/**`<br>删除：`baseline-starter/**`、`scripts/init-baseline-app.mjs` | `packages/core-contracts/**`<br>`packages/theme-engine/**`<br>`packages/registry/**`<br>`packages/verifier/**`<br>`apps/workbench/**`<br>`rust/crates/kaiwu-contracts/**` | `pnpm --filter @kaiwu/compiler test` & `mcp-server test` 全绿；`pnpm build:rust` & `cargo test --manifest-path rust/Cargo.toml --workspace` 全绿；`pnpm verify:gate:mcp` 全绿（legacy=10，v3.7=22）；`baseline-starter/` 与 `init-baseline-app.mjs` 0 残留 |
| **Worker D**<br>`kw37-workbench-console`<br>*(Wave 2)* | 1. 后端新增独立模块 `apps/workbench/server/eu-assembly-store.ts`（读写 `dataDir/eu-assemblies/<projectId>.eu3.json`、生成 `Eu3Projection` 与等价 `EUContractGraph`）与 `apps/workbench/server/eu-assembly-routes.ts`（提供 `GET /api/eu3-baseline` 暴露 17 枚基线组件元数据与 3×2 皮肤目录、提供 EU 装配单项目元数据接口）；<br>2. 在 `apps/workbench/server/real-backend.ts`、`runtime-bridge.ts`、`index.ts` 做极简薄接线（**严守 `index.ts <= 550` / `real-backend.ts <= 550` / `preview-renderer.ts <= 150` 行红线！**）：当项目为 `eu3-assembly` 时，4361 预览直接调用 `compileEuAssemblyProject(doc, { target: 'single-file-html', includeBridge: true, controlOrigin, mode, skin })`，验证走 `fontMode: 'inline', renderMode: 'prerender'`，控制面返回权威 `Eu3Projection` 与联合验收状态；<br>3. 前端更新 `TopBar.tsx`（项目选择器将「工作区 AI 真实工程」置顶于「参考旗舰基线」之上；偏好浮层增加冻结皮肤切换 `kaiwu-paper` / `linear-obsidian` / `daylight-ink`）、`LeftExplorer.tsx`（组件库镜头新增「EU 基线」分类拉取 `/api/eu3-baseline`；大纲树直接消费装配单 `Eu3Projection`）、`RightInspector.tsx`（显示装配单联合验收裁决、归因与 `TraitCardStack`）、`PreviewStage.tsx`（传递 `skin` 与 `mode` 给 4361 iframe 并复用既有 `MessageChannel` 双向选点）；**严禁在 `apps/workbench/src` 引入 `@kaiwu/registry`！** | `apps/workbench/server/eu-assembly-store.ts`<br>`apps/workbench/server/eu-assembly-routes.ts`<br>`apps/workbench/server/real-backend.ts`<br>`apps/workbench/server/runtime-bridge.ts`<br>`apps/workbench/server/index.ts`<br>`apps/workbench/src/App.tsx`<br>`apps/workbench/src/components/TopBar.tsx`<br>`apps/workbench/src/components/LeftExplorer.tsx`<br>`apps/workbench/src/components/RightInspector.tsx`<br>`apps/workbench/src/components/PreviewStage.tsx`<br>`apps/workbench/tests/eu-assembly-workbench.test.ts` | `packages/**`<br>`rust/**`<br>`scripts/**`<br>`apps/workbench/src/styles.css` 中的 `.kw-eu-level` 红线块<br>`apps/workbench/src/v37/**` | `pnpm --filter @kaiwu/workbench typecheck` & `build` & `test` 全绿；`left-explorer-levels.test.ts` 100% 通过；`node scripts/v37/boundaries/check.mjs` 0 违规；`index.ts <= 550` & `real-backend.ts <= 550` 通过 |
| **Verifier E**<br>`kw37-e2e-verifier`<br>*(Wave 3 · 纯只读独立验收官)* | 执行 §5.3 全量「模拟 AI 调原版 MCP → 编译导出 → 真机证伪 → 工作台直开验收」红绿双测、全仓架构/边界/Rust/MCP 门禁复跑、以及隔离端口 Playwright 实拍肉眼审图，出具签收裁决报告。 | 仅写自己 Artifact 目录报告与隔离截图（测试数据全程放隔离临时目录，完毕彻底清理） | **全部仓库文件 100% 只读禁止修改** | §5.3 全部 7 大硬验收标准 100% PASS，0 遗留孤岛、0 红条报错、0 肉眼视觉瑕疵 |

### 5.3 Phase 2 终极硬验收标准（模拟真实 AI 全闭环端到端实测）

Phase 2 是否交付通过，**绝不以单测绿灯或静态代码审查为准**，必须由独立验收官（Verifier E）在隔离数据根与动态端口下真实执行完以下 **7 关硬验收**：

1. **关口 1 · 全仓静态与双端架构门禁 100% 绿灯**
   - `pnpm typecheck`、`pnpm build`、`pnpm test`、`pnpm check:arch`（含 `G-CSS-01` / `G-SHELL-01` / `G-EU-01` / `G-EU-02` / `NO_ISOLATED_BASELINE_STARTER`）；
   - `node scripts/v37/boundaries/check.mjs`、`node scripts/v37/contracts/rust.mjs --verify`、`pnpm bump:version --check`；
   - `pnpm test:rust`（含 `cli_mcp_daemon.rs` 68 计数与 legacy=10 断言、`D07/tools.rs` 22 工具断言）与 `pnpm verify:gate:mcp`（注：当前宿主机 `.rustup` 悬空期间，本轮 100% 实机验收 Node/TS 全链路与 `pnpm verify:gate:mcp`，Rust 薄桥编译与 `pnpm test:rust` 保留明确待验项，待 `.rustup` 恢复后补跑闭环）。
2. **关口 2 · 孤岛零残留硬审计**
   - 确认 `baseline-starter/`、`scripts/init-baseline-app.mjs` 不存在；全仓 `git grep` 核实 `baseline-starter` / `init-baseline-app` / `4375` 玩具演示脚本引用数为 **0**；3 份 Golden `.eu3.json` 已完好落位 `tests/fixtures/eu3-assemblies/` 并通过 `G-EU-02`。
3. **关口 3 · 模拟 AI 调原版 MCP（Node 实机通道 + Rust `kaiwu.exe` 薄桥通道）红绿双测**
   - 以 `KAIWU_V37_MCP=1` 拉起真实原版 Node MCP（`@kaiwu/mcp-server` Stdio；宿主机 `.rustup` 恢复补编译后同步复验 `rust/bin/kaiwu.exe mcp`）：
     - ① 调 `kaiwu_eu_archetypes_list({})`：验证返回 16 枚封闭原型、3 套冻结皮肤与 `EU_BASELINE_LIMITS`；
     - ② 故意提交 4 组违规装配单调 `kaiwu_eu_assembly_verify`：
       - 违规 A（私造未登记原型）→ 拦截并归因 `H_cut`；
       - 违规 B（超长 60 字标题 / 8 列数据表）→ 拦截并归因 `support_infeasible (⊥_D)`；
       - 违规 C（悬空 `supportKey` + 同一指标双计 `account` 边）→ 拦截并归因 `H_bind`；
       - 违规 D（无审批通道直写 `LOCKED` 节点 + 在 `config` 偷塞 `#ff00aa` / `customCss`）→ 拦截并归因 `action_forbidden` / `update_pollution (⊥_A)`；
     - ③ 故意带违规装配单直接调用 `kaiwu_eu_assembly_compile` → 确认短路返回 `isError: true, code: 'EU_ASSEMBLY_REJECTED'`，**0 文件落盘**。
4. **关口 4 · 合规装配单双轨编译 + 独立构建 + 反漂移复测**
   - 用合规 `.eu3.json` 调用 `kaiwu_eu_assembly_compile({ target: 'dual', outDir: <TEMP>, fontMode: 'inline', renderMode: 'prerender', runVerify: true, shotsDir: <TEMP_SHOTS>, registerInWorkbench: true })`：
     - **轨道 A 独立 React 源码包**：确认 0 `@kaiwu/*` 导入、含 `baseline.lock.json` 与 `scripts/check-eu-lock.mjs`，在隔离目录执行 `pnpm check:eu-app --root <TEMP>/react-source` 绿灯；篡改锁文件 1 字节或向开放区塞入 `style={{ color: '#f00' }}` 确认立刻红灯拦截；
     - **轨道 B 离线单文件 HTML**：独立断网打开确认 0 外网请求、0 `consoleError` / `pageError`、SSR 首屏可见且交互可水合（筛选、Tab 切换、新建记录重算 KPI、锁区记录写按钮按 `⊥_A` 禁用）。
5. **关口 5 · 原版 `@kaiwu/verifier` 真机三断点证伪与 Ed25519 离线验签**
   - 核验 `1440×900`、`768×1024`、`390×844` 均满足 `horizontalOverflowPx === 0`、`headerHeight ∈ [47, 49]`、`duplicateEuIds.length === 0`、3×2 共 6 套皮肤全部文本与激活徽标对比度 **≥ 4.5:1**；
   - 调 `kaiwu_witness_verify` 离线核验 Ed25519 `ScopedProofWitness` 签名与产物哈希一致。
6. **关口 6 · 原版工作台 `apps/workbench`（隔离动态端口 4360/4361）直开真实项目验收**
   - 启动隔离数据根的原版工作台，打开控制面：
     - 顶栏项目下拉首位立即可见刚由 MCP `registerInWorkbench: true` 写入的真实项目；
     - `LeftExplorer` 准确展示该项目的 EU 3.0 6 槽 L0→L5 骨相树与 5 态证据点；
     - `PreviewStage`（隔离预览沙箱 iframe）完整渲染该项目并支持点击产物内任意 `data-eu-id` 经 `MessageChannel` 反向同步选中左栏节点与右栏 `TraitCardStack`；
     - 切换 `kaiwu-paper` / `linear-obsidian` / `daylight-ink` × 亮暗双模均 0 溢出、0 白屏闪爆、0 红条报错；
     - 切入 `registry` 镜头可正常浏览「EU 基线」分组与既有 68 枚活体组件。
7. **关口 7 · 真实截图逐张肉眼审图签收**
   - 采集至少 4 张 1440×900 实拍 PNG（① MCP 导出的独立离线 HTML 宣纸日间；② 切换 `linear-obsidian` 暗色；③ 原版工作台直开该真实项目并选中 EU 节点展开 `TraitCardStack`；④ 工作台 `registry` 镜头 EU 基线视图）并逐张视觉查验无遮挡、无折断、无裁切、无错位后，正式出具签收结论。
