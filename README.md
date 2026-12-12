# 开物 v3.6（Kaiwu Adaptive-EU Design Engineering Engine）

<p align="center">
  <strong>面向 AI 时代的语义驱动设计工程与双轨确定性编译引擎</strong>
</p>

<p align="center">
  <img alt="Version" src="https://img.shields.io/badge/version-3.6.0-0f172a?style=flat-square" />
  <img alt="Node" src="https://img.shields.io/badge/node-%3E%3D22.0.0-16a34a?style=flat-square" />
  <img alt="pnpm" src="https://img.shields.io/badge/pnpm-12.23.0-f59e0b?style=flat-square" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.8-2563eb?style=flat-square" />
  <img alt="Rules" src="https://img.shields.io/badge/Verification_Gates-6_Domains_/_24_Rules-7c3aed?style=flat-square" />
  <img alt="MCP" src="https://img.shields.io/badge/kaiwu--mcp-10_Stdio_Tools-0891b2?style=flat-square" />
</p>

---

> **主干切换与历史归档说明**
> **开物 v3.6（`3.6.0`）** 采用原生 Rust 引擎与 React / TypeScript 工作台前端。
> 历史版本 **开物 v3.4** 已无损归档至 [`archive/v3.4`](../../tree/archive/v3.4) 分支与 [`v3.4.0`](../../releases/tag/v3.4.0) 标签，可随时检出对照。

---

## 核心理念：从“抽卡式生成代码”到“契约驱动 + 证伪闭环”

**开物 v3.6** 不是一个一次性拼贴 HTML 的提示词模板库，而是一套面向 AI Agent 与设计工程师的**可验证设计编译内核**：

1. **先建语义契约树，再编译视觉产物**
   - 所有界面以强类型 **EU（Engineering Unit）契约图**（`EUContractGraph`）为单一真相源：严格约束 `L0 ~ L5` 连续层级（根为 `L0`，子节点必为 `parentLevel + 1`，单父无环、出度 `≤ 7`），配合 28 种标准语义节点（`nodeKind`）、`ContentBrief`、`FlagshipSemantics` 与 7 区段 Atom 双向索引。
   - **语义直驱内容**：修改契约中的 `atoms.narrative` / 文案节点，编译器零模板特判透传 `semanticContent`，实时驱动 React 源码与离线 HTML 产物的生成内容变化。
2. **双轨同源确定性编译（`v36-dual`）**
   - 同一份 EU 契约与组件声明同时编译出两条生产级交付轨道：
     - **`react-source`**：脱壳可独立构建的 React 19 + TypeScript 源码工程；
     - **`single-file-html`**：零外链、内联自托管 WOFF2 字体与内联样式的离线单文件 HTML。
   - **锁区保护与熔断机制**：固定五层 `@layer reset, tokens, base-layout, patch-eu, locked-eu-guard` + AST 审计生成的 `@scope ([data-eu-id="…"]) to ([data-eu-mutable="LOCKED"])`；以 `1440 / 768 / 390` 三断点真机比对锁区几何，漂移即拒收；3 轮失败或连续 2 轮同签名自动熔断回滚至最后通过修订。
3. **隔离真机证伪 + 写域外 Ed25519 签发**
   - **6 域 24 条可机判规则**（`uiux` / `web` / `3d` / `kit` / `visual` / `motion`），由原生证伪器通过 Chrome DevTools Protocol（CDP）驱动隔离 Chromium，采集真实 DOM、几何、布局、交互、WebGL2 VAO/FBO/RBO 资源、Motion Craft 手感指标（合成层洁净度、邻居零抖动、快速连点可中断性、响应时延）与五态实拍截图。
   - 验真观测与契约哈希、产物哈希绑定为 **`ScopedProofWitness`**，由写域外 Ed25519 私钥签发并支持全离线验签（Tier 0 / Tier 1 / Tier 2 分级重裁）。
4. **独立零特判引擎 + 高级动效与空间图形原语**
   - `scripts/check-architecture.ts` 执行 20 项架构检查，覆盖 Rust Workspace 与静态资产、编译器和主题布局引擎零模板特判，以及 31 套模板 EU 展示名中 `eu_L*_` 裸 ID 为 0。
   - **一画布一 WebGL2 Context 预算分级**：Stage 0 `shader_single_pass` 全屏着色器 ↔ Stage 1 `instanced_mesh` 实例化合批，Context 丢失或 Low GPU 在 `< 20ms` 切换至 SVG 降级。
   - **Exact-Glyph-Rect 零畸变数字滚轮**：基于 `document.createRange()` 实测字盒与共享 `rAF` 2D `translateY` 动画，落定四轴误差 `<= 0.05px`。

---

## 仓库架构（Monorepo）

`rust/` 是由 8 个 crate 组成的 Cargo Workspace。底层为 `kaiwu-contracts`、`kaiwu-fonts`、`kaiwu-preview`，引擎层为 `kaiwu-kernel`、`kaiwu-compiler`、`kaiwu-verifier`、`kaiwu-server`，由 `kaiwu-cli` 总装为单一原生二进制 `rust/bin/kaiwu.exe`（Unix 为 `rust/bin/kaiwu`）。

`kaiwu mcp` 默认复用同仓、同版本、数据、模板和信任根路径匹配的单实例 `kaiwu daemon`，通过轻量 Stdio 代理多路复用请求。多个宿主会话共享一个引擎进程，消除每个会话分别常驻 Node/tsx/esbuild 带来的虚拟内存膨胀。`kaiwu mcp --standalone` 用于隔离验证。工作台由 Rust 服务托管 React 静态前端和独立预览域。

```text
kaiwu/
├── rust/                   # Cargo Workspace、组件目录快照与浏览器探针
├── apps/
│   └── workbench/          # 三域隔离工作台（控制域 :4360 / 预览沙箱 :4361）+ 31 套单源模板库
├── packages/
│   ├── core-contracts/     # EUContractGraph、28 语义 nodeKind、ContentBrief、EU 层级与展示名校验
│   ├── kernel/             # 契约提升（Lift）、补丁账本、锁区防护、熔断器、Tier 0/1/2 裁决内核
│   ├── domains/            # 6 域（uiux / web / 3d / kit / visual / motion）共 24 条确定性规则定义与求值器
│   ├── theme-engine/       # 零特判主题引擎、语义令牌映射与作用域 CSS 合成
│   ├── layout-engine/      # 零特判布局引擎、闭式阻尼物理弹簧求解器、容器断点与可中断反缩放 FLIP
│   ├── fonts/              # 离线 WOFF2 字体内联管线（零外网 CDN 依赖）
│   ├── registry/           # 68 枚活体组件（含 31 枚自包含壳层与 18 枚 Motion Craft 微交互原语）与艺术指导 Recipes
│   ├── compiler/           # 双轨编译器（react-source + single-file-html）与 AST 样式审计
│   ├── verifier/           # 隔离 Chromium 真机探针、五态实拍、Ed25519 Witness 签发与离线验签
│   └── mcp-server/         # 10 项 Stdio 工具的 TypeScript 实现，用于兼容性门禁与历史对照
├── skills/
│   └── kaiwu-workbench/    # 单源内置 Agent 技能规范与空间旗舰重构 SOP
├── demos/                  # 10 套离线演示与设计资产（含 Motion Craft、WebGL2 光学折射与国越 Apple Pro 全套 14 界面设计）
├── scripts/                # 架构守卫、语义审计、Witness 签发、双轨基准、版本与宿主集成同步
├── tests/                  # Wave 1-2 / Wave 3-4 / Phase 2 / MCP / Rebirth 全套端到端门禁
└── docs/                   # 架构规格与演进记录
```

---

## 资产全景

### 1. 31 / 31 套 `v36-dual` 双轨全语义旗舰

工作台内置的 **31 套单源模板**均从各自的 EU 契约导出独立 React 源码与离线单文件 HTML，`HTML-only` 模板数为 0。清单首位为 `v34-defined-aurora`。发布门禁逐套检查 EU 层级连续性与展示名，要求语义健康分达到 **100/100**，并核验两种产物各自的 **Tier 2 Ed25519 Witness**。

| 旗舰 ID | 名称 | 壳层组件包 | 主分支 | 规则门禁 | EU / Tokens | 特色能力 |
| --- | --- | --- | --- | :---: | :---: | --- |
| `v34-defined-aurora` | Defined Aurora 首席旗舰 | `@kaiwu/defined-aurora-stage` | `NARRATIVE_SITE` | `18 / 18` | `24 / 20` | 极光磁流体、Field Lab 与 SVG 降级，采用 `flagship_strict_v36` |
| `flagship-veltrix-revenue` | Veltrix 营收主题化驾驶舱 | `@kaiwu/veltrix-revenue-dashboard` | `APP_WORKBENCH` | `12 / 12` | `17 / 25` | 多主题色板切换、FLIP 布局切换、Exact-Glyph-Rect 滚轮、圆角堆叠柱与分段弧形仪表 |
| `flagship-talmo-studio` | Talmo 建筑工作室排程台 | `@kaiwu/talmo-studio-workspace` | `APP_WORKBENCH` | `12 / 12` | `14 / 15` | 级联依赖甘特排程看板、工作流视图联动、触感编辑态主题 |
| `flagship-edith-monitor` | Edith-1.1 AI 集群轨迹判别台 | `@kaiwu/edith-swarm-monitor` | `APP_WORKBENCH` | `12 / 12` | `17 / 20` | 多智能体运行轨迹判别、实时过滤器、指标卡与状态矩阵 |
| `flagship-quadrupole-field` | Quadrupole 四极场空间舞台 | `@kaiwu/quadrupole-field-stage` | `NARRATIVE_SITE` | **`18 / 18`** | `20 / 20` | 全仓首套 **3D + Visual** 双轨旗舰，单 WebGL2 Context 预算分级 + Low GPU SVG 瞬时降级 |
| `flagship-kinetic-loaders-18` | 18 工业极简物理加载器矩阵 | `@kaiwu/kinetic-loaders-gallery` | `NARRATIVE_SITE` | `14 / 14` | `15 / 18` | 18 种可参数化与可导出 CSS Keyframes 的物理微动效加载器 |
| `flagship-atelier-os` | Atelier OS 暖玉折光工作台 | `@kaiwu/atelier-os-workspace` | `APP_WORKBENCH` | `12 / 12` | `22 / 20` | 6 个独立 L4 路由、项目冲刺与工作区命令盘 |
| `flagship-kinetix-studio` | Kinetix 暗金算力工作台 | `@kaiwu/kinetix-compute-studio` | `APP_WORKBENCH` | `12 / 12` | `24 / 20` | 6 个独立 L4 路由、集群遥测与配额策略 |
| `flagship-spatial-editorial` | Aether 建筑空间展陈 | `@kaiwu/aether-spatial-editorial` | `NARRATIVE_SITE` | `18 / 18` | `24 / 20` | 单次绘制的 132 三角面镂空棱晶、材质调节与作品筛选 |
| `v34-code-xr` | Code XR 折光玻璃工作台 | `@kaiwu/code-xr-workspace` | `APP_WORKBENCH` | `12 / 12` | `41 / 20` | 8 个 L4 侧栏路由、冲刺与周历、全局检索、FLIP 布局 |
| `v34-haven-admin` | Haven 空间玻璃管理台 | `@kaiwu/haven-admin-workspace` | `APP_WORKBENCH` | `12 / 12` | `41 / 20` | 9 个 L4 图标路由、季度目标表盘、审批与遥测、FLIP 布局 |
| `v34-refract-crm` | Refract 液态玻璃 CRM 工作台 | `@kaiwu/refract-crm-workspace` | `APP_WORKBENCH` | `12 / 12` | `38 / 20` | 9 个 L4 侧栏路由、商机管线、外呼拨号台、FLIP 布局 |
| `flagship-scrolltide-3d` | Scrolltide 触感舞台 | `@kaiwu/scrolltide-tactile-studio` | `NARRATIVE_SITE` | `14 / 14` | `18 / 20` | 6 个 CSS 3D 舞台，各有 3 个物理参数滑杆与 JSX 检查窗 |
| `v34-ui-moments-36` | UI Moments 微交互矩阵 | `@kaiwu/ui-moments-matrix` | `NARRATIVE_SITE` | `14 / 14` | `18 / 20` | 36 个活体标本、分类筛选、慢动作与规格检查窗 |
| `v34-linear-workspace` | Linear 等轴测研发工作台 | `@kaiwu/linear-issue-workspace` | `APP_WORKBENCH` | `12 / 12` | `24 / 20` | 议题队列、等轴测拓扑与代码差异检视 |
| `v34-screen-studio` | Screen Studio 多轨运镜剪辑台 | `@kaiwu/screen-studio-editor` | `APP_WORKBENCH` | `12 / 12` | `24 / 20` | 自动变焦画布、镜头关键帧与三轨时间轴 |
| `v34-family-fluid` | Family 流体抽屉钱包台 | `@kaiwu/family-wallet-workspace` | `APP_WORKBENCH` | `12 / 12` | `24 / 20` | 资产配比、四态操作抽屉与交易回执 |
| `v34-poolsuite-os` | Poolsuite OS 9 复古桌面 | `@kaiwu/poolsuite-retro-desktop` | `APP_WORKBENCH` | `12 / 12` | `22 / 20` | 磁带播放器、频道队列与桌面窗口切换 |
| `v34-axiom-hud` | Axiom 遥测工作台 | `@kaiwu/axiom-telemetry-hud` | `APP_WORKBENCH` | `12 / 12` | `20 / 20` | APL 编辑器、事件分布与日志筛选 |
| `v34-resend-dev` | Resend 开发者控制台 | `@kaiwu/resend-dev-console` | `APP_WORKBENCH` | `12 / 12` | `20 / 20` | 四种 SDK、投递日志与邮件预览 |
| `v34-raycast-cmd` | Raycast 命令面板 | `@kaiwu/raycast-command-hud` | `APP_WORKBENCH` | `12 / 12` | `20 / 20` | 命令搜索、背光键帽矩阵与快捷键绑定 |
| `v34-nothing-dot` | Nothing OS 点阵控制台 | `@kaiwu/nothing-dot-hud` | `APP_WORKBENCH` | `12 / 12` | `22 / 20` | 点阵时钟、分区灯环与硬件诊断 |
| `v34-rauno-craft` | Rauno 微交互实验台 | `@kaiwu/rauno-craft-lab` | `APP_WORKBENCH` | `12 / 12` | `20 / 20` | 径向菜单、精度时间尺与弹簧曲线 |
| `v34-amie-collab` | Amie 会议与日程协作台 | `@kaiwu/amie-collab-workspace` | `APP_WORKBENCH` | `12 / 12` | `22 / 20` | 会议转写高亮、日程筛选与新建时间块 |
| `v34-weeksync-paper` | WeekSync 纸感排班台 | `@kaiwu/weeksync-paper-workspace` | `APP_WORKBENCH` | `12 / 12` | `22 / 20` | 成员周排班、工时负荷与项目筛选 |
| `v34-daylight-eink` | Daylight 墨水屏工作台 | `@kaiwu/daylight-eink-workspace` | `APP_WORKBENCH` | `12 / 12` | `22 / 20` | 琥珀背光调节、批注阅读器与专注计时 |
| `v34-knob-hardware` | KNOB 机械键盘发布站 | `@kaiwu/knob-hardware-showcase` | `NARRATIVE_SITE` | `14 / 14` | `18 / 20` | 可按压键帽、亮度与速度旋钮、预购弹窗 |
| `v34-nogood-brutal` | NoGood 网格作品站 | `@kaiwu/nogood-brutal-site` | `NARRATIVE_SITE` | `14 / 14` | `18 / 20` | 作品与商店导航、电台开关与购物车 |
| `v34-data-charts-12` | One Dataset 十二幅动态图谱 | `@kaiwu/data-charts-gallery` | `NARRATIVE_SITE` | `14 / 14` | `18 / 20` | 12 种图表形态切换、图表家族筛选与规格检查 |
| `v34-live-activities` | Live Activities 灵动微件墙 | `@kaiwu/live-activities-wall` | `NARRATIVE_SITE` | `14 / 14` | `18 / 20` | 15 枚 OLED 微件、景深聚焦与规格检查 |
| `fluxbeam-kinetix` | FluxBeam 暗金光路 | `@kaiwu/fluxbeam-kinetix-workspace` | `APP_WORKBENCH` | `12 / 12` | `20 / 20` | 中文设备会话、消息与文件切换、会话链接书架 |

### 2. 68 枚活体组件（`@kaiwu/registry`）

| 分类 | 组件 ID |
| --- | --- |
| **基础与微动效原语（`primitives`）** | `@kaiwu/command-palette`、`@kaiwu/data-metric-card`、`@kaiwu/filter-table-panel`、`@kaiwu/kinetic-micro-pack`、`@kaiwu/exact-glyph-reel`、`@kaiwu/segmented-arc-gauge`、`@kaiwu/rounded-stacked-bars`、`@kaiwu/industrial-kinetic-loaders`、`@kaiwu/refractive-glass-dock` |
| **Motion Craft 复合微交互原语（`primitives` · 18 枚）** | `@kaiwu/morph-action-button`、`@kaiwu/blur-text-morph`、`@kaiwu/onboarding-checklist`、`@kaiwu/otp-morph-input`、`@kaiwu/sdk-code-switcher`、`@kaiwu/inline-stack-confirm`、`@kaiwu/commute-route-switcher`、`@kaiwu/holographic-checkout-card`、`@kaiwu/cover-drop-importer`、`@kaiwu/weather-curve-scrubber`、`@kaiwu/fluid-accordion`、`@kaiwu/subscription-pause-picker`、`@kaiwu/tab-group-bar`、`@kaiwu/breadcrumb-file-explorer`、`@kaiwu/ai-stream-citations`、`@kaiwu/secret-key-mask-row`、`@kaiwu/frosted-folder-archive`、`@kaiwu/inline-rewrite-draft` |
| **触感 3D 与空间舞台（`tactile-3d`）** | `@kaiwu/halo-gain-dial`、`@kaiwu/magnetic-folder-card`、`@kaiwu/lifting-bookmark-deck`、`@kaiwu/cylinder-3d-carousel`、`@kaiwu/synced-prism-stage`、`@kaiwu/single-pass-webgl2-stage`、`@kaiwu/quadrupole-field-stage`、`@kaiwu/defined-aurora-stage`、`@kaiwu/aether-spatial-editorial` |
| **叙事区块（`narrative-blocks`）** | `@kaiwu/scroll-story-hero`、`@kaiwu/bento-reveal-grid` |
| **完整工作台与画廊壳层（`shell-patterns`）** | `@kaiwu/adaptive-workbench-shell`、`@kaiwu/veltrix-revenue-dashboard`、`@kaiwu/dependency-gantt-board`、`@kaiwu/talmo-studio-workspace`、`@kaiwu/edith-swarm-monitor`、`@kaiwu/kinetic-loaders-gallery`、`@kaiwu/code-xr-workspace`、`@kaiwu/haven-admin-workspace`、`@kaiwu/refract-crm-workspace`、`@kaiwu/atelier-os-workspace`、`@kaiwu/kinetix-compute-studio`、`@kaiwu/scrolltide-tactile-studio`、`@kaiwu/ui-moments-matrix` |
| **Phase B 工作台与 HUD 壳层（`shell-patterns`）** | `@kaiwu/linear-issue-workspace`、`@kaiwu/screen-studio-editor`、`@kaiwu/family-wallet-workspace`、`@kaiwu/poolsuite-retro-desktop`、`@kaiwu/axiom-telemetry-hud`、`@kaiwu/resend-dev-console`、`@kaiwu/raycast-command-hud`、`@kaiwu/nothing-dot-hud`、`@kaiwu/rauno-craft-lab` |
| **Phase C 协作工作台与品牌、图表、微件壳层（`shell-patterns`）** | `@kaiwu/amie-collab-workspace`、`@kaiwu/weeksync-paper-workspace`、`@kaiwu/daylight-eink-workspace`、`@kaiwu/knob-hardware-showcase`、`@kaiwu/nogood-brutal-site`、`@kaiwu/fluxbeam-kinetix-workspace`、`@kaiwu/data-charts-gallery`、`@kaiwu/live-activities-wall` |

### 3. `kaiwu-mcp` 10 项 Stdio 工具

| 工具名称 | 核心职责 |
| --- | --- |
| `kaiwu_registry_search` | 按类别、空间级别或关键词检索 50 枚组件与艺术指导 Recipes |
| `kaiwu_templates_list` | 按格式（`v36-dual` 等）、档次、主分支或关键词查询 31 套单源模板 |
| `kaiwu_project_inspect` | 读取项目当前修订、锁区状态、最新 Witness、验签结果与写域权限 |
| `kaiwu_contract_lift` | 基于 manifest 与草稿契约执行提升，输出覆盖率、激活规则与未满足义务 |
| `kaiwu_contract_patch` | 以 `expectedBaseRevision` 提交语义补丁与局部 `stylePatches`，输出变更账本与锁区几何验证证据 |
| `kaiwu_artifact_export` | 导出脱壳 `react-source` 或离线 `single-file-html`（支持渲染与字体内联选项） |
| `kaiwu_verify_run` | 用原生 CDP 证伪器驱动隔离 Chromium，支持导出 5 态实拍 PNG |
| `kaiwu_witness_verify` | 离线校验 `ScopedProofWitness` 的 Ed25519 签名与契约/产物哈希绑定 |
| `kaiwu_assumptions_manage` | 签认、全签或重置显式假设，并基于既有实证执行 Tier 0 重裁 |
| `kaiwu_visual_review_signoff` | 提交审图人、结论与已查截图记录，绑定最新已验 Witness 完成视觉签收 |

### 4. 独立离线 Demos 与设计资产（`demos/` · 10 套）

| 演示文件 | 核心技术亮点 |
| --- | --- |
| [`demos/guoyue-apple-pro-v120/index.html`](demos/guoyue-apple-pro-v120/index.html) | **国越技术部系统 v1.2.0 Apple Pro 全套 14 界面设计库**（含 Liquid Glass 双态 8 类卡片体系、5 类折叠与手风琴组件交互演练、`tokens.css` 与 14 张高清原图归档，详见 [`README.md`](demos/guoyue-apple-pro-v120/README.md)） |
| [`demos/motion-craft-studio/index.html`](demos/motion-craft-studio/index.html) | 18 枚 Motion Craft 活体微交互原语一屏演练场（Onboarding 进度环 / OTP 药丸形变 / SDK 滑块 / 多选叠牌删除 / 通勤滚轮 / 全息信用卡 / 封面拖拽导入 / 天气折线 Scrubbing / 丝滑手风琴 / 订阅暂停联动 / 浏览器标签归组 / 面包屑目录穿透 / AI 流式引用 / API Key 自动脱敏 / 磨砂文件夹归档 / AI 文档改写 / Morph 按钮 / Blur 文本），全真物理弹簧驱动并过 `M-01..M-04` 门禁 |
| [`demos/liquid-glass-optics/index.html`](demos/liquid-glass-optics/index.html) | 6 格共用一个 WebGL2 上下文，呈现 6 波段光谱折射液态玻璃微交互矩阵（Dock / 命令流光 / 对焦尺 / 1.52 IOR 透镜 / 充水 Deploy / 3D 原子轨道） |
| [`demos/glass-hours-ripple/index.html`](demos/glass-hours-ripple/index.html) | Glass Hours 液态折射水波音乐播放器，包含 3D 银蓝折扇雕塑、实时 2D 阻尼水波折射、5 柱均衡器与离线 Web Audio 合成 |
| [`demos/fogbow-ai-dashboard/index.html`](demos/fogbow-ai-dashboard/index.html) | Fogbow AI 客服总览工作台，包含雾虹深海玻璃、流动铂金水银按钮、4 层发光同心弧轨、等待队列时间轴与 `⌘K` 命令盘 |
| [`demos/glisse-liquid-glass/index.html`](demos/glisse-liquid-glass/index.html) | Glisse 1.0 液态玻璃组件演练场，包含 Light/Dark 双主题、两 Pass WebGL2 鱼眼透镜球与 4 档玻璃材质实时切换 |
| [`demos/liquid-intelligence/index.html`](demos/liquid-intelligence/index.html) | The New Liquid Intelligence，深黑极简 Hero 与 9 柱纵切折光棱镜流体 |
| [`demos/hut-blueprint-home/index.html`](demos/hut-blueprint-home/index.html) | HUT · From Blueprint to Dream Home，暖奶白工程斜纹纸、刻度拱、手绘水彩铅笔住宅与图纸收藏抽屉 |
| [`demos/aurora-minds-move/index.html`](demos/aurora-minds-move/index.html) | AURORA · MINDS THAT MOVE，暗黑胶片侧颜、WebGL2 七彩光谱 ASCII 极光矩阵与堆叠作品卡 |
| [`demos/cyber-defense-canyon/index.html`](demos/cyber-defense-canyon/index.html) | Outsmart every threat.，WebGL2 赤橙火星大峡谷体积雾、悬崖剪影、脉冲金色 ASCII 防御环与态势演练面板 |

---

## 快速开始

### 环境要求

- **Node.js**：`>= 22.0.0`
- **pnpm**：`12.23.0`（支持 `corepack enable`）
- **Rust / Cargo**：构建 Rust 2024 Edition Workspace，Windows 使用 MSVC 工具链
- **Chromium / Edge / Chrome**：原生 CDP 证伪器自动发现本机 Chromium 内核浏览器，也可用 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指定

### 安装与启动工作台

```bash
# 1. 安装依赖
pnpm install

# 2. 构建前端与原生二进制
pnpm build
pnpm build:rust

# 3. 启动开物 v3.6 三域工作台
#    控制域 UI & API : http://127.0.0.1:4360
#    隔离预览沙箱     : http://127.0.0.1:4361
pnpm workbench
```

在 Windows 上，可从仓库根目录运行 `./rust/bin/kaiwu.exe mcp`、`./rust/bin/kaiwu.exe daemon` 或 `./rust/bin/kaiwu.exe audit-semantics`。把 `rust/bin` 加入 PATH 后可简写为 `kaiwu mcp`、`kaiwu daemon` 和 `kaiwu audit-semantics`。

### 常用验证与工程脚本

```bash
# 基础静态与单元测试
pnpm typecheck                  # 全仓 16 个包 TypeScript 类型检查
pnpm test                       # 全仓 Vitest 单元测试
pnpm test:rust                  # 8 个原生 crate 的 Workspace 测试
pnpm check:arch                 # 20 项架构检查，含 Rust 资产和 31 套模板 EU 连续性与展示名

# 语义审计、Witness 签发与性能基准
pnpm audit:semantics            # 审计 31 套 v36-dual 旗舰语义完整度（目标 100/100）
pnpm sign:manifest              # 为 31 套旗舰的两个产物签发并离线核验 Ed25519 Witness
pnpm sign:manifest --project v34-defined-aurora,flagship-veltrix-revenue  # 仅签发列出的旗舰
pnpm verify:template <id>       # 单项目真机验真（可附加 --shots-dir <dir> 导出五态实拍）
pnpm verify:witness <path>      # 离线校验证据链 Witness 签名
pnpm bench:dual                 # 31 套旗舰共享一次运行 ID，Chromium 每批最多测 8 套

# 全套端到端集成门禁
pnpm verify:gate                # Rebirth 主门禁（19 项，含 31 套旗舰的语义、基准与五态实拍）
pnpm verify:gate:mcp            # kaiwu-mcp 10 工具 Stdio 协议与锁区熔断门禁
pnpm verify:gate:p2             # Phase 2 独立引擎与 3D 预算门禁
pnpm verify:gate:w34            # Wave 3-4 双轨导出与工作台门禁
pnpm verify:gate:w12            # Wave 1-2 内核与契约门禁
```

### 版本发布与本机 AI 宿主同步

开物 v3.6 内置单源技能目录 `skills/kaiwu-workbench/`。宿主同步将 `kaiwu-mcp` 注册为 `rust/bin/kaiwu.exe` 加 `mcp` 参数，并向本机宿主部署 Skill。`pnpm bump:version --check` 核对 20 处版本标记，涵盖 TypeScript、Skill、Cargo Workspace 和 Rust 协议常量。

```bash
# 预演同步差异（不写入宿主文件）
pnpm sync:integrations --dry-run

# 校验本机宿主配置与当前仓版本是否一致
pnpm sync:integrations --check

# 执行同步（更新 MCP 注册与内置 Skill）
pnpm sync:integrations

# 一键升级全仓版本号并联动同步宿主
pnpm bump:version <new-version> --sync
```

---

## 演进路线与里程碑

- **Wave 1–4（v3.6 底座）**：建立 TypeScript Monorepo、EUContractGraph 契约图、5 域 20 规则、写域外 Ed25519 Witness 签发体系、三域隔离工作台（`4360/4361`）与首套 `v36-dual` 旗舰 `flagship-veltrix-revenue`。
- **Phase 2（零特判引擎化 & 3D 预算分级）**：抽离 `@kaiwu/theme-engine` 与 `@kaiwu/layout-engine`、反哺 6 大核心交互/图形原语、落地第 2 套旗舰 `flagship-talmo-studio` 与单 WebGL2 Context 预算分级机制。
- **MCP Built-in（AI 协同基建）**：升级 `kaiwu-mcp` 至 10 工具全链路闭环，内置 `skills/kaiwu-workbench/` 与 `bump:version` / `sync:integrations` 宿主同步管线。
- **Phase 3（`3.6.0-phase3` 全语义旗舰重生与 EU 层级治理）**。冻结统一 EU 语义本体与内容直驱机制，升格 Edith、Quadrupole 与 Kinetic Loaders 三套旗舰，覆盖全仓 31 套模板的 L0–L5 连续性与存量工作台迁移。
- **Batch 2**。Code XR、Haven Admin 与 Refract CRM 共用折光玻璃侧栏原语，以独立 L4 节点绑定全部 26 个侧栏路由。左侧骨架以六档语义色显示 EU 层级，架构守卫统一校验 31 套模板的展示名。
- **Phase A** 的 6 套双轨旗舰及其自包含壳层继续随仓发布。首席旗舰按 `flagship_strict_v36` 核验 18 条规则。
- **Phase B** 将 9 套工作台与 HUD 升格为双轨旗舰，各验 12 条规则。
- **Phase C** 将最后 8 套模板接入双轨导出。4 套工作台各验 12 条规则，4 套叙事站各验 14 条规则。31 份历史 HTML 按 LF 规范化后的 SHA-256 冻结，用于原版对照。
- **Rust 8-Crate 原生引擎切换**。以单一原生二进制 `rust/bin/kaiwu.exe` 统一承接工作台双域服务、原生 CDP 证伪器与复用 `kaiwu daemon` 的 10 工具 MCP 代理。
- **31 / 31 高保真视觉还原（Fidelity Wave 1–3）**。完成全量 31 套双轨模板的主题隔离及 1:1 视觉与微交互还原，为两类产物重签 Tier 2 Ed25519 Witness。
- **v3.6.0 正式发布（含 8 套离线 Demos）**。全仓版本统一为 `3.6.0`，当前清单的 31 套旗舰均保留双产物 Witness，随仓交付 8 套 100% 离线单文件 WebGL2 / 光学折射演示页。
