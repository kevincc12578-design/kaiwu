# SPEC AGENT 02 · 可 Seek Physics3 耦合摆锤、本地 ARKit 52 隐私面捕与 FFT 共振峰口型

- **Worker Branch**: `p5-physics-track-lip`（基准：`kevincc/ctrl-kw37 @ dda61a69`）
- **Model & Effort**: `--agent codex --model gpt-6.3-astra --effort high`（耦合 ODE、自适应滤波与 DSP 共振峰算法，显式 high；标准服务档 `service_tier = "default"`、`fast_mode = false`）
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务唯一目标

在不损失开物已有 **确定性 Seek 回放** 与 **`VoiceGrant` 强鉴权** 两大优势的前提下，把物理、面捕与口型三大子系统全面升级至商用 Live2D 水准：
1. `physics3-chains.ts` & `physics-spring.ts`：实现 11+ 条 N 节级联耦合摆锤链（`MultiPendulumChain`）+ 2D 软体局部场，同时支持**240Hz 确定性前溯窗口随机 Seek**（视频导出任意帧 100% 确定可复现，零历史漂移！）；
2. `one-euro-filter.ts`、`arkit-face-tracker.ts` & `camera-head-tracker.ts`：升级离线本地 MediaPipe Face Landmarker（ARKit 52 Blendshape + 4×4 6DoF 位姿矩阵 + 逐通道分级 One-Euro 滤波 + 默认隐私点云模式），缺失本地权重显式报 `MEDIAPIPE_MODEL_MISSING`，严禁静默降级伪装；
3. `lip-sync-formant.ts` & `lip-sync.ts`：保留现有 `VoiceGrant` 鉴权与 `openLipSync` 完整向后兼容，新增 2048-pt 纯 TS 基-2 FFT 5 频段共振峰/擦音分析、滞回 VAD 语音岛、42ms 前瞻与 AIUEO / VBridger 5 维细微口鼻驱动！

---

## 2. 文件边界（100% 互斥白名单）

- **必读上下文**：
  - `docs/specs/changes/kw37-live2d-nb3-skull-p5/SPEC_00_MASTER_CONTRACT.md`
  - 既有源码：`packages/live2d-runtime/src/{physics-spring.ts,camera-head-tracker.ts,lip-sync.ts}`、`packages/graphic-engine/src/editorial/procedural-rig.ts`
- **独占写入白名单（严禁触碰其他文件）**：
  - `packages/live2d-runtime/src/physics3-chains.ts`
  - `packages/live2d-runtime/src/physics-spring.ts`
  - `packages/live2d-runtime/src/one-euro-filter.ts`
  - `packages/live2d-runtime/src/arkit-face-tracker.ts`
  - `packages/live2d-runtime/src/camera-head-tracker.ts`
  - `packages/live2d-runtime/src/lip-sync-formant.ts`
  - `packages/live2d-runtime/src/lip-sync.ts`
  - `tests/v37/EDITORIAL/physics3-tracking-lipsync.test.ts`
- **严禁触碰黑名单**：
  - 严禁修改 `index.ts`、`mesh-deform.ts`、`webgl-mesh-stage.ts`、`headrig-*.ts`、`native/`、`apps/`、`packages/mcp-server/` 或引入任何运行时外网 CDN 链接。

---

## 3. 现状与已实核源码锚点

- `packages/live2d-runtime/src/physics-spring.ts`（L26–L116）：已有极其稳健的解析二阶过渡求解器，支持 `soft`/`standard`/`bouncy` 3 档，但仅单节 `hair`/`pendant` 响应指针。
- `packages/live2d-runtime/src/camera-head-tracker.ts`（L83–L117）：目前仅 64×48 YCbCr 肤色质心（仅输出 2D `x,y`）。
- `packages/live2d-runtime/src/lip-sync.ts`（L87–L161）：已有严谨的 `VoiceGrant` SHA-256 校验与 16-bit WAV 10ms RMS 包络，但仅输出单维 `0..1`。

---

## 4. 零省略算法契约与防静默降级条款

### 4.1 确定性可 Seek Physics3 耦合摆锤（`physics3-chains.ts`）
- 导出 `Physics3ChainId`, `PendulumSegmentSpec`, `Physics3ChainConfig`, `Physics3Snapshot`, `DEFAULT_PHYSICS3_CHAINS`（14 条标准链配置覆盖前发、左右 2 段侧发、左右 2 段后发、高弹呆毛、头饰/耳、眼果冻 XY、睫毛微颤、裙摆、左右 2 段飘带、3 段尾）与：
  - `createPhysics3Solver(chains?: readonly Physics3ChainConfig[])`：
    - 每节角 ODE：$k = k_0 / \max(0.35, L)$，$F = (\theta_{\text{parent}} - \theta)k + a_{\text{parent}}\cdot r$，半隐式欧拉 + 精确指数阻尼 $v \leftarrow (v + F\Delta t)e^{-c\Delta t}$，$\pm \text{maxAngle}$ 软碰撞反弹系数 `-0.2`；向下级传递 `parentAccel = 0.45*parentAccel + 0.95*segVel`、`parentAngle = 0.85*angle + 0.15*target`；
    - 独立 2D 软体弹簧 `stepBust`（`dt > 0.025` 自动 2 子步、力限幅 `1.4k`、`yArc = y - 0.12x^2` + `tanh` 饱和）；
    - `dt` 严格钳位 `[0.001, 0.05]`，6DoF 速度输入钳位 `±8` 防面捕跳帧炸飞。
  - `evaluatePhysics3AtTime(timeSec: number, driveAt: (t: number) => { angleX: number; angleY: number; angleZ: number; gazeX: number; gazeY: number; blinkVel: number; bodyX: number; bodyY: number }, chains?: readonly Physics3ChainConfig[], windowSec = 1.6): Physics3Snapshot`：
    - 在 240Hz 确定性网格上前溯 `windowSec` 秒并线性插值小数 tick，确保**离线渲染任意跳转帧 `evaluatePhysics3AtTime(3.25)` 两次结果逐比特一致（误差 `< 1e-6`）**！

### 4.2 分级 One-Euro 滤波与离线 ARKit 52 隐私面捕（`one-euro-filter.ts` & `arkit-face-tracker.ts`）
- `OneEuroFilter(minCutoff, beta, dCutoff = 1.0)`：标准 CHI 2012 自适应低通滤波器（$f_c = f_{c,\min} + \beta |\hat{\dot{x}}|$），提供 `filter(value, dtSec)` 与 `reset()`。
- 通道分级倍率：眼/基础口型 `1.65×` 灵敏度、易受深度模糊影响的 `mouthPress`/`mouthShrug` `0.78×` 重滤波、`body6Dof` `0.65×` 稳态滤波。
- `arkit-face-tracker.ts`：
  - `matrixToEulerDeg(m: ArrayLike<number>): { yaw: number; pitch: number; roll: number }`（4×4 列优先变换矩阵提取 ZYX 欧拉角）；
  - `mapArkit52ToRigParams(blendshapes: Record<string, number>, transformMatrix?: ArrayLike<number>, mode?: 'webcam' | 'iphone')`: 将 52 通道映射为 `Arkit52Frame['params']` 与 `body6Dof`（含 webcam 模式下更严死区与 `jawOpen`/`pucker` 串扰抑制、对数深度 $\ln(z_{\text{cal}}/z_{\text{cur}})$ + yaw 衰减抗 PnP Z 漂移）；
  - `createArkitFaceTracker(options: { wasmDir: string; modelAssetPath: string; privacyMode?: boolean; allowCentroidFallback?: boolean })`：
    - 严禁加载任何 `https://cdn...` 远程 WASM 或 `.task`；所有路径必须为本地相对/离线路径（默认 `./assets/v37/mediapipe/`）；
    - 若本地模型/WASM 不可读或初始化失败：默认**显式抛出/返回 `errorCode: 'MEDIAPIPE_MODEL_MISSING'`**（严禁静默降级！），仅当调用方显式传 `allowCentroidFallback: true` 时才切回 `camera-head-tracker` 并在返回帧中如实标注 `backend: 'fallback-centroid'` 与 `errorCode: 'MEDIAPIPE_MODEL_MISSING'`；
    - 隐私点云渲染助手 `drawPrivacyPointCloud(ctx, landmarks2d, width, height)`：在暗底上仅绘制青绿面部关键点线框，绝不渲染原始 RGB 摄像头像素。

### 4.3 纯 TS 2048-pt FFT 5 频段共振峰/擦音口型（`lip-sync-formant.ts` & `lip-sync.ts`）
- 纯 TypeScript 零外部依赖基-2 Cooley-Tukey FFT（2048 点，Hann 窗）；
- `analyzeWavFormants(wav: Uint8Array, startUs: number, endUs: number)`:
  - 复用 WAV PCM 解码，10ms hop / 25ms 窗提取 P05/P94 自适应噪声底、`norm^0.76` 软膝压缩、滞回双阈值 VAD + 95ms 爆破音桥接生成 `SpeechIsland`（静音段严格输出 `openY = 0, vowel = 'REST'`）；
  - 5 频段能量：`B0 (220–580Hz)`、`B1 (580–1150Hz)`、`B2 (1150–2200Hz)`、`B3 (2200–3800Hz)`、`B4 (4200–8200Hz 擦音)`；
  - 擦音抑制开度 `openY *= (1 - 0.42 * sibilance)`，按频段比值分辨 `A / I / U / E / O` 与 `form / funnel / pucker`，并支持 42ms lookahead 与非对称起落指数平滑；
- 在 `lip-sync.ts` 中保持现有 `openLipSync` 全部签名的 100% 兼容，并在返回的只读对象上新增 `sampleFormant(sourceUs: number, playing: boolean): FormantLipSyncFrame`（仍受 `VoiceGrant` 吊销/过期/SHA-256 强校验保护！）。

---

## 5. 逐步施工步骤

1. 实现 `physics3-chains.ts`（14 链 + 2D 软体 + `evaluatePhysics3AtTime` 240Hz 可 Seek 求解），并在 `physics-spring.ts` 中保持旧 API 完整导出。
2. 实现 `one-euro-filter.ts` 与 `arkit-face-tracker.ts`（含 4×4 矩阵欧拉/6DoF、52 通道映射、严格本地离线路径校验与隐私点云绘制），在 `camera-head-tracker.ts` 保持兼容。
3. 实现 `lip-sync-formant.ts`（基-2 2048-pt FFT、滞回 VAD、5 频段共振峰/擦音与 AIUEO 映射），并在 `lip-sync.ts` 挂接 `sampleFormant`。
4. 编写 `tests/v37/EDITORIAL/physics3-tracking-lipsync.test.ts`：
   - 验证 `evaluatePhysics3AtTime(2.345)` 随机 Seek 两次结果误差 `< 1e-6`，且子段角度相位滞后于父段；
   - 验证 `OneEuroFilter` 对高频静止白噪衰减 `> 85%` 同时对阶跃急转 3 帧内收敛 `> 80%`；
   - 验证 `mapArkit52ToRigParams` 正常映射与 `createArkitFaceTracker` 缺权重显式暴露 `MEDIAPIPE_MODEL_MISSING`（负测）；
   - 验证合成 16-bit WAV 正弦共振峰测试信号（如 700Hz+1200Hz 判为 `A`、400Hz+2500Hz 判为 `I`、6000Hz 高频擦音压低 `openY` 且 `sibilance > 0.6`、静音段 `openY === 0`）。

---

## 6. 严禁事项（Don'ts）

- 严禁引入任何外网 CDN（如 `cdn.jsdelivr.net/@mediapipe`）。
- 严禁削弱 `lip-sync.ts` 中 `VoiceGrant` 的 SHA-256 / 吊销 / 过期校验。
- 严禁修改白名单外任何文件或使用 `Math.random()`。

---

## 7. 极轻自检指令（≤ 30 秒）

```powershell
pnpm --filter @kaiwu/live2d-runtime typecheck
pnpm exec vitest run tests/v37/EDITORIAL/physics3-tracking-lipsync.test.ts tests/v37/EDITORIAL/live2d-rig.test.ts
```

---

## 8. 极简完工回执格式

干净 `git commit` 仅白名单内 8 文件，向 `ctrl-kw37-p5-w1` 发送 `worker_done`（≤ 5 行）：Commit SHA、改动文件数、2 条自检退出码与单测数、风险提示（无则 `None`）。
