# 施工单 01：四层画幅无关空间 × 统一 CCS 3D 头骨代理曲面 × 同心发壳（双端同源，`kw37p6-ccs-surface-dual`）

## 1. 唯一目标与模型约束
- 一步根治两大 P0 架构硬伤（WebGL2 + C++20 D3D11 **1:1 逐公式同源，12 格单格 RGB MAD `< 1.0/255`**！）：
  1. **彻底拔除全部 `16:9` / 画幅像素特判**（删除 `wide = project.width*9 === project.height*16` 等分支），以 **`Asset → CCS(IPD=1.0) → Scene/Framing → Viewport`** 四层空间彻底隔离几何变形与视口尺寸，确保 `1280×720`、`1279×720`、`1281×720`、`1024×1024`、`720×1280` 投影前 CCS 状态逐位一致、后发与远虹膜移动方向 100% 相同！
  2. **彻底替换 5 套独立 2D 五官位移与远眼硬 `clamp(0.45)`**：让 `faceBase`、眼白、虹膜、高光、上下睫毛、眉毛、鼻梁、嘴唇、双耳与四层发壳**全部绑定在同一个 CCS 3D 头骨代理曲面 `ProjectCCS(x, y, z; yaw, pitch, roll)`**，消除转头 `0°→35°` 换脸感、远眼 `25°` 锁死平线与鼻翼折叠拉伸！
- **执行配置**：`codex / gpt-6.3-astra / high / default`（严禁加速）。

## 2. 独占写入白名单（100% 物理互斥）
- `packages/live2d-runtime/src/{ccs-surface.ts(新建),headrig-schema.ts,skull-surface.ts,headrig-deformer.ts,headrig-stage.ts,headrig-export.ts}`
- `native/kaiwu-motion-engine/src/{ccs_surface.hpp(新建),headrig_schema.hpp,headrig_schema.cpp,headrig_mesh.hpp,headrig_mesh.cpp,headrig_renderer.hpp,headrig_renderer.cpp,headrig_shaders_hlsl.hpp}`
- `native/kaiwu-motion-engine/tests/engine_tests.cpp`
- `tests/v37/EDITORIAL/{ccs-surface-dual.test.ts(新建),skull-headrig-dual.test.ts,headrig-deformer.test.ts}`
- **严禁触碰**：`packages/live2d-runtime/src/{index.ts,physics-spring.ts,motion-chain.ts,scene-motion-*.ts}`、`native/kaiwu-motion-engine/src/{physics_spring.hpp,motion_chain.hpp}`、`apps/**`、`rust/**`、`scripts/**`、冻结目录。

## 3. 零省略实现规格（TS & C++ 逐行同源）

### A. 新建 `packages/live2d-runtime/src/ccs-surface.ts` & C++ 镜像 `native/kaiwu-motion-engine/src/ccs_surface.hpp`
1. **模块依赖硬禁令**：
   - `ccs-surface.ts` 与 `ccs_surface.hpp` 的全部导出函数签名中，**绝不允许出现 `viewportWidth`、`viewportHeight`、`aspectRatio`、`wide`、`is16by9` 或任何画布像素判断！**
   - 所有几何单位严格以瞳距 **`IPD = 1.0`** 归一化（右手系：$+X$ 向右、$+Y$ 向上、$+Z$ 指向观察者；或与现有 `720` 画板换算时通过单一常量标尺 `unit = ipdPx / 206`，但内部全部物理/角度/曲面计算只认无量纲 `IPD`！）。
2. **统一 3D 头骨代理曲面 $P_0(x, y) = (x, y, z_{\text{base}} + \Delta z_{\text{relief}})$**：
   - **纵向变截面超椭球**（$p = 2.35$）：
     $z_{\text{base}}(x, y) = R_z \sqrt{\max(0, 1 - |x / R_x(y)|^p - |(y - y_c)/R_y|^2)}$；
     其中 $R_x(y)$ 在颧骨线以上饱满支撑太阳穴、在颧骨线以下经平滑 Hermite 曲面向下颌尖收束；
   - **Wendland 紧支撑局部深度场** $\phi(r) = (1 - r)_+^4(4r + 1)$（局部严格紧支撑，绝不让鼻梁牵动眼眶！）：
     - 鼻梁与鼻尖微凸：`+0.11 IPD`（半宽 $\sigma_x \approx 0.24\,\text{IPD}$ 平滑过渡到内眼角/苹果肌）；
     - 双眼窝微凹：`-0.05 IPD`（外眼角深度低于内眼角，自然赋予眼眶真实曲面法线！）；
     - 口周前凸弧面：`+0.07 IPD`（中央隆起向双嘴角自然收落）；
     - 双耳锚定在 $z \approx -0.30\,\text{IPD}$ 侧后方，侧转自然被脸颊遮挡/显露；
   - **强制高度场梯度钳制（Zero-Foldover 硬约束）**：
     - 对曲面高度场解析梯度（或网格节点差分梯度）强制施加平滑软限幅使 $\max |\nabla z(x, y)| \le 0.45$，从数学上根除 `±28°` 转头时的鼻翼背面翻转与鼻影斜拉糊带！
3. **$C^\infty$ 软饱和有效转角包络 + 零姿态绝对重合投影 `projectCcsPoint()`**：
   - $\theta_{\text{eff}} = \theta_{\max}\tanh(\theta / \theta_{\max})$（默认 $\theta_{\max} = 28^\circ$，绝不对转角或远眼宽做任何硬 `clamp()` 锁死！）；
   - $\phi_{\text{eff}} = \phi_{\max}\tanh(\phi / \phi_{\max})$（抬头/低头分别按安全包络平滑饱和）；
   - 绕头骨旋转枢轴 $O_h = (0, -0.15, -0.82)\,\text{IPD}$ 做标准 3D 旋转 $P' = R_z(\psi) R_y(\theta_{\text{eff}}) R_x(\phi_{\text{eff}})(P_0 - O_h) + O_h$；
   - **零姿态原画绝对重合**：采用正交基准 $\Pi_0(P) = (P_x, P_y)$ 叠加仅在非零转角生效的温和透视缩放因子 $1 + \lambda_p \frac{P'_z - P_{0z}}{f - P'_z}$（$f = 8.0\,\text{IPD}, \lambda_p = 0.65$），确保 $\theta=\phi=\psi=0$ 时**任意顶点投影位移严格为 `0.000000`**，原画 UV 永远不被改写！
4. **二次元美学修正（远侧眼不挤扁、不卡死 + 鼻梁虚拟法线残差影）**：
   - **远侧眼曲面连续透视**：眼白、虹膜、高光、上下睫毛与眉毛共享同一个 CCS 眼眶局部曲面，对其局部切向旋转施加二次元美学阻尼 $k_{\text{anime}} = 0.62$，并同步对眼眶网格（含眼白与上下眼睑！）施加平滑联动微高缩 $g_h = 1 - \eta_f[\max(0, -s_e\sin\theta_{\text{eff}})]^2$（$\eta_f = 0.16$）；**完全删除旧 `eyeWidth = max(.45, 1 - 1.1*turnSqueeze*amount)`！** 保证远眼宽在 `0° → 35°` 严格平滑递减、25°→35° 绝不再出现水平卡死平线、且远眼外角与脸颊边缘保留安全间距！
   - **口周弧面投影**：`mouth` 原画贴图与 AIUEO 口腔绑定在同一口周前凸曲面 $Z_{\text{face}} + 0.07(1 - s^2)$，转头自然呈现近长远短的真实 3/4 透视，绝不再正面贴纸横移！
   - **虚拟法线暗部残差影（双端片元着色器 / 柔和叠加层）**：在 `faceBase` 鼻梁远侧叠加随 $|\sin\theta_{\text{eff}}|$ 从 `0` 平滑渐增至 `0.11` 的原画暗色柔和阴影（正面 `G(0) === 0` 零变色），补齐 3/4 立体纵深而不糊笔触！
5. **发丝四层同心壳层 + 顶边满画幅裙边缓冲**：
   - `hairShadowPatch (+0.015)`、`hairSideL/R (+0.055)`、`hairFront (+0.095)`、`rearHair (-0.42)` 全部投影在同一 CCS 头骨曲面 $z_k = z_{\text{base}} + d_k$ 上，**彻底删除旧代码里按 `if (wide)` 切换正负 `wrap` 符号的致命 Bug！**（由于 `rearHair` 位于头骨枢轴 $O_h$ 后方 $z < O_{h,z}$，3D 旋转天然在任何画幅下都向一致的物理反方向产生正确立体视差！）
   - 发根附着权重 $w_{\text{root}}(s) = 1 - \text{smoothstep}(s_{\text{lock}}, 1.0, s)$：发根刚性跟头锁死零脱节，发梢叠 `(1 - w_root) * physOffset`；
   - 当检测到原画顶边存在连续发丝像素（`isTopBleed`）时，自动向顶边外延 `0.25 IPD` 裙边（UV 钳制至顶行）防歪头拉出顶边黑缝！

### B. 四层画幅无关 Framing & Viewport 适配（`headrig-deformer.ts` / `headrig-stage.ts` & C++ `headrig_mesh.cpp` / `headrig_renderer.cpp`）
1. 在 `evaluateHeadRigGeometry` 与 C++ `buildMesh` 中：
   - **角色主体（含头部、身体、头发、耳坠）的几何计算仅输入 CCS 坐标与姿态，彻底剥离 `project.width` / `project.height` 的逻辑分支**；
   - `Framing` 层仅在最后一步输出画布坐标时，对角色整体施加单一连续缩放 `fitChar = min(viewW / assetW, viewH / assetH)`（连续无跳变），对 `background` 层独立施加连续 `cover` 缩放 `fitBg = max(viewW / assetW, viewH / assetH) * 1.07` 与柔和反向视差；
   - 保持既有 `body` 世界坐标锚定与 `neckSeamCrackPx === 0`、`bodyRollBottomGapPx === 0` 全部红线不退化！
2. `headrig-schema.ts` & C++ `headrig_schema.hpp/.cpp` 新增可选 `ccsSurface?: CcsSurfaceConfigV1`、`ccsAnchors?: CcsAnchorsV1`（旧 3.7.5/3.7.6 工程自动从 `eyeLCenter / eyeRCenter / faceCenter / mouthCenter` 推导默认 `CcsAnchorsV1`，100% 向后兼容！）；
3. `headrig-export.ts` 同步更新离线独立 HTML 播放器内置的新 `ccs-surface` 逻辑；
4. 新增 `tests/v37/EDITORIAL/ccs-surface-dual.test.ts` 与扩展 `native/kaiwu-motion-engine/tests/engine_tests.cpp`：
   - 断言 **零姿态重合误差 `< 1e-6`**；
   - 断言 **141 步 Yaw 扫描 (`-35°..+35°`) 远眼宽度 15°→35° 持续下降（无 25° 卡死平线）、眼高平滑微缩、核心面片 `det(J) > 0` 且 `κ(J) <= 2.2`**；
   - 断言 **跨画幅五分辨率 (`1280×720` / `1279×720` / `1281×720` / `1024×1024` / `720×1280`) 归一化 CCS 轨迹最大误差 `< 1e-4 IPD` 且后发/远虹膜方向 100% 一致**；
   - 断言 **WebGL2 vs C++20 顶点/投影误差 `< 1e-5 IPD`**！

## 4. 极轻自检（≤ 60 秒）
1. `pnpm --filter @kaiwu/live2d-runtime typecheck; pnpm exec vitest run tests/v37/EDITORIAL/ccs-surface-dual.test.ts tests/v37/EDITORIAL/skull-headrig-dual.test.ts tests/v37/EDITORIAL/headrig-deformer.test.ts`
2. `powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/build.ps1; native/kaiwu-motion-engine/bin/engine_tests.exe`
