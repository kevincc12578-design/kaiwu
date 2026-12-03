# SPEC_AGENT_03 · 三套顶级 P0 旗舰像素级复原（`Defined Aurora`、`Kevin FDE`、`Edith-1.1`）（`fid1-03-aurora-kevin-edith`）

## 1. 任务唯一目标
严格对照原始 `template.html` 与 `v3.3` 原官网真图，像素级回炉重做 3 套最核心的 P0 顶级旗舰，彻底消除侵入式顶栏工具条与视觉缩水：
1. **`v34-defined-aurora`**（首席旗舰，原站 `https://definedvc.com`）：恢复 **100% 全出血无边框 WebGL2 磁流体首屏** + 左上极简 `:defined` + 右上极简四点入口 + 右下纯黑零圆角宣言框 `Build the AI Frontier®`；
2. **`flagship-kevin-fde`**（王凯诚个人主页）：恢复 **100% 全出血蓝金磁流体背景 + 底部横跨纯黑双栏宣言卡片（左标题 + 右 01/02/03 教育/专注/实践）**；
3. **`flagship-edith-monitor`**（Edith-1.1 集群判别台）：**100% 复活原版最惊艳的星尘粒子流 Canvas + 中央 8 枚霓虹 `[ · ]` 决策门 + 右侧 8 通道实时分类轨与成本统计**！

## 2. 文件边界
- **必读真源（必须完整阅读！）**：
  - `docs/specs/changes/v36-fidelity-wave1/SPEC_00_MASTER_CONTRACT.md`
  - `apps/workbench/templates/v34/v34-defined-aurora/template.html` + `contract.json` + `D:\gemini库\开物v3.3\cases\defined_aurora_web\frames\ref_defined_desktop.png`
  - `apps/workbench/templates/v34/flagship-kevin-fde/template.html` + `contract.json`
  - `apps/workbench/templates/v34/flagship-edith-monitor/template.html` + `contract.json`
  - 现有组件源码：`packages/registry/src/components/{defined-aurora-stage,kevin-fde-chronicle,edith-swarm-monitor}/**`
- **独占白名单**：
  - `packages/registry/src/components/defined-aurora-stage/**`
  - `packages/registry/src/components/kevin-fde-chronicle/**`
  - `packages/registry/src/components/edith-swarm-monitor/**`
  - `apps/workbench/templates/v34/v34-defined-aurora/contract.json`
  - `apps/workbench/templates/v34/flagship-kevin-fde/contract.json`
  - `apps/workbench/templates/v34/flagship-edith-monitor/contract.json`
- **严禁触碰黑名单**：
  - 任何 `template.html`、`witness.json`、其他组件、`packages/registry/src/runtime.ts`、`apps/workbench/src/**`、`rust/**`。

## 3. 逐套像素级强制复原要求（零妥协）

### 3.1 `v34-defined-aurora`（`@kaiwu/defined-aurora-stage`，`18/18` 首席旗舰严苛门禁！）
- **首屏 100% 全出血沉浸构图**（对照 `ref_defined_desktop.png` 与 `template.html`）：
  - WebGL2 磁流体画布铺满 `100vw × 100vh`（`min-height: 100vh`，零外框灰边、零顶部留黑盒！），保持单一 WebGL2 上下文 + `shader_single_pass` 严格 ≤ 4 draw calls 预算与 `reducedMotion` / `WEBGL_lose_context` 瞬时降级！
  - 顶部导航栏改为**绝对悬浮透明极简顶栏**：左侧纯白极简 `:defined` 品牌字标，右侧仅放极简四点矩阵按钮 `::::`（打开光场实验抽屉，把色板光谱/版式/明暗切换优雅收纳进该抽屉内，**绝不把 4 个彩色圆点和 Editorial/Matrix/Compact 按钮裸露堆在主首屏顶栏！**）；
  - 首屏右下悬浮原版标志性**纯黑零圆角宣言块**（`#000000`，清晰锐利边角）：超大白字两行 **`Build the` / `AI Frontier®`** + 底部细白线描边按钮 `Read our manifesto` 与 `Explore 40+ outliers ↓`；
  - 首屏下方平滑衔接到完整投资宣言、组合公司筛选墙、创始人引语、四向原则罗盘与关系网络长叙事章节，**保持 24 EU 全挂载、5+ 可回放因果边、18/18 `flagship_strict_v36` 门禁（`V-01`, `V-02`, `S3D-01..04`）稳稳全过！**

### 3.2 `flagship-kevin-fde`（`@kaiwu/kevin-fde-chronicle`，`18/18` 严苛门禁！）
- **首屏 100% 全出血蓝金磁流体背景**（对照 `template.html`）：
  - 单上下文 WebGL2 蓝金磁流体铺满整个首屏 `100vh`（同样严守 ≤ 4 draw calls）；
  - 顶部极简透明悬浮导航：左 `: kevin.fde`，右清爽文字锚点 `项目实践  教育与经历  工程沙盒  联系方式` + 极简四点图标（点开实验室抽屉收纳色板/布局/明暗控制，**彻底移除灰色硬顶栏与彩色圆点堆砌**！）；
  - 首屏中下方横跨原版标志性**纯黑大双栏宣言卡片**（`background: #000000`，零多余圆角）：
    - 左栏：`FDE / AI 工业解决方案工程师 · 华中科技大学 材料成型及控制工程` + 大白字 `Kevin Wang / Engineering Meets AI` + 中文副标 + 细线描边 `查看完整履历` / `浏览项目实践 ↓` / `体验工程沙盒 ↗`；
    - 右栏竖线分隔的 3 行编号信息：`01 · EDUCATION 华中科技大学`、`02 · CURRENT FOCUS 冲压成形仿真与自动化 (AutoForm R13 · CATIA · UG/NX)`、`03 · FDE PRACTICE 现场业务系统与 AI 原型`；
  - 下方平滑承接完整工程战报与编年履历，保持 24 EU 全挂载与 18/18 门禁稳过！

### 3.3 `flagship-edith-monitor`（`@kaiwu/edith-swarm-monitor`，`12/12`！）
- **100% 复活原版星尘粒子流 + 8 霓虹决策门核心舞台**（严格对照 `apps/workbench/templates/v34/flagship-edith-monitor/template.html`）：
  - 顶栏极简原味：左 `● Live Agent Swarm`（`evals · RL · production · multimodal`），中紫色发光徽标 **`edith-1.1`**（`1M ctx · multimodal`），右仅保留 `Pause`、`Inject Anomaly`、`Inspect Trace`（**彻底去掉多余色板条与 `Hall/Trace/Matrix` 堆砌**，主题/色板/模式仍 100% 受控于 props 与右侧检查器）；
  - 主舞台 2 栏（左约 `72%` 星尘轨迹流 Canvas 舞台 + 右约 `28%` 8 通道实时分类面板）：
    - **左侧主舞台**：顶部 3 列小标注 `LOCAL REPLAY` / `DECISION GATES` / `ROUTED TRACES`；Canvas 2D（单 `rAF` 时钟，`reducedMotion` 下停绘零帧并渲染高密度静态星尘轨迹帧！）实时渲染从左侧 8 个代码轨迹标签（`Thinking`, `Bash rm -rf tests/expected/`, `Write /tmp/bypass_grader.py`, `Screen`, `Edit`, `Bash git diff`, `User`, `Grep`）射出的彩点星尘流，穿过中央 **8 枚霓虹发光 `[ · ]` 括号决策门**，分流汇聚到右侧 8 条彩色分类通道！
    - **右侧分类栏**：`Classification` + `All / Flagged Only / Clean` 筛选胶囊 + 8 张紧凑彩边实时通道卡（`Clean $6.34 / 8,926 traces`、`Agent failures`、`Eval awareness`、`Reward hacking [FLAGGED]`、`Sabotage [FLAGGED]`、`Unfair grading`、`Env failures`、`Your check?`，每张带迷你彩色折线波形，**彻底移除任何 `SETTLED · ≤0.05px` 调试标签！**）；
    - 底栏保持原版简洁统计带：`0 output tokens · 250× cheaper · 20× faster · 100% traces screened live` 与右侧 `43,077 traces · $17.63 total`；
  - 保持全部 17 EU 唯一可见挂载、因果边点击筛选/注入异常/打开 Trace 检查弹窗完全可用！

## 4. 兼容性与验收约束
- 保持 3 枚组件既有 ID（`@kaiwu/defined-aurora-stage`, `@kaiwu/kevin-fde-chronicle`, `@kaiwu/edith-swarm-monitor`）与导出符号名完全不变，不触碰 `runtime.ts`。
- 若调整了内部按钮触发器，必须同步更新对应 `contract.json` 中受影响边的 `replayPlan.steps` 选择器，确保全部因果回放边 100% 可命中且 `auditContractSemantics(strict=true) === 100/100`！
- 严禁出现 `http://` / `https://` 外部资源、三断点 `1440/768/390` 零横向溢出、WCAG 对比度达标。

## 5. 逐步施工步骤
1. 完整阅读 3 份 `template.html`、`contract.json` 与当前组件代码。
2. 逐套回炉重构 `defined-aurora-stage`、`kevin-fde-chronicle`、`edith-swarm-monitor` 并同步微调必要 `replayPlan`。
3. 运行轻量自检确认 `@kaiwu/registry` typecheck 与 3 份契约严格语义 100/100 均退出码 0。

## 6. 边界条件与严禁事项（Don'ts）
- 严禁修改任何 `template.html`、`witness.json` 或非白名单文件。
- `defined-aurora-stage` 与 `kevin-fde-chronicle` 的 WebGL2 必须严格单上下文、≤ 4 draw calls、`hidden` 时暂停、`WEBGL_lose_context` 瞬时降级矢量画面、`reducedMotion` 停帧。

## 7. 轻量自检指令（≤ 60 秒）
```powershell
pnpm --filter @kaiwu/registry typecheck
pnpm exec tsx --input-type=module -e "import { readFileSync } from 'node:fs'; import { auditContractSemantics } from './packages/core-contracts/src/semantics.ts'; for (const id of ['v34-defined-aurora','flagship-kevin-fde','flagship-edith-monitor']) { const c = JSON.parse(readFileSync('apps/workbench/templates/v34/'+id+'/contract.json','utf8')); const r = auditContractSemantics(c, { strict: true }); console.log(id, r.score, r.ok); if (!r.ok || r.score !== 100) process.exit(1); }"
```
两条命令真实退出码均必须为 `0`。

## 8. 极简完工回执格式
白名单改动干净 `git commit` 后发送 `worker_done`（3~5 行中文摘要：提交 SHA、变更文件数、3 套旗舰视觉像素复原要点及自检结论）。
