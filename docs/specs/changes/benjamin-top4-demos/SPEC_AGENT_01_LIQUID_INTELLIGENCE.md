# SPEC_AGENT_01 · The New Liquid Intelligence 纵切折光棱镜官网（`demo-01-liquid-intelligence`）

> 适用分支：`demo-01-liquid-intelligence`（`codex / gpt-6.2-sol / max`）
> 参考源：`https://x.com/BenjaminUIX/status/2128866421946060836` 视频 1（`v1`）

---

## 1. 任务唯一目标
创建 100% 离线零外链单文件 `demos/liquid-intelligence/index.html`，像素级复刻 **The New Liquid Intelligence** 官网首屏——标志性深黑沉浸 Hero 搭配底部 **9 根无缝纵切竖向折光棱镜玻璃柱（9 Fluted Optical Glass Strips）** 实时折射后方翻涌的紫蓝琥珀液态流体极光。

---

## 2. 文件边界（白名单 / 黑名单）
- **必看原视频参考帧（动手前务必用 `read_file` 亲眼查看）**：
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\benjamin-top10\v1\frame_01.png`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\benjamin-top10\v1\frame_03.png`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\benjamin-top10\v1\frame_06.png`
- **独占白名单**：`demos/liquid-intelligence/index.html`
- **严禁触碰**：仓库内其余全部文件（0 字节不动）；严禁任何 `http(s)://` 外链。

---

## 3. 现状与渲染锚点
- 独立新增单页 Demo，零依赖构建；内建 `window.__DEMO_DEBUG__ = { ready, renderer, reducedMotion }`。
- 全屏深邃极黑画布 `#050508` 直接铺满视口（不套假电脑边框，让 1440×900 一屏充满电影级沉浸感）。

---

## 4. 精确视觉、Shader 与交互契约（零省略）
1. **顶部极简导航栏**：
   - 左：纯白 28×28 圆角方形内嵌多射线半圆星芒几何 SVG Logo；
   - 右：`About Us`、`Results`、`Services`、`Process`、`FAQ`（浅灰 `#a3a6b4`，悬停亮白，点击平滑弹出对应极简说明浮层或高亮状态）+ 纯白胶囊按钮 **`Login`**（点击弹出深黑棱镜玻璃登录模态框）。
2. **中上 Hero 排版（左对齐偏中，呼吸感极佳）**：
   - 微透双段胶囊徽章：内嵌暗紫微光渐变芯片 **`Get early access`** + 右侧 `Web3.0 Beta`；
   - 两行大标题（细轻无衬线 `clamp(44px, 5.4vw, 76px)`，极精细负字距）：
     - 第一行：银灰渐白 **`The New Liquid`**
     - 第二行：低亮度柔灰 **`Intelligence`**，紧邻其右侧并排两行小副标 `Where data / shapes future`（`#7d8190`）；
   - 双操作按钮：纯白实心胶囊 **`Book Demo`**（点击弹出互动预约演示弹窗）+ 深黑玻璃微亮边胶囊 **`Learn more`**（点击展开/切换液态引擎技术亮点抽屉）；
   - 右侧信任锚点：3 枚精细离线 SVG 矢量肖像头像水平重叠 + 两行小字 `Supervised learning / from the best`。
3. **底部 42% 高度核心杀手锏 — WebGL2 9 根纵切折光棱镜玻璃柱（Fluted Optical Glass）**：
   - 单 WebGL2 `<canvas>` 铺满视口背景，上半区呈深邃黑并实时接收来自底部流体向上投射的极其柔和的**深紫-暗金-靛蓝环境反射辉光**；
   - 底部 `42%` 高度区域精确均分为 **9 根无缝纵切玻璃条（`floor(uv.x * 9.0)`）**，相邻柱间有极细 `1px` 微亮玻璃切缝；
   - **真实柱面棱镜光学算法（GLSL Fragment Shader）**：
     - 在连续流体域中用多层 Domain-Warped Curl / Simplex FBM 生成高反差翻涌的**电光钴蓝 `#1c4eff`、霓虹紫罗兰 `#9d4dff`、炽白银光 `#f4f7ff`、暖金琥珀 `#ffab5e` 与深黑谷底 `#020205`** 液态波浪；
     - 在每根柱内局部坐标 `lx = fract(uv.x * 9.0) - 0.5` 上构造柱面凸透镜法线偏移 `refractOffset = sign(lx) * pow(abs(lx) * 2.0, 1.8)` + 柱间相位台阶偏移（形成 `frame_01` 那种极具节奏感的阶梯折断光带！），并对 R/G/B 三通道采用不同色散系数采样，在光浪峰顶与柱底产生清晰耀眼的**红橙/青蓝棱镜色散光边**（严格对照 `frame_01`, `frame_03`, `frame_06`！）；
   - **交互响应**：鼠标在 9 根棱镜柱上滑过或点击时，实时向流体注入局部波峰脉冲与高光聚焦，并支持底部右下极简隐蔽胶囊切换流体色板预设（`Cobalt Prism` / `Solar Amber` / `Pure Chrome`）或暂停。
4. **降级与无障碍**：无 WebGL2 或 `webglcontextlost` 时优雅降级至 9 柱 Canvas 2D 折光流体渲染；`prefers-reduced-motion: reduce` 停帧定格在最具美感的 `frame_01` 构图相位。

---

## 5. 逐步施工步骤
1. 调用 `read_file` 观摩 `v1/frame_01.png`、`frame_03.png`、`frame_06.png`；
2. 编写完整单文件 `demos/liquid-intelligence/index.html`（含 WebGL2 Shader、Canvas 2D 降级、离线 SVG 头像、模态交互与响应式样式）；
3. 执行第 7 节轻量自检并干净 commit。

---

## 6. 边界条件与严禁事项
- 严禁任何 `http(s)://` 外链、严禁触碰任何既有仓库文件、严禁留存常驻服务进程或把截图放入仓库；
- 1440×900 与 390×844（移动端底部自适应为 5 根宽棱镜柱）零横向溢出；
- 如遇契约冲突立刻 `ask` `ctrl-benjamin-demos`，绝不胡乱简化核心 9 柱棱镜折射！

---

## 7. 轻量自检指令（≤ 30~60 秒）
1. 校验 `demos/liquid-intelligence/index.html` 零 `http://` / `https://` 外链且 `<script>` 可被 `node --check` 零语法报错解析；
2. 确认 `git status --short` 仅含 `demos/liquid-intelligence/index.html`。

---

## 8. 极简完工回执格式
- 在当前子分支提交单个清晰 commit（`feat(demo): add The New Liquid Intelligence 9-strip optical prism page`）；
- 向 `ctrl-benjamin-demos` 回报 commit SHA、改动文件（仅 1 个）与轻量自检结果（3~4 行）。
