# 开物 v3.7 · 高颜值原画级 Live2D 彻底重构（Colab See-Through 拆层 + WebGL2 网格形变 + PSD 多层直导）总契约（`kw37-live2d-pro-v5`）

Status: Done · 2026-12-13 · 集成提交 `03a65ae`（基于 `kevincc/ctrl-kw37 @ e3888f4`）

---

## 1. 目标、非目标、实核基线与硬件边界

### 1.1 问题根因与终极目标
- **核心痛点**：上一轮 `live2d-cherry-kiss` 用手写 SVG 矢量路径绘制 Q 版简笔画纸片小人，与原片 `3456×1936` 厚涂二次元插画质感天壤之别（“太丑了”）；同时本机显卡为 **AMD Radeon RX 6800 XT (16GB, 无 CUDA)**，但本机已安装并鉴权就绪 **`google-colab-cli 0.8.0`（`colab.exe`，余额 `2787.06` compute units）**。
- **彻底换血的四大目标**：
  1. **彻底删除丑陋的 SVG 矢量 Q 版纸片小人**：以本机 `gflow` 原创高清厚涂二次元立绘（`duality-sweet.png` 闭眼 + `duality-obsess.png` 心瞳睁眼 + Wave 0 补生成第 3 态 `duality-fang.png` 微张嘴露小虎牙）结合 **Colab GPU 运行 SIGGRAPH 2026 SOTA `shitagaki-lab/see-through`（Apache-2.0）** 拆出的真分层透明部件 PNG + 标准 `.psd` 为视觉基底，把 Live2D 画质一步拉升到**顶级厚涂插画天花板**！
  2. **原生零外链 WebGL2 32×32 三角网格形变引擎（MIT 自研）**：参考 `zeikar/iki` (`@ikijs/engine`) 与 `Inochi2D` 架构，用纯 TypeScript + WebGL2 实现高清位图三角网格实时 2.5D 透视歪头（FFD 笼子变形）、胸腹呼吸起伏、发梢按顶点权重驱动的二阶物理阻尼弹簧波浪、GPU 片段着色器眼/口局部软蒙版多态无缝融合（闭眼 ↔ 心瞳睁眼、抿笑 ↔ 露小虎牙）、发光果冻心/泪滴粒子与 3D 鼠标视线/视差追踪（降级时 `<20ms` 切至 Canvas2D 并诚实显示当前后端）。
  3. **零依赖标准 `.psd` 多层导入器 + 任意高清单图 1 秒变 Live2D**：
     - 纯 TS 解析 8-bit RGB/RGBA（Raw & PackBits RLE）标准 `.psd` 多层文件（兼容 `See-Through` / Photoshop / CSP 拆出的图层），按语义自动映射骨骼部位；
     - 用户拖入**任意一张未拆层的普通二次元厚涂单图**，自动去背 + 自动生成面部/发丝/肩颈启发式 32×32 WebGL2 FFD 网格，立即可 60fps 呼吸/歪头/发丝飘动/鼠标跟视差，并完整封装进**双击即开的单文件离线 HTML** 与导出真 WebM 视频！
  4. **可复用 Colab `See-Through` 云端拆层管线 + MCP 工具 + 顺手修净遗留瑕疵**：
     - 沉淀一键 CLI (`scripts/v37/colab/decompose-seethrough.mjs`) 与原生 MCP 工具 `kaiwu_live2d_decompose`（完整模式 **18** 工具，v3.6 legacy 严格保持 **10** 工具兼容），用完自动 `colab stop` 释放 GPU，绝不触碰用户其他已有 Colab 会话（如 `letter-26dc41778027`）；
     - 顺手彻底消除 `ark-branch-bird`（及 `collage-cobalt-cosmos`）枯枝闭合内孔残留白洞，按 Advisory 分级校准单文件 HTML 冷开判定。

### 1.2 非目标与不可破坏边界
- 严禁把抖音第三方原图/原视频提交进 Git 或内嵌至单文件 HTML；Wave 0 送进 Colab `See-Through` 拆层的原画必须是我们自己 `gflow` 生成的原创 `duality-obsess.png` / `duality-sweet.png`！
- 严禁提交未获再分发许可的专有 Cubism Core SDK 二进制（继续保留 `@kaiwu/live2d-runtime` 已有授权插件口不变）。
- 不修改 v3.6 31 套模板、全仓 `3.6.0` 版本锚点、历史冻结目录与主仓 `master`（`19d54c3`）。
- 严禁触碰除专属 `-s kw37-seethrough` 以外的任何已有 Colab 会话。

---

## 2. 实核环境与冻结目录拓扑

已实核真实存在路径与 CLI：
- 本机 Colab CLI：`C:\Users\admin\AppData\Local\Programs\Python\Python313\Scripts\colab.exe`（`google-colab-cli==0.8.0`，子命令：`new`, `upload`, `exec`, `download`, `stop`, `sessions`, `usage`，支持 `--gpu L4|A100|T4`）；
- 本机显卡：`AMD Radeon RX 6800 XT`（WebGL2 / WebGPU 满血支持）；
- 现有包：`@kaiwu/live2d-runtime`、`@kaiwu/graphic-engine`、`@kaiwu/mcp-server`、`@kaiwu/workbench`、`rust/crates/kaiwu-cli`。

```text
assets/v37/editorial/live2d-parts/      # [Wave 0 产出] 原创厚涂 3 态帧 + Colab See-Through 拆出的 8~10 透明分件 PNG + manifest.json + sample.psd
scripts/v37/colab/
  seethrough_worker.py                  # [NEW] 运行在 Colab L4/A100/T4 VM 上的 See-Through (Apache-2.0) 拆层 + 分组打包脚本
  decompose-seethrough.mjs              # [NEW] 本地编排 CLI：colab new → upload → exec → download → colab stop（带 --dry-run）

packages/live2d-runtime/src/
  mesh-deform.ts                        # [NEW] 32×32 高密三角网格生成、2.5D 透视 FFD 笼子变形、发丝物理弹簧权重求解
  webgl-mesh-stage.ts                   # [NEW] 零外链 WebGL2 多层纹理网格形变 + GPU 局部眼/口 Alpha-Mask 融合 + Canvas2D 诚实降级
  psd-importer.ts                       # [NEW] 零依赖标准 Adobe .psd (8-bit RGB/RGBA Raw+RLE) 多层解析与语义自动绑骨器
  index.ts                              # 兼容原有全部导出 + 新增导出 WebGL2 网格引擎与 PSD 导入器

packages/graphic-engine/src/editorial/
  matting.ts                            # 新增可选 clearInteriorHoles 参数（彻底清除枯枝闭合白洞）
  cherry-kiss-rig.ts                    # 彻底移除丑陋 SVG 矢量小人，切换为高清厚涂原画多层网格纹理绑定
  packs/live2d-pack.ts                  # 绑定 live2d-parts 厚涂原画分件与三态表情贴图
  packs/ark-pack.ts                     # 修复 ark-branch-bird 枯枝内孔透明（multiply + 去白洞）

apps/workbench/src/v37/editorial/
  LayerCanvasStage.tsx                  # Live2D 模式直接挂载真 WebGL2 高清原画网格画布（60fps + 鼠标视线追踪 + 拖拽图层 + WebM 录制）
  EditorialStudio.tsx / LayerInspectorPanel.tsx / editorial.css  # 拖入 .psd 多层或单图自动变高颜值 Live2D + 显示 WebGL2/Canvas2D 实时后端徽标
```

---

## 3. 全量零省略数据 Schema（`schemaVersion: '3.7.3'`）

### 3.1 高清原画多层网格 Live2D 模型 Schema（`packages/live2d-runtime/src/mesh-deform.ts`）

```ts
export type Live2DPartRole =
  | 'bg_backdrop'
  | 'hair_back'
  | 'body_torso'
  | 'collar_clothes'
  | 'hands_gesture'
  | 'face_base'
  | 'eyes_state_a'    // 甜美闭眼局部纹理或对齐全图
  | 'eyes_state_b'    // 偏执心瞳睁眼局部纹理或对齐全图
  | 'mouth_closed'    // 抿笑嘴部纹理
  | 'mouth_open'      // 微张露小虎牙嘴部纹理
  | 'hair_left'
  | 'hair_right'
  | 'hair_front'
  | 'accessory'
  | 'fx_hearts_back'
  | 'fx_hearts_front';

export type MeshDeformPreset =
  | 'static'          // 仅做视差平移
  | 'breath-torso'    // 胸腹呼吸上下扩张与微仰
  | 'head-25d'        // 伪 3D 2.5D 透视旋转倾斜（左右边缘透视压缩、五官球面偏移）
  | 'hair-pendulum'   // 发根锚定(y=0 权重=0) → 发梢物理弹簧波浪摆动(y=1 权重=1)
  | 'hand-pulse'      // 双手比心弹性微缩放与轻摆
  | 'eye-morph'       // 仅在眼部软羽化椭圆蒙版区做 State A ↔ State B 平滑渐变融合
  | 'mouth-morph';    // 仅在唇部软羽化椭圆蒙版区做抿笑 ↔ 露虎牙平滑渐变融合

export interface Live2DSoftMask {
  cx: number;       // 归一化中心 X (0..1)
  cy: number;       // 归一化中心 Y (0..1)
  rx: number;       // 归一化 X 半径 (0.01..0.5)
  ry: number;       // 归一化 Y 半径 (0.01..0.5)
  feather: number;  // 边缘软羽化宽度 (0.05..0.8)
}

export interface Live2DTexturedMeshLayer {
  id: string;
  name: string;
  role: Live2DPartRole;
  assetKey: string;            // 指向 doc.assets[assetKey]（8-bit RGBA PNG Data URI）
  secondaryAssetKey?: string;  // 用于 eye-morph / mouth-morph 的目标态纹理键
  zIndex: number;              // 严格按底→顶渲染顺序
  visible: boolean;
  opacity: number;             // 0..1
  blendMode: 'normal' | 'screen' | 'multiply' | 'add';
  gridCols: number;            // 8..32，默认 24（核心头/发默认 32）
  gridRows: number;            // 8..32，默认 24（核心头/发默认 32）
  anchorX: number;             // 旋转与发根锚点 0..1
  anchorY: number;             // 0..1
  parallaxDepth: number;       // -1..1 鼠标 3D 视差深度
  deformPreset: MeshDeformPreset;
  swayAmplitude: number;       // 0..1 发丝/衣摆物理幅度
  softMasks?: Live2DSoftMask[]; // eye-morph（双目两椭圆）或 mouth-morph（唇部椭圆）精确软蒙版
  bounds: { x: number; y: number; width: number; height: number }; // 相对画布归一化位置
}

export interface Live2DWebGLStageTelemetry {
  backend: 'webgl2' | 'canvas2d-fallback';
  meshTriangleCount: number;
  activeLayerCount: number;
  lastFrameMs: number;
  fallbackReason?: string;
}
```

### 3.2 PSD 多层导入结果 Schema（`packages/live2d-runtime/src/psd-importer.ts`）

```ts
export interface ParsedPsdLayer {
  index: number;
  name: string;
  left: number;
  top: number;
  width: number;
  height: number;
  opacity: number;        // 0..1
  visible: boolean;
  blendModeKey: string;   // PSD 4-char key，如 'norm' / 'mul ' / 'scrn' / 'diff'
  inferredRole: Live2DPartRole;
  pngDataUri: string;     // 转换后的标准 8-bit straight RGBA PNG
}

export interface ParsedPsdDocument {
  width: number;
  height: number;
  bitDepth: 8;
  colorMode: 'RGB';
  layers: ParsedPsdLayer[];
  skippedUnsupportedLayers: Array<{ name: string; reason: string }>;
}
```

### 3.3 Colab `See-Through` 输出清单元数据 Schema（`assets/v37/editorial/live2d-parts/manifest.json`）

```ts
export interface SeeThroughPackManifestV1 {
  schemaVersion: '3.7.3';
  generator: 'shitagaki-lab/see-through' | 'gflow-3state-rig';
  sourceAsset: string;
  sourceSha256: string;
  colabGpuUsed?: string;      // 如 'NVIDIA L4' / 'Tesla T4'
  width: number;
  height: number;
  psdFile?: string;           // 本地导出的标准多层 .psd（不进单文件 HTML，仅留存资产目录供导入验收）
  parts: Array<{
    id: string;
    name: string;
    role: Live2DPartRole;
    file: string;             // 透明 RGBA PNG 相对文件名
    width: number;
    height: number;
    sha256: string;
    zIndex: number;
    bounds: { x: number; y: number; width: number; height: number };
  }>;
}
```

---

## 4. 冻结全局 API 与 MCP 工具契约（18 工具完整模式 + 10 工具 Legacy 兼容）

1. **`@kaiwu/live2d-runtime` 新增导出**：
   - `buildGridMesh(cols, rows)` & `deformMeshVertices(mesh, layer, state, timeSec)`
   - `mountWebGLLive2DStage(canvas, doc, layers, opts)` → `{ renderFrame(timeSec, pointer, overrides): Live2DWebGLStageTelemetry, resize(w, h), setLayers(layers), capturePngDataUri(), dispose() }`
   - `parsePsdBuffer(bytes: Uint8Array): Promise<ParsedPsdDocument>`
   - `psdToLive2DMeshLayers(psd: ParsedPsdDocument): { layers: Live2DTexturedMeshLayer[]; assets: Record<string, string> }`
   - `singleImageToLive2DMeshLayers(dataUri: string, width: number, height: number): { layers: Live2DTexturedMeshLayer[]; assets: Record<string, string> }`
2. **原生 Rust & TS `kaiwu-mcp` 新增 1 枚工具**（总计 **18** 工具；v3.6 legacy 发现仍严格返回 **10** 工具！`KAIWU_MCP_TOOL_NAMES` 仍精确保持 10 工具过 `check:arch`）：
   - **`kaiwu_live2d_decompose`**：入参 `{ imagePath: string, outDir: string, gpu?: 'L4' | 'A100' | 'T4', dryRun?: boolean }`；
     - `dryRun: true` 时离线校验输入图、`colab.exe` 路径与预期命令计划，返回 `plan` 不消耗 Colab 额度；
     - `dryRun: false`（默认）时调用 `scripts/v37/colab/decompose-seethrough.mjs` 执行 Colab GPU `See-Through` 拆层并回收 VM，返回 `manifestPath`、`psdPath` 与拆出的透明分件列表；若 Colab 不可用/鉴权失效显式返回错误码 `COLAB_UNAVAILABLE` / `COLAB_AUTH_REQUIRED`，**严禁静默伪造假拆层！**

---

## 5. 约束分级与量化视觉标尺

| 级别 | 约束项 | 硬量化标尺 |
| :--- | :--- | :--- |
| **硬不变量（阻断）** | **彻底清除丑陋 SVG 矢量小人** | `cherry-kiss-rig.ts` 中禁止再手绘简笔画矢量人物五官/头发路径；`live2d-cherry-kiss` 画面主体必须由**高清厚涂原画位图纹理 + WebGL2 24×24/32×32 三角网格**渲染！ |
| **硬不变量（阻断）** | **WebGL2 真网格形变 + 多态无缝融合** | 真 Chrome 实拍 `live2d-cherry-kiss` 需报告 `backend === 'webgl2'`、`meshTriangleCount >= 2000`；`t=0.14s`（闭眼/微张）/`t=2.85s`（睁眼心瞳）/`t=5.70s`（露小虎牙+发丝摆动）3 帧 PNG 像素哈希两两互异，且肉眼审图保持 **100% 厚涂原画清晰度无撕裂重影**！ |
| **硬不变量（阻断）** | **真 PSD 解析闭环（含负测）** | 传入真实多图层 `.psd`（由 Colab `See-Through` 或合成测试生成的标准 8-bit RGBA PSD）解析出 `layers.length >= 4` 并成功驱动 WebGL2 渲染；传入非 `8BPS` 损坏字节必须抛出 `INVALID_PSD` 不静默回退！ |
| **硬不变量（阻断）** | **Colab GPU 资源零泄漏** | `decompose-seethrough.mjs` 必须在 `try ... finally` 中无条件执行 `colab stop -s <session>`（仅停自身创建的专属会话名，严禁影响用户已有会话），防止烧光 compute units！ |
| **硬不变量（阻断）** | **枯枝内孔白洞清零** | `ark-branch-bird.png` 蓝色方块区域内的枯枝枝桠内孔必须 100% 透出克莱因蓝，零残留白色封闭块！ |
| **非阻断提示（Advisory）** | 单文件离线 HTML 冷开时间 | `file://` 首帧渲染时间记录至报告 `advisory` 栏（目标 `<= 450ms`，不因 500ms 误判阻断功能验收），同时对 16 套缩略图启用交错懒解码避免卡顿。 |

---

## 6. 100% 物理互斥文件归属矩阵与 DAG 依赖序

```mermaid
flowchart LR
  W0["Wave 0: gflow 补第3态厚涂 + Colab L4 实跑 See-Through 拆真分层 PNG & PSD"] --> A["Wave 1 · 01: kw37v5-colab-seethrough (high)"]
  W0 --> B["Wave 1 · 02: kw37v5-webgl-mesh-live2d (high)"]
  A --> M["ctrl-kw37 随到随合 → Tier 0"]
  B --> M
  M --> C["Wave 2 · 03: kw37v5-studio-upgrade (medium)"]
  C --> V["终局 Tier 1 联调 + 高颜值厚涂 Live2D 多帧/WebM/PSD导入实拍"]
```

| 序号 | 分支名 | 独占白名单（任意两路交集 = ∅） |
| :-: | :--- | :--- |
| 01 | `kw37v5-colab-seethrough` | `scripts/v37/colab/**`, `rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,mcp.rs,main.rs}`, `packages/mcp-server/src/{server.ts,index.ts}`, `tests/v37/EDITORIAL/colab-pipeline.test.ts`, `tests/v37/D07/tools.rs` |
| 02 | `kw37v5-webgl-mesh-live2d` | `packages/live2d-runtime/src/{mesh-deform.ts,webgl-mesh-stage.ts,psd-importer.ts,index.ts}`, `packages/graphic-engine/src/editorial/{cherry-kiss-rig.ts,matting.ts}`, `packages/graphic-engine/src/editorial/packs/{live2d-pack.ts,ark-pack.ts}`, `tests/v37/EDITORIAL/{webgl-live2d.test.ts,psd-importer.test.ts}` |
| 03 | `kw37v5-studio-upgrade` | `apps/workbench/src/v37/editorial/**`, `scripts/v37/{build-standalone-editorial-html.mjs,render-editorial-gallery.mjs}`, `skills/kaiwu-workbench/**` |

---

## 7. 不可破坏红线与三栏诚实口径
- 严禁开启 Codex `fast`/`ultrafast`/`priority`（全员 `codex / gpt-6.3-astra`，双配置保持 `service_tier = "default"`、`fast_mode = false`）；
- 严禁静默把 WebGL2 降级伪装成 WebGL2 通过，必须在遥测和 UI 明确显示 `WebGL2` 或 `Canvas2D Fallback`；
- 验收报告继续按 ① 客观实测事实 / ② 视觉与经验提示 / ③ 系统与协议状态三栏独立汇报。
