---
name: kaiwu-workbench
description: >-
  开物 v3.6（Kaiwu Adaptive-EU Design Engine）标准使用指南、31 套双轨旗舰开发、10 工具 kaiwu-mcp 协同、
  68 枚活体组件（含 18 枚 Motion Craft 复合微交互原语）、6 域 24 条规则（含 M-01..M-04 动效手感门禁）与单 WebGL2 预算分级空间旗舰重构 SOP。
  当用户要求使用“开物”或“Kaiwu”解析/重构网页、打造空间叙事 3D/WebGL 官网旗舰、开发双轨 React+离线 HTML 工作台、
  应用 Exact-Glyph-Rect 零畸变数字滚轮、打磨微交互丝滑度与物理弹簧动效、调用 kaiwu-mcp 工具或启动 v3.6 工作台（4360/4361）回检时，必须激活本技能。
---
<!-- kaiwu-version: 3.6.0 -->

# 开物 v3.6 工作台与空间旗舰指南

## 仓库定位

| 版本 | 路径 | 端口与用途 |
| --- | --- | --- |
| **开物 v3.6（现行主力）** | `D:\orca库\开物v3.6` | 控制域 `4360`，预览沙箱 `4361`。六域 `uiux` / `web` / `3d` / `kit` / `visual` / `motion` 共 24 条规则。原生 CDP 驱动隔离 Chromium 取证，在写域外签发 Ed25519 Witness。 |
| **开物 v3.5（只读历史仓）** | `D:\orca库\开物v3.5\开物v3.5` | 历史控制域 `4350`，预览 `4351`。用于历史实现与实拍对照，严禁修改。 |
| **开物 v3.4 / v3.3（只读参考仓）** | `D:\gemini库\开物v3.3` | 历史工作台 `4340`。用于参考解析器、静图、录屏和历史案例，严禁修改。 |

内置清单 `apps/workbench/templates/v34/manifest.json` 的 31 / 31 套模板均为 `v36-dual` 双轨全语义旗舰，`HTML-only` 模板数为 0。首席旗舰为 `v34-defined-aurora`。每套从同一份 EU 契约生成可移植 React 源码和离线单文件 HTML。注册表的 68 枚活体组件中有 31 枚自包含壳层与 18 枚 Motion Craft 复合微交互原语。独立 `@kaiwu/theme-engine` 和 `@kaiwu/layout-engine` 提供主题、物理弹簧与可中断反缩放 FLIP 布局能力，`kaiwu-mcp` 提供 10 项 Stdio 工具。

- 原有五套双轨旗舰为 `flagship-veltrix-revenue`、`flagship-talmo-studio`、`flagship-edith-monitor`、`flagship-quadrupole-field`、`flagship-kinetic-loaders-18`。后三套壳层为 `@kaiwu/edith-swarm-monitor`、`@kaiwu/quadrupole-field-stage`、`@kaiwu/kinetic-loaders-gallery`。
- Batch 2 将 `v34-code-xr`、`v34-haven-admin`、`v34-refract-crm` 升格为双轨旗舰。壳层 `@kaiwu/code-xr-workspace`、`@kaiwu/haven-admin-workspace`、`@kaiwu/refract-crm-workspace` 共享 `@kaiwu/refractive-glass-dock`，分别绑定 8、9、9 个独立 L4 侧栏路由。
- Phase A 的 `v34-defined-aurora` 和 `flagship-spatial-editorial` 使用 WebGL2 与可见 SVG 降级，各验 18 条规则。Aurora 使用 `flagship_strict_v36`。`flagship-atelier-os` 和 `flagship-kinetix-studio` 各含 6 个 L4 路由，各验 12 条规则。`flagship-scrolltide-3d` 提供 6 个触感舞台，`v34-ui-moments-36` 提供 36 个微交互标本，两者各验 14 条规则。
- Phase B 的 Linear、Screen Studio、Family、Poolsuite、Axiom、Resend、Raycast、Nothing 和 Rauno 均为 `APP_WORKBENCH`。每套启用 `uiux` 与 `visual` 两域，核验 12 条规则，包含 20 个 CSS Token。前四套的侧栏图标各绑定独立 L4 路由。
- Phase C 的 Amie、WeekSync、Daylight 和 FluxBeam 属于 `APP_WORKBENCH`，各验 12 条规则。KNOB、NoGood、Data Charts 和 Live Activities 属于 `NARRATIVE_SITE`，启用 `uiux`、`web`、`visual` 三域，各验 14 条规则。八套各含 20 个 CSS Token。

空间流体、WebGL 舞台与动效按 [空间旗舰 SOP](references/spatial-flagship-sop.md) 执行；SaaS 微交互手感、物理弹簧曲线与 `M-01..M-04` 门禁按 [Motion Craft SOP](references/motion-craft-sop.md) 执行。

规则、工具字段、组件 ID 和只读旧仓案例见 [CLI 与规则速查](references/cli-and-rules.md)。

## 原生 Rust 引擎

`rust/` 的 8 个 crate 为 `kaiwu-contracts`、`kaiwu-fonts`、`kaiwu-preview`、`kaiwu-kernel`、`kaiwu-compiler`、`kaiwu-verifier`、`kaiwu-server`、`kaiwu-cli`。工作台与 MCP 使用同一个原生二进制 `rust/bin/kaiwu.exe`。`kaiwu mcp` 默认将同配置会话经轻量 Stdio 代理多路复用到一个共享的 `kaiwu daemon`，消除多会话重复启动 Node/tsx/esbuild 带来的虚拟内存膨胀。证伪器通过原生 CDP 驱动隔离 Chromium，采集 DOM、布局、交互回放和截图。

用 `pnpm build` 构建前端，`pnpm build:rust` 生成二进制，再用 `pnpm workbench` 启动工作台。原生 Workspace 测试用 `pnpm test:rust`，31 套旗舰语义审计用 `kaiwu audit-semantics`。直接执行子命令时使用仓库内二进制路径，或将 `rust/bin` 加入 PATH。

## 工程铁律

1. **先建契约树后写视觉。** `EUContractGraph` 保持 L0–L5 逐级连续、单父无环与单节点出度 `≤ 7`。七区段 Atom 保持节点索引与 `usedBy` 双向等价，交互与回放用横向因果边表达。沿用历史 HTML 的 `<!-- KAIWU_V35_BRIDGE_SCRIPT -->` 桥接锚点。`pnpm check:arch` 执行 20 项架构检查，覆盖 Rust Workspace 与静态资产，并核对 31 套模板的 EU 展示名中 `eu_L*_` 裸 ID 为 0。
2. **局部 CSS 和可回滚的锁区保护。** 固定五层 `@layer reset, tokens, base-layout, patch-eu, locked-eu-guard`。为开放 EU 提交 `stylePatches`，由 AST 审计生成 `@scope ([data-eu-id="…"]) to ([data-eu-mutable="LOCKED"])`。用 1440 / 768 / 390 三断点真机对比锁区几何，有漂移即拒绝落盘。三轮失败或连续两轮同签名触发熔断并保留最后通过的修订。
3. **复用独立引擎。** 主题、布局、组件参数、预算级别进入契约或 registry 元数据。两条导出轨道复用同一份语义与行为声明。编译器及引擎内禁止按旗舰 ID 开特判。
4. **一画布一 WebGL2 Context。** Stage 0 `shader_single_pass` 用全屏大三角形和透明视窗，Stage 1 `instanced_mesh` 合批实例化网格。按 `spatialBudgetsByTier` 验证预算、代理投影、隐藏停绘和资源回收。Context 丢失或 Low GPU 时在 `<20ms` 切换 SVG，减弱动效时定格逐像素画面。
5. **数字滚轮保持 Exact-Glyph-Rect。** 用 `document.createRange()` 实测字盒，保留 inline 字距与基线，用共享 `rAF` 和 2D `translateY` 动画，落定四轴误差 `<= 0.05px`。禁止固定 `em` 槽宽、下沉基线或 `translate3d` 合成层。
6. **产物零外网、零位图贴皮、零禁用文案。** 内联字体与矢量画面，使用真实 DOM 和可交互控件。发布前查无 `lorem ipsum`、`placeholder`、`仅供演示`、`示例数据`、`todo`、`mock` 等面向用户的占位文案。
7. **诚实证伪并实拍审图。** 隔离验证记录真实观察，使用 Ed25519 Witness 将契约、产物和观测哈希绑定并离线验签。逐张查看桌面默认、实际交互、替代主题、768 平板和 390 移动五态 PNG。空间项目另审 Low GPU 降级。视觉签收绑定已验产物与视觉契约，走 Tier 0 重裁。
8. **微交互手感与 Motion Craft Gate（`M-01 ~ M-04`）。** 严禁编写 `transition: all` 或对 `width`/`height`/`top`/`left`/`margin`/`padding` 做过渡动画，动画属性限定在 `transform`/`opacity`/`filter`/`clip-path`/`background-color`/`color`/`border-color` 等合成友好属性。优先使用 `@kaiwu/layout-engine` 的真物理阻尼弹簧（`stepSpring` / `generateSpringLinearEasing` / `playInterruptibleFlipFromRects`）与 `@kaiwu/registry` 共享 Hooks（`useSpringValue` / `useSpringCss`），确保连续快点可中断无跳变。状态变化优先原地变形（固定锚槽 + blur-dissolve），严禁按钮变宽挤动相邻 EU（`maxNeighborJitterPx <= 1px`）；高频 SaaS 交互优先复用 18 枚 Motion Craft 活体原语，并在新建交互密集项目启用 `'motion'` 域由真机证伪把关。

## `kaiwu-mcp` 快速索引

| 工具 | 入口与结果 |
| --- | --- |
| `kaiwu_registry_search` | 按类别、空间级别或关键词查组件和 Recipe。 |
| `kaiwu_templates_list` | 按格式、档次、主分支或关键词查单源模板。 |
| `kaiwu_project_inspect` | 用 `projectId` 读取当前修订、锁区、最新 Witness、验签、权限与能力。 |
| `kaiwu_contract_lift` | 用 `manifest` 与 `draftContract` 获取提升后的契约、覆盖率、激活规则与未满足义务。 |
| `kaiwu_contract_patch` | 以 `expectedBaseRevision` 提交局部变更及 `stylePatches`，返回变更账本和可用的锁区验证证据。 |
| `kaiwu_artifact_export` | 按项目或组件导出 `react-source` 或 `single-file-html`，可选渲染与字体模式。 |
| `kaiwu_verify_run` | 以项目或本地产物目录隔离证伪，设 `shotsDir` 导出五态实拍。 |
| `kaiwu_witness_verify` | 按 `bundlePath` 或内联 Witness 与契约离线验签。 |
| `kaiwu_assumptions_manage` | 以 `expectedRevision` 签认、全签或重置显式假设，可重用已验观测做 Tier 0 重裁。 |
| `kaiwu_visual_review_signoff` | 提交审图人、决定、已查看截图，绑定最新已验 Witness 后重裁。 |

## 标准执行流

1. 有原站、参考图或录屏时先做测绘。采集 1440 / 768 / 390 断点、关键分段和可交互状态，记录 DOM、几何、色带与证据来源。先用清单巡检模板和组件，再冻结契约与验收条款。
2. 根据契约组织两条导出轨道，执行 AST 检查、锁区几何对照和实际交互回放。重大变更在隔离分支施工。保留 31 份原始 `template.html`，按 LF 规范化后的 SHA-256 核对冻结基准。
3. 运行 `pnpm verify:template <projectId> --shots-dir <截图目录>` 采集实证。用 `pnpm sign:manifest` 为全部双轨旗舰签发双产物 Witness，或用 `--project <id1,id2>` 指定签发范围。单次运行 `pnpm bench:dual`，以同一运行 ID 采集 31 套旗舰的 Vanilla、React CSR 与预渲染首帧、首交互和适用的 FLIP 数据。集成跑 `pnpm verify:gate` 与 `pnpm verify:gate:mcp`，并按变更范围回归历史门禁。
4. 用 `pnpm workbench` 启动 `4360/4361`，核查控制域健康、项目清单、预览和真实交互。自动化使用动态端口，与常驻会话并存。
5. 从主仓执行 `pnpm bump:version <ver> --sync` 同步全仓版本、内置 Skill 和本机宿主。仅刷新宿主运行 `pnpm sync:integrations`，先比较可用 `--check` 或 `--dry-run`。集成分支的宿主验证使用临时配置路径。
