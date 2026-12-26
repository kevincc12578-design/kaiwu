# 开物 v3.7 · Phase 1：独立可复用 C++20 + Direct3D 11 2.5D 动态壁纸引擎总契约（`kw37-cpp-motion-engine-p1`）

Status: Done · 2026-12-13 · 集成提交 `fb4cbee`（基于 `kevincc/ctrl-kw37 @ 6bd0bbc`，主仓 `master @ 19d54c3` 只读不动）

---

## 1. 两阶段战略目标、非目标与本机工具链实核

### 1.1 两阶段架构定位（先立独立可复用 C++ 引擎，再集成全端）
- **Phase 1（本轮交付）**：打造一颗**零第三方依赖、跨语言可长期复用**的工业级 **C++20 + Direct3D 11 2.5D 动态插画 / 动态壁纸引擎**（`native/kaiwu-motion-engine/`），产出标准 C ABI 动态库 **`kaiwu_motion.dll`** 与全能原生命令行工具 **`kaiwu_motion.exe`**：
  1. **遵循行业统一动态壁纸理念**：以**满画幅电影级完稿插画**为底（彻底摒弃“抠人贴渐变 + 廉价 SVG 贴纸”的割裂做法），通过 **灰度深度图（支持 Banana 3 / Nano Banana Pro 直出深度图、Colab Depth Anything V2、外部导入或内置启发式深度图）** + **4 通道 RGBA 遮罩（R=风吹流动 / G=水波与液滴折射 / B=局部呼吸 / A=局部辉光与体积射光 God Rays）** + **操控点柔体网格（Puppet Pins）** + **可选生理眨眼/呼吸口型微表情** + **双深度层 GPU 空气粒子** + **电影后期色调统一**，让**任意静态插画/海报**成为电影级无缝循环动态壁纸；
  2. **原生硬件 GPU 极速离线渲染**：在 RX 6800 XT 上经 D3D11 离屏渲染直连 `ffmpeg.exe` 管道，数秒产出 1080p/4K **60fps 无缝循环 MP4/WebM** 与无损 PNG 关键帧；
  3. **原生 Win32 60fps 交互预览窗 + 真 Windows 桌面动态壁纸挂载**：支持鼠标 3D 深度视差、实时快捷键切换 5 种遮罩/深度热图，并支持像 Wallpaper Engine 一样将 D3D11 窗口安全挂载至桌面图标下层（`Progman 0x052C → WorkerW`）及一键卸载还原；
  4. **标准 C ABI (`include/kaiwu_motion.h`)**：面向 Rust（`kaiwu-mcp`）、Python、Node.js、C# 与其他桌面工具长期复用。
- **Phase 2（下轮集成，契约在本轮冻结！）**：引擎实机画质经用户目审签收后，再将开物工作台的交互式遮罩涂抹画笔、画布打操控点、16 套平面海报一键转动态壁纸、Rust MCP 桥接与离线 HTML 分享全部无缝挂接到本轮冻结的 **`SceneMotionProjectV1` JSON 协议与 `kaiwu_motion.dll`**。

### 1.2 本机实核编译与运行环境（100% 真实存在，零臆造）
- **编译器**：VS 2022 BuildTools MSVC `19.44.35229` x64（`C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat`）；
- **Windows SDK `10.0.26100.0`**（全部实核 `True`）：
  - 头文件：`d3d11.h`、`d3dcompiler.h`、`wincodec.h`、`dxgi1_2.h`、`windows.h`；
  - 静态导入库：`d3d11.lib`、`dxgi.lib`、`d3dcompiler.lib`、`windowscodecs.lib`、`ole32.lib`、`user32.lib`、`gdi32.lib`；
  - 静态 HLSL 校验器：`C:\Program Files (x86)\Windows Kits\10\bin\10.0.26100.0\x64\fxc.exe`；
- **视频封装工具**：`D:\DevCache\bin\ffmpeg.exe`；
- **硬件显卡**：AMD Radeon RX 6800 XT 16GB（支持 D3D11.1 满血硬件加速）；
- **零外部包约束**：**禁止依赖 CMake、vcpkg、OpenCV、stb_image、nlohmann/json、SDL2 或 GLFW**！全部图像编解码走 Windows 原生 **WIC (`wincodec.h`)**，JSON 解析走自带轻量 RFC-8259 解析器，窗口与壁纸宿主走原生 **Win32 API**，3~5 秒纯 `cl.exe` 直编！

### 1.3 非目标与不可破坏红线
- 本轮（Phase 1）**不修改** `packages/**`、`apps/workbench/**`、`rust/**`、`scripts/v37/**`、历史冻结目录与主仓 `master @ 19d54c3`；
- 严禁把抖音第三方原图提交进 Git；Wave 0 完稿主画必须由本机 `gflow`（`nano-pro`）原创生成；
- 自动化测试与验证脚本**绝对禁止**实际篡改用户当前 Windows 真实桌面壁纸（真桌面挂载必须使用 `--dry-run` 验 `Progman/WorkerW` 句柄，实挂桌面仅由用户主动手敲 `kaiwu_motion.exe wallpaper` 触发！）；
- 严禁静默把 D3D11 WARP 软件光栅化伪装成硬件 GPU，必须在遥测 `adapterName` 与 `isHardwareGpu` 中诚实回报。

---

## 2. 冻结目录拓扑（完全独立，天然可抽离复用）

```text
assets/v37/editorial/scene-motion/             # [Wave 0 产出，待用户批示“开干”后生成]
  cherry-kiss-master.png                       # 满画幅电影级原创完稿插画（1280×720 16:9，统一光场，0 廉价贴纸）
  cherry-kiss-depth.png                        # 像素级对齐 8-bit 灰度深度图（近白 255 → 远黑 0；实测 Banana Pro + Depth Anything V2 核验）
  cherry-kiss-masks.png                        # 4 通道 RGBA 动效权重遮罩（R=风吹发丝, G=果冻心/泪珠折射, B=胸肩呼吸, A=掌心圣光与瞳孔辉光）
  cherry-kiss-blink.png                        # 可选：紧凑裁剪闭合眼睑微表情补丁（严格对齐主画）
  cherry-kiss-mouth.png                        # 可选：紧凑裁剪微张呼吸小虎牙补丁（严格对齐主画）
  cherry-kiss-project.json                     # 标准 SceneMotionProjectV1 范例工程文件（可直接喂给 kaiwu_motion.exe）
  manifest.json                                # 资产 SHA-256、深度图来源、边缘对齐度实测清单

native/kaiwu-motion-engine/                    # [Phase 1 核心交付 · 独立可复用 C++20 引擎]
  include/
    kaiwu_motion.h                             # 冻结公开 C ABI 头文件（纯 C99/C++20 兼容）
  src/
    json_minimal.hpp                           # 零依赖 RFC-8259 JSON DOM 解析器与精确行列错误提示
    wic_image.hpp / wic_image.cpp              # WIC PNG/JPG/WebP 无损解码 + PNG 编码 + 启发式深度图 + 4 通道遮罩画笔数学
    project_schema.hpp / project_schema.cpp    # SceneMotionProjectV1 加载、严格路径/周期/资产校验
    shaders_hlsl.hpp                           # 完整内置 HLSL 5.0 电影级渲染管线源码（支持 fxc 离线检查）
    d3d11_renderer.hpp / d3d11_renderer.cpp    # D3D11 离屏/SwapChain 统一渲染核（32×32 网格、8步深度视差、DoF、4通道动力、God Rays+Bloom、GPU粒子、电影后期）
    c_api.cpp                                  # kaiwu_motion.dll C ABI 导出实现
    win32_host.hpp / win32_host.cpp            # 原生 60fps 交互预览窗 + Windows WorkerW 真桌面壁纸挂载/还原
    cli_main.cpp                               # kaiwu_motion.exe 命令行工具（render-video/render-frames/preview/wallpaper/gen-depth/inspect）
  scripts/
    build.ps1                                  # 自动加载 VS2022 vcvars64.bat 编译 DLL/EXE/测试并跑 fxc 校验
    verify.ps1                                 # 全自动门禁验收（单测 + 负测 + 离屏出图 + 视差/无缝循环量化校验 + 60fps MP4/WebM 出片）
  tests/
    engine_tests.cpp                           # 原生 C++ 自动化单元测试（含正测与损坏输入负测）
```

---

## 3. 全量零省略共享契约（Phase 1 C++ 引擎 & Phase 2 开物前端共用！）

### 3.1 `SceneMotionProjectV1` JSON 工程协议（`schemaVersion: "3.7.4"`）

```json
{
  "schemaVersion": "3.7.4",
  "projectId": "cherry-kiss-wallpaper-v6",
  "title": "甜蜜的偏执 · CHERRY KISS",
  "width": 1280,
  "height": 720,
  "durationSec": 6.0,
  "fps": 60,
  "baseImagePath": "cherry-kiss-master.png",
  "depthMapPath": "cherry-kiss-depth.png",
  "depthSource": "gflow-nano-pro",
  "maskMapPath": "cherry-kiss-masks.png",
  "depthParallax": {
    "enabled": true,
    "strength": 0.024,
    "mouseFollow": true,
    "cameraBreatheAmp": 0.018,
    "cameraSwayAmp": 0.008,
    "dofEnabled": true,
    "focusDepth": 0.68,
    "aperture": 0.32
  },
  "localDynamics": {
    "windAmplitude": 0.011,
    "windFrequency": 3.0,
    "windCyclesPerLoop": 2,
    "windAngleDeg": -18.0,
    "rippleAmplitude": 0.006,
    "rippleCyclesPerLoop": 3,
    "breathAmplitude": 0.016,
    "breathAnchorX": 0.5,
    "breathAnchorY": 0.64,
    "breathCyclesPerLoop": 2,
    "glowIntensity": 0.85,
    "godRaysIntensity": 0.38,
    "godRaysOriginX": 0.5,
    "godRaysOriginY": 0.62
  },
  "puppetPins": [
    {
      "id": "pin_head_root",
      "label": "头顶锚点",
      "kind": "fixed",
      "x": 0.5,
      "y": 0.22,
      "radius": 0.22,
      "ampX": 0.0,
      "ampY": 0.0,
      "phaseRad": 0.0,
      "cyclesPerLoop": 1
    },
    {
      "id": "pin_hair_left",
      "label": "左碎发摆动",
      "kind": "sway",
      "x": 0.34,
      "y": 0.36,
      "radius": 0.16,
      "ampX": 0.012,
      "ampY": 0.005,
      "phaseRad": 0.0,
      "cyclesPerLoop": 2
    }
  ],
  "microExpression": {
    "enabled": true,
    "blinkImagePath": "cherry-kiss-blink.png",
    "blinkBounds": { "x": 0.36, "y": 0.24, "width": 0.28, "height": 0.16 },
    "blinkDepth": 0.68,
    "mouthImagePath": "cherry-kiss-mouth.png",
    "mouthBounds": { "x": 0.44, "y": 0.40, "width": 0.12, "height": 0.10 },
    "mouthDepth": 0.68
  },
  "atmosphere": {
    "particlePreset": "amber-dust",
    "particleCount": 48,
    "particleSpeed": 1.0,
    "particleColor": "#FFD2A6",
    "vignette": 0.28,
    "filmGrain": 0.025,
    "chromaticAberration": 0.0012,
    "exposure": 1.04
  }
}
```

- **路径解析规则**：相对路径均相对于该 JSON 文件所在目录解析；允许绝对路径；**禁止** `http://` / `https://` 外网 URL（遇到必须返回 `KM_ERR_EXTERNAL_URL`）；`depthMapPath` 省略或为空字符串时自动调用内置启发式深度图算法；`maskMapPath` 省略时自动创建全零 4 通道遮罩图。
- **枚举白名单**：
  - `depthSource`: `"gflow-nano-pro" | "colab-depth-anything" | "external-upload" | "heuristic-auto"`；
  - `particlePreset`: `"none" | "amber-dust" | "jelly-bokeh" | "petal-drift" | "spark-ember"`；
  - `puppetPins[].kind`: `"fixed" | "sway"`；
  - 所有 `*CyclesPerLoop` 必须为 `>= 1` 的正整数，以保证 **Seamless Loop 首尾零跳变无缝循环**！

### 3.2 冻结公开 C ABI 契约（`native/kaiwu-motion-engine/include/kaiwu_motion.h`）

```c
#pragma once
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#if defined(_WIN32)
  #if defined(KAIWU_MOTION_EXPORTS)
    #define KM_API __declspec(dllexport)
  #elif defined(KAIWU_MOTION_STATIC)
    #define KM_API
  #else
    #define KM_API __declspec(dllimport)
  #endif
#else
  #define KM_API
#endif

#define KM_ABI_VERSION 1u

typedef struct KmEngine KmEngine;

typedef enum KmResult {
  KM_OK = 0,
  KM_ERR_INVALID_ARG = 1,
  KM_ERR_FILE_NOT_FOUND = 2,
  KM_ERR_INVALID_JSON = 3,
  KM_ERR_INVALID_IMAGE = 4,
  KM_ERR_INVALID_DEPTH_MAP = 5,
  KM_ERR_EXTERNAL_URL = 6,
  KM_ERR_D3D11_INIT_FAILED = 7,
  KM_ERR_SHADER_COMPILE_FAILED = 8,
  KM_ERR_NO_PROJECT_LOADED = 9,
  KM_ERR_IO_FAILED = 10
} KmResult;

typedef enum KmMaskChannel {
  KM_MASK_WIND = 0,
  KM_MASK_RIPPLE = 1,
  KM_MASK_BREATH = 2,
  KM_MASK_GLOW = 3
} KmMaskChannel;

typedef enum KmDebugView {
  KM_DEBUG_NONE = 0,
  KM_DEBUG_MASK_WIND = 1,
  KM_DEBUG_MASK_RIPPLE = 2,
  KM_DEBUG_MASK_BREATH = 3,
  KM_DEBUG_MASK_GLOW = 4,
  KM_DEBUG_DEPTH = 5
} KmDebugView;

typedef struct KmCreateDesc {
  uint32_t abi_version;       // 必须为 KM_ABI_VERSION (1)
  uint32_t force_warp;        // 0=优先硬件 GPU (RX 6800 XT 等), 1=强制 WARP 软件回退测试
  uint32_t render_width;      // 0=采用工程默认 width
  uint32_t render_height;     // 0=采用工程默认 height
} KmCreateDesc;

typedef struct KmMaskStroke {
  KmMaskChannel channel;
  float x;                    // 0..1 归一化坐标
  float y;                    // 0..1 归一化坐标
  float radius_px;            // 笔刷像素半径 (1..512)
  float strength;             // 0..1 单次叠加权重
  float hardness;             // 0..1 边缘硬度
  uint32_t erase;             // 0=涂抹, 1=擦除
} KmMaskStroke;

typedef struct KmPuppetPin {
  uint32_t kind;              // 0=fixed, 1=sway
  float x;                    // 0..1
  float y;                    // 0..1
  float radius;               // 0.04..0.45
  float amp_x;                // -0.05..0.05
  float amp_y;                // -0.05..0.05
  float phase_rad;
  uint32_t cycles_per_loop;   // >= 1
} KmPuppetPin;

typedef struct KmFrameTelemetry {
  uint32_t width;
  uint32_t height;
  uint32_t mesh_triangle_count;
  uint32_t active_pin_count;
  uint32_t particle_count;
  uint32_t is_hardware_gpu;   // 1=真硬件 GPU, 0=WARP 降级（诚实上报！）
  float frame_ms;
  float mask_ratio_wind;
  float mask_ratio_ripple;
  float mask_ratio_breath;
  float mask_ratio_glow;
  char adapter_name[128];
} KmFrameTelemetry;

KM_API KmResult km_engine_create(const KmCreateDesc* desc, KmEngine** out_engine);
KM_API void     km_engine_destroy(KmEngine* engine);
KM_API const char* km_engine_get_last_error(const KmEngine* engine);

KM_API KmResult km_engine_load_project_file(KmEngine* engine, const char* project_json_path_utf8);
KM_API KmResult km_engine_load_project_json(KmEngine* engine, const char* json_utf8, const char* base_dir_utf8);
KM_API KmResult km_engine_resize(KmEngine* engine, uint32_t width, uint32_t height);
KM_API KmResult km_engine_set_debug_view(KmEngine* engine, KmDebugView view);

KM_API KmResult km_engine_paint_mask(KmEngine* engine, const KmMaskStroke* stroke);
KM_API KmResult km_engine_clear_mask_channel(KmEngine* engine, KmMaskChannel channel);
KM_API KmResult km_engine_set_pins(KmEngine* engine, const KmPuppetPin* pins, uint32_t count);

KM_API KmResult km_engine_render_rgba(
  KmEngine* engine,
  double time_sec,
  float pointer_x,
  float pointer_y,
  uint8_t* out_rgba_buffer,
  uint32_t out_stride_bytes,
  KmFrameTelemetry* out_telemetry);

KM_API KmResult km_engine_export_png(
  KmEngine* engine,
  double time_sec,
  float pointer_x,
  float pointer_y,
  const char* out_png_path_utf8,
  KmFrameTelemetry* out_telemetry);

KM_API KmResult km_generate_heuristic_depth_png(
  const char* src_image_path_utf8,
  const char* out_depth_png_path_utf8);

#ifdef __cplusplus
}
#endif
```

---

## 4. 内部 C++ 桥接接口（供 01 路与 02 路 100% 并发零冲突联编）

`native/kaiwu-motion-engine/src/d3d11_renderer.hpp` 由 01 路实现，冻结以下公开成员供 02 路 `win32_host.cpp` 与 `cli_main.cpp` 直接调用（**02 路不得修改 `d3d11_renderer.hpp`**）：
- `struct D3D11Renderer`：
  - `KmResult Initialize(bool forceWarp, uint32_t width, uint32_t height, HWND optionalSwapChainHwnd = nullptr);`
  - `KmResult LoadProject(const SceneMotionProject& project);`
  - `KmResult Resize(uint32_t width, uint32_t height);`
  - `KmResult PaintMask(const KmMaskStroke& stroke);`
  - `KmResult ClearMaskChannel(KmMaskChannel channel);`
  - `KmResult SetPins(const std::vector<KmPuppetPin>& pins);`
  - `void SetDebugView(KmDebugView view);`
  - `KmResult RenderToRgba(double timeSec, float ptrX, float ptrY, std::vector<uint8_t>& outRgba, KmFrameTelemetry& outTel);`
  - `KmResult RenderAndPresent(double timeSec, float ptrX, float ptrY, KmFrameTelemetry& outTel);`（用于 Win32 预览窗与 WorkerW 桌面壁纸 60fps 垂直同步直出！）
  - `const SceneMotionProject* CurrentProject() const;`
  - `const std::string& LastError() const;`

---

## 5. 约束分级与量化硬标尺

| 级别 | 约束项 | 硬量化标尺 |
| :--- | :--- | :--- |
| **硬不变量（阻断）** | **零依赖 MSVC 编译 + HLSL 静态检查** | `scripts/build.ps1` 使用本机 VS2022 `vcvars64.bat` + `cl.exe` + `fxc.exe` 零第三方库编出 `kaiwu_motion.dll`、`kaiwu_motion.exe`、`engine_tests.exe`，全部退出 `0`、0 链接错 |
| **硬不变量（阻断）** | **硬件 GPU 真渲染 + WARP 诚实标注** | 在 RX 6800 XT 上默认 `is_hardware_gpu === 1`、`adapter_name` 非空、`mesh_triangle_count >= 2048`、单帧 `frame_ms <= 8.0 ms`；`force_warp = 1` 时诚实返回 `is_hardware_gpu === 0`（绝不伪装！） |
| **硬不变量（阻断）** | **真 2.5D 视差 + 遮罩涂抹 + 无缝循环** | 鼠标从 `(-0.8, 0)` 到 `(+0.8, 0)` 离屏渲染帧像素均值差 `>= 4.0 / 255`；调用 `km_engine_paint_mask` 涂抹 `KM_MASK_WIND` 与 `KM_MASK_GLOW` 后同帧像素哈希互异；**`t=0.0s` 与 `t=durationSec` 像素均值差 `< 1.0 / 255`（硬验 Seamless Loop！）** |
| **硬不变量（阻断）** | **60fps 电影级无缝循环视频实出** | `kaiwu_motion.exe render-video` 导出 `1280×720`、`6.0s`、`60fps`（360 帧）MP4 与 WebM，经 `ffprobe` 独立验证帧数 `>= 355`、帧率 `>= 59.5 fps` 且采样 6 帧像素哈希两两互异 |
| **硬不变量（阻断）** | **负测与桌面安全红线** | 损坏 JSON 返 `KM_ERR_INVALID_JSON`、损坏图片返 `KM_ERR_INVALID_IMAGE`、尺寸不匹配/损坏深度图返 `KM_ERR_INVALID_DEPTH_MAP`、外网 URL 返 `KM_ERR_EXTERNAL_URL`；`wallpaper --dry-run` 仅检测 `Progman/WorkerW` 句柄并退出 `0`，**自动化脚本严禁改动用户真实桌面！** |
| **非阻断提示（Advisory）** | 全程离屏 360 帧出片总耗时 | 记录总耗时至验证报告 `advisory` 栏（目标 `<= 15 秒`） |

---

## 6. 100% 物理互斥文件归属矩阵与 DAG 依赖序

```mermaid
flowchart LR
  W0["Wave 0 (Master): gflow nano-pro 满画幅完稿主画 + Banana Pro / Depth Anything 深度图 + 4通道遮罩 + 范例 JSON"] --> A["Wave 1 · 01: kw37p1-cpp-d3d11-core (high)"]
  W0 --> B["Wave 1 · 02: kw37p1-cpp-host-cli (high)"]
  A --> M["ctrl-kw37 随到随合 → Tier 0 编译 & 单测"]
  B --> M
  M --> V["终局 Tier 1 联调: 实机 D3D11 渲染关键帧 + 视差图 + 热图 + 60fps MP4/WebM + Master 肉眼终审"]
```

| 序号 | 分支名 | 独占白名单（任意两路交集 = ∅） |
| :-: | :--- | :--- |
| 01 | `kw37p1-cpp-d3d11-core` | `native/kaiwu-motion-engine/include/kaiwu_motion.h`, `native/kaiwu-motion-engine/src/{json_minimal.hpp,wic_image.hpp,wic_image.cpp,project_schema.hpp,project_schema.cpp,shaders_hlsl.hpp,d3d11_renderer.hpp,d3d11_renderer.cpp,c_api.cpp}` |
| 02 | `kw37p1-cpp-host-cli` | `native/kaiwu-motion-engine/src/{win32_host.hpp,win32_host.cpp,cli_main.cpp}`, `native/kaiwu-motion-engine/scripts/{build.ps1,verify.ps1}`, `native/kaiwu-motion-engine/tests/engine_tests.cpp` |

---

## 7. 不可破坏红线与三栏诚实口径
- 仓根目录 `AGENTS.md` 高优约束：全员 `codex / gpt-6.3-astra`（管控与 2 路 C++ 核心均选 `high`），双配置锁定 `service_tier = "default"`、`fast_mode = false`，禁加速、禁回退其他模型；
- 严禁触碰原有 TS/React/Rust 代码与冻结目录；严禁触碰用户已有 Colab 会话（如 `[jjj-uhd]`、`[letter-26dc41778027]`）；
- 交付报告按 **① 客观实测事实 / ② 视觉与性能提示（Advisory）/ ③ 系统与协议状态** 三栏独立汇报。
