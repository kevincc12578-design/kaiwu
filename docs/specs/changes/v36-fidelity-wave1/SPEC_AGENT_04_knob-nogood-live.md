# SPEC_AGENT_04 · 三套外部 P0 标杆像素级复原（`KNOB`、`NoGood`、`Live Activities`）（`fid1-04-knob-nogood-live`）

## 1. 任务唯一目标
严格对照真实原官网截图、视频参考帧与原始 `template.html`，像素级回炉重做 3 套严重失真的外部标杆旗舰：
1. **`v34-knob-hardware`**（Work Louder `k.no.b.1`，原站 `https://worklouder.cc`）：恢复 **顶部悬垂倾斜 3D 铝壳机械键盘特写 + 左下舒展细衬线与亮柠檬绿胶囊按钮 `Order Today for $439 USD`**；
2. **`v34-nogood-brutal`**（Studio NoGood，原站 `https://www.nogood.studio/`）：恢复 **通栏黑边酸绿网格、舒展清晰不挤压的大标题排版、紧凑红卡 `NOGOOD VOL. 1` 与纯净单行顶栏**；
3. **`v34-live-activities`**（OLED 灵动微件墙）：恢复 **15 枚 OLED 纯黑发光灵动微件紧凑 3×5 网格铺满首屏** 的高级密度与发光质感！

## 2. 文件边界
- **必读真源（必须完整阅读！）**：
  - `docs/specs/changes/v36-fidelity-wave1/SPEC_00_MASTER_CONTRACT.md`
  - `apps/workbench/templates/v34/v34-knob-hardware/template.html` + `contract.json` + `D:\gemini库\开物v3.3\cases\knob_hardware_web\frames\ref_knob_desktop.png`
  - `apps/workbench/templates/v34/v34-nogood-brutal/template.html` + `contract.json` + `D:\gemini库\开物v3.3\cases\nogood_brutal_web\frames\ref_nogood_desktop.png`
  - `apps/workbench/templates/v34/v34-live-activities/template.html` + `contract.json` + `D:\gemini库\开物v3.3\cases\live_activities_wall_video\frames\seg_01.png`
  - 现有组件源码：`packages/registry/src/components/{knob-hardware-showcase,nogood-brutal-site,live-activities-wall}/**`
- **独占白名单**：
  - `packages/registry/src/components/knob-hardware-showcase/**`
  - `packages/registry/src/components/nogood-brutal-site/**`
  - `packages/registry/src/components/live-activities-wall/**`
  - `apps/workbench/templates/v34/v34-knob-hardware/contract.json`
  - `apps/workbench/templates/v34/v34-nogood-brutal/contract.json`
  - `apps/workbench/templates/v34/v34-live-activities/contract.json`
- **严禁触碰黑名单**：
  - 任何 `template.html`、`witness.json`、其他组件、`packages/registry/src/runtime.ts`、`apps/workbench/src/**`、`rust/**`。

## 3. 逐套像素级强制复原要求（零妥协）

### 3.1 `v34-knob-hardware`（`@kaiwu/knob-hardware-showcase`，`14/14`！）
- 严格还原 `ref_knob_desktop.png` 与 `template.html` 的标志性工业硬件发布站神韵：
  - 纯黑/深炭黑主背景（`#070708`，非透明 `body`！显式给根容器与 `body` 设定深黑背景防止漏底）；
  - 顶部极简导航：左 `KNOB by work louder`，中 `Keyboard  Numpad  Keysets [NEW]  Lightswitch`，右简洁邮箱输入 + `Get Updates` 胶囊（**彻底移除硬塞入顶栏的色板圆点与 `Showcase/Specs/Compact` 灰条**！色板/明暗/布局仍 100% 由 props 受控）；
  - Hero 舞台：
    - **主角视觉中心**：精雕细琢的 **略微倾斜（约 `-8deg`~`-12deg`）悬浮工业阳极氧化铝机械键盘**（深邃环境阴影 + 厚重金属倒角侧壁 + 左侧 3 枚深砖红键帽 `ESC/TAB/FN` + 暖灰凹面键帽阵 + 标志性发光琥珀长条屏 `MODE: KEYBOARD / LUX 78% / KEY: READY / 124 BPM` + 右下双滚花金属物理旋钮，**无外围多余网格边框盒！**），按键点击与旋钮旋转实时驱动屏幕读数；
    - **左下排版区**：舒展清雅的细体衬线大标题 `The low-profile mechanical keyboard of your dreams.`（严格保持合理字距与行高，绝不挤压成大黑坨！）+ 简洁说明 + **高饱和亮柠檬绿胶囊按钮 `Order Today for $439 USD`**（深黑字对比度 ≥ 12:1！）+ `In stock, ships in 1-3 business days`；
  - 下方横线分隔 `Engineered Modules & Tactile Details` + 右侧简洁筛选胶囊（`All / Switches / Controls / Keycaps`）与 4 列硬件规格卡，保持 18 EU 全挂载与 14/14 门禁全过！

### 3.2 `v34-nogood-brutal`（`@kaiwu/nogood-brutal-site`，`14/14`！）
- 严格还原 `ref_nogood_desktop.png` 与 `template.html` 的新粗野瑞士网格美学：
  - **通栏零多余外边距**：页面紧贴视口边缘铺满酸性绿 `#C7F544` + 锐利 `1px` 纯黑分割线（消除当前版本上下左右多出的臃肿留白框！）；
  - 顶部单行极简导航：极细黑底跑马灯条 + 一行黑框顶栏（黑底白字 `NOGOOD` + `Work` / `Sketchbook` / `Shop` / `About` / `Now` + `NOGOOD RADIO` + `CART €0.00`），**彻底移除硬塞入顶栏的色板方块与 `Bento/Manifesto/Compact` 按钮**（props 仍 100% 受控！）；
  - 中央 3 列锐利黑线网格：
    - 左列：精致插画视窗（浅灰底 + 高精度复古面罩角色矢量插画 + 底部 `CHANNEL: STANDBY / PLAY STREAM`）；
    - 中列：**舒展清晰、字距正常、高可读性的现代无衬线粗标题**（`Illustration inspired by retro tech and fuelled by open web counterculture.` —— **严禁使用过度压缩挤成一团黑块的窄字体！**）+ 底部简洁作者介绍；
    - 右列：上 `NOW` 简注 + 中紧凑鲜红书卡（红底白字高对比度 `#c4281b` + `MONOGRAPH / NOGOOD VOL. 1` + 右下 `+ €70` 按钮）+ 下 `SYSTEM LOG` 筛选与 4 行紧凑明细表；
  - 保持 18 EU 全挂载与 14/14 门禁全过！

### 3.3 `v34-live-activities`（`@kaiwu/live-activities-wall`，`14/14`！）
- 严格还原 `apps/workbench/templates/v34/v34-live-activities/template.html` 与 `live_activities_wall_video/frames/seg_01.png` 的震撼 OLED 灵动岛墙：
  - 纯黑深邃 OLED 背景（`#070709`，绝不透白！）；
  - **顶部单行极简悬浮胶囊导航条**：左 `Live Activities`（小字 `OLED REAL-TIME WIDGET WALL · 15 LIVE CONTROLS`），中 `All 15 / Media & Comms / Delivery & Travel / Health & Env`，右 `Depth Focus / ● Live 60fps / Slow Mo 1.0x / Specs`（**彻底移除多余的下拉色板框、Dark 按钮和 Wall/Focus/Compact 切换条**！props 仍 100% 响应工作台右侧面板！）；
  - **15 枚纯黑圆角发光 OLED 灵动微件直接以 3 列紧凑高密度卡片网格呈现（5 行 × 3 列，无臃肿的大号分组标题墙，首屏 1440×900 可一眼看到 12~15 枚精致灵动微件！）**：
    - 精雕每一枚微件的 OLED 发光细节：粉紫渐变专辑封面的 `Now Playing` + 粉色动态波形、琥珀色 4 节点配送进度条 `Order #2817 Being prepared`、圆形发光进度环 `Pasta 7:36`、红蓝比分的 `LIVE Harbor 2 - 1 Ridge`、紫色柔和呼吸同心圆 `Breathe out`、蓝色弧线航迹 `Flight 482 LIS → NRT`、荧光绿柱状图 `Outdoor run 4.16 km`、蓝色雷达柱状图 `Rain in 13 min`、紫色配送轨 `Package 3 stops away`、橙色头像通话波形 `Lena`、亮红声波条、亮绿 `74%` 电量、彩色数据仪表胶囊等；
  - 保持单 `rAF` 共享时钟（`reducedMotion` 时严格停绘零帧请求）、绝不启用 `kit` 域、18 EU 全挂载与 14/14 门禁全过！

## 4. 兼容性与验收约束
- 保持 3 枚组件既有 ID（`@kaiwu/knob-hardware-showcase`, `@kaiwu/nogood-brutal-site`, `@kaiwu/live-activities-wall`）与导出符号名不变，绝不触碰 `runtime.ts`。
- 同步核对对应 `contract.json` 的 `replayPlan` 选择器与语义 100/100（零裸名、严格 L0-L5）。
- 三断点 `1440/768/390` 零横向溢出、WCAG AA 对比度全部达标、严禁外部 URL。

## 5. 逐步施工步骤
1. 完整阅读 3 份 `template.html`、`contract.json` 与现有组件源码。
2. 逐套像素级回炉重构 `knob-hardware-showcase`、`nogood-brutal-site`、`live-activities-wall` 及必要 `replayPlan`。
3. 运行轻量自检验证 `@kaiwu/registry` typecheck 与 3 份契约严格语义 100/100。

## 6. 边界条件与严禁事项（Don'ts）
- 严禁修改任何 `template.html`、`witness.json` 或非白名单文件。
- `live-activities-wall` 严禁启用 `kit` 域，且 `reducedMotion` 时必须完全停止 `requestAnimationFrame`。

## 7. 轻量自检指令（≤ 60 秒）
```powershell
pnpm --filter @kaiwu/registry typecheck
pnpm exec tsx --input-type=module -e "import { readFileSync } from 'node:fs'; import { auditContractSemantics } from './packages/core-contracts/src/semantics.ts'; for (const id of ['v34-knob-hardware','v34-nogood-brutal','v34-live-activities']) { const c = JSON.parse(readFileSync('apps/workbench/templates/v34/'+id+'/contract.json','utf8')); const r = auditContractSemantics(c, { strict: true }); console.log(id, r.score, r.ok); if (!r.ok || r.score !== 100) process.exit(1); }"
```
两条命令真实退出码均必须为 `0`。

## 8. 极简完工回执格式
白名单改动干净 `git commit` 后发送 `worker_done`（3~5 行中文摘要：提交 SHA、变更文件数、3 套旗舰视觉复原要点及自检结论）。
