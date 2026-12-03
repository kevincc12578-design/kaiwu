# SPEC_AGENT_02 · Wave 3 三套 OLED/暗金/空间旗舰净化精修（`fid3-02-nothing-fluxbeam-aether`）

> 适用施工分支：`fid3-02-nothing-fluxbeam-aether`（`codex / gpt-6.2-sol / high`）
> 负责 3 套：`v34-nothing-dot` (P2)、`fluxbeam-kinetix` (P2)、`flagship-spatial-editorial` (S 档顶栏补洞)

---

## 1. 独占白名单与黑名单

- **允许修改（仅限以下路径）**：
  - `packages/registry/src/components/nothing-dot-hud/**`
  - `packages/registry/src/components/fluxbeam-kinetix-workspace/**`
  - `packages/registry/src/components/aether-spatial-editorial/**`
  - `apps/workbench/templates/v34/v34-nothing-dot/contract.json`
  - `apps/workbench/templates/v34/fluxbeam-kinetix/contract.json`
  - `apps/workbench/templates/v34/flagship-spatial-editorial/contract.json`
- **严禁触碰**：全部 32 份 `template.html`、`witness.json`、`manifest.json`、其他组件、`apps/workbench/src/**`、`apps/workbench/server/**`、`rust/**`。

---

## 2. 逐套像素级 1:1 精修规范

> 务必严格保持每套既有注册 Token 数量零变化（`v34-nothing-dot` 与 `fluxbeam-kinetix` 严格 20 枚，`flagship-spatial-editorial` 维持原数），所有 `<Appearance>` 控件（`#nd/fb/ae-theme-toggle`、`data-palette-choice`、`data-layout-choice`）**绝不可删 DOM**，一律完整下沉至页面最底部低存在感尾条/页脚！

### 2.1 `v34-nothing-dot`（Nothing Tech · `https://nothing.tech`）
- **视觉真源**：`apps/workbench/templates/v34/v34-nothing-dot/template.html`、`D:\gemini库\开物v3.3\cases\nothing_dot_web\frames\ref_nd_desktop.png`、`C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-v34-nothing-dot.png`
- **必须修复的精确问题**：
  1. **下沉 `<Appearance>` 并消除首屏冗余大标题行**（`index.tsx:77-93, 269-271`、`styles.ts:48-58,87-88,166-167`）：将 `.nd-appearance`（挂 `eu_L3_nd_appearance`）迁至页面底部低存在感尾条并同步校正 `contract.json` 中 `eu_L3_nd_appearance` 的 `parentId`/层级；精简或折叠原 `.nd-intro` 高度，让 3×2 硬件遥测卡直达首屏主体；
  2. **恢复 Nothing 标志性全胶囊 `999px` 工业美学与居中悬浮圆角顶栏**（`index.tsx:261-262`、`styles.ts:34`、`nothing-theme.ts:10-14`）：
     - 顶栏恢复 `max-width: 1380px` 悬浮圆角顶栏（左红点 `#d71921` + `NOTHING // OS (3.2)`、中 `999px` 胶囊 3 模式 `GLYPH / STUDIO / QUIET`、右胶囊 `Diagnostics`）；
     - 恢复纯黑 `#000000` + `14px×14px` 细点阵背景、低亮度精致边框 `#262626`（修正过亮的 `#3a3a3d`），核对 3×2 紧凑比例（`1fr : 1.18fr : 0.96fr`）与 `N01..N28` 编号；
     - FLIP `durationMs: 460` 收敛至 `200ms`；
  3. **契约必保**：22 EU、20 Token、5 条 `replayPlan`（`edge-nd-profile`, `edge-nd-sample`, `edge-nd-widgets`, `edge-nd-open`, `edge-nd-focus`）与双产物 12/12 全绿。

### 2.2 `fluxbeam-kinetix`（FluxBeam · 暗金光路）
- **视觉真源**：`apps/workbench/templates/v34/fluxbeam-kinetix/template.html`、`C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-fluxbeam-kinetix.png`
- **必须修复的精确问题**：
  1. **剥离顶栏 `<Appearance>` 下沉至页尾，恢复 `1fr auto 1fr` 70px 对称三段顶栏**（`index.tsx:83-101, 407`、`styles.ts:28-39,73,185,189`）：顶栏严格复原左暗金斜纹 Logo + FluxBeam、正中 `消息 / 文件` 胶囊滑块、右视角切换（保留 `#fb-host-pc` / `#fb-host-phone` 与链接入口）；将 `<Appearance>` 迁至底部极简状态尾条（零 EU 变更）；
  2. **恢复无缝贴边桌面框架与低亮度精致暗金配色**（`styles.ts:17,57,74-80`、`fluxbeam-theme.ts:13-23`）：去掉松散外边距大卡片化，恢复接近原版的贴边全宽左右分栏（左 `clamp(208px,18.5vw,270px)` 无缝设备栏 + 右侧上端暗金多束耦合光学横幅 + 下方消息流与右侧链接栏）；将过亮边框 `--fb-line: #49483c` 校准回原版 `--fb-ink: #101110` / `--fb-panel: #181917` / `--fb-line: #363833` / `--fb-honey: #f4bd72`；
  3. FLIP `durationMs: 460` 收敛至 `200ms`；
  4. **契约必保**：20 EU、20 Token、5 条 `replayPlan`（`edge-fb-device`, `edge-fb-files`, `edge-fb-identity`, `edge-fb-send`, `edge-fb-focus`）与双产物 12/12 全绿。

### 2.3 `flagship-spatial-editorial`（Aether Spatial Studio · S 档顶栏零死角补洞）
- **视觉真源**：`apps/workbench/templates/v34/flagship-spatial-editorial/template.html`、`C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-flagship-spatial-editorial.png`
- **最小精准补洞要求（严禁改动已完美还原的 3D 剖面舞台与排版！）**：
  1. 将 `packages/registry/src/components/aether-spatial-editorial/index.tsx:415-426`（配套 `styles.ts:46-48`）硬塞在 `<header className="ae-nav">` `.ae-toolbar` 中的 7 枚侵入图标钮（`#ae-theme-toggle` + 3 枚 `data-palette-choice` + 3 枚 `data-layout-choice`）**完整无损迁至 `<footer>`（约 L437）低存在感尾条中**；
  2. 顶栏右侧严格恢复原版仅保留 `速览 ⌘ K` 1 个按钮，恢复原版极简空间建筑官网首屏质感；
  3. 确认 3D 剖面舞台、全部 EU、`contract.json` 5 条 `replayPlan`、双产物门禁（含 3D 规则）100% 保持原样全绿！

---

## 3. 轻量自检与交付标准（必须全部退出码 `0`）

1. `pnpm --filter @kaiwu/registry typecheck`
2. `pnpm --filter @kaiwu/registry test`（必须 10/10 全绿）
3. `pnpm audit:semantics`（确认 3 套严格语义均为 100/100）
4. `pnpm sign:manifest -- --project v34-nothing-dot,fluxbeam-kinetix,flagship-spatial-editorial` 全部双产物 PASS（测完**务必执行 `git checkout -- apps/workbench/templates/v34/v34-nothing-dot/witness.json apps/workbench/templates/v34/fluxbeam-kinetix/witness.json apps/workbench/templates/v34/flagship-spatial-editorial/witness.json apps/workbench/templates/v34/manifest.json` 还原**！）
5. 确认三断点零溢出、零外链、`git status` 洁净且 100% 落在白名单内，提交单个清晰 commit 后回报 SHA 与实测摘要（禁启常驻服务）。
