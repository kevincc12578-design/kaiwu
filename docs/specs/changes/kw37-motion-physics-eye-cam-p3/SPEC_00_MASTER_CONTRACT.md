# 开物 v3.7 · Phase 3：二阶物理滞后 × 4 层 Eye Kit 真眼神追随 × 原画无损回填 × `audit-sheet` 质检表 × 零外链摄像头裸眼 3D 视差总契约（`kw37-motion-physics-eye-cam-p3`）

Status: Done · 已完成 Wave 0 + 三路施工（`750f813`）、Tier 1 门禁与 Master 逐张目审验收 · 2026-12-14 · 集成工作区 `kevincc/ctrl-kw37`（待用户批示择机合回 `master @ 1143d0e`）

---

## 1. 目标、非目标与灵感溯源

### 1.1 吸收行业 SOTA 精华的 5 大升级目标（方案 1 + 方案 2 统一融合）
在充分吸收开源项目 `shino369/live2d-from-image`（MIT）工程实践的基础上，保持开物 v3.7「**一核双端（C++20 D3D11 + 零外链 WebGL2）· 协议统一**」核心优势，一次性落地 5 项高杠杆能力：
1. **二阶物理弹簧阻尼滞后（Follow-through Secondary Physics）**：
   - 在实时交互模式（`kaiwu_motion.exe preview` / `wallpaper` 与开物网页工坊）下，为头部/视差/操控点/发梢与前景桃心注入真实的**二阶质量-弹簧-阻尼动力学（速度 + 惯性余震）**：鼠标或头部急停后，发梢、毛领与前景桃心仍带着优雅的物理惯性余震 `0.4~0.8s` 后自然回稳，彻底告别“一停就硬僵”的机械感；
   - 离屏导出无缝循环视频模式（`render-video` / `render-frames`）默认采用确定性无状态求值，继续保证 **`t=0` 与 `t=durationSec` 逐像素 `0.000/255` 无缝循环**。
2. **4 层 Eye Kit 真眼球追随系统（Clipping Sclera + Full Iris + Upper/Lower Lashes）**：
   - 支持标准 4 层眼部套件（`eyeKit`）：**眼白（`sclera`，作为 GPU Clipping Mask 裁切遮罩，眼球绝不出眶）+ 完整虹膜（`iris`，含上眼皮遮挡顶部，实时随鼠标/摄像头平滑转动 `gazeX/Y` 且 100% 圆润饱满零压扁！）+ 上眼睑/睫毛（`upperLash`，随眨眼曲线顺滑下压闭合）+ 下睫毛（`lowerLash`）**；
   - 完全向后兼容无 `eyeKit` 的任意风景/海报/单图动态壁纸。
3. **原画可见像素无损回填 + 重叠审计脚本（`scripts/v37/assets/restore-part-pixels.py`）**：
   - 对 Nano Banana Pro (`nano-pro`) 或 Colab `See-Through` 拆出的分层/微表情 PNG，自动执行亚像素轮廓配准、将最上层非遮挡可见区域的 RGB **无损回填自原画真值**（保证静止态零色差），并执行相邻图层**高频轮廓重叠查重审计**（消灭“一动露出两撮重复发丝”）。
4. **自动化 `audit-sheet` 面部/视线/视差/物理质检接触表（`kaiwu_motion.exe audit-sheet` + MCP）**：
   - 在 RX 6800 XT 上 `<= 0.5 秒` 一键吐出 **4×3 高清放大检视表**：覆盖眨眼 `0→1` 扫参、眼球 5 方位追随矩阵、左右深度视差与物理急停余震对比，并接入原生 MCP `kaiwu_scene_motion_render`（保持 19/10 工具数零膨胀！）。
5. **零外链纯本地摄像头裸眼 3D 头部视差追踪（`Start Camera`）**：
   - 严守开物“单文件离线 HTML 零外网零 CDN”红线，用纯 TypeScript + 浏览器原生 `getUserMedia` + 64×48 低分辨率实时帧差光流与 YCbCr 肤色中心平滑追踪实现**纯本地零模型下载的头部裸眼 3D 视差 + 真眼神互看**（`< 1.5ms/帧`、隐私 100% 留本地、附 `Center` 校准按钮，无摄像头/拒权时显式上报 `CAMERA_UNAVAILABLE` 绝不静默假装开启！）。

### 1.2 非目标与不可破坏红线
- 不引入任何外网 CDN 脚本或云端人脸追踪权重（MediaPipe CDN 等一律禁止！）；
- 不修改 v3.6 冻结区、主仓 `master @ 19d54c3`、`packages/mcp-server/src/index.ts` 的精确 10 枚 `KAIWU_MCP_TOOL_NAMES`、Rust MCP Legacy 精确 10 工具与 Full 精确 19 工具发现总数；
- 不破坏 V5/Phase 1/Phase 2 已通过的 122 项 Vitest、Rust 17+7 与既有 16 套平面母版功能；
- 严禁在自动化测试中实挂改动用户真实 Windows 桌面壁纸或触碰既有 Colab 会话（`[jjj-uhd]`、`[letter-26dc41778027]`）。

---

## 2. 已实核基线锚点与目录拓扑

- 基准分支与提交：`kevincc/ctrl-kw37 @ 47aa798`；
- 已只读实核源码锚点：
  - C++20 引擎：`native/kaiwu-motion-engine/include/kaiwu_motion.h`（ABI v1）、`src/project_schema.hpp`（L1-L48）、`src/d3d11_renderer.hpp`（L1-L32）、`src/shaders_hlsl.hpp`、`src/win32_host.cpp`、`src/cli_main.cpp`；
  - WebGL2 引擎：`packages/live2d-runtime/src/{scene-motion-schema.ts,scene-motion-shaders.ts,scene-motion-stage.ts,wallpaper-export.ts,index.ts}`；
  - 工作室 UI：`apps/workbench/src/v37/editorial/{SceneMotionCanvas.tsx,SceneMotionToolbar.tsx,EditorialStudio.tsx,editorial.css}`；
  - 原生 MCP：`rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,main.rs}`（19 完整 / 10 Legacy）。

```text
assets/v37/editorial/scene-motion/             # [Wave 0 产出，待用户批示“开干”后生成]
  eye-sclera.png                               # 4 层 Eye Kit · 眼白 Clipping Mask（紧凑对齐 RGBA PNG）
  eye-iris.png                                 # 4 层 Eye Kit · 完整发光心瞳虹膜（含上眼皮遮挡区顶部）
  eye-upper-lash.png                           # 4 层 Eye Kit · 上眼睑与睫毛（随眨眼下压）
  eye-lower-lash.png                           # 4 层 Eye Kit · 下睫毛（轻微呼应上抬）
  cherry-kiss-project.json                     # 追加可选 physics 与 eyeKit 字段（保持 schemaVersion: "3.7.4" 向下 100% 兼容）

scripts/v37/assets/
  restore-part-pixels.py                       # [NEW] 通用原画可见像素无损回填 + 相邻层重叠查重审计 CLI（零外网纯 Pillow/NumPy）

native/kaiwu-motion-engine/
  include/kaiwu_motion.h                       # 向后兼容扩展：新增 KmPhysicsConfig、KmEyeKitTelemetry、km_engine_step_physics、km_engine_export_audit_sheet（保持 ABI v1 兼容或升级 KM_ABI_VERSION = 2 且支持 v1 校验）
  src/physics_spring.hpp                       # [NEW] 确定性二阶质量-弹簧-阻尼滞后求解器（与 TS physics-spring.ts 逐公式一致！）
  src/project_schema.hpp / .cpp                # 扩展可选 physics & eyeKit 解析（缺省值保证旧 JSON 100% 零改动加载！）
  src/shaders_hlsl.hpp                         # 新增 4 层 Eye Kit 裁切与视线偏移 + 物理滞后偏移 Uniform
  src/d3d11_renderer.hpp / .cpp                # 接入 Eye Kit 纹理槽 (t5..t8)、物理状态步进、离屏 4×3 audit-sheet 合成
  src/win32_host.cpp / src/cli_main.cpp        # preview/wallpaper 实时开启二阶物理滞后 + 新增 `audit-sheet` 子命令

packages/live2d-runtime/src/
  physics-spring.ts                            # [NEW] 与 C++ physics_spring.hpp 100% 同源的二阶弹簧阻尼求解器
  camera-head-tracker.ts                       # [NEW] 零外链纯本地摄像头头部 3D 视差追踪器（getUserMedia + 64×48 光流/肤色质心 + Center 校准）
  scene-motion-schema.ts / shaders / stage / wallpaper-export / index.ts
                                               # 同源支持 physics、4 层 eyeKit、实时物理余震与前端一键生成 audit-sheet
```

---

## 3. 全量零省略共享增量 Schema（向下 100% 兼容 `schemaVersion: '3.7.4'`）

以下均为 `SceneMotionProjectV1` 的**可选扩展字段**（未提供时自动采用安全默认值，确保全部 Phase 1/2 旧 JSON 工程零改动直接运行！）：

### 3.1 二阶弹簧物理滞后配置（`PhysicsSpringConfig`）
```ts
export interface PhysicsSpringConfig {
  enabled: boolean;           // 默认 true（仅在实时交互模式生效；离屏无缝视频默认走确定性模式）
  preset: 'soft' | 'standard' | 'bouncy'; // 默认 'standard'
  stiffness: number;          // 20..220 刚度，默认 95（soft:60 / standard:95 / bouncy:145）
  damping: number;            // 2..28 阻尼，默认 9.5（soft:11 / standard:9.5 / bouncy:6.2）
  pointerInertiaGain: number; // 0..2.0 鼠标/头部加速度注入操控点与发丝的余震增益，默认 0.85
  gazeLagSec: number;         // 0.02..0.25 眼神追随平滑延迟秒数，默认 0.075
  maxDisplacement: number;    // 0.005..0.06 最大物理位移夹紧防穿模，默认 0.028
}

export interface PhysicsSpringState {
  pointerX: number;           // 经平滑的视差位置 X
  pointerY: number;
  impulseX: number;           // 二阶弹簧余震偏移 X（鼠标急停后继续优雅衰减振荡！）
  impulseY: number;
  velX: number;               // 弹簧速度 X
  velY: number;
  gazeX: number;              // 平滑追随的眼球视线 X (-1..1)
  gazeY: number;              // 平滑追随的眼球视线 Y (-1..1)
}
```
- **双端统一离散积分公式（`physics_spring.hpp` & `physics-spring.ts` 逐行同源）**：
  - 子步 `subDt = min(dt, 1/30)` 分 2 步半隐式欧拉积分（数值绝对稳定不爆炸）：
    - `acc = -stiffness * impulse - damping * vel + pointerDeltaVel * pointerInertiaGain`
    - `vel += acc * stepDt`
    - `impulse = clamp(impulse + vel * stepDt, -maxDisplacement, maxDisplacement)`
  - 鼠标从 `(-0.8, 0)` 快速甩到 `(+0.8, 0)` 后立即静止 `0.30s` 内，`abs(impulseX)` 必须产生明显非零余震并平滑过零衰减！

### 3.2 4 层 Eye Kit 真眼球追随配置（`EyeKitSpecV1`）
```ts
export interface EyeKitSpecV1 {
  enabled: boolean;
  bounds: { x: number; y: number; width: number; height: number }; // 归一化双目共用精确锚框
  depth: number;              // 与主画脸部一致的深度值（共享视差 UV 零错位）
  scleraImagePath?: string;   // C++ 相对路径
  scleraAssetKey?: string;    // 前端 data URI key（眼白 Clipping Mask，A 通道界定眼眶内部！）
  irisImagePath?: string;
  irisAssetKey?: string;      // 完整心瞳虹膜（在 sclera 蒙版内按 gazeX/Y 平滑偏移！）
  upperLashImagePath?: string;
  upperLashAssetKey?: string; // 上眼睑与上睫毛（随眨眼曲线向下平移覆盖眼眶！）
  lowerLashImagePath?: string;
  lowerLashAssetKey?: string; // 下睫毛（眨眼时轻微上抬 15% 呼应）
  gazeRangeX: number;         // 0..0.15 虹膜最大水平 UV 偏移（相对 bounds.width），默认 0.032（已实测最佳眼眶安全行程）
  gazeRangeY: number;         // 0..0.12 虹膜最大垂直 UV 偏移（相对 bounds.height），默认 0.036（已实测向下看零露顶缝）
  followPointer: boolean;     // 默认 true（眼球追随鼠标或摄像头头部位置！）
}
```
- **渲染合成数学（HLSL 5.0 & GLSL ES 3.00 严格同源）**：
  1. 在视差后共享 UV 计算双目局部坐标 `q = (uv - bounds.xy) / bounds.zw`；
  2. 采样 `sclera = sample(tSclera, q)`：其 Alpha 通道即**精准眼眶 Clipping 蒙版**；
  3. 眨眼闭合度 `blink = blinkCurve()`（`0=睁眼, 1=全闭`）；有效开眼度 `open = 1 - blink`；
  4. 当 `open > 0.04`：
     - 先将 `sclera` 干净覆盖原画眼眶底（或与脸底无损融合）；
     - 将完整心瞳 `iris` 按 `qIris = q - float2(gazeX * gazeRangeX, gazeY * gazeRangeY)` 采样，**用 `sclera.a * iris.a * openMask` 严格裁切在眼眶内**——**眼球丝滑追随鼠标/摄像头转动，绝不压扁、绝不跑出眼眶！**
     - 叠加 `lowerLash`（轻微上移 `blink * 0.03`）与 `upperLash`（随 `blink` 顺滑下移并压合）；
  5. 当 `blink` 趋近 `1.0`：平滑过渡到 `tBlink` 甜美弯月闭合笑眼（延续 Phase 1 零叠影标准！）。

### 3.3 零外链纯本地摄像头头部追踪器接口（`packages/live2d-runtime/src/camera-head-tracker.ts`）
```ts
export interface CameraHeadPose {
  x: number;                  // -1..1（已居中校准，右偏为正）
  y: number;                  // -1..1（已居中校准，上抬为正）
  confidence: number;         // 0..1 追踪置信度
  frameMs: number;
}

export interface CameraHeadTracker {
  start(videoOrStream?: HTMLVideoElement | MediaStream): Promise<void>; // 拒权/无设备抛出 Error('CAMERA_UNAVAILABLE: ...')
  recenter(): void;           // 将当前头部质心设为 (0, 0) 原点
  sample(): CameraHeadPose;   // 同步从 64×48 离屏画布计算最新平滑头部偏移（< 1.5ms）
  isRunning(): boolean;
  stop(): void;               // 彻底 stop 所有 MediaStreamTrack 释放摄像头灯！
}
```

### 3.4 原画无损回填与重叠审计脚本契约（`scripts/v37/assets/restore-part-pixels.py`）
- CLI 签名：
  ```powershell
  python scripts/v37/assets/restore-part-pixels.py --source <master.png> --parts <p1.png,p2.png,...> --out-dir <dir> [--overlap-report <json>] [--overlap-png <png>] [--dry-run]
  ```
- 输出 JSON：`{ ok: true, compositeIoU, restoredPixelCounts, overlapPairs: [{ back, front, overlapPixels, overlapRatio }], reportPng }`；
- 损坏图片或尺寸不匹配必须退出非 0 并打印 `INVALID_IMAGE` / `SIZE_MISMATCH`。

### 3.5 C++ 引擎 & MCP 增量接口（保持 19/10 工具总数零变化！）
- `kaiwu_motion.exe audit-sheet --project <json> --out <png> [--mode all|face|gaze|parallax] [--force-warp]`：
  - 单次渲染并拼出 `1600×900`（4×3 格子，每格 `400×300`，含顶部黑色标签条与时间戳/视线角标注）高清质检接触表 PNG，返回 JSON `{ ok, out, gridCols: 4, gridRows: 3, panels: [...], elapsedMs }`；
- 原生 MCP `kaiwu_scene_motion_render` 的 `action` 枚举追加 `'audit-sheet'`（仍为第 19 枚工具，工具总数严格保持 **19 完整 / 10 Legacy**！）。

---

## 4. 约束分级与量化验收标尺

| 级别 | 约束项 | 硬量化标尺 |
| :--- | :--- | :--- |
| **硬不变量（阻断）** | **二阶物理弹簧急停余震真实生效** | 双端（C++ `engine_tests.exe` + TS Vitest）实测：鼠标输入阶跃甩动后立即归零静止，随后 `0.05s / 0.15s / 0.30s` 帧的 `impulseX` 必须非零且呈衰减振荡、最终 `t=2.0s` 回稳 `< 0.001`；离屏导出 `t=0` vs `t=durationSec` 依然 **`0.000/255` 无缝循环**！ |
| **硬不变量（阻断）** | **4 层 Eye Kit 真眼神追随且眼球零出眶** | 在 `gaze=(-0.9, 0)`、`gaze=(0, 0)`、`gaze=(+0.9, 0)` 三态下，眼眶内部像素哈希两两互异（眼球真转动！），而眼眶外围皮肤（`sclera.a == 0` 区域）像素差 **`0/255`（绝对裁切零出眶！）**，且肉眼审图心瞳 100% 圆润饱满无压扁！ |
| **硬不变量（阻断）** | **原画无损回填与重叠审计脚本实证** | `restore-part-pixels.py` 对合成偏色分层图执行回填后，静止重构图相对原图 MAE 降至 `< 0.5/255`；对故意造重叠的测试层必须检出 `overlapPixels > 0`；损坏图片退出非 0！ |
| **硬不变量（阻断）** | **`audit-sheet` 一键质检表（C++ & MCP）** | `kaiwu_motion.exe audit-sheet` 与原生 MCP `kaiwu_scene_motion_render(action="audit-sheet")` 均退出 `0`，在 RX 6800 XT 上 `<= 1.0s` 产出 `1600×900` 12 格放大质检表 PNG！ |
| **硬不变量（阻断）** | **零外链本地摄像头追踪（含正测与负测）** | 单文件离线 HTML 零外网请求校验通过；在真 Chrome 注入合成移动人脸视频流验证 `Start Camera` 驱动画面视差与眼神像素显著变化、`Center` 校准归零生效、`Stop` 释放流；模拟拒权/无摄像头抛出 `CAMERA_UNAVAILABLE` 并亮显式提示绝不静默假装开启！ |
| **非阻断提示（Advisory）** | 单文件离线 HTML 冷开时间 & 摄像头每帧耗时 | 记入 `advisory` 栏（目标摄像头分析 `<= 2.0ms/帧`） |

---

## 5. 100% 物理互斥文件归属矩阵与 DAG 依赖序

```mermaid
flowchart LR
  W0["Wave 0 (Master): gflow nano-pro 4层 Eye Kit 拆件 + 无损回填审计 + 工程配置升级"] --> A["Wave 1 · 01: kw37p3-cpp-physics-audit (high)"]
  W0 --> B["Wave 1 · 02: kw37p3-webgl-physics-cam (high)"]
  A --> M["ctrl-kw37 随到随合 → Tier 0"]
  B --> M
  M --> C["Wave 2 · 03: kw37p3-studio-ux-qa (medium)"]
  C --> V["终局 Tier 1 联调 + C++ audit-sheet + 真 Chrome 眼神/物理/摄像头全实拍"]
```

| 序号 | 分支名 | 独占白名单（任意两路交集 = ∅） |
| :-: | :--- | :--- |
| 01 | `kw37p3-cpp-physics-audit` | `native/kaiwu-motion-engine/**`, `scripts/v37/assets/restore-part-pixels.py`, `rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,main.rs}`, `packages/mcp-server/src/server.ts`, `tests/v37/EDITORIAL/physics-audit.test.ts` |
| 02 | `kw37p3-webgl-physics-cam` | `packages/live2d-runtime/src/{physics-spring.ts,camera-head-tracker.ts,scene-motion-schema.ts,scene-motion-shaders.ts,scene-motion-stage.ts,wallpaper-export.ts,index.ts}`, `packages/graphic-engine/src/editorial/scene-motion-presets.ts`, `tests/v37/EDITORIAL/{physics-spring.test.ts,camera-tracker.test.ts}` |
| 03 | `kw37p3-studio-ux-qa` | `apps/workbench/src/v37/editorial/**`, `scripts/v37/{boundaries/check.mjs,build-standalone-editorial-html.mjs,render-editorial-gallery.mjs}`, `skills/kaiwu-workbench/**` |

---

## 6. 不可破坏红线与三栏诚实口径
- 遵从仓根目录 `AGENTS.md` 高优约束：本仓内 Spec Flow 管控与施工统一 `codex / gpt-6.3-astra`（管控与核心 `high`、UI `medium`），双配置保持 `service_tier = "default"`、`fast_mode = false`（若用户批准改由 Neon 总控则另行更新）；
- 唯一共享 Rust 编译缓存：`CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37`、`CARGO_BUILD_JOBS=4`；
- 报告严格分列 ① 客观实测事实 / ② 视觉与性能提示（Advisory）/ ③ 系统与协议状态。
