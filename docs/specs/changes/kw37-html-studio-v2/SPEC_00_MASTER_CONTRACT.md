# 开物 v3.7 · 主体智能去背 + 双击即开单文件 HTML 工作室 + CLI 防闪退修复总契约（`kw37-html-studio-v2`）

Status: Done · Verified · 2026-12-13 · 合入 `kevincc/ctrl-kw37 @ 24bde9b`（自动去背 100% 透明边 + 双击单文件 HTML 工作室 198ms + CLI 无参防闪退）

## 1. 问题复盘与核心目标

针对用户实机验收发现的两大阻塞问题与战略交付形态调整，一次性彻底根治：

1. **根治「换图泛化创作失败」（`01_ark_chronos_generalized` 贴灰白方框膏药）**：
   - 失败根因：① `industrial-hero.png`（440×330 8-bit RGB 无透明通道）直接裸贴进 `ark-chronos` 透明主体区，无去背处理；② `auditEditorialSpec` 未检测主体图透明通道，把带实心底板的失败图判为 `audit.ok: true`；③ 泛化文案漏改 `stampCode`/`microNote` 且顶底标尺坐标硬编码，导致工业减速器出现“天空羽毛”穿帮；④ `ark-chronos` 星盘 `+000°`/`+180°` 角度标尺与左右竖排宋体/竖排副标重叠。
   - 目标：在 `@kaiwu/graphic-engine/editorial` 与 Rust CLI/MCP 中内置**零外网、纯算法确定性自动去背抠图（Auto-Matting）+ 边缘去白边（Decontamination）+ 自动紧裁 + 透明通道质检门禁**；根治星盘文字碰撞；修复全部穿帮文案并重拍高清泛化图。
2. **根治「开不开开物」**：
   - 失败根因：① `kaiwu.exe` 无参双击直接退出 `2` 黑框闪退；② 主仓与旧 Showcase 包未含平面母版，且 `4360` 端口无常驻服务；③ 启动链过度依赖本地终端/Node/双端口服务。
   - 目标：修复 `kaiwu.exe` 无参双击行为（自动启动工作台、端口占用自动回退随机空闲端口、自动打开浏览器直达 `/?editorial=ark-chronos`，启动失败输出清晰中文诊断不静默闪退）。
3. **战略升级「直接封装为独立双击即开 HTML」**：
   - 交付开箱即用、零后端、零端口、零外网的单文件全功能应用 `D:\orca库\开物v3.7\build\开物v3.7-平面母版工作室.html`（并支持 `pnpm build:editorial-html` 一键重编）。
   - 双击该 `.html` 文件即打开完整三栏交互工作室（3 大旗舰母版 + 12 原语滑块 + 全部文案/极性/双态/4 画幅 + 拖入/上传任意图片自动智能去背与容差/羽化微调 + 透明通道质检提示 + 一键下载高清 PNG / 矢量 SVG / 透明去背主体 PNG / 成品单页展示 HTML / 配置 JSON）。

### 绝对红线
- 不破坏 v3.6 31 套双轨模板与 `check:arch`（保留 `<!-- kaiwu-version: 3.6.0 -->`、`KAIWU_MCP_TOOL_NAMES` 10 项、v3.6 10 工具 legacy 模式）。
- 不篡改冻结目录 `docs/v37/evidence/**`、`docs/v37/release-matrix/**`、`docs/v37/status/**`、`docs/specs/changes/kaiwu-v37/**`。
- 严禁外网请求（单文件 HTML 与 8+1 实拍在 Chrome 断网规则下 `externalRequests = []`、`consoleErrors = []`、`pageErrors = []`）。
- 全员 `codex` / `gpt-6.3-astra`，严格锁定 `service_tier = "default"`、`fast_mode = false`（禁加速）。

## 2. 冻结跨分支接口契约（`@kaiwu/graphic-engine/editorial` 新增导出）

以下类型与函数签名由 `kw37h-matting` 实现并从 `packages/graphic-engine/src/editorial.ts` 重新导出，`kw37h-html-studio` 严格按此契约调用：

```ts
export interface AutoMatteOptions {
  /** 0..1 背景剥离灵敏度，默认 0.34（越高剥离越激进，适配浅灰棚拍渐变底） */
  tolerance?: number;
  /** 0..1 边缘软羽化宽度，默认 0.28 */
  feather?: number;
  /** 是否执行边缘去溢色（清除残留灰/白晕边），默认 true */
  decontaminate?: boolean;
  /** 剥离后按有效非透明像素紧裁并留白比例，默认 0.04（设 0 不裁切） */
  cropPaddingRatio?: number;
}

export interface AlphaCoverageReport {
  width: number;
  height: number;
  /** 图像是否自带明显透明背景（外圈边缘像素透明率 >= 0.35） */
  hasTransparentBorder: boolean;
  /** 四条边界外圈（2px 宽）中 alpha < 240 的像素占比 0..1 */
  borderTransparencyRatio: number;
  /** 整图 alpha < 240 的像素占比 0..1 */
  overallTransparencyRatio: number;
  /** 当外圈几乎全不透明（borderTransparencyRatio < 0.25）且四边色方差较低时判定为“实心底板方框” */
  likelyOpaqueBox: boolean;
  /** 采样出的主要背景色 Hex */
  detectedBgHex: string;
}

export interface AutoMatteResult {
  width: number;
  height: number;
  data: Uint8Array; // 8-bit straight RGBA
  applied: boolean; // 若原图本身已有干净透明边则可跳过剥离并返回 applied: false
  before: AlphaCoverageReport;
  after: AlphaCoverageReport;
}

/** 仅检测 RGBA 栅格的透明边与是否疑似实心底板 */
export function inspectRgbaAlpha(
  width: number,
  height: number,
  rgba: Uint8Array,
): AlphaCoverageReport;

/** 纯算法确定性去背：边缘泛洪连通区域背景剥离 + 梯度防误抠 + 亚像素羽化 + 去白/灰边 + 紧裁 */
export function autoMatteRgba(
  width: number,
  height: number,
  rgba: Uint8Array,
  options?: AutoMatteOptions,
): AutoMatteResult;

/** 直接接收 data:image/png;base64,...（依赖 composite/png.ts decodePng/encodePng，Node 与浏览器双端可用） */
export async function autoMattePngDataUri(
  dataUri: string,
  options?: AutoMatteOptions,
): Promise<{ dataUri: string; applied: boolean; before: AlphaCoverageReport; after: AlphaCoverageReport }>;

/** 直接检测 PNG data URI 的透明通道覆盖，用于审计拦截贴膏药图 */
export async function auditEditorialAssetAlpha(
  dataUri: string,
): Promise<{ ok: boolean; report: AlphaCoverageReport; issue?: { code: 'OPAQUE_SUBJECT_BOX'; message: string } }>;
```

### 2.1 `EditorialCopy` 向后兼容扩展（可选字段）
为彻底消除 `ark-chronos` 顶部右侧坐标与底部右侧标尺硬编码穿帮，在 `EditorialCopy` 中新增两个**可选**字段（旧 JSON 无此字段时自动回退默认值，不破坏 `auditEditorialSpec` 与历史用例）：
```ts
export interface EditorialCopy {
  primaryTitle: string;
  secondaryTitle: string;
  backdropDisplay: string;
  tagline: string;
  microNote: string;
  stampCode: string;
  /** 可选：顶部右侧坐标/参数码（ark-chronos 默认 "N 35°41′ / E 139°41′"） */
  coordLabel?: string;
  /** 可选：底部右侧标尺/规格码（ark-chronos 默认 "01 — XII + 00:00:00"） */
  footerCode?: string;
}
```
同时在 `auditEditorialSpec` 中若提供 `coordLabel` / `footerCode` 则走同样的 `checkText` 与离线外链审计。

### 2.2 `ark-chronos` 构图精修硬约束
1. **彻底消除角度标尺重叠**：`AstrolabeDial` 中 `sights` 4 组角度文字（`+000° / +090° / +180° / +270°`）与短准星线必须在 `3:4` 竖版中完全避开左上竖排大字（`primaryTitle` + 竖排 `tagline`）和右下竖排大字（`secondaryTitle` + 竖排 `backdropDisplay`），例如旋转偏移或收拢至安全半径，保证任意 2~3 字中文竖排标题下零像素重叠。
2. **中景透明主体融底质感**：在 `ark-chronos` 暗底（`dark` / `vivid`）模式下，对透明主体叠加极克制的柔和底部深色氛围托底（SVG `<filter>` 柔和阴影），让金属/石膏主体自然悬浮在星盘刻度之上，且主体透明边缘清晰锐利无灰白方框。
3. **自动去背算法质量硬标准（必测 `assets/v37/showcase/industrial-hero.png`）**：
   - 对 `industrial-hero.png`（440×330 RGB 浅灰渐变棚拍底 + 底部淡淡产品阴影）执行 `autoMattePngDataUri` 后：
     - `before.likelyOpaqueBox === true`，`before.borderTransparencyRatio === 0`；
     - `after.likelyOpaqueBox === false`，`after.hasTransparentBorder === true`，`after.borderTransparencyRatio >= 0.95`；
     - `after.overallTransparencyRatio` 处于 `0.35..0.78` 合理区间（既干净剥离浅灰背景与底部浅灰渐晕，又不误抠金属高光壳体与蓝色内齿）；
     - 已透明的原图（如 `chronos-wings.png`、`duality-sweet.png`）传入时，检测到 `before.hasTransparentBorder === true`（`borderTransparencyRatio >= 0.80`）自动短路返回 `applied: false`，原样保留零损耗！

### 2.3 Rust CLI & MCP 同步契约
1. **`kaiwu.exe` 无参防闪退**：
   - `Cli.command` 改为 `Option<Command>`；
   - 当 `command` 为 `None`（例如用户直接双击 `kaiwu.exe`）时，自动进入交互启动流：
     - 优先尝试 `DEFAULT_CONTROL_PORT` / `DEFAULT_PREVIEW_PORT`（4360/4361），若端口已被占用则自动退化为 `0 / 0` 动态空闲端口；
     - 检查 `apps/workbench/dist/index.html` 存在性，缺失时打印明确中文提示（建议双击单文件 HTML 或运行构建）并在交互终端下等待回车防瞬间闪退；
     - 启动成功后打印中文访问地址（`http://127.0.0.1:<port>/?editorial=ark-chronos`），并在 Windows 下自动用默认浏览器打开该地址（环境变量 `KAIWU_NO_BROWSER=1` 可禁止弹浏览器，便于自动化测试！）。
2. **`kaiwu editorial render` 与 MCP `kaiwu_editorial_render` 新增可选参数 `autoMatte`（boolean，默认 `true`）**：
   - 当外部传入非透明自定义 PNG/JPG（通过 `subjectImagePath` / `secondarySubjectImagePath`）且 `autoMatte != false` 时，Rust 端同步执行边缘泛洪去背 + 软羽化 + 去溢色，输出 RGBA PNG；
   - `audit` 返回中增加 `subjectAlphaWarning?: string` 或在未去背实心方框时如实上报，且所有已有 D07 / editorial 单测与 10/15 工具发现规则 100% 保持兼容！

### 2.4 单文件独立离线 HTML 工作室契约（`build/开物v3.7-平面母版工作室.html`）
1. 新增脚本 `scripts/v37/build-standalone-editorial-html.mjs` 与根 `package.json` 脚本 `"build:editorial-html": "node scripts/v37/build-standalone-editorial-html.mjs"`。
2. 构建方式：使用现有 Vite + `apps/workbench/standalone-editorial.html` + `apps/workbench/src/v37/editorial/standalone.tsx` 编译，随后将生成的 JS 与 CSS 全部内联进一个零外链单文件 HTML（禁止任何 `<script src=...>`、`<link rel="stylesheet" href=...>`、网络字体 URL、`fetch('/api/...')`），确保双击 `file://` 直接可用！
3. 默认产物路径：`D:\orca库\开物v3.7\build\开物v3.7-平面母版工作室.html`（支持 `--out <path>` 自定义输出路径，避免污染 git 追踪文件）。
4. 功能完整性（与工作台 `EditorialStudio` 共享同一套 UI 组件，零功能缩水）：
   - 无需弹窗遮罩壳（独立 HTML 下直接全屏三栏 `100vw × 100dvh` 铺满，无「返回工作台」死按钮，改为显示「独立离线版 · 双击即开」徽标）；
   - 3 套旗舰母版一键切换（内置 4 张高清透明 RGBA 原图，全部内联）；
   - 上传/拖拽任意本机 PNG/JPG/WebP 时**默认自动智能去背**（调用同一套 `autoMatteRgba` 算法，浏览器 Canvas 解码支持 JPG/PNG/WebP 全格式！）；
   - 右栏「本机主体图」区新增去背微调控件：「智能去背」开关、灵敏度滑块（10%–75%）、边缘羽化滑块（0%–60%）、「下载去背透明 PNG」按钮；并显示实时透明通道体检结果（如「已去背 · 透明边 98%」或未去背时醒目提示「检测到实心底板，建议开启智能去背」）；
   - 一键导出：**高清 PNG**、**矢量 SVG**、**成品单页展示 HTML**、**配置 JSON**。

## 3. 分支物理互斥表

| 分支 | 模型 / 推理 / 服务档 | 独占路径 |
| :--- | :--- | :--- |
| `kw37h-matting` | `codex` / `gpt-6.3-astra` / `high` / `default` | `packages/graphic-engine/src/editorial/**`, `packages/graphic-engine/src/editorial.ts`, `rust/crates/kaiwu-cli/src/main.rs`, `rust/crates/kaiwu-cli/src/editorial.rs`, `tests/v37/EDITORIAL/**` |
| `kw37h-html-studio` | `codex` / `gpt-6.3-astra` / `medium` / `default` | `apps/workbench/src/v37/editorial/**`, `apps/workbench/standalone-editorial.html`, `apps/workbench/package.json`, `scripts/v37/build-standalone-editorial-html.mjs`, `scripts/v37/render-editorial-gallery.mjs`, `skills/kaiwu-workbench/**`, `package.json` |

（合并顺序：`ctrl-kw37` 先合 `kw37h-matting`，再合 `kw37h-html-studio`。）
