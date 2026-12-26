# SPEC 00 · 开物现代主义套印海报工坊（Master Contract）

- **Spec Slug**: `swiss-overprint-studio`
- **Status**: `Done`
- **Merged Commit SHA**: `f897f3b785829a5aed2e45ebac111e9c3f108a62` (fast-forward into `master`; `tsc --strict` 0 errors, `vitest` 19/19 PASS, `build.mjs` 1,670,396 B with 0 external links, Chrome `file:///` E2E PASS with 4 distinct samples + 2000x3000 custom upload PNG + `IMG_DECODE_FAILED` & `DOC_SCHEMA_INVALID` negative checks)
- **Owner**: Master Architect (Orca Main Session)
- **Source Branch**: `master`
- **Base Commit SHA (pre-Wave 0)**: `19d54c35e59a558a6cf37dbd67f25741da2fd711`
- **Target Output**:
  - 源码、测试与单文件离线工坊：`demos/swiss-overprint-studio/`（编译输出 `demos/swiss-overprint-studio/index.html`）
  - 用户一键双击副本：`build/开物-现代主义套印海报工坊.html`（`build/` 已在 `.gitignore`，由构建脚本自动同步）

---

## 1. 目标、非目标与只读边界

### 1.1 目标（Goals）
将「瑞士现代主义 × 中世纪旅行海报 × 实验摄影拼贴」视觉体系落地为一个**零外网、断网双击即开、所见即所得**的开物离线交互式海报工坊：
1. **任意本地照片上传 & 4 张内置原创测试实拍底图**：用户可拖入/选择任意 PNG/JPEG/WebP 照片，也可开屏切换 4 套已落盘于 `demos/swiss-overprint-studio/assets/` 的原创 2:3 实拍测试底图（绝不复用任何外部博主原片），即时看到从真实照片到瑞士现代主义艺术海报的转化，并支持按住/拖拽**原图 ↔ 海报实时卷帘对比**。
2. **离线图像感知与专色油墨提取**：从原图实时提取 3–5 种互不打架的印刷专色油墨（OKLab k-means++ 聚类 + 色相分散）及主导边缘/重心/低复杂度留白区，提供 6 套瑞士现代主义构图拓扑（拱圆套印 / 窗框折阶 / 折扇斜切 / 双圆叙事 / 水岸阶梯 / 中心构图），且每个几何色块、跨界区、细线与标题均可在画布直接鼠标拖拽与微调。
3. **前后分层与真实印刷套印**：支持色块设置为 `behind`（通过离线亮度/蓝天/背景色相键控与软边掩膜自然藏于高对比主体之后）、`overprint`（Multiply / 专色叠印透出底图摄影纹理）、`paper-cutout`（哑光暖白纸裁切与阶梯留白）。
4. **跨色块边界像素级材质突变（核心工艺）**：选定一个或多个跨界突变区域（矩形 / 圆弧 / 斜切多边形），对区域内原图真实像素按靶向色相/明度阈值 + 反相 + 边缘清晰度做实时轮廓提取，沿同一像素轮廓无缝转为三种印刷形态之一：
   - `paper-knockout`（暖白纸留白剪影，如红果枝条/枫叶/树冠倒影跨线镂空成纸白）
   - `duotone-print`（双色专色版画 / 丝网微颗粒）
   - `flat-silhouette`（平涂专色剪影）
   支持在画布上**吸管点选原图任意像素作为靶色**并直接拖动边界位置与尺寸。
5. **精密瑞士几何细线、哑光暖白棉纸纹与现代无衬线英文排版**：
   - 4 类细几何线（圆弧延长、对齐横竖线、斜脊透视线、微点锚标）；
   - 离屏生成高清无缝哑光暖白纸纤维纹 + 轻微专色油墨颗粒（绝不给整图套廉价老旧滤镜）；
   - 强制内联离线 WOFF2 字体（`Space Grotesk` / `Inter` / `JetBrains Mono`），简短现代无衬线英文标题自动对齐自然留白与几何边线，支持双行、字距、拖拽定位。
6. **印刷级高清导出与工作流闭环**：
   - 确定性导出 `2000×3000`（印刷级 2:3）与 `1200×1800` 高清 PNG（与画布 100% 同内核渲染）；
   - 导出/导入工程配方 `.json`；
   - 一键生成并复制绑定当前画幅 5 色 Hex、构图方向与标题的定制 Cooper 现代主义 AI 提示词。

### 1.2 非目标（Non-Goals）
- 不修改 `packages/*`、`apps/*`、`rust/*`、`ctrl-kw37/*`、`package.json`、`pnpm-lock.yaml` 或任何既有 31 套双轨旗舰模板。
- 不依赖任何外网 CDN、外网字体、云端 API 或本机常驻后端服务（全功能 100% 离线纯浏览器可用）。
- 不调用收费生图 API，不提交任何外部博主原片、客户原片或密钥。

### 1.3 仓库基线与只读边界
- 严禁修改 `ctrl-kw37/`、`packages/`、`apps/`、`rust/`、`scripts/`、`tests/` 及其他 `demos/<other>/` 目录。
- 只读消费仓库内既有离线资产与工具：
  - 离线字体源（已实核存在）：
    - `packages/fonts/node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2` (22,288 B)
    - `packages/fonts/node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2` (48,256 B)
    - `packages/fonts/node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2` (40,404 B)
  - 打包器（已实核存在）：`esbuild` 通过 `createRequire(import.meta.url).resolve('esbuild', { paths: [path.resolve(repoRoot, 'packages/compiler')] })` 解析（`esbuild@0.25.12`）。
  - 浏览器与测试运行时（已实核存在）：`vitest`（根目录直接可用）、`playwright-core`（根目录直接可用）、本机 Chrome `C:\Program Files\Google\Chrome\Application\chrome.exe`（回退 Edge `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`）。

---

## 2. 冻结目录与构建拓扑契约

```text
demos/swiss-overprint-studio/
├── assets/                          # Wave 0 冻结原创 832x1248 2:3 实拍测试底图（只读）
│   ├── bridge-maples.jpg            # 江南石拱桥红枫游船
│   ├── window-cat.jpg               # 青漆古窗黑猫红果
│   ├── ginkgo-eaves.jpg             # 银杏飞檐红墙古阁
│   └── alpine-steeple.jpg           # 雪山尖塔湖面倒影
├── src/
│   ├── types.ts                     # [Worker 1] 全量冻结类型、默认值与校验器
│   ├── analyzer.ts                  # [Worker 1] OKLab 5色油墨提取、边缘/留白分析与自动构图
│   ├── presets.ts                   # [Worker 1] 4内置样片配方、6大瑞士拓扑与Cooper提示词生成
│   ├── renderer.ts                  # [Worker 2] Canvas2D 高保真分层套印/跨界突变/细线/纸纹/导出引擎
│   ├── styles.css                   # [Worker 3] 开物瑞士画室样式系统（零外网）
│   ├── ui.ts                        # [Worker 3] 画室DOM渲染、画布拖拽/吸管/卷帘对比、面板控制
│   └── main.ts                      # [Worker 3] 入口引导、事件总线与状态持久
├── tests/
│   ├── analyzer.test.ts             # [Worker 1] 色彩提取、分析器、校验与反例单测
│   ├── renderer.test.ts             # [Worker 2] 分层套印、跨界像素转换与导出像素单测
│   └── verify-e2e.mjs               # [Worker 3] Playwright真Chrome三点穿刺+4套实拍+负测脚本
├── build.mjs                        # [Worker 3] esbuild + 内联WOFF2字体 + 内联4张样图 -> 单文件HTML
└── index.html                       # [构建产物] 零外网离线单文件工坊（同步输出至 build/开物-现代主义套印海报工坊.html）
```

---

## 3. 全量零省略数据 Schema（`src/types.ts` 精确冻结）

`src/types.ts` 必须导出以下全部类型、常量与校验函数，字段名、联合取值、单位与范围**一字不差**：

```ts
export type TopologyId =
  | 'arch-disc'
  | 'fenestration-step'
  | 'diagonal-fan'
  | 'twin-orb-horizon'
  | 'stepped-waterline'
  | 'axial-medallion';

export type BuiltinSampleId =
  | 'bridge-maples'
  | 'window-cat'
  | 'ginkgo-eaves'
  | 'alpine-steeple';

export type InkRole = 'primary' | 'secondary' | 'accent' | 'deep' | 'paper';

export type ShapeKind =
  | 'circle'
  | 'semicircle'
  | 'rect'
  | 'sector'
  | 'polygon'
  | 'step-corner';

export type ShapeLayer = 'behind' | 'overprint' | 'paper-cutout';

export type OverprintBlendMode = 'multiply' | 'normal' | 'soft-light' | 'screen';

export type BoundaryShapeKind = 'rect' | 'circle' | 'polygon';

export type BoundaryEffectMode =
  | 'paper-knockout'
  | 'duotone-print'
  | 'flat-silhouette';

export type BoundaryTargetMode =
  | 'color'
  | 'dark-silhouette'
  | 'bright-highlight'
  | 'high-chroma';

export type ConstructionLineKind =
  | 'arc'
  | 'vertical'
  | 'horizontal'
  | 'diagonal'
  | 'radial-bundle'
  | 'accent-dot';

export type LineInkColor = 'paper' | 'deep' | 'accent' | 'primary';

export type TitleAlign = 'left' | 'center' | 'right';

export type TitleAnchorPreset =
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
  | 'top-left'
  | 'top-right'
  | 'custom';

export interface NormalizedPoint {
  x: number; // 0..1 relative to poster width
  y: number; // 0..1 relative to poster height
}

export interface PosterPalette {
  primary: string;   // Hex #RRGGBB, e.g. "#B63A24"
  secondary: string; // Hex #RRGGBB, e.g. "#2E5E63"
  accent: string;    // Hex #RRGGBB, e.g. "#D59536"
  deep: string;      // Hex #RRGGBB, e.g. "#22201D"
  paper: string;     // Hex #RRGGBB, warm matte paper e.g. "#F3E7D1"
}

export interface CropFrame {
  scale: number;   // 1.0..2.5 cover zoom factor
  offsetX: number; // -0.5..0.5 normalized pan
  offsetY: number; // -0.5..0.5 normalized pan
  marginTop: number;    // 0..0.15 normalized outer paper frame
  marginRight: number;  // 0..0.15
  marginBottom: number; // 0..0.24
  marginLeft: number;   // 0..0.15
}

export interface BackdropKeyConfig {
  enabled: boolean;
  targetHex: string;   // e.g. sky color "#5D8BC2" or auto backdrop hex
  tolerance: number;   // 0.08..0.65 color distance threshold
  minLuminance: number; // 0..1 luminance gate for sky/backdrop protection
  softness: number;    // 0.02..0.25 feather width
  invert: boolean;     // false = shape appears behind foreground on matching backdrop
}

export interface OverprintShape {
  id: string;
  label: string;
  enabled: boolean;
  kind: ShapeKind;
  layer: ShapeLayer;
  inkRole: InkRole;
  customHex?: string;
  blendMode: OverprintBlendMode;
  opacity: number;       // 0..1
  textureBleed: number;  // 0..1 how strongly underlying photo grain/texture shows through
  // Geometry (normalized to poster canvas 0..1; radius relative to poster width)
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  startAngleDeg: number; // used by semicircle / sector
  endAngleDeg: number;   // used by semicircle / sector
  rotationDeg: number;
  points?: NormalizedPoint[]; // used by polygon (min 3 points)
  steps?: number;        // 2..5 used by step-corner
  corner?: 'tl' | 'tr' | 'bl' | 'br'; // used by step-corner
  backdropKey?: BackdropKeyConfig;    // used when layer === 'behind'
}

export interface BoundaryZone {
  id: string;
  label: string;
  enabled: boolean;
  shape: BoundaryShapeKind;
  // Normalized region coordinates
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  points?: NormalizedPoint[];
  effectMode: BoundaryEffectMode;
  targetMode: BoundaryTargetMode;
  targetHex: string;      // used when targetMode === 'color'
  threshold: number;      // 0.05..0.95 sensitivity
  crispness: number;      // 0.1..1.0 edge sharpness (higher = cleaner print edge)
  invert: boolean;
  // Optional colored backdrop fill inside the zone (e.g. solid ink behind paper-knockout branches)
  fillBackdrop: boolean;
  backdropInkRole: InkRole;
  backdropOpacity: number; // 0..1
  duotoneLightRole: InkRole; // usually 'paper' or 'accent'
  duotoneDarkRole: InkRole;  // usually 'deep' or 'primary'
  silhouetteInkRole: InkRole; // 'paper' for knock-out, or any inkRole for flat-silhouette
  strength: number;        // 0..1 blend intensity
}

export interface ConstructionLine {
  id: string;
  label: string;
  enabled: boolean;
  kind: ConstructionLineKind;
  colorRole: LineInkColor;
  widthPx: number;   // at 1000px base width: 0.75..4.0
  opacity: number;   // 0.15..1.0
  dashed: boolean;
  // Coordinates in 0..1 poster space
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  // Arc / dot / radial extras
  r: number;
  startAngleDeg: number;
  endAngleDeg: number;
  rayCount: number;  // 2..6 for radial-bundle
  dotRadius: number; // normalized radius (0.004..0.05) for accent-dot or endpoint
  endDots: boolean;
}

export interface PaperTextureConfig {
  paperPreset: 'warm-cotton' | 'oat-archival' | 'ivory-gallery' | 'sand-litho';
  fiberStrength: number; // 0..1 (default 0.42)
  inkGrain: number;      // 0..1 (default 0.28)
  photoFilmTone: number; // 0..1 subtle natural contrast/warmth without muddy filter (default 0.25)
  edgeCrispness: number; // 0..1 (default 0.85)
}

export interface TitleSpec {
  enabled: boolean;
  text: string;          // 1-2 lines separated by '\n', uppercase by default
  uppercase: boolean;
  fontFamily: 'Space Grotesk' | 'Inter';
  fontWeight: number;    // 400 | 500 | 600 | 700
  fontSizeNorm: number;  // 0.032..0.095 relative to poster width
  trackingEm: number;    // 0.02..0.32
  lineHeight: number;    // 0.92..1.35
  align: TitleAlign;
  anchorPreset: TitleAnchorPreset;
  x: number;             // 0..1 anchor X
  y: number;             // 0..1 baseline Y of first line
  colorRole: InkRole;
  ruleStyle: 'none' | 'flank-lines' | 'underline' | 'accent-block';
  ruleInkRole: InkRole;
}

export interface PosterDocument {
  schemaVersion: '1.0.0';
  id: string;
  sourceName: string;
  sampleId?: BuiltinSampleId;
  topologyId: TopologyId;
  palette: PosterPalette;
  crop: CropFrame;
  shapes: OverprintShape[];
  boundaryZones: BoundaryZone[];
  lines: ConstructionLine[];
  paper: PaperTextureConfig;
  title: TitleSpec;
}

export interface ImageAnalysisResult {
  width: number;
  height: number;
  palette: PosterPalette;
  dominantAngleDeg: number;      // 0..180 dominant edge orientation
  focalPoint: NormalizedPoint;   // salient subject center
  quietCorner: TitleAnchorPreset; // lowest edge-density zone for title/paper space
  skyBackdropHex: string;        // top-band dominant backdrop color
  skyCoverage: number;           // 0..1 ratio of uniform bright top pixels
  recommendedTopology: TopologyId;
  suggestedBoundaryTargetHex: string;
  suggestedBoundaryAnchor: NormalizedPoint;
}

export interface BuiltinSample {
  id: BuiltinSampleId;
  nameZh: string;
  titleEn: string;
  subtitleZh: string;
  assetKey: string;
  defaultTopology: TopologyId;
  recommendedPromptHint: string;
}

export interface ValidationIssue {
  code: string;
  severity: 'error' | 'advisory';
  path: string;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: ValidationIssue[];
  advisories: ValidationIssue[];
}

export type DraggableTarget =
  | { kind: 'shape'; id: string }
  | { kind: 'boundary'; id: string }
  | { kind: 'line'; id: string }
  | { kind: 'title' };

export const PAPER_PRESETS: Record<PaperTextureConfig['paperPreset'], { labelZh: string; hex: string }> = {
  'warm-cotton': { labelZh: '暖白棉纸', hex: '#F3E7D1' },
  'oat-archival': { labelZh: '燕麦版画纸', hex: '#EDE0C8' },
  'ivory-gallery': { labelZh: '象牙展厅纸', hex: '#F7F1E5' },
  'sand-litho': { labelZh: '沙色石印纸', hex: '#E8DAC2' },
};

export const POSTER_ASPECT = 2 / 3;
export const SCHEMA_VERSION = '1.0.0' as const;
```

同时 `src/types.ts` 导出：
- `isValidHex(v: unknown): v is string`（严格匹配 `/^#[0-9a-fA-F]{6}$/`）
- `resolveInkColor(palette: PosterPalette, role: InkRole, customHex?: string): string`
- `validatePosterDocument(input: unknown): ValidationResult`（硬错误拦截非法 schemaVersion / 缺失字段 / 非法 Hex / 越界数值；非阻断 `advisory` 提示例如标题字数 > 26 字符、所有色块均关闭等）
- `clonePosterDocument(doc: PosterDocument): PosterDocument`

---

## 4. 冻结全局 API 签名

### 4.1 `src/analyzer.ts`（Worker 1）
```ts
export function rgbToOklab(r: number, g: number, b: number): [number, number, number];
export function oklabDistance(a: [number, number, number], b: [number, number, number]): number;
export function rgbToHex(r: number, g: number, b: number): string;
export function hexToRgb(hex: string): [number, number, number];
export function analyzeImagePixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): ImageAnalysisResult;
export function generateAutoPosterDocument(
  analysis: ImageAnalysisResult,
  options: {
    sourceName: string;
    topologyId?: TopologyId;
    titleText?: string;
    paperPreset?: PaperTextureConfig['paperPreset'];
  }
): PosterDocument;
```
**算法硬要求**：
- 下采样扫描至最大边 `<= 160px`（纯数组运算，无需 DOM，可在 Node/Vitest 中 100% 确定性跑通，耗时 `< 40ms`）。
- 使用确定性种子 k-means++（在 OKLab 空间聚 8 簇），按色度/明度/最小色相距分拣出彼此区分清晰的 `primary`（最高饱和代表色）、`secondary`（与 primary OKLab 距离 ≥ 0.14 且色相分离的次主色）、`accent`（高明度亮色点缀）、`deep`（压深至 L* ≤ 0.24 的沉稳印刷墨黑/深炭色）。若原图极度单色（如纯灰），自动补齐克制的瑞士建筑互补专色，严禁产出重复或 `NaN` Hex。
- Sobel 梯度计算 `dominantAngleDeg`、`focalPoint`、四象限+底栏边缘密度选出 `quietCorner`，并扫描顶部 22% 色带估算 `skyBackdropHex` / `skyCoverage`。

### 4.2 `src/presets.ts`（Worker 1）
```ts
export const BUILTIN_SAMPLES: readonly BuiltinSample[];
export const TOPOLOGY_META: readonly {
  id: TopologyId;
  nameZh: string;
  nameEn: string;
  descZh: string;
}[];
export function createBuiltinSampleDocument(sampleId: BuiltinSampleId): PosterDocument;
export function applyTopologyToDocument(
  doc: PosterDocument,
  topologyId: TopologyId,
  analysis?: ImageAnalysisResult | null
): PosterDocument;
export function generateCooperPrompt(
  doc: PosterDocument,
  analysis?: ImageAnalysisResult | null
): string;
```
**4 套内置样片默认精调配方硬要求**（必须精准对应 4 张 832×1248 原创实拍图的真实坐标，让用户开屏即见博物馆级海报效果）：
1. `bridge-maples` → 标题 `UNDER THE ARCH`，拓扑 `arch-disc`：
   - Palette：`primary: '#A83220'`（枫红）、`secondary: '#24585D'`（深松石水绿）、`accent: '#C98A2E'`（琥珀金水）、`deep: '#1F1C19'`、`paper: '#F3E7D1'`
   - 图形：左上大赤红半圆弧套印（`x=0.14, y=0.22, r=0.46, overprint, multiply, opacity=0.72`）、左下松石水面矩形套印（`x=0.03, y=0.66, w=0.38, h=0.24, overprint, multiply, opacity=0.78`）、拱桥水面窄金带（`x=0.14, y=0.565, w=0.64, h=0.048, overprint, soft-light, opacity=0.68`）、底部完整暖纸条 `marginBottom=0.10`
   - 跨界突变区：红枫左下区（`x=0.06, y=0.31, w=0.32, h=0.21, effectMode='paper-knockout', targetMode='color', targetHex='#C54728', threshold=0.36, crispness=0.88`），让红枫枝叶跨过色块边界转为精致暖白剪影！
   - 细线：贴合真实石拱洞的白色大圆弧延长线（`x1=0.50, y1=0.61, r=0.295, startAngleDeg=180, endAngleDeg=92`）+ 贯穿竖线 `x=0.195` + 水面水平线 `y=0.59`
   - 标题：`UNDER THE ARCH`，左对齐 `bottom-left`（`x=0.05, y=0.962`）
2. `window-cat` → 标题 `THE WINDOW WATCH`，拓扑 `fenestration-step`：
   - Palette：`primary: '#BA2E1E'`（朱红墙）、`secondary: '#2B6E68'`（青漆窗）、`accent: '#DF8B1C'`（琥珀橘点）、`deep: '#201D1A'`、`paper: '#F3E7D1'`
   - 图形：右侧饱满朱红专色块（`x=0.74, y=0.12, w=0.23, h=0.46, overprint, normal, opacity=0.92`）+ 左下双层半透明青绿矩形套印（`x=0.03, y=0.43, w=0.22, h=0.45, opacity=0.66` & `x=0.03, y=0.73, w=0.36, h=0.17, opacity=0.72`，严格避开 `x=0.24..0.46, y=0.48..0.68` 黑猫面部与琥珀眼睛！）+ 右上暖白留白切角 + 右上橘黄实心圆点（`accent-dot`, `x1=0.84, y1=0.068, dotRadius=0.042`）
   - 跨界突变区：右侧红果枝条跨入朱红块（`x=0.72, y=0.23, w=0.25, h=0.27, effectMode='paper-knockout', targetMode='color', targetHex='#B82420', threshold=0.42, crispness=0.9, fillBackdrop=false`），同时支持切换 `dark-silhouette` 把枝条也一起转暖白剪影！
   - 细线：窗框对齐细白竖线 `x=0.088`、`x=0.755`、细横线 `y=0.088`、`y=0.875`
   - 标题：`THE WINDOW WATCH`，底部横排 `x=0.115, y=0.958` + 左下角朱红小方块 `accent-block`
3. `ginkgo-eaves` → 标题 `GINKGO EAVES`，拓扑 `diagonal-fan`：
   - Palette：`primary: '#E6B92B'`（银杏明黄）、`secondary: '#5D8A7D'`（青瓷灰绿）、`accent: '#B74128'`（朱檐红）、`deep: '#24201B'`、`paper: '#F4E9D4'`
   - 图形：右上明黄大圆弧扇面（`kind='sector', x=1.0, y=0.45, r=0.56, startAngleDeg=205, endAngleDeg=275, layer='overprint', blendMode='normal', opacity=0.84, textureBleed=0.38`）+ 右下天空青瓷斜切多边形（`kind='polygon', layer='behind', backdropKey={enabled:true, targetHex:'#3E75B4', tolerance:0.34, minLuminance:0.25, softness:0.10, invert:false}`，稳稳只印在蓝天背景上不盖飞檐！）+ 底部沿城墙斜度的大暖白纸切角（`kind='polygon', layer='paper-cutout', points:[{0,0.80},{0.84,1.0},{0,1.0}]`）
   - 跨界突变区：右上明黄扇面覆盖银杏梢头区域（`shape='circle', x=0.78, y=0.18, r=0.22, effectMode='duotone-print', targetMode='high-chroma', threshold=0.35`）
   - 细线：沿屋檐与城墙斜率的 2 条细暖白斜线 + 左侧垂直构图细线 `x=0.165`
   - 标题：`GINKGO EAVES`，左下斜白区内左对齐 `x=0.04, y=0.955`
4. `alpine-steeple` → 标题 `STEEPLE\nAND SNOW`，拓扑 `twin-orb-horizon`：
   - Palette：`primary: '#D96B34'`（暖赤橘太阳）、`secondary: '#5B8498'`（冰川灰蓝）、`accent: '#27596B'`（深湖青）、`deep: '#26231E'`、`paper: '#F3E7D1'`
   - 图形：左上冰川灰蓝大圆盘（`kind='circle', x=0.14, y=0.27, r=0.43, layer='overprint', blendMode='multiply', opacity=0.58, textureBleed=0.52`）+ 主体后暖橘太阳圆盘（`kind='circle', x=0.71, y=0.39, r=0.17, layer='behind', backdropKey={enabled:true, targetHex:'#C8D4DF', tolerance:0.42, minLuminance:0.52, softness:0.10, invert:false}`，完美藏于白石尖塔与秋林后！）+ 左下深湖青斜切面 + 左下大斜切暖白纸留白（`kind='polygon', layer='paper-cutout', points:[{0,0.68},{0.58,1.0},{0,1.0}]`）
   - 跨界突变区：湖面左侧树影倒影区（`shape='rect', x=0.22, y=0.57, w=0.20, h=0.14, effectMode='paper-knockout', targetMode='dark-silhouette', threshold=0.40, crispness=0.86`），将倒影松树轮廓转为优雅暖白纸剪影！
   - 细线：沿尖塔垂直轴 `x=0.625` 细白竖线 + 沿岸线 `y=0.568` 细白水平线 + 贯穿湖面的大圆弧白线
   - 标题：`STEEPLE\nAND SNOW`，两行左对齐 `x=0.055, y=0.895`

### 4.3 `src/renderer.ts`（Worker 2）
```ts
export interface RenderOptions {
  width: number;
  height: number;
  showGuides?: boolean;        // overlay subtle dashed selection box on active element
  selectedTarget?: DraggableTarget | null;
  compareSplit?: number | null; // null = poster only; 0..1 = split curtain (left=photo, right=poster)
  pixelRatio?: number;
}

export interface PixelSurface {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export function computeBoundaryMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  zone: BoundaryZone,
  bounds: { x0: number; y0: number; x1: number; y1: number }
): Float32Array;

export function computeBackdropMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  key: BackdropKeyConfig,
  bounds: { x0: number; y0: number; x1: number; y1: number }
): Float32Array;

export function renderPosterToCanvas(
  canvas: HTMLCanvasElement,
  sourceImage: CanvasImageSource & { width: number; height: number },
  doc: PosterDocument,
  options: RenderOptions
): void;

export function exportPosterPngDataUrl(
  sourceImage: CanvasImageSource & { width: number; height: number },
  doc: PosterDocument,
  targetWidth?: number,  // default 2000
  targetHeight?: number  // default 3000
): string;

export function hitTestPosterElement(
  doc: PosterDocument,
  normX: number,
  normY: number
): DraggableTarget | null;
```
**渲染管线顺序（严禁颠倒）**：
1. 铺底哑光暖白纸（`doc.palette.paper`）。
2. 在有效内容裁切框（扣除 `crop.marginTop/Right/Bottom/Left`）内，按 `crop.scale / offsetX / offsetY` 绘制真实摄影底图，施加极其克制的自然胶片光影（`photoFilmTone`），同时保留一份干净的底图离屏像素缓冲（供 `behind` 键控与 `boundaryZones` 跨界像素提取消费）。
3. 渲染全部 `layer === 'behind'` 色块：若 `backdropKey.enabled`，通过 `computeBackdropMask` 只将油墨印在背景/天空像素上并让高对比主体浮在上方；否则按正常遮罩叠印。
4. 渲染全部 `layer === 'overprint'` 色块：按 `blendMode` + `opacity` + `textureBleed` 实现清澈专色油墨透出底图摄影质感。
5. 渲染全部 `boundaryZones`（**跨色块边界像素级材质突变**）：
   - 先限定至 `zone.shape`（rect / circle / polygon）几何边界；
   - 若 `zone.fillBackdrop === true`，先印一层专色油墨底；
   - 调用 `computeBoundaryMask` 提取区域内真实像素轮廓掩膜（带平滑反锯齿与去孤立噪点），并按 `effectMode` 写回像素：
     - `paper-knockout`：选中轮廓像素替换为 `silhouetteInkRole`（默认暖白纸色），未选中保留实景/底色；
     - `duotone-print`：按像素亮度做高对比度双色专色版画映射（`duotoneDarkRole` ↔ `duotoneLightRole`）；
     - `flat-silhouette`：选中的轮廓替换为干净专色平涂（`silhouetteInkRole`）。
6. 渲染全部 `layer === 'paper-cutout'` 暖白纸裁切形状（如底部斜切、阶梯角留白、圆角留白），确保留白边缘刀切般锋利。
7. 渲染全部 `lines`（精密瑞士几何细线：`arc` / `vertical` / `horizontal` / `diagonal` / `radial-bundle` / `accent-dot`），支持穿实景、过色块、落进暖白纸面。
8. 渲染程序化**哑光暖白棉纸纤维纹 + 轻微专色油墨颗粒**（基于确定性 PRNG 生成 256×256 无缝纹理贴图缓存，按 `fiberStrength` 和 `inkGrain` 以极轻柔的 `multiply`/`overlay` 叠合全画幅，确保纸感真实而不发脏）。
9. 渲染 `title`（现代无衬线英文标题：`Space Grotesk` / `Inter`，手动按 `trackingEm` 精确排字距，支持多行、对齐、两端延展细线 `flank-lines` / 底线 `underline` / 色块锚标 `accent-block`）。
10. 若 `compareSplit !== null`，左侧 `0..compareSplit` 绘制纯净原图 + 一条 1.5px 瑞士卷帘分割线与标签。
11. 若 `showGuides && selectedTarget`，仅在预览态绘制轻量虚线选中框（**高清导出 `exportPosterPngDataUrl` 强制 `showGuides: false, compareSplit: null`**！）。

---

## 5. 约束分级与量化视觉规格

### 5.1 约束分级（硬红线 vs 非阻断建议）
- **硬不变量（触发阻断/错误提示，严禁静默降级）**：
  1. 导入非图片或损坏图像文件 → 界面状态栏明确报 `[IMG_DECODE_FAILED]`，保留上一张有效画面，不白屏。
  2. 导入非法 JSON 或 `validatePosterDocument().ok === false` → 界面明确报 `[DOC_SCHEMA_INVALID]` 及首条错误路径，拒绝覆盖当前状态。
  3. 导出 PNG 必须是精确 2:3 整数尺寸（默认 `2000×3000` 或 `1200×1800`），且输出有效 `data:image/png;base64,`（头魔数 `\x89PNG`）与非全单色像素。
  4. 离线产物 `index.html` 内外网请求数为 `0`（不含 `http://` / `https://` 资源外链，零 console error / pageerror）。
- **非阻断经验提示（`advisory`）**：
  - 英文标题建议 2–4 个词（≤ 24 字符）；若超长仅显示柔和提示不阻断用户输入。
  - 若上传图片长宽比偏横幅（`w/h > 1.3`），提示用户可拖动画布自由微调竖幅取景框。

### 5.2 开物瑞士画室 UI 量化视觉规格（Worker 3）
- **色彩令牌（浅色暖纸建筑画室风，1px 瑞士网格，克制零花哨）**：
  - 画廊台面背景：`#ECE7DD`
  - 控制面板底色：`#F7F4EE`
  - 卡片/输入底色：`#FFFFFF`
  - 1px 结构细线：`#D6CFC2`
  - 主墨色：`#1C1A17`，次墨色：`#666057`
  - 品牌朱红强调色：`#B93F26`（仅用于主导出按钮与激活指示点）
  - 报错朱赤色：`#B3261E`，成功松石色：`#1D6A52`
- **布局与断点**：
  - 顶栏高度 `52px`：左侧「开物 · 现代主义套印海报工坊」字标 + 4 套内置样片切换胶囊 + 「上传本地照片」按钮；右侧「原图对比开关」「复制 AI 提示词」「保存/导入配方」「导出高清 PNG (2000×3000)」。
  - `1440×900` 桌面态：主舞台左/中占 `1fr`（画布 2:3 居中自适应展示，四周留呼吸空隙，底部附简洁画布工具条：指针拖拽 / 吸管取靶色 / 卷帘对比滑杆 / 视图缩放与重置），右侧工艺控制栏固定 `360px`（5 组清晰标签/折叠抽屉：① 样片与取景 ② 构图拓扑与 5 色油墨 ③ 跨界材质突变 ④ 精密细线与纸纹 ⑤ 英文标题与导出）。
  - `768×1024` 平板态：自动切换为上下堆叠布局，无横向滚动条（`scrollWidth <= clientWidth`）。
- **DOM 稳定测试锚点（`SPEC_VERIFY_GATE` 强绑定）**：
  - `[data-testid="poster-canvas"]`（主预览 `<canvas>`）
  - `[data-testid="sample-btn-bridge-maples"]`, `window-cat`, `ginkgo-eaves`, `alpine-steeple`
  - `[data-testid="upload-photo-input"]`（隐藏/可见 `<input type="file" accept="image/*">`）
  - `[data-testid="compare-toggle"]`（原图↔海报卷帘对比开关）
  - `[data-testid="topology-select"]`（6 大构图拓扑切换）
  - `[data-testid="title-input"]`（英文标题输入框）
  - `[data-testid="export-png-2k"]`（导出 2000×3000 PNG 按钮）
  - `[data-testid="copy-prompt-btn"]`（复制 Cooper AI 提示词按钮）
  - `[data-testid="import-json-input"]`（工程配方 JSON 导入 input）
  - `[data-testid="studio-status"]`（显式状态/错误码展示条，含 `data-status-code`）

---

## 6. 100% 互斥文件归属矩阵与 DAG 合入序

| 施工分支 | 模型与档位 | 100% 独占写入白名单 | 依赖前置 |
| :--- | :--- | :--- | :--- |
| `sw-core-analyzer` (Worker 1) | `codex / gpt-6.3-astra / medium` (标准档) | `demos/swiss-overprint-studio/src/types.ts`<br>`demos/swiss-overprint-studio/src/analyzer.ts`<br>`demos/swiss-overprint-studio/src/presets.ts`<br>`demos/swiss-overprint-studio/tests/analyzer.test.ts` | 无（DAG 首位） |
| `sw-render-engine` (Worker 2) | `codex / gpt-6.3-astra / high` (标准档) | `demos/swiss-overprint-studio/src/renderer.ts`<br>`demos/swiss-overprint-studio/tests/renderer.test.ts` | 依赖 `src/types.ts`（合并时排在 Worker 1 之后） |
| `sw-studio-ui` (Worker 3) | `codex / gpt-6.3-astra / medium` (标准档) | `demos/swiss-overprint-studio/src/styles.css`<br>`demos/swiss-overprint-studio/src/ui.ts`<br>`demos/swiss-overprint-studio/src/main.ts`<br>`demos/swiss-overprint-studio/build.mjs`<br>`demos/swiss-overprint-studio/tests/verify-e2e.mjs` | 依赖 Worker 1 + Worker 2（合并后执行 `build.mjs` 生成 `index.html` 与 `build/` 副本） |

**任意两路写入白名单交集为空集（`∅`）。** 除 `build.mjs` 编译出的 `demos/swiss-overprint-studio/index.html` 由总控 `ctrl-swiss-overprint` 在末路合入后统一执行生成并提交外，施工分支严禁提交构建大产物或触碰白名单外任何文件。

---

## 7. 不可破坏红线与三栏归因口径

1. **零污染既有仓**：不改 `packages/`、`apps/`、`rust/`、`ctrl-kw37/`、`package.json`、`pnpm-lock.yaml` 与 31 套双轨模板。
2. **严禁单案硬编码覆盖用户通用能力**：4 套内置样片允许有精调默认初始配方，但用户上传任意本地照片时必须走 `analyzeImagePixels + generateAutoPosterDocument` 通用管线完成实时提色、分析与跨界像素转换，且在 E2E 验证中必须用**一张全新合成的异构测试图**验证通用能力！
3. **禁止静默降级吞错**：非法文件上传、非法 JSON 导入、导出失败必须通过 `[data-testid="studio-status"]` 明确暴露错误码。
4. **验收报告三栏独立归因**：① 源码/引擎实测与真机像素事实；② 视觉构图与排版主观审图提示；③ 工具/环境/运行时报错码。
