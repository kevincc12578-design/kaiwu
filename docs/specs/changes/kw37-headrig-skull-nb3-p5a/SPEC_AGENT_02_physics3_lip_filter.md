# 施工单 02：240Hz 可 Seek Physics3 × 分级 One-Euro 防抖 × FFT 5 频段 AIUEO 口型（`kw37p5a-physics3-lip-filter`）

## 1. 任务唯一目标与模型约束
- **唯一目标**：在 `@kaiwu/live2d-runtime` 中以**完全独立增量模块**实现：① **240Hz 确定性可 Seek Physics3（14 条级联耦合摆锤链）**；② **分级 One-Euro 自适应防抖滤波器**并平滑接入既有零外链本地摄像头追踪器（彻底消除静止微抖、不强绑缺失的 MediaPipe 10MB 权重！）；③ **2048-pt FFT 5 频段共振峰/擦音 AIUEO 口型引擎**（100% 保留 `lip-sync.ts` 原有 `VoiceGrant` 强鉴权与微秒精确回放零破坏！）。**绝对不碰已双端 0 误差的 `physics-spring.ts`！**
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`（严禁加速）。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`packages/live2d-runtime/src/{lip-sync.ts,camera-head-tracker.ts,headrig-pendulum.ts}`
- **独占写入白名单**：
  - `packages/live2d-runtime/src/physics3-chains.ts`（新建）
  - `packages/live2d-runtime/src/one-euro-filter.ts`（新建）
  - `packages/live2d-runtime/src/lip-sync-formant.ts`（新建）
  - `packages/live2d-runtime/src/lip-sync.ts`（仅追加导出/桥接 `openFormantLipSync`，严禁改动 `VoiceGrant`/`bindMouth`/`bindCoreMouth`/`openLipSync` 既有签名与安全校验！）
  - `packages/live2d-runtime/src/camera-head-tracker.ts`（接入 `OneEuroFilter` 分级去抖，保持既有 `CameraHeadTracker` 接口与 `CAMERA_UNAVAILABLE` 显式报错 100% 兼容！）
  - `tests/v37/EDITORIAL/physics3-lip-filter.test.ts`（新建）
- **严禁触碰**：`packages/live2d-runtime/src/{index.ts,physics-spring.ts,headrig-*.ts,scene-motion-*.ts}`、`native/**`、`apps/**`、`rust/**`、`scripts/**`、冻结目录。

## 3. 零省略实现规格

### A. `packages/live2d-runtime/src/physics3-chains.ts`（240Hz 可 Seek 14 条耦合摆锤）
1. 实现 `DEFAULT_PHYSICS3_CHAINS`（14 条链：`hairFront`, `hairSideL`, `hairSideR`, `hairBackL`, `hairBackR`, `ahoge`, `headgear`, `eyeJellyX`, `eyeJellyY`, `lashWiggle`, `earringL`, `earringR`, `ribbonL`, `ribbonR`，每条含 1~3 级联节 `PendulumSegmentSpec`）与 `createSeekablePhysics3Solver(chains?)`：
   - 内部采用固定 `240 Hz`（`STEP_DT = 1 / 240`）二阶耦合单摆 ODE：父节角加速度与头部线性/角加速度按 `reaction` 耦合注入子节，末端达 `±maxAngle`（默认 `1.35 rad`）时执行柔和软停回弹（速度乘 `-0.2`）；
   - **`evaluateAt(targetTimeSec, sampleInput)`**：从 `start = Math.max(0, targetTimeSec - warmupSec)`（`warmupSec = 2.0s`，确保稳态误差 `< 1e-6`）以固定 `240 Hz` 步进至 `targetTimeSec`——保证导出 60fps 视频或拖动时间轴随机跳转 `seek(3.5s) → seek(1.2s) → seek(3.5s)` 逐比特可复现（误差 `< 1e-6`！）；
   - **`stepRealtime(dtSec, input)`**：用于实时交互，固定步长累积器将任意 30–144Hz `dt` 拆分为 `240 Hz` 子步，彻底消除高刷/低刷手感漂移！

### B. `packages/live2d-runtime/src/one-euro-filter.ts` & `camera-head-tracker.ts`
1. 实现标准低通 + 速度自适应截止频率 `createOneEuroFilter({ minCutoff, beta, dCutoff })` 及分级通道组 `createHeadTrackFilterBank()`：
   - 头部平滑通道（`minCutoff: 1.2, beta: 0.08`）、眼球快速响应通道（`minCutoff: 2.8, beta: 0.25`）；
   - 静止叠加高斯/高频噪声测试下，滤波后标准差相对原始输入下降 **`> 85%`**；阶跃快转时相位延迟 `< 45ms`！
2. 在 `camera-head-tracker.ts` 中用 `createOneEuroFilter` 替代原固定指数平滑，保持原有 64×48 纯本地零外链实时性能（`< 1.2ms/帧`）、`recenter()` 瞬时重置滤波器、拒权/无设备严格抛出 `CAMERA_UNAVAILABLE`、且 100% 通过既有 `camera-tracker.test.ts`！

### C. `packages/live2d-runtime/src/lip-sync-formant.ts` & `lip-sync.ts`
1. 纯 TS 零依赖 **2048-pt Radix-2 FFT + Hann 窗**（无外网、无 Node 专属依赖，浏览器与单文件离线 HTML 通用！）：
   - 5 频段对数能量统计：`B0 (120–320 Hz 基频)`、`B1 (320–780 Hz F1 下颚开度)`、`B2 (780–1600 Hz F1/F2 中频)`、`B3 (1600–3200 Hz F2 展唇 I/E)`、`B4 (4200–8200 Hz 擦音 S/SH/F)`；
   - 滞回双阈值 VAD（起音阈值 > 续音阈值，避免词间抽搐）+ 42ms 缓冲前瞻（离屏 WAV 精确前瞻、实时帧零崩）；
   - 擦音闭口抑制：`openY = clamp(rawOpen * (1 - 0.42 * sibilance), 0, 1)`；
   - 判别输出 `FormantLipSyncFrame`（`openY`, `form`, `funnel`, `pucker`, `sibilance`, `vowel: 'REST'|'A'|'I'|'U'|'E'|'O'`, `voiced`）以及辅助映射 `formantToHeadRigMouth(frame)` 直接给出 `{ mouthOpen, mouthForm, mouthFunnel, mouthPucker }`！
2. 在 `lip-sync.ts` 中保留原有全部 `VoiceGrant` 鉴权与接口不变，新增 `openFormantLipSync(grant, wav, now?)`：必须通过同样的 `VoiceGrant` 签名/过期/撤销校验后，输出逐帧 `FormantLipSyncFrame` 时间轴！

## 4. 极轻自检（≤ 30 秒）
1. `pnpm --filter @kaiwu/live2d-runtime typecheck`
2. `pnpm exec vitest run tests/v37/EDITORIAL/physics3-lip-filter.test.ts tests/v37/EDITORIAL/camera-tracker.test.ts`（含：随机 Seek 误差 `< 1e-6`、One-Euro 静止降噪 `> 85%`、合成 5 种元音共振峰 WAV 准确判别 A/I/U/E/O、5500Hz 擦音抑制 `openY`、过期/撤销 `VoiceGrant` 仍被硬拒绝！）

## 5. 极简完工回执
干净 `git commit` 后向 `ctrl-kw37` 发 ≤ 5 行摘要（commit SHA、变更文件数、Typecheck/Vitest 退出码）。
