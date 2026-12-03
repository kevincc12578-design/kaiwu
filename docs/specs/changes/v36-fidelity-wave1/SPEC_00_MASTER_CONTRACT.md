# SPEC_00 · 开物 v3.6 高保真视觉复原 Wave 1 总契约（`v36-fidelity-wave1`）

- **Status**: `Done`（终局验收 `ALL PASS` · QA HEAD `d0f985b` · 已合入 `main`）
- **Completed At**: `2026-12-03`（`fid1-01=fa48ea4`, `fid1-04=91ce6aa`, `fid1-03=87fe6b2`, `fid1-02=68f5a0a`, 重签与目录同步 `d0f985b`）
- **Owner**: Orca Master（架构总设计师 & 扁平直管调度汇报官）
- **Version Baseline**: `3.6.0-phase3`（保持 20 处 TS/Skill/Rust 版本标记一致）
- **Execution Architecture**: **扁平满编 5 分支（4 路互斥施工 + 1 路专职批评与肉眼审图验收官 `qa-v36-fidelity-wave1` 做完就验）**。

---

## 1. 核心目标与绝对红线

### 1.1 Wave 1 四路核心修复任务
1. **分支 01 (`fid1-01-workbench-theme-fix`)**：
   - **彻底根治工作台默认强漂白 Bug**：将工作台外壳明/暗状态与预览画布主题彻底解耦；打开或切换任意项目时，**100% 默认尊重每个项目契约自身的原生主题（绝不自动下发 `theme: 'light'` 强覆写！）**；仅当用户在预览画布显式切换或右侧属性检查器切换 `theme` 参数时才变更预览主题。
   - **彻底消灭业务卡片中的开发调试徽章污染**：将 `packages/registry/src/components/exact-glyph-reel/index.tsx` 中 `SETTLED · ≤0.05px` 状态徽章改为默认隐藏（仅当显式传 `showStatusBadge={true}` 时显示），保留精确数字滚轮零畸变物理引擎！
2. **分支 02 (`fid1-02-codexr-rebirth`) — 用户点名头号必做**：
   - 严格以 `apps/workbench/templates/v34/v34-code-xr/template.html` 与 `D:\gemini库\开物v3.3\cases\code_xr_uiux\frames\seg_01..06.png`（原站 `https://codexrui.com` Glassy Dashboard v24）为像素级真源，**100% 复活原版 `Code XR` 暖阳室内背景 + 通透暖铜金毛玻璃主窗 + 悬浮极简窄图标栏 + 炫彩全息搜索球 + 热珊瑚红大卡 `团队本周状态 势如破竹` + 5 枚精致人物头像环绕 `68% 已交付` + 4 张大字 KPI 卡（第 3 张 `$42,500 本月营收` 必为热珊瑚红高亮卡 + 折线火花图，零 `SETTLED` 调试标）+ 2×3 六枚大呼吸感快捷卡 + 切换「数据分析」呈现完整营收柱状图与饼图**！
3. **分支 03 (`fid1-03-aurora-kevin-edith`)**：
   - 1:1 像素级回炉 3 套重度 P0 顶级旗舰：
     - **`v34-defined-aurora`**（`https://definedvc.com` + `ref_defined_desktop.png` + `template.html`）：恢复 **100% 全出血无边框磁流体首屏** + 左上极简浮动 `:defined` + 右上四点入口 + 右下纯黑零圆角宣言框 `Build the AI Frontier®`；**剥离顶部硬边框 9 按钮工具条**！
     - **`flagship-kevin-fde`**（`template.html`）：恢复 **100% 全出血蓝金磁流体背景 + 底部横跨纯黑双栏宣言卡片（左标题 + 右 01/02/03 教育/专注/实践）**；**剥离侵入式顶部灰条**！
     - **`flagship-edith-monitor`**（`template.html`）：**100% 复活原版星尘粒子流 Canvas + 中央 8 枚霓虹 `[ · ]` 决策门 + 右侧 8 通道实时分类轨与成本统计**，彻底替换掉退化的黑底表格！
4. **分支 04 (`fid1-04-knob-nogood-live`)**：
   - 1:1 像素级回炉 3 套重度 P0 外部标杆旗舰：
     - **`v34-knob-hardware`**（`https://worklouder.cc` + `ref_knob_desktop.png` + `template.html`）：恢复 **顶部悬垂倾斜 3D 磨砂铝壳键盘特写（砖红 ESC/TAB/FN + 发光琥珀屏 + 双金属旋钮）+ 左下舒展细衬线 `The low-profile mechanical keyboard of your dreams.` + 亮柠檬绿胶囊 `Order Today for $439 USD`**！
     - **`v34-nogood-brutal`**（`https://www.nogood.studio/` + `ref_nogood_desktop.png` + `template.html`）：恢复通栏黑边酸绿网格、舒展清晰无挤压的标题排版与紧凑红卡 `NOGOOD VOL. 1`，清理顶栏塞入的多余按钮！
     - **`v34-live-activities`**（`live_activities_wall_video/frames/seg_01..04.png` + `template.html`）：恢复 **15 枚 OLED 纯黑发光灵动微件紧凑网格铺满首屏** 的高级密度与发光质感，彻底去掉厚重 3 竖列分组标题墙！

### 1.2 绝对红线（违者由专职 QA 直接 `REJECT`）
1. **全仓 32 份历史 `apps/workbench/templates/v34/*/template.html` 零字节不可修改**！
2. **禁止强塞侵入式工具条破坏原站构图**：所有色板（`palette`）、明暗（`theme`）、布局（`layout`）参数必须依然通过组件 props 100% 响应工作台右侧属性面板与 `SET_PARAMS` 实时联动（保证因果回放边与多色板/双主题/多布局门禁依然 100% 通过！），**严禁把丑陋的多按钮色板/布局切换条硬塞在原版极简页面的主视觉顶部破坏构图**（如确有因果边需要页面内交互触发，优先复用原版自带的交互入口或极简不侵入的悬浮抽屉/原有菜单按钮，并同步维护对应 `contract.json` 的 `replayPlan` 选择器与语义 100/100！）。
3. **100% 离线零外链（`GN-05`）**：严禁引入任何 `http://` / `https://` 外部图床、字体或脚本链接！全部人像/室内光影/3D 铝壳键盘/星尘粒子必须以**离线纯代码（WebGL2 / Canvas 2D / 精细分层矢量 SVG / 多层径向与线型 CSS 光学材质）**达到照片级高级质感。
4. **保持全部既有工程与语义健康不回退**：每套重做后的 `contract.json` 必须满足 `auditContractSemantics(strict=true) === 100/100`、零裸 `eu_L*` 名称、严格 `L0→L5` 连续层级、全量 `data-eu-id` 唯一可见绑定、三断点 `1440/768/390` 零横向溢出、WCAG 对比度达标，并最终由 QA 同步 `rust/assets/registry-catalog.json`、重签全部 7 套双产物 Ed25519 `witness.json` 并肉眼逐套核图过关！

---

## 2. 100% 互斥文件归属矩阵与调度配置

| 分支名 | Agent / 模型 / 强度 | 独占白名单 | 严禁触碰黑名单 | 前置依赖 |
| :--- | :--- | :--- | :--- | :--- |
| `fid1-01-workbench-theme-fix` | `codex / gpt-6.2-sol / high` | `apps/workbench/src/App.tsx`、`apps/workbench/src/components/TopBar.tsx`、`apps/workbench/src/components/PreviewStage.tsx`、`apps/workbench/src/lib/preview-channel.ts`、`packages/compiler/src/runtime-entry.tsx`、`packages/registry/src/components/exact-glyph-reel/index.tsx`、`packages/registry/src/components/exact-glyph-reel/manifest.ts` | 其余组件目录、所有 `templates/**`、`rust/**`、`apps/workbench/server/**` | 无（并发） |
| `fid1-02-codexr-rebirth` | `codex / gpt-6.2-sol / max` | `packages/registry/src/components/code-xr-workspace/**`、`apps/workbench/templates/v34/v34-code-xr/contract.json` | `v34-code-xr/template.html`、`v34-code-xr/witness.json`、其他组件、`apps/workbench/src/**`、`rust/**` | 无（并发） |
| `fid1-03-aurora-kevin-edith` | `codex / gpt-6.2-sol / max` | `packages/registry/src/components/defined-aurora-stage/**`、`packages/registry/src/components/kevin-fde-chronicle/**`、`packages/registry/src/components/edith-swarm-monitor/**`、`apps/workbench/templates/v34/v34-defined-aurora/contract.json`、`apps/workbench/templates/v34/flagship-kevin-fde/contract.json`、`apps/workbench/templates/v34/flagship-edith-monitor/contract.json` | 任何 `template.html`/`witness.json`、其他组件、`apps/workbench/src/**`、`rust/**` | 无（并发） |
| `fid1-04-knob-nogood-live` | `codex / gpt-6.2-sol / max` | `packages/registry/src/components/knob-hardware-showcase/**`、`packages/registry/src/components/nogood-brutal-site/**`、`packages/registry/src/components/live-activities-wall/**`、`apps/workbench/templates/v34/v34-knob-hardware/contract.json`、`apps/workbench/templates/v34/v34-nogood-brutal/contract.json`、`apps/workbench/templates/v34/v34-live-activities/contract.json` | 任何 `template.html`/`witness.json`、其他组件、`apps/workbench/src/**`、`rust/**` | 无（并发） |
| `qa-v36-fidelity-wave1` | `antigravity`（`--keep-open`） | 合入 4 路 + 统一运行 `pnpm build`、`export-rust-catalog.ts`、重签 7 套 `witness.json` + **肉眼对比原图审图验收** | 32 套 `template.html`、`apps/workbench/server/**` | 首路完工即启动 |
