# 开物 v3.7 终版收口交接与试用说明

> **交接日期**：`2026-12-24`（终版工程收口 · 主干 `master` 统一交付）  
> **诚实状态定性**：**本机全栈工程能力（EU 3.0 原生融合、纯 C++20 原生统一引擎（0 Rust 源码、0 `.rustup` 依赖）与 22 项 MCP、单壳 6 镜头工作台、海报工坊 v2.5、C++20 原生透明桌宠与 WebGL2 离线全息闪卡）已完成实现与隔离实测；F08 商业发布评审所列的外部商业签收项仍原样保留阻断，不虚报商业放行。**

---

### 2026-12-29 · 三套原作与 20 个可复用组件

- [整页作品](http://127.0.0.1:4360/?library=works)纳入 Mo CRM、雕塑金融驾驶舱与毛玻璃导航工作室，保留原始 HTML 和交互。现在可浏览 31 套双轨模板和 3 套 HTML 原作。「整理」只调整当前浏览器与工作台地址下的可见清单。
- [作品组件](http://127.0.0.1:4360/?library=components)按来源分为 7、7、6 个组件，均可独立预览、调参、导出单文件 HTML 或 React 源码。主注册表共 88 个组件，另有 17 个 EU 基线组件、2 套配方。原有 16 种 EU 装配原型不变。数据属性、事件回调与 MCP 用法见[接入说明](skills/kaiwu-workbench/references/work-components.md)。
- 重新构建并启动工作台，重新连接 MCP 后可按原作编号检索。用 `node scripts/v37/verify-whole-works.mjs` 复验原件、整理与还原，用 `node scripts/v37/verify-work-components.mjs` 复验组件交互、参数导出与独立 React 工程运行。两个脚本均可传入本机工作台地址和验收目录。

### 2026-12-28 · 公开源码更新，来料质检 R2

- [设计规范与实样对照](docs/design/开物前端基础设计规范.html#example)内嵌原样例、上一版与 R2。下载后离线打开。每版使用独立的试用数据。重载只还原当前示例。
- [来料质检装配单](skills/kaiwu-workbench/assets/incoming-inspection.eu3.json)保留 14 个单元、12 条关系和 7 批记录。表格工程可选 `eu.work.app` 的 `config.layout = "ledger"`，省略该配置的工程沿用原布局。比例环与 Refract、Haven 共用绘制组件，统计按台账原始记录计算。
- 在完整模式下，`kaiwu_eu_archetypes_list` 的 `layoutPresets` 列出可用布局、装配单与库内参考。更新工程前，先读取原稿修订和内容摘要。更新后用回执里的 `checkedWorkbenchPath` 重开，核对工程及导出文件。详见[装配与回验步骤](skills/kaiwu-workbench/references/eu-first-frontend-sop.md)。
- 构建及复测命令见[源码版说明](README.md)。`pnpm sync:design-example --check` 验证嵌入样例与编译结果一致。工程核验与人工视觉签收分别记录，既有商业发布条件不变。

以下为历史交接记录。

### 2026-12-26 · 前端基础设计规范 v1.0

[打开离线规范与实样对照](docs/design/开物前端基础设计规范.html)。业务应用和创作工作台的操作层遵循「页面只排组件，文字跟着组件走」。去掉常驻介绍与重复提示，保留作品内容、业务数据、锁定原因与操作后果。仓库内 EU 装配 SOP 已补充设计与复核步骤。

原版与精简版质检样例各 14 个单元、12 条关系，均通过装配校验。最终 HTML 已在 Chrome 核对 320 至 1440 的五档宽度，实测筛选、空态、锁定、新建联动、主题与重载。示例仅在内存运行。本次未改产品或已交付作品。后续若实施界面改造，优先处理顶栏工程信息、重复计数与锁定抽屉的技术用语。

用户明确要求后续所有前端设计强制执行。已在 [开物技能入口](skills/kaiwu-workbench/SKILL.md) 前置[技能内规范与八项验收](skills/kaiwu-workbench/references/frontend-design-standard.md)，同步本机 Codex 和 Gemini 已安装副本。两套 Codex 全局规则均要求未点名开物时也加载该规范。其他项目保留原技术栈。此要求由技能与工作指令执行，未新增编译拦截。

## 一、2026-12-24 终版收口工程成果总览

继 `2026-12-13` 首批 87 项进入集成分支、Phase 5–7A 平面与动效演进及 EU 3.0 原版融合基线（`feat/kw37-eu3-unified-uiux`，基点 `67a480d`）之后，本轮终版收口完成以下四条互斥工程线：

### 1. EU 3.0 原生融合、全仓 TS/UIUX 门禁与 6 镜头真机实测（已通过独立复核 PASS）
- **底座与孤岛清零**：唯一 EU 3.0 装配内核（16 封闭原型 + `EU_BASELINE_LIMITS` + `verifyEuAssembly` + `assembly-bridge`）落位 `@kaiwu/core-contracts/eu3`；3×2 冻结皮肤落位单文件自包含 `@kaiwu/theme-engine`；17 枚 `.kwb-*` 基线组件与 `EuAssemblyRenderer` 落位独立子入口 `@kaiwu/registry/eu3-baseline`（零污染既有 68/2/31 计数）；孤立 `baseline-starter/` 已永久拆除并受 `NO_ISOLATED_BASELINE_STARTER` 守卫锁死。
- **收口修复与接线**：
  - `packages/mcp-server/src/server.ts`：在 `kaiwu_scene_motion_render` 中补齐 `pet-dry-run` 动作与 `width / height / clickThrough` 强校验（强制断言 `dryRun === true && mode === 'pet' && windowCreated === false`），保持 Full 22 / Legacy 10 工具计数不变；
  - `scripts/v37/{build-standalone-editorial-html.mjs,render-editorial-gallery.mjs,motion/capture-headrig.mjs,motion/rig-qa-matrix.mjs}`：修复 `../build` 相对路径陷阱，改为稳健 `resolveBuildRoot`，无论在 worktree 或主干合入后运行均准确写入主仓 `build/`；
  - `tests/v37/EDITORIAL/{cpp-mcp-bridge.test.ts,physics-audit.test.ts}`：同步纯 C++20 原生端 + TS 双端 Full 模式工具断言 `19 → 22`（Legacy 锁 `10`）。
- **本机全绿门禁实测（`exit 0`）**：`pnpm build:cpp`、`pnpm test:cpp`、`pnpm typecheck`、`pnpm build`、`pnpm test`、`pnpm check:arch`（断言 0 `rust/`）、`node scripts/check-uiux-guards.mjs`、`node scripts/v37/boundaries/check.mjs`（C++20 模块 `#include` 单向依赖图 + TS 155 文件边界）、`pnpm bump:version --check`（24 锚点一致 `3.6.0`）、`pnpm audit:semantics`（31/31 全 100/100）、`node scripts/v37/contracts/cpp.mjs --verify`、`cpp-mcp-bridge` + `physics-audit` + `holo-card-pet`、`cli.ts eu compile` + `pnpm check:eu-app`（Gate 1/2/3/5 全 PASS）。
- **离线工作室重编与真 Chrome 6 镜头验收**：
  - 重编 `build/开物v3.7-平面与Live2D创作工作室.html`（`19,154,876 B`，SHA-256 `9b655dc054aeda...`）；
  - 真 Chrome（156.0.8078.4）隔离临时数据根 + 动态端口实测 `web / registry / graphic / editorial / motion / govern` 全部 6 镜头：`consoleErrors=0, pageErrors=0, failedRequests=0, httpErrors=0, horizontalOverflowPx=0, headerHeight=48px`，AI 装配工程置顶且 `MessageChannel` 双向握手 46 个 `data-eu-id`。

### 2. 原生引擎全面切换为纯 C++20（0 Rust 源码、0 `.rustup` 依赖）
- 原 12-Crate Rust Workspace（62,712 行）已 100% 原生移植为模块化纯 C++20 引擎（`cpp/src/` 下 13 个分层无环子系统：`base`、`contracts`、`fonts`、`preview`、`kernel`、`compiler`、`knowledge`、`media`、`motion`、`project`、`verifier`、`server`、`cli`），0 第三方库，纯 MSVC `/std:c++20` + Windows SDK 编译；原 `rust/` 目录与历史 `.rs` 测试夹具已彻底移除（主仓 `.rs` = 0、`Cargo.toml` = 0、`Cargo.lock` = 0）；
- `cpp/scripts/build.ps1`（经 `pnpm build:cpp` / `pnpm test:cpp` 调用）一次性编齐 `cpp/bin/kaiwu.exe`（约 `5.67 MB`，体量缩减 75%）及 3 枚运维辅助二进制（`kaiwu-migrate.exe`、`kaiwu-readback.exe`、`kaiwu-recover.exe`）与 6 套原生测试（`test_base` / `test_contracts` / `test_kernel_compiler` / `test_v37_domain` / `test_verifier_server` / `test_cli`）；
- 全量对齐 `kaiwu eu archetypes / verify / compile`、Full 22 / Legacy 10 MCP（含 `pet-dry-run`、16 母版、风格 DNA、单实例 `kaiwu daemon` 共享代理、双域工作台 `4360/4361`、原生 CDP 证伪与 Ed25519 离线验签）及 `31/31` 旗舰 `100/100` 语义健康审计。

### 3. 现代主义套印海报工坊 v2.5（已通过独立复核 PASS）
- 升级 `demos/swiss-overprint-studio/` 与 `studio-server.mjs`（仅监听 `127.0.0.1:4388`）：默认 AI 重绘切换至 **`nano3` + 原生 `2:3` + `--thinking-level medium`**（支持 `low / medium / high`），内置 `nano-pro`（2026-12-22 退役）显式提示；
- 新增 `POST /api/gflow/generate-svg`（调用 `gflow image svg --embed`），在服务端与前端 `DOMParser` 执行双重零信任 XSS 清洗（清除 `<script>`、`<iframe>`、`<foreignObject>`、`<object>`、`<embed>`、SMIL、`on*=`、`javascript:` URI 与 XML `<!ENTITY>`，精准触发 `SVG_XSS_STRIPPED` 等 9 类负测拦截）；支持分层 SVG 侧栏显隐、双击原地改字、洁净 `.svg` 与 `2000×3000` 2K 光栅 PNG 导出；
- 实测全绿：`node --check`、`tsc --noEmit --strict`、`build.mjs`（单文件 `2,917,508 B`，8 张内嵌图，0 外链，SHA-256 `F0C42C1F1322...`）、`vitest` **43/43**、真 Chrome `verify-e2e.mjs`（`127.0.0.1` stub + `file:///` 双入口，0 外链 0 控制台报错，0 积分消耗）。

### 4. C++20 D3D11 原生透明桌宠宿主 + WebGL2 离线全息/SAR 闪卡（已通过独立复核 PASS）
- **C++20 原生引擎（`native/kaiwu-motion-engine`）**：严格保持 `KM_ABI_VERSION = 1` 零破坏，新增 Win32 分层置顶无焦点透明桌宠宿主 `kaiwu_motion.exe pet`（DirectComposition 预乘 Alpha、`--width`/`--height`、`--click-through`、`--dry-run`），与桌面壁纸互不污染；
  - 实测：`build.ps1` → `0`，`engine_tests.exe` → `0`（RX 6800 XT 硬件帧 `1.13ms`，`directComposition=true`，7 类负测全通），`kaiwu_motion.exe pet --project assets/v37/editorial/scene-motion/cherry-kiss-project.json --dry-run` → `0`（`windowCreated:false, wallpaperTouched:false`）。
- **WebGL2 离线全息闪卡（`@kaiwu/live2d-runtime`）**：新增 `3.7.6-holocard` Schema、4 种箔膜预设（`prism-rainbow` / `gold-etch` / `cyber-scan` / `matte-museum`）、WebGL2 硬件着色器 + Canvas 2D 降级、严格 CSP 零外链单文件 HTML 导出与 `.sarcard.json` 无损往返；
  - 实测：`holo-card-pet.test.ts` **13/13**、关联回归 **56/56**、真 Chrome `file:///` 实拍验证 4 种箔膜像素差异及全部外链/XSS/原型污染负测拦截。

---

## 二、本机 `build/` 直接试用入口

> `build/` 目录被 `.gitignore` 忽略，仅供本机直接试用，不随 Git 分发。运行合成样例，请勿放客户资料；终端核准码与运行信任根仅留本机。

### A. 2026-12-24 终版工程直接试用入口

| 入口 | 操作方式 | 说明与同步状态 |
| --- | --- | --- |
| **单壳 6 镜头统一工作台** | `pnpm workbench` 或 [`build/一键打开-EU3统一工作台.cmd`](build/一键打开-EU3统一工作台.cmd) | 启动控制域 `http://127.0.0.1:4360` 与预览沙箱 `4361`；一键启动器已统一切指主仓 `%~dp0..` 与 `%~dp0..\cpp\bin\kaiwu.exe` |
| **平面与 Live2D 离线工作室** | 双击 [`build/开物v3.7-平面与Live2D创作工作室.html`](build/开物v3.7-平面与Live2D创作工作室.html) | 2026-12-24 已重编（`19,154,876 B`），断网零后端即开，内置 16 母版、风格 DNA 与 WebGL2 舞台 |
| **现代主义套印海报工坊 v2.5** | 双击 [`build/开物-现代主义套印海报工坊.html`](build/开物-现代主义套印海报工坊.html) 或 [`build/启动-现代主义海报工坊(含AI重绘).cmd`](build/启动-现代主义海报工坊(含AI重绘).cmd) | v2.5 最新产物（`2,917,508 B`，含 `nano3` / `2:3` / 分层 SVG 与双重 XSS 清洗）已同步至主仓 `build/` |
| **C++20 动效与透明桌宠引擎** | `native/kaiwu-motion-engine/bin/kaiwu_motion.exe` | 支持 `inspect` / `audit-sheet` / `headrig-audit-sheet` / `wallpaper --dry-run` / `pet --dry-run` 等本地无头与桌面模式 |

### B. 历史封存评审试用入口（`2026-12-13` · `Review-94e97e1` 完整保留）

已从原始封存包另复制一份到本机 [试用目录](build/Kaiwu-v3.7-Review-94e97e1)，启动前已核对 579 个文件的 SHA-256。使用 Node.js 24 和本机浏览器，一次打开一个入口。保留终端用于核准，关闭时按 Ctrl+C。

| 入口 | 操作 | 交付物 |
| --- | --- | --- |
| [台灯展](build/Kaiwu-v3.7-Review-94e97e1/Open-Lamp.cmd) | 点击“读取快照”，打开 `c08-lamp r7`，改标题、日期或装饰条 | [PNG](build/Kaiwu-v3.7-Review-94e97e1/outputs/Lamp/开物-c08-lamp-r7-poster.png) · [工程包](build/Kaiwu-v3.7-Review-94e97e1/outputs/Lamp/开物-c08-lamp-r7.kw37.zip) |
| [多渠道原稿](build/Kaiwu-v3.7-Review-94e97e1/Open-Channels.cmd) | 选择“标准图形工程”，载入 `std-test r3`，练习七版日期联动 | [原稿](build/Kaiwu-v3.7-Review-94e97e1/outputs/Channels/开物-std-test-r3.kw37.zip) |
| [多渠道改稿](build/Kaiwu-v3.7-Review-94e97e1/Open-Edited.cmd) | 打开 `std-test r9`，核对横、方、竖三版换图。`cover` 保留旧稿 | [横版](build/Kaiwu-v3.7-Review-94e97e1/outputs/Channels/开物-std-test-r9-wide.png) · [动效](build/Kaiwu-v3.7-Review-94e97e1/outputs/Channels/开物-std-test-r9-wide-motion.html) |
| [知识与错题本](build/Kaiwu-v3.7-Review-94e97e1/Open-Notebook.cmd) | 点击“读取快照”，查看 `kbwire-demo r4` 的复测记录。缺少独立签批时不能关单 | [试用说明](build/Kaiwu-v3.7-Review-94e97e1/使用说明.txt) · [设计师手册](docs/v37/handbook/README.md) |

标准工程需本机有使用权的 `simhei.ttf`。两份同名工程的数据目录独立。跨目录接手需在停机后保留对应数据与授权，工程 ZIP 本身不授予权限。[合成视频样片](build/Kaiwu-v3.7-Review-94e97e1/outputs/Movie/web/movie.webm) 使用纯音和静态角色。[审阅 PDF](build/Kaiwu-v3.7-Review-94e97e1/outputs/Review/normal.pdf) 仅供查看。

---

## 三、历史版本基线与核证背景（原样保留）

- **早期 87 项集成基线（`2026-12-13`）**：原集成工作区提交 `c6d98ecc5cffb43407df015a1b8b3bebf4b6ae0d`（基点 `ed29eb2`，Orca Run `run_f30f066d9e87` / `ctx_2c51716c5269`）；从 [13 项施工指令](docs/specs/changes/kaiwu-v37/RESUME_13.md) 到 [最新进度](docs/v37/status/matrix.md) 的 13 对原提交与合入均已核对。
- **历史试用构建（`TRIAL.md`）**：[试用构建](docs/v37/status/TRIAL.md) 为 `94e97e1d5a3f1bd183bdf3e1d588d7b2104917e2`，原始包保留于 `D:\kw37-build\ctrl-resume-ed29eb2\Review-94e97e1d`。在集成分支复跑 F08 的 12 项单测和只读试用包核验均退出 0，核对 87 个任务、119 条关联、41 项判据、579 个文件和 17 段录像；四个启动器 `--check` 均退出 0；Chrome 159 重开灯展 r7 PNG 与交付件逐字节一致；独立解码 WebM 得到 60 个 VP9 视频帧、96,000 个音频采样和 2 条字幕。
- **评审后补测（`F08/integrated.json`）**：[评审后补测](docs/v37/evidence/F08/integrated.json) 使用同一程序和前端核对两轮各 60 件（均为本机且未计费，120 份 SVG 可解析且字节数及摘要一致）；200 层样本十次热重开中位数 `581.14 ms`，两次导出摘要一致；K10 四项隔离撤回检查和一项本机限制检查通过。
- **F08 冻结评审约束**：[F08 冻结评审](docs/v37/release-matrix/README.md) 核对历史决定，`--require-release` 退出 2；[41 条逐项判据](docs/v37/release-matrix/cases.md) 的 `V07` 记录早于上述补测。全部本机工程补测均只作为工程证据留档，**不改变 F08 商业评审决定，也不代表真实在途撤回或商业生产验收**。

---

## 四、F08 外部商业签收阻断项（原样诚实保留，未商业放行）

以下外部商业与历史基线阻断项在本轮工程收口中**未被跳过、未被伪造、未被代签**，八类能力商业发布决定维持阻断，待外部条件齐备后另行重审：

1. **旧版历史基线回归（`V09` & `verify:gate:mcp` 外部旧仓依赖）**：
   - [旧版回归](docs/v37/evidence/F05/README.md) 原门禁 3/19，62 件已重开但旧摘要匹配 0/62；
   - 宿主机当前缺失外部只读历史基线 `D:\orca库\开物v3.5\开物v3.5`（commit `bfc3736d...`）及 `D:\gemini库\开物v3.2代码审查\Scrolltide3DComponents.tsx`，致使 `pnpm verify:gate:mcp` 在 `tests/v36-legacy-evidence.ts:70` 处报 `exit 1`（严守红线未伪造旧基线；MCP 22/10 协议本身已由 `packages/mcp-server` 23/23 及 `cpp-mcp-bridge`/`physics-audit` 16/16 独立证伪覆盖）；另保留默认限时稳定性待核记录。
2. **商业授权、实付账单与真实业务双人盲测**：
   - 真实视听采集与实付云端/商业生图仍需授权输入、正式账号、预算及独立付费账单（实付回执为 0）；
   - 知识失效与在途撤回的真实业务复核、独立复现、双人盲测及 30 天随访仍缺真实业务证据，须继续保留审批边界与待验状态。
3. **Live2D 实模签收、实体印刷签样与异机接手**：
   - Live2D 六项实模双机实播签收（`L12`）仍为 **0 / 6**，缺获准角色、真实配音与声画、商业 SDK/渠道授权、真实编辑器再导出与双机实播；
   - 仍缺授权商业项目、第二位设计师异机断网接手、实体印刷打样与内容/设计/交付/印刷四项具名日期（`V10` 预检退出 2，禁止直接用于印刷生产）及生产授权。详见 [分项阻断依据](docs/v37/release-matrix/README.md)。
