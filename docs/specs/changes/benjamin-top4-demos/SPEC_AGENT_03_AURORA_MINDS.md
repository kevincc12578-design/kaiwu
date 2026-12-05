# SPEC_AGENT_03 · AURORA — MINDS THAT MOVE ASCII 光谱极光官网（`demo-03-aurora-minds`）

> 适用分支：`demo-03-aurora-minds`（`codex / gpt-6.2-sol / max`）
> 参考源：`https://x.com/BenjaminUIX/status/2128866421946060836` 视频 3（`v3`）

---

## 1. 任务唯一目标
创建 100% 离线零外链单文件 `demos/aurora-minds-move/index.html`，像素级复刻 **AURORA — MINDS THAT MOVE** 创意科技官网——暗黑胶片颗粒侧颜光影轮廓、横贯天际的实时翻涌 **七彩光谱极光 + 动态 ASCII 字符矩阵（`e / + * 2 =`）**、极简科技排版、右下 3 层透视堆叠 `↳ Recent Work` 作品卡与底部悬浮导航胶囊。

---

## 2. 文件边界（白名单 / 黑名单）
- **必看原视频参考帧（动手前务必用 `read_file` 亲眼查看）**：
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\benjamin-top10\v3\frame_01.png`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\benjamin-top10\v3\frame_02.png`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\benjamin-top10\v3\frame_03.png`
- **独占白名单**：`demos/aurora-minds-move/index.html`
- **严禁触碰**：仓库内其余全部文件（0 字节不动）；严禁任何 `http(s)://` 外链。

---

## 3. 现状与渲染锚点
- 独立新增单页 Demo，零依赖构建；内建 `window.__DEMO_DEBUG__ = { ready, renderer, reducedMotion }`。
- 全屏深邃暗黑胶片美学 `#050507`，桌面 `1440×900` 完整一屏沉浸呈现。

---

## 4. 精确视觉、光学与交互契约（零省略）
1. **底层构图与暗黑网格**：
   - 全屏深黑 `#050507` + 6~8 条贯穿视口的极淡垂直细网格线（`rgba(255,255,255,0.045)`）+ 细腻暗房胶片颗粒感。
2. **核心视觉杀手锏 — 柔焦胶片侧颜剪影 + 动态七彩光谱极光 + 实时 ASCII 字符矩阵**：
   - **背景主画布（WebGL2 光谱极光 + 高分 Canvas 2D ASCII 字符叠加，或双层高效渲染）**：
     - **艺术侧颜轮廓剪影**：100% 离线程序化软光雕琢向右微仰的人类侧颜（额头、鼻梁、嘴唇、下颌与眼睑边缘柔和受极光冷紫/霓虹蓝/洋红边缘光照亮，主体融于深黑暗影，带柔焦胶片颗粒感，严格参照 `v3/frame_01` 与 `frame_03` 的优雅高级感，绝不画成生硬卡通线！）；
     - **横贯上空的七彩光谱极光带**：从左上掠过额头延伸至右中，采用流动态 FBM 光浪（白亮核 + 冰青 `#46d8ff` + 翠绿 `#50f0a8` + 暖琥珀红 `#ff4d2e` + 霓虹紫 `#b060ff` 多层棱镜色散光晕）；
     - **实时动态 ASCII 字符矩阵**：在极光光强超过阈值的网格单元内（行距/列距精致均匀，等宽字体 `ui-monospace, Consolas, monospace`），按局部亮度映射实时跳变绘制字符 ` `, `.`, `/`, `e`, `+`, `*`, `=`, `2`（高亮核心处呈亮白 `2` / `=` / `*` 并带微发光，边缘渐隐为淡彩 `e` / `/` / `+`，并随极光流动实时刷新！）；
     - **鼠标交互**：鼠标在屏幕移动时实时扰动极光流向与局部 ASCII 字符密度涟漪！
3. **顶栏与左侧 Hero 排版**：
   - 顶栏：左上极简字标 **`AURORA`**（宽字距白字），右上半透明暗玻璃胶囊 **`Sign up for beta`** + 纯白胶囊 **`Let's connect`**（均支持真实点击弹出极简暗黑联系/内测表单模态框）；
   - 左侧 Hero：
     - 双段胶囊标签：纯白小芯 **`Coming soon!`** + 暗透底 `Join waitlist`；
     - 两行大气现代科技无衬线/等宽感全大写标题（`clamp(48px, 6vw, 84px)`，舒展清晰）：
       - **`MINDS`**
       - **`THAT MOVE`**
     - 柔和灰副标：`Ideas. Innovation. Impact`；
     - 纯白胶囊主按钮 **`Explore now`**（点击平滑展开作品展示或切换焦点模式）。
4. **右下角 3 层透视堆叠作品卡 `↳ Recent Work`**：
   - 3 张大圆角卡片由后向前呈立体叠放（带渐隐透视缩放与底部深黑羽化阴影），底层标注 `↳ Recent Work`；
   - 最前方首张卡片以 100% 离线精细矢量/Canvas 绘制**现代极简白色混凝土建筑立面光影摄影感画面**（复刻 `v3/frame_01` 里的纯白极简建筑几何！），后面 2 张为不同风格的极简空间/流体作品预览；
   - **交互**：悬停卡叠时三张卡片轻柔扇形展开微抬，点击切换下一张置顶或打开全屏极简作品详情预览浮层！
5. **底部居中悬浮导航胶囊条**：
   - 圆润暗玻璃胶囊托盘内 4 枚按钮：**`Work`**（纯白高亮实心）| `Services` | `About` | `Insights`；
   - 点击任意一项平滑切换高亮并展现对应极简暗黑内容微面板（不遮挡核心 ASCII 极光视觉，再次点击或按 `Esc` 收起回到纯粹 Hero 舞台！）。
6. **降级与无障碍**：无 WebGL2 时由纯 Canvas 2D 无缝绘制全部极光+侧颜+ASCII 字符矩阵；`prefers-reduced-motion: reduce` 定格在精致代表帧。

---

## 5. 逐步施工步骤
1. 调用 `read_file` 观摩 `v3/frame_01.png`、`frame_02.png`、`frame_03.png`；
2. 编写完整单文件 `demos/aurora-minds-move/index.html`；
3. 执行第 7 节轻量自检并干净 commit。

---

## 6. 边界条件与严禁事项
- 严禁任何 `http(s)://` 外链、严禁触碰任何既有仓库文件；
- ASCII 极光字符必须清晰可辨且色彩通透发光，侧颜光影柔焦高级不突兀；
- 1440×900 与 390×844 均零横向溢出。

---

## 7. 轻量自检指令（≤ 30~60 秒）
1. 校验 `demos/aurora-minds-move/index.html` 零 `http://` / `https://` 外链且 `<script>` 通过 `node --check`；
2. 确认 `git status --short` 仅含 `demos/aurora-minds-move/index.html`。

---

## 8. 极简完工回执格式
- 在当前子分支提交单个清晰 commit（`feat(demo): add AURORA Minds That Move ASCII spectral hero page`）；
- 向 `ctrl-benjamin-demos` 回报 commit SHA、改动文件（仅 1 个）与轻量自检结果（3~4 行）。
