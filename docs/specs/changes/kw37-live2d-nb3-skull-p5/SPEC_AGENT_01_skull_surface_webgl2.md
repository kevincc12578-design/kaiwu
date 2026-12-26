# SPEC AGENT 01 · SkullSurface 颅面 2.5D、4×4 Bezier 9 轴与二次元 WebGL2 渲染核

- **Worker Branch**: `p5-skull-webgl2`（基准：`kevincc/ctrl-kw37 @ dda61a69`）
- **Model & Effort**: `--agent codex --model gpt-6.3-astra --effort high`（核心几何与着色器算法，显式 high；标准服务档 `service_tier = "default"`、`fast_mode = false`）
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务唯一目标

将开物 v3.7 `packages/live2d-runtime` 的头部与面部渲染从“单公式球面凸起 + 双椭圆淡入”跃升为商业级 Zero-SDK 2.5D 颅面与二次元渲染内核：
1. `bezier-ffd.ts`：零 GC 4×4 三次贝塞尔曲面 FFD（`evalCubicWarpDeltaInto`）+ 1D 贝塞尔路径变形（`evalBezierPath1D`）；
2. `head9axis.ts`：数据驱动 3×3 九轴头转双线性插值（缺对角自动 Cubism 等价合成 $g_{xy}=g_x+g_y-g_0$）、组级/部件级叠乘、角度透明度坡度（`evaluateAngleOpacity`）与大偏航动态层级插入排序（`sortDrawOrderInPlace`）；
3. `skull-surface.ts`：`SkullSurface` 颅面轮廓逐行重塑（扫描 `face_base` alpha 轮廓 + 15 行 `TURN_NEAR`/`TURN_FAR` 实测查表 + `0.35*w0` 防折叠保护 + 抬头 U 形下颌与 `chinLift` + `TILT_UP=0.154 / TILT_DOWN=0.906` + 五官差异化摆幅 + 远侧眼透视收窄）；
4. `body-6dof.ts`：统一 `Body → Neck → Head` 前向运动学与 $C^1$ 连续 6DoF 身体深度缩放场（保证跨颈/肩接缝 `0.00px` 裂纹）；
5. 升级 `mesh-deform.ts` 与 `webgl-mesh-stage.ts`：支持 7 层果冻眼（眼白/虹膜/瞳孔/次高光/主高光/星眼/上下睫毛）分级视差与贴缘睫毛弯曲、屏幕 FBO 1px `fwidth` 抗锯齿软裁（替换生硬二值 Stencil 锯齿）、6 形 AIUEO + VBridger 雅可比逆转置等宽唇线、着色器鼻侧折线、颌挂颈影（`jawY-2` 正片叠底）与二次元三件套（透刘海 68% 眉 / 28% 上睫毛 / 动态刘海额头投影），同时 100% 向后兼容既有 `buildCherryKissMeshLayers` 与 16 角色旧模型！

---

## 2. 文件边界（100% 互斥白名单）

- **必读上下文**：
  - `docs/specs/changes/kw37-live2d-nb3-skull-p5/SPEC_00_MASTER_CONTRACT.md`
  - 既有源码：`packages/live2d-runtime/src/{mesh-deform.ts,webgl-mesh-stage.ts,headrig-deformer.ts}`
- **独占写入白名单（严禁触碰其他文件）**：
  - `packages/live2d-runtime/src/bezier-ffd.ts`
  - `packages/live2d-runtime/src/head9axis.ts`
  - `packages/live2d-runtime/src/skull-surface.ts`
  - `packages/live2d-runtime/src/body-6dof.ts`
  - `packages/live2d-runtime/src/mesh-deform.ts`
  - `packages/live2d-runtime/src/webgl-mesh-stage.ts`
  - `tests/v37/EDITORIAL/skull-surface-webgl2.test.ts`
- **严禁触碰黑名单**：
  - 严禁修改 `packages/live2d-runtime/src/index.ts`（留待 Wave 2 `Agent 06` 统一汇总导出）、`physics-spring.ts`、`camera-head-tracker.ts`、`lip-sync.ts`、`headrig-*.ts`；
  - 严禁修改 `native/`、`packages/mcp-server/`、`apps/`、`rust/` 或复制任何第三方受版权限制角色立绘。

---

## 3. 现状与已实核的源码锚点

- `packages/live2d-runtime/src/mesh-deform.ts`（L98–L141）：当前 `deformMeshVertices` 仅使用单一公式 `bulge = 0.45 + 0.55 * (1 - 4r^2)^2` 与线性 `lens = 1 + yaw * clamp(a-0.5) * 0.14`，无逐行轮廓重塑、无 4×4 FFD、无 6DoF 颈部 FK。
- `packages/live2d-runtime/src/webgl-mesh-stage.ts`（L91–L156）：当前片元着色器仅支持 `uFx==1`（果冻心）、`uFx==2/3`（双纹理椭圆软羽化扫掠/融合），无 FBO 软裁纹理、无二次元透眉/透睫/刘海投影 Pass、无鼻侧折线。

---

## 4. 零省略契约与假 API 熔断条款

1. **`bezier-ffd.ts` 精确导出**：
   - `evalCubicWarpDeltaInto(u: number, v: number, gridDx: readonly number[], gridDy: readonly number[], out: { dx: number; dy: number }): void`（零对象分配，16 控制点行优先 Bernstein 多项式求值；非法长度抛 `RangeError('INVALID_FFD_GRID')`）。
   - `evalBezierPath1D(t: number, p0: number, p1: number, p2: number, p3: number): number`（1D 三次贝塞尔路径变形）。
2. **`head9axis.ts` 精确导出**：
   - 导出 `SPEC_00` 第 3.1 节全部类型：`BezierGrid4x4Delta`, `Head9AxisKey`, `Head9AxisGroupId`, `Head9AxisNodeRig`, `AngleAxisOpacityRule`, `ZShiftByAngleXRule`, `Head9AxisSpecV1`。
   - `interpolateHead9AxisGridInto(poses, normYaw, normPitch, outDx: Float32Array, outDy: Float32Array): void`（`normYaw/normPitch ∈ [-1,1]`，按象限双线性插值；缺对角自动使用 $g_{xy} = g_x + g_y - g_0$）。
   - `evaluateAngleOpacity(rule: { x?: AngleAxisOpacityRule; y?: AngleAxisOpacityRule } | undefined, angleXDeg: number, angleYDeg: number, enabled: boolean): number`（关闭时在 `(0,0)` 求值防侧脸阴影突现）。
   - `sortDrawOrderInPlace<T extends { zIndex: number; zShiftByAngleX?: ZShiftByAngleXRule }>(items: T[], angleXDeg: number, enabled: boolean): T[]`（零分配稳定插入排序 + `threshold` 死区）。
3. **`skull-surface.ts` 精确导出**：
   - 导出 `FaceTurnConfigV1`、`DEFAULT_FACE_TURN_CONFIG`、`AlphaMap`、`FaceProfile` 与 `SkullSurface` 类：
     - `buildProfile(alpha: AlphaMap, bounds: { x: number; y: number; width: number; height: number }): FaceProfile | null`（逐行在眼线局部坐标系 $(u,v)$ 扫描左右不透明边界，步长 `0.02`）。
     - `prepare(cfg: FaceTurnConfigV1, yawNorm: number, pitchNorm: number): void`（支持原画微倾眼线角 `eyeAngle` 自动对齐）。
     - `projectInto(x: number, y: number, role: string, isFeature: boolean, out: { x: number; y: number }): void`（逐行应用 `TURN_NEAR`/`TURN_FAR` 5×2 查表重塑 3/4 侧脸，行宽下限钳至 `minRowWidthRatio * w0` 防下巴折叠缺口，抬头触发 `chinLift` 展宽下颌，五官按 `EYE_SWAY / NOSE_SWAY / MOUTH_SWAY` 透视收缩）。
4. **`body-6dof.ts` 精确导出**：
   - 导出 `Body6DofState`、`projectBody6DofPoint(x, y, pivotY, upperSpan, state, out)`（$s = \text{smoothstep}((y_{\text{pivot}}-y)/(1.15\cdot\text{upperSpan}))$，`scaleX = 1 + pz*(0.055 + 0.085*s)`，`scaleY = 1 + pz*(0.055 + 0.075*s)`）与 `evalUnifiedNeckPivot(neckBase, headPivot, bodyState, headAngles)`（3 段平滑颈弯 `0% → 45% → 100%`，头/面/发全部锚挂于返回的 `liveHeadPivot`，彻底杜绝大角度头颈分离）。
5. **升级 `mesh-deform.ts` 与 `webgl-mesh-stage.ts`**：
   - `Live2DPartRole` 向后兼容扩展：`ear_left`, `ear_right`, `nose_tip`, `eye_sclera_l`, `eye_sclera_r`, `eye_iris_l`, `eye_iris_r`, `eye_highlight_l`, `eye_highlight_r`, `eye_lash_upper_l`, `eye_lash_upper_r`, `eye_lash_lower_l`, `eye_lash_lower_r`, `brow_l`, `brow_r`, `mouth_cavity`, `mouth_teeth`, `mouth_tongue`, `mouth_lip_open`, `mouth_pout`, `neck_shadow`, `hair_side_l`, `hair_side_r`, `ahoge`, `collar_back`；
   - `Live2DTexturedMeshLayer` 新增可选字段：`clipBy?: string`、`zShiftByAngleX?: ZShiftByAngleXRule`、`angleOpacity?: { x?: AngleAxisOpacityRule; y?: AngleAxisOpacityRule }`、`faceTurn?: FaceTurnConfigV1`、`head9Axis?: Head9AxisSpecV1`；
   - `webgl-mesh-stage.ts` 片段着色器支持：
     - `uFx == 4`：屏幕 FBO 软裁遮罩通道（采样 `uClipMask` 并使用 `smoothstep` + `fwidth` 1px 抗锯齿）；
     - `uFx == 5`：动态刘海额头投影（冷靛蓝低透明乘色，按 `ParamAngleX/Y` 偏移并裁于 `face_base`）；
     - `uFx == 6`：鼻尖侧面折线与鼻翼侧影（仅 `faceTurn.noseProfileLine` 且 `|yaw| > 0.1` 渐显）；
     - 二次元双 Pass：在渲染完 `hair_front` 后自动对 `brow_l/r`（`alpha = translucentBrowAlpha`，默认 `0.68`）与 `eye_lash_upper_l/r`（`alpha = translucentLashAlpha`，默认 `0.28`）绘制透刘海二次 Pass；
   - 未配置 `faceTurn` / `head9Axis` 的旧模型 100% 沿用既有路径零回归！
- **假 API 熔断条款**：若现有 `webgl-mesh-stage.ts` 或 `@kaiwu/graphic-engine/editorial-motion` 导出类型存在不兼容，立即 `ask` 总控，严禁静默绕过。

---

## 5. 逐步施工步骤

1. 实现 `bezier-ffd.ts`、`head9axis.ts`、`body-6dof.ts`、`skull-surface.ts` 四个纯数学无 DOM 依赖模块。
2. 扩展 `mesh-deform.ts`（将 `SkullSurface`、`head9Axis` 4×4 FFD 与 `body6Dof` 接入 `deformMeshVertices`，支持可选参数且保持旧调用签名 100% 兼容）。
3. 升级 `webgl-mesh-stage.ts`（增加屏幕 FBO 软裁、二次元透眉/透睫/动态刘海投影 Pass、鼻侧折线、颌挂颈影、7 层果冻眼视差与贴缘睫毛弯曲）。
4. 编写 `tests/v37/EDITORIAL/skull-surface-webgl2.test.ts`：
   - 验证合成圆形/鹅蛋脸 `AlphaMap` 经 `SkullSurface` 在 15°/30° 转头后：远侧眼宽收窄到 `0.45..0.68`、近侧眼宽 `0.95..1.12`、窄下巴行宽严格 `>= 0.35 * w0`（零折叠负宽）；
   - 验证抬头 `pitch = +1` 时嘴-下巴垂直间距增幅 `> 20%`；
   - 验证 `head9axis` 缺省四角按 $g_x + g_y - g_0$ 合成与 `sortDrawOrderInPlace` 动态 Z 翻转；
   - 验证 `body6Dof` + `evalUnifiedNeckPivot` 在大侧倾 `bodyAngleZ = 15°` 时头颈接缝误差 `=== 0`；
   - 负测：非法 15 元素 FFD 网格抛出 `INVALID_FFD_GRID`。

---

## 6. 严禁事项（Don'ts）

- 严禁在热循环 `deformMeshVertices` / `evalCubicWarpDeltaInto` 中每顶点分配新数组或对象（必须复用 `out` 缓冲）。
- 严禁引入线性 `tiltShearY` 导致斜眼平行四边形畸变。
- 严禁拷贝任何外部版权图片或修改白名单外文件。

---

## 7. 极轻自检指令（≤ 30 秒）

```powershell
pnpm --filter @kaiwu/live2d-runtime typecheck
pnpm exec vitest run tests/v37/EDITORIAL/skull-surface-webgl2.test.ts tests/v37/EDITORIAL/webgl-live2d.test.ts
```

---

## 8. 极简完工回执格式

干净 `git commit` 仅白名单内 7 文件，向 `ctrl-kw37-p5-w1` 发送 `worker_done`（≤ 5 行）：Commit SHA、改动文件数、2 条自检退出码与单测数、风险提示（无则 `None`）。
