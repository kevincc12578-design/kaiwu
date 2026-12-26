# 开物 v3.7 · Phase 2：C++20 D3D11 动态壁纸引擎 × 开物交互工坊 × 16 套母版转动态 × 原生 MCP 全集成总契约（`kw37-cpp-motion-integration-p2`）

Status: Done · 2026-12-14 · 集成提交 `109400a`（基于 `kevincc/ctrl-kw37 @ 8db4a0a`，主仓 `master @ 19d54c3` 只读不动）

---

## 1. 目标、非目标与 Phase 1 已验证底座

### 1.1 Phase 2 全集成终极目标
在 Phase 1 独立可复用 C++20 + D3D11 引擎（`native/kaiwu-motion-engine/`，RX 6800 XT 热帧 `0.61ms`、1.07 秒直出 60fps MP4、面部零污染零鬼影）实机验收通过的基础上，将全部能力集成成一个**一核双端、协议统一、全链路打通**的创作工作室与 AI 工具箱：
1. **原生 Rust & TS MCP 直连 C++20 引擎 + 双源深度图管线**：
   - 新增原生 MCP 工具 **`kaiwu_scene_motion_render`**（完整模式 **19** 工具，v3.6 legacy 严格保持 **10** 工具、`packages/mcp-server/src/index.ts` 的 `KAIWU_MCP_TOOL_NAMES` 严格保持 **10** 工具过 `check:arch`！），直接驱动 Phase 1 `kaiwu_motion.exe` 实现 `inspect` / `render-frames` / `render-video` / `gen-depth` / `wallpaper-dry-run`；
   - 原地升级 **`kaiwu_live2d_decompose`** 支持 `includeDepthMap`、`depthProvider: 'auto' | 'gflow-nano-pro' | 'colab-depth-anything'` 与 `depthOnly`（新增 `scripts/v37/colab/depth_worker.py`）。
2. **浏览器端 100% 同源数学模型的零外链 WebGL2 动态壁纸引擎 + Wallpaper Engine 包导出**：
   - 与 C++20 HLSL 5.0 引擎共享同一套 `SceneMotionProjectV1`（`schemaVersion: "3.7.4"`）工程协议与精准视觉公式（32×32 操控点网格、8+4 步深度视差、12 点 Vogel DoF、4 通道 RGBA 遮罩 Wind/Ripple/Breath/Bloom+GodRays、无糊嘴干脆生理快眨+微笑、避让面部焦心的双深度层 GPU 空气粒子、电影后期与 `<20ms` Canvas2D 诚实降级）；
   - 一键导出 **Wallpaper Engine 标准 Web 包（`project.json` + 内置 `wallpaperPropertyListener` 的离线 `index.html`）**、**独立离线动态 HTML**、**60fps 无缝 WebM** 与 **C++ 引擎原生兼容工程 JSON**（可直接喂给 `kaiwu_motion.exe preview / render-video / wallpaper`！）。
3. **三合一单文件离线 HTML 工作室全面打通**：
   - 第 3 模式升级为 **`动态插画 · 壁纸工坊`**，默认采用 Phase 1 满画幅电影级完稿 + 98.84% 对齐 Nano Banana Pro 深度图 + 脸部严格清零的 4 通道遮罩（彻底告别 V5 割裂 SVG 贴纸！并完全兼容 `.psd` 多层直导！）；
   - 画布原生 **4 通道交互式遮罩画笔（Wind/Ripple/Breath/Glow + 橡皮 + 热图预览）** 与 **画布点击打操控点（固定钉/摆动钉）**；
   - 在 `16 套母版复刻` 页面新增 **「一键转动态壁纸」** 按钮，让舟式美学（《时序流转》《鸦守孤堡》《拾贝》《枝头鸟》）与 11 套概念拼贴全部秒变 2.5D 动态壁纸；
   - **跨端闭环硬证**：真 Chrome 实拍时把开物工作室导出的工程 JSON 真实送进 Phase 1 的 `kaiwu_motion.exe render-frames`，验证前端编辑产物在 RX 6800 XT C++ 引擎上 100% 互通直出！

### 1.2 非目标与不可破坏红线
- 不改动 Phase 1 已验收的 `native/kaiwu-motion-engine/**` 源码与 `assets/v37/editorial/scene-motion/**` 资产（只读消费！）；
- 不删除 V5 已交付的 `@kaiwu/live2d-runtime` 任何历史导出（`parsePsdBuffer`、`psdToLive2DMeshLayers`、`mountWebGLLive2DStage` 等全部向后兼容）；
- 不修改 v3.6 冻结区、主仓 `master @ 19d54c3`、`KAIWU_MCP_TOOL_NAMES`（必须精确 10 工具）及用户已有 Colab 会话（`[jjj-uhd]`、`[letter-26dc41778027]`）；
- 严禁在自动化测试中实挂改动用户真实 Windows 桌面（C++ 桌面挂载检测仅限 `wallpaper-dry-run`）。

---

## 2. 实核基线锚点与目录拓扑

- 基准分支：`kevincc/ctrl-kw37 @ 8db4a0a`；
- Phase 1 已编译可执行路径实核：
  - `D:\orca库\开物v3.7\ctrl-kw37\native\kaiwu-motion-engine\bin\kaiwu_motion.exe`（开发态默认）
  - `D:\orca库\开物v3.7\build\Kaiwu-Motion-Engine-P1\kaiwu_motion.exe`（交付态兜底）
- Phase 1 完稿资产目录实核：`assets/v37/editorial/scene-motion/{cherry-kiss-master.png,cherry-kiss-depth.png,cherry-kiss-masks.png,cherry-kiss-blink.png,cherry-kiss-mouth.png,cherry-kiss-project.json,manifest.json}`；
- 边界守卫锚点：`scripts/v37/boundaries/check.mjs`（L68-L74 必须同步放行 `scene-motion/` 静态 `?inline` 与新编辑组件导入）；
- 包导出入口锚点：`packages/graphic-engine/src/editorial.ts`（L6 `export * from './editorial/index-v2.js'`）、`packages/live2d-runtime/src/index.ts`（L1-L15）；
- Rust MCP 发现锚点：`rust/crates/kaiwu-cli/src/mcp_tools.rs`（L54 `discovery(legacy)`）、`tests/v37/D07/tools.rs`（L30 升级为 `assert_eq!(tools.len(), 19)`，legacy 保持 10）。

---

## 3. 全量零省略跨端统一契约（`schemaVersion: '3.7.4'`）

### 3.1 `SceneMotionProjectV1`（前端 TS 与 C++20 引擎严格字段一致）
在 `packages/live2d-runtime/src/scene-motion-schema.ts` 定义并导出与 Phase 1 `SPEC_00` 第 3.1 节字段名 100% 吻合的 TypeScript 类型（同时支持前端离线 `data:image/png;base64,...` 内存资产表 `assets` 与 C++ 磁盘相对路径 `baseImagePath`/`depthMapPath`/`maskMapPath`/`blinkImagePath`/`mouthImagePath` 互转）：

```ts
export type SceneMotionSchemaVersion = '3.7.4';
export type MaskPaintChannel = 'wind' | 'ripple' | 'breath' | 'glow';
export type DepthSourceKind = 'gflow-nano-pro' | 'colab-depth-anything' | 'external-upload' | 'heuristic-auto';
export type ParticlePresetId = 'none' | 'amber-dust' | 'jelly-bokeh' | 'petal-drift' | 'spark-ember';

export interface DepthParallaxConfig {
  enabled: boolean;
  strength: number;           // 默认 0.015（与 C++ 引擎精修终版严格一致）
  mouseFollow: boolean;
  cameraBreatheAmp: number;   // 默认 0.018
  cameraSwayAmp: number;      // 默认 0.008
  dofEnabled: boolean;
  focusDepth: number;         // 0..1
  aperture: number;           // 默认 0.30
}

export interface LocalDynamicsConfig {
  windAmplitude: number;      // 默认 0.010
  windFrequency: number;      // 默认 3.0
  windCyclesPerLoop: number;  // 正整数 >= 1，默认 2
  windAngleDeg: number;       // 默认 -16
  rippleAmplitude: number;    // 默认 0.0012（与 C++ 引擎精修终版严格一致）
  rippleCyclesPerLoop: number;// 默认 3
  breathAmplitude: number;    // 默认 0.015
  breathAnchorX: number;      // 默认 0.5
  breathAnchorY: number;      // 默认 0.78
  breathCyclesPerLoop: number;// 默认 2
  glowIntensity: number;      // 默认 0.85
  godRaysIntensity: number;   // 默认 0.36
  godRaysOriginX: number;     // 默认 0.5
  godRaysOriginY: number;     // 默认 0.77
}

export interface PuppetPinNode {
  id: string;
  label: string;
  kind: 'fixed' | 'sway';
  x: number;                  // 0..1
  y: number;                  // 0..1
  radius: number;             // 0.04..0.45
  ampX: number;               // -0.05..0.05
  ampY: number;               // -0.05..0.05
  phaseRad: number;
  cyclesPerLoop: number;      // 正整数 >= 1
}

export interface MicroExpressionOverlay {
  enabled: boolean;
  blinkImagePath?: string;
  blinkAssetKey?: string;
  blinkBounds?: { x: number; y: number; width: number; height: number };
  blinkDepth?: number;
  mouthImagePath?: string;
  mouthAssetKey?: string;
  mouthBounds?: { x: number; y: number; width: number; height: number };
  mouthDepth?: number;
}

export interface AtmospherePostFxConfig {
  particlePreset: ParticlePresetId;
  particleCount: number;      // 0..120，默认 48
  particleSpeed: number;      // 默认 1.0
  particleColor: string;      // 默认 '#FFD2A6'
  vignette: number;           // 默认 0.26
  filmGrain: number;          // 默认 0.022
  chromaticAberration: number;// 默认 0.0011
  exposure: number;           // 默认 1.03
}

export interface SceneMotionProjectV1 {
  schemaVersion: SceneMotionSchemaVersion;
  projectId: string;
  title: string;
  width: number;
  height: number;
  durationSec: number;        // 默认 6.0
  fps: number;                // 默认 60
  baseImagePath: string;
  depthMapPath: string;
  depthSource: DepthSourceKind;
  maskMapPath: string;
  baseImageKey: string;
  depthMapKey: string;
  maskMapKey: string;
  depthParallax: DepthParallaxConfig;
  localDynamics: LocalDynamicsConfig;
  puppetPins: PuppetPinNode[];
  microExpression: MicroExpressionOverlay;
  atmosphere: AtmospherePostFxConfig;
  assets: Record<string, string>; // 全部 data:image/(png|jpeg|webp);base64,...
}

export interface SceneMotionTelemetry {
  backend: 'webgl2' | 'canvas2d-fallback';
  meshTriangleCount: number;
  activePinCount: number;
  particleCount: number;
  maskNonZeroRatios: { wind: number; ripple: number; breath: number; glow: number };
  lastFrameMs: number;
  fallbackReason?: string;
}

export interface WallpaperEngineWebPackage {
  projectJson: string;
  indexHtml: string;
  previewPngDataUri: string;
}

export interface CppExportBundle {
  projectJson: string;        // 100% 符合 Phase 1 kaiwu_motion.exe 解析契约（无 data URI，纯相对文件名！）
  files: Record<string, string>; // 相对文件名 -> data:image/png;base64,...
}
```

### 3.2 新增原生 MCP 工具 `kaiwu_scene_motion_render`（总计 19 完整 / 10 Legacy）
- **入参 Schema（`additionalProperties: false`）**：
  - `action`: `'inspect' | 'render-frames' | 'render-video' | 'gen-depth' | 'wallpaper-dry-run'`（必填）
  - `projectPath?: string`（`inspect`/`render-frames`/`render-video`/`wallpaper-dry-run` 必填）
  - `imagePath?: string`（`gen-depth` 必填）
  - `outPath?: string`（`render-video`/`gen-depth` 必填）
  - `outDir?: string`（`render-frames` 必填）
  - `times?: string`（可选，如 `"0,1.5,3.0,6.0"`）
  - `fps?: number`（默认 `60`，范围 `15..120`）
  - `pointerOrbit?: boolean`（默认 `false`）
  - `forceWarp?: boolean`（默认 `false`）
- **行为契约**：
  - 按顺序定位原生二进制：`$env:KAIWU_MOTION_BIN` → `<repo>/native/kaiwu-motion-engine/bin/kaiwu_motion.exe` → `<repo>/../build/Kaiwu-Motion-Engine-P1/kaiwu_motion.exe`；缺失显式返回错误码 `CPP_ENGINE_NOT_FOUND`（绝不伪造假结果！）；
  - 安全白名单：只允许调用上述 5 个只读/离屏/干跑动作，**严禁通过 MCP 触发实挂篡改用户桌面壁纸**；
  - 透传并解析 `kaiwu_motion.exe` 输出 JSON 返回结构化结果。

---

## 4. 约束分级与量化验收标尺

| 级别 | 约束项 | 硬量化标尺 |
| :--- | :--- | :--- |
| **硬不变量（阻断）** | **原生 MCP 19/10 与 C++ 引擎真调用** | Rust `D07`（19 完整 / 10 Legacy）全绿；`KAIWU_MCP_TOOL_NAMES` 精确保持 10 工具过 `check:arch`；`kaiwu_scene_motion_render` 实调 `inspect`、`gen-depth`、`wallpaper-dry-run` 均退出 `0` 且报告真显卡 `AMD Radeon RX 6800 XT`；非法路径返回明确错误码 |
| **硬不变量（阻断）** | **WebGL2 同源渲染 + 遮罩涂抹 + 操控点 + 无缝循环** | 真 Chrome 实测 `backend === 'webgl2'`、`meshTriangleCount >= 2048`；鼠标左右移动 2.5D 视差像素哈希变化；画布真实涂抹 `wind` 与 `glow` 通道后 `maskNonZeroRatios` 增加且同帧像素互异；打入操控点后 `activePinCount` 增加；**`t=0.0s` 与 `t=6.0s` 像素均值差 `< 1.5/255`**！ |
| **硬不变量（阻断）** | **跨端闭环穿刺（前端导出 JSON → C++ 引擎真 GPU 出图）** | 实拍脚本把工作室导出的 `CppExportBundle`（JSON + PNG 资产）落盘，真实调用 Phase 1 `kaiwu_motion.exe render-frames` 在 RX 6800 XT 上成功渲染出 PNG 且 `isHardwareGpu === 1`！ |
| **硬不变量（阻断）** | **16 套海报一键转动态 + 深度图负测 + WE 包** | 真 Chrome 实测将《时序流转》(`ark-chronos`) 一键转入动态壁纸工坊并 WebGL2 渲染前后帧互异；拖入外部深度图成功替换；传入损坏深度图显式报 `INVALID_DEPTH_MAP`；导出 Wallpaper Engine `project.json` + 离线 `index.html` 重开零外网报错自驱互异；强制禁用 WebGL2 顶栏显式显示 `Canvas2D 降级`！ |
| **非阻断提示（Advisory）** | 单文件离线 HTML 冷开时间 | 记入 `advisory` 栏不误判功能失败 |

---

## 5. 100% 物理互斥文件归属矩阵与 DAG 依赖序

```mermaid
flowchart LR
  W0["Wave 0: 冻结 Phase 2 Spec (基于 Phase 1 @ 8db4a0a)"] --> A["Wave 1 · 01: kw37p2-mcp-cpp-bridge (high)"]
  W0 --> B["Wave 1 · 02: kw37p2-webgl-scene-motion (high)"]
  A --> M["ctrl-kw37 随到随合 → Tier 0"]
  B --> M
  M --> C["Wave 2 · 03: kw37p2-studio-integration (medium)"]
  C --> V["终局 Tier 1 联调 + 真 Chrome 全场景 & 跨端 C++ 闭环实拍"]
```

| 序号 | 分支名 | 独占白名单（任意两路交集 = ∅） |
| :-: | :--- | :--- |
| 01 | `kw37p2-mcp-cpp-bridge` | `scripts/v37/colab/**`, `rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,mcp.rs,main.rs}`, `packages/mcp-server/src/{server.ts,index.ts}`, `tests/v37/EDITORIAL/cpp-mcp-bridge.test.ts`, `tests/v37/D07/tools.rs` |
| 02 | `kw37p2-webgl-scene-motion` | `packages/live2d-runtime/src/{scene-motion-schema.ts,scene-motion-shaders.ts,scene-motion-stage.ts,wallpaper-export.ts,index.ts}`, `packages/graphic-engine/src/editorial/{scene-motion-presets.ts,index-v2.ts}`, `tests/v37/EDITORIAL/{scene-motion-engine.test.ts,wallpaper-export.test.ts}` |
| 03 | `kw37p2-studio-integration` | `apps/workbench/src/v37/editorial/**`, `scripts/v37/{boundaries/check.mjs,build-standalone-editorial-html.mjs,render-editorial-gallery.mjs}`, `skills/kaiwu-workbench/**` |

---

## 6. 不可破坏红线与三栏诚实口径
- 仓根目录 `AGENTS.md` 高优约束：全员 `codex / gpt-6.3-astra`（管控与核心 `high`、UI `medium`），双配置锁定 `service_tier = "default"`、`fast_mode = false`；
- 唯一共享 Rust 缓存：`CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37`、`CARGO_BUILD_JOBS=4`；
- 报告严格按 ① 客观实测事实 / ② 视觉与性能提示（Advisory）/ ③ 系统与协议状态三栏独立汇报。
