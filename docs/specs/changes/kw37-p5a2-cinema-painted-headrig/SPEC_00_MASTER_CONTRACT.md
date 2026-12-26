# 开物 v3.7 · Phase 5A.2 电影级厚涂 Live2D 标杆打通总契约（`kw37-p5a2-cinema-painted-headrig`）

Status: Done · 已 2× 高倍特写与 60fps 5 章节复审归档 @ ace1eed · 2026-12-15 · 唯一基准分支 `kevincc/ctrl-kw37`（主仓 `master @ 1143d0e` 与 v3.6 冻结区不动）

---

## 1. 唯一目标：让「活头模 2.5D · HeadRig」达到与左边「氛围壁纸 CHERRY KISS」同等的电影级厚涂原画质感！

用户已基于真机 4 轮 0 积分 Nano Banana 3 拆出的 100% 原创超清赛博银发少女 16 层厚涂素材（缓存位于 `D:\orca库\开物v3.7\build\Kaiwu-v3.7-SkullNB3-P5A\cyber-nb3-pack\.nb3-cache\`，源自 `stranger_portrait_cyber.png`），明确要求把右边 Tab「活头模 2.5D · HeadRig / SkullSurface」做出与左边「氛围壁纸（深度视差）」同等 **满画幅电影级厚涂原画 + 统一光场 + 细腻水光高光** 质感：

1. **Wave 1 · 路 01（`kw37p5a2-nb3-jpg-autofill-pack` · `codex / gpt-6.3-astra / high / default`）**：
   - 修复真机首跑揪出的 Bug：`nb3-gflow-split.py` 第 132 行放行 `{".png", ".jpg", ".jpeg", ".webp"}`（真实 `gflow image layers` 第 0 层背景输出 `layer_00_background.jpg`），并让 `--resume` 能直接接管已有 `.nb3-cache/<stage>/raw/layer_*` 文件免重跑；
   - 新增 `--auto-fill-rear-hair` 智能吸色暗发补底（默认开启；`--strict-rear-hair` 保持破洞硬阻断负测），彻底填平真机 `rear_hair + hair_shadow_patch` 在脸后的透明空洞；
   - 将 `05_mouth.png` 正式写入 `manifest.json` 的 `parts.mouth`，并将 `15_headwear.png` 按脸中线切分左右耳坠/头饰写入 `parts.headwearL` / `parts.headwearR`（保留 `parts.headwear` 兼容）；
   - 运行修复后的 `nb3-gflow-split.py` 接管 `cyber-nb3-pack\.nb3-cache\` 中的 4 轮真机原图，完成 **6000 点 SIFT 亚像素配准 + 暗发补底 + 透明像素 RGB 归零无损压缩**，落地 100% 原创电影级厚涂资产包至 **`assets/v37/editorial/headrig-cyber/`**（含 `manifest.json`、`headrig-project.json`、`parts/*.png`、`sides/*.png`、`qa/{compare.jpg,contact.jpg,rear_hair.png}`），并补齐 `.jpg` 第 0 层与 `--auto-fill-rear-hair` 单测！
2. **Wave 2 · 路 02（`kw37p5a2-cinema-painted-dual` · `codex / gpt-6.3-astra / high / default`）**：
   - **双端（WebGL2 + C++20 D3D11）电影级厚涂渲染 5 项核心升级**：
     1. **16:9 满画幅电影光场背景 + 远景视差**：`1280×720` 全幅铺满 `00_background`（`1.06×` 微放大防黑边 + 随 `angleX/Y` 柔和反向视差 + 微妙景深漂浮光尘），彻底告别白底方框；
     2. **真·厚涂原画嘴唇保留与自然 AIUEO 融合（零塑料线嘴！）**：`parts.mouth` 接入双端 GPU 纹理——闭口/微笑（`open <= 0.04`）**100% 渲染原画师手绘 `05_mouth.png` 水光厚涂嘴唇**并随 `mouthForm` 自然弯弧（严禁画 2px 程序直线盖掉原画唇！）；张口（`open > 0.04`）时将原画嘴唇贴图分离上下包裹柔光立体深红棕口腔（自动吸取唇影配色 + 柔光高光，绝无硬黑描边扁平椭圆！）；
     3. **真·厚涂 7 层果冻眼 + 原画手绘 `eyeUpperLashL/R` 弯曲眨眼 + `eyeHighlightL/R` 星点独立微弹**：睁眼 100% 还原原画发光青蓝虹膜与根根分明浓密睫毛；眨眼与 Wink 驱动真实 `eyeUpperLashL/R` 贴图沿 64 段眼睑曲线平滑压下并贴合弯曲 + 柔光上睑肤色自然遮下，**全程零一根塑料单线**；
     4. **真实手绘左右金属长耳坠独立重力物理摇摆**：`parts.headwearL/R` 绑定耳垂锚点随头转动并受 Physics3/重力摆锤驱动真实晃动；
     5. **真实手绘前发/侧发/后发 4×4 贝塞尔 FFD 立体绕额 + 透刘海 68% 眉 / 28% 睫毛 / 额头投影 + 零颈缝零底边黑角**！
   - **工坊「活头模 2.5D · HeadRig / SkullSurface」默认首屏全面升维**：
     - 新增预设 **`cyber-rain-live2d`（赛博雨夜 · 映画厚涂 Live2D）** 并设为「活头模 2.5D」**默认首屏作品**（打开右侧 Tab 迎面就是 1280×720 满画幅电影级厚涂活立绘，与左侧 CHERRY KISS 处于同等电影级审美水准；保留 `bald-studio` / `silver-frost` / `cherry-vamp` 作为次级“程序骨架预设”）；
     - 刷新离线单文件 HTML（零外网零报错）、`rust/bin/kaiwu.exe`、`build/Kaiwu-Motion-Engine-P1/`，并产出 `cyber-rain-live2d` 的 **2× 高倍特写 `qa-closeup-2x.png`、`5×5` 矩阵、表情条、双端 12 格与 5 章节 60fps 电影级演出视频 `p5a2_cyber_cinema_5chapter_60fps.mp4`**！

---

## 2. 100% 物理互斥文件归属（两波串行解耦）

| 波次 | 分支名 | 独占写入白名单 |
| :-: | :--- | :--- |
| Wave 1 · 01 | `kw37p5a2-nb3-jpg-autofill-pack` | `scripts/v37/motion/{nb3-gflow-split.py,sift-register-qa.py}`, `assets/v37/editorial/headrig-cyber/**`, `tests/v37/EDITORIAL/nb3-gflow-split.test.ts` |
| Wave 2 · 02 | `kw37p5a2-cinema-painted-dual` | `packages/live2d-runtime/src/{headrig-schema.ts,headrig-deformer.ts,headrig-presets.ts,headrig-stage.ts,headrig-export.ts}`, `native/kaiwu-motion-engine/src/{headrig_schema.hpp,headrig_schema.cpp,headrig_mesh.hpp,headrig_mesh.cpp,headrig_renderer.hpp,headrig_renderer.cpp,headrig_shaders_hlsl.hpp}`, `native/kaiwu-motion-engine/tests/engine_tests.cpp`, `apps/workbench/src/v37/editorial/{HeadRigCanvas.tsx,HeadRigToolbar.tsx,EditorialStudio.tsx,editorial.css}`, `scripts/v37/{boundaries/check.mjs,build-standalone-editorial-html.mjs,render-editorial-gallery.mjs,motion/rig-qa-matrix.mjs,motion/rig-qa-metrics.mjs}`, `tests/v37/EDITORIAL/{skull-headrig-dual.test.ts,headrig-deformer.test.ts,rig-qa-matrix.test.ts}` |

---

## 3. 严禁红线
- 严禁触碰：`physics-spring.ts`、`physics_spring.hpp`、`开物v3.7_知识与错题本_种子库.json`、主仓 `master @ 1143d0e`、v3.6 冻结区、宿主配置、既有 Colab 会话与用户真实桌面；
- 严禁重新调用在线 `gflow`（Wave 1 直接从硬盘 `.nb3-cache` 接管已下载的 4 轮真机原图，零额外联网与费用！）；
- MCP 严格维持 `Full=19 / Legacy=10 / KAIWU_MCP_TOOL_NAMES=10`；共享缓存 `$env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"`、`$env:CARGO_BUILD_JOBS = "4"`。
