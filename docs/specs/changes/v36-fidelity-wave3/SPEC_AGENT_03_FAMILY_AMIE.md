# SPEC_AGENT_03 · Wave 3 两套浅色陶瓷/纸感协作旗舰精修（`fid3-03-family-amie`）

> 适用施工分支：`fid3-03-family-amie`（`codex / gpt-6.2-sol / high`）
> 负责 2 套：`v34-family-fluid` (P2)、`v34-amie-collab` (P2)

---

## 1. 独占白名单与黑名单

- **允许修改（仅限以下路径）**：
  - `packages/registry/src/components/family-wallet-workspace/**`
  - `packages/registry/src/components/amie-collab-workspace/**`
  - `apps/workbench/templates/v34/v34-family-fluid/contract.json`
  - `apps/workbench/templates/v34/v34-amie-collab/contract.json`
- **严禁触碰**：全部 32 份 `template.html`、`witness.json`、`manifest.json`、其他组件、`apps/workbench/src/**`、`apps/workbench/server/**`、`rust/**`。

---

## 2. 逐套像素级 1:1 精修规范

> 务必严格保持每套 **20 枚注册 Token** 零变化（满足 `registry.test.ts:497`），`<Appearance>` 完整下沉至页面最底部低存在感尾条（保留 `#fm-theme-toggle` / `#am-theme-toggle` 与 `data-layout-choice` DOM），并将 FLIP `durationMs: 460` 收敛至 `190ms~210ms`！

### 2.1 `v34-family-fluid`（Family Wallet · `https://family.co`）
- **视觉真源**：`apps/workbench/templates/v34/v34-family-fluid/template.html`、`D:\gemini库\开物v3.3\cases\family_fluid_web\frames\ref_fm_desktop.png`、`C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-v34-family-fluid.png`
- **必须修复的精确问题**：
  1. **剥离顶栏 `<Appearance>` 下沉至页尾**（`index.tsx:104-121, 329`、`styles.ts:85-99,123,134`）：彻底解决顶栏拥挤折行，顶栏恢复原版 `28px` 大圆角纯白长条（左头像 + 账户、中 `1D / 1W / 1M / 1Y` 胶囊、右 `Recovery Vault`）；零 EU 变更；
  2. **恢复 Family 标志性 `28px` 陶瓷超大圆角、全高 `76px` 独立左栏与亮天蓝美学**（`styles.ts:88,156`、`family-theme.ts:12-24`）：
     - 将缩水的 `16px`/`7px` 卡片与顶栏圆角还原回温润标志性 `28px` 陶瓷大圆角；
     - 还原左侧 `76px` 独立圆角白色全高 Rail（圆形亮蓝 `F` 标 + 4 枚 `18px` 圆角胶囊按钮 + `L2 · BASE`）；
     - 柔和浅灰底恢复 `--fm-bg: #f2f4f7` + 纯白陶瓷卡 `#ffffff` + 细线 `#e5e7eb` + 鲜明亮天蓝主强调（如 `#0ea5e9` / 兼顾主按钮白字 WCAG 4.5:1 对比度的深亮天蓝或黑/白高对比搭配，零 V-02 违规）+ 标志性亮蓝主按钮 `Slide to Send`；
  3. **契约必保**：24 EU、20 Token、5 条 `replayPlan`（`edge-fm-route-swap`, `edge-fm-range-switch`, `edge-fm-receipts`, `edge-fm-open-dialog`, `edge-fm-return-focus`）与双产物 12/12 全绿。

### 2.2 `v34-amie-collab`（Amie · `https://amie.so`）
- **视觉真源**：`apps/workbench/templates/v34/v34-amie-collab/template.html`、`D:\gemini库\开物v3.3\cases\amie_collab_web\frames\ref_am_desktop.png`、`C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-v34-amie-collab.png`
- **必须修复的精确问题**：
  1. **剥离顶栏 `<Appearance>` 下沉至页尾**（`index.tsx:108-127, 269`、`styles.ts:86-102,118,131`）：顶栏恢复原版清爽 `.am-topbar`（左品牌副标题 + 中 3 枚轻盈 `999px` 胶囊路由钮 + 右 `Ask Amie` / `+ New block`）；零 EU 变更；
  2. **彻底纠偏发黄酒红配色，恢复 Amie 清爽冷白纸底 + 鲜明粉红珊瑚胶囊质感**（`amie-theme.ts:12-24`、`styles.ts:89,136`）：
     - 纠正被漂成暖粉黄 `#fff5ee` + 暗酒红 `#be123c` + 棕褐字 `#33212a` 的配色，全面还原清爽冷白纸底 `--am-bg: #fcfcfd` + 右上微珊瑚粉光晕 `rgba(244,63,94,0.08)` + `--am-tint: #f3f4f8` + `--am-border: #e4e6ef` + 鲜明珊瑚红主色（兼顾白字 WCAG V-02 对比度）+ 炭黑字 `--am-ink: #111827`；
     - 去除生硬 `6px` 直角按钮与 `box-shadow: 0 3px 0` 粗黑投影，恢复原版轻盈 `999px` 粉红/柔灰胶囊按钮与左侧 `76px` 珊瑚渐变 `A` 标 Rail；
  3. **契约必保**：22 EU、20 Token、5 条 `replayPlan`（`edge-am-minute-to-block`, `edge-am-focus-filter`, `edge-am-week-route`, `edge-am-open-dialog`, `edge-am-restore-focus`）与双产物 12/12 全绿。

---

## 3. 轻量自检与交付标准（必须全部退出码 `0`）

1. `pnpm --filter @kaiwu/registry typecheck`
2. `pnpm --filter @kaiwu/registry test`（必须 10/10 全绿）
3. `pnpm audit:semantics`（确认 2 套严格语义均为 100/100）
4. `pnpm sign:manifest -- --project v34-family-fluid,v34-amie-collab` 双产物均 12/12 PASS 零超时（测完**务必执行 `git checkout -- apps/workbench/templates/v34/v34-family-fluid/witness.json apps/workbench/templates/v34/v34-amie-collab/witness.json apps/workbench/templates/v34/manifest.json` 还原**！）
5. 确认三断点零溢出、零外链、`git status` 洁净且 100% 落在白名单内，提交单个清晰 commit 后回报 SHA 与实测摘要（禁启常驻服务）。
