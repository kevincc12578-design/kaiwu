# 施工单 04：样板 3 · 真正的 Live2D 实时分层骨骼动效引擎与《CHERRY KISS》完整复刻（`kw37v4-live2d-engine`）

## 1. 任务目标与模型约束
- **唯一目标**：针对样板 3（道晨光《甜蜜的偏执 · CHERRY KISS》7.125s 真实 Live2D 视频），在已有 `@kaiwu/live2d-runtime` 包内构建**零外网、60fps 实时程序化分层 Live2D 骨骼/物理弹簧/视差引擎** + `live2d-cherry-kiss` 完整可编辑图层母版 + 关键帧 PNG / WebM 视频导出器，彻底告别“两张死图硬切”！
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`packages/live2d-runtime/src/{index.ts,loader.ts,performance.ts,lip-sync.ts}`
- **独占写入白名单**：
  - `packages/live2d-runtime/src/procedural-rig.ts`（新建）
  - `packages/live2d-runtime/src/cherry-kiss-rig.ts`（新建）
  - `packages/live2d-runtime/src/video-export.ts`（新建）
  - `packages/live2d-runtime/src/index.ts`
  - `packages/graphic-engine/src/editorial/packs/live2d-pack.ts`（新建）
  - `tests/v37/EDITORIAL/live2d-rig.test.ts`（新建）
- **严禁触碰**：`packages/live2d-runtime/src/{loader.ts,performance.ts,lip-sync.ts,web.ts}`（保持原有 Cubism 加载/口型契约零破坏！）、`doc-schema.ts`、`ark-pack.ts`、`collage-pack.ts`、`apps/**`、`rust/**`。

## 3. 精确复刻原 7.125s Live2D 视频动态分解

对照已扒取的原视频 6 个关键帧（`1280×568`, `duration = 7.125s`），必须真实驱动以下 7 组联动动画（全部由确定性时间函数 + 二阶弹簧求解器驱动，**任意时间点 `t` 可精确复现同一画面，支持时间轴任意拖拽！**）：
1. **呼吸与头身微倾（`ParamBreath`, `ParamAngleX/Y/Z`）**：周期 `~3.56s` 正弦呼吸起伏，驱动头/肩微幅上下伸缩与 ±2.8° 温柔歪头；
2. **双态眨眼与心瞳脉动（`ParamEyeLOpen`, `ParamEyeROpen`）**：支持平滑连续混合 `sweet`（甜美闭眼）↔ `intense`（偏执心瞳睁眼）——不仅支持手动切换，在默认 `sweet-obsession-loop` 预设中自动完成「眨眼微睁 → 甜蜜凝视 → 偏执心瞳脉动 → 温柔眨眼闭合」的丝滑过渡，叠加矢量心瞳光晕脉冲；
3. **嘴部微张露小虎牙 ↔ 抿笑（`ParamMouthOpenY`）**：在 `0.14s` 微张露小虎牙、`2.85s` 轻抿甜笑、`5.70s` 再微张呼吸之间平滑插值，允许用户在参数面板实时拖拉嘴型开合；
4. **发丝与衣领物理惯性摆动（`ParamHairSway`）**：基于 `springStiffness` / `springDamping` 二阶阻尼弹簧响应头部摆动与鼠标视差，驱动发梢轻微柔性扭摆（SVG `<feDisplacementMap>` 或分层局部仿射微摆，确保不糊图、边缘锐利！）；
5. **泪滴闪烁与比心手势呼吸（`ParamTearShimmer`, `ParamHandPulse`, `ParamHeartGlow`）**：脸颊泪滴与手势正中心果冻粉心做独立的透明光泽与发光半径呼吸；
6. **3D 深度分层鼠标视差（`ParamParallaxX`, `ParamParallaxY`）**：
   - 背景暖琥珀光晕（`parallaxDepth: -0.35`）
   - 后景巨字 `チュッ` + 硬影暗棕/奶白心形（`parallaxDepth: -0.18`，每颗心带独立相位漂浮轨迹）
   - 中景 Live2D 角色（`parallaxDepth: 0.08`）
   - 前景发光果冻粉心（`parallaxDepth: 0.42`）
   - 前景 `CHERRY KISS` 雕花衬线 + `Sweet Obsession` 手写副标（`parallaxDepth: 0.25`）
7. **独立导出与离线自动播动**：
   - `buildLive2DRuntimeScript(rig)`: 生成零外链、纯 ES5/ES6 内联 `<script>`，嵌入单文件离线 HTML 后双击即自动 60fps 播放 Live2D 动画并响应鼠标视差，自带底部极简浮窗控制条（播放/暂停、时间轴滑块、表情预设切换、鼠标视差开关）；
   - `video-export.ts`：提供 `captureKeyframePngs(renderFrame, timesSec)`（导出多帧 PNG）与 `recordCanvasToWebm(canvas, durationSec, fps)`（浏览器原生 `MediaRecorder` 导出真实 `.webm` 动画视频，不支持时明确返回错误码不静默吞错！）；
   - 保持对 `@kaiwu/live2d-runtime` 已有 `openPreview`（本地授权 Cubism `.model3.json`）的平滑桥接接口。

## 4. 零省略导出契约
- `packages/live2d-runtime/src/index.ts` 新增导出：
  - `evaluateLive2DState(rig: Live2DRigSpecV1, timeSec: number, pointer?: { x: number; y: number }, overrides?: Partial<Live2DParamState>): Live2DParamState`
  - `applyLive2DStateToDoc(doc: EditorialLayerDocV2, state: Live2DParamState): EditorialLayerDocV2`
  - `createCherryKissRig(): Live2DRigSpecV1`
  - `buildLive2DRuntimeScript(rig: Live2DRigSpecV1): string`
  - `recordCanvasToWebm(...)` / `captureKeyframeDataUris(...)`
- `packages/graphic-engine/src/editorial/packs/live2d-pack.ts` 导出 `LIVE2D_PACK_ENTRIES` 与 `createLive2DCherryKissDoc(overrides?)`（默认 `16:9` / 可切 `21:9` 精确复刻原片 `1280×568` 宽银幕电影比例，内置全部 10 个独立可编辑图层 + `live2d: createCherryKissRig()`）。

## 5. 极轻自检（≤ 30 秒）
1. `pnpm --filter @kaiwu/live2d-runtime typecheck`
2. `pnpm exec vitest run tests/v37/EDITORIAL/live2d-rig.test.ts`（硬断言：`t=0.14s` / `t=2.85s` / `t=5.70s` 三个时间点 `evaluateLive2DState` 输出的参数明显不同，且通过 `applyLive2DStateToDoc` 渲染出的 3 份 SVG 字符串 SHA-256 互不相同；鼠标指针 `(-0.8, 0.5)` 与 `(0.8, -0.5)` 产生真实视差位移差；`auditEditorialDocV2` 返回 `ok: true`）。
