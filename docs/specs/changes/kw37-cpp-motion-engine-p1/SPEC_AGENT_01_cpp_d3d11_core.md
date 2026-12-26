# 施工单 01：C++20 零依赖 D3D11 + HLSL 5.0 动态壁纸渲染核心与 C ABI（`kw37p1-cpp-d3d11-core`）

## 1. 任务目标与模型约束
- **唯一目标**：零第三方库实现工业级 **C++20 + Direct3D 11 + HLSL 5.0 2.5D 动态插画 / 动态壁纸渲染核心**与标准 C ABI 动态库导出（`kaiwu_motion.dll`）：支持 Windows 原生 WIC 无损图像编解码、启发式深度图、4 通道 RGBA 遮罩画笔数学、32×32 操控点柔体网格、8 步陡峭深度视差、镜头呼吸、12 点 Vogel 光圈景深 DoF、4 通道局部动力学（Wind/Ripple/Breath/Bloom+God Rays）、可选生理眨眼/呼吸口型融合、双深度层 GPU 空气粒子与电影后期色调统一！
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`（严禁加速）。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`assets/v37/editorial/scene-motion/manifest.json`（Wave 0 产出）
- **独占写入白名单**：
  - `native/kaiwu-motion-engine/include/kaiwu_motion.h`（新建，必须与 `SPEC_00` 第 3.2 节逐符号 100% 一致！）
  - `native/kaiwu-motion-engine/src/json_minimal.hpp`（新建）
  - `native/kaiwu-motion-engine/src/wic_image.hpp` & `.cpp`（新建）
  - `native/kaiwu-motion-engine/src/project_schema.hpp` & `.cpp`（新建）
  - `native/kaiwu-motion-engine/src/shaders_hlsl.hpp`（新建）
  - `native/kaiwu-motion-engine/src/d3d11_renderer.hpp` & `.cpp`（新建）
  - `native/kaiwu-motion-engine/src/c_api.cpp`（新建）
- **严禁触碰**：`native/kaiwu-motion-engine/src/{win32_host,cli_main}.*`、`native/kaiwu-motion-engine/{scripts,tests}/**`、`packages/**`、`apps/**`、`rust/**`、冻结目录。

## 3. 已实核工具链与系统库锚点
- 本机 VS 2022 MSVC `19.44.35229` x64，Windows SDK `10.0.26100.0`：`d3d11.h`、`dxgi1_2.h`、`d3dcompiler.h`、`wincodec.h`、`wrl/client.h`（`Microsoft::WRL::ComPtr`）；
- 链接库：`d3d11.lib dxgi.lib d3dcompiler.lib windowscodecs.lib ole32.lib`。

## 4. 零省略实现规格与假 API 熔断条款

### A. 零依赖 RFC-8259 JSON 与 WIC 图像模块（`json_minimal.hpp`、`wic_image.*`）
1. `json_minimal.hpp`：完整支持 Object、Array、String（含 UTF-8 与 `\"` `\\` `\uXXXX` 转义）、Number（double）、Bool、Null；遇到语法错误返回精确行列号错误信息（触发 `KM_ERR_INVALID_JSON`）。
2. `wic_image.*`：
   - COM 初始化用 `CoInitializeEx(nullptr, COINIT_MULTITHREADED)`（若返回 `RPC_E_CHANGED_MODE` 容忍继续，绝不失败）；
   - `DecodeImageRgba(utf8Path, outImage, outErr)`：通过 `IWICImagingFactory` + `CreateDecoderFromFilename` + `IWICFormatConverter` 强制转为 `GUID_WICPixelFormat32bppRGBA`（直通 8-bit RGBA），支持 PNG/JPEG/BMP/TIFF/WebP；文件不存在返 `KM_ERR_FILE_NOT_FOUND`，损坏图像返 `KM_ERR_INVALID_IMAGE`；
   - `EncodePngRgba(utf8Path, width, height, rgbaBytes, stride, outErr)`：通过 `GUID_ContainerFormatPng` 无损写 8-bit RGBA PNG（自动递归确保父目录存在）；
   - `GenerateHeuristicDepthRgba(srcRgba, w, h)`：结合中心椭圆先验 + 3×3 Sobel 局部清晰度 + 垂直地平线渐变 + 2 轮盒式平滑，生成自然 8-bit 灰度深度图；
   - `PaintMaskStroke(maskRgba, w, h, stroke)`：严格按 `channel (0..3)` 独立修改对应 R/G/B/A 通道，径向柔边衰减，`erase=1` 擦除，`ComputeMaskRatios` 精确计算 4 通道非零像素占比。

### B. 工程 Schema 加载与严格校验（`project_schema.*`）
- 严格映射 `SPEC_00` 第 3.1 节全部字段与默认值；
- 校验规则：
  - 任何图像路径含 `http://` 或 `https://` → 返回 `KM_ERR_EXTERNAL_URL`；
  - `baseImagePath` 缺失或解码失败 → `KM_ERR_FILE_NOT_FOUND` / `KM_ERR_INVALID_IMAGE`；
  - `depthMapPath` 非空但解码失败，或灰度方差 `< 1.0`（纯黑/纯白无效深度图）→ 返回 `KM_ERR_INVALID_DEPTH_MAP`（绝不静默跳过！）；若 `depthMapPath` 尺寸与主画不同但有效，则用 WIC `IWICBitmapScaler`（Fant/Linear）自动重采样匹配主画尺寸，或当非正尺寸时拒收 `KM_ERR_INVALID_DEPTH_MAP`；
  - 全部 `*CyclesPerLoop` 强制夹紧 `>= 1` 正整数，保证无缝循环。

### C. 内置 HLSL 5.0 电影级渲染管线（`shaders_hlsl.hpp` + `d3d11_renderer.*`）
必须提供以下完整可编译的 HLSL 5.0（`vs_5_0` / `ps_5_0`）着色器，并确保既可由运行时 `D3DCompile` 编译，也可由独立 `fxc.exe` 静态验证 0 error：
1. **主网格顶点着色器（`VS_SceneMain` · 32×32 高密网格 = `2048` 三角面）**：
   - 输入 `cbuffer` 含 `float4 uPinsPosRad[16]`（`xy=pos, z=radius, w=kind(0=fixed,1=sway)`）、`float4 uPinsMotion[16]`（`xy=amp, z=phase, w=cycles`）、`float uTNorm`（`frac(timeSec / durationSec)`）；
   - 对每个顶点计算所有 `fixed` 钉锚定因子 `anchor *= (1.0 - exp(-d2 / (2*r*r)))`，再叠加所有 `sway` 钉的整数周期正弦偏移 `sin(2π * cycles * uTNorm + phase) * amp * exp(-d2 / (2*r*r)) * anchor`，丝滑柔体形变且首尾 100% 闭合！
2. **主画面像素着色器（`PS_SceneMain`）**：
   - **镜头呼吸与微漂移**：以 `(0.5, 0.5)` 轻微放大 `1.045` 防边缘露黑 + `cameraBreatheAmp * sin(2π * uTNorm)` 推拉 + 柔和双谐波漂移；
   - **8 步陡峭深度视差（Steep Parallax Mapping）**：从 `tDepth`（近=1，远=0）沿 `uPointer * depthStrength` 步进 8 次找到精确视差偏移 `pUv`（带柔和边界钳制）；
   - **4 通道遮罩 `tMask` 局部动力学**：
     - **Wind (`m.r`)**：沿 `windAngle` 垂直方向施加双频错峰流动波（周期严格为 `windCyclesPerLoop * 2π * uTNorm`），让每一缕发丝/衣角自然波浪流动；
     - **Ripple (`m.g`)**：高频双波干涉折射偏移（`rippleCyclesPerLoop` 整数周期）+ 轻微液体高光微闪；
     - **Breath (`m.b`)**：相对 `(breathAnchorX, breathAnchorY)` 施加周期柔和扩张与轻提；
   - **12 点 Vogel 圆盘景深虚化（DoF）**：依据 `abs(depth - focusDepth) * aperture` 采样，焦内人物锐利、前景与背景电影柔焦；
   - **可选局部微表情融合（`tBlink` / `tMouth`）**：严格使用视差后共享 UV，在 `blinkBounds` / `mouthBounds` 内按柔和椭圆羽化混合：
     - 眨眼曲线：真实生理快眨（1 个 6s 循环内 2 次自然快眨，每次闭眼 0.14s → 快速自然睁开，绝非匀速淡入淡出！）；
     - 口型呼吸曲线：缓慢柔和的微张 ↔ 轻闭呼吸循环（整数周期闭合！）；
   - **局部辉光 Bloom + 12 步径向体积圣光 God Rays (`m.a`)**：在 `tMask.a` 标记区域叠加 12 步径向光束采样（从 `godRaysOrigin` 向四周辐射衰减）+ 暖色柔光溢出，带柔和呼吸脉冲！
   - **电影后期 Post-FX**：边缘光学色散（距中心 `>0.35` 轻度 RGB 分离）+ ACES 柔和曝光色调映射 + 电影暗角（Vignette）+ 低幅细微胶片颗粒 + `uDebugView` 遮罩/深度热图可视化叠加！
3. **双深度层 GPU 空气粒子着色器（`VS_Particle` + `PS_Particle` · Instanced Quad）**：
   - 实例化渲染 `particleCount`（0..128）颗粒子；每颗粒子由确定性哈希派生初始坐标、深度 `z ∈ [0.15, 0.95]`、大小与速度，位置按 `frac(basePos + round(speed) * uTNorm)` 保证 **100% Seamless Loop**；
   - 随 `uPointer` 做强前景 2.5D 视差，并根据 `|z - focusDepth|` 自动焦外散景模糊；支持 4 种片元形态（`amber-dust` 柔光圆斑、`jelly-bokeh` 柔和心形焦外光斑、`petal-drift` 旋转飘瓣、`spark-ember` 尖锐微星），Additive 透明混合！
4. **D3D11 设备初始化与诚实遥测（`d3d11_renderer.cpp`）**：
   - `forceWarp == false` 时先用 `D3D_DRIVER_TYPE_HARDWARE`（读取 `IDXGIAdapter::GetDesc` 写入 `adapter_name`，`is_hardware_gpu = 1`），仅在硬件不可用时回退 `D3D_DRIVER_TYPE_WARP` 并诚实标记 `is_hardware_gpu = 0`；
   - `forceWarp == true` 直接使用 `D3D_DRIVER_TYPE_WARP` 并标记 `is_hardware_gpu = 0`；
   - 离屏渲染支持 `D3D11_USAGE_STAGING` 高速 Readback，实时预览/桌面宿主支持 `IDXGISwapChain` 垂直同步直出；
   - `c_api.cpp` 完整导出 `SPEC_00` 第 3.2 节全部 `KM_API` 函数（空指针/ABI 版本不匹配一律返 `KM_ERR_INVALID_ARG` 绝不崩溃！）。

## 5. 施工步骤
- Step 1：按 `SPEC_00` 第 3.2 节零字不差落盘 `include/kaiwu_motion.h`。
- Step 2：实现 `json_minimal.hpp`、`wic_image.*` 与 `project_schema.*`。
- Step 3：实现 `shaders_hlsl.hpp` 并用本机 `fxc.exe` 离线验证 4 个 shader entry（`VS_SceneMain` / `PS_SceneMain` / `VS_Particle` / `PS_Particle`）0 error。
- Step 4：实现 `d3d11_renderer.*` 与 `c_api.cpp`，并在本地用 `cl.exe /std:c++20 /LD` 验证 `kaiwu_motion.dll` 零警告/零错误编译通过。

## 6. 严禁事项
- 严禁引入任何第三方头文件或库；严禁把临时 `.obj`/`.dll` 提交进 Git；严禁静默跳过损坏深度图或伪造硬件 GPU 标志；严禁修改 02 路白名单内任何文件。

## 7. 极轻自检（≤ 30 秒）
1. 调用 VS2022 `vcvars64.bat` 编译 `kaiwu_motion.dll` 至 `$env:TEMP\kw37p1-check\kaiwu_motion.dll`（退出码 `0`）；
2. 用 `fxc.exe` 对 `VS_SceneMain`、`PS_SceneMain`、`VS_Particle`、`PS_Particle` 离线编译校验（均退出码 `0`）。

## 8. 极简完工回执
干净 `git commit` 后向 `ctrl-kw37` 发 ≤ 5 行摘要（commit SHA、新增文件数、DLL 编译与 fxc 校验退出码）。
