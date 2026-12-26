# 施工单 03：C++20 + D3D11 原生 HeadRig 2.5D 引擎与 12 格质检表（`kw37p4-headrig-cpp-core`）

## 1. 任务唯一目标与模型约束
- **唯一目标**：为独立可复用、零第三方库的 C++20 + D3D11 引擎（`native/kaiwu-motion-engine/`）补齐与 `@kaiwu/live2d-runtime` 100% 同源的 **HeadRig 2.5D 原生渲染、世界重力单摆物理（`headrig_pendulum.hpp`）与 12 格 `headrig-audit-sheet` 子命令**，同时 100% 保持 `KM_ABI_VERSION = 1` 及 Phase 1–3 全部动态壁纸能力与单测零退化！
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`（严禁加速）。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`native/kaiwu-motion-engine/{include/kaiwu_motion.h,scripts/build.ps1,src/physics_spring.hpp,src/cli_main.cpp,src/d3d11_renderer.cpp,src/audit_sheet.hpp,tests/engine_tests.cpp}`
- **独占写入白名单**：
  - `native/kaiwu-motion-engine/**`（全部 C++ 源码、头文件、构建脚本与 `engine_tests.cpp`）
- **严禁触碰**：`packages/**`、`apps/**`、`rust/**`、`scripts/**`、`assets/**`、冻结目录。

## 3. 零省略实现规格

### A. `src/headrig_schema.hpp / .cpp` & `src/headrig_pendulum.hpp`
1. 解析 `schemaVersion == "3.7.5-headrig"` 的 `HeadRigProjectV1` JSON（完整支持 `SPEC_00 §3.1 ~ §3.3` 的 `recipe`、`defaultParams`、`pendulum`、`customTextures` 相对路径本地图片；拒绝任何 `http://`/`https://` 外链并返回 `KM_ERR_EXTERNAL_URL`！）。
2. `headrig_pendulum.hpp`：与 `packages/live2d-runtime/src/headrig-pendulum.ts` **逐行逐浮点精度（`float` 状态 + `double` 步长）一致**：
   - `Reset()`、`Step(double dtSec, const HeadRigParamState& params, const HeadRigPendulumConfig& cfg)`；
   - 2 子步解析半步对称注入 + `maxAngle * tanh(val / maxAngle)` 软限幅；
   - 世界重力耳坠单摆（`restAngle = -headZRad * gravityGain`）、虹膜果冻二阶弹簧与左右上睫毛末端滞后物理。

### B. `src/headrig_shaders_hlsl.hpp` & `src/headrig_renderer.hpp / .cpp`
1. 在 D3D11（RX 6800 XT 硬件优先，支持 `--force-warp` 软件对照）上实现完整 22 层参数化 HeadRig 2.5D 渲染管线：
   - 使用 **D3D11 DepthStencil State 硬件 Stencil Buffer** 对左眼眼白（`stencilRef = 1`）、右眼眼白（`stencilRef = 2`）、口腔暗红内腔（`stencilRef = 3`）执行**亚像素硬件级 Clipping Mask 裁切**——虹膜绝对不出眼眶、虎牙与舌头绝对不出口腔内腔（`0/255` 漏出！）；
   - 实现 `±35°` 球面转头下颌/颧骨轮廓变形、后脑阴影体积环露边增厚、双耳 `zOrder` 遮挡反转、独立左右眼网格变形（Wink / 半眯 / 弯月笑 / 圆睁）、独立双眉、VBridger 连续口腔（`MouthOpen × MouthForm × MouthSkew` 含单侧歪嘴邪笑）、世界重力单摆耳坠及可选发丝层/自定义贴图叠加！
   - 渲染器支持 MSAA 4× 或 2× 超采样抗锯齿，保证矢量/网格轮廓如原生 Live2D 般丝滑锐利！

### C. `cli_main.cpp` 新增 4 枚 HeadRig 子命令（零破坏既有子命令！）
1. `kaiwu_motion.exe headrig-inspect --project <json> [--force-warp]`：返回 JSON `{ ok, schemaVersion, adapterName, isHardwareGpu, frameMs, presetId, seed, pendulumRestAngleDeg }`；
2. `kaiwu_motion.exe headrig-render-frames --project <json> --out-dir <dir> --poses <neutral,turn-l,turn-r,wink-l,wink-r,mouth-o,mouth-fang,mouth-skew>`：渲染多姿态 PNG 并返回 JSON；
3. `kaiwu_motion.exe headrig-render-video --project <json> --out <mp4|webm> [--fps 60] [--force-warp]`：跑标准 8 秒 60fps 全动作演出（左右±35°转头 → 仰俯 → 独立左右 Wink → 弯月大笑 → O口/虎牙/歪嘴 → 歪头急停耳坠重力摆动），通过本机 `ffmpeg` 输出标准 H.264/VP9 视频；
4. `kaiwu_motion.exe headrig-audit-sheet --project <json> --out <png> [--force-warp]`：在 RX 6800 XT 上 `<= 1.0s` 产出 `1600×900` 4×3 12 格高清质检接触表 PNG（12 格分别为：正脸 / 左转35° / 右转35° / 仰头 / 低头 / 左Wink / 右Wink / 弯月笑 / O口 / 虎牙大笑 / 歪嘴邪笑 / 歪头急停重力耳坠），返回 JSON `{ ok, out, gridCols: 4, gridRows: 3, elapsedMs, isHardwareGpu, adapterName }`！

### D. 扩展 `tests/engine_tests.cpp`
- 保留全部既有动态壁纸测试与 12 项负测；
- 新增 HeadRig 硬断言：① 重力单摆 `angleZ=±22°` 稳态竖直偏差 `< 0.5°` 与急停 2~3 拍回摆；② 左/右转头双耳遮挡反转；③ 独立左右 Wink 未闭眼一侧像素差 `0/255`；④ 口腔 5 态互异且内腔外漏出 `0/255`；⑤ `headrig-audit-sheet` 合法 1600×900 产出；⑥ 外链贴图 URL 拒绝 `KM_ERR_EXTERNAL_URL` 负测！

## 4. 极轻自检（≤ 30 秒）
1. `powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/build.ps1`
2. `native/kaiwu-motion-engine/bin/engine_tests.exe`

## 5. 极简完工回执
干净 `git commit` 后向 `ctrl-kw37` 发 ≤ 5 行摘要（commit SHA、变更文件数、build/engine_tests 退出码与 RX 6800 XT 帧耗时）。
