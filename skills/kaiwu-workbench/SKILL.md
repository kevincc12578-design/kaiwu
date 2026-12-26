---
name: kaiwu-workbench
description: >-
  所有前端设计、实现、改版和界面评审必须使用本技能的《开物前端基础设计规范》，包括未点名开物的网页、应用、移动端、单文件 HTML、组件与交互。非开物项目沿用原技术栈。
  开物 v3.7 EU-First 全栈前端装配底座、平面与风格 DNA、现代主义套印海报工坊 v2.5、动态壁纸与原生桌宠/全息闪卡工坊。
  内置唯一 EU 3.0 装配内核（16 枚封闭原型 × 3×2 冻结皮肤 × 17 枚 .kwb-* 基线组件）、双轨编译器、kaiwu eu CLI 与完整 22 项 kaiwu-mcp（含 kaiwu_eu_archetypes_list / kaiwu_eu_assembly_verify / kaiwu_eu_assembly_compile 及 kaiwu_scene_motion_render 的 pet-dry-run），
  零手写 TSX/CSS 直出独立 React 工程、离线单文件 HTML 并自动入库 4360/4361 单壳六镜头工作台验收；
  同步支持 16 套平面多图层母版、风格 DNA 再创造、套印海报工坊 v2.5（nano3 / 原生 2:3 / gflow image svg 分层矢量与双重 XSS 清洗）、分层 PSD、C++20 D3D11 壁纸与透明桌宠 kaiwu_motion.exe pet、WebGL2 离线全息闪卡 .sarcard.json、本机 gflow 主体生图与去背，
  并兼容 v3.6 空间与网页 31 套双轨旗舰、68 枚组件、WebGL2、Motion Craft 与 Exact-Glyph-Rect。
  用户要求用开物或 Kaiwu 开发后台应用/工作台、拆解实案、复刻海报、重构网页、开发空间叙事、调试微交互、制作动态壁纸/透明桌宠/全息闪卡、调用 kaiwu-mcp 或回检工作台时使用。
---
<!-- kaiwu-version: 3.6.0 -->

# 开物 v3.7 EU-First 前端施工底座、平面与动效工坊及 v3.6 空间旗舰

## 所有前端设计强制执行《开物前端基础设计规范 v1.0》

凡新建、修改、生成或评审面向用户的页面、组件、文案与交互，**设计前先读并执行 [前端基础设计规范](references/frontend-design-standard.md)，交付前逐项复核其中 8 项检查**。网页、应用、移动端、工作台、可交互 HTML、模板、原型和局部修改都适用。分派前端工作时传递同一规范和保留项。

- **页面只排组件，文字跟着组件走。** 先定用户任务、对象、主动作和结果区。每处常驻界面文字必须有明确的组件归属和用途。禁止游离说明、重复指引、技术宣传和为填满版面而添加的文案。组件内部也做删除测试。
- 保留作品正文、用户原文、业务事实、单位、必要风险、无障碍信息及原有操作。低频帮助按需展开，锁定理由与操作后果在行动前可见。
- 在最终界面检查实际渲染与操作。违反规范须在本次授权范围内修正并复测。评审任务报告问题，缺证或范围外问题标明待验或未通过，不能仅凭编译成功或截图可见判定合格。

**仅使用通用设计规范的项目到此转回原工作流。** 非开物项目沿用其已有框架、主题、组件库和构建方式。以下开物工具链仅用于开物项目或明确要求开物制作的任务。纯素材、作品内容和非界面任务按对应媒介流程处理。

## 选择创作方式（开物项目按媒介分流）

- **后台应用 / 工作台 / 管理中台 / 数据看板 / 表单审批（`APP_WORKBENCH` · AI 首选强制通道）**：**必须走 EU-First 声明式装配闭环**，详见 [EU-First 前端施工与演化 SOP](references/eu-first-frontend-sop.md)。严禁手写裸页面壳、新建孤立 starter 目录或硬编码色值/CSS；必须顺序执行 `kaiwu_eu_archetypes_list` → 纯 JSON `*.eu3.json` → `kaiwu_eu_assembly_verify`（归因收敛 `⊥_D / ⊥_A / H_cut / H_bind`）→ `kaiwu_eu_assembly_compile`（双轨输出 0 `@kaiwu/*` 独立 React 源码包 + 离线单文件 HTML + `@kaiwu/verifier` 真机证伪 + 原子写入 `<dataDir>/eu-assemblies/` 供 `http://127.0.0.1:4360` 单壳 6 镜头工作台与 `4361` 沙箱直开签收）。命令行等价入口：`kaiwu eu archetypes` / `kaiwu eu verify --file <doc>` / `kaiwu eu compile --file <doc>`。

- **现代主义套印海报工坊 v2.5（`demos/swiss-overprint-studio/`）**：支持零外链 `file:///` 纯离线与本机 `http://127.0.0.1:4388`（`node demos/swiss-overprint-studio/studio-server.mjs`）双态。AI 重绘默认走本机 `gflow` 的 **`nano3` + 原生 `2:3` + `--thinking-level medium`**（可选 `low / medium / high`，保留 `nano-pro` 2026-12-22 退役提醒）；支持 `gflow image svg`（`POST /api/gflow/generate-svg`）直出分层矢量海报，经服务端与前端 `DOMParser` 双重零信任 XSS 清洗（触发 `SVG_XSS_STRIPPED` 告警）后支持侧栏图层显隐、双击原地改字、洁净 `.svg` 与 `2000×3000` 2K 光栅 PNG 导出。离线重编运行 `node demos/swiss-overprint-studio/build.mjs`。

- **HeadRig 2.5D 转头与真实拆层**：转头、NB3 四轮拆层贴图、AIUEO 与 4×3 Rig QA 验收见 [NB3 颅面操作与 Rig QA](references/live2d-nb3-skull-sop.md)；陌生图自动绑定、角色换肤、双端质检、摄像头拒权与视频复验见 [再次生成操作与盲测](references/regen.md)。

- **动态插画 · 壁纸工坊与 C++20 原生透明桌宠**：默认载入 CHERRY KISS 原画、深度、遮罩、眨眼、嘴型与四层 Eye Kit 共九张 PNG。视差预览支持纯本地摄像头、Center 校准、眼球追随、二阶物理惯性和 4×3 质检表。16 套母版可一键「转动态壁纸」。按 [壁纸操作与回验](references/editorial-poster-sop.md#scene-motion) 使用 Banana Pro 深度图、四通道遮罩画笔、操控点和 C++20 D3D11 引擎（`native/kaiwu-motion-engine/bin/kaiwu_motion.exe`）。
  - **原生透明桌宠宿主（`kaiwu_motion.exe pet`）**：Win32 分层置顶无焦点窗口 + DirectComposition 预乘 Alpha，支持 `--project <json> [--width 480] [--height 640] [--click-through] [--dry-run] [--force-warp]`，绝不触碰桌面壁纸；MCP 侧通过 `kaiwu_scene_motion_render` 的 `action: "pet-dry-run"` 执行零建窗安全探针。

- **WebGL2 离线全息 / SAR 闪卡（`@kaiwu/live2d-runtime` · `.sarcard.json`）**：Schema `3.7.6-holocard`，支持 `prism-rainbow` / `gold-etch` / `cyber-scan` / `matte-museum` 4 种箔膜预设、6 类景深图层角色、WebGL2 硬件全息着色器 + Canvas 2D 降级、鼠标/触控视差倾斜、严格 CSP 零外链单文件 HTML 导出与 `.sarcard.json` 无损序列化/解析（拦截外链、SVG XSS、路径穿越与原型污染键）。

- **Live2D 动效舞台**：支持拖入多层 `.psd` 和 PNG、JPEG、WebP 单图。需要云端拆层时按 [CLI 操作](references/cli-and-rules.md#see-through) 核对授权、GPU 与输出目录。L4、A100 保留并报告，T4 由任务在 finally 停机。离线创作无需云端。按 [舞台验收](references/editorial-poster-sop.md#webgl2) 复核实际后端、图层与视频。

- **离线工作室与风格 DNA 再创造**：离线工作室采用 `3.7.2` 文档，内置舟式美学 4 套、概念拼贴 11 套和 Live2D 1 套（共 16 套），可直接在画布选择、移动和调整图层，导出工程 JSON 与离线动态 HTML。风格再创造可在工作室上传本地授权参考图，或调用 `kaiwu_style_analyze` 与 `kaiwu_style_create`；参考原片不随工程发布。`3.7.0` 固定槽位示例保留用于兼容既有海报。

- **完整 `kaiwu-mcp` 共 22 项工具**（Full 22 / Legacy 10），含 3 枚 EU-First 装配工具与支持 `pet-dry-run` / `wallpaper-dry-run` 的 `kaiwu_scene_motion_render`。

## 开物正统开发路线

1. **顶级实案 EU 拆骨。** 记录授权范围、画幅与参照图。按画布、景深、主体拆成 L0–L2，量出主轴、主体包围框、文字基线和遮挡关系。网站与空间任务转到下文的双轨流程。
2. **从实案提取通解原语。** 调 `kaiwu_editorial_list({})`，先看 `primitiveCatalog` 和各母版 `euNodes`。选时钟与竖排用 `ark-chronos`，碎裂音乐拼贴用 `kinetic-collage`，同姿态表情切换用 `anime-duality`。
3. **母版参数化复刻。** 先用内置透明主体跑通 `kaiwu_editorial_render({"templateId":"ark-chronos","outDir":"proof/ark-01"})`。新主体可用已授权本地图，或经许可由本机 gflow 生成原创素材再去背。只替换素材引用，保留锁区。
4. **换料泛化。** 另选输出目录，同时换图、文案、色板与画幅。按 [平面海报 SOP](references/editorial-poster-sop.md) 做三图对照。核对 `audit`、重开文件并实际切换极性与双态。
5. **工作台调参导出。** 启动集成版 `kaiwu workbench`，打开控制域 `http://127.0.0.1:4360/?editorial=ark-chronos`。参数值可换成另两个 ID，也可从顶栏「平面母版」进入。按返回的 `spec` 复设参数、检查预览并导出。路由只选择母版，保留最终参数和主体文件以便复现。
6. **主体透明防膏药门禁。** 对换入的 PNG 数据 URI 调用 `autoMattePngDataUri`，再用 `auditEditorialAssetAlpha` 检查成品主体。双态逐张检查，任一 `ok !== true` 即停止交付。
7. **单文件离线 HTML 工作室直出。** 在仓库根运行 `pnpm build:editorial-html`。脚本自动定位主仓 `build/` 目录并产出「开物v3.7-平面与Live2D创作工作室.html」，断网双击即开，零后端零端口。用「导出离线动态 HTML」另存成品展示页。

平面编译全程可离线。生成新素材另需 gflow 授权。仓库版本锚点保留 `3.6.0`，分层平面文档为 `3.7.2`，旧版平面规格以 `schemaVersion: "3.7.0"` 为准。

## 仓库定位

| 版本 | 路径 | 端口与用途 |
| --- | --- | --- |
| **开物 v3.7** | 当前检出的仓库根目录 | 控制域 `4360`，预览沙箱 `4361`（海报工坊本地桥接 `4388`）。平面素材在 `assets/v37/editorial/`，C++20 引擎在 `native/kaiwu-motion-engine/`。 |
| **开物 v3.6 双轨基线** | 当前仓库的 `apps/workbench/templates/v34/` | 六域 `uiux` / `web` / `3d` / `kit` / `visual` / `motion` 共 24 条规则。原生 CDP 驱动隔离 Chromium 取证，在写域外签发 Ed25519 Witness。 |
| **开物 v3.5（只读历史仓）** | `D:\orca库\开物v3.5\开物v3.5` | 历史控制域 `4350`，预览 `4351`。用于历史实现与实拍对照，严禁修改。 |
| **开物 v3.4 / v3.3（只读参考仓）** | `D:\gemini库\开物v3.3` | 历史工作台 `4340`。用于参考解析器、静图、录屏和历史案例，严禁修改。 |

内置清单 `apps/workbench/templates/v34/manifest.json` 的 31 / 31 套模板均为 `v36-dual` 双轨全语义旗舰，`HTML-only` 模板数为 0。首席旗舰为 `v34-defined-aurora`。每套从同一份 EU 契约生成可移植 React 源码和离线单文件 HTML。注册表主入口的 68 枚活体组件中有 31 枚自包含壳层与 18 枚 Motion Craft 复合微交互原语；独立子入口 `@kaiwu/registry/eu3-baseline` 收编 17 枚 `.kwb-*` EU-First 基线组件。单文件自包含 `@kaiwu/theme-engine`（3×2 冻结皮肤）和 `@kaiwu/layout-engine` 提供主题、物理弹簧与可中断反缩放 FLIP 布局能力，v3.6 兼容模式严格保留 10 项 Stdio 工具。

- 原有五套双轨旗舰为 `flagship-veltrix-revenue`、`flagship-talmo-studio`、`flagship-edith-monitor`、`flagship-quadrupole-field`、`flagship-kinetic-loaders-18`。后三套壳层为 `@kaiwu/edith-swarm-monitor`、`@kaiwu/quadrupole-field-stage`、`@kaiwu/kinetic-loaders-gallery`。
- Batch 2 将 `v34-code-xr`、`v34-haven-admin`、`v34-refract-crm` 升格为双轨旗舰。壳层 `@kaiwu/code-xr-workspace`、`@kaiwu/haven-admin-workspace`、`@kaiwu/refract-crm-workspace` 共享 `@kaiwu/refractive-glass-dock`，分别绑定 8、9、9 个独立 L4 侧栏路由。
- Phase A 的 `v34-defined-aurora` 和 `flagship-spatial-editorial` 使用 WebGL2 与可见 SVG 降级，各验 18 条规则。Aurora 使用 `flagship_strict_v36`。`flagship-atelier-os` 和 `flagship-kinetix-studio` 各含 6 个 L4 路由，各验 12 条规则。`flagship-scrolltide-3d` 提供 6 个触感舞台，`v34-ui-moments-36` 提供 36 个微交互标本，两者各验 14 条规则。
- Phase B 的 Linear、Screen Studio、Family、Poolsuite、Axiom、Resend、Raycast、Nothing 和 Rauno 均为 `APP_WORKBENCH`。每套启用 `uiux` 与 `visual` 两域，核验 12 条规则，包含 20 个 CSS Token。前四套的侧栏图标各绑定独立 L4 路由。
- Phase C 的 Amie、WeekSync、Daylight 和 FluxBeam 属于 `APP_WORKBENCH`，各验 12 条规则。KNOB、NoGood、Data Charts 和 Live Activities 属于 `NARRATIVE_SITE`，启用 `uiux`、`web`、`visual` 三域，各验 14 条规则。八套各含 20 个 CSS Token。

空间流体、WebGL 舞台与动效按 [空间旗舰 SOP](references/spatial-flagship-sop.md) 执行；SaaS 微交互手感、物理弹簧曲线与 `M-01..M-04` 门禁按 [Motion Craft SOP](references/motion-craft-sop.md) 执行。

规则、工具字段、组件 ID、海报工坊 v2.5 / 桌宠 / 闪卡与只读旧仓案例见 [CLI 与规则速查](references/cli-and-rules.md)。

## 纯 C++20 原生引擎（13 模块、0 Rust）与 `kaiwu eu` CLI

工作台与 MCP 使用同一个纯 C++20 原生总装二进制 `cpp/bin/kaiwu.exe`（0 Rust 源码、0 `.rustup`/Cargo 依赖、0 第三方库；同步产出 `kaiwu-migrate.exe`、`kaiwu-readback.exe`、`kaiwu-recover.exe` 三枚运维辅助工具）。`kaiwu mcp` 默认将同配置会话经轻量 Stdio 代理多路复用到一个共享的 `kaiwu daemon`，消除多会话重复启动 Node/tsx/esbuild 带来的虚拟内存膨胀。证伪器通过原生 CDP 驱动隔离 Chromium，采集 DOM、布局、交互回放和截图。

用 `pnpm build` 构建前端，`pnpm build:cpp` 生成原生 C++20 二进制，再用 `pnpm workbench` 启动工作台。原生 6 套测试用 `pnpm test:cpp`，31 套旗舰语义审计用 `kaiwu audit-semantics`，EU-First 命令行用 `kaiwu eu archetypes` / `kaiwu eu verify --file <doc>` / `kaiwu eu compile --file <doc> --target dual --out <dir> --register --verify`。直接执行子命令时使用仓库内二进制路径，或将 `cpp/bin` 加入 PATH。

## v3.6 双轨工程铁律

1. **先建契约树后写视觉。** `EUContractGraph` 保持 L0–L5 逐级连续、单父无环与单节点出度 `≤ 7`。七区段 Atom 保持节点索引与 `usedBy` 双向等价，交互与回放用横向因果边表达。沿用历史 HTML 的 `<!-- KAIWU_V35_BRIDGE_SCRIPT -->` 桥接锚点。`pnpm check:arch` 覆盖纯 C++20 13 模块与静态资产（并断言 0 `rust/`）、68/2/31 注册表计数、31 套模板 EU 展示名 `0` 裸 `eu_L*_` ID 与全部 UI/UX EU 守卫。
2. **局部 CSS 和可回滚的锁区保护。** 固定五层 `@layer reset, tokens, base-layout, patch-eu, locked-eu-guard`。为开放 EU 提交 `stylePatches`，由 AST 审计生成 `@scope ([data-eu-id="…"]) to ([data-eu-mutable="LOCKED"])`。用 1440 / 768 / 390 三断点真机对比锁区几何，有漂移即拒绝落盘。三轮失败或连续两轮同签名触发熔断并保留最后通过的修订。
3. **复用独立引擎。** 主题、布局、组件参数、预算级别进入契约或 registry 元数据。两条导出轨道复用同一份语义与行为声明。编译器及引擎内禁止按旗舰 ID 开特判。
4. **一画布一 WebGL2 Context。** Stage 0 `shader_single_pass` 用全屏大三角形和透明视窗，Stage 1 `instanced_mesh` 合批实例化网格。按 `spatialBudgetsByTier` 验证预算、代理投影、隐藏停绘和资源回收。Context 丢失或 Low GPU 时在 `<20ms` 切换 SVG，减弱动效时定格逐像素画面。
5. **数字滚轮保持 Exact-Glyph-Rect。** 用 `document.createRange()` 实测字盒，保留 inline 字距与基线，用共享 `rAF` 和 2D `translateY` 动画，落定四轴误差 `<= 0.05px`。禁止固定 `em` 槽宽、下沉基线或 `translate3d` 合成层。
6. **产物零外网、零位图贴皮、零禁用文案。** 内联字体与矢量画面，使用真实 DOM 和可交互控件。发布前查无 `lorem ipsum`、`placeholder`、`仅供演示`、`示例数据`、`todo`、`mock` 等面向用户的占位文案。
7. **诚实证伪并实拍审图。** 隔离验证记录真实观察，使用 Ed25519 Witness 将契约、产物和观测哈希绑定并离线验签。逐张查看桌面默认、实际交互、替代主题、768 平板和 390 移动五态 PNG。空间项目另审 Low GPU 降级。视觉签收绑定已验产物与视觉契约，走 Tier 0 重裁。
8. **微交互手感与 Motion Craft Gate（`M-01 ~ M-04`）。** 严禁编写 `transition: all` 或对 `width`/`height`/`top`/`left`/`margin`/`padding` 做过渡动画，动画属性限定在 `transform`/`opacity`/`filter`/`clip-path`/`background-color`/`color`/`border-color` 等合成友好属性。优先使用 `@kaiwu/layout-engine` 的真物理阻尼弹簧（`stepSpring` / `generateSpringLinearEasing` / `playInterruptibleFlipFromRects`）与 `@kaiwu/registry` 共享 Hooks（`useSpringValue` / `useSpringCss`），确保连续快点可中断无跳变。状态变化优先原地变形（固定锚槽 + blur-dissolve），严禁按钮变宽挤动相邻 EU（`maxNeighborJitterPx <= 1px`）；高频 SaaS 交互优先复用 18 枚 Motion Craft 活体原语，并在新建交互密集项目启用 `'motion'` 域由真机证伪把关。

## `kaiwu-mcp` 完整模式 22 工具速查

用 `tools/list` 确认能力。v3.6 兼容模式（`KAIWU_MCP_TOOL_NAMES` / `--legacy` / `KAIWU_LEGACY_MCP=1` / 原生空库默认）严格保留核心 10 项。启动前设置 `KAIWU_V37_MCP=1` 或使用完整运行时，纯 C++20 原生端与 TS 双端均发现全部 **22 项**（含 3 枚 EU-First 装配工具与支持 `pet-dry-run` 的 `kaiwu_scene_motion_render`），详情见 [EU-First 前端施工 SOP](references/eu-first-frontend-sop.md) 与 [CLI 与规则速查](references/cli-and-rules.md#6-v37-full-22-项-mcp-扩展工具与参数速查)。

| 工具 | 入口与结果 |
| --- | --- |
| `kaiwu_eu_archetypes_list` | 查询 16 枚封闭 EU 3.0 原型池、`EU_BASELINE_LIMITS` 容量上限、3×2 冻结皮肤目录、5 类工程边与 7 类边绑定（EU-First 第 1 步必调）。 |
| `kaiwu_eu_assembly_verify` | 对内联 JSON 或 `assemblyPath` 运行唯一内核 `verifyEuAssembly` + `projectAssemblyToEu3`，返回精确 `⊥_D / ⊥_A / H_cut / H_bind` 归因与修复建议。 |
| `kaiwu_eu_assembly_compile` | 先验短路（不通过返回 `EU_ASSEMBLY_REJECTED` 且 0 文件落盘），通过后双轨编译 0 `@kaiwu/*` React 工程与离线单文件 HTML，支持 `runVerify` 真机证伪与 `registerInWorkbench` 原子入库工作台。 |
| `kaiwu_registry_search` | 按类别、空间级别或关键词查 68 枚既有组件和 2 套 Recipe。 |
| `kaiwu_templates_list` | 按格式、档次、主分支或关键词查 31 套单源模板。 |
| `kaiwu_project_inspect` | 用 `projectId` 读取当前修订、锁区、最新 Witness、验签、权限与能力。 |
| `kaiwu_contract_lift` | 用 `manifest` 与 `draftContract` 获取提升后的契约、覆盖率、激活规则与未满足义务。 |
| `kaiwu_contract_patch` | 以 `expectedBaseRevision` 提交局部变更及 `stylePatches`，返回变更账本和可用的锁区验证证据。 |
| `kaiwu_artifact_export` | 按项目或组件导出 `react-source` 或 `single-file-html`，可选渲染与字体模式。 |
| `kaiwu_verify_run` | 以项目或本地产物目录隔离证伪，设 `shotsDir` 导出五态实拍。 |
| `kaiwu_witness_verify` | 按 `bundlePath` 或内联 Witness 与契约离线验签。 |
| `kaiwu_assumptions_manage` | 以 `expectedRevision` 签认、全签或重置显式假设，可重用已验观测做 Tier 0 重裁。 |
| `kaiwu_visual_review_signoff` | 提交审图人、决定、已查看截图，绑定最新已验 Witness 后重裁。 |
| `kaiwu_media_analyze` | 以项目、基线修订、请求号与素材载荷引用提出分析任务。 |
| `kaiwu_image_generate` | 提交待审核的主体生成请求。查询回执后再判断是否已派发。 |
| `kaiwu_job_inspect` | 用 `projectId` 和 `jobId` 核对作业状态、用量和输出哈希。 |
| `kaiwu_style_analyze` | 从本地 PNG 提取 12 维风格基因、构图、纹理和 Top-3 母版。 |
| `kaiwu_live2d_decompose` | 用授权 PNG 做 Colab See-Through 拆层或 `action: "nb3-split"` 四轮拆层，先以 `dryRun: true` 核对计划。将返回的 PSD 拖入 WebGL2 舞台。 |
| `kaiwu_style_create` | 用参考 PNG 或风格基因、主体与文案生成离线分层作品（`doc.json`、`poster.svg`、`poster.html`）。 |
| `kaiwu_editorial_list` | 按可选 `templateId` / `includePacks` 查母版、12 枚原语、支持画幅、默认素材和锁区。 |
| `kaiwu_editorial_render` | 按母版、文案、主体路径和参数离线编译，返回规格、锁区审计、哈希和文件路径或内联内容。 |
| `kaiwu_scene_motion_render` | 驱动 C++20 引擎与动效脚本执行 `inspect` / `render-frames` / `render-video` / `audit-sheet` / `gen-depth` / `auto-generate` / `headrig-generate` / `headrig-audit` / `nb3-split` / `wallpaper-dry-run` / `pet-dry-run`（桌面壁纸与透明桌宠仅支持离线 dry-run 探针，`pet-dry-run` 支持 `width`、`height`、`clickThrough` 且断言零建窗）。 |

## v3.6 网页和空间旗舰标准执行流

1. 有原站、参考图或录屏时先做测绘。采集 1440 / 768 / 390 断点、关键分段和可交互状态，记录 DOM、几何、色带与证据来源。先用清单巡检模板和组件，再冻结契约与验收条款。
2. 根据契约组织两条导出轨道，执行 AST 检查、锁区几何对照和实际交互回放。重大变更在隔离分支施工。保留 31 份原始 `template.html`，按 LF 规范化后的 SHA-256 核对冻结基准。
3. 运行 `pnpm verify:template <projectId> --shots-dir <截图目录>` 采集实证。用 `pnpm sign:manifest` 为全部双轨旗舰签发双产物 Witness，或用 `--project <id1,id2>` 指定签发范围。单次运行 `pnpm bench:dual`，以同一运行 ID 采集 31 套旗舰的 Vanilla、React CSR 与预渲染首帧、首交互和适用的 FLIP 数据。集成跑 `pnpm verify:gate` 与 `pnpm verify:gate:mcp`，并按变更范围回归历史门禁。
4. 用 `pnpm workbench` 启动 `4360/4361`，核查控制域健康、项目清单、预览和真实交互。自动化使用动态端口，与常驻会话并存。
5. 版本与集成检查先运行 `pnpm bump:version --check` 和 `pnpm sync:integrations --dry-run`。只在用户授权后改动宿主配置。
