# 开物 v3.5 高难度空间叙事与动效旗舰重构标准 SOP

- **标准编号**: `KAIWU-STD-SPATIAL-v3.5`
- **首席参考范本**: `v34-defined-aurora`（[template.html](../../apps/workbench/templates/v34/v34-defined-aurora/template.html) · [contract.json](../../apps/workbench/templates/v34/v34-defined-aurora/contract.json) · 实测 `RELEASE_READY 14/14`）
- **适用范围**: 所有需要复刻/超越 Awwwards 级空间叙事官网、WebGL 流体/着色器交互页、或高水准微交互工作台旗舰的重建与新建任务。

---

## 一、核心工程哲学（为什么能“降维压缩”复杂网站）

现代顶级创意官网往往依赖重型 MP4 视频、几十个独立 Canvas 和大量外部照片/字体 CDN。在开物 v3.5 的严苛约束下（**0 外部请求 · 0 禁用位图贴皮 · 全局单 WebGL Context · 14/14 实机隔离证伪**），禁止靠降级敷衍或画简陋 2D 散点交差，必须遵循以下 **5 大固定工程范式**。

---

## 二、五大固化技术范式

### 范式 1：真机解剖原站（禁止凭印象手绘）
开工前必须先对目标原站（或参考视频/截图）做全长真机采样，量化提取：
1. **分段实拍图谱**：用 Playwright 在 `1440×900` 下按屏截取首屏、转场屏、内容屏、装置屏、底栏与导航展开态；
2. **构图几何锚点**：精确记录切口方向与留白比例（如 Defined 首屏右下纯黑 L 型切口：左侧 `31vw` 极光流带 + 底部 `24px` 细缝）、字体层级、色带 Hex；
3. **媒体与动效盘点**：识别原站视频/Canvas/滚动触发点，并规划如何全部收敛至开物单 WebGL2 融合管线。

### 范式 2：一画布 · 一三角形 · 多幕融合 WebGL2 架构（满足 `S3D-01..04`）
全页严禁创建多个 WebGL Context，统一采用 **Fixed 全屏单画布 + 透明视窗切口 + 统一片元着色器**：
1. **单上下文与极简几何 (`S3D-01` & `S3D-02`)**：
   - 底层放置 `<canvas data-eu-id="..." data-eu-role="3d_stage" aria-hidden="true">`（`position: fixed; inset: 0; z-index: 0; pointer-events: none;`）；
   - 上下文优先 `webgl2`、自动回退 `webgl1`，配置 `{ alpha: false, antialias: true, preserveDrawingBuffer: true }`；
   - 仅绑定 **1 个全屏大三角形**（3 顶点 = **1 DrawCall / 1 Triangle**）；初始化后每帧禁止创建任何 Buffer/Texture（`undisposedResourcesDelta = 0`）。
2. **多幕场域与真 `DOM_SYNCED_3D` Proxy (`S3D-03`)**：
   - 不透明内容段用纯色背景覆盖 Canvas，需要展示流体、半调点阵或 3D 装置的区域设为 `background: transparent` 形成建筑感“视窗”；
   - 每帧将滚动进度 `uScroll`、阻尼指针 `uPointer` 及各个透明视窗/3D Proxy 的屏幕归一化矩形 `vec4(x0, y0, x1, y1)` 传入同一个 Fragment Shader，同时将 `getBoundingClientRect()` 写入 `[data-eu-3d-proxy]` 的 `data-3d-projected-rect`（实测漂移 `< 0.001px`，远严于 `2.0px` 门禁）。
3. **绝对停绘、毫秒级矢量回退与静帧 (`S3D-02` & `S3D-04`)**：
   - **隐藏停绘**：`document.hidden || canvas.hidden || canvas.getBoundingClientRect().width <= 0`（覆盖探针 `setStageHidden(true)`）时立刻停止 `rAF` 与 `gl.drawArrays`；
   - **300ms 失联 / Low GPU 回退**：监听 `webglcontextlost`（`event.preventDefault()`）和 `html[data-low-gpu="true"]`，`< 20ms` 内切换展示 `[data-kaiwu-fallback]` 高保真纯 SVG 矢量替代层，并把 `html[data-webgl-active-contexts]` 同步设为 `"0"`；恢复后切回 `"1"`；
   - **减动效逐像素静帧**：在 `prefers-reduced-motion: reduce` 或 `html[data-reduced-motion="true"]` 下绘制 1 帧饱满静帧后彻底停止 `rAF` 且关闭 CSS 动画。

### 范式 3：零外网纯矢量工程美学（满足 `UI-04` & 0 外部请求）
1. **严禁**任何外链字体、CDN、外链图片或 `data:image/png|jpg|webp` 位图贴皮；
2. 品牌主视觉卡片采用**独创高精度深科技几何/光学内联 SVG**；
3. 人物肖像与徽章采用**高反差黑白半调点阵 SVG** 或精密网格线稿，与空间/半调视觉语言浑然一体；
4. 页脚通栏巨幅字标使用响应式 `<svg viewBox="..." width="100%">`，确保 `390px` 窄屏零溢出；
5. `<head>` 必须自带离线 data-URI SVG `<link rel="icon">`，避免预览服务报 `/favicon.ico` 404。

### 范式 4：Exact-Glyph-Rect 零畸变 2D 数字滚轮（彻底杜绝贴图与跳宽畸变）
凡涉及数字计数/滚轮动效（KPI、里程碑、指标卡），**严禁**使用固定 `em` 槽宽、`inline-block; overflow: clip` 基线下沉或 CSS `translate3d` 3D 合成层：
1. 启动前对纯文本节点用 `document.createRange()` 逐字量取精确 `(x, y, w, h)`（自动除以祖先缩放比）；
2. 文档流内保留 `display: inline` 原始字距与基线，数字位仅以 `visibility: hidden` 占位；
3. 覆盖层 `.reel-slot` 精确贴合实测字盒，用 **共享 `requestAnimationFrame` + 2D `translateY(...)`** 驱动，数字项以 `span::before { content: attr(data-digit) }` 渲染（零多余 TextNode）；
4. 动画结束无缝还原纯文本，实测动画态 vs 落定态 `dW / dH / dX / dY <= 0.05px`；`reduced-motion` 下 0 rAF、0 滚轮槽。

### 范式 5：Spec 冻结 → 可视化子分支施工 → 14/14 隔离证伪 + 多屏实拍审图
1. **Wave 0（Spec 冻结）**：先在 `docs/specs/changes/<slug>/` 落盘 `SPEC_00_MASTER_CONTRACT.md`、`SPEC_AGENT_01_<slug>.md`、`SPEC_VERIFY_GATE.md`，冻结 EU 树（每节点出度 `≤ 7`）、7 区段双向等价原子（`GN-03`）、因果边（`UI-03`）、单调滚动窗口公式（`WB-01`：`scrollRatio=1` 时全部章节 `>= 0.995`）与 `<!-- KAIWU_V35_BRIDGE_SCRIPT -->` 锚点；
2. **Wave 1（可视化子分支施工）**：通过 Orca 原生编排 `orca orchestration worker-start --worktree new-child --agent codex --model gpt-6.2-sol --effort max --spec-file ...` 派发精细施工；
3. **Wave 2（合入 + 机器证伪 + 肉眼多屏实拍）**：
   - 运行一键验证与多屏实拍命令：
     ```powershell
     pnpm verify:template <projectId> --shots-dir "<输出目录>"
     ```
   - 必须**逐张肉眼审阅**桌面首屏、关键转场、3D 装置、交互抽屉/弹窗、`Low GPU` 矢量降级、`390px` 移动屏截图；
   - 更新 `apps/workbench/templates/v34/manifest.json`（及必要时的 `TopBar.tsx` / `real-backend.ts` 旗舰顺序）；
   - 运行 `pnpm verify:gate` 确保 `VG-01..VG-14` **12/12 PASSED**，清理已合入子分支并重启常驻工作台（`4350/4351`）。
