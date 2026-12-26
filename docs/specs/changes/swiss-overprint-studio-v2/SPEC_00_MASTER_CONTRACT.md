# SPEC 00 · 开物现代主义套印海报工坊 v2（AI 重绘 × 本地精修混合工坊）

- **Spec Slug**: `swiss-overprint-studio-v2`
- **Status**: `Done`
- **Merged Commit SHA**: `a58f1827cfb2b5b36bd780618806203606066521` (fast-forward into `master`; `tsc --strict` 0 errors, `vitest` 38/38 PASS including live read-only `gflow` probe, `build.mjs` 2,898,127 B / 8 images / 0 external links + `.cmd` launcher, Chrome dual-entry E2E PASS on `127.0.0.1` bridge & `file:///` offline with 6/6 visual sign-off)
- **Owner**: Master Architect (Orca Main Session)
- **Source Branch**: `master`
- **Base Commit SHA (pre-Wave 0)**: `8a1e5b7672700ef708f727882721aaad67304d95`
- **Target Outputs**:
  - 本地 AI 桥接服务与一键启动器：`demos/swiss-overprint-studio/studio-server.mjs`、`demos/swiss-overprint-studio/Start-Studio.cmd`（同步副本：`build/启动-现代主义海报工坊(含AI重绘).cmd`）
  - 零外网离线单文件工坊：`demos/swiss-overprint-studio/index.html`（同步副本：`build/开物-现代主义套印海报工坊.html`）

---

## 1. 升级背景、目标与只读边界

### 1.1 为什么升级（用户审图定性结论）
v1 纯前端基于像素颜色/明度硬阈值做「跨界剪影」和「蓝天扣色」，在复杂实拍照片上出现了明显碎渣麻点、锯齿撕裂与死板四边框；相反，基于原实拍图 + Cooper 完整提示词由 AI（Nano Banana）直接语义重绘出的 4 套海报成品已获用户明确认可（跨界枝叶剪影无缝、太阳/青瓷稳藏主体后、城垛锯齿转暖纸阶梯、纤细几何无衬线排版极度高级）。

### 1.2 v2 核心目标（Goals）
将工坊彻底升级为 **「AI 重绘 × 本地精修排版」双模混合工坊**：
1. **开屏即见 4 套封神级 AI 海报成品 + 原实拍底图对照**：
   - 将 Wave 0 已入仓的 4 张实审通过 AI 海报成品（`bridge-maples-ai.jpg`、`window-cat-ai.jpg`、`ginkgo-eaves-ai.jpg`、`alpine-steeple-ai.jpg`）与 4 张原始实拍图成对内联，开屏默认进入 **`ai-studio`（AI 重绘精修模式）**；
   - 打开「原图对比」卷帘即可左右丝滑对比「原实拍照片 ↔ AI 现代主义海报成品」。
2. **接入本机 `gflow` CLI（Nano Banana）一键 AI 重绘**：
   - 新增极轻零依赖本地桥接服务 `studio-server.mjs`（仅绑 `127.0.0.1:4388`，支持 `--port 0` 与 `--no-open`），封装实核存在的本机 `C:\Users\admin\.local\bin\gflow.exe`（通过 `PATH` 或 `GFLOW_BIN` 定位，严禁 shell 拼接）；
   - 支持用户上传任意本地照片，在画室中选模型（`nano2` / `nano-pro` / `nano2-lite`）、比例（`3:4` 竖幅默认 / `9:16` / `1:1` / `4:3`）、候选张数（`1` / `2`）、模式（带英文标题完整海报 / 无文字纯净海报供本地精排）、可选补充提示词与目标 Flow 项目，点击 **「✦ AI 生成现代主义海报」** 异步驱动 `gflow image i2i` 实机出图，实时展示耗时与阶段并支持取消，生成完毕自动上画布（支持多候选缩略图点选），同时保留原图用于卷帘对比！
   - 离线双击 `file:///` 未启动桥接时，绝不静默假装或吞错：显式呈现 `[AI_BRIDGE_OFFLINE]` 状态与「双击 `启动-现代主义海报工坊(含AI重绘).cmd`」/「一键复制完整 Cooper 提示词」清晰引导。
3. **AI 成品的本地精修排版层（消除 AI 偶发拼写/构图小遗憾）**：
   - 支持对任意 AI 成品（内置 4 张或新生成图）叠加非破坏性本地精修：
     - **输出画幅切换**：`2:3`（`2000×3000` 印刷级）与 `3:4`（`1800×2400` 匹配 `gflow 3:4` 原比例）；
     - **暖纸画框与底栏重排**：可开启四周暖白哑光纸边，或开启「底部暖纸盖字条（Footer Cover Strip）」干净遮住 AI 原图底部文字并重排自定义英文/中文标题；
     - **纤细瑞士几何标题排版**：默认改为 Light/Regular（`fontWeight: 400`, `trackingEm: 0.20`），支持画布拖拽定位；
     - **局部瑞士细线 & 暖白棉纸微纹理**叠加与 `2000×3000` / `1800×2400` 无损高清 PNG 导出。
4. **彻底洗心革面的「纯离线瑞士版画拼贴模式（`local-collage`）」**：
   - 彻底废除 v1 产生白斑碎渣的像素硬阈值抠图；
   - 改用**非矩形几何大裁切照片（`photoClip`: 大圆盘 / 斜切面 / 阶梯角 / 拱门，让照片本身与大片暖白纸呼吸共生）+ 平滑双色丝网版画跨界分色（Smooth Risograph Duotone，零锯齿碎渣）+ 纤细 300/400 大字距几何无衬线标题**，做到即使彻底断网不调 AI 也能做出干净高级的瑞士现代主义版画海报。

### 1.3 非目标与只读边界
- 严禁修改 `packages/`、`apps/`、`rust/`、`ctrl-kw37/`、`package.json`、`pnpm-lock.yaml` 或任何其他 `demos/<other>/`。
- `demos/swiss-overprint-studio/src/analyzer.ts` 保持只读复用（已实核导出 `analyzeImagePixels` / `generateAutoPosterDocument` / `rgbToOklab` / `hexToRgb` 等）。
- 自动化测试（Vitest / Playwright）严禁消耗用户的真实 `gflow` 生图积分（真实只读查询 `credits`/`project list` 消耗 0 积分可实测；`i2i` 生成端到端流程通过 `--gflow-stub` 测试隔离桩完成闭环穿刺）。

---

## 2. 已实核本机 `gflow` CLI 精确契约（零臆造）

已实核 `C:\Users\admin\.local\bin\gflow.exe`（v0.114.0）：
1. **只读积分与登录态探测（0 积分消耗）**：
   `gflow credits user --json`（环境变量强制 `GFLOW_CLI_UPDATE_CHECK=0`）
   实测返回：
   ```json
   {
     "status": "ok",
     "profile": "LOCAL_PROFILE",
     "is_default": true,
     "email": "[redacted]",
     "authenticated": true,
     "credits": "[redacted]"
   }
   ```
2. **只读项目清单（0 积分消耗）**：
   `gflow project list --limit 15 --json`
   实测返回：`{ "status": "ok", "projects": [{ "project_id": "...", "title": "...", "profile": "...", "image_count": 19, ... }], "total": ... }`
3. **图生图重绘命令（真实生图入口）**：
   `gflow image i2i <PROMPT> --ref <LOCAL_IMAGE_PATH> --model <nano2|nano-pro|nano2-lite> --aspect <3:4|9:16|1:1|4:3> --count <1|2> --out <JOB_OUT_DIR> [--project <PROJECT_ID>] --json`
   - 注意：`gflow` 仅接受 `--aspect` 为 `3:4`、`9:16`、`1:1`、`4:3`、`16:9`（**绝不能传 `2:3`**！）；
   - `--out <JOB_OUT_DIR>` 会把生成的 PNG 扁平写入该目录，桥接服务同时解析 JSON 返回的路径与扫描 `<JOB_OUT_DIR>` 新增图片文件，双重保证结果可读。

---

## 3. 全量零省略 Schema 与 HTTP 桥接契约

### 3.1 本地桥接服务 HTTP API（`studio-server.mjs`，仅绑 `127.0.0.1`）

默认端口 `4388`（支持 CLI 参数 `--port <n>`、`--host 127.0.0.1`、`--no-open`、`--gflow-bin <path>`、`--gflow-stub <scriptPath>`）。
所有响应附加安全局部 CORS 头：当请求 `Origin` 为 `null`（`file:///`）或匹配 `/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/` 时回显该 Origin（禁止 `*` 暴露给任意公网页面！）。

| 路由 | 方法 | 请求载荷 / 响应 JSON 精确契约 |
| :--- | :---: | :--- |
| `/` | `GET` | 返回 `demos/swiss-overprint-studio/index.html`（`Content-Type: text/html; charset=utf-8`） |
| `/api/health` | `GET` | `{ ok: true, bridgeVersion: "2.0.0", port: number, mode: "live" \| "stub" }` |
| `/api/gflow/status` | `GET` | `{ ok: boolean, available: boolean, authenticated: boolean, profile: string \| null, email: string \| null, credits: number \| null, defaultProjectId: string \| null, projects: Array<{ projectId: string, title: string, imageCount: number }>, errorCode: string \| null, message: string, remediation: string \| null }` |
| `/api/gflow/generate` | `POST` | Request JSON：`{ imageDataUrl: string, prompt: string, model: "nano2" \| "nano-pro" \| "nano2-lite", aspect: "3:4" \| "9:16" \| "1:1" \| "4:3", count: 1 \| 2, projectId?: string \| null }`<br>校验失败立即返回 `400` + `{ ok: false, errorCode: "GFLOW_BAD_IMAGE" \| "GFLOW_BAD_PARAMS", message: string }`。<br>通过后创建异步作业并返回 `202` + `{ ok: true, jobId: string, state: "running" }` |
| `/api/gflow/job/:jobId` | `GET` | 返回 `{ ok: true, jobId: string, state: "running" \| "succeeded" \| "failed" \| "cancelled", elapsedMs: number, stage: string, model: string, aspect: string, images: Array<{ index: number, mimeType: string, dataUrl: string, width: number \| null, height: number \| null, bytes: number }>, errorCode: string \| null, message: string \| null, remediation: string \| null }` |
| `/api/gflow/cancel/:jobId` | `POST` | 终止对应子进程并返回 `{ ok: true, jobId: string, state: "cancelled" }` |

**桥接错误码冻结清单（严禁吞错）**：
- `GFLOW_NOT_FOUND`：本机未找到 `gflow` 可执行文件
- `GFLOW_AUTH_EXPIRED`：`gflow` 报 401 / `auth-expired` / 未登录 Flow，附带 `remediation: "在终端运行 gflow auth login --profile <name>"`
- `GFLOW_BAD_IMAGE`：上传参考图不是合法 PNG/JPEG/WebP 魔数或超过 15 MB
- `GFLOW_BAD_PARAMS`：非法模型、比例、张数或空提示词
- `GFLOW_EXEC_FAILED`：`gflow` 非 0 退出或超时（默认超时 180 秒）或未生成图片文件

### 3.2 前端文档 Schema 扩展（`src/types.ts` 兼容 v1 + 新增 v2 字段）

保留 `src/types.ts` 中全部既有类型与函数（确保 `src/analyzer.ts` 零改动编译通过！），新增并导出以下精确 v2 类型与字段：

```ts
export type StudioMode = 'ai-studio' | 'local-collage';

export type PosterAspectId = '2:3' | '3:4';

export type GflowModelId = 'nano2' | 'nano-pro' | 'nano2-lite';

export type GflowAspectId = '3:4' | '9:16' | '1:1' | '4:3';

export type PhotoClipKind =
  | 'none'
  | 'arch-portal'
  | 'twin-disc'
  | 'diagonal-split'
  | 'step-frame'
  | 'medallion-oval';

export interface PhotoClipConfig {
  kind: PhotoClipKind;
  inset: number;      // 0.02..0.14 normalized outer warm-paper margin
  cutStrength: number; // 0.1..1.0 how bold the geometric cutout on the warm paper is
  flipX: boolean;
}

export interface AiPolishConfig {
  aspectId: PosterAspectId;       // '2:3' (2000x3000) | '3:4' (1800x2400)
  frameMargin: number;            // 0..0.09 extra warm-paper museum mat around AI artwork
  footerCoverHeight: number;      // 0..0.20 warm-paper bottom strip to cleanly replace AI bottom text
  titleOverlayEnabled: boolean;   // false by default when AI artwork already has crisp title
  hairlinesOverlayEnabled: boolean; // optional subtle Swiss hairlines over AI artwork
  extraPaperGrain: number;        // 0..0.6 subtle archival paper finish over AI artwork
}

export interface AiGenerationSettings {
  model: GflowModelId;
  aspect: GflowAspectId;
  count: 1 | 2;
  noEmbeddedText: boolean;   // true = ask AI for clean poster without typography so user sets exact title locally
  customNotes: string;       // optional extra user guidance (e.g. "keep cat face clear, turn branch into paper cutout")
  customTitleHint: string;   // optional English title hint sent into prompt
  projectId: string | null;
}

export interface BridgeStatusResponse {
  ok: boolean;
  available: boolean;
  authenticated: boolean;
  profile: string | null;
  email: string | null;
  credits: number | null;
  defaultProjectId: string | null;
  projects: Array<{ projectId: string; title: string; imageCount: number }>;
  errorCode: string | null;
  message: string;
  remediation: string | null;
}
```

并在 `PosterDocument` 中新增向后兼容的可选字段（同时 `schemaVersion` 接受 `'1.0.0' | '2.0.0'`，新建默认 `'2.0.0'`）：
```ts
export interface PosterDocument {
  schemaVersion: '1.0.0' | '2.0.0';
  id: string;
  sourceName: string;
  sampleId?: BuiltinSampleId;
  studioMode?: StudioMode;       // default 'ai-studio'
  aiPolish?: AiPolishConfig;
  photoClip?: PhotoClipConfig;
  topologyId: TopologyId;
  palette: PosterPalette;
  crop: CropFrame;
  shapes: OverprintShape[];
  boundaryZones: BoundaryZone[];
  lines: ConstructionLine[];
  paper: PaperTextureConfig;
  title: TitleSpec;
}
```
同时 `BuiltinSample` 增加 `aiAssetKey: string`（对应内联的 4 张高颜值 AI 成品图 `bridge-maples-ai` / `window-cat-ai` / `ginkgo-eaves-ai` / `alpine-steeple-ai`）。

---

## 4. 视觉审美与渲染质量硬红线（彻底根治 v1 丑点）

1. **AI 精修模式（`studioMode === 'ai-studio'`）**：
   - 画布直接以高保真抗锯齿绘制 AI 现代主义海报成品（覆盖或按 `frameMargin` 镶入博物馆级哑光暖白纸框）；
   - 开启「原图对比」卷帘时，左侧 `0..compareSplit` 绘制**原始实拍底图**、右侧绘制 **AI 海报成品**，附清晰简洁 `ORIGINAL PHOTO` / `MODERNIST POSTER` 瑞士细字标签；
   - 若用户开启 `footerCoverHeight > 0`（用于替换 AI 原字或重排版），在画幅底部铺一条无缝暖白纸带，并在上方以纤细 `Space Grotesk` (`fontWeight: 400`, `trackingEm: 0.20`) 重排自定义英文/中文标题；
   - 导出分辨率：`2:3` → 精确 `2000×3000` PNG；`3:4` → 精确 `1800×2400` PNG；强制关闭辅助选中框与卷帘分割线。
2. **纯离线瑞士版画拼贴模式（`studioMode === 'local-collage'`，彻底重写！）**：
   - **禁止像素碎渣**：`computeBoundaryMask` 仍保留并兼容旧单测导出，但在实际画布渲染 `boundaryZones` 时，全面采用**平滑双色丝网版画梯度映射（Smooth Risograph Duotone Curve + 柔和纤维网纹，无二值硬截断麻点！）** 与 **几何负空间留白切分**；默认预设不再产生任何像素白斑碎点！
   - **非矩形大裁切（`photoClip`）**：照片先按 `photoClip.kind`（如 `arch-portal`、`twin-disc`、`diagonal-split`、`step-frame`、`medallion-oval`）裁切出雕塑般的外轮廓落在暖白纸上，自然释放 20%–35% 呼吸留白空间！
   - **纤细几何排版**：所有 6 大拓扑与默认标题全部改用 `fontWeight: 400`（Light/Regular）、`trackingEm: 0.18–0.24`、`fontSizeNorm: 0.044–0.052`，彻底告别 v1 粗黑笨重标题！
3. **Cooper AI 提示词构建器（`buildGflowCooperPrompt`）**：
   - `presets.ts` 导出 `buildGflowCooperPrompt(doc, settings, analysis)`：严格保留 Cooper 原版全部 6 段中文美学规则，根据 `settings.noEmbeddedText` 智能切换（`true` 时明确指示“留出自然暖白纸留白区但不渲染任何文字，以便后期排版”；`false` 时精准指定简短英文标题 `settings.customTitleHint || doc.title.text` 并要求纤细几何现代无衬线字体 Light/Regular + 宽字距），同时按需拼入 `settings.customNotes`。

---

## 5. 100% 互斥文件归属矩阵与 DAG 合入序

| 施工分支 | 模型与档位 | 100% 独占写入白名单 | 依赖前置 |
| :--- | :--- | :--- | :--- |
| `sw2-gflow-bridge` (Worker 1) | `codex / gpt-6.3-astra / medium` (标准档) | `demos/swiss-overprint-studio/studio-server.mjs`<br>`demos/swiss-overprint-studio/Start-Studio.cmd`<br>`demos/swiss-overprint-studio/tests/server.test.ts` | 无（完全独立，可最先合入） |
| `sw2-render-presets` (Worker 2) | `codex / gpt-6.3-astra / high` (标准档) | `demos/swiss-overprint-studio/src/types.ts`<br>`demos/swiss-overprint-studio/src/presets.ts`<br>`demos/swiss-overprint-studio/src/renderer.ts`<br>`demos/swiss-overprint-studio/tests/renderer.test.ts`<br>`demos/swiss-overprint-studio/tests/analyzer.test.ts` | 无（不改 `analyzer.ts`） |
| `sw2-studio-ui` (Worker 3) | `codex / gpt-6.3-astra / medium` (标准档) | `demos/swiss-overprint-studio/src/styles.css`<br>`demos/swiss-overprint-studio/src/ui.ts`<br>`demos/swiss-overprint-studio/src/main.ts`<br>`demos/swiss-overprint-studio/build.mjs`<br>`demos/swiss-overprint-studio/tests/verify-e2e.mjs` | 合并时排在 Worker 1 + Worker 2 之后，合完由总控跑 `build.mjs` 与 Tier 1 联调 |

**任意两路白名单交集为空集（`∅`）。**

---

## 6. 稳定 DOM 锚点与反静默降级红线

- 保留既有锚点：`poster-canvas`、`sample-btn-*`、`upload-photo-input`、`compare-toggle`、`topology-select`、`title-input`、`export-png-2k`、`copy-prompt-btn`、`import-json-input`、`studio-status`（含 `data-status-code`）。
- 新增 v2 稳定锚点：
  - `[data-testid="mode-btn-ai-studio"]` / `[data-testid="mode-btn-local-collage"]`
  - `[data-testid="gflow-status-badge"]`（含 `data-bridge-state="online" | "offline" | "auth-expired"`）
  - `[data-testid="ai-generate-btn"]`（一键 AI 重绘按钮）
  - `[data-testid="ai-model-select"]` / `[data-testid="ai-aspect-select"]` / `[data-testid="ai-no-text-toggle"]`
  - `[data-testid="ai-candidates-bar"]`（多候选切换条）
  - `[data-testid="footer-cover-slider"]` / `[data-testid="title-overlay-toggle"]`
- **绝对禁止静默降级**：桥接断连必须暴露 `AI_BRIDGE_OFFLINE`；`gflow` 鉴权失效必须暴露 `GFLOW_AUTH_EXPIRED` 及修复命令；损坏图/非法 JSON 分别暴露 `IMG_DECODE_FAILED` / `DOC_SCHEMA_INVALID`。
