# SPEC_AGENT_04 · AI-Powered Cyber Defense 火星峡谷量子防御官网（`demo-04-cyber-canyon`）

> 适用分支：`demo-04-cyber-canyon`（`codex / gpt-6.2-sol / max`）
> 参考源：`https://x.com/BenjaminUIX/status/2128866421946060836` 视频 4（`v4`）

---

## 1. 任务唯一目标
创建 100% 离线零外链单文件 `demos/cyber-defense-canyon/index.html`，像素级复刻 **AI-POWERED CYBER DEFENSE — Outsmart every threat.** 沉浸式官网首屏——史诗级赤橙火星大峡谷体积云雾剪影、悬崖双人剪影、画面正中文字背后脉动呼吸的 **金色 ASCII 量子防御光环**，以及真实可开启的赤金暗黑实时威胁防御 Dashboard 预览抽屉。

---

## 2. 文件边界（白名单 / 黑名单）
- **必看原视频参考帧（动手前务必用 `read_file` 亲眼查看）**：
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\benjamin-top10\v4\frame_01.png`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\benjamin-top10\v4\frame_02.png`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\benjamin-top10\v4\frame_03.png`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\benjamin-top10\v4\frame_04.png`
- **独占白名单**：`demos/cyber-defense-canyon/index.html`
- **严禁触碰**：仓库内其余全部文件（0 字节不动）；严禁任何 `http(s)://` 外链。

---

## 3. 现状与渲染锚点
- 独立新增单页 Demo，零依赖构建；内建 `window.__DEMO_DEBUG__ = { ready, renderer, reducedMotion }`。
- 全屏赤橙电影级画幅铺满视口，桌面 `1440×900` 震撼居中呈现。

---

## 4. 精确视觉、氛围与交互契约（零省略）
1. **史诗级火星赤橙大峡谷体积云雾背景（WebGL2 体积云雾 + 多层视差岩崖剪影，带 Canvas 2D 降级）**：
   - **天空与体积雾气**：从天顶炽烈朱橙 `#c9491a` → 正中峡谷裂口耀眼金阳辉光 `#f5b82e / #ffd866` → 两侧温暖赤土红 `#962a16` → 底部极深暗影 `#0d0504`；WebGL2 FBM 体积沙尘云雾持续缓慢升腾飘动，光线穿透峡谷口形成极具电影感的柔和丁达尔散射感；
   - **三层景深峡谷峭壁剪影**：
     - 远景迷雾巨岩柱（偏暖橘红半融于大气雾气中）；
     - 中景左右高耸崎岖峭壁（左岩壁垂直巍峨、右岩壁阶梯倾斜，边缘受中景金光勾勒微红亮边，严格对齐 `v4/frame_01..04` 的峡谷构图比例！）；
     - 前景暗黑岩石高台 + **两位并肩立于悬崖边仰望峡谷金光的人类剪影**（略偏左下居中，精细比例剪影赋予极其宏大的尺度震撼感！）；
   - **微妙鼠标景深视差**：鼠标移动时，远/中/近三层峭壁与体积雾气产生极其克制丝滑的 3D 镜头微移。
2. **核心动态彩蛋 — 文字背后脉冲呼吸的金色 ASCII 量子防御光环**：
   - 严格还原 `v4/frame_01` → `frame_04` 正中央文字背后的动态特效：
   - 一道居中的环形防御波纹力场（半径在 `130px ~ 220px` 间优雅脉冲呼吸扩张/聚能），由细密等宽金色微发光 ASCII 字符（`2`, `+`, `*`, `=`, `/`, `e`）沿着圆环厚度排布并随波纹闪烁流转（字符透明度克制高级，位于金阳背景之上、主标题白字之下，绝不干扰标题清晰可读！）；
   - 鼠标移入中央或点击画面可激发一圈额外的量子雷达防御波向外扩散！
3. **居中极简史诗排版**：
   - 顶部半透明暖琥珀磨砂玻璃胶囊：`✧ AI-POWERED CYBER DEFENSE`（极简星芒 SVG + 宽字距大写浅金白字）；
   - 超大清晰几何无衬线纯白两行主标题（`clamp(52px, 6.8vw, 96px)`，`font-weight: 500`，紧致高级字距）：
     - **`Outsmart`**
     - **`every threat.`**
   - 居中柔和两行副标题（`rgba(255,235,215,0.82)`）：`Real-time AI defense that acts before you / even know you're under attack.`；
   - 双胶囊 CTA 按钮：
     - 左：纯白实心胶囊 **`START FREE TRIAL`**（深炭黑大写宽字距，点击弹出赤金暗黑玻璃免费试用申请模态框）；
     - 右：暖棕半透明磨砂玻璃胶囊 **`SEE THE DASHBOARD`**（纯白大写宽字距，点击平滑滑出 **「Real-Time Threat Interception HUD」** 赤金暗黑实时拦截控制台抽屉：展示实时拦截率 `99.98%`、平均响应 `14 ms`、可模拟触发一次「Inject Threat Probe」并观看实时拦截日志与金色雷达脉冲！）。
4. **降级与无障碍**：无 WebGL2 时由 Canvas 2D 完整绘制赤橙峡谷多层剪影、体积雾光与 ASCII 防御环；`prefers-reduced-motion: reduce` 停帧定格在黄金呼吸相位。

---

## 5. 逐步施工步骤
1. 调用 `read_file` 观摩 `v4/frame_01.png` ~ `frame_04.png`；
2. 编写完整单文件 `demos/cyber-defense-canyon/index.html`；
3. 执行第 7 节轻量自检并干净 commit。

---

## 6. 边界条件与严禁事项
- 严禁任何 `http(s)://` 外链、严禁触碰任何既有仓库文件；
- 峡谷山体剪影轮廓必须自然峭拔（带多段不规则岩石棱角与大气纵深层次），绝不能画成廉价平滑三角波！
- 1440×900 与 390×844 均零横向溢出。

---

## 7. 轻量自检指令（≤ 30~60 秒）
1. 校验 `demos/cyber-defense-canyon/index.html` 零 `http://` / `https://` 外链且 `<script>` 通过 `node --check`；
2. 确认 `git status --short` 仅含 `demos/cyber-defense-canyon/index.html`。

---

## 8. 极简完工回执格式
- 在当前子分支提交单个清晰 commit（`feat(demo): add Cyber Defense Mars canyon ASCII shield hero page`）；
- 向 `ctrl-benjamin-demos` 回报 commit SHA、改动文件（仅 1 个）与轻量自检结果（3~4 行）。
