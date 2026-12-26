# 施工单 02：WebGL2 同源动态壁纸引擎 + Wallpaper Engine / C++ 双包导出 + 16 套平面母版转动态适配器（`kw37p2-webgl-scene-motion`）

## 1. 任务目标与模型约束
- **唯一目标**：在 `@kaiwu/live2d-runtime` 中实现与 Phase 1 C++20 HLSL 5.0 引擎（`native/kaiwu-motion-engine/src/shaders_hlsl.hpp` 精修终版）**100% 同源数学模型**的零外链 WebGL2（GLSL ES 3.00）2.5D 动态壁纸渲染核心、4 通道遮罩画笔数学、启发式深度图、**C++ 引擎原生兼容工程包导出（`CppExportBundle`）**、**Wallpaper Engine Web 壁纸包导出（`project.json` + 自驱 `index.html`）**，并在 `@kaiwu/graphic-engine` 提供完稿壁纸预置与 **16 套静态平面母版一键转动态壁纸适配器**！
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`（严禁加速）。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`native/kaiwu-motion-engine/src/shaders_hlsl.hpp`（只读参考：严格对齐数学公式与默认参数！）、`assets/v37/editorial/scene-motion/cherry-kiss-project.json`（只读参考）、`packages/live2d-runtime/src/index.ts`、`packages/graphic-engine/src/editorial/{index-v2.ts,doc-schema.ts}`
- **独占写入白名单**：
  - `packages/live2d-runtime/src/scene-motion-schema.ts`（新建）
  - `packages/live2d-runtime/src/scene-motion-shaders.ts`（新建）
  - `packages/live2d-runtime/src/scene-motion-stage.ts`（新建）
  - `packages/live2d-runtime/src/wallpaper-export.ts`（新建）
  - `packages/live2d-runtime/src/index.ts`（严禁删除任何 V5 已有导出，只追加 V6 导出！）
  - `packages/graphic-engine/src/editorial/scene-motion-presets.ts`（新建）
  - `packages/graphic-engine/src/editorial/index-v2.ts`（追加导出 `scene-motion-presets.js`）
  - `tests/v37/EDITORIAL/scene-motion-engine.test.ts`（新建）
  - `tests/v37/EDITORIAL/wallpaper-export.test.ts`（新建）
- **严禁触碰**：`native/kaiwu-motion-engine/**`、`packages/live2d-runtime/src/{loader.ts,performance.ts,lip-sync.ts,web.ts,mesh-deform.ts,psd-importer.ts,webgl-mesh-stage.ts}`、`apps/workbench/**`、`rust/**`、`scripts/**`、冻结目录。

## 3. 零省略算法与同源着色器规格

### A. Schema、启发式深度图、4 通道画笔数学与校验（`scene-motion-schema.ts`）
1. 完整实现 `SPEC_00` 第 3.1 节全部类型、`createDefaultSceneMotionProject`、`assertSceneMotionProject`；
   - 严检资产必须为离线 `data:image/(png|jpeg|webp);base64,...`（外网 URL 抛 `EXTERNAL_URL`，损坏/空深度图抛 `INVALID_DEPTH_MAP`，非法工程抛 `INVALID_SCENE_MOTION`）；
   - 全部 `*CyclesPerLoop` 校验为正整数 `>= 1`（保无缝循环）。
2. `generateHeuristicDepthMapPng(rgba, width, height)`：与 Phase 1 C++ `GenerateHeuristicDepthRgba` 一致的中心椭圆先验 + 3×3 Sobel 边缘清晰度 + 垂直渐变 + 2 轮盒式平滑，纯 TS 编码 8-bit 灰度 PNG Data URI（`<= 40ms`）；同时实现 `validateDepthMapRgba(rgba, width, height)`（灰度标准差 `< 1.0` 抛 `INVALID_DEPTH_MAP`）。
3. `createEmptyMaskMapPng(width, height)`、`paintMaskChannel(rgba, width, height, stroke)`、`clearMaskChannel(rgba, channel)`、`computeMaskCoverageRatios(rgba)`：严格独立读写 R(`wind`)/G(`ripple`)/B(`breath`)/A(`glow`) 四通道。

### B. 100% 对齐 C++ HLSL 5.0 终版的 WebGL2 GLSL ES 3.00 着色器（`scene-motion-shaders.ts` + `scene-motion-stage.ts`）
必须与已验收的 `native/kaiwu-motion-engine/src/shaders_hlsl.hpp` 保持**完全一致的视觉与动力学公式**：
1. **32×32 高密操控点柔体网格（`2048` 三角面）**：`fixed` 锚定衰减 × `sway` 整数周期正弦偏移，边缘 0.08 处平滑钉住视口防露边；
2. **8+4 步二分精化深度视差（Steep Parallax + Binary Refinement）** + 边缘深度平滑防拉丝；
3. **12 点 Vogel 圆盘景深虚化（DoF）**；
4. **4 通道遮罩动力学**：
   - `R Wind`：双频错峰风吹流向波浪；
   - `G Ripple`：温和果冻弹性柔波（`rippleAmplitude` 默认 `0.0012`，带边缘导数保护防果冻心锯齿！）+ 细腻镜面微闪；
   - `B Breath`：围绕 `breathAnchor` 柔和呼吸扩张微提；
   - `A Glow`：12 点柔光 Bloom + 12 步径向体积圣光 God Rays；
5. **面部干净微表情（彻底零糊嘴、零鬼影）**：
   - **严禁使用暴力垂直压扁 `closeLips`**！
   - 干脆利落生理快眨 `blinkCurve()`（45ms 疾闭 → 140ms 全闭保持 → 55ms 睁开）+ 窄边缘垂直眼睑软扫（`curtain wipe`），微微笑唇同步轻切，平时 95% 时间保持 100% 原画锐利；
6. **面部焦心避让双深度层 GPU 空气粒子**：`faceClear = smoothstep(0.17, 0.34, length((pos - vec2(0.50, 0.37)) * vec2(1.15, 0.95)))` 彻底避让眉心与五官，4 套程序化形态（`amber-dust` / `jelly-bokeh` / `petal-drift` / `spark-ember`）整数周期严格无缝循环；
7. **电影后期 & 编辑态热图叠加**：边缘微色散 + ACES 曝光映射 + 电影暗角 + 低幅颗粒 + `setMaskOverlayChannel('wind' | 'ripple' | 'breath' | 'glow' | 'depth' | null)` 实时编辑热图；
8. **单画布单 WebGL2 Context + `< 20ms` Canvas2D 诚实降级**：不支持 WebGL2、`forceCanvas2D: true` 或 `webglcontextlost` 时回退至 Canvas2D，遥测诚实回报 `backend: 'canvas2d-fallback'` 与 `fallbackReason`。

### C. 双生态导出器（`wallpaper-export.ts`）
1. `exportProjectForCppEngine(project): CppExportBundle`：将内存 `SceneMotionProjectV1` 剥离 `assets` 并生成 100% 符合 Phase 1 `kaiwu_motion.exe` 标准的相对路径 `project.json`（含精确字段 `baseImagePath`, `depthMapPath`, `maskMapPath`, `blinkImagePath`, `mouthImagePath`）及对应 PNG 字典 `files`，**保证把产出落盘后可直接喂给 `kaiwu_motion.exe render-frames / render-video / preview / wallpaper`！**
2. `buildStandaloneSceneMotionHtml(project): string`：零外链内联 WebGL2 离线自驱动态 HTML（内置鼠标 3D 视差、`window.__KAIWU_SCENE_MOTION__` 帧定位/遥测钩子与 `window.wallpaperPropertyListener`）。
3. `buildWallpaperEngineWebPackage(project, previewPngDataUri): WallpaperEngineWebPackage`：生成符合 Steam Wallpaper Engine 规范的 `project.json`（`type: "web"`, `file: "index.html"`, `preview: "preview.png"`, `general.properties` 含 `parallaxStrength`, `windAmplitude`, `glowIntensity`, `particlePreset` 四个可调属性）+ 离线 `index.html`。

### D. 完稿预置 & 16 套静态平面母版一键转动态壁纸适配器（`scene-motion-presets.ts`）
1. `createCherryKissSceneMotionPreset(assets)`：按 `assets/v37/editorial/scene-motion/cherry-kiss-project.json` 精确参数生成默认电影动态壁纸工程；
2. `editorialDocToSceneMotionProject(doc, renderedPngDataUri, pixels?)`：
   - 将任意 `EditorialLayerDocV2`（舟式美学 4 套 + 概念拼贴 11 套 + Live2D）一键转化为 `SceneMotionProjectV1`；
   - 自动基于画布像素生成启发式深度图与初始 `Glow` 高光遮罩（点亮克莱因蓝、星轨、霓虹灯等高饱和亮部！），按 `doc.family` 分配专属粒子（`ark → spark-ember` `#7CB6FF`、`collage → amber-dust` `#FFE380`、`live2d → jelly-bokeh` `#FFB6D0`）与柔和 2.5D 视差参数！

## 4. 严禁事项
- 严禁删除或破坏任何 V5 原有导出与现有 116 项 Vitest；严禁引入未安装第三方 npm 包；严禁静默把 Canvas2D 降级伪装为 `webgl2`。

## 5. 极轻自检（≤ 30 秒）
1. `pnpm --filter @kaiwu/live2d-runtime typecheck; pnpm --filter @kaiwu/graphic-engine typecheck`
2. `pnpm exec vitest run tests/v37/EDITORIAL/scene-motion-engine.test.ts tests/v37/EDITORIAL/wallpaper-export.test.ts`（含启发式深度图正测、全黑深度图 `INVALID_DEPTH_MAP` 负测、4 通道独立涂抹/清空测试、`exportProjectForCppEngine` 字段与 C++ 协议一致性校验、`WallpaperEngineWebPackage` `project.json` + `wallpaperPropertyListener` 校验）

## 6. 极简完工回执
干净 `git commit` 后向 `ctrl-kw37` 发 ≤ 5 行摘要（commit SHA、变更文件数、Typecheck/Vitest 退出码）。
