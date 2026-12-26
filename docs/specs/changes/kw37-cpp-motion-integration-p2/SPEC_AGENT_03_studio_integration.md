# 施工单 03：开物三合一动态壁纸交互工坊 UI + 16 套海报一键转动态 + 单文件 HTML 与跨端 C++ 实拍（`kw37p2-studio-integration`）

## 1. 任务目标与模型约束
- **唯一目标**：将开物单文件离线 HTML 工作室彻底升级为 **「16 套平面母版复刻 × 风格 DNA 识别再创造 × 动态插画·壁纸工坊」** 三合一创作平台——画布原生支持 **4 通道遮罩画笔涂抹（Wind/Ripple/Breath/Glow + 橡皮 + 热图预览）** 与 **画布点击打操控点（固定钉/摆动钉）**；在 16 套平面母版页新增 **「转动态壁纸」** 一键按钮；支持 **拖入任意单图 / 外部深度图（兼容 Banana Pro / Depth Anything / PS）/ `.psd` 多层**；支持一键导出 **离线动态 HTML / Wallpaper Engine Web 包 / 60fps 无缝 WebM / C++ 引擎原生工程 JSON**；同步更新边界白名单、离线封装校验、`kaiwu-workbench` Skill，并在真 Chrome 完成全场景实拍 + **把前端导出工程真实喂给 Phase 1 `kaiwu_motion.exe` 验证跨端 100% 互通**！
- **执行配置**：`codex` / `gpt-6.3-astra` / `medium` / 标准服务档 `default`（严禁加速）。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、Wave 1 合入后的 `@kaiwu/live2d-runtime`（`scene-motion-*`、`wallpaper-export`）与 `@kaiwu/graphic-engine/editorial`（`scene-motion-presets`）、`apps/workbench/src/v37/editorial/{EditorialStudio.tsx,LayerCanvasStage.tsx,LayerInspectorPanel.tsx,editorial.css}`、`scripts/v37/{boundaries/check.mjs,build-standalone-editorial-html.mjs,render-editorial-gallery.mjs}`、`skills/kaiwu-workbench/**`
- **独占写入白名单**：
  - `apps/workbench/src/v37/editorial/SceneMotionCanvas.tsx`（新建）
  - `apps/workbench/src/v37/editorial/SceneMotionToolbar.tsx`（新建）
  - `apps/workbench/src/v37/editorial/EditorialStudio.tsx`
  - `apps/workbench/src/v37/editorial/LayerCanvasStage.tsx`
  - `apps/workbench/src/v37/editorial/LayerInspectorPanel.tsx`
  - `apps/workbench/src/v37/editorial/editorial.css`
  - `scripts/v37/boundaries/check.mjs`
  - `scripts/v37/build-standalone-editorial-html.mjs`
  - `scripts/v37/render-editorial-gallery.mjs`
  - `skills/kaiwu-workbench/**`（必须保留 `<!-- kaiwu-version: 3.6.0 -->` / `4360` / `4361` / `kaiwu-mcp` 过 `check:arch`！）
- **严禁触碰**：`native/kaiwu-motion-engine/**`、`packages/**`、`rust/**`、`scripts/v37/colab/**`、冻结目录、宿主 `~/.gemini`/`~/.codex` 配置。

## 3. 零省略 UI 与实拍规格

### A. 三合一工作室交互升级（`SceneMotionCanvas.tsx` + `SceneMotionToolbar.tsx` + `EditorialStudio.tsx`）
1. **顶栏 3 大模式清晰对齐**：
   - `16 套母版复刻`（新增顶栏操作按钮 **`转动态壁纸`** `data-action="to-scene-motion"`：将当前任意舟式/拼贴海报栅格化为 PNG，调用 `editorialDocToSceneMotionProject` 立刻切换进入动态壁纸工坊 60fps 播放！）；
   - `风格识别再创造`（保持现有 12 维风格 DNA 完好无损）；
   - **`动态插画 · 壁纸工坊`**（默认加载内联的 Phase 1 满画幅电影级完稿 `cherry-kiss-master.png` + `cherry-kiss-depth.png` + `cherry-kiss-masks.png` + `cherry-kiss-blink.png` + `cherry-kiss-mouth.png`——**彻底告别旧版抠图+SVG贴纸！**同时保留「切换到多层 `.psd` 模式 / 拖入 `.psd` 多层立绘」完全兼容！）。
2. **画布 3 大交互工具条（干净清爽、零杂乱）**：
   - **`视差预览`**（`data-tool="preview"`，默认）：鼠标实时驱动 2.5D 深度视差与景深；
   - **`遮罩画笔`**（`data-tool="mask-paint"`）：4 通道快捷选择（`风吹 Wind` / `折射 Ripple` / `呼吸 Breath` / `圣光 Glow`）、`涂抹`/`擦除`切换、笔刷大小与强度滑块、热图叠加开关（含 `深度图 Depth` 预览）与 `清空当前通道`；在画布按住左键直接实时涂抹并毫秒级同步 WebGL2！
   - **`操控点`**（`data-tool="puppet-pin"`）：切换放置 `固定钉 Fixed`（蓝菱形）或 `摆动钉 Sway`（珊瑚圆点），画布点击添加、拖拽移动、选中调摆幅或删除！
3. **三源素材导入 & 4 项导出**：
   - 导入区：`导入主原画单图`、`导入深度图 PNG`（`data-input="depth-upload"`，兼容 Banana Pro / Depth Anything / PS，损坏或纯黑平坦图立即在界面显式亮红条报错 `INVALID_DEPTH_MAP` 绝不吞错！）、`导入 .psd 多层立绘`；
   - 状态徽标诚实展示：`WebGL2 · 2048 三角面 · <ms> ms · 深度:<来源>` 或 `Canvas2D 降级 · <ms> ms`；
   - 导出区：`导出动态 HTML`、`导出 Wallpaper Engine 包`（下载包含合法 `project.json` + 自驱 `index.html` 的离线包）、`导出无缝 WebM`、`导出 C++ 引擎工程`（产出可直接喂给 Phase 1 `kaiwu_motion.exe preview / render-video / wallpaper` 的标准 JSON 工程包！）。

### B. 边界守卫、离线封装与跨端真机实拍升级
1. **`scripts/v37/boundaries/check.mjs`**：仅放行 `EditorialStudio.tsx` 静态 `?inline` 导入 `assets/v37/editorial/scene-motion/cherry-kiss-{master,depth,masks,blink,mouth}.png?inline` 以及 `SceneMotionCanvas.tsx` / `SceneMotionToolbar.tsx` 对 `@kaiwu/graphic-engine/editorial` 的合法导入，严禁放松其他目录约束！
2. **`scripts/v37/build-standalone-editorial-html.mjs`**：将 `assets/v37/editorial/scene-motion/manifest.json` 全部 5 张 PNG 纳入 `verifyAssets(html)` 严格 SHA-256 白名单校验，保证 100% 零外链、零未登记资产！
3. **`scripts/v37/render-editorial-gallery.mjs`**：升级实拍输出至 `D:\orca库\开物v3.7\build\Kaiwu-v3.7-SceneMotion-P2\`，保留既有静态/风格/PSD 检查的同时新增 **8 项 Phase 2 端到端硬证**：
   - `p2_scene_0.00.png`、`p2_scene_1.50.png`、`p2_scene_3.00.png`、`p2_scene_6.00.png`（WebGL2 满画幅完稿渲染、`t=0` vs `t=6` 无缝循环均值差 `< 1.5/255`）；
   - `p2_parallax_left.png` & `p2_parallax_right.png`（2.5D 深度视差像素显著变化）；
   - `p2_mask_paint_after.png`（模拟鼠标在画布真实涂抹 `wind` 与 `glow` 通道，断言 `maskNonZeroRatios` 增加且同帧像素变化）；
   - `p2_puppet_pin.png`（画布真实点击添加操控点，断言 `activePinCount` 增加）；
   - `p2_poster_to_motion.png`（真机点击「转动态壁纸」把《时序流转》`ark-chronos` 一键转入动态工坊并验证 WebGL2 前后帧互异）；
   - 外部深度图替换正测 + 损坏深度图 `INVALID_DEPTH_MAP` 界面报错负测 + 强制禁用 WebGL2 `p2_fallback.png` 诚实显示 `Canvas2D 降级`；
   - 导出 Wallpaper Engine `project.json` + 离线 `index.html` 冷重开零外网自驱互异 + 60fps `p2_scene.webm` 独立解码；
   - **跨端 C++ 引擎闭环实证（最硬核穿刺！）**：把工作室导出的 `CppExportBundle`（JSON + PNG 落盘到临时目录），实际调用 Phase 1 `kaiwu_motion.exe render-frames` 在 RX 6800 XT 上成功渲出 `p2_cpp_roundtrip.png`（验证 `isHardwareGpu === 1` 且解码合法！）。
4. **更新 `skills/kaiwu-workbench/**`**：同步记录 Phase 1 C++20 D3D11 引擎（`kaiwu_motion.exe` / `kaiwu_scene_motion_render` MCP 19 工具）、动态壁纸工坊 4 通道遮罩画笔、操控点、Banana Pro 深度图直出与 16 套海报一键转动态工作流；保留 `<!-- kaiwu-version: 3.6.0 -->` / `4360` / `4361` / `kaiwu-mcp`。

## 4. 严禁事项
- 严禁修改 `native/kaiwu-motion-engine/**`、`packages/**`、`rust/**` 与冻结目录；严禁在离线 HTML 引入外部脚本/字体/URL；严禁隐藏 Canvas2D 降级或吞掉 `INVALID_DEPTH_MAP`。

## 5. 极轻自检（≤ 30 秒）
1. `pnpm --filter @kaiwu/workbench typecheck; pnpm --filter @kaiwu/workbench build`
2. `node scripts/v37/boundaries/check.mjs`

## 6. 极简完工回执
干净 `git commit` 后向 `ctrl-kw37` 发 ≤ 5 行摘要（commit SHA、变更文件数、Typecheck/Build/Boundaries 退出码）。
