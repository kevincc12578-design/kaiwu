# 施工单 02：WebGL2 32×32 高清原画三角网格形变引擎 + 零依赖 PSD 多层导入器 + 枯枝去白洞（`kw37v5-webgl-mesh-live2d`）

## 1. 任务目标与模型约束
- **唯一目标**：彻底淘汰丑陋的 SVG 矢量 Q 版纸片小人！打造零外链、MIT 自研的 **WebGL2 24×24/32×32 高清厚涂原画三角网格形变引擎**（2.5D 伪 3D 透视歪头、胸腹呼吸、发梢物理弹簧波浪、GPU 眼/口软蒙版多态无缝融合、发光果冻心与 3D 鼠标视差 + `<20ms` Canvas2D 诚实降级）、纯 TS **零依赖 Adobe `.psd` 多层解析自动绑骨器**，以及顺手彻底消除 `ark-branch-bird` 枯枝闭合内孔白洞！
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`packages/live2d-runtime/src/index.ts`、`packages/graphic-engine/src/editorial/{cherry-kiss-rig.ts,procedural-rig.ts,matting.ts}`、`packages/graphic-engine/src/editorial/packs/{live2d-pack.ts,ark-pack.ts}`、`assets/v37/editorial/live2d-parts/manifest.json`（Wave 0 产出）
- **独占写入白名单**：
  - `packages/live2d-runtime/src/mesh-deform.ts`（新建）
  - `packages/live2d-runtime/src/webgl-mesh-stage.ts`（新建）
  - `packages/live2d-runtime/src/psd-importer.ts`（新建）
  - `packages/live2d-runtime/src/index.ts`
  - `packages/graphic-engine/src/editorial/cherry-kiss-rig.ts`
  - `packages/graphic-engine/src/editorial/matting.ts`
  - `packages/graphic-engine/src/editorial/packs/live2d-pack.ts`
  - `packages/graphic-engine/src/editorial/packs/ark-pack.ts`
  - `tests/v37/EDITORIAL/webgl-live2d.test.ts`（新建）
  - `tests/v37/EDITORIAL/psd-importer.test.ts`（新建）
- **严禁触碰**：`packages/live2d-runtime/src/{loader.ts,performance.ts,lip-sync.ts,web.ts}`、`apps/workbench/**`、`rust/**`、`scripts/**`、冻结目录。

## 3. 核心算法与实现规格

### A. 2D 三角网格与 2.5D FFD 形变数学内核（`mesh-deform.ts`）
实现并导出 `SPEC_00` 第 3.1 节全部类型与确定性求解器：
1. `buildGridMesh(cols, rows)`：生成 `(cols+1)*(rows+1)` 规范化 UV 顶点数组 `Float32Array` 与 `cols*rows*2` 三角形索引 `Uint16Array`；
2. `deformMeshVertices(baseUv, layer, state, timeSec)` → 输出形变后画布空间顶点坐标 `Float32Array`：
   - **`breath-torso`**：围绕 `(anchorX, anchorY)` 在垂直方向施加 `1 + 0.022 * state.ParamBreath`、水平 `1 + 0.014 * state.ParamBreath` 的柔和正弦呼吸扩张；
   - **`head-25d`**（真正让 2D 厚涂画活出立体感的核心！）：
     - 水平偏转 `yaw = state.ParamAngleX / 30`、俯仰 `pitch = state.ParamAngleY / 30`、歪头 `roll = state.ParamAngleZ * Math.PI / 180`；
     - 应用伪球面投影偏移（中心五官区域位移幅度 `1.0`，边缘轮廓非线性收缩 `0.45` 模拟立体转动，并叠加轻度透视梯形缩放 `1 + yaw * (u - 0.5) * 0.14`），避免刚性平面贴纸感；
   - **`hair-pendulum`**：发根权重 `w(v) = Math.pow(clamp((v - anchorY) / (1 - anchorY), 0, 1), 1.6)`，在发梢叠加二阶阻尼弹簧偏移 `state.ParamHairSway` 与高次细浪 `sin(timeSec * 3.1 + u * 5.0) * swayAmplitude`，实现发根纹丝不动、发梢丝滑飘动！
   - **`hand-pulse`**：双手比心弹性缩放 `1 + 0.026 * state.ParamHandPulse` 与轻微上下悬浮；
   - **`eye-morph` / `mouth-morph`**：同步跟随 `head-25d` 顶点变形，确保眼/口融合贴图与脸部像素级严格配准、绝不错位漂移！
   - 所有层叠加 `parallaxDepth * state.ParamParallaxX / Y` 实现鼠标 3D 纵深视差。

### B. 零外链 WebGL2 多层纹理形变与局部融合渲染器（`webgl-mesh-stage.ts`）
1. **单画布单 WebGL2 Context**（严格遵守开物一画布一 Context 铁律！）：
   - 预乘/直通 Alpha 混合精确配置（`gl.blendFuncSeparate(SRC_ALPHA, ONE_MINUS_SRC_ALPHA, ONE, ONE_MINUS_SRC_ALPHA)`，支持 `screen` / `multiply` / `add` 混合模式）；
   - 片段着色器支持**双纹理局部软蒙版无缝融合**：
     - 当 `uMorph > 0` 且存在 `uTexSecondary` 与 `uMaskCount > 0`（最多 2 个软羽化椭圆蒙版 `uMasks[2]`）：对每个片元计算距椭圆中心的平滑权重 `m = smoothstep(1.0 + feather, 1.0 - feather, dist)`，输出 `mix(texA, texB, m * uMorph)` —— **眼部闭眼 ↔ 心瞳睁眼、嘴部抿笑 ↔ 微张露小虎牙丝滑切换，脸颊、头发、衣领、双手 100% 保持原画厚涂锐利度零重影！**
   - 叠加高质量 GPU 发光果冻桃心与泪滴反光着色器（不再是廉价扁平色块！）；
   - 监听 `webglcontextlost` 并在不支持 WebGL2 或丢失时 `< 20ms` 自动回退至 Canvas2D 分层网格绘制，在返回遥测 `Live2DWebGLStageTelemetry` 中诚实上报 `backend: 'webgl2' | 'canvas2d-fallback'` 与 `fallbackReason`。
2. **`buildWebGLLive2DRuntimeScript(doc, layers)`**：可内联进单文件离线 HTML 的零外链轻量运行时脚本，双击独立导出 HTML 即可直接以 WebGL2 60fps 播动并响应鼠标 3D 视差！

### C. 零依赖 Adobe `.psd` 标准多层解析与自动绑骨器（`psd-importer.ts`）
1. 纯 TypeScript 解析标准 Photoshop `.psd` 二进制结构（**严禁引入未安装的第三方包**）：
   - 校验文件头 Magic `'8BPS'`、Version `1`、8-bit 深度、RGB 色彩模式（非法头或损坏数据显式抛出 `Error('INVALID_PSD: ...')`，绝不静默降级！）；
   - 解析 Layer and Mask Information Section：逐层读取 `top/left/bottom/right` 包围盒、通道 ID（`-1` Alpha, `0` R, `1` G, `2` B）、`blendModeKey`、`opacity`、`flags`（显隐）、Pascal/Unicode 图层名（支持中文图层名如「前发」「左眼」「嘴」「衣领」「后发」与英文 `See-Through` 标准名！）；
   - 实现 **Raw (`compression=0`) 与 PackBits RLE (`compression=1`) 通道无损解码**，组装标准 8-bit straight RGBA 并通过 `@kaiwu/graphic-engine` 同源 PNG 编码为 `pngDataUri`；
2. **`psdToLive2DMeshLayers(psd)`**：按中英文关键词（正则匹配 `hair_front|刘海|前发`、`hair_back|后发`、`eye|眼`、`mouth|嘴|口`、`hand|手`、`face|脸`、`body|衣|躯干`）自动分配 `Live2DPartRole`、`deformPreset`、`gridCols/Rows`、`anchorX/Y` 与 `parallaxDepth`，实现「拖入 `.psd` 即 0.5 秒自动绑骨 60fps 动起来」！
3. **`singleImageToLive2DMeshLayers(dataUri, w, h)`**：对任意未拆层的普通高清二次元单图自动去背并构建三分区启发式网格层（发丝摇摆带 + 2.5D 头脸核 + 胸肩呼吸层），让单图用户也能 1 秒获得丝滑高颜值 Live2D！

### D. 彻底替换丑陋 SVG 小人 + 顺手修净 `ark-branch-bird` 枯枝白洞
1. **`cherry-kiss-rig.ts` & `live2d-pack.ts`**：
   - **彻底删除原手写 Q 版 SVG 纸片人物路径代码**！
   - 默认绑定 Wave 0 产出的高颜值厚涂原画分件（`assets/v37/editorial/live2d-parts/`：Colab `See-Through` 拆出的真分层透明 PNG + 三态厚涂对齐帧 `duality-sweet.png` / `duality-obsess.png` / `duality-fang.png`），配合暖琥珀深红光晕、后景厚描边倾斜 `チュッ` + 硬影暗心、前景发光果冻心、底部银白衬线 `CHERRY KISS` + 手写 `Sweet Obsession`，使 SVG 静态回退与 WebGL2 实时动态画质全部达到**顶级厚涂原画水准**！
2. **`matting.ts` & `ark-pack.ts`**：
   - 在 `AutoMatteOptions` 中新增可选 `clearInteriorHoles?: boolean`（对与背景色高度接近且低饱和的内部封闭孔洞执行清洁去白，并保留边缘防误伤保护）；
   - 在 `ark-pack.ts` 的 `ark-branch-bird` 中将枯枝主图层的 `blendMode` 设为 `'multiply'`（正片叠底，使白底水墨枯枝压在克莱因蓝方块与灰白纸底上**100% 零白洞、墨韵通透自然！**）。

## 4. 极轻自检（≤ 30 秒）
1. `pnpm --filter @kaiwu/live2d-runtime typecheck` & `pnpm --filter @kaiwu/graphic-engine typecheck`
2. `pnpm exec vitest run tests/v37/EDITORIAL/webgl-live2d.test.ts tests/v37/EDITORIAL/psd-importer.test.ts`（含合成合法 4 层 RLE `.psd` 解析正测 + 损坏字节 `INVALID_PSD` 负测 + 32×32 网格 3 时间点顶点坐标互异断言 + 枯枝去白洞验证）
