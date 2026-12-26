# 施工单 02：电影级厚涂双端渲染管线 × 工坊默认首屏升维 × 5 章节 60fps 实拍（`kw37p5a2-cinema-painted-dual`）

## 1. 唯一目标与模型约束
- 基于 Wave 1 落地的真机 16 层电影厚涂资产包 `assets/v37/editorial/headrig-cyber/`，把 WebGL2 + C++20 D3D11 双端 HeadRig 渲染器与离线工坊「活头模 2.5D · HeadRig / SkullSurface」升级到**与左边「氛围壁纸 CHERRY KISS」同等的满画幅电影级厚涂原画质感**！
- **执行配置**：`codex / gpt-6.3-astra / high / default`。

## 2. 独占写入白名单
- `packages/live2d-runtime/src/{headrig-schema.ts,headrig-deformer.ts,headrig-presets.ts,headrig-stage.ts,headrig-export.ts}`
- `native/kaiwu-motion-engine/src/{headrig_schema.hpp,headrig_schema.cpp,headrig_mesh.hpp,headrig_mesh.cpp,headrig_renderer.hpp,headrig_renderer.cpp,headrig_shaders_hlsl.hpp}`
- `native/kaiwu-motion-engine/tests/engine_tests.cpp`
- `apps/workbench/src/v37/editorial/{HeadRigCanvas.tsx,HeadRigToolbar.tsx,EditorialStudio.tsx,editorial.css}`
- `scripts/v37/{boundaries/check.mjs,build-standalone-editorial-html.mjs,render-editorial-gallery.mjs,motion/rig-qa-matrix.mjs,motion/rig-qa-metrics.mjs}`
- `tests/v37/EDITORIAL/{skull-headrig-dual.test.ts,headrig-deformer.test.ts,rig-qa-matrix.test.ts}`

## 3. 零省略实现规格（WebGL2 & C++20 1:1 电影级同源！）

### A. `Nb3LayeredPackRef` Schema 扩展（向下 100% 兼容）
- 在 `headrig-schema.ts` 与 C++ `headrig_schema.hpp/.cpp` 的 `Nb3Part` / `HeadTexture` 中正式追加：
  - `'mouth'`（真实手绘水光嘴唇贴图！）
  - `'headwearL'` & `'headwearR'`（左右对称耳坠/头饰贴图，带各自耳垂顶部挂钩 `pivot`！）
- 保持旧 3.7.5 / 3.7.6 JSON 100% 向后兼容；支持 `00_background.jpg`（JPEG/PNG 均受 WebGL2 与 C++ WIC 原生支持！）。

### B. 双端电影级厚涂渲染 5 项硬核跃升（`headrig-deformer.ts` / `headrig-stage.ts` & C++ `headrig_mesh.cpp` / `headrig_renderer.cpp`）
1. **满画幅 16:9（`1280×720`）电影光场背景 + 远景视差**：
   - 当 `layeredPack` 具有 `background`（且画布宽高为 16:9 如 `1280×720`）时，背景以 `1.07×` 满幅覆盖整个视口（绝不留灰白方框边！），并随 `angleX/Y` 施加柔和反向远景视差（`-16 * turn, +9 * lift`），保证 ±35° 转头与 ±30° 仰俯画布四边 0 露黑边！
   - 保持 `body` 世界空间锚定，歪头 `±22°` 时赛博机甲高领与肩部底边死锁画布底缘（`bodyRollBottomGapPx === 0`、`neckSeamCrackPx === 0`）！
2. **真·厚涂原画嘴唇保留与自然 AIUEO 立体融合（彻底终结塑料 2px 直线嘴！）**：
   - **当 `parts.mouth` 贴图存在时**：
     - 闭口与轻微笑（`open <= 0.04`）：**100% 渲染真实的 `mouth` 原画水光嘴唇贴图**（绑定 12×4 精细局部网格，随 `mouthForm` 优雅微微上扬微笑或轻撇、随 `angleX/Y` 正确 3D 透视缩放偏移，**绝不再叠加生硬的 2px 程序直线！**）；
     - 张口与 AIUEO 说话（`open > 0.04`）：将 `mouth` 贴图沿水平中缝分裂为上下双唇弧带随开口曲线柔和上下包边（`upperLipMesh` / `lowerLipMesh` 保留原画唇珠与高光！），中间露出的口腔内腔采用柔和深红棕立体渐变 + 柔和上牙反光 + 温柔舌影 + Stencil 严裁切（漏出 `0/255`），外边缘 `edgeAA` 羽化自然融合厚涂皮肤，绝不出现生硬黑边椭圆！
3. **真·厚涂 7 层果冻眼 + 原画手绘 `eyeUpperLashL/R` 弯曲眨眼（零塑料单线！）**：
   - `eyeScleraL/R` 写独立 Stencil 裁切遮罩，随上下眼睑平滑开合；
   - `eyeIrisL/R` 完整圆满发光青蓝虹膜在眼眶 Stencil 内 360° 追随视线 + 果冻微弹（眼眶外漏出严格 `0/255`！）；
   - `eyeHighlightL/R` 独立高光星点以更大视差增益随眼神与物理微弹闪耀；
   - **`eyeUpperLashL/R` 浓密厚涂上睫毛贴图**：直接沿 64 段眼睑上缘曲线逐列跟随压下弯曲（从睁眼 → 半闭 → 全闭 Wink / 弯月笑），闭眼瞬间就是画师亲手画的浓密羽睫垂落，**绝不退回一根单色矢量线**；眼眶闭合上方用柔光原画肤色阴影平滑衔接！
   - **`eyeLowerLashL/R` 纤细下睫毛**：随笑眼与微表情自然微抬。
4. **真·厚涂左右金属长耳坠独立重力物理摇摆（`headwearL` / `headwearR`）**：
   - `headwearL` / `headwearR` 贴图以各自顶部挂钩 `pivot` 挂在 `SkullSurface` 实时计算的左右耳垂位置（随 `angleX` 正确透视近大远小及侧转遮挡），围绕挂钩点按二阶重力摆锤 `physics.earringAngleRad` 真实摆动！
5. **真实手绘前发/侧发/后发 4×4 贝塞尔 FFD 立体绕额 + 透刘海三件套**：
   - `hairFront`、`hairSideL/R`、`rearHair`、`hairShadowPatch` 走 4×4 贝塞尔 FFD，前发立体绕额、侧发随转头与 Physics3 轻盈摆动，配合 `bangsShadowOpacity = 0.22` 动态额头投影 + `translucentBrowAlpha = 0.68` 透眉 + `translucentLashAlpha = 0.28` 透上睫毛！

### C. 工坊「活头模 2.5D · HeadRig」默认首屏升级为电影级厚涂标杆！
1. **`headrig-presets.ts` & `build-standalone-editorial-html.mjs`**：
   - 新增首推预设 **`cyber-rain-live2d`（赛博雨夜 · 映画厚涂 Live2D，1280×720）**，打包时将 `assets/v37/editorial/headrig-cyber/` 完整内联进单文件离线工作室 HTML（零外网请求！）；
   - **`HeadRigCanvas.tsx` & `HeadRigToolbar.tsx`**：
     - 进入「活头模 2.5D · HeadRig / SkullSurface」默认首屏直接加载 **`cyber-rain-live2d`（1280×720 满画幅电影级厚涂活立绘）**，舞台比例自适应 16:9 宽屏展示，与左边 Tab「甜蜜的偏执 · CHERRY KISS 1280×720」对齐同一电影级观感！
     - 工具栏顶部「01 角色与作品」首行放 **映画厚涂标杆（赛博雨夜）** 与 **导入 NB3 拆层文件夹 / 工程 JSON**，次行折叠/收纳程序骨架预设（`银蓝冷系 / 樱桃甜系 / 光头标杆 / 随机生成`）方便调试；
     - 同步支持一键点击 `AIUEO 六口型`、`左/右 Wink`、`微笑`、`透刘海`、`6DoF 身体联动`、`本地 One-Euro 防抖摄像头`、`导出 12 格质检表 PNG / 独立动态 HTML / C++ 引擎工程 ZIP`！
2. **实拍验收输出（`render-editorial-gallery.mjs` & `rig-qa-matrix.mjs`）**：
   - 对 `cyber-rain-live2d` 跑通真 Chrome + RX 6800 XT：
     - `cyber-cinema-qa/qa-closeup-2x.png`（2× 高倍脸部与底边特写！）
     - `cyber-cinema-qa/qa-matrix-5x5.png`（25 格全角度矩阵！）
     - `cyber-cinema-qa/qa-expressions-strip.png`（含 Neutral / Turn ±15° / Pitch ±23° / Wink L/R / Smile / AIUEO 六口型！）
     - `cyber-cinema-qa/p5a_live2d_5chapter_showcase.mp4`（60fps 5 章节电影级厚涂演出视频！）
     - `p5a2_cyber_cpp_audit.png` vs `p5a2_cyber_web_audit.png`（C++20 D3D11 与 WebGL2 12 格像素一致对照！）
     - `p5a2_studio_cyber_cinema.png`（离线工作室打开「活头模 2.5D」默认首屏的整页真机截图——直接与用户发来的左侧 CHERRY KISS 截图左右比肩！）
   - 保持 `silver-frost` 与 `bald-studio` 既有全量回归测试 100% 绿！

## 4. 极轻自检（≤ 60 秒）
1. `pnpm --filter @kaiwu/live2d-runtime typecheck; pnpm --filter @kaiwu/workbench typecheck; pnpm --filter @kaiwu/workbench build`
2. `powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/build.ps1; native/kaiwu-motion-engine/bin/engine_tests.exe`
3. `pnpm exec vitest run tests/v37/EDITORIAL/skull-headrig-dual.test.ts tests/v37/EDITORIAL/rig-qa-matrix.test.ts`
