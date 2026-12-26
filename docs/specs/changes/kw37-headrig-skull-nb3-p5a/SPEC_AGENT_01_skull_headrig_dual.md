# 施工单 01：双端同源 `SkullSurface` 颅面 2.5D × 贴缘抗锯齿睫毛 × 透刘海三件套（`kw37p5a-skull-headrig-dual`）

## 1. 任务唯一目标与模型约束
- **唯一目标**：将 `SkullSurface` 15 行颅面轮廓查表重塑、7 层果冻眼分级视差、逐列贴缘平滑弯曲上睫毛（消除半闭眼锯齿！）、雅可比等宽唇线、AIUEO 六口型（`mouthFunnel`/`mouthPucker`）、颌挂颈影、6DoF 身体微联动与**二次元透刘海三件套（68% 透眉 / 28% 透上睫毛 / 动态刘海额头投影）**，**1:1 双端同源**落地到既有 **HeadRig 2.5D（WebGL2 + C++20 D3D11）**，彻底解决 Phase 4 目审出的「极侧转 35° 后脑阴影偏宽、耳朵外偏、半闭睫毛锯齿」三处美术短板，绝不分裂出第三套渲染器！
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`（严禁加速）。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`packages/live2d-runtime/src/{headrig-schema.ts,headrig-deformer.ts,headrig-presets.ts,headrig-stage.ts,headrig-export.ts}`、`native/kaiwu-motion-engine/src/{headrig_schema.hpp,headrig_schema.cpp,headrig_mesh.hpp,headrig_mesh.cpp,headrig_poses.cpp,headrig_renderer.hpp,headrig_renderer.cpp,headrig_shaders_hlsl.hpp}`
- **独占写入白名单**：
  - `packages/live2d-runtime/src/skull-surface.ts`（新建）
  - `packages/live2d-runtime/src/headrig-schema.ts`
  - `packages/live2d-runtime/src/headrig-deformer.ts`
  - `packages/live2d-runtime/src/headrig-presets.ts`
  - `packages/live2d-runtime/src/headrig-stage.ts`
  - `packages/live2d-runtime/src/headrig-export.ts`
  - `native/kaiwu-motion-engine/src/{headrig_schema.hpp,headrig_schema.cpp,headrig_mesh.hpp,headrig_mesh.cpp,headrig_poses.cpp,headrig_renderer.hpp,headrig_renderer.cpp,headrig_shaders_hlsl.hpp}`
  - `native/kaiwu-motion-engine/tests/engine_tests.cpp`
  - `tests/v37/EDITORIAL/skull-headrig-dual.test.ts`（新建）
- **严禁触碰**：`packages/live2d-runtime/src/{index.ts,physics-spring.ts,scene-motion-*.ts,lip-sync.ts,camera-head-tracker.ts,webgl-mesh-stage.ts}`、`native/kaiwu-motion-engine/src/{physics_spring.hpp,shaders_hlsl.hpp,d3d11_renderer.*}`、`apps/**`、`rust/**`、`scripts/**`、冻结目录。

## 3. 零省略实现规格（TS & C++ 720 画板 1:1 逐公式同源）

### A. `packages/live2d-runtime/src/skull-surface.ts` & C++ 同源镜像（`headrig_mesh.cpp`）
1. **15 行 `TURN_NEAR / TURN_FAR` 颅面轮廓重塑**：
   - 将脸轮廓从额顶（`row=0, v=0`）至下颌尖（`row=14, v=1`）用 15 行非均匀轮廓控制断面建模：
     - `TURN_NEAR`（近侧颧骨/脸颊外扩系数）与 `TURN_FAR`（远侧脸颊/下颌内收系数）分别查表平滑插值；
     - 远侧半宽硬约束 `farHalfW >= cfg.minRowWidthRatio * halfW0`（`0.35 * w0`，防极侧转折叠自交！）；
     - 仰俯：`angleY > 0` 按 `tiltUpWeight = 0.154` 柔和托起 U 形下颌，`angleY < 0` 按 `tiltDownWeight = 0.906` 立体收尖下颌并露出头顶弧线；
     - 远侧眼水平宽度在 `|angleX|=0.5`（~15°~17.5°）时透视收窄至 `0.50~0.65`（严守 `0.45 <= farEyeWidthRatio <= 0.72`！）。
2. **根治 Phase 4 目审 3 项美术短板**：
   - **极侧转后脑阴影收窄**：将 `headBackRim` 随 `|turn|` 露出的最大厚度收紧至 `<= 28 px`（720 画板单位）且下颌角顺滑收尖融入发际/脸侧，不再出现笨重过宽的粉红边带；
   - **耳朵精准内扣贴合**：双耳锚点按 `earInsetRatio = 0.22` 内收至真实太阳穴/耳廓线，侧转 35° 时远侧耳优雅缩入脸后遮挡，近侧耳紧凑贴合绝不外悬脱节；
   - **上睫毛逐列贴缘平滑弯曲 + 抗锯齿**：将上眼睑与上睫毛分段加密至 `>= 48` 段平滑带状条（`strip`），逐列贴合真实眼白上缘弧度，并在 WebGL2（`headrig-stage.ts`）与 D3D11（`headrig_shaders_hlsl.hpp`）片元着色器对边缘 `alpha` 加入 `fwidth` 1px 软边羽化抗锯齿，彻底消灭半闭眼上睫毛锯齿！
3. **二次元高阶渲染细节（双端同源）**：
   - **7 层果冻眼分级视差**：眼白底 → 上睑投影 → 深色虹膜底 → 发光下半环 → 瞳孔（圆/心/星/猫）→ 偏移主副高光点（随 `irisJellyX/Y` 独立微弹！）→ 上下贴缘睫毛；
   - **AIUEO 6 口型 + 等宽唇线**：支持 `mouthFunnel`（O 圆唇）与 `mouthPucker`（U 嘟唇），上下唇描边采用法向等宽带计算（绝不因开口拉伸变粗变扁），口腔内腔仍走硬件 Stencil 严裁切（漏出 `0/255`！）；
   - **鼻侧折线 + 颌挂颈影 + 6DoF 身体联动**：侧转时自动浮现细腻鼻梁折线；颈影挂接实时变形后的下颌最底点（`jawY - 2`），结合 `Body → Neck → Head` $C^1$ 连续偏移确保 `neckSeamCrackPx === 0`；
   - **二次元透刘海三件套**：当 `hairStyle !== 'bald'`（或存在 `hairFront` 自定义贴图）时，按严格 z-order 渲染：先在额头（`clipMaskId = 'face'`）叠一层随 `angleX/Y` 偏移的**动态刘海额头投影**（`bangsShadowOpacity = 0.22`）→ 再画前发刘海 → 再在刘海之上叠绘 **68% 不透明度的透刘海眉毛**（`translucentBrowAlpha = 0.68`）与 **28% 不透明度的透刘海眼上睫毛**（`translucentLashAlpha = 0.28`），瞬间拉满一线二次元 Live2D 番剧质感！

### B. `Nb3LayeredPackRef` 真实手绘拆层贴图网格蒙皮（WebGL2 + C++20 双端直通！）
- 在 `headrig-schema.ts` 与 `headrig_schema.hpp/.cpp` 为 `HeadRigProjectV1` 新增可选 `skullSurface?: SkullSurfaceConfigV1` 与 `layeredPack?: Nb3LayeredPackRef`（旧 3.7.5 JSON 缺省 100% 向后兼容！）；
- 当 `layeredPack` 存在时（即输入由 `nb3-gflow-split.py` 从任意二次元立绘拆出的真实 16 层 PNG）：
  1. `body`（肩颈与衣领）锚定在肩颈原位，仅施加极柔和的 6DoF 身体联动，确保 **`neckSeamCrackPx === 0`、衣领稳留肩颈不脱节**；
  2. `faceBase` 贴图绑定至 **15 行 `SkullSurface` 精细变形网格**（转头时直接对真实厚涂手绘脸颊与下颌做球面重塑，100% 保留手绘笔触！），下方贴合 `jawNeckShadow` 动态颈影与 `rearHair` / `hairShadowPatch`；
  3. `eyeScleraL/R` 写入独立 Stencil，驱动真实 `eyeIrisL/R` + `eyeHighlightL/R` 做 7 层果冻追随，真实 `eyeUpperLashL/R` 按眼睑开合曲线做逐列贴缘弯曲变形；
  4. `hairFront`、`hairSideL/R`、`rearHair` 绑定 **4×4 三次贝塞尔曲面 FFD 网格**（刘海沿额头立体绕转、侧发随脸型与物理惯性摆动），并在额头叠动态刘海投影、在刘海之上叠 68% 透眉与 28% 透上睫毛；
  5. 口腔以自动吸取的唇色/原画口区叠加等宽 AIUEO 6 形连续张闭与内腔裁切！
- `HEADRIG_EXPRESSION_PRESETS` 补充 `vowel-a / vowel-i / vowel-u / vowel-e / vowel-o` 快捷态供工坊与 QA 闭环调用；
- `headrig-export.ts` 导出的离线独立 HTML 同步内置升级后的 `SkullSurface` + `layeredPack` 真实贴图蒙皮 + 透刘海 + 抗锯齿渲染器；
- `native/kaiwu-motion-engine/tests/engine_tests.cpp` 新增断言：15° 远眼收缩比、35° 后脑阴影环宽约束、6DoF 零颈缝、`layeredPack` 真实贴图蒙皮渲染通过、AIUEO 5 态互异、Wink 串扰 `0/255`、Stencil 外漏 `0/255` 且全部既有 Phase 1–4 用例 100% 绿！

## 4. 极轻自检（≤ 45 秒）
1. `pnpm --filter @kaiwu/live2d-runtime typecheck; pnpm exec vitest run tests/v37/EDITORIAL/skull-headrig-dual.test.ts tests/v37/EDITORIAL/headrig-deformer.test.ts`
2. `powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/build.ps1; native/kaiwu-motion-engine/bin/engine_tests.exe`

## 5. 极简完工回执
干净 `git commit` 后向 `ctrl-kw37` 发 ≤ 5 行摘要（commit SHA、变更文件数、Typecheck/Vitest/C++ build & engine_tests 退出码与 RX 6800 XT HeadRig 帧耗时）。
