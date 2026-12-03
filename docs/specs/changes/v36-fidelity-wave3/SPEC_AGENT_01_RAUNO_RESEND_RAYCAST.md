# SPEC_AGENT_01 · Wave 3 三套暗黑开发与微交互旗舰精修（`fid3-01-rauno-resend-raycast`）

> 适用施工分支：`fid3-01-rauno-resend-raycast`（`codex / gpt-6.2-sol / max`）
> 负责 3 套：`v34-rauno-craft` (P1)、`v34-resend-dev` (P1)、`v34-raycast-cmd` (P2)

---

## 1. 独占白名单与黑名单

- **允许修改（仅限以下路径）**：
  - `packages/registry/src/components/rauno-craft-lab/**`
  - `packages/registry/src/components/resend-dev-console/**`
  - `packages/registry/src/components/raycast-command-hud/**`
  - `apps/workbench/templates/v34/v34-rauno-craft/contract.json`
  - `apps/workbench/templates/v34/v34-resend-dev/contract.json`
  - `apps/workbench/templates/v34/v34-raycast-cmd/contract.json`
- **严禁触碰**：全部 32 份 `template.html`、`witness.json`、`manifest.json`、其他组件、`apps/workbench/src/**`、`apps/workbench/server/**`、`rust/**`。

---

## 2. 逐套像素级 1:1 精修规范

> 务必严格保持每套 **20 枚注册 Token** 不增不减（满足 `registry.test.ts:497`），`<Appearance>` 完整下沉至页面最底部低存在感尾条（保留 `#rn/rs/ry-theme-toggle` 与 `data-layout-choice` DOM 供浏览器探针使用），并将 3 套的 FLIP `durationMs: 460` 收敛至 `190ms~210ms`！

### 2.1 `v34-rauno-craft`（Rauno Craft · `https://devouringdetails.com` / `https://rauno.me`）
- **视觉真源**：`apps/workbench/templates/v34/v34-rauno-craft/template.html`、`D:\gemini库\开物v3.3\cases\rauno_craft_video\frames\seg_01..04.png`、`C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-v34-rauno-craft.png`
- **必须修复的精确问题**：
  1. **下沉首屏 `<Appearance>`（`index.tsx:77-93, 283`、`styles.ts:48-58,88-89,155-156,173-174`）**：将其从首屏 `.rn-intro` 右侧迁移至页面最底部低存在感尾条，并同步校正 `contract.json` 中 `eu_L3_rn_appearance` 的 `parentId`/层级使其与新 DOM 结构 100% 一致（保持 20 EU 与语义 100/100）；
  2. **恢复原版居中悬浮圆角玻璃顶栏与深黑琥珀辉光配色**（`styles.ts:34`、`rauno-theme.ts:10-14`）：顶栏恢复 `max-width: 1260px` 居中圆角 `14px` 悬浮栏（`rgba(20,20,22,0.86)`，左琥珀发光点 + CRAFT 副标题、中 3 Tab、右 Slow Motion + Spring Physics）；底色校准回原版 `--rn-bg: #0b0b0c`、`--rn-panel: #141416`、`--rn-line: #27272a`、`--rn-amber: #f59e0b` + 顶部中央琥珀椭圆径向辉光 `rgba(245,158,11,0.08)`；
  3. **恢复原版柔光悬浮 8 药丸径向菜单（对比原版 `template.html`）**：去掉硬切扇形盘感，恢复柔光居中悬浮 8 枚圆润药丸径向菜单与高精度标尺（`eu_L3_rn_radial_menu` / `eu_L3_rn_precision_ruler` 保持 `LOCKED`），等宽 2 列 `.rn-stage-grid` + 底部 4 列 Flashlight 卡片；
  4. **契约必保**：20 EU、20 Token、5 条 `replayPlan`（`edge-rn-timescale`, `edge-rn-precision`, `edge-rn-cards`, `edge-rn-open`, `edge-rn-focus`）与双产物 12/12 全绿。

### 2.2 `v34-resend-dev`（Resend · `https://resend.com`）
- **视觉真源**：`apps/workbench/templates/v34/v34-resend-dev/template.html`、`D:\gemini库\开物v3.3\cases\resend_dev_web\frames\ref_rs_desktop.png`、`C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-v34-resend-dev.png`
- **必须修复的精确问题**：
  1. **剥离顶栏 `<Appearance>` 下沉至页尾**（`index.tsx:106-124, 225`、`styles.ts:30-36,68,153-154`）：顶栏恢复 `max-width: 1180px` 居中悬浮圆角栏（左 `R` 立体方块 + Resend、中 3 Tab、右仅 `API Keys` + `Send Test Email`）；同步将 `contract.json` 中 `eu_L2_rs_appearance` 的 `parentId` 从 `eu_L1_rs_topbar` 改挂至页尾所属 `L1` 分区，保持 20 EU 与语义 100/100；
  2. **恢复大气居中渐变 Hero 与纯黑 OLED 开发者控制台质感**（`styles.ts:66-67,80-81`、`resend-theme.ts:23-35`）：
     - Hero 恢复**居中对齐** + 白到银灰金属渐变大标题 `linear-gradient(180deg, #ffffff 0%, #8b8d98 100%)` 与微光背景层次；
     - 暗色校准回原版纯黑 OLED `--rs-bg: #000000`、`--rs-card: #0a0a0c`、`--rs-line: #1f2026`、`--rs-emerald: #10b981`（保持 WCAG V-02 达标）；
     - 核查右下邮件实时预览面板在暗色下保持暗色精致面板质感（绝不变成刺眼白块）；
  3. **契约必保**：20 EU、20 Token、5 条 `replayPlan`（`edge-rs-language`, `edge-rs-send`, `edge-rs-delivery`, `edge-rs-open`, `edge-rs-focus`）与双产物 12/12 全绿。

### 2.3 `v34-raycast-cmd`（Raycast · `https://www.raycast.com`）
- **视觉真源**：`apps/workbench/templates/v34/v34-raycast-cmd/template.html`、`D:\gemini库\开物v3.3\cases\raycast_cmd_web\frames\ref_ry_desktop.png`、`C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-v34-raycast-cmd.png`
- **必须修复的精确问题**：
  1. **下沉首屏 `<Appearance>` 至页尾**（`index.tsx:77-93, 220`、`styles.ts:48-58,81,184-185`）：从 `.ry-intro` 右侧迁移至页面底部低存在感尾条，并同步校正 `contract.json` 中 `eu_L3_ry_appearance` 的 `parentId`/层级保持 20 EU 与语义 100/100；
  2. **恢复居中双行大气 Hero、悬浮圆角顶栏与深邃黑底**（`styles.ts:34`、`raycast-theme.ts:10-14`）：
     - 顶栏恢复 `max-width: 1160px` 居中半透明圆角悬浮栏（`rgba(18,19,24,0.88)`, `border-radius: 14px`：左火焰标 + Raycast、中 3 Tab、右 `Focus Cmd+K` + `Bind Hotkey`）；
     - Hero 恢复居中双行排版 + 橙红标志光晕；
     - 默认深色校准回原版 `--ry-bg: #070709`、`--ry-hud: #121318`、`--ry-line: #27272e`、`--ry-flame: #ff6363`；
  3. **契约必保**：20 EU、20 Token、5 条 `replayPlan`（`edge-ry-search`, `edge-ry-chord`, `edge-ry-design`, `edge-ry-open`, `edge-ry-focus`）与双产物 12/12 全绿。

---

## 3. 轻量自检与交付标准（必须全部退出码 `0`）

1. `pnpm --filter @kaiwu/registry typecheck`
2. `pnpm --filter @kaiwu/registry test`（必须 10/10 全绿，确保 3 套均为严格 20 枚 Token！）
3. `pnpm audit:semantics`（确认 3 套严格语义均为 100/100）
4. `pnpm sign:manifest -- --project v34-rauno-craft,v34-resend-dev,v34-raycast-cmd` 双产物均 12/12 PASS 零超时（测完**务必执行 `git checkout -- apps/workbench/templates/v34/v34-rauno-craft/witness.json apps/workbench/templates/v34/v34-resend-dev/witness.json apps/workbench/templates/v34/v34-raycast-cmd/witness.json apps/workbench/templates/v34/manifest.json` 还原**！）
5. 确认三断点零溢出、零外链、`git status` 洁净且 100% 落在白名单内，提交单个清晰 commit 后回报 SHA 与实测摘要（禁启常驻服务）。
