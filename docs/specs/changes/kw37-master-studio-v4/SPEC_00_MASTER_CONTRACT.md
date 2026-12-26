# 开物 v3.7 · 全量 16 套平面构成可编辑复刻 + Live2D 实时分层动效 + 风格 DNA 识别再创造总契约（`kw37-master-studio-v4`）

Status: Done · Verified · 2026-12-13 · 合入 `kevincc/ctrl-kw37 @ e0d77d9`（16 套 181 层可编辑复刻 + 60fps Live2D/WebM + 12 维风格 DNA 识别再创造 + MCP 17/10 工具）

---

## 1. 目标、非目标、基线锚点与只读边界

### 1.1 终极愿景与核心目标（回归开物正统路线）
以用户精选的 **3 组顶级样板全集**（已静音扒取全部高清原图与 Live2D 原视频至隔离参照目录，严禁入库）为蓝本，将开物 v3.7 从“3 套静态参数海报”升级为**真正的可编辑多图层平面构成 + Live2D 实时动效 + 风格 DNA 识别再创造引擎**，并直接封装为**零后端、零端口、双击即开的单文件离线 HTML 工作室**：

1. **可编辑多图层文档内核（`EditorialLayerDocV2`）**：
   - 打破旧版“5 个固定槽位写死 SVG”的局限，升级为任意数量独立图层的自由文档模型；
   - 每个图层支持独立几何变换（`x, y, width, height, scaleX, scaleY, rotation`）、透明度（`opacity`）、显隐（`visible`）、锁区（`locked`）、**真实混合模式（`normal | difference | multiply | screen | overlay | exclusion | color-dodge`）**、裁切遮罩（`clipPath` / **文字填充图形剪影**）、描边/偏移轮廓投影、以及完整 Z 轴重排与画布直选拖拽编辑；
   - 完整向后兼容旧版 `EditorialPosterSpecV1`（已有 46 项 Vitest 与 Rust 13 项测试零回归）。
2. **全量 16 套可编辑高保真母版（逐一对应全部原图与原视频，每个图层可改可拖可换图）**：
   - **家族 A · 舟式美学全集（4 套）**：完整复刻样板 1 视频中展示的全部 4 幅代表作——`ark-chronos`（《时序流转》真差值钟表 + 蓝轮廓天使 + 环绕四芒星链 + 蓝色文字填充飞鸟剪影 + 底部雪山）、`ark-crow-spire`（《鸦守孤堡 High Wall》）、`ark-seashell`（《拾贝 SEASHELL》双环路径文字）、`ark-branch-bird`（《枝头鸟》枯枝+蓝方块+对角斜线微字）；
   - **家族 B · 概念构成拼贴全集（11 套）**：逐一对应样板 2 图集中全部 11 张构成作品原图（`s2_collage_04..15`，跳过 2 张纯文字封面），覆盖中式民俗双联、克莱因蓝网格神像满月、猩红电青雕像银蛇、红影双生胎×青绿故障山水、Win95 赛博报错瀑布、明黄黑胶毛玻璃播放卡、红蓝鱼头月相×蓝白裂面、朱红钴蓝宫殿国士无双、黑白月相天使×鱼骨×同心圆白鸽、黑白反相莫比乌斯环、波普克莱因蓝放射射线；
   - **家族 C · Live2D 实时分层动效（1 套旗舰 + 通用 Live2D 分层驱动框架）**：复刻样板 3（`s3_duality` `1280×568` `7.125s` Live2D 原视频）真实动态——不再是两张静态切换，而是 **60fps 实时分层骨骼与物理微动**（呼吸起伏、发丝/刘海惯性摆动、眨眼与心瞳脉动、嘴型微张露虎牙↔抿笑周期、泪滴发光、双手比心微动、后景暗心/巨字与前景果冻心 3D 鼠标视差），支持播放/暂停/时间轴拖动/参数滑块调校与一键导出**动态单文件 HTML / 关键帧 PNG / WebM 视频**，并桥接仓内已有的 `@kaiwu/live2d-runtime` 授权 Cubism `.model3.json` 能力。
3. **风格 DNA 识别与再创造引擎（`StyleDnaProfileV1` → `composeFromStyleDna`）**：
   - 用户拖入**任意一张外部参考海报/插画/摄影作品**，零外网纯算法提取 **12 维风格 DNA 指纹**（K-Means 主/辅/高饱和撞色色板、明暗极性、对称/斜切/分栏/放射构图骨架、半调/网格/颗粒/扫描线高频纹理指纹、混合模式推荐、与 16 套母版 Top-3 相似度打分与可解释依据）；
   - 一键结合用户主体（自带智能自动去背）与用户文案，自动编译生成一份全新的**完整可编辑 `EditorialLayerDocV2` 原创作品**，支持多变体种子裂变与保存为自定义风格基因库。
4. **单文件双击即开离线 HTML 工作室 + 原生 MCP / Skill**：
   - 统一封装为 `D:\orca库\开物v3.7\build\开物v3.7-平面与Live2D创作工作室.html`（零后端、零端口、零外网、`file://` 双击即开）；
   - 原生 Rust + TS `kaiwu-mcp` 新增 `kaiwu_style_analyze` 与 `kaiwu_style_create`（完整模式 17 工具，v3.6 legacy 严格保持 10 工具兼容），同步升级 `skills/kaiwu-workbench/`。

### 1.2 非目标与边界
- 严禁将任何抖音原图/原视频（`scratch/originals/**`）提交至 Git 仓库或内嵌至产物 HTML；所有内置位图主体须为本机 `gflow` 原创去背资产或程序化 SVG/Canvas 资产。
- 不修改 v3.6 31 套双轨模板（`apps/workbench/templates/v34/**`）与 68 枚旧组件；不修改全仓 `3.6.0` 版本锚点（`package.json` / `Cargo.toml` / `SKILL.md` 的 `<!-- kaiwu-version: 3.6.0 -->`）。
- 不修改历史冻结目录：`docs/v37/evidence/**`、`docs/v37/release-matrix/**`、`docs/v37/status/**`、`docs/specs/changes/kaiwu-v37/**`。
- **只读基线锚定**：源仓 `D:\orca库\开物v3.7\ctrl-kw37`，分支 `kevincc/ctrl-kw37`，基准 SHA `2e2a2ea3e3436dd7e75056703d9857c343808dc2`；主仓 `master`（`19d54c3`）在终审签收前只读不改；旧仓 `D:\orca库\开物v3.6`、`D:\orca库\开物v3.5` 严禁触碰。

---

## 2. 冻结目录拓扑与包导出契约

已实核现有真实路径与包名（`@kaiwu/graphic-engine`、`@kaiwu/live2d-runtime`、`@kaiwu/mcp-server`、`@kaiwu/workbench`、`rust/crates/kaiwu-cli`）：

```text
packages/graphic-engine/
  package.json                          # 保持现有 exports，保留 "./editorial": "./src/editorial.ts"
  src/editorial.ts                      # 兼容导出 v1 全部符号 + 新增导出 v2 文档内核、16 套母版与风格 DNA
  src/editorial/
    schema.ts / primitives.ts / render.ts / templates.ts / matting.ts   # v1 完整保留零回归
    doc-schema.ts                       # [NEW] EditorialLayerDocV2 / LayerNode / BlendMode / PackMeta
    blend-primitives.ts                 # [NEW] 24 枚平面构成原语（含差值钟表、文字剪影、路径文字、Win95、莫比乌斯、波普射线等）
    doc-renderer.ts                     # [NEW] 多图层 SVG + 离线可交互 HTML 编译器与安全审计器
    index-v2.ts                         # [NEW] 16 套母版注册中心（ark 4 + collage 11 + live2d 1）与 v1→v2 双向适配器
    style-dna.ts                        # [NEW] 12 维风格 DNA 纯算法提取器（零外网）
    style-composer.ts                   # [NEW] StyleDna → 可编辑 EditorialLayerDocV2 变体再创造器
    packs/
      ark-pack.ts                       # [NEW] 舟式美学 4 套可编辑多图层母版
      collage-pack.ts                   # [NEW] 概念拼贴 11 套可编辑多图层母版
      live2d-pack.ts                    # [NEW] Live2D 甜蜜偏执可编辑图层 + 骨骼绑定位母版

packages/live2d-runtime/
  src/index.ts                          # 保留 openPreview/openPerformance/openLipSync + 新增导出程序化 Live2D 引擎
  src/procedural-rig.ts                 # [NEW] 60fps 通用分层 Live2D 骨骼/物理弹簧/眨眼/口型/视差求解器
  src/cherry-kiss-rig.ts                # [NEW] 复刻 7.125s 《CHERRY KISS》完整参数曲线与时间轴预设
  src/video-export.ts                   # [NEW] 关键帧 PNG 序列导出 + 浏览器原生 MediaRecorder WebM 录像导出

rust/crates/kaiwu-cli/src/
  editorial.rs                          # 保持 v1 100% 兼容
  editorial_v2.rs                       # [NEW] Rust 端 16 套母版目录、风格 DNA 分析与再创造命令/MCP 实现
  mcp_tools.rs / mcp.rs / main.rs       # 扩展至 17 工具（legacy 严格保留 10 工具）

apps/workbench/src/v37/editorial/
  EditorialStudio.tsx / editorial.css / standalone.tsx  # 升级为全功能可编辑多图层画布 + Live2D 舞台 + 风格 DNA 实验室
  LayerCanvasStage.tsx                  # [NEW] 画布直选、鼠标拖拽移动/缩放/旋转、参考对齐线与 Live2D 实时驱动
  LayerInspectorPanel.tsx               # [NEW] 选中图层属性精调（坐标/缩放/旋转/不透明度/混合模式/文案/自动去背）
  StyleDnaLabPanel.tsx                  # [NEW] 上传任意参考图→12 维风格 DNA 卡片→一键按此风格再创造与变体裂变
```

---

## 3. 全量零省略数据 Schema（`schemaVersion: '3.7.2'`）

### 3.1 可编辑多图层文档 Schema（`packages/graphic-engine/src/editorial/doc-schema.ts`）

```ts
export type BlendMode =
  | 'normal'
  | 'difference'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'exclusion'
  | 'color-dodge';

export type TemplateFamily = 'ark' | 'collage' | 'live2d';

export type EditorialPackTemplateId =
  // 家族 A：舟式美学全集（4 套）
  | 'ark-chronos'
  | 'ark-crow-spire'
  | 'ark-seashell'
  | 'ark-branch-bird'
  // 家族 B：概念构成拼贴全集（11 套，一一对应 s2_collage_04..15 原作品）
  | 'collage-crimson-shrine'
  | 'collage-cobalt-cosmos'
  | 'collage-scarlet-hands'
  | 'collage-twin-landscape'
  | 'collage-win95-cyber'
  | 'collage-yellow-vinyl'
  | 'collage-duotone-fish'
  | 'collage-guoshi-palace'
  | 'collage-mono-dove-grid'
  | 'collage-mobius-invert'
  | 'collage-pop-rays'
  // 家族 C：Live2D 实时动效（1 套）
  | 'live2d-cherry-kiss';

export type LayerKind =
  | 'backdrop-gradient'
  | 'split-plane'
  | 'grid-mesh'
  | 'halftone-field'
  | 'astrolabe-dial'
  | 'mountain-silhouette'
  | 'subject-image'
  | 'text-block'
  | 'vertical-calligraphy'
  | 'path-ring-text'
  | 'clipped-text-silhouette'
  | 'stroked-display-type'
  | 'orbit-stars'
  | 'particle-flock'
  | 'glass-player-card'
  | 'win95-cascade'
  | 'vinyl-disc'
  | 'glitch-bands'
  | 'wave-landscape'
  | 'mobius-ribbon'
  | 'pop-rays'
  | 'palace-wave-motif'
  | 'accent-plate'
  | 'live2d-character';

export interface LayerTransform {
  x: number;        // 相对画布归一化中心坐标 0..1（允许 -0.5..1.5 出血）
  y: number;        // 相对画布归一化中心坐标 0..1（允许 -0.5..1.5 出血）
  width: number;    // 相对画布宽比例 0.02..2.0
  height: number;   // 相对画布高比例 0.02..2.0
  scaleX: number;   // 0.1..4.0，默认 1
  scaleY: number;   // 0.1..4.0，默认 1
  rotation: number; // 角度 -360..360，默认 0
}

export interface LayerOutlineEffect {
  enabled: boolean;
  color: string;       // Hex，如克莱因蓝 "#0B28FF" 或纯白 "#FFFFFF"
  offsetX: number;     // px 偏移，-40..40
  offsetY: number;     // px 偏移，-40..40
  strokeWidth: number; // px 描边/外扩宽度，0..32
  glowBlur: number;    // px 辉光模糊，0..48
}

export interface EditorialLayerNodeV2 {
  id: string;                // 唯一稳定 ID，如 "layer_dial_diff"
  name: string;              // 面向人类设计师的中文图层名，如 "差值罗马怀表"
  kind: LayerKind;
  euRole: 'backdrop' | 'bgTypography' | 'midSubject' | 'fgAccent' | 'fgTypography';
  visible: boolean;          // 默认 true
  locked: boolean;           // 主体锁区默认 true（支持显式解锁移动/换图，不可被批量清除）
  opacity: number;           // 0..1
  blendMode: BlendMode;      // 支持 difference / screen / multiply 等真实 SVG mix-blend-mode
  transform: LayerTransform;
  outline?: LayerOutlineEffect;
  parallaxDepth?: number;    // -1..1（Live2D / 鼠标 3D 视差深度，0 为静止）
  /** 各 LayerKind 专属强类型参数（禁止使用任意未校验脚本字符串） */
  props: Record<string, string | number | boolean | string[]>;
}

export interface EditorialLayerDocV2 {
  schemaVersion: '3.7.2';
  docId: string;
  templateId: EditorialPackTemplateId | 'custom-style-created';
  family: TemplateFamily;
  title: string;
  aspect: '3:4' | '16:9' | '1:1' | '9:16' | '21:9';
  width: number;
  height: number;
  polarity: 'dark' | 'vivid' | 'inverted';
  palette: {
    backdrop: string;
    backdropAlt: string;
    accent: string;
    accentSecondary: string;
    ink: string;
    inkMuted: string;
    stroke: string;
  };
  /** 严格按绘制顺序从底到顶排列（UI 图层面板逆序显示：顶→底） */
  layers: EditorialLayerNodeV2[];
  /** 可选：Live2D 实时动效配置（仅 family === 'live2d' 或用户开启微动时激活） */
  live2d?: Live2DRigSpecV1;
  /** 可选：若由“风格 DNA 识别再创造”生成，保留溯源指纹 */
  sourceStyleDna?: StyleDnaProfileV1;
  /** 资产表：assetKey -> 离线 data:image/...（支持原图与去背后图双存） */
  assets: Record<string, string>;
}
```

### 3.2 Live2D 实时分层骨骼与动作 Schema（`packages/live2d-runtime/src/procedural-rig.ts`）

```ts
export interface Live2DParamState {
  ParamBreath: number;       // 0..1 胸腹呼吸起伏
  ParamAngleX: number;       // -30..30 头部左右微偏
  ParamAngleY: number;       // -30..30 头部上下仰俯
  ParamAngleZ: number;       // -30..30 歪头摆角
  ParamEyeLOpen: number;     // 0..1 左眼开合（0 甜美闭眼 ↔ 1 心瞳睁眼）
  ParamEyeROpen: number;     // 0..1 右眼开合
  ParamMouthOpenY: number;   // 0..1 嘴部微张露虎牙 ↔ 抿笑
  ParamHairSway: number;     // -1..1 发丝物理惯性摆动（由二阶弹簧求解器驱动）
  ParamTearShimmer: number;  // 0..1 泪滴微颤与反光脉动
  ParamHeartGlow: number;    // 0..1 手势中心与前景果冻心呼吸发光强度
  ParamHandPulse: number;    // 0..1 双手比心微幅起伏
  ParamParallaxX: number;    // -1..1 鼠标/镜头水平视差
  ParamParallaxY: number;    // -1..1 鼠标/镜头垂直视差
}

export interface Live2DKeyframeTrack {
  param: keyof Live2DParamState;
  keyframes: Array<{ timeSec: number; value: number; easing: 'linear' | 'easeInOutSine' | 'spring' }>;
}

export interface Live2DRigSpecV1 {
  rigId: string;
  durationSec: number;        // 默认 7.125（精确对标原 Live2D 视频周期）
  fps: number;                // 默认 60（导出 WebM/序列帧可选 30/60）
  loop: boolean;              // 默认 true
  mouseTracking: boolean;     // 默认 true（离线 HTML 双击即响应鼠标 3D 视差与视线跟随）
  mode: 'procedural-layered' | 'cubism-model3'; // 支持程序化分层骨骼或本地授权 Cubism .model3.json
  expressionPreset: 'sweet-obsession-loop' | 'sweet-close' | 'intense-stare' | 'gentle-breathe';
  springStiffness: number;    // 发丝与心形二阶弹簧刚度，默认 140
  springDamping: number;      // 二阶弹簧阻尼，默认 14
  tracks: Live2DKeyframeTrack[];
  /** 分层部位绑定映射（将原图或分件图绑定至头部/头发/眼睛/嘴部/双手/前后景心形动画节点） */
  partBindings: {
    headLayerId: string;
    eyesOverlayLayerId?: string;
    mouthOverlayLayerId?: string;
    handsLayerId?: string;
    hairLeftLayerId?: string;
    hairRightLayerId?: string;
    backHeartsLayerId?: string;
    frontHeartsLayerId?: string;
  };
}
```

### 3.3 12 维风格 DNA 指纹与再创造 Schema（`packages/graphic-engine/src/editorial/style-dna.ts`）

```ts
export type CompositionSkeleton =
  | 'central-symmetrical'   // 对称中轴（时序流转 / 满月 / 双生胎）
  | 'diagonal-split'        // 斜切二分（明黄撞色 / 枯枝对角）
  | 'band-collage'          // 多联横幅分栏（四联星轨 / 莫比乌斯 / 鱼头双联）
  | 'radial-burst'          // 放射爆炸射线（波普克莱因蓝 / 放射满月）
  | 'framed-editorial'      // 画框留白构成（鸦守孤堡 / 拾贝）
  | 'depth-character-kv';   // 角色景深穿插 KV（甜蜜偏执 Live2D）

export interface StyleDnaProfileV1 {
  schemaVersion: '3.7.2';
  dnaId: string;
  sourceSha256: string;
  sourceDimensions: { width: number; height: number; aspectHint: '3:4' | '16:9' | '1:1' | '9:16' };
  /** 1-3 维：聚类色板与明暗对比 */
  palette: {
    dominantBackdrop: string;
    secondaryBackdrop: string;
    primaryAccent: string;
    secondaryAccent: string;
    ink: string;
    polarity: 'dark' | 'vivid' | 'inverted';
    contrastRatio: number;     // 1..21
    saturationScore: number;   // 0..1
  };
  /** 4-6 维：构图骨架、对称度与留白密度 */
  composition: {
    skeleton: CompositionSkeleton;
    symmetryScore: number;     // 0..1 左右对称度
    diagonalEnergy: number;    // 0..1 斜向边能量
    whitespaceRatio: number;   // 0..1 留白/均质底面积占比
    focalPoint: { x: number; y: number }; // 0..1 视觉重心
  };
  /** 7-9 维：高频纹理与图形原语指纹 */
  texture: {
    edgeDensity: number;       // 0..1 边缘线密度
    halftoneScore: number;     // 0..1 周期性半调网点能量
    glitchRowVariance: number; // 0..1 水平行错位/扫描线特征
    gridLineScore: number;     // 0..1 正交细网格/坐标特征
  };
  /** 10-12 维：推荐混合模式、推荐原语集、与 16 套母版 Top-3 匹配 */
  synthesis: {
    recommendedBlendMode: BlendMode;
    recommendedPrimitives: LayerKind[];
    topMatches: Array<{
      templateId: EditorialPackTemplateId;
      family: TemplateFamily;
      similarity: number;      // 0..1
      reason: string;          // 简体中文可解释匹配依据
    }>;
  };
}
```

---

## 4. 冻结全局 API 与 MCP 工具契约（17 工具完整模式 + 10 工具 Legacy 兼容）

1. **`@kaiwu/graphic-engine/editorial` 新增导出**：
   - `listEditorialPacks(): EditorialPackMeta[]`（精确返回 16 套母版元数据，按 `ark`(4) / `collage`(11) / `live2d`(1) 分组）；
   - `createEditorialDocV2(templateId: EditorialPackTemplateId, overrides?: Partial<EditorialLayerDocV2>): EditorialLayerDocV2`；
   - `renderEditorialDocSvg(doc: EditorialLayerDocV2): string`；
   - `renderEditorialDocHtml(doc: EditorialLayerDocV2, opts?: { interactive?: boolean; live2dAutoplay?: boolean }): string`；
   - `auditEditorialDocV2(doc: EditorialLayerDocV2): EditorialDocAuditResult`（含外链检查、锁区检查、图层坐标合法性、主体 Alpha 防膏药告警）；
   - `analyzeReferenceStyle(width: number, height: number, rgba: Uint8Array, sourceSha256?: string): StyleDnaProfileV1`；
   - `analyzeReferenceStylePng(dataUri: string): Promise<StyleDnaProfileV1>`；
   - `composeFromStyleDna(dna: StyleDnaProfileV1, input: { title: string; subtitle?: string; backdropWord?: string; subjectDataUri?: string; autoMatte?: boolean; seed?: number; aspect?: EditorialLayerDocV2['aspect'] }): Promise<EditorialLayerDocV2>`。
2. **原生 Rust & TS `kaiwu-mcp` 新增 2 枚一级工具**（总计 **17** 工具；`legacy=true` 仍严格保持 10 工具，`KAIWU_MCP_TOOL_NAMES` 仍精确保持 10 工具过 `check:arch`）：
   - **`kaiwu_style_analyze`**：入参 `{ imagePath: string }`（只读本地已授权图片），返回完整 `StyleDnaProfileV1` JSON（含 Top-3 母版相似度与可解释依据）；
   - **`kaiwu_style_create`**：入参 `{ referenceImagePath?: string, styleDna?: StyleDnaProfileV1, subjectImagePath?: string, title: string, subtitle?: string, backdropWord?: string, aspect?: string, autoMatte?: boolean, seed?: number, outDir: string }`，离线执行风格提取 → 主体自动去背 → 编译全新可编辑 `EditorialLayerDocV2` 并落盘 `doc.json`、`poster.svg`、`poster.html`（单文件双击即开）。
   - 同时扩展 `kaiwu_editorial_list` 支持可选 `includePacks: true` 返回全部 16 套母版，`kaiwu_editorial_render` 支持传入任意 16 套 `templateId`！

---

## 5. 约束分级与量化视觉/工程规格

| 级别 | 约束类别 | 精确量化标尺 |
| :--- | :--- | :--- |
| **硬不变量（阻断）** | 零外网 / 零外部字体脚本 | 离线 Chrome `file://` 打开单文件 HTML 与 16 套导出产物：`externalRequests.length === 0`、`consoleErrors.length === 0`、`pageErrors.length === 0` |
| **硬不变量（阻断）** | 混合模式真实渲染 | `ark-chronos` 钟表层必须输出真实 `mix-blend-mode:difference`；文字填充剪影必须输出真实 `<clipPath>` 矢量裁切，严禁硬劈卡片穿模 |
| **硬不变量（阻断）** | 全图层可编辑性 | 16 套母版每套至少包含 **6~16 个独立 `EditorialLayerNodeV2`**；任意非锁区图层修改 `x/y/scale/rotation/opacity/blendMode/visible` 必须在 SVG 输出中产生确定性变化 |
| **硬不变量（阻断）** | Live2D 真实 60fps 微动 | `live2d-cherry-kiss` 在 `t=0.2s` 与 `t=2.85s` 与 `t=5.5s` 三个时间点渲染出的 SVG/Canvas 帧哈希必须**互不相同**（证明真的在动，非死图冒充！），且头/眼/口/心形参数曲线连续无跳变 |
| **硬不变量（阻断）** | 风格 DNA 非随机硬编码 | 对暗黑高对比参考图（如蓝黑星轨）与极简白底参考图（如白底拾贝）调用 `analyzeReferenceStyle`，必须准确区分 `polarity`（`dark` vs `inverted`）且 Top-1 匹配落在对应视觉家族，并由负测校验拒绝损坏图像输入 |
| **非阻断提示（Advisory）** | 主体透明体检 | 上传不透明矩形底图时默认开启自动去背；若用户手动关闭去背，仅显示醒目提示 `OPAQUE_SUBJECT_BOX` 不静默吞错也不强删用户原图 |
| **非阻断提示（Advisory）** | 离线冷开性能 | 单文件离线 HTML 工作室 `file://` 首次打开首帧目标 `<= 400ms`（16 套母版按需懒实例化，禁止启动时一次性全量解码全部资产） |

---

## 6. 100% 物理互斥文件归属矩阵与 DAG 合入依赖序

```mermaid
flowchart LR
  W0["Wave 0 基线 + gflow 原创主体准备"] --> K["01: kw37v4-layer-kernel (high)"]
  W0 --> A["02: kw37v4-ark-pack (high)"]
  W0 --> C["03: kw37v4-collage-pack (high)"]
  W0 --> L["04: kw37v4-live2d-engine (high)"]
  W0 --> S["05: kw37v4-style-dna (high)"]
  K --> M1["ctrl-kw37 合入 01 → Tier 0"]
  M1 --> M2["随到随合 02/03/04/05 → 各自 Tier 0"]
  A --> M2
  C --> M2
  L --> M2
  S --> M2
  M2 --> U["Wave 2 · 06: kw37v4-studio-html (medium)"]
  U --> V["终局 Tier 1 联调 + 16套/Live2D/风格创造实拍"]
```

| 序号 | 分支名 | 独占白名单（任意两路交集 = ∅） |
| :--- | :--- | :--- |
| 01 | `kw37v4-layer-kernel` | `packages/graphic-engine/src/editorial/{doc-schema.ts,blend-primitives.ts,doc-renderer.ts,index-v2.ts}`, `packages/graphic-engine/src/editorial.ts`, `packages/graphic-engine/package.json`, `tests/v37/EDITORIAL/doc-kernel.test.ts` |
| 02 | `kw37v4-ark-pack` | `packages/graphic-engine/src/editorial/packs/ark-pack.ts`, `tests/v37/EDITORIAL/ark-pack.test.ts` |
| 03 | `kw37v4-collage-pack` | `packages/graphic-engine/src/editorial/packs/collage-pack.ts`, `tests/v37/EDITORIAL/collage-pack.test.ts` |
| 04 | `kw37v4-live2d-engine` | `packages/live2d-runtime/src/{procedural-rig.ts,cherry-kiss-rig.ts,video-export.ts,index.ts}`, `packages/graphic-engine/src/editorial/packs/live2d-pack.ts`, `tests/v37/EDITORIAL/live2d-rig.test.ts` |
| 05 | `kw37v4-style-dna` | `packages/graphic-engine/src/editorial/{style-dna.ts,style-composer.ts}`, `rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,mcp.rs,main.rs}`, `packages/mcp-server/src/{server.ts,index.ts}`, `tests/v37/EDITORIAL/style-dna.test.ts`, `tests/v37/D07/tools.rs` |
| 06 | `kw37v4-studio-html` | `apps/workbench/src/v37/editorial/**`, `apps/workbench/standalone-editorial.html`, `scripts/v37/{build-standalone-editorial-html.mjs,render-editorial-gallery.mjs}`, `skills/kaiwu-workbench/**` |

> **说明**：Wave 0 获批后由 Master 使用本机 `gflow` 预先生成并去背 6~8 张高频原创透明核心素材（黑乌鸦、海螺、苍劲枯枝、中式雕像、白鸽剪影、双手雕塑、二次元分层表情/发丝组件）落盘 `assets/v37/editorial/packs/` 并写入 `manifest.json`（零版权隐患），全部 Wave 1 分支只读引用该清单。

---

## 7. 不可破坏红线与三栏归因口径
1. **绝对禁止**：严禁开启 Codex `fast` / `ultrafast` / `priority` 或修改 `service_tier`（全员锁定 `service_tier = "default"`、`fast_mode = false`）；严禁将 `scratch/originals/**` 任何第三方图写入仓库或导出产物；严禁静默降级吞掉解码/去背/Live2D 渲染/MCP 权限报错。
2. **三栏诚实归因**：所有验收报告与 `editorial-gallery-report.json` 必须独立分列 ① **实测客观指标**（尺寸、透明率、Live2D 帧差哈希、冷开 ms、退出码） ② **设计经验提示**（如 `OPAQUE_SUBJECT_BOX` 告警、低对比提醒） ③ **系统/协议报错码**（零混写）。
