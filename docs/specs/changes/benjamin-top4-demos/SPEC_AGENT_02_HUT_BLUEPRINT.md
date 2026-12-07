# SPEC_AGENT_02 · HUT — From Blueprint to Dream Home 建筑手绘官网（`demo-02-hut-blueprint`）

> 适用分支：`demo-02-hut-blueprint`（`codex / gpt-6.2-sol / max`）
> 参考源：`https://x.com/BenjaminUIX/status/2128866421946060836` 视频 2（`v2`）

---

## 1. 任务唯一目标
创建 100% 离线零外链单文件 `demos/hut-blueprint-home/index.html`，像素级复刻 **HUT — From Blueprint to Dream Home** 建筑户型设计官网——暖奶白工程图纸美学、左右 45° 斜纹工程边栏、贯穿画布的巨大刻度半圆拱、双色优雅衬线标题，以及画布中央笔触鲜活、带微动效与可交互户型切换的 **100% 离线分层手绘水彩 + 工程铅笔现代主义住宅插画**。

---

## 2. 文件边界（白名单 / 黑名单）
- **必看原视频参考帧（动手前务必用 `read_file` 亲眼查看）**：
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\benjamin-top10\v2\frame_01.png`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\benjamin-top10\v2\frame_02.png`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\benjamin-top10\v2\frame_03.png`
- **独占白名单**：`demos/hut-blueprint-home/index.html`
- **严禁触碰**：仓库内其余全部文件（0 字节不动）；严禁任何 `http(s)://` 外链。

---

## 3. 现状与渲染锚点
- 独立新增单页 Demo，零依赖构建；内建 `window.__DEMO_DEBUG__ = { ready, renderer, reducedMotion }`。
- 全屏暖奶白纸张美学，桌面 `1440×900` 黄金居中一屏展现完整半圆拱与建筑手绘立面。

---

## 4. 精确视觉、手绘插画与交互契约（零省略）
1. **暖纸工程图纸基底与两侧边栏**：
   - 中央主画布温暖奶白羊皮纸 `#faf7f0`，带极其细腻的微纸纹质感；
   - 左右两侧各留一条宽度 `~5.5%` 的工程剖面斜线边栏（`repeating-linear-gradient(24deg, ...)`，极淡暖灰斜纹 `#eae4d8` + 1px 细竖界线，严格对照 `v2/frame_01.png`！）。
2. **极简建筑事务所顶栏**：
   - 左：`Home`、`Plans`、`Gallery`、`Resources`、`Collection`（暖深炭字 `#3d352d`）；
   - 正中：建筑感复古衬线字标 **`HUT`**（顶部连横杠标志结构，精确复刻 `v2/frame_01` 中央 Logo！）；
   - 右：极简购物车线框图标（带角标计数，点击打开已选户型蓝图清单抽屉）+ 深咖啡黑方角按钮 **`Sign In`**（`#2b1b0e`，纯白字，点击弹出极简建筑纸风登录弹窗）。
3. **居中巨大建筑刻度半圆拱与双色衬线 Hero**：
   - 一道跨越主舞台近 85% 宽度的巨大精工量角器刻度半圆拱 SVG（内外双细圈 + 超过 120 枚均匀径向短刻度线，极淡暖石色 `#dfd8ca`，随时间或鼠标微微呼吸偏移）；
   - 拱内居中两行优雅高对比衬线大标题（`Georgia, "Iowan Old Style", "Times New Roman", serif`，`clamp(42px, 5vw, 68px)`，tight line-height `1.05`）：
     - 第一行：浅灰暖石 **`From`** (`#c4bdb2`) + 浓炭黑 **`Blueprint`** (`#3b3530`)
     - 第二行：浅灰暖石 **`to`** (`#c4bdb2`) + 浓炭黑 **`Dream Home`** (`#3b3530`)
   - 副标题（两行居中柔和暖灰 `#7c746a`）：`Thoughtfully Designed House Plans That Make Building / Your Dream Home Simple And Stress-Free`；
   - 双框线建筑主按钮：**`Explore Our Plans →`**（深咖啡黑实心 `#2b1b0e` 配外层 1px 精细暖框线偏移，点击滑出可筛选/加入购物车的 3 套现代主义住宅户型平面图与面积规格抽屉！）。
4. **核心视觉杀手锏 — 高精度 100% 离线手绘水彩 + 工程铅笔现代主义悬挑住宅（Canvas 2D / 精细分层 SVG）**：
   - 必须以极高艺术完成度精细绘制 `v2/frame_01..03.png` 中的标志性 **双层复古未来主义悬挑住宅**：
     - **结构与体块**：极具张力的左上-右上斜切大弧形白灰混凝土悬挑外框壳体（带手绘铁锈微斑与阴影折面）；二层左侧悬挑玻璃观景角窗与栏杆、右侧深凹露台与焦糖橙色带圆孔挡板护栏；一层钴蓝立面主体（`#2f6ca3` / `#498bc4` 水彩晕染渐变）、左侧与右侧焦糖橙（`#d96c2c`）低矮檐口与户外吧台高脚凳、透光蓝灰玻璃门窗；
     - **手绘铅笔工程线层**：建筑轮廓外延伸出的细长工程铅笔透视参考线、垂直标高线、地面草图笔触、以及屋顶右上角那枚缓缓旋转的圆形风车/标识标（严格复刻 `v2/frame_01 → frame_03` 屋顶风标转动微动效！）；
     - **互动与动效**：初次加载时建筑工程参考线有优雅轻柔的铅笔描边浮现；鼠标在画布移动时产生极细腻的多层视差景深；支持点击插画下方极低调的 3 个蓝图刻度切换点查看不同视角/标注模式（如 `Perspective Sketch` / `Dimension Callouts` 显示层高面积工程标注 / `Blue-line Print` 经典工程蓝图线稿透视态！）。
5. **降级与无障碍**：纯高精 SVG + Canvas 2D 零 WebGL 依赖，永不黑屏；`prefers-reduced-motion: reduce` 停止风车旋转与描边微动。

---

## 5. 逐步施工步骤
1. 调用 `read_file` 仔细观摩 `v2/frame_01.png`、`frame_02.png`、`frame_03.png`；
2. 编写完整单文件 `demos/hut-blueprint-home/index.html`（含暖纸斜纹布局、精细建筑刻度半圆拱、高艺术完成度的水彩+铅笔现代主义悬挑住宅插画、户型抽屉与购物车交互）；
3. 执行第 7 节轻量自检并干净 commit。

---

## 6. 边界条件与严禁事项
- **严禁**用简陋的 3 个矩形方块敷衍住宅插画！必须层叠精细透视体块、钴蓝/焦糖橙水彩渐变、栏杆玻璃反光与延伸工程铅笔透视线，达到画册插画级美感；
- 严禁任何 `http(s)://` 外链、严禁触碰任何既有仓库文件；
- 1440×900 与 390×844 均零横向溢出。

---

## 7. 轻量自检指令（≤ 30~60 秒）
1. 校验 `demos/hut-blueprint-home/index.html` 零 `http://` / `https://` 外链且 `<script>` 通过 `node --check`；
2. 确认 `git status --short` 仅含 `demos/hut-blueprint-home/index.html`。

---

## 8. 极简完工回执格式
- 在当前子分支提交单个清晰 commit（`feat(demo): add HUT architectural blueprint sketch landing page`）；
- 向 `ctrl-benjamin-demos` 回报 commit SHA、改动文件（仅 1 个）与轻量自检结果（3~4 行）。
