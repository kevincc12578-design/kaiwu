# SPEC_AGENT_02 · Code XR (`v34-code-xr`) 1:1 像素级神还原重做（`fid1-02-codexr-rebirth`）

## 1. 任务唯一目标
将用户重点点名的 **`v34-code-xr`（Code XR 折光玻璃工作台，原站 `https://codexrui.com` Glassy Dashboard v24）** 从当前失真的塑料土褐壳彻底回炉重做，1:1 像素级还原原始 `apps/workbench/templates/v34/v34-code-xr/template.html` 与 `D:\gemini库\开物v3.3\cases\code_xr_uiux\frames\seg_01..06.png` 的惊艳通透毛玻璃视觉灵魂，同时 100% 保持 41 EU 语义 100/100、三断点零溢出与全部因果交互！

## 2. 文件边界
- **必读视觉与代码真源（必须逐行对照！）**：
  - `docs/specs/changes/v36-fidelity-wave1/SPEC_00_MASTER_CONTRACT.md`
  - **第一像素真源**：`apps/workbench/templates/v34/v34-code-xr/template.html`（完整阅读其 HTML 结构、全部 CSS 光学毛玻璃样式、渐变暖阳窗帘背景、悬浮窄侧栏、热珊瑚红主卡与红 KPI 卡、人像 SVG、火花折线与数据分析页！）
  - **原始设计帧**：`D:\gemini库\开物v3.3\cases\code_xr_uiux\frames\seg_02_aperture_1.44s.png`、`seg_04_dashboard_2.78s.png`、`seg_06_analytics_5.62s.png`
  - 当前失真组件：`packages/registry/src/components/code-xr-workspace/**`
  - 当前契约：`apps/workbench/templates/v34/v34-code-xr/contract.json`
- **独占白名单**：
  - `packages/registry/src/components/code-xr-workspace/**`
  - `apps/workbench/templates/v34/v34-code-xr/contract.json`（仅在交互选择器/节点映射需要同步时最小更新，保持 41 EU、20 token、5+ 可回放边、语义 100/100）
- **严禁触碰黑名单**：
  - `apps/workbench/templates/v34/v34-code-xr/template.html`（0 字节红线！）
  - `apps/workbench/templates/v34/v34-code-xr/witness.json`（由 QA 统一重签）
  - 其他任何组件或 `packages/registry/src/runtime.ts`、`apps/workbench/src/**`、`rust/**`。

## 3. 精准像素级失真诊断与强制复原清单（逐条验收，漏 1 条即 QA `REJECT`！）
对比 `orig-v34-code-xr.png` / `seg_04_dashboard_2.78s.png` vs 当前失真版，必须逐项 100% 复活：
1. **暖阳室内建筑景深背景 + 真正高透暖铜金毛玻璃主窗**：
   - 背景绝不是死板平涂棕灰色！必须用多层柔和径向/线性 CSS 光学渐变 + 窗帘百叶光柱（左侧深暖褐木墙阴影、中央柔和漫反射暖金光、右侧窗帘暖白透光竖纹，100% 离线零外链）还原 `orig-v34-code-xr.png` 的真实室内氛围；
   - 主面板使用高透暖铜金玻璃（如 `background: linear-gradient(135deg, rgba(168,128,108,0.52), rgba(214,186,168,0.44) 55%, rgba(196,158,138,0.48))` + `backdrop-filter: blur(28px) saturate(135%)` + `border: 1px solid rgba(255,244,234,0.42)` + 细腻内高光与圆角 `28px`），确保肉眼清晰透出背后光影层次！
2. **默认悬浮极简窄图标栏（可点击顶部 `>` 圆形按钮展开为宽栏！）**：
   - 初始默认态必须还原 `orig-v34-code-xr.png` 的 **独立悬浮窄图标侧栏（约 `64px` 宽，独立圆角 `22px` 暖铜玻璃）**：顶部白色品牌方徽 + 右边缘圆形展开键 `>` + 标志性**炫彩蓝紫全息光球搜索键**（点击唤起全局搜索弹窗）+ 白色圆形/药丸选中态导航图标（总览/数据分析/团队/日程/媒体/收件箱带红点 3/动态/设置/通知红点 2/底部精致人像头像）；
   - 点击展开键后平滑展开为 `220px` 宽栏（对应 `seg_04_dashboard_2.78s.png`）。
3. **彻底清除侵入式顶栏切换条**：
   - 主画布顶栏只保留原版清爽结构：左侧 **`下午好，Code XR`** + 副标题 `2026年11月9日 星期一 · 7 项待办需要关注`，右侧仅留 **`动态日志`**（半透明奶油磨砂胶囊）+ **`+ 邀请成员`**（纯黑胶囊 `#161412`）！
   - **严禁**在顶栏硬塞「色板三圆点」和「工作室 / 专注 / 紧凑」硬边框条！`theme` / `palette` / `layout` 依然 100% 通过组件 props 与 `SET_PARAMS` 实时受控生效（支持 3 套色板 + 浅/深双模 + 3 种布局模式）。
4. **热珊瑚红冲刺大主卡（`团队本周状态 势如破竹`）**：
   - 还原高饱和暖珊瑚红渐变玻璃卡（`linear-gradient(135deg, #ea6a54 0%, #d84a36 58%, #c53b29 100%)`），左上玻璃胶囊 `● 第 24 期冲刺 | 4 位成员在线`、超大白字两行标题 **`团队本周状态` / `势如破竹`**、说明 `本期冲刺已交付 68%，另有 3 个发布版本蓄势待发。`、3 列指标 `12 进行中项目 | 7 今日到期 | 98% 准时交付`、底栏白底黑字胶囊 `查看冲刺 ↗` + 半透明描边胶囊 `+ 添加成员`；
   - 右侧环形进度环（`68% 已交付`）外圈必须环绕 **5 枚精致离线矢量肖像头像**（带柔和光影肤色、发丝、衣领的精细卡通/拟真头像 SVG，严禁退化成单字纯色圆圈“林/朴/陆/森”！）。
5. **右侧毛玻璃周历卡（`09 星期一`）**：
   - 柔和乳白半透明毛玻璃圆角卡（`rgba(252,245,240,0.72)`），大号珊瑚红 **`09`** + `星期一 / 2026年11月 · 2 项日程` + 右上日历小图标；
   - 一周 7 天横排（周一 `9` 激活热珊瑚红圆角竖胶囊），下方两条圆角磨砂日程卡：`09:30 管理层周同步会 · 极光会议室 [即将开始]`、`12:45 创意突破头脑风暴 · 设计实验室`。
6. **4 张大字 KPI 折光卡 + 2×3 六枚大呼吸感快捷卡（1440×900 一屏完美收束！）**：
   - 4 张等宽 KPI 卡：**严禁渲染任何 `SETTLED · ≤0.05px` 调试字样**（传 `showStatusBadge={false}` 或直接用干净滚轮数字）！
     - 卡 1（乳白玻璃）：图标圆徽 + 右上绿色涨势胶囊 `↑ 12%` + 超大粗黑字 **`128`** + `活跃成员 / 当前 24 人在线` + 右下精致上升折线火花图；
     - 卡 2（乳白玻璃）：`↑ 8%` + **`49`** + `跟进中商机 / 管线总额 $4.8M` + 上升折线火花图；
     - **卡 3（标志性热珊瑚红高亮卡！`linear-gradient(135deg, #de533d, #c63b29)`，白字高对比度 >= 5.5:1！）**：白底红字 `↓ 5%` + 超大纯白粗字 **`$42,500`** + `本月营收 / 上月营收 $44.7K` + 右下纯白折线火花图；
     - 卡 4（乳白玻璃）：`↑ 0.4%` + **`99.96%`** + `系统可用性 / 近 30 天 · 全绿运行` + 上升折线火花图；
   - 底部紧跟原版 **2×3 六枚大呼吸感磨砂快捷操作卡**（`审核创意请求`、`团队薪资结算`、`发布新公告`、`处理支持工单`、`下载营收报表`、`立即备份`），首页 1440×900 一屏精致饱满，**绝不把第二屏的营收柱状图和饼图硬塞到总览首屏把页面挤爆**！
   - 点击左侧导航「数据分析」时，平滑切换到完整数据分析视图（还原 `seg_06_analytics_5.62s.png`：顶部 4 KPI 卡 + 下方营收利润/成本柱状图与渠道分布环形图，并保持全部 41 个 `data-eu-id` 锚点可检索/按契约正确挂载！**注意**：校验 `contract.json` 中 `rendered: true` 的全部 41 个 EU 在默认首屏必须均有唯一 DOM 挂载，因此营收分析区若在契约中为 `rendered: true` 可自然排在首屏下方第二折页（滚动可见，不挤压首屏 900px 呼吸感，或同步对齐 `orig-v34-code-xr.png` 的 900px 首屏比例把第二折页放在首屏下方平滑滚动区！），严禁让任何 `rendered: true` EU 丢失挂载导致 `UI-04` 报错！）。

## 4. 关键契约与兼容性硬约束
- 保持 `packages/registry/src/components/code-xr-workspace/manifest.ts` 的组件 ID `@kaiwu/code-xr-workspace` 与既有对外导出符号（`CodeXrWorkspace`、`CODE_XR_STYLES_CSS` 等）名称完全一致，避免破坏 `packages/registry/src/runtime.ts`。
- 浅/深双模与 3 套色板下所有文字均满足 WCAG AA（正常字 ≥ 4.5:1，大字 ≥ 3.0:1）；特别校验热珊瑚红主卡与红 KPI 卡（深红渐变底色如 `#bf3422`~`#c83a28` 配纯白字 `#ffffff` 确保对比度 ≥ 4.8:1 稳过 `V-02`！）。
- `1440×900`、`768×1024`、`390×844` 三断点零横向溢出（`scrollWidth <= innerWidth`）。

## 5. 逐步施工步骤
1. 完整阅读 `apps/workbench/templates/v34/v34-code-xr/template.html`、`contract.json` 及现有 `packages/registry/src/components/code-xr-workspace/**`。
2. 逐项重构 `code-xr-workspace` 的 `styles.ts`、`code-xr-theme.ts`、`code-xr-data.ts`、`index.tsx`（含 5 枚精细 SVG 人像、室内窗帘光学渐变背景、高透毛玻璃主窗、窄/宽切换侧栏、热珊瑚红 KPI 卡、火花折线图）。
3. 核实 `contract.json` 所有 `rendered: true` EU 唯一挂载、全部因果 `replayPlan` 可触发、语义 100/100。
4. 执行轻量自检（typecheck + 语义 100/100 审计）。

## 6. 边界条件与严禁事项（Don'ts）
- 严禁修改 `v34-code-xr/template.html`、`witness.json` 或任何非白名单文件。
- 严禁使用任何 `http://` / `https://` 外部资源。
- 严禁在页面保留 `SETTLED · ≤0.05px` 或任何调试文案。

## 7. 轻量自检指令（≤ 60 秒）
```powershell
pnpm --filter @kaiwu/registry typecheck
pnpm exec tsx -e "import { readFileSync } from 'node:fs'; import { auditContractSemantics } from './packages/core-contracts/src/semantics.ts'; const c = JSON.parse(readFileSync('apps/workbench/templates/v34/v34-code-xr/contract.json','utf8')); const r = auditContractSemantics(c, { strict: true }); console.log(r); if (!r.ok || r.score !== 100) process.exit(1);"
```
两条命令真实退出码均必须为 `0`。

## 8. 极简完工回执格式
白名单改动干净 `git commit` 后发送 `worker_done`（3~5 行中文摘要：提交 SHA、变更文件数、对比原版 `Code XR` 的 6 项核心视觉还原要点及自检结论）。
