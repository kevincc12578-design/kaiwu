# 施工单 02：免授权 HeadRig 2.5D WebGL2 通用内核 + 参数化角色再生成工厂（`kw37p4-headrig-webgl-core`）

## 1. 任务唯一目标与模型约束
- **唯一目标**：在 `@kaiwu/live2d-runtime` 中实现免 Cubism 授权、骨架与角色皮肤完全解耦的 **Kaiwu HeadRig 2.5D WebGL2 核心引擎**：覆盖 `±35°` 球面转头 + 后脑阴影体积环 + 双耳 3D 遮挡反转、独立左右眼网格变形（Wink / 半眯 / 弯月笑眼 / 圆睁）+ GPU Clipping Mask + 虹膜果冻物理、VBridger 级 `MouthOpen × MouthForm × MouthSkew` 连续变形口腔（GPU 内腔裁切虎牙与舌头 + 单侧歪嘴邪笑）、世界重力单摆耳坠物理、**纯离线参数化角色皮肤再生成工厂**（3 基准角色 + 任意种子/配色/瞳型/饰品实时再生成新角色）、独立离线 HTML/C++ 工程导出以及 12 格 `headrig-audit-sheet`！
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`（严禁加速）。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`packages/live2d-runtime/src/{physics-spring.ts,scene-motion-stage.ts,wallpaper-export.ts,index.ts}`
- **独占写入白名单**：
  - `packages/live2d-runtime/src/headrig-schema.ts`（新建）
  - `packages/live2d-runtime/src/headrig-pendulum.ts`（新建）
  - `packages/live2d-runtime/src/headrig-deformer.ts`（新建）
  - `packages/live2d-runtime/src/headrig-presets.ts`（新建）
  - `packages/live2d-runtime/src/headrig-stage.ts`（新建）
  - `packages/live2d-runtime/src/headrig-export.ts`（新建）
  - `packages/live2d-runtime/src/index.ts`（仅追加导出，严禁破坏任何既有 V5/P2/P3 导出！）
  - `tests/v37/EDITORIAL/headrig-pendulum.test.ts`（新建）
  - `tests/v37/EDITORIAL/headrig-deformer.test.ts`（新建）
- **严禁触碰**：`packages/live2d-runtime/src/{physics-spring.ts,scene-motion-*.ts,camera-head-tracker.ts,wallpaper-export.ts,webgl-mesh-stage.ts}`、`native/**`、`apps/**`、`rust/**`、`scripts/**`、冻结目录。

## 3. 零省略算法与架构规格

### A. `headrig-schema.ts` & `headrig-presets.ts`（角色再生成解耦工厂）
1. 完整实现 `SPEC_00 §3.1 ~ §3.3` 的 `HeadRigParamState`（16 维）、`HeadRigPendulumConfig`、`HeadRigPendulumState`、`HeadRigStyleRecipe`、`HeadRigProjectV1` 及严格校验函数 `assertHeadRigProject(project)`（坏参数/缺字段抛出 `INVALID_HEADRIG_PROJECT`）。
2. **`headrig-presets.ts`**：
   - 内置 3 套原创高清基准配方（严禁复制第三方受版权图！）：
     - `bald-studio`（经典光头基础头模标杆：冷紫高光大眼 + 粉红后脑阴影环 + 优雅小虎牙 + 右耳银质长吊坠，专供展示纯几何转头与表情）；
     - `silver-frost`（银蓝冷系短发 + 琥珀星瞳 + 双耳环链）；
     - `cherry-vamp`（暖棕樱桃甜系 + 粉红心瞳 + 玻璃心耳坠 + 小虎牙）。
   - 导出 **`regenerateHeadRigProject(seed, overrides?)`** 与 **`HEADRIG_EXPRESSION_PRESETS`**（`neutral`、`happy-fang`、`wink-l`、`wink-r`、`smug-skew`、`surprised-o`、`pout-angry`、`sleepy-smile`）：
     - 传入不同 `seed`（或指定肤色/瞳色/瞳型/虎牙/耳饰/发型），确定性地再次生成一个视觉截然不同但几何 100% 合法的全新 `HeadRigProjectV1` 角色工程！

### B. `headrig-pendulum.ts`（世界重力单摆 + 虹膜果冻求解器，与 C++ 逐公式同源！）
- 使用 `Math.fround` + `double` 步长 `dt = Math.min(dtSec, 1 / 30)` 2 子步解析半步对称注入 + `maxAngle * Math.tanh(val / maxAngle)` 软限幅（完全镜像 `headrig_pendulum.hpp`）：
  - **耳坠世界重力单摆**：
    - `restAngle = -headZRad * cfg.gravityGain`（头向一侧歪时，耳坠目标稳态角自动补偿回世界竖直向下！）；
    - 将头部横向速度差分 `dHeadX` 与倾角速度差分 `dHeadZ` 注入摆角速度，绕 `restAngle` 做二阶阻尼摆动，急停后产生 2~3 拍自然回荡并在 `<= 1.5s` 回稳；
  - **虹膜果冻物理**：眨眼开合瞬变 `dEyeOpen` 与转头速度激励 `irisJellyX/Y`，在 `0.25~0.45s` 内产生细腻果冻微弹；
  - **上睫毛末端物理**：`lashLagL/R` 随 `dEyeLOpen/dEyeROpen` 产生极轻柔的闭合微滞后回弹。

### C. `headrig-deformer.ts`（`Keyform2D` 九宫格球面变形器 + 22 层几何骨架）
- 编写纯数学、零 DOM 依赖、与 C++ `headrig_renderer` 100% 对齐的 2.5D 参数化网格生成器 `evaluateHeadRigGeometry(project, params, pendulum)`，输出带严格 `zOrder` 与 `clipMaskId` 的渲染图元清单：
  1. **球面转头与后脑阴影体积环（`±35° angleX, ±30° angleY, ±22° angleZ`）**：
     - 脸颊轮廓采用 32 段闭环平滑参数网格：随 `angleX` 远侧颧骨与下颌收窄内扣、近侧饱满展开；随 `angleY` 抬头圆润展开、低头下巴透视收尖；
     - 后脑阴影体积环（`headBackRim`）位于脸底后方，沿 `(-angleX, -angleY)` 立体偏移并随 `hypot(angleX, angleY)` 增厚露出，营造极强立体头骨厚度！
  2. **双耳 3D 视差缩放与遮挡层级反转**：
     - 左耳/右耳的 `zOrder` 随 `angleX` 动态切换（向右转 `angleX > 0.25` 时左耳缩窄并压在脸颊后方被自然遮挡，仅下垂耳饰可从颌下晃出；右耳展开居前；向左转同理对称！）；
     - 鼻尖独立高出脸平面（更大 `angleX/Y` 球面视差系数），一转头立刻凸显五官纵深！
  3. **独立左右眼参数化网格 + GPU 裁切**：
     - 左眼/右眼各自独立计算上眼睑贝塞尔弧（随 `eyeOpen` 下压 + 随 `eyeSmile` 弯月拱起）与下眼睑贝塞尔弧（随 `eyeSmile` 向上拱起形成弯月笑眼！），由眼眶白底 `sclera` 作为严格 `clipMaskId = 'eyeL' | 'eyeR'` 裁切完整虹膜（虹膜按 `eyeBallX/Y` 平移 + `irisJellyX/Y` 微弹，绝不出眶！）；
     - 左右独立眉毛随 `browY` 与 `browAngle` 独立平移/旋转/弯曲，支持温柔、生气、八字眉！
  4. **VBridger 级连续口腔（`MouthOpen × MouthForm × MouthSkew` + 内腔裁切）**：
     - 上唇线与下唇线由 `mouthOpen`（开合度）、`mouthForm`（嘴角上扬/下撇 + 宽度）、`mouthSkew`（左右不对称歪嘴邪笑！）连续计算闭环口腔内腔多边形作为 `clipMaskId = 'mouth'`；
     - 上排牙齿/小虎牙与舌头**严格裁切在口腔内腔内部**（内腔外漏出严格 `0/255`！），闭嘴时自动收敛为精致单唇线（含微笑/冷漠/撇嘴/歪嘴），张口时平滑显现内腔、小虎牙与舌头！
  5. **世界重力单摆耳坠 + 可选头发层**：
     - 耳坠锚定在对应耳垂变形后的实时世界坐标上，按 `pendulum.earringAngleRad` 旋转（歪头时始终竖直垂落并随急停摇摆！）；
     - 若 `recipe.hairStyle !== 'bald'`（或存在 `customTextures.hairFrontDataUri`），叠加发根锚定头顶、发梢随物理微摆的发型层！

### D. `headrig-stage.ts` & `headrig-export.ts`
- `mountHeadRigStage(canvas, project)`：基于 **WebGL2（支持 GPU Stencil Buffer 硬件裁切眼白与口腔内腔！WebGL2 不可用时诚实降级 Canvas2D 并在 telemetry 显式标记 `backend: 'canvas2d-fallback'`）** 实时 60fps 渲染；支持 `stepPhysics(dt, params)`、`renderFrame(params, pendulum?)`、`setProject(next)`、`renderAuditSheetDataUri()`（1600×900 4×3 12 格放大表：正脸 / 左转35° / 右转35° / 仰头 / 低头 / 左Wink / 右Wink / 弯月大笑 / O口惊讶 / 虎牙大笑 / 歪嘴邪笑 / 歪头重力耳坠急停回摆！）；
- `buildStandaloneHeadRigHtml(project)` & `exportHeadRigForCppEngine(project)`：导出 100% 零外网、双击可玩的独立交互 HTML 以及与 Phase 4 C++ 引擎 100% 互通的 ZIP 工程包！

## 4. 极轻自检（≤ 30 秒）
1. `pnpm --filter @kaiwu/live2d-runtime typecheck`
2. `pnpm exec vitest run tests/v37/EDITORIAL/headrig-pendulum.test.ts tests/v37/EDITORIAL/headrig-deformer.test.ts`（含：`angleZ=±22°` 重力竖直补偿 `< 0.5°` 断言、急停 2~3 拍回摆与 `<1.5s` 回稳断言、左右转头双耳遮挡翻转断言、独立 Wink 不串扰断言、口腔 5 态几何互异与 `regenerateHeadRigProject` 不同种子产出不同角色断言）

## 5. 极简完工回执
干净 `git commit` 后向 `ctrl-kw37` 发 ≤ 5 行摘要（commit SHA、变更文件数、Typecheck/Vitest 退出码）。
