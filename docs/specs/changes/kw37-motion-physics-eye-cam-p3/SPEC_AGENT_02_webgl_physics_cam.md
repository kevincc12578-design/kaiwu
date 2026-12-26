# 施工单 02：WebGL2 同源二阶物理滞后 + 4 层 Eye Kit 真眼神裁切 + 零外链纯本地摄像头头部追踪（`kw37p3-webgl-physics-cam`）

## 1. 任务目标与模型约束
- **唯一目标**：在 `@kaiwu/live2d-runtime` 中实现与 C++20 引擎 100% 同源的 **二阶弹簧阻尼物理滞后求解器（`physics-spring.ts`）**、**4 层 Eye Kit 真眼球裁切追随着色器**、**一键浏览器端 `renderAuditSheetDataUri` 4×3 质检接触表生成器**，以及 **零外链、零 CDN、隐私 100% 留本地的纯 TS 摄像头头部裸眼 3D 视差追踪器（`camera-head-tracker.ts`）**！
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`（严禁加速）。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`packages/live2d-runtime/src/{scene-motion-schema.ts,scene-motion-shaders.ts,scene-motion-stage.ts,wallpaper-export.ts,index.ts}`、`packages/graphic-engine/src/editorial/scene-motion-presets.ts`
- **独占写入白名单**：
  - `packages/live2d-runtime/src/physics-spring.ts`（新建）
  - `packages/live2d-runtime/src/camera-head-tracker.ts`（新建）
  - `packages/live2d-runtime/src/scene-motion-schema.ts`
  - `packages/live2d-runtime/src/scene-motion-shaders.ts`
  - `packages/live2d-runtime/src/scene-motion-stage.ts`
  - `packages/live2d-runtime/src/wallpaper-export.ts`
  - `packages/live2d-runtime/src/index.ts`（保留全部 V5/P2 既有导出，追加 P3 导出！）
  - `packages/graphic-engine/src/editorial/scene-motion-presets.ts`
  - `tests/v37/EDITORIAL/physics-spring.test.ts`（新建）
  - `tests/v37/EDITORIAL/camera-tracker.test.ts`（新建）
- **严禁触碰**：`native/kaiwu-motion-engine/**`、`apps/workbench/**`、`rust/**`、`scripts/**`、冻结目录。

## 3. 零省略算法规格

### A. 同源二阶弹簧阻尼物理求解器（`physics-spring.ts`）
- 严格实现 `SPEC_00` 第 3.1 节的 `PhysicsSpringConfig`、`PhysicsSpringState`、`PHYSICS_PRESETS`（`soft` / `standard` / `bouncy`）与 `createPhysicsSpringSolver(config)`：
  - 暴露 `step(dtSec, targetPtrX, targetPtrY): PhysicsSpringState`、`reset()`、`getState()`、`setConfig(cfg)`；
  - 2 子步半隐式欧拉积分与 C++ `physics_spring.hpp` 逐公式对齐；
  - 在 `scene-motion-stage.ts` 中新增 `stepPhysics(dtSec, pointer)`（实时交互每帧调用，向 shader 注入 `uSpringImpulse` 与 `uGaze`），而 `renderFrame(t, pointer)` 在不显式传 `physicsState` 时默认确定性 `impulse = 0` 确保无缝循环导出 `0/255`！

### B. 4 层 Eye Kit WebGL2 GLSL ES 3.00 渲染 + 前端 `renderAuditSheetDataUri`（`scene-motion-shaders.ts` + `scene-motion-stage.ts` + `wallpaper-export.ts`）
1. `scene-motion-schema.ts`：追加可选 `physics?: PhysicsSpringConfig` 与 `eyeKit?: EyeKitSpecV1`（旧工程缺省无缝兼容），`exportProjectForCppEngine` 同步导出 `physics` 与 `eyeKit` 相对路径 PNG（4 张 `eye-*.png`）保证跨端 C++ 100% 互通！
2. `scene-motion-shaders.ts` & `scene-motion-stage.ts`：
   - 绑定 `tSclera`、`tIris`、`tUpperLash`、`tLowerLash` 纹理单元（5..8）及 `uSpringImpulse` / `uGaze` / `uEyeKitBounds` / `uEyeKitParams` Uniform；
   - 严格使用 `tSclera.a` 作为眼眶 Clipping 裁切蒙版，虹膜按 `gaze * gazeRange` 平滑偏移且 **100% 绝不压扁、绝不跑出眼眶**；
   - 新增 `stage.renderAuditSheetDataUri(mode?: 'all' | 'face' | 'gaze')`：在离屏 Canvas 上 1 秒合成 4×3 高清质检接触表 PNG Data URI，方便用户在浏览器里一键下载检查！
3. `wallpaper-export.ts`：
   - 导出的独立离线 HTML 与 Wallpaper Engine `index.html` 内置二阶弹簧物理余震 + 4 层 Eye Kit 眼神追随（让用户双击打开导出的离线动态壁纸也能体验「甩鼠标后发梢余震 + 眼睛盯着鼠标看」！）！

### C. 零外链纯本地摄像头头部 3D 视差追踪器（`camera-head-tracker.ts`）
- **严守 0 外网、0 CDN、0 外部权重文件红线**：
  1. `start(videoOrStream?)`：
     - 若传入外部 `HTMLVideoElement` / `MediaStream`（方便单元测试和真机合成流穿刺！），直接使用之；
     - 否则调用 `navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' }, audio: false })`；
     - 若 `mediaDevices` 不存在或被用户拒权 / 找不到硬件，**必须抛出 `Error('CAMERA_UNAVAILABLE: ...')`**，绝不静默假装追踪成功！
  2. **纯 TS 超轻头部追踪核（64×48 离屏 Canvas，`< 1.2ms/帧`）**：
     - 水平镜像翻转（符合照镜子直觉：人往右歪，视差自然跟着往右偏）；
     - 融合 **YCbCr 宽容肤色区间质心（`77 <= Cb <= 127 && 133 <= Cr <= 173`）+ 前景运动重心加权（连续帧差分过滤静止背景！）**，计算当前帧头部质心 `(cx, cy)` 与置信度 `confidence`；
     - `recenter()` 将当前 `(cx, cy)` 记为原点 `(originX, originY)`；输出偏移经一阶低通滤波 + 死区去抖平滑输出 `x, y ∈ [-1, 1]`；
  3. `stop()`：强制遍历 `stream.getTracks().forEach(t => t.stop())` 彻底熄灭摄像头硬件指示灯并释放离屏 Canvas！

### D. 预置工程更新（`scene-motion-presets.ts`）
- `createCherryKissSceneMotionPreset(assets)` 支持可选传入 `sclera` / `iris` / `upperLash` / `lowerLash` 4 层 Eye Kit 资产，自动启用 `physics: { enabled: true, preset: 'standard', ... }` 与 `eyeKit: { enabled: true, followPointer: true, ... }`。

## 4. 严禁事项
- 严禁加载任何外网脚本、CDN 或 WASM 远程模型；严禁破坏任何已有 V5/P2 导出或 122 项既有单测；严禁吞掉 `CAMERA_UNAVAILABLE` 错误。

## 5. 极轻自检（≤ 30 秒）
1. `pnpm --filter @kaiwu/live2d-runtime typecheck; pnpm --filter @kaiwu/graphic-engine typecheck`
2. `pnpm exec vitest run tests/v37/EDITORIAL/physics-spring.test.ts tests/v37/EDITORIAL/camera-tracker.test.ts tests/v37/EDITORIAL/scene-motion-engine.test.ts`（含物理阶跃急停余震衰减断言、合成左右移动肤色椭圆帧驱动摄像头追踪正测、`recenter()` 归零断言、拒权 `CAMERA_UNAVAILABLE` 负测）

## 6. 极简完工回执
干净 `git commit` 后向 `ctrl-kw37` 发 ≤ 5 行摘要（commit SHA、变更文件数、Typecheck/Vitest 退出码）。
