# SPEC 00 · 开物 v3.7 Phase 5：Live2D 颅面 2.5D × gflow NB3 零积分拆件 × 混编闭环全量总契约

- **Spec Slug**: `kw37-live2d-nb3-skull-p5`
- **Status**: `Proposed (Awaiting User Approval)`
- **Owner**: Master Architect (Orca Main Session)
- **Target Baselines（双基线严格隔离）**:
  - **主仓 `master`（`D:\orca库\开物v3.7`）** @ `1143d0eed144a7afe89495416ff953fddf93a3ef` → 仅承载 `Agent 04`（现代主义套印海报工坊 v2.5：`nano3` / 原生 `2:3` / `gflow image svg` 升级）与本 Spec 文档归档。
  - **开物 v3.7 集成分支 `kevincc/ctrl-kw37`（`D:\orca库\开物v3.7\ctrl-kw37`）** @ `dda61a6923f20ae36b0aa32ed7fd6998ffe52941` → 承载 `Agent 01 / 02 / 03 / 05 / 06 / 07`（Phase 5 Live2D 颅面引擎、Physics3/ARKit52/FFT 口型、`gflow image layers` 四轮拆件 + SIFT QA、原生 D3D11 桌宠 + 全息闪卡、MCP/工作台集成、Rig QA 量化视觉闭环与 Skill 沉淀）。

---

## 1. L0 本体公式、目标与不可破坏红线

### 1.1 L0 核心公式
> `任意单张立绘 / 实拍图 → 本机 gflow 0.118.0（NB3 0 积分原生拆层 × SIFT 预乘配准 × 遮挡门禁）⊥ SkullSurface 颅面 2.5D × 可 Seek Physics3 × 本地 ARKit52/FFT 口型 → WebGL2 ⊥ 原生 D3D11 桌宠/壁纸 ⊥ 离线闪卡 ⊥ Rig QA 视觉量化闭环`

### 1.2 全量 6 大工程目标（全部落地，零裁减）
1. **颅面 2.5D 与二次元渲染代际跃升（`Agent 01`）**：
   - 将 `langcore-live2d-studio` PR `#253` 验证有效的纯数学几何与渲染架构原生落地到开物 `packages/live2d-runtime`：
     - `SkullSurface` 颅面轮廓逐行重塑（`face_base` alpha 轮廓扫描 + 15 行 `TURN_NEAR`/`TURN_FAR` 5×2 查表 + `0.35*w0` 防折叠保护 + 抬头 U 形下颌 + `TILT_UP=0.154 / TILT_DOWN=0.906` + 远侧眼透视收窄至 ~53%）；
     - 4×4 三次贝塞尔曲面 FFD（零 GC `evalCubicWarpDeltaInto`）与 1D 贝塞尔路径变形；
     - 数据驱动 3×3 九轴头转（`head9Axis` 组级/部件级叠乘 + `angleOpacity` + `zShiftByAngleX` 稳定排序防远侧耳发穿帮）；
     - 统一 `Body → Neck → Head` 6DoF 身体场（$C^1$ 连续零颈缝）；
     - WebGL2 FBO 1px `fwidth` 软裁抗锯齿、7 层果冻眼分级视差 + 上睫毛逐列贴缘弯曲、6 形 AIUEO + VBridger 等宽唇线（雅可比逆转置）、着色器鼻侧折线、颌挂颈影（`jawY-2` 正片叠底）以及二次元三件套（**透刘海 68% 眉 / 28% 上睫毛 / 动态刘海额头投影**）。
2. **确定性可 Seek Physics3 + 本地 ARKit 52 隐私面捕 + FFT 共振峰口型（`Agent 02`）**：
   - **Physics3 多段耦合摆锤**：保留开物 240Hz 窗口确定性 Seek 优势（导视频逐帧 100% 可复现），扩展 11 条 N 节级联耦合摆锤链 + 2D 软体局部场；
   - **离线 MediaPipe ARKit 52 6DoF 隐私面捕**：以离线本地 WASM + `face_landmarker.task`（零外网 CDN）+ 逐通道分级 One-Euro 自适应滤波 + 默认隐私点云模式，替换原有易漂移的 64×48 YCbCr 肤色质心追踪（资源缺失时显式报 `MEDIAPIPE_MODEL_MISSING`，绝不静默降级）；
   - **FFT 5 频段共振峰/擦音口型同步**：保留 `VoiceGrant` 强鉴权与微秒精确回放，新增 2048-pt FFT 5 频段分析、滞回 VAD 语音岛、42ms 前瞻、擦音闭口抑制与 AIUEO / VBridger 5 维细微口鼻驱动。
3. **本机 `gflow 0.118.0` 零积分四轮 NB3 自动拆件 + OpenCV SIFT 配准 + 遮挡硬门禁（`Agent 03`）**：
   - 以本机 `gflow image layers`（Nano Banana 3 Image Extract，`0 Veo credits`，无需另配 `GEMINI_API_KEY`）替代外部 API Key 跑通 4 轮精细拆件（P1 全身 6 层 → P2 五官 5 层 ∥ P3 头发+脸后暗影补片 5 层 → P4 眼睛 6 层 + 左右自动分列 `_R/_L` + 长鬓发拼接）；
   - 本机 `cv2 5.1.0` + `numpy 2.5.5` + `PIL 12.3.0`（265KF 20 核）执行 **6000 点 SIFT + RANSAC 预乘 float32 RGBA 配准**（消除缩放偏移与黑边）+ **`check_rear_hair` 脸后遮挡洞硬阻断 QA** + `rear_hair.png` / `compare.jpg` / `contact.jpg` / `manifest.json` 输出；
   - 同步把既有 `auto-rig-scene.py` / `auto-rig-headrig.py` 从即将于 `2026-12-22` 退役的 `nano-pro` 升级支持 **`nano3`（`BELUGA_THINKING_MED`）**。
4. **现代主义套印海报工坊 v2.5 满血 `gflow 0.118.0` 升级（`Agent 04`，主仓 `master`）**：
   - 接入 **`nano3`（默认推荐）**、**原生 `2:3` 竖幅比例**、`--thinking-level (low|medium|high)` 与 **`nano-pro` 退役提示**；
   - 接入 **0 积分 `gflow image svg`（`/api/gflow/generate-svg`）**，支持一键生成文字与几何色块可二次编辑的结构化分层 SVG 现代主义海报并支持 SVG / 2K PNG 双导出。
5. **原生 C++20 D3D11 透明桌宠 + 离线全息/SAR 立体闪卡导出（`Agent 05`）**：
   - 在 `native/kaiwu-motion-engine/` 增加零 Electron 冗余的原生透明置顶桌宠宿主（DirectComposition / Layered Window、alpha 像素点击穿透、`Ctrl+左键` 切换穿透、托盘菜单、滚轮缩放与 `pet-dry-run` 测试命令），严守 `KM_ABI_VERSION = 1u`；
   - 新增 WebGL2 全息 / SAR 立体闪卡渲染器与零外网单文件离线 HTML + `.sarcard.json` 导出。
6. **工作台与 MCP 全链路集成 + 自动化 Rig QA 视觉量化闭环 + Skill 沉淀（`Agent 06` & `Agent 07`）**：
   - **严守 MCP 工具总数 Full=19 / Legacy=10 红线**：通过扩展既有 `kaiwu_live2d_decompose` 与 `kaiwu_scene_motion_render` 参数枚举接入全部新能力，并同步 Rust `mcp_tools.rs`；
   - 工作台 Live2D 舞台新增 9 轴/颅面开关、ARKit 52 隐私点云开关、AIUEO 六口型测试条、零积分本地拆件触发与闪卡/桌宠导出入口；
   - 落地 `rig-qa-matrix.mjs`（Playwright + 真 Chrome + RX 6800 XT 硬件 WebGL2 + `ffmpeg`），自动渲染 5×5 转头俯仰矩阵、15°/30° 转头、±23° 俯仰、眨眼、AIUEO 六口型对照与 6 项量化几何指标 JSON（复刻 GPT-6.3 Astra Persistent 调参闭环），并沉淀为本地技能文档 `skills/kaiwu-workbench/references/live2d-nb3-skull-sop.md`。

### 1.3 不可破坏红线（三处同步锁定：`SPEC_00` / 各 `SPEC_AGENT` / `SPEC_VERIFY_GATE`）
1. **版权与资产红线**：严禁将 `langcore-live2d-studio` 的任何受 CC BY-NC-ND 4.0 约束的角色素材（语核酱、AI 娘等）或第三方参考视频复制到开物仓库、交付物或测试夹具；全部测试与示例资产必须为 100% 原创程序生成或经授权本机 `gflow` 原创图。
2. **MCP 工具数红线**：`Full = 19 / Legacy = 10 / KAIWU_MCP_TOOL_NAMES = 10` 保持不变，新增动作仅挂在既有 `kaiwu_live2d_decompose` 与 `kaiwu_scene_motion_render` 参数下。
3. **二进制与历史门禁零破坏**：`KM_ABI_VERSION = 1u` 保持向后兼容；严禁修改 `开物v3.7_知识与错题本_种子库.json`、`v3.6` 31 套双轨模板与冻结基线；严禁破坏 Phase 1–4 既有单测。
4. **环境隔离与零实费自动化测试**：自动化测试严禁改动用户真实 Windows 桌面壁纸、严禁污染用户 Chrome/全局配置、严禁消耗真实付费生图额度（只读 `gflow credits user`/`project list` 免费接口可实测，生图/拆层测试使用 `--gflow-stub` 隔离测试桩；仅在用户显式批准实机联调时跑单张 `0 Veo credits` `gflow image layers` 实拍）。
5. **禁止静默降级与三栏归因**：缺失 MediaPipe 本地权重报 `MEDIAPIPE_MODEL_MISSING`，`gflow` 断连/鉴权失效报 `GFLOW_NOT_FOUND` / `GFLOW_AUTH_EXPIRED`，后发破洞报 `REAR_HAIR_GAP_BLOCKED`，严禁吞错伪装通过。
6. **Codex 标准服务档全局硬锁定**：全部 Codex 派发统一 `gpt-6.3-astra`，锁定 `service_tier = "default"`、`fast_mode = false`，严禁开启 `fast`/`ultrafast`/`priority`。

---

## 2. 已实核本机硬件、依赖与源码锚点

| 类别 | 实核事实 | 精确路径 / 签名锚点 |
| :--- | :--- | :--- |
| **硬件** | Intel Core Ultra 7 265KF (20C) / 32 GB RAM / AMD Radeon RX 6800 XT (16 GB VRAM, D3D11/WebGL2, 无本地 CUDA) | `Win32_Processor` / `Win32_VideoController` |
| **CLI 工具** | `gflow 0.118.0` (`nano3`/`nano2`/`nano2-lite`, `2:3` 等 14 比例, `image layers` 0 credits, `image svg` 0 credits), `python 3.13`, `node 24.20.0`, `pnpm 12.23.0`, `cargo`, `ffmpeg`, `Chrome` | `C:\Users\admin\.local\bin\gflow.exe`, `D:\DevCache\bin\ffmpeg.exe` |
| **Python 依赖** | `cv2 5.1.0`（含 SIFT）、`numpy 2.5.5`、`PIL 12.3.0`（`scipy` 未安装，**严禁在任何脚本中 `import scipy`！**） | 本机全局 Python 3.13 |
| **开物 Live2D 源码** | `mesh-deform.ts` (L1–141), `webgl-mesh-stage.ts` (L1–548), `physics-spring.ts` (L1–116), `camera-head-tracker.ts` (L1–120), `lip-sync.ts` (L1–161), `headrig-*.ts`, `index.ts` (L1–29) | `ctrl-kw37/packages/live2d-runtime/src/` |
| **原生 D3D11 引擎** | `win32_host.hpp` (L1–24), `headrig_renderer.hpp` (L1–31), `cli_main.cpp`, `scripts/build.ps1`, `bin/kaiwu_motion.exe` | `ctrl-kw37/native/kaiwu-motion-engine/` |
| **MCP 与 UI 锚点** | `packages/mcp-server/src/server.ts` (L155–220 `motionInput`, L334 `kaiwu_scene_motion_render`, L338 `kaiwu_live2d_decompose`), `rust/crates/kaiwu-cli/src/mcp_tools.rs` (L288–303), `apps/workbench/src/v37/editorial/` | `ctrl-kw37/` |
| **海报工坊 v2** | `studio-server.mjs` (L1–329), `src/{types,presets,ui,main,styles}.*`, `build.mjs`, `tests/{server.test.ts,verify-e2e.mjs}` | `D:\orca库\开物v3.7\demos\swiss-overprint-studio\` |

---

## 3. 全量零省略核心数据 Schema（冻结契约）

### 3.1 颅面 2.5D、9 轴与 47 部件清单（`packages/live2d-runtime/src/skull-surface.ts` & `head9axis.ts`）

```ts
export interface FaceTurnConfigV1 {
  enabled: boolean;
  chinHeight: number;              // 0.5..1.5, default 0.98
  turnMaxRad: number;              // default 0.66 (~37.8 deg effective projection)
  turnSqueeze: number;             // default 0.717 (far-eye foreshortening)
  tiltUpWeight: number;            // default 0.154
  tiltDownWeight: number;          // default 0.906
  minRowWidthRatio: number;        // default 0.35 (anti-fold chin guard)
  eyeLCenter: readonly [number, number]; // normalized 0..1 canvas coords
  eyeRCenter: readonly [number, number];
  mouthCenter: readonly [number, number];
  collarTopY?: number;             // normalized 0..1 fixed collar top for neck shadow
  noseProfileLine: boolean;        // procedural nose contour crease in fragment shader
  lashBend: boolean;               // sclera-conforming upper eyelash bend on blink
  mouthUniformLine: boolean;       // Jacobian inverse-transpose uniform lip stroke
  translucentBrowAlpha: number;    // 0..1, default 0.68 over bangs
  translucentLashAlpha: number;    // 0..1, default 0.28 over bangs
  bangsShadowOpacity: number;      // 0..0.45, default 0.22 dynamic forehead shadow
}

export interface BezierGrid4x4Delta {
  dx: readonly number[]; // length === 16, row-major normalized canvas units
  dy: readonly number[]; // length === 16
}

export type Head9AxisKey =
  | 'center' | 'left' | 'right' | 'up' | 'down'
  | 'upLeft' | 'upRight' | 'downLeft' | 'downRight';

export type Head9AxisGroupId = 'hair' | 'head' | 'face' | 'accessory';

export interface Head9AxisNodeRig {
  bounds?: { x: number; y: number; width: number; height: number };
  exclude?: readonly string[];
  poses: Partial<Record<Head9AxisKey, BezierGrid4x4Delta>>;
}

export interface AngleAxisOpacityRule {
  minOpacity: number;    // 0..1
  maxOpacity: number;    // 0..1
  fadeInStart?: number;  // degrees -30..30
  fadeInEnd?: number;
  fadeOutStart?: number;
  fadeOutEnd?: number;
}

export interface ZShiftByAngleXRule {
  neg?: number;          // zIndex delta when ParamAngleX <= -threshold
  pos?: number;          // zIndex delta when ParamAngleX >= +threshold
  threshold: number;     // default 12, range 0..30
}

export interface Head9AxisSpecV1 {
  version: 1;
  enabled: boolean;
  parallaxScale: number; // 0..1, default 0.4
  groups: Partial<Record<Head9AxisGroupId, Head9AxisNodeRig>>;
  parts: Record<string, Head9AxisNodeRig>;
}

export interface Body6DofState {
  posX: number; // -1..1
  posY: number; // -1..1
  posZ: number; // -1..1 forward lean scale field
  bodyAngleX: number; // -15..15 deg
  bodyAngleY: number; // -15..15 deg
  bodyAngleZ: number; // -15..15 deg
}
```

### 3.2 可 Seek Physics3、ARKit 52 面捕与 FFT 口型（`Agent 02`）

```ts
export type Physics3ChainId =
  | 'hairFront' | 'hairSideL' | 'hairSideR' | 'hairBackL' | 'hairBackR'
  | 'ahoge' | 'headgear' | 'eyeJellyX' | 'eyeJellyY' | 'lashWiggle'
  | 'skirt' | 'ribbonL' | 'ribbonR' | 'tail';

export interface PendulumSegmentSpec {
  length: number;    // >= 0.35
  stiffness: number; // 15..200
  damping: number;   // 1.5..25
  reaction: number;  // 0..2.5 parent accel coupling
  scale: number;     // output gain
}

export interface Physics3ChainConfig {
  id: Physics3ChainId;
  segments: readonly PendulumSegmentSpec[]; // 1..3 coupled segments
  maxAngle: number;  // default 1.35 rad soft-stop bounce (-0.2)
}

export interface Physics3Snapshot {
  chains: Record<Physics3ChainId, readonly number[]>; // per-segment angle/offset
  bustOffsetX: number;
  bustOffsetY: number;
}

export interface Arkit52Frame {
  timestampMs: number;
  faceDetected: boolean;
  privacyMode: boolean;
  backend: 'mediapipe-gpu' | 'mediapipe-cpu' | 'fallback-centroid' | 'unavailable';
  errorCode?: 'MEDIAPIPE_MODEL_MISSING' | 'CAMERA_UNAVAILABLE' | 'TRACKER_INIT_FAILED';
  headEulerDeg: { yaw: number; pitch: number; roll: number };
  body6Dof: Body6DofState;
  params: {
    eyeLOpen: number; eyeROpen: number;
    eyeLSmile: number; eyeRSmile: number;
    eyeBallX: number; eyeBallY: number;
    browLY: number; browRY: number; browLAngle: number; browRAngle: number;
    mouthOpenY: number; mouthForm: number; mouthFunnel: number; mouthPucker: number;
    mouthX: number; mouthPress: number; mouthShrug: number;
    mouthUpperUp: number; mouthLowerDown: number;
    cheekPuff: number; noseSneer: number; tongueOut: number;
  };
  landmarks2d?: Float32Array; // 478 * 2 normalized points for privacy wireframe rendering
}

export type VisemeVowel = 'REST' | 'A' | 'I' | 'U' | 'E' | 'O';

export interface FormantLipSyncFrame {
  openY: number;        // 0..1 (reduced by sibilance 1 - 0.42*sib)
  form: number;         // -1..1 (I/E wide vs O/U round)
  funnel: number;       // 0..1 (O)
  pucker: number;       // 0..1 (U)
  sibilance: number;    // 0..1 (4200..8200 Hz energy)
  vowel: VisemeVowel;
  voiced: boolean;
}
```

### 3.3 四轮 NB3 零积分拆件与 SIFT QA 契约（`Agent 03`）

- CLI 入口：`python scripts/v37/motion/nb3-gflow-split.py --image <path> --out-dir <dir> [--project <id>] [--dry-run] [--gflow-stub <script>] [--no-rear-hair] [--json]`
- 4 轮顺序：`p1_body` (全图 pad → 背景/后发/身体/双臂/完整头/头饰) → 并发 `p2_face` (P1 头框 1536px 裁剪 → 裸脸/眉/眼/鼻嘴) & `p3_hair` (同框 → 刘海/左鬓/右鬓/脸后暗影补片) → `check_rear_hair` 遮挡洞硬门禁 → `p4_eyes` (P2 眼框 1536px 裁剪 → 眼白/完整虹膜/高光/上睫毛/下睫毛 + 左右中线切分 `_R/_L`)。
- 强制输出结构：
  - `parts/00_background.png` … `15_headwear.png`（全画布统一像素坐标 RGBA PNG）
  - `qa/rear_hair.png`（4 格左/正/右偏转硬检卡）、`qa/rear_hair.json`（`missingPixels`, `patchedByP3`, `lumaDelta`, `passed`）
  - `qa/compare.jpg`（左原图 / 右叠回图）、`qa/contact.jpg`（洋红底总览）
  - `manifest.json`（含 `schemaVersion: "3.7.6-nb3-pack"`, `siftInliers`, `restackDiffCharacter`, `parts[]` 完整像素包围盒与 `pivot`）
- 报错码：`GFLOW_NOT_FOUND` / `GFLOW_AUTH_EXPIRED` / `NB3_LAYER_COUNT_MISMATCH` / `REAR_HAIR_GAP_BLOCKED` / `SIFT_LOW_INLIERS`。

### 3.4 现代主义套印海报工坊 v2.5 扩展契约（`Agent 04`，主仓 `master`）

- `GflowModelId` 扩展为：`'nano3' | 'nano2' | 'nano2-lite' | 'nano-pro'`（默认 `'nano3'`，`nano-pro` 在 UI 显式标注「将于 2026-12-22 退役」）。
- `GflowAspectId` 扩展为：`'2:3' | '3:4' | '9:16' | '1:1' | '4:3'`（默认 `'2:3'` 原生匹配海报比例）。
- `GflowThinkingLevel = 'low' | 'medium' | 'high'`（默认 `'medium'`）。
- 桥接服务新增路由 `POST /api/gflow/generate-svg`：调用 `gflow image svg <prompt> --image <refPath> --aspect <aspect> --embed --out-dir <outDir> --json`，返回结构化分层 SVG 文本（经安全 XSS 清洗：剥离 `<script>` 与 `on*=` 事件属性）及附带光栅层清单，前端支持 SVG 内 `<text>` 节点原地编辑与 SVG / 2000×3000 PNG 双导出。

### 3.5 原生 D3D11 透明桌宠 & 全息/SAR 闪卡契约（`Agent 05`）

- `kaiwu_motion.exe` 新增 CLI 子命令（`KM_ABI_VERSION = 1u` 不变）：
  - `kaiwu_motion.exe pet --project <path> [--width 480] [--height 640] [--click-through] [--dry-run]`
  - `--dry-run` 模式验证窗口样式标志（`WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_NOACTIVATE`）、DirectComposition / Premultiplied Alpha 管线初始化与热键注销，不弹真实持久窗口，供 CI 零干扰验证并退出 `0`。
- `HoloCardProjectV1`（`schemaVersion: "3.7.6-holocard"`）：包含 `roleLayerSource`（关联 Live2D/HeadRig 工程）、`foilPreset: 'prism-rainbow' | 'gold-etch' | 'cyber-scan' | 'matte-museum'`、`tiltMaxDeg: 18`、`depthParallax: 0..1`，导出零外网单文件离线 HTML 与可重开 `.sarcard.json`。

### 3.6 Rig QA 视觉量化闭环契约（`Agent 07`）

- `node scripts/v37/motion/rig-qa-matrix.mjs --project <path> --out-dir <dir> [--compare <baselineProject>] [--record-mp4]`
- 固定机位渲染输出：
  - `qa-matrix-5x5.png`（`Yaw ∈ {-30,-15,0,+15,+30}` × `Pitch ∈ {-23,-12,0,+12,+23}`）
  - `qa-expressions-strip.png`（Neutral / Turn ±15° / Pitch ±23° / Blink / Smile / AIUEO 六口型）
  - `qa-metrics.json`（6 项客观几何指标：`farEyeWidthRatio`, `nearEyeWidthRatio`, `jawShiftRatio`, `pitchChinStretchRatio`, `eyeLineTiltErrorDeg`, `neckSeamCrackPx`；硬红线：`neckSeamCrackPx === 0`、15° 时 `0.45 <= farEyeWidthRatio <= 0.72`）。

---

## 4. 两波 7 路 100% 物理互斥白名单与 DAG 合入序

### Mega-Wave 1（4 路并发 · 总控 `ctrl-kw37-p5-w1` · `antigravity/gemini-4-neon/high`）

| 路号 | 分支 `--name` | 基线仓库 | 模型与档位 | 100% 独占写入白名单 |
| :--- | :--- | :--- | :--- | :--- |
| 01 | `p5-skull-webgl2` | `ctrl-kw37` | `codex / gpt-6.3-astra / high` (default) | `packages/live2d-runtime/src/{bezier-ffd.ts,head9axis.ts,skull-surface.ts,body-6dof.ts,mesh-deform.ts,webgl-mesh-stage.ts}`<br>`tests/v37/EDITORIAL/skull-surface-webgl2.test.ts` |
| 02 | `p5-physics-track-lip` | `ctrl-kw37` | `codex / gpt-6.3-astra / high` (default) | `packages/live2d-runtime/src/{physics3-chains.ts,physics-spring.ts,one-euro-filter.ts,arkit-face-tracker.ts,camera-head-tracker.ts,lip-sync-formant.ts,lip-sync.ts}`<br>`tests/v37/EDITORIAL/physics3-tracking-lipsync.test.ts` |
| 03 | `p5-gflow-nb3-split` | `ctrl-kw37` | `codex / gpt-6.3-astra / medium` (default) | `scripts/v37/motion/{nb3-gflow-split.py,sift-register-qa.py,auto-rig-scene.py,auto-rig-headrig.py}`<br>`scripts/v37/motion/prompts/p{1_body,2_face,3_hair,4_eyes}.txt`<br>`tests/v37/EDITORIAL/nb3-gflow-split.test.ts` |
| 04 | `p5-poster-v25` | 主仓 `master` | `codex / gpt-6.3-astra / medium` (default) | `demos/swiss-overprint-studio/{studio-server.mjs,src/types.ts,src/presets.ts,src/ui.ts,src/main.ts,src/styles.css,build.mjs,tests/server.test.ts,tests/verify-e2e.mjs}` |

### Mega-Wave 2（3 路并发 · 待 Wave 1 合入 `ctrl-kw37` 后启动 · 总控 `ctrl-kw37-p5-w2` · `antigravity/gemini-4-neon/high`）

| 路号 | 分支 `--name` | 基线仓库 | 模型与档位 | 100% 独占写入白名单 |
| :--- | :--- | :--- | :--- | :--- |
| 05 | `p5-native-pet-holo` | `ctrl-kw37` | `codex / gpt-6.3-astra / high` (default) | `native/kaiwu-motion-engine/src/{win32_pet_host.hpp,win32_pet_host.cpp,win32_host.hpp,cli_main.cpp}`<br>`native/kaiwu-motion-engine/tests/engine_tests.cpp`<br>`packages/live2d-runtime/src/{holo-card-schema.ts,holo-card-renderer.ts,holo-card-export.ts}`<br>`tests/v37/EDITORIAL/holo-card-pet.test.ts` |
| 06 | `p5-mcp-workbench` | `ctrl-kw37` | `codex / gpt-6.3-astra / medium` (default) | `packages/live2d-runtime/src/index.ts`<br>`packages/mcp-server/src/server.ts`<br>`rust/crates/kaiwu-cli/src/mcp_tools.rs`<br>`apps/workbench/src/v37/editorial/{EditorialStudio.tsx,LayerCanvasStage.tsx,LayerInspectorPanel.tsx,Live2DProPanel.tsx,editorial.css}` |
| 07 | `p5-rig-qa-skill` | `ctrl-kw37` | `codex / gpt-6.3-astra / medium` (default) | `scripts/v37/motion/{rig-qa-matrix.mjs,rig-qa-metrics.mjs}`<br>`tests/v37/EDITORIAL/rig-qa-matrix.test.ts`<br>`skills/kaiwu-workbench/references/live2d-nb3-skull-sop.md`<br>`skills/kaiwu-workbench/SKILL.md` |

**跨所有 7 路施工分支的白名单交集严格为 `∅`！**

---

## 5. 三栏归因与诚实放行口径

所有验证与交付报告必须分三栏独立呈报：
1. **源数据与引擎实测事实**：`tsc` / `vitest` / C++ `engine_tests.exe` / `rig-qa-matrix.mjs` 量化几何数与真 Chrome E2E 真实退出码；
2. **视觉与美学人工/实拍提示**：亲审 5×5 转头矩阵、15° 侧脸、AIUEO 六口型、海报 SVG/PNG 与闪卡实拍图的观感提示；
3. **系统接口与负测报错码**：`MEDIAPIPE_MODEL_MISSING`、`REAR_HAIR_GAP_BLOCKED`、`GFLOW_AUTH_EXPIRED`、`SVG_XSS_STRIPPED` 等负测拦截记录。
