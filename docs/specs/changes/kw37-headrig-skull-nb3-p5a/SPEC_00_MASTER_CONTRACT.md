# 开物 v3.7 · Phase 5A：颅面 2.5D 质感跃升 × 0 积分 NB3 拆件与 `nano3` 迁移 × 可 Seek Physics3 / FFT 口型 × 5×5 Rig QA 闭环总契约（`kw37-headrig-skull-nb3-p5a`）

Status: Done · 已验收归档 @ 7efa96a · 2026-12-14 · 唯一基准分支 `kevincc/ctrl-kw37 @ 26b8572 → 7efa96a`（主仓 `master @ 1143d0e` 与海报工坊 `demos/swiss-overprint-studio` 完全隔离不动）

---

## 1. 目标、非目标与避雷架构决策

### 1.1 L0 核心本体公式
> `任意单图 / 提示词 → gflow 0.118.0（nano3 × 0 积分 4 轮 NB3 拆件 × SIFT 配准 × 脸后破洞阻断）⊥ 双端同源 SkullSurface 颅面 2.5D × 可 Seek Physics3 × FFT AIUEO 口型 → WebGL2 ⊥ C++20 D3D11 ⊥ 5×5 量化 Rig QA 闭环`

### 1.2 核心升级目标（吸收 `kw37-live2d-nb3-skull-p5` 全部高价值精华并消除其 6 颗工程地雷）
1. **双端同源 `SkullSurface` 颅面 2.5D 与真实手绘立绘蒙皮跃升（`01 · kw37p5a-skull-headrig-dual`）**：
   - **核心范式打通（吸收 `astra_yuhe_live2d.mp4` 实拍精华，绝不分裂第三套渲染器）**：直接升级 Phase 4 的 **HeadRig 2.5D（WebGL2 + C++20 D3D11 1:1 同源）**，同时原生支持两种皮肤源——**① `nb3-gflow-split.py` 产出的 16 层真实手绘立绘拆层包（`layeredPack`，完整保留二次元厚涂手绘质感！）** 与 **② 纯离线程序化再生成角色（`bald-studio` / `silver-frost` / `cherry-vamp` + 随机换角）**！
     - **`SkullSurface` 15 行颅面轮廓重塑 + 4×4 三次贝塞尔曲面 FFD**：对真实手绘 `face_base.png` 贴图或程序脸底均执行 15 行 `TURN_NEAR`/`TURN_FAR` 网格重塑 + `0.35*w0` 防折叠保护 + 抬头圆润 U 形下颌（`TILT_UP=0.154`）+ 低头立体收尖与颌挂颈影（`TILT_DOWN=0.906`）+ 远侧眼透视收窄至 `0.48~0.66`；彻底根治 Phase 4 极侧转后脑阴影偏宽、耳朵外偏、半闭睫毛锯齿；
     - **肩颈衣领独立锚定 + 6DoF 三轴联动**：真实 `body.png`（衣领/肩膀）稳留肩颈处零脱节（`neckSeamCrackPx === 0`），刘海沿额头立体绕转、侧发跟随脸型与 Physics3 摆动；
     - **7 层果冻眼 + 逐列贴缘平滑弯曲上睫毛 + 1px `fwidth` 软边抗锯齿**；
     - **6 形 AIUEO（自动吸取原画唇色）+ 雅可比等宽唇线 + 硬件 Stencil 口腔内腔裁切 + 鼻侧折线**；
     - **二次元透刘海三件套**：**透刘海 68% 眉 / 28% 上睫毛 / 动态刘海额头投影**！
2. **可 Seek 240Hz Physics3 + 分级 One-Euro 防抖 + FFT 5 频段 AIUEO 口型（`02 · kw37p5a-physics3-lip-filter`）**：
   - **完全不动已 0 误差的 `physics-spring.ts`**（守住 Phase 3 经 4 轮视频调优、34,560 组误差为 `0` 的壁纸弹簧！）；
   - 新建独立 `physics3-chains.ts`：240Hz 窗口确定性可 Seek（视频导出随机跳转任意时刻误差 `< 1e-6`）的 **14 条 N 节级联耦合摆锤链**（前发/侧发/后发/呆毛/头饰/果冻眼 X/Y/睫毛回弹/耳坠/丝带等）+ `maxAngle=1.35` 软停回弹；
   - 新建独立 `one-euro-filter.ts`：接入现有零外链 `camera-head-tracker.ts`，在静止态把摄像头微抖抑制 **`> 85%`**，快速甩头保持低延迟响应（**不强绑仓内未安装的 MediaPipe 10MB WASM/权重，严守单文件离线 HTML 零外链与瘦身红线**，仅预留清晰的可选外部追踪器接口位！）；
   - 新建独立 `lip-sync-formant.ts`（并 100% 保留 `lip-sync.ts` 原有 `VoiceGrant` 强鉴权、`bindMouth`、`bindCoreMouth`、`openLipSync` 零破坏！）：2048-pt 实数 FFT 5 频段共振峰分析、滞回 VAD、42ms 前瞻、擦音（`4200–8200 Hz`）闭口抑制（`1 - 0.42 * sib`），实时输出 `AIUEO` 6 元音 + `openY / form / funnel / pucker / sibilance` 驱动 HeadRig 口腔！
3. **紧急 `nano3` 迁移 + 0 积分 4 轮 NB3 自动拆件 + 6000 点 SIFT 配准 + 脸后破洞阻断 + MCP 闭环（`03 · kw37p5a-nb3-split-nano3-mcp`）**：
   - 赶在 `2026-12-22` 退役死线前，将既有 `auto-rig-scene.py` 与 `auto-rig-headrig.py` 升级支持 **`gflow-nano3`（默认在线优先 `nano3`）**，向下兼容 `gflow-nano-pro` 并输出退役告警；
   - 新建 `scripts/v37/motion/nb3-gflow-split.py` + `sift-register-qa.py` + `prompts/p{1_body,2_face,3_hair,4_eyes}.txt`：编排本机 `gflow 0.118.0` 的 `gflow image layers`（Nano Banana 3 Image Extract，**0 Veo credits**）完成 4 轮拆件（P1 全身 6 层 → P2 五官 ∥ P3 头发与脸后暗影补片 → `check_rear_hair` 破洞硬阻断 → P4 眼部 6 层并左右切分 `_R/_L`），并用本机 `cv2 5.1.0` 执行 **6000 点 SIFT + RANSAC 预乘 float32 RGBA 配准**（严禁 `import scipy`！），提供 `--gflow-stub` 零费用 CI 自动化闭环；
   - 同步升级 Rust `editorial_v2.rs` + `mcp_tools.rs` + `main.rs` 与 TS `packages/mcp-server/src/server.ts`（同一分支全包防漏改！），通过扩展既有 `kaiwu_live2d_decompose` 与 `kaiwu_scene_motion_render` 参数接入 `nb3-split` / `gflow-nano3`，**严守 MCP Full=19 / Legacy=10 / `KAIWU_MCP_TOOL_NAMES`=10 零膨胀**！
4. **工坊 HeadRig 升级 + 5×5 `rig-qa-matrix.mjs` 自动化视觉量化闭环 + Skill 沉淀（`04 · kw37p5a-studio-rigqa-skill`）**：
   - 升级 `HeadRigCanvas.tsx` & `HeadRigToolbar.tsx`：接入 SkullSurface 透刘海开关、AIUEO 六口型测试条、One-Euro 防抖摄像头预览与 Physics3 级联发丝摆动；
   - 新建 `scripts/v37/motion/rig-qa-matrix.mjs` & `rig-qa-metrics.mjs`：驱动真 Chrome + RX 6800 XT 渲染 `5×5 Yaw×Pitch` 矩阵（`Yaw ∈ {-30,-15,0,+15,+30}` × `Pitch ∈ {-23,-12,0,+12,+23}`）、`AIUEO + 表情对照条` 与 **6 项客观几何指标 JSON**（`farEyeWidthRatio`, `nearEyeWidthRatio`, `jawShiftRatio`, `pitchChinStretchRatio`, `eyeLineTiltErrorDeg`, `neckSeamCrackPx`）；
   - 同步更新 `scripts/v37/{boundaries/check.mjs,build-standalone-editorial-html.mjs,render-editorial-gallery.mjs}` 与双端 `skills/kaiwu-workbench/**`（新建 `references/live2d-nb3-skull-sop.md`）。

### 1.3 非目标（本阶段明确解耦，避免大巴车过胖）
- **不含** `master` 主仓下的 `demos/swiss-overprint-studio` 海报工坊 v2.5（独立轻单处理，零交叉污染）；
- **不含** C++20 透明置顶桌宠与离线全息闪卡（顺延至 Phase 5B 独立干净落地）；
- **不强绑** 仓内不存在的 MediaPipe 10MB WASM/权重文件；
- **严禁触碰**：主仓 `master @ 1143d0e`、`开物v3.7_知识与错题本_种子库.json`、`physics-spring.ts` / `physics_spring.hpp`（保持已 0 误差壁纸物理零改动！）、v3.6 冻结区、宿主配置 `~/.gemini`/`~/.codex`、用户既有 Colab 会话与用户真实 Windows 桌面；严禁复制第三方受版权约束角色素材或视频进仓库。

---

## 2. 已实核基线与依赖锚点（基于 `kevincc/ctrl-kw37 @ 26b8572`）

- 本机环境实核：`Python 3.13`（`cv2 5.1.0` 含 SIFT、`numpy 2.5.5`、`PIL 12.3.0`，**无 `scipy` 严禁导入**）、`gflow 0.118.0`（`nano3`、`image layers` 0 credits）、`ffmpeg`、MSVC 14.44 + Windows SDK `10.0.26100.0`、RX 6800 XT、Chrome 159；
- 核心源码锚点：
  - `packages/live2d-runtime/src/{headrig-schema.ts,headrig-deformer.ts(L1-268),headrig-stage.ts(L1-334),headrig-presets.ts,headrig-export.ts,lip-sync.ts(L1-161),camera-head-tracker.ts(L1-120),index.ts(L1-29)}`；
  - `native/kaiwu-motion-engine/src/{headrig_schema.hpp/.cpp,headrig_mesh.hpp/.cpp(L1-353),headrig_poses.cpp,headrig_renderer.hpp/.cpp,headrig_shaders_hlsl.hpp}`；
  - `scripts/v37/motion/{auto-rig-scene.py(L1-599),auto-rig-headrig.py(L1-203),capture-headrig.mjs(L1-186)}`；
  - `rust/crates/kaiwu-cli/src/{editorial_v2.rs(L1-110),mcp_tools.rs(L276-305),main.rs}` & `packages/mcp-server/src/server.ts`；
  - `apps/workbench/src/v37/editorial/{EditorialStudio.tsx,HeadRigCanvas.tsx,HeadRigToolbar.tsx,editorial.css}` & `scripts/v37/boundaries/check.mjs`。

---

## 3. 全量零省略共享数据 Schema（向下 100% 兼容 `3.7.4` 与 `3.7.5-headrig`）

### 3.1 `SkullSurfaceConfigV1` & `HeadRigParamState` 兼容扩展（`packages/live2d-runtime/src/skull-surface.ts` & `headrig-schema.ts`）
```ts
export interface SkullSurfaceConfigV1 {
  enabled: boolean;              // 默认 true
  turnMaxRad: number;            // 默认 0.66 (~37.8°)
  turnSqueeze: number;           // 默认 0.717（远侧眼透视收窄至 ~0.53..0.64）
  tiltUpWeight: number;          // 默认 0.154
  tiltDownWeight: number;        // 默认 0.906
  minRowWidthRatio: number;      // 默认 0.35（15 行下颌防折叠下限）
  backRimMaxWidthPx: number;     // 默认 28（720 画板单位，根治 Phase 4 极侧转阴影偏宽！）
  earInsetRatio: number;         // 默认 0.22（根治 Phase 4 近侧耳朵外偏！）
  lashConformBend: boolean;      // 默认 true（上睫毛逐列贴合眼睑曲线消锯齿）
  uniformLipStroke: boolean;     // 默认 true（等宽唇线）
  noseProfileLine: boolean;      // 默认 true（侧转鼻梁折线高光/暗线）
  jawNeckShadow: boolean;        // 默认 true（颌挂颈影，neckSeamCrackPx === 0）
  translucentBrowAlpha: number;  // 0..1，默认 0.68（透刘海显眉）
  translucentLashAlpha: number;  // 0..1，默认 0.28（透刘海显上睫毛）
  bangsShadowOpacity: number;    // 0..0.45，默认 0.22（动态刘海额头投影）
}

export interface Body6DofOffset {
  bodyAngleX: number; // -15..15 deg
  bodyAngleY: number; // -15..15 deg
  bodyAngleZ: number; // -15..15 deg
  posX: number;       // -1..1
  posY: number;       // -1..1
  posZ: number;       // -1..1
}

// HeadRigProjectV1 可选挂载由 nb3-gflow-split.py 产出的真实手绘 16 层拆件包（存在时直通真实厚涂贴图蒙皮！）
export interface Nb3LayeredPackRef {
  schemaVersion: '3.7.6-nb3-pack';
  manifestPath?: string;              // 相对路径（C++ 与离线工程包）
  canvasWidth: number;                // 统一整幅像素宽
  canvasHeight: number;               // 统一整幅像素高
  faceCenter: readonly [number, number]; // 归一化脸中心 (0..1)
  eyeLCenter: readonly [number, number];
  eyeRCenter: readonly [number, number];
  mouthCenter: readonly [number, number];
  collarTopY: number;                 // 归一化衣领顶缘（锚定肩颈零裂缝！）
  parts: Partial<Record<
    'background' | 'rearHair' | 'body' | 'faceBase' | 'hairShadowPatch' |
    'browL' | 'browR' | 'eyeScleraL' | 'eyeScleraR' | 'eyeIrisL' | 'eyeIrisR' |
    'eyeHighlightL' | 'eyeHighlightR' | 'eyeUpperLashL' | 'eyeUpperLashR' |
    'eyeLowerLashL' | 'eyeLowerLashR' | 'hairFront' | 'hairSideL' | 'hairSideR' | 'headwear',
    { path?: string; dataUri?: string; pivot: readonly [number, number]; zBase: number }
  >>;
}

// HeadRigParamState 追加可选 AIUEO / VBridger 扩展（缺省为 0，100% 兼容旧工程！）
export interface HeadRigMouthExtra {
  mouthFunnel?: number; // 0..1 ('O' 圆唇)
  mouthPucker?: number; // 0..1 ('U' 嘟唇)
  bodyAngleX?: number;  // -1..1（映射 ±15° 6DoF 身体联动）
  bodyAngleY?: number;  // -1..1
  bodyAngleZ?: number;  // -1..1
}
```
- **15 行颅面 `TURN_NEAR / TURN_FAR` 查表与防折叠公式（TS `skull-surface.ts` & C++ `headrig_mesh.cpp` 逐行同源！）**：
  - 将脸轮廓从额顶到下颌按归一化纵坐标 `v ∈ [0, 1]` 划分为 15 行控制断面；在每个断面分别查表 `nearScale(v)` 与 `farScale(v)`，水平偏移 `cx(v)` 随 `turn` 呈球面 `cos/sin` 投影，远侧半宽夹紧 `>= minRowWidthRatio * halfW0`（`0.35 * w0`）绝对防折叠翻转；
  - 抬头（`angleY > 0`）按 `tiltUpWeight=0.154` 保持柔美 U 形下颌，低头（`angleY < 0`）按 `tiltDownWeight=0.906` 立体收尖下颌并微露出头顶圆弧；
  - 后脑阴影体积环（`headBackRim`）最大露出宽度夹紧在 `<= backRimMaxWidthPx`（`28/720`），不再出现 Phase 4 极侧转时的过宽粉红带；
  - 左右双耳锚点按 `earInsetRatio` 贴合真实耳廓附着线，极侧转时远侧耳自然缩入脸后被遮挡、近侧耳紧凑贴合太阳穴不再外悬！

### 3.2 可 Seek 240Hz Physics3、One-Euro 滤波与 FFT 共振峰口型（`02`）
```ts
export type Physics3ChainId =
  | 'hairFront' | 'hairSideL' | 'hairSideR' | 'hairBackL' | 'hairBackR'
  | 'ahoge' | 'headgear' | 'eyeJellyX' | 'eyeJellyY' | 'lashWiggle'
  | 'earringL' | 'earringR' | 'ribbonL' | 'ribbonR';

export interface PendulumSegmentSpec {
  length: number;    // >= 0.35
  stiffness: number; // 15..220
  damping: number;   // 1.5..25
  reaction: number;  // 0..2.5 父节加速度耦合
  scale: number;
}

export interface Physics3ChainConfig {
  id: Physics3ChainId;
  segments: readonly PendulumSegmentSpec[]; // 1..3 级联节
  maxAngle: number;  // 默认 1.35 rad，软停微回弹 (-0.2)
}

export interface Physics3Snapshot {
  timeSec: number;
  chains: Record<Physics3ChainId, readonly number[]>;
}

// 确定性可 Seek 接口：给定输入曲线采样器 sampleInput(t)，从 max(0, targetTimeSec - warmupSec) 以固定 240Hz 步进，
// 保证任意顺序跳转 seek(t) 与连续播放到 t 的误差严格 < 1e-6！
export interface SeekablePhysics3Solver {
  evaluateAt(targetTimeSec: number, sampleInput: (t: number) => { headX: number; headY: number; headZ: number; blinkL: number; blinkR: number }): Physics3Snapshot;
  stepRealtime(dtSec: number, input: { headX: number; headY: number; headZ: number; blinkL: number; blinkR: number }): Physics3Snapshot;
  reset(): void;
}

export type VisemeVowel = 'REST' | 'A' | 'I' | 'U' | 'E' | 'O';
export interface FormantLipSyncFrame {
  openY: number;      // 0..1（受擦音抑制 1 - 0.42*sibilance）
  form: number;       // -1..1（I/E 展宽 vs O/U 收圆）
  funnel: number;     // 0..1（O 圆口）
  pucker: number;     // 0..1（U 嘟嘴）
  sibilance: number;  // 0..1（4200..8200 Hz 高频擦音能量）
  vowel: VisemeVowel;
  voiced: boolean;
}
```

### 3.3 0 积分 4 轮 NB3 拆件 + SIFT QA + `nano3` 升级 & MCP 契约（`03`）
- `python scripts/v37/motion/nb3-gflow-split.py --image <path> --out-dir <dir> [--project <id>] [--dry-run] [--gflow-stub <script>] [--no-rear-hair] [--json]`
  - 4 轮执行：`p1_body` → 并发 `p2_face` ∥ `p3_hair` → `check_rear_hair` 脸后破洞硬门禁 → `p4_eyes`（中线切分 `_R/_L`）；
  - `sift-register-qa.py`：使用 `cv2.SIFT_create(nfeatures=6000)` + `BFMatcher` + `cv2.estimateAffinePartial2D(..., method=cv2.RANSAC)` 对**预乘 float32 RGBA** 执行亚像素对齐（彻底消灭缩放偏移与黑边！），并输出 `qa/rear_hair.png`、`qa/rear_hair.json`、`qa/compare.jpg`、`qa/contact.jpg`、`manifest.json`（`schemaVersion: "3.7.6-nb3-pack"`）；
  - 显式报错码（严禁静默降级）：`INVALID_IMAGE` / `GFLOW_NOT_FOUND` / `GFLOW_AUTH_EXPIRED` / `NB3_LAYER_COUNT_MISMATCH` / `REAR_HAIR_GAP_BLOCKED` / `SIFT_LOW_INLIERS`；
- `auto-rig-scene.py` & `auto-rig-headrig.py`：`--provider` 新增 `'gflow-nano3'`（`auto` 模式下提示词生图默认优先 `gflow-nano3`，同时兼容 `'gflow-nano-pro'` 并带退役告警字段 `deprecationWarning`）；
- 原生 MCP（**严格守住 Full=19 / Legacy=10 / `KAIWU_MCP_TOOL_NAMES`=10**）：
  - `kaiwu_scene_motion_render`：`provider` 枚举追加 `"gflow-nano3"`，并追加 `action: "nb3-split"`（接受 `imagePath`、`outDir`、`dryRun`、`noRearHair`）。

### 3.4 5×5 Rig QA 与 5 章节对照演示视频闭环（`04`）
- `node scripts/v37/motion/rig-qa-matrix.mjs --project <json> | --preset <id> --out-dir <dir> [--record-5ch-mp4]`
  - 输出 `qa-matrix-5x5.png`（`Yaw ∈ {-30,-15,0,+15,+30}` × `Pitch ∈ {-23,-12,0,+12,+23}`）、`qa-expressions-strip.png`（Neutral / Turn ±15° / Pitch ±23° / Wink L/R / Smile / AIUEO 六口型）、`qa-metrics.json`（6 项客观几何指标：`farEyeWidthRatio`, `nearEyeWidthRatio`, `jawShiftRatio`, `pitchChinStretchRatio`, `eyeLineTiltErrorDeg`, `neckSeamCrackPx`）；
  - 开启 `--record-5ch-mp4` 时直接输出与行业标杆同结构的 **5 章节 60fps 演示视频 `p5a_live2d_5chapter_showcase.mp4`**：`01 左右转头 (±15°/±30°)` → `02 抬头低头 (+29°/-30° 颌挂颈影)` → `03 眼神追随与贴缘弯曲眨眼` → `04 AIUEO 等宽六口型切换` → `05 三轴连续联动（刘海绕额、侧发随脸、衣领留肩）`！

---

## 4. 约束分级与量化验收标尺

| 级别 | 约束项 | 硬量化标尺 |
| :--- | :--- | :--- |
| **硬不变量（阻断）** | **双端 `SkullSurface` 颅面几何与 Phase 4 瑕疵根治** | 15° 转头 `0.45 <= farEyeWidthRatio <= 0.72`；下颌防折叠宽比 `>= 0.35`；6DoF 颈缝 `neckSeamCrackPx === 0`；极侧转 35° 后脑阴影环宽 `<= 28/720`；C++20 与 WebGL2 同姿态 12 格与 5×5 对齐，Wink 对侧串扰 `0/255`、Stencil 裁切外漏 `0/255`！ |
| **硬不变量（阻断）** | **可 Seek Physics3 + One-Euro + FFT AIUEO 口型** | 240Hz 随机跳转 `evaluateAt(t)` vs 连续步进误差 `< 1e-6`；One-Euro 静止抖动抑制 `> 85%`；FFT 擦音高频（5500Hz 正弦/噪声）触发 `sibilance > 0.5` 并显著抑制 `openY`；A/I/U/E/O 合成共振峰测试可区分对应元音；既有 `VoiceGrant` 单测 100% 绿！ |
| **硬不变量（阻断）** | **NB3 4 轮拆件 + SIFT 配准 + 破洞阻断 + `nano3`** | `--gflow-stub` 跑通 4 轮拆件并产出 16 层全画布 PNG + `manifest.json` + `rear_hair.png`；对故意施加 6° 旋转 + 5% 缩放 + 12px 平移的合成图 SIFT 配准恢复误差 `< 1.5 px`；合成人脸后破洞触发 `REAR_HAIR_GAP_BLOCKED` 非 0 阻断；`auto-rig-scene.py` 接受 `gflow-nano3` 与 `dryRun`！ |
| **硬不变量（阻断）** | **全量红线零退化** | MCP 严格 **`19 / 10 / 10`**；`physics-spring.ts` 0 改动且双端误差仍为 `0`；CHERRY KISS 与陌生图无缝循环 `0.000/255`、发根反向帧 `0`；离线单文件 HTML 外网请求严格 `0`、`check:arch` 与 `boundaries/check.mjs` 退出 `0`！ |
| **非阻断提示（Advisory）** | 单文件离线 HTML 冷开时间 & 在线 `gflow image layers` 实跑耗时 | 记入 `advisory` 栏（目标 WebGL2 HeadRig `< 1.5ms/帧`、C++ D3D11 `< 1.8ms/帧`） |

---

## 5. 100% 物理互斥文件归属矩阵与 DAG 依赖序

```mermaid
flowchart LR
  W0["Wave 0 (Master): 提交 Phase 5A Spec 基线至 kevincc/ctrl-kw37"] --> A["Wave 1 · 01: kw37p5a-skull-headrig-dual (high)"]
  W0 --> B["Wave 1 · 02: kw37p5a-physics3-lip-filter (high)"]
  W0 --> C["Wave 1 · 03: kw37p5a-nb3-split-nano3-mcp (high)"]
  A --> M["ctrl-kw37 随到随合 → Tier 0 秒检"]
  B --> M
  C --> M
  M --> D["Wave 2 · 04: kw37p5a-studio-rigqa-skill (medium)"]
  D --> V["Tier 1 联调 + 5×5 Rig QA 实拍 + 双端 12 格 + 60fps HeadRig 实录"]
```

| 序号 | 分支名 | 独占写入白名单（任意两路交集严格 = ∅） |
| :-: | :--- | :--- |
| 01 | `kw37p5a-skull-headrig-dual` | `packages/live2d-runtime/src/{skull-surface.ts,headrig-schema.ts,headrig-deformer.ts,headrig-presets.ts,headrig-stage.ts,headrig-export.ts}`, `native/kaiwu-motion-engine/src/{headrig_schema.hpp,headrig_schema.cpp,headrig_mesh.hpp,headrig_mesh.cpp,headrig_poses.cpp,headrig_renderer.hpp,headrig_renderer.cpp,headrig_shaders_hlsl.hpp}`, `native/kaiwu-motion-engine/tests/engine_tests.cpp`, `tests/v37/EDITORIAL/skull-headrig-dual.test.ts` |
| 02 | `kw37p5a-physics3-lip-filter` | `packages/live2d-runtime/src/{physics3-chains.ts,one-euro-filter.ts,lip-sync-formant.ts,lip-sync.ts,camera-head-tracker.ts}`, `tests/v37/EDITORIAL/physics3-lip-filter.test.ts` |
| 03 | `kw37p5a-nb3-split-nano3-mcp` | `scripts/v37/motion/{nb3-gflow-split.py,sift-register-qa.py,auto-rig-scene.py,auto-rig-headrig.py}`, `scripts/v37/motion/prompts/p{1_body,2_face,3_hair,4_eyes}.txt`, `rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,main.rs}`, `packages/mcp-server/src/server.ts`, `tests/v37/EDITORIAL/nb3-gflow-split.test.ts` |
| 04 | `kw37p5a-studio-rigqa-skill` | `packages/live2d-runtime/src/index.ts`, `apps/workbench/src/v37/editorial/{HeadRigCanvas.tsx,HeadRigToolbar.tsx,EditorialStudio.tsx,editorial.css}`, `scripts/v37/{boundaries/check.mjs,build-standalone-editorial-html.mjs,render-editorial-gallery.mjs}`, `scripts/v37/motion/{rig-qa-matrix.mjs,rig-qa-metrics.mjs,capture-headrig.mjs}`, `tests/v37/EDITORIAL/rig-qa-matrix.test.ts`, `skills/kaiwu-workbench/**` |

---

## 6. 模型约束与三栏诚实口径
- 严格遵循仓根目录 `AGENTS.md`：本仓内 Spec Flow 管控、施工、重试统一 `codex / gpt-6.3-astra`（管控与 Wave 1 三路核心 `high`、Wave 2 `medium`），双端锁定标准服务档 `service_tier = "default"`、`fast_mode = false`、`ultrafast_mode = false`；
- 共享构建缓存：`$env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"`、`$env:CARGO_BUILD_JOBS = "4"`，临时录屏帧与中间产物统一外置 `$env:TEMP\kw37p5a-verify\` 并在交卷前清空；
- 报告严格分列 ① 客观实测事实 / ② 视觉与性能提示（Advisory）/ ③ 系统与协议状态。
