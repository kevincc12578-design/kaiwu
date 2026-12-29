# 开物 v3.7（Kaiwu Adaptive-EU 3.0 Design Engineering Platform）

[开物前端基础设计规范 v1.0](docs/design/开物前端基础设计规范.html)　·　业务页面与创作工作台的组件用字、布局尺寸、状态反馈、可操作的质检台账对照和交付自查。下载后可离线打开。

## 整页作品与可复用组件

从三套原作拆出了 20 个可独立调参和导出的组件。启动工作台后，打开[整页作品库](http://127.0.0.1:4360/?library=works)，点击卡片下方的组件数量。也可以直接浏览[全部作品组件](http://127.0.0.1:4360/?library=components)或查看[参数、回调和 React 接入示例](skills/kaiwu-workbench/references/work-components.md)。

| [Mo CRM · 液态玻璃工作台](demos/mo-crm-dashboard/index.html) | [雕塑金融驾驶舱](demos/financial-strength-dashboard/index.html) | [毛玻璃导航工作室](demos/glassmorphic-studio-menu/index.html) |
| --- | --- | --- |
| ![Mo CRM](apps/workbench/public/works/mo-crm-dashboard.jpg) | ![雕塑金融驾驶舱](apps/workbench/public/works/financial-strength-dashboard.jpg) | ![毛玻璃导航工作室](apps/workbench/public/works/glassmorphic-studio-menu.jpg) |
| [7 个组件](http://127.0.0.1:4360/?library=components&work=mo-crm-dashboard) · 营收、指标、日程、目标、漏斗、排行、商机表单 | [7 个组件](http://127.0.0.1:4360/?library=components&work=financial-strength-dashboard) · 卡包、刻度盘、信用因素、走势、资产负债、方案、额度 | [6 个组件](http://127.0.0.1:4360/?library=components&work=glassmorphic-studio-menu) · 导航、工作区、搜索、画廊、动态、概览 |

整页 HTML 保留原交互。组件从 [React 注册表](packages/registry/src/components/)独立导出，接受宿主数据和事件回调。通过 `kaiwu_registry_search` 按原作编号检索，例如 `{"query":"mo-crm-dashboard"}`。将返回的 `componentId`（即 `components[].id`）交给 `kaiwu_artifact_export`，可选 `single-file-html` 或 `react-source`。

「整理」支持多选移出和重新加入，保存在当前浏览器与工作台地址下。不会删除原件或改变 MCP 目录。工作台列出 31 套双轨模板和 3 套 HTML 原作，另有 88 个活体组件、17 个 EU 基线组件与 2 套配方。

[来料质检 R2 装配单](skills/kaiwu-workbench/assets/incoming-inspection.eu3.json)　·　下载上方的设计规范，在「实样对照」切换三个版本，点击「查看库内原件」放大参考图。示例含 7 批试用记录，刷新后还原。

## v3.7 源码版

从仓库根目录运行 `pnpm install --frozen-lockfile`、`pnpm build`。在装有 VS 2022 C++ Build Tools 与 Windows SDK 的 Windows 上执行 `pnpm build:cpp`、`pnpm workbench`。离线工作室由 `pnpm build:editorial-html` 生成。版本号 `3.6.0` 是兼容协议标记。

- 本仓库提供工程源码和可公开的示例。未分发本地角色原件、商业 SDK、客户项目和部分历史验收附件。角色素材缺失时工作室使用静态预览，依赖这些素材的专项复验需要获准的本地副本。交接文档中的历史路径与提交号指向原开发环境。
- gflow 账号、项目和余额记录已脱敏。按需配置自己的本地 CLI、`GFLOW_PROFILE` 和 `GFLOW_PROJECT`。离线构建不需要云端生成。
- 已有商业发布、Live2D 实机与印刷签收限制继续有效。

<p align="center">
  <strong>EU 3.0 正交内核 × AI 强制装配底座 × 四媒介单壳六镜头工作台 × 双端原生引擎</strong>
</p>

<p align="center">
  <img alt="Release" src="https://img.shields.io/badge/release-v3.7_(protocol_3.6.0)-0f172a?style=flat-square" />
  <img alt="Node" src="https://img.shields.io/badge/node-%3E%3D22.0.0-16a34a?style=flat-square" />
  <img alt="pnpm" src="https://img.shields.io/badge/pnpm-12.23.0-f59e0b?style=flat-square" />
  <img alt="NativeCpp20" src="https://img.shields.io/badge/Native_Engine-Pure_C%2B%2B20_(13_Modules)-dc2626?style=flat-square" />
  <img alt="MotionCpp20" src="https://img.shields.io/badge/Motion_Engine-C%2B%2B20_D3D11-b91c1c?style=flat-square" />
  <img alt="MCP" src="https://img.shields.io/badge/kaiwu--mcp-Full_22_/_Legacy_10-0891b2?style=flat-square" />
</p>

---

> **版本锚点与历史归档说明**
> - **开物 v3.7** 是在 v3.6 双轨引擎基础上完成 **EU 3.0 原生融合、四媒介平面与动效工坊、纯 C++20 原生统一引擎（0 Rust 源码、0 `.rustup`/Cargo 依赖）、C++20 D3D11 动效与桌宠引擎及 22 项 MCP 通道**的工程平台版本。
> - 为保持全仓 24 处版本标记与既有 v3.6 协议兼容，`KAIWU_VERSION` 与包清单版本号统一锁定在 `3.6.0`（由 `pnpm bump:version --check` 强校验，含 `cpp/src/contracts/protocol.hpp` 与 `cpp/src/cli/config.hpp`）；各领域文档 Schema 分别使用 `3.0.0-eu-assembly`（EU 装配单）、`3.7.2`（平面分层文档）、`3.7.6-holocard`（全息闪卡）与 `3.7.0`（兼容平面槽位）。
> - 历史版本 **开物 v3.4** 已无损归档至 [`archive/v3.4`](../../tree/archive/v3.4) 分支与 [`v3.4.0`](../../releases/tag/v3.4.0) 标签。

---

## 一屏全显骨相矩阵（L0 → L1 → L2）

### L0 · 核心总公式
> **`多域支撑 (Support) × 封闭六元槽与八特征 (6 MetaSlots × 8 Traits) × 单源装配编译 (EU-First & Dual Compiler) ⊥ 真机证伪与单壳签收 (CDP Witness × One Shell 6 Lenses)`**

### L1 → L2 · 六主干十八单元全景图

| L1 主干 | L2 本体单元 | 落位模块 / 产物 | 核心工程边界与实测基线 |
| --- | --- | --- | --- |
| **本体与契约** | 封闭六元槽 | `@kaiwu/core-contracts/eu3` | `work / surface / region / subject / content / decorator` 永久封闭 |
| | 四维身份链 | `hashCanonical` / `EUContractGraph` | `eid / rid / chash(真 SHA-256) / oid` + `L0→L5` 单父无环、0 裸 `eu_L*` |
| | 七态与五桶 | `joint-verifier.ts` / `domains` | `verified / unknown / unevaluated / blocked(⊥_D,⊥_A) / stale` 显式区分 |
| **支撑与表达** | AI 装配基线 | `16 原型 × EU_BASELINE_LIMITS` | 纯 JSON `*.eu3.json` 声明装配，联合验收精准归因 `⊥_D / ⊥_A / H_cut / H_bind` |
| | 冻结皮肤层 | `@kaiwu/theme-engine`（单文件自包含） | 3 皮肤（`kaiwu-paper / linear-obsidian / daylight-ink`）× 明暗 6 组，对比度 `≥ 4.5:1` |
| | 物理动效层 | `@kaiwu/layout-engine` / Motion Craft | 闭式阻尼弹簧 + 可中断反缩放 FLIP + 0 `transition: all` + 邻居抖动 `≤ 1px` |
| **组件与资产** | EU 基线件 | `@kaiwu/registry/eu3-baseline` | 17 枚 `.kwb-*` + `@layer kaiwu-baseline` 组件与 `EuAssemblyRenderer` |
| | 既有双轨资产 | `@kaiwu/registry` + `templates/v34/` | 31/31 套 `v36-dual` 双轨旗舰（语义健康 100/100）+ 88 枚活体组件 |
| | 平面与海报 | `@kaiwu/graphic-engine` + `demos/` | 24 图层多尺寸约束求解、16 套母版、12 维风格 DNA、套印海报工坊 v2.5 |
| **编译与引擎** | 双轨编译器 | `@kaiwu/compiler` + `cpp/src/compiler` | 同源直出 `0 @kaiwu/*` 独立 React 工程 + 零外链离线单文件 HTML（内联 WOFF2） |
| | 纯 C++20 引擎 | `cpp/scripts/build.ps1` → `cpp/bin/kaiwu.exe` | 13 模块纯 C++20 原生总装（0 Rust、0 第三方库）：双域服务、单实例 `kaiwu daemon`、原生 CDP 证伪与工作室内核 |
| | D3D11 与闪卡 | `native/kaiwu-motion-engine` + `live2d-runtime` | D3D11 动态壁纸、HeadRig 2.5D、原生透明桌宠 `pet`、WebGL2 离线全息闪卡 `.sarcard.json` |
| **证伪与治理** | 真机证伪器 | `@kaiwu/verifier` + `cpp/src/verifier` | 6 域 24 条规则、隔离 Chromium 1440/768/390 三断点 + 五态实拍 + 锁区几何熔断 |
| | 离线验签链 | Ed25519 `ScopedProofWitness` | 写域外私钥签发、契约与产物哈希互锁、Tier 0 / 1 / 2 分级离线重裁 |
| | 守卫与反孤岛 | `check:arch` / `check-uiux-guards` / `check:eu-app` | `G-CSS-01` / `G-SHELL-01` / `G-EU-01` / `G-EU-02` + `NO_ISOLATED_BASELINE_STARTER` |
| **通道与交付** | 22 项 MCP | `@kaiwu/mcp-server` + `cpp/bin/kaiwu.exe` | 双端同步：Full 22 工具（`KAIWU_V37_MCP=1`） / Legacy 10 工具兼容锁 + `kaiwu eu` CLI |
| | 单壳六镜头 | `apps/workbench`（`4360 / 4361`） | `web / registry / graphic / editorial / motion / govern` 6 镜零套娃 + 唯一 `<dialog>` |
| | 离线即开包 | `build/` + `demos/`（11 套） | 离线平面与 Live2D 工作室、套印海报工坊 v2.5、全息闪卡、C++20 原生二进制 |

---

## 核心能力全景

### 1. EU 3.0 正交内核与 AI 强制装配基线

开物 v3.7 将 EU 3.0 装配基线原生焊入核心包体系，服务于 **「AI 强制施工底座 × 人类单壳验收台」** 双面一体架构（详见 [UI/UX 全量架构总定义](docs/architecture/KAIWU_V37_UIUX_MASTER_ARCHITECTURE.md)）：

- **唯一内核（`@kaiwu/core-contracts/eu3`）**：永久封闭 6 元槽、8 组正交特征、5 类标准工程边（`compose / constrain / reference / account / joint_verify`）与 7 类确定性边绑定；内置 **16 枚封闭原型池（`EU_ARCHETYPE_CATALOG`）** 与密度硬上限（`EU_BASELINE_LIMITS`：标题 `≤36` 字、KPI `1..4`、表列 `1..6`、看板 `1..4`、筛选 `≤6`、表单 `≤8`）。
- **联合验收（`verifyEuAssembly`）**：对纯 JSON 装配单（`*.eu3.json`）执行无妥协校验，精确归因 `support_infeasible (⊥_D)`、`joint_infeasible (⊥_D)`、`action_forbidden / update_pollution (⊥_A)`、`H_bind` 与 `H_cut`；编译入口短路复验，红灯时返回 `EU_ASSEMBLY_REJECTED` 且 **0 文件落盘**。
- **3×2 冻结皮肤（`@kaiwu/theme-engine`）**：严格单文件 0 import 自包含与模板中立，内联 `kaiwu-paper` / `linear-obsidian` / `daylight-ink` × `light / dark` 共 6 组完整 `--kw-*` 令牌，`verifyFrozenSkinsContrast()` 实测 6 组对比度全部 `≥ 4.5:1`。
- **17 枚隔离基线组件（`@kaiwu/registry/eu3-baseline`）**：单独计数，主入口保留 88 枚活体组件；全量 `.kwb-*` 前缀包裹于 `@layer kaiwu-baseline`，涵盖 L1 骨架壳（`EuAppShell`、`EuAssemblyRenderer`）、L2 区域件（8 枚）、L3 原子原语（4 枚）与 L4 治理护栏（3 枚，含只读 `Eu3InspectorDrawer`）。
- **AI 五步强制施工流**：`kaiwu_eu_archetypes_list` → 纯 JSON `*.eu3.json`（0 行手写 TSX/CSS）→ `kaiwu_eu_assembly_verify` → `kaiwu_eu_assembly_compile`（直出 `0 @kaiwu/*` 独立 React 源码包 + 零外链离线单文件 HTML + `@kaiwu/verifier` 真机证伪 + 原子登记工作台）→ 人类单壳签收。

### 2. 单壳 6 镜头统一工作台（`4360 / 4361`）

`apps/workbench` 采用双域安全隔离架构（控制域 `http://127.0.0.1:4360` + 隔离预览沙箱 `http://127.0.0.1:4361`，通过同源校验 `MessageChannel` 双向点选 `data-eu-id`），以 6 枚平级镜头承载全媒介工作流，草稿编辑零弹窗，后果边界收束至全应用唯一 `<dialog>`（`BoundaryApprovalSheet`）：

1. **`web`**：AI 装配工程置顶直开 + 31 套 `v36-dual` 双轨旗舰，左栏六档 EU 层级骨相与右栏 `TraitCardStack`。
2. **`registry`** 支持浏览 88 枚活体组件和 17 枚 EU 基线组件，按原作筛选、实时调参并导出。
3. **`graphic`**：标准多尺寸平面工程（24 图层、渠道联动、约束求解与锁区防护）。
4. **`editorial`**：16 套平面母版、12 维风格 DNA 分析再创造与离线工作室导出。
5. **`motion`**：动态插画壁纸、HeadRig 2.5D 颅面舞台、Live2D 多层 PSD 与 WebGL2 预览。
6. **`govern`**：知识与错题本、撤回影响、审阅记录与发布治理 4 标签页。

### 3. 31 套双轨旗舰与 88 枚活体组件

沿用 v3.6 的双轨编译和验证流程。

- **31 / 31 套 `v36-dual` 双轨全语义旗舰**（`HTML-only` 为 0，首席旗舰 `v34-defined-aurora`，`pnpm audit:semantics` 全部 **100/100**）：支持语义内容直驱、五层 `@layer` + `@scope` 锁区保护、1440/768/390 三断点锁区几何熔断、一画布一 WebGL2 Context 预算分级（`< 20ms` SVG 降级）与 `Exact-Glyph-Rect` 零畸变数字滚轮（误差 `≤ 0.05px`）。
- **6 域 24 条可机判规则**（`GN-01..05` + `uiux / web / 3d / kit / visual / motion`），原生 CDP 驱动隔离 Chromium 取证并由写域外 Ed25519 私钥签发可离线验证的 `ScopedProofWitness`。
- **88 枚活体组件** 包括 39 枚原语、13 枚触感与空间组件、2 枚叙事区块及 34 枚外壳与组合组件。原有 68 枚保留，20 枚新增组件均关联到原作。

<details>
<summary>展开查看 31 套双轨旗舰与原有 68 枚组件</summary>

#### 31 套 `v36-dual` 双轨全语义旗舰

| 旗舰 ID | 名称 | 主分支 | 规则门禁 | 特色能力 |
| --- | --- | --- | :---: | --- |
| `v34-defined-aurora` | Defined Aurora 首席旗舰 | `NARRATIVE_SITE` | `18 / 18` | 极光磁流体、Field Lab 与 SVG 降级（`flagship_strict_v36`） |
| `flagship-veltrix-revenue` | Veltrix 营收主题化驾驶舱 | `APP_WORKBENCH` | `12 / 12` | 多主题色板、FLIP 切换、Exact-Glyph-Rect 滚轮与仪表 |
| `flagship-talmo-studio` | Talmo 建筑工作室排程台 | `APP_WORKBENCH` | `12 / 12` | 级联依赖甘特排程看板、触感编辑态主题 |
| `flagship-edith-monitor` | Edith-1.1 AI 集群轨迹判别台 | `APP_WORKBENCH` | `12 / 12` | 多智能体运行轨迹判别、实时过滤与状态矩阵 |
| `flagship-quadrupole-field` | Quadrupole 四极场空间舞台 | `NARRATIVE_SITE` | `18 / 18` | 单 WebGL2 Context 预算分级 + Low GPU SVG 瞬时降级 |
| `flagship-kinetic-loaders-18` | 18 工业极简物理加载器矩阵 | `NARRATIVE_SITE` | `14 / 14` | 18 种可参数化与可导出 Keyframes 的物理微动效加载器 |
| `flagship-atelier-os` | Atelier OS 暖玉折光工作台 | `APP_WORKBENCH` | `12 / 12` | 6 个独立 L4 路由、项目冲刺与命令盘 |
| `flagship-kinetix-studio` | Kinetix 暗金算力工作台 | `APP_WORKBENCH` | `12 / 12` | 6 个独立 L4 路由、集群遥测与配额策略 |
| `flagship-spatial-editorial` | Aether 建筑空间展陈 | `NARRATIVE_SITE` | `18 / 18` | 单次绘制 132 三角面镂空棱晶与材质调节 |
| `v34-code-xr` / `v34-haven-admin` / `v34-refract-crm` | Batch 2 折光玻璃三工作台 | `APP_WORKBENCH` | `12 / 12` | 共享 `@kaiwu/refractive-glass-dock`，绑定 8 / 9 / 9 个独立 L4 路由 |
| `flagship-scrolltide-3d` / `v34-ui-moments-36` | Scrolltide 触感舞台 / UI Moments 36 标本 | `NARRATIVE_SITE` | `14 / 14` | 6 个 CSS 3D 舞台 / 36 枚活体微交互标本 |
| `v34-linear-workspace` / `v34-screen-studio` / `v34-family-fluid` / `v34-poolsuite-os` / `v34-axiom-hud` / `v34-resend-dev` / `v34-raycast-cmd` / `v34-nothing-dot` / `v34-rauno-craft` | Phase B 9 套工作台与 HUD | `APP_WORKBENCH` | `12 / 12` | 涵盖议题拓扑、多轨剪辑、流体钱包、复古桌面、遥测与命令盘 |
| `v34-amie-collab` / `v34-weeksync-paper` / `v34-daylight-eink` / `fluxbeam-kinetix` | Phase C 4 套协作与墨水工作台 | `APP_WORKBENCH` | `12 / 12` | 日程协作、周排班、墨水屏护眼与中文设备会话台 |
| `v34-knob-hardware` / `v34-nogood-brutal` / `v34-data-charts-12` / `v34-live-activities` | Phase C 4 套品牌、图谱与微件叙事站 | `NARRATIVE_SITE` | `14 / 14` | 机械键盘、网格作品站、12 动态图谱与 15 枚灵动微件墙 |

#### 68 枚既有活体组件分组（`@kaiwu/registry`）

- **基础与微动效原语（9 枚）**：`@kaiwu/command-palette`、`@kaiwu/data-metric-card`、`@kaiwu/filter-table-panel`、`@kaiwu/kinetic-micro-pack`、`@kaiwu/exact-glyph-reel`、`@kaiwu/segmented-arc-gauge`、`@kaiwu/rounded-stacked-bars`、`@kaiwu/industrial-kinetic-loaders`、`@kaiwu/refractive-glass-dock`
- **Motion Craft 复合微交互原语（18 枚）**：`@kaiwu/morph-action-button`、`@kaiwu/blur-text-morph`、`@kaiwu/onboarding-checklist`、`@kaiwu/otp-morph-input`、`@kaiwu/sdk-code-switcher`、`@kaiwu/inline-stack-confirm`、`@kaiwu/commute-route-switcher`、`@kaiwu/holographic-checkout-card`、`@kaiwu/cover-drop-importer`、`@kaiwu/weather-curve-scrubber`、`@kaiwu/fluid-accordion`、`@kaiwu/subscription-pause-picker`、`@kaiwu/tab-group-bar`、`@kaiwu/breadcrumb-file-explorer`、`@kaiwu/ai-stream-citations`、`@kaiwu/secret-key-mask-row`、`@kaiwu/frosted-folder-archive`、`@kaiwu/inline-rewrite-draft`
- **触感 3D 与空间舞台（9 枚）**：`@kaiwu/halo-gain-dial`、`@kaiwu/magnetic-folder-card`、`@kaiwu/lifting-bookmark-deck`、`@kaiwu/cylinder-3d-carousel`、`@kaiwu/synced-prism-stage`、`@kaiwu/single-pass-webgl2-stage`、`@kaiwu/quadrupole-field-stage`、`@kaiwu/defined-aurora-stage`、`@kaiwu/aether-spatial-editorial`
- **叙事区块（2 枚）**：`@kaiwu/scroll-story-hero`、`@kaiwu/bento-reveal-grid`
- **工作台、HUD 与画廊壳层（30 枚）**：`@kaiwu/adaptive-workbench-shell`、`@kaiwu/dependency-gantt-board` 及 28 枚对应上述旗舰的自包含壳层（详见 [cli-and-rules.md](skills/kaiwu-workbench/references/cli-and-rules.md#3-68-枚活体组件与-31-套双轨旗舰)）

</details>

### 4. 标准多尺寸平面工程、16 套平面母版与风格 DNA

- **标准多尺寸图形工程（`@kaiwu/graphic-engine`）**：24 类平面原语、多画幅约束求解（安全区 / 出血区 / 锁区不越界，不可满足显报 `UNSATISFIABLE`）、跨尺寸内容联动与字体哈希溯源。
- **16 套多图层平面母版与离线工作室**：文档版本 `3.7.2`，涵盖舟式美学 4 套、概念拼贴 11 套与 Live2D 1 套（同步兼容 `3.7.0` 固定槽位 `ark-chronos` / `kinetic-collage` / `anime-duality`）；主体换图强制过防膏药透明审计（`autoMattePngDataUri` + `auditEditorialAssetAlpha`，`borderTransparencyRatio >= 0.35`）。执行 `pnpm build:editorial-html` 生成零后端断网即开的 `build/开物v3.7-平面与Live2D创作工作室.html`。
- **风格 DNA 提取与再创造**：通过 `kaiwu_style_analyze` 从本地授权 PNG 提取 12 维 `StyleDnaProfileV1` 并匹配 Top-3 母版；通过 `kaiwu_style_create` 结合自有主体与文案离线产出 `doc.json`、`poster.svg` 与 `poster.html`（参考原片不随工程发布）。

### 5. 现代主义套印海报工坊 v2.5（`demos/swiss-overprint-studio`）

- **双态零外链交付**：`node demos/swiss-overprint-studio/build.mjs` 编译出约 `2.9 MB` 单文件离线 HTML（8 张内嵌样图 + 3 套自托管 WOFF2 字体，0 外链），双击 `file:///` 即用；启动 `node demos/swiss-overprint-studio/studio-server.mjs --port 4388`（仅监听 `127.0.0.1`）后自动接通本机 `gflow` 桥接。
- **AI 重绘升级（`nano3` + 原生 `2:3`）**：`POST /api/gflow/generate` 默认启用 `nano3` 模型、原生 `2:3` 画幅与 `--thinking-level medium`（可选 `low / medium / high`），同步保留 `nano-pro`（2026-12-22 退役）显式提示。
- **分层 SVG 矢量直出与零信任清洗**：新增 `POST /api/gflow/generate-svg` 调用 `gflow image svg --embed`，服务端与前端 `DOMParser` 双重零信任 XSS 清洗（清除 `<script>`、`<iframe>`、`<foreignObject>`、`<object>`、`<embed>`、SMIL、`on*=`、`javascript:`/`vbscript:` URI、`<!ENTITY>` 并触发 `SVG_XSS_STRIPPED` 告警）；提供图层侧栏显隐、画布双击原地改字、洁净 `.svg` 导出与 `2000×3000` 2K 光栅 PNG 导出。

### 6. C++20 D3D11 动态壁纸 / HeadRig 2.5D / 原生透明桌宠 `pet` / WebGL2 全息闪卡

- **C++20 D3D11 动效引擎（`native/kaiwu-motion-engine`）**：稳定保持 `KM_ABI_VERSION = 1`，产出 `kaiwu_motion.exe`、`kaiwu_motion.dll` 与 `engine_tests.exe`：
  - **动态壁纸（Scene Motion）**：支持 Banana Pro 深度图、四通道遮罩（风/波纹/呼吸/辉光）、操控点弹簧物理、`audit-sheet` 4×3 质检表、MP4/WebM 视频导出与桌面壁纸 `wallpaper --dry-run`。
  - **HeadRig 2.5D 颅面舞台**：支持 NB3 四轮拆层（`nb3-split`）、CCS 骨骼安全偏航包络、重力摆、眼控与 AIUEO 驱动及 4×3 `headrig-audit-sheet` 质检。
  - **原生透明桌宠宿主（`kaiwu_motion.exe pet`）**：Win32 `WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_NOACTIVATE` + DirectComposition 预乘 Alpha，支持 `--width`/`--height`（原生 CLI `64..4096`，默认 `480×640`）、`--click-through` 鼠标穿透与 `--dry-run` 零建窗零改壁纸探针；同步对接 MCP `kaiwu_scene_motion_render` 的 `pet-dry-run` 动作（MCP 安全校验范围 `128..2048`）。
- **WebGL2 离线全息 / SAR 闪卡（`@kaiwu/live2d-runtime`）**：Schema `3.7.6-holocard`，支持 4 种箔膜预设（`prism-rainbow` / `gold-etch` / `cyber-scan` / `matte-museum`）、6 类景深图层角色（`background / midground / subject / foil-mask / foreground / frame`）、WebGL2 硬件全息着色器 + Canvas 2D 降级、严格 CSP 零外链单文件 HTML 导出与 `.sarcard.json` 无损序列化/解析（拦截外链、SVG XSS、路径穿越与原型污染键）。

---

## 仓库架构（纯 C++20 原生引擎 + 13 TS Packages + D3D11 动效引擎）

`cpp/` 由 **13 个分层无环的纯 C++20 原生模块**（0 Rust 源码、0 `.rustup`/Cargo 依赖、0 第三方库，纯 MSVC `/std:c++20` + Win32 SDK）组成：底层基础与契约层（`base`、`contracts`、`fonts`、`preview`）、核心编译与 v3.7 领域层（`kernel`、`compiler`、`knowledge`、`media`、`motion`、`project`）、证伪与双域服务层（`verifier`、`server`），以及统一总装二进制 `cli` → `cpp/bin/kaiwu.exe`（同步编出 `kaiwu-migrate.exe`、`kaiwu-readback.exe`、`kaiwu-recover.exe` 三枚独立运维工具）。`kaiwu mcp` 默认经轻量 Stdio 代理复用单实例 `kaiwu daemon`，消除多会话内存膨胀。

```text
kaiwu-v3.7/
├── cpp/                          # 纯 C++20 原生引擎（13 模块、6 套原生测试、cpp/assets/ 快照与 CDP 探针）
├── native/kaiwu-motion-engine/   # C++20 D3D11 动态壁纸 / HeadRig 2.5D / 原生透明桌宠引擎
├── apps/workbench/               # 单壳 6 镜头双域工作台（控制域 :4360 / 预览沙箱 :4361）+ 31 套双轨模板
├── packages/                     # 13 个核心 TypeScript 包
│   ├── core-contracts/           # EU 3.0 唯一内核（./eu3）、v3.6 契约与 v3.7 Wire 类型
│   ├── theme-engine/             # 单文件自包含 3×2 冻结皮肤引擎与对比度审计
│   ├── layout-engine/            # 单文件自包含闭式物理弹簧与可中断反缩放 FLIP 引擎
│   ├── registry/                 # 88 活体组件（主入口）+ 17 EU 基线组件（./eu3-baseline）
│   ├── graphic-engine/           # 24 图层多尺寸图形工程、16 母版、风格 DNA 与防膏药透明审计
│   ├── live2d-runtime/           # 四通道遮罩、HeadRig 物理、WebGL2 舞台与全息闪卡 (.sarcard.json)
│   ├── brand-kit/ & fonts/       # 品牌资产包与离线 WOFF2 字体内联管线
│   ├── kernel/ & domains/        # 契约提升、补丁账本、熔断器与 6 域 24 条规则求值器
│   ├── compiler/                 # 双轨编译器（v36-dual + compileEuAssemblyProject）与 AST 审计
│   ├── verifier/                 # 隔离 Chromium 真机探针、五态实拍与 Ed25519 离线验签
│   └── mcp-server/               # Node 端 Full 22 / Legacy 10 MCP 服务与 kaiwu eu CLI
├── skills/kaiwu-workbench/       # 单源内置 Agent 技能（SKILL.md + EU-First / 平面 / 空间 / Motion / NB3 SOP）
├── demos/                        # 离线演示与设计资产（含套印海报工坊 v2.5、Motion Craft 等）
├── scripts/                      # 架构守卫、UI/UX 看门狗、EU 应用门禁、离线工作室构建与宿主同步
├── tests/                        # Wave/Phase/Rebirth/MCP 及 v37 全套自动化与回归测试
└── docs/                         # 架构总定义、设计宪法、v37 设计师手册与 F08 诚实发布评审记录
```

### `demos/` 离线演示与设计资产

| 演示入口 | 核心能力 |
| --- | --- |
| [Financial Strength](demos/financial-strength-dashboard/index.html) | 金融驾驶舱，指标与图表联动 |
| [Glassmorphic Studio](demos/glassmorphic-studio-menu/index.html) | 工作室导航与作品预览 |
| [Mo CRM](demos/mo-crm-dashboard/index.html) | 客户关系工作台与数据概览 |
| [`demos/swiss-overprint-studio/index.html`](demos/swiss-overprint-studio/index.html) | **现代主义套印海报工坊 v2.5**：离线双态、`nano3` + 原生 `2:3` + `--thinking-level`（默认 `medium`，支持 `low/medium/high`）、`gflow image svg` 分层矢量与双重 XSS 清洗、双击原地改字与 2K PNG/洁净 SVG 导出 |
| [`demos/guoyue-apple-pro-v120/index.html`](demos/guoyue-apple-pro-v120/index.html) | 国越技术部系统 v1.2.0 Apple Pro 全套 14 界面设计库（Liquid Glass 双态卡片与交互演练） |
| [`demos/motion-craft-studio/index.html`](demos/motion-craft-studio/index.html) | 18 枚 Motion Craft 活体微交互原语演练场（全真物理弹簧，过 `M-01..M-04` 门禁） |
| [`demos/liquid-glass-optics/index.html`](demos/liquid-glass-optics/index.html) | 单 WebGL2 Context 6 格光谱折射液态玻璃微交互矩阵 |
| [`demos/glass-hours-ripple/index.html`](demos/glass-hours-ripple/index.html) | Glass Hours 液态折射水波音乐播放器与离线 Web Audio 合成 |
| [`demos/fogbow-ai-dashboard/index.html`](demos/fogbow-ai-dashboard/index.html) | Fogbow AI 客服总览工作台（雾虹深海玻璃与 `⌘K` 命令盘） |
| [`demos/glisse-liquid-glass/index.html`](demos/glisse-liquid-glass/index.html) | Glisse 1.0 液态玻璃组件演练场（Light/Dark 双主题 + 两 Pass 鱼眼透镜球） |
| [`demos/liquid-intelligence/index.html`](demos/liquid-intelligence/index.html) | The New Liquid Intelligence（9 柱纵切折光棱镜流体） |
| [`demos/hut-blueprint-home/index.html`](demos/hut-blueprint-home/index.html) | HUT 工程蓝图水彩住宅与图纸收藏抽屉 |
| [`demos/aurora-minds-move/index.html`](demos/aurora-minds-move/index.html) | AURORA WebGL2 七彩光谱 ASCII 极光矩阵与堆叠作品卡 |
| [`demos/cyber-defense-canyon/index.html`](demos/cyber-defense-canyon/index.html) | WebGL2 赤橙大峡谷体积雾与脉冲金色 ASCII 防御环态势面板 |

---

## `kaiwu-mcp` 完整 22 项工具（Legacy 10 / Full 22）

常规原生 MCP 代理默认提供 22 项。原生 `--standalone` 使用空库时，可在启动前设置 `KAIWU_V37_MCP=1` 启用完整工具。显式 `--legacy` 或 `KAIWU_LEGACY_MCP=1` 优先，保留 10 项兼容工具。更新本机程序后，重连并用 `tools/list` 核对新会话。

| 分组 | 工具名称 | 核心职责 |
| --- | --- | --- |
| **EU-First 强制装配（3 项）** | `kaiwu_eu_archetypes_list` | 查 16 枚封闭原型、`EU_BASELINE_LIMITS`、3×2 冻结皮肤与 5 边 7 绑定 |
| | `kaiwu_eu_assembly_verify` | 唯一内核联合验收，返回 `⊥_D / ⊥_A / H_cut / H_bind` 归因与 EU 投影 |
| | `kaiwu_eu_assembly_compile` | 先验短路（不通过 0 落盘），双轨编译独立 React + 离线 HTML，支持真机证伪与工作台直开入库 |
| **v3.6 兼容核心（Legacy 10 项）** | `kaiwu_registry_search` / `kaiwu_templates_list` | 检索 88 枚活体组件、2 套配方、31 套双轨模板与 3 套整页原作 |
| | `kaiwu_project_inspect` / `kaiwu_contract_lift` / `kaiwu_contract_patch` | 项目只读体检、契约提升与带锁区校验的局部补丁提交 |
| | `kaiwu_artifact_export` / `kaiwu_verify_run` / `kaiwu_witness_verify` | 双轨导出、隔离 Chromium 五态实拍取证与 Ed25519 离线验签 |
| | `kaiwu_assumptions_manage` / `kaiwu_visual_review_signoff` | 显式假设管理与绑定最新已验 Witness 的人工视觉签收 |
| **v3.7 平面 / 风格 / 拆层（5 项）** | `kaiwu_editorial_list` / `kaiwu_editorial_render` | 查 16 母版与 12 原语，离线编译 SVG/HTML/spec 并执行锁区审计 |
| | `kaiwu_style_analyze` / `kaiwu_style_create` | 提取 12 维风格 DNA 并用自有主体与文案生成离线分层作品 |
| | `kaiwu_live2d_decompose` | 授权 PNG 拆层（Colab See-Through 或 `nb3-split` 四轮拆层，先 `dryRun: true` 预检） |
| **v3.7 动效与本地作业（4 项）** | `kaiwu_scene_motion_render` | 驱动 C++20 引擎检视/出帧/出视频/质检表/深度图/`nb3-split`，支持 `wallpaper-dry-run` 与 `pet-dry-run` |
| | `kaiwu_media_analyze` / `kaiwu_image_generate` / `kaiwu_job_inspect` | 受审本地媒体分析、生图请求提交与作业哈希/状态核查（MCP 不代审批） |

---

## 快速开始与全部即开入口

### 环境要求

- **Node.js**：`>= 22.0.0` · **pnpm**：`12.23.0`
- **C++20 工具链（原生主引擎 & D3D11 动效引擎）**：Windows Visual Studio 2022 BuildTools / MSVC（`/std:c++20`）+ Windows SDK（Direct3D 11 / DirectComposition / WinHTTP / BCrypt / WIC），**无需 Rust / `.rustup` / Cargo**
- **Chromium / Chrome / Edge**：原生 CDP 证伪器自动发现本机浏览器，也可用 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指定

### 安装、构建与启动

```bash
# 1. 安装依赖与构建前端 / 纯 C++20 原生引擎
pnpm install
pnpm build
pnpm build:cpp

# 2. 启动开物 v3.7 单壳 6 镜头双域工作台
#    控制域 UI & API : http://127.0.0.1:4360
#    隔离预览沙箱     : http://127.0.0.1:4361
pnpm workbench

# 3. 编译单文件离线工作室与现代主义套印海报工坊 v2.5
pnpm build:editorial-html
node demos/swiss-overprint-studio/build.mjs
node demos/swiss-overprint-studio/studio-server.mjs --port 4388
```

### `kaiwu eu` CLI 与核心工程门禁

可从[来料质检装配单](skills/kaiwu-workbench/assets/incoming-inspection.eu3.json)试用[开物前端设计规范与改版对照](docs/design/开物前端基础设计规范.html#example)。示例使用内存试用数据，刷新还原。保存到工作台的对象是工程装配单及其修订。对照[装配与回验流程](skills/kaiwu-workbench/references/eu-first-frontend-sop.md)核对交付页、登记和重开。

默认原生工作台会补充显示同仓 MCP 登记的装配工程，已有工作台工程同名时优先。使用隔离目录时，让两端使用相同的 `KAIWU_DATA_DIR`、`KAIWU_TRUST_ROOT_DIR`。把回执的 `checkedWorkbenchPath` 拼到实际控制域。工作台会核对原稿摘要，旧的 `workbenchPath` 仍按编号定位。再次修改前用 `kaiwu_project_inspect` 核对 `assemblyFilePath`、`revision` 与 `contentDigest`，在登记目录之外修改副本。更新时传 `expectedBaseRevision` 和 `expectedContentDigest`，命令行对应 `--expected-base-revision` 和 `--expected-content-digest`。两个值均来自原工程上一次读取的结果。

原生端调用同仓 Node 编译器处理 EU 装配，需保留仓库依赖。工程核验、实际产物对应的离线凭证和人工视觉签收分别记录。 校验与编译输出中的 `designReview` 是声明文字的静态建议，`findings[].path` 定位到装配单字段。它不会代替最终页面实测或改写用户原稿。

```bash
# EU-First 装配三连命令（可直接用 ./cpp/bin/kaiwu.exe 或把 cpp/bin 加入 PATH）
kaiwu eu archetypes
kaiwu eu verify --file skills/kaiwu-workbench/assets/incoming-inspection.eu3.json
kaiwu eu compile --file skills/kaiwu-workbench/assets/incoming-inspection.eu3.json --target dual --out build/eu-demo --register --verify --shots-dir build/eu-demo/review
pnpm verify:inspection --html build/eu-demo/single-file-html/index.html --shots-dir build/eu-demo/ui
pnpm verify:eu-handoff               # 原生 MCP 登记、摘要核对、交互、保存重试、撤销和重开
# 已构建本机台灯展示工程时，附加跨编辑器草稿测试。只在隔离副本上操作。
pnpm verify:eu-handoff --lamp-dir build/Kaiwu-v3.7-Showcase/data/Lamp
pnpm sync:design-example --check    # 规范对照页当前样例与实际编译结果一致

# C++20 动效引擎与原生透明桌宠安全探针（零建窗、零修改桌面壁纸）
native/kaiwu-motion-engine/bin/kaiwu_motion.exe pet --project assets/v37/editorial/scene-motion/cherry-kiss-project.json --dry-run

# 核心静态、单测、架构与 UI/UX 守卫门禁
pnpm typecheck                       # 全仓 TypeScript 类型检查
pnpm test                            # 全仓 19 工作区 Vitest 单元测试
pnpm test:cpp                        # 纯 C++20 原生引擎全量编译与 6 套原生测试
pnpm check:arch                      # 架构、模板 EU 连续性、88/2/31 资产、版本、纯 C++20 与 0 rust/ 总检
node scripts/check-uiux-guards.mjs   # CSS 令牌、壳层规范、皮肤对比度与反孤岛守卫
node scripts/v37/boundaries/check.mjs # C++20 模块 #include 单向依赖图 + TS 模块边界白名单审计
node scripts/v37/contracts/cpp.mjs --verify # C++20 <-> TS v37 Wire 契约跨语言对拍验证
pnpm check:eu-app --root <dir>       # 独立导出 EU React 应用离线验收门禁
pnpm bump:version --check            # 核对全仓 24 处版本锚点一致性（含 C++20 常量）
pnpm audit:semantics                 # 31 套 v36-dual 旗舰语义完整度审计（目标 100/100）
pnpm sync:integrations --dry-run     # 预演宿主 MCP 与内置 Skill 同步差异（不写入宿主）
pnpm sync:integrations --skills-only --dry-run --skills-dir <技能目录>  # 只预演该技能，保留宿主配置
```

### 本机即开入口一览（`build/` 为本地产物目录，不随 Git 分发）

| 入口 | 打开方式 | 说明 |
| --- | --- | --- |
| **单壳 6 镜头统一工作台** | `pnpm workbench` 或 `build/一键打开-EU3统一工作台.cmd` | `4360` 控制域 + `4361` 预览沙箱，统一承载 AI 装配工程与全媒介镜头 |
| **离线平面与 Live2D 工作室** | 双击 `build/开物v3.7-平面与Live2D创作工作室.html` | 断网零后端直开，内置 16 套母版、风格 DNA、分层画布与 WebGL2 舞台 |
| **现代主义套印海报工坊 v2.5** | 双击 `build/开物-现代主义套印海报工坊.html` 或 `build/启动-现代主义海报工坊(含AI重绘).cmd` | 纯离线排版与 `127.0.0.1:4388` `gflow`（`nano3` / `2:3` / 分层 SVG）双态 |
| **C++20 D3D11 动效与桌宠引擎** | `native/kaiwu-motion-engine/bin/kaiwu_motion.exe` | 动态壁纸、HeadRig 2.5D、4×3 质检表与透明桌宠 `pet` |
| **历史评审试用包（只读参考）** | `build/Kaiwu-v3.7-Review-94e97e1/Open-*.cmd` | 台灯展、多渠道原稿/改稿、知识与错题本合成样片（详见 [HANDOFF.md](HANDOFF.md)） |

---

## 诚实发布边界说明（工程完备 ≠ 商业签收放行）

开物 v3.7 坚持 **「工程实测证据」与「商业/人工签收放行」严格分栏**，绝不以本机绿灯替代外部授权与人工视觉签收：

| 类别 | 当前状态 | 精确范围与实证口径 |
| --- | :---: | --- |
| **本机工程能力（Engineering Ready）** | **全绿实测** | EU 3.0 装配内核 / 3×2 冻结皮肤 / 17 `.kwb-*` 基线组件 / 双轨编译 / 单壳 6 镜头实测；纯 C++20 原生统一引擎（13 模块、`cpp/bin/kaiwu.exe` + 3 枚运维 `.exe`、0 Rust 源码与 0 `.rustup` 依赖）与 TS 双端 Full 22 / Legacy 10 MCP 对齐；31/31 双轨旗舰 100/100 语义健康；16 套平面母版与离线工作室；现代主义套印海报工坊 v2.5（含双重零信任 SVG XSS 清洗与 `gflow` stub 端到端实测）；C++20 D3D11 壁纸 / HeadRig / 透明桌宠 `pet --dry-run`；WebGL2 离线全息闪卡 `.sarcard.json`；全仓静态、C++20/TS 边界、版本与 UI/UX 守卫门禁。 |
| **商业与外部签收项（Commercial Sign-off Blocked · F08）** | **保留阻断** | 仍需外部条件方能重新评审放行（详见 [HANDOFF.md](HANDOFF.md) 与 [F08 发布评审](docs/v37/release-matrix/README.md)）：① 需外部商业授权与付费账单的实付生图及云端视听调用；② 获准角色与 Live2D 官方实模 6 项双机实播签收（`L12` 0/6）；③ 实体印刷签样与内容/设计/交付/印刷四项具名日期（`V10`）；④ 异机断网恢复与第二位设计师独立接手；⑤ 知识撤回真实业务复核、双人盲测与 30 天随访；⑥ 宿主机已移除历史 v3.5 仓与 v3.2 Scrolltide 原件所致的旧版对比门禁（`V09` / `verify:gate:mcp` 历史基线项）。 |

---

## 相关文档

- [终版收口交接与试用说明](HANDOFF.md)
- [开物 v3.7 UI/UX 全量架构总定义（EU-First 原版融合版）](docs/architecture/KAIWU_V37_UIUX_MASTER_ARCHITECTURE.md)
- [单源内置 Agent Skill](skills/kaiwu-workbench/SKILL.md) · [EU-First 前端施工 SOP](skills/kaiwu-workbench/references/eu-first-frontend-sop.md) · [CLI 与规则速查](skills/kaiwu-workbench/references/cli-and-rules.md)
- [v3.7 设计师手册](docs/v37/handbook/README.md) · [F08 发布评审与 41 条判据](docs/v37/release-matrix/README.md)
