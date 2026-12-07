# SPEC_AGENT_04 · Wave 3 两套纸感与墨水屏工作台精修（`fid3-04-weeksync-daylight`）

> 适用施工分支：`fid3-04-weeksync-daylight`（`codex / gpt-6.2-sol / high`）
> 负责 2 套：`v34-weeksync-paper` (P2)、`v34-daylight-eink` (P2)

---

## 1. 独占白名单与黑名单

- **允许修改（仅限以下路径）**：
  - `packages/registry/src/components/weeksync-paper-workspace/**`
  - `packages/registry/src/components/daylight-eink-workspace/**`
  - `apps/workbench/templates/v34/v34-weeksync-paper/contract.json`
  - `apps/workbench/templates/v34/v34-daylight-eink/contract.json`
- **严禁触碰**：全部 32 份 `template.html`、`witness.json`、`manifest.json`、其他组件、`apps/workbench/src/**`、`apps/workbench/server/**`、`rust/**`。

---

## 2. 逐套像素级 1:1 精修规范

> 务必严格保持每套 **20 枚注册 Token** 零变化（满足 `registry.test.ts:497`），`<Appearance>` 完整下沉至页面最底部低存在感尾条（保留 `#ws-theme-toggle` / `#dl-theme-toggle` 与 `data-layout-choice` DOM），并将 FLIP `durationMs: 460` 收敛至 `190ms~210ms`！

### 2.1 `v34-weeksync-paper`（WeekSync 纸感排班台）
- **视觉真源**：`apps/workbench/templates/v34/v34-weeksync-paper/template.html`、`D:\gemini库\开物v3.3\cases\weeksync_paper_web\frames\ref_weeksync_desktop.png`、`C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-v34-weeksync-paper.png`
- **必须修复的精确问题**：
  1. **剥离顶栏 `<Appearance>` 下沉至页尾**（`index.tsx:108-127, 288`、`styles.ts:86-102,118,131`）：彻底净化顶栏，恢复原版舒展的 `A paper-calm workspace` 衬线头部与协作者胶囊；零 EU 变更；
  2. **去除破坏高级纸感的练习本横线与 2px 粗底线，恢复燕麦桌垫 + 奶油纸板层次**（`styles.ts:134,141`、`weeksync-theme.ts:12-24`）：
     - 移除 `repeating-linear-gradient` 24px 练习本横线与 `.ws-topbar` `2px solid` 粗底线；
     - 还原原版温润燕麦灰桌垫 `--ws-oat: #d7d4cb` 衬托悬浮柔和阴影的奶油纸板 `--ws-cream: #f8f7f3`、石头细线 `#dcd9cf`、墨炭字 `#2b2a27`、鼠尾草绿 `#7c9a82`（文字按钮兼顾 WCAG 对比度）与赭石 `#c89d54`；
     - 还原左 `74px` Rail（圆形印章 `WS` + 点状虚线框 `1px dotted #a4a095` 纸签按钮）与 `.paper-board`（`Try It` 绿徽章 + `Days/Weeks` + `+ Schedule task` + 5 日排班网格）；
  3. **契约必保**：22 EU、20 Token、5 条 `replayPlan`（`edge-ws-add-four-hours`, `edge-ws-project-core`, `edge-ws-day-route`, `edge-ws-open-dialog`, `edge-ws-restore-focus`）与双产物 12/12 全绿。

### 2.2 `v34-daylight-eink`（Daylight Computer DC-1 · `https://daylightcomputer.com`）
- **视觉真源**：`apps/workbench/templates/v34/v34-daylight-eink/template.html`、`D:\gemini库\开物v3.3\cases\daylight_eink_web\frames\ref_dl_desktop.png`、`C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-v34-daylight-eink.png`
- **必须修复的精确问题**：
  1. **剥离顶栏 `<Appearance>` 下沉至页尾**（`index.tsx:108-127, 327`、`styles.ts:86-102,118,131`）：彻底缓解爆满折行的 `.dl-topbar`，顶栏恢复原版左标题 + 中 `Amber Backlight` 滑块与 `E-Ink Refresh` + 右模式胶囊与 `+ Annotate`；零 EU 变更；
  2. **恢复全局 LivePaper 琥珀背光平滑过渡、`1.5px` 锐利墨水边框与全高 `DC1` 左栏**（`styles.ts:135,137`、`daylight-theme.ts:12-23`）：
     - 校正浑浊偏黄底色，恢复原版暖纸 `--dl-paper: #efe9dc` 与琥珀背光 `--dl-amber: #e5bc75` 随滑块实时 `color-mix` 铺满整个画布底色 + 半透明纸卡 `rgba(255,252,244,0.52)` + 锐利 `1.5px solid #1a1714` 墨水边框（替掉笨重 `2px` 边）；
     - 还原选中段落的琥珀暖底强调、28 天编号格与全高左 `76px` Rail（实心黑底 `DC1` 标 + 4 方钮 + `60 FPS / E-INK`）；
  3. **契约必保**：22 EU、20 Token、5 条 `replayPlan`（`edge-dl-amber-temperature`, `edge-dl-clip-excerpt`, `edge-dl-log-route`, `edge-dl-open-dialog`, `edge-dl-restore-focus`）与双产物 12/12 全绿。

---

## 3. 轻量自检与交付标准（必须全部退出码 `0`）

1. `pnpm --filter @kaiwu/registry typecheck`
2. `pnpm --filter @kaiwu/registry test`（必须 10/10 全绿）
3. `pnpm audit:semantics`（确认 2 套严格语义均为 100/100）
4. `pnpm sign:manifest -- --project v34-weeksync-paper,v34-daylight-eink` 双产物均 12/12 PASS 零超时（测完**务必执行 `git checkout -- apps/workbench/templates/v34/v34-weeksync-paper/witness.json apps/workbench/templates/v34/v34-daylight-eink/witness.json apps/workbench/templates/v34/manifest.json` 还原**！）
5. 确认三断点零溢出、零外链、`git status` 洁净且 100% 落在白名单内，提交单个清晰 commit 后回报 SHA 与实测摘要（禁启常驻服务）。
