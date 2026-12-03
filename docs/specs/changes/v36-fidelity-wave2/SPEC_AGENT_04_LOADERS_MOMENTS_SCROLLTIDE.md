# SPEC_AGENT_04 · Wave 2 三套瑞士展馆/交互标本/3D 卡片旗舰像素级复原（`fid2-04-loaders-moments-scrolltide`）

> 适用施工分支：`fid2-04-loaders-moments-scrolltide`（`codex / gpt-6.2-sol / max`）
> 负责 3 套视觉画廊与 3D 动效旗舰：`flagship-kinetic-loaders-18`、`v34-ui-moments-36`、`flagship-scrolltide-3d`

---

## 1. 独占白名单与黑名单

- **允许修改（仅限以下路径）**：
  - `packages/registry/src/components/kinetic-loaders-gallery/**`
  - `packages/registry/src/components/ui-moments-matrix/**`
  - `packages/registry/src/components/scrolltide-tactile-studio/**`
  - `apps/workbench/templates/v34/flagship-kinetic-loaders-18/contract.json`
  - `apps/workbench/templates/v34/v34-ui-moments-36/contract.json`
  - `apps/workbench/templates/v34/flagship-scrolltide-3d/contract.json`
- **严禁触碰（违者直接 `REJECT`）**：
  - 全部 32 份 `apps/workbench/templates/v34/*/template.html`
  - 全部 `witness.json`（本地可跑 `pnpm sign:manifest` 实测，但提交前**必须** `git checkout -- apps/workbench/templates/v34/*/witness.json` 还原）
  - 其余组件目录（含 `industrial-kinetic-loaders/**` 共享原语）、`apps/workbench/src/**`、`apps/workbench/server/**`、`rust/**`

---

## 2. 逐套像素级 1:1 复原规范

### 2.1 `flagship-kinetic-loaders-18`（18 工业物理加载器 · 瑞士画廊）
- **视觉真源**：
  - `apps/workbench/templates/v34/flagship-kinetic-loaders-18/template.html`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-flagship-kinetic-loaders-18.png`
- **必须根治的失真缺陷**：
  1. **恢复极简单行 `86px` `.masthead` 并拆除双层白盒控制栏**（根治 `index.tsx:445-611`、`styles.ts:51-249`）：
     - 合并为单行极简 `.masthead`（左 `KINETIC / 18` 标志性国际橙红点 `#FF4F17` + 中 4 分类胶囊 `Mechanics 01–06 / Dynamics 07–12 / Signals 13–18 / All 18` + 右倍速 `0.5× / 1.0× / 1.5×` & 原版单枚明暗圆钮）；
     - 彻底移除顶栏硬塞的 `Matrix / Compare / Blueprint` 布局分段条与 4 色板文字条 `.kl-palette-strip`（全部交由 props / `SET_PARAMS` 驱动），删除冗余 `.kl-footer` 状态栏；
  2. **100% 复活大呼吸感 3 列正方形瑞士画廊**（根治 `styles.ts:43, 338-456`、`index.tsx:685-760, 811-825`、`kinetic-theme.ts:52-58`）：
     - 恢复 `width: min(1120px, calc(100% - clamp(32px, 8vw, 112px)))` 居中黄金栏宽，去掉套在章节外层的厚边框大白盒 `.kl-chapter`，还原大号章节标题 `clamp(22px,2.6vw,36px)` + 1px 横向进度线 `.chapter-meter`；
     - **将 6 列拥挤小方格彻底还原为 3 列等宽正方形画廊**：`.tile-grid { grid-template-columns: repeat(3, 1fr); gap: clamp(14px, 2.7vw, 32px) }`，每张 `.tile` 严格保持 `aspect-ratio: 1`、圆角 `22px`、居中大号加载器占画幅约 60%、卡片仅保留左下极简 `01 SYNCING`（详尽规格留在点击打开的 `KineticInspectorDrawer` 中）；
     - 恢复原版瑞士暖纸配色：`--kl-bg: #EAEAE5`、`--kl-card: #F6F6F2`、`--kl-ink: #141414`、`--kl-dot: #FF4F17`（暗色 `#111214 / #1A1B1E / #FF5E2B`）；
  3. **契约与因果边必保**：15 EU 全量挂载、4 条 `replayPlan`（`edge-kl-speed-change`, `edge-kl-filter-category`, `edge-kl-open-inspector`, `edge-kl-restore-focus`）与 14/14（含 `WB-01/WB-02`）双产物门禁全绿，且 `prefers-reduced-motion: reduce` 零 rAF。

### 2.2 `v34-ui-moments-36`（UI Moments · 三十六枚微交互标本）
- **视觉真源**：
  - `apps/workbench/templates/v34/v34-ui-moments-36/template.html`
  - `D:\gemini库\开物v3.3\cases\ui_moments_06_video\frames\seg_01..04.png`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-v34-ui-moments-36.png`
- **必须根治的失真缺陷**：
  1. **彻底把双层巨型头部压缩回原版极简单行圆角玻璃顶栏 `.um-topbar`**（根治 `index.tsx:750-787`、`styles.ts:1407-1456`、`ui-moments-theme.ts:16, 37`）：
     - 拆除 72px 巨型 `.um-mast` 与另起一行的 `.um-controls`，彻底移除顶栏硬塞的色板 `<select>` / `#um-theme-toggle` / `.um-layout` 三布局条（交由 props / `SET_PARAMS` 驱动）；
     - 还原单行紧凑 `.um-topbar`（`padding: 12px 16px`：左 `UI Moments` `clamp(20px,2.2vw,30px)` + `36 Animations · 6 × 6` + `MICRO INTERACTIONS 06` 胶囊；中 5 分类按钮；右 `Auto Cycle / Slow Mo 1.0x / Specs`）；
  2. **恢复 OLED 纯黑底 `#000000` 与高密度首屏 6×6 矩阵**（首屏 `1440×900` 必须完整呈现 **4 整行以上卡片**！）：
     - 恢复 `max-width: 1240px` 居中、`--um-bg: #000000` + 顶部极柔和白晕 `rgba(255,255,255,0.05)`、卡面 `#111114 → #0c0c0e`、边框 `#222227`、`repeat(6, 1fr)` + `gap: 12px`、卡片 `min-height: 174px`；
  3. **契约与因果边必保**：18 EU 全量挂载、5 条 `replayPlan`（`edge-um-filter-controls`, `edge-um-slow-clock`, `edge-um-like-burst`, `edge-um-inspect-spec`, `edge-um-return-focus`）与 14/14（含 `WB-01/WB-02`）双产物门禁全绿。

### 2.3 `flagship-scrolltide-3d`（Scrolltide · 3D 触感交互工作室）
- **视觉真源**：
  - `apps/workbench/templates/v34/flagship-scrolltide-3d/template.html`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-flagship-scrolltide-3d.png`
- **必须根治的失真缺陷**：
  1. **恢复深蓝灰圆角极简单行顶栏 `.top-bar` 并清理侵入切换条**（根治 `index.tsx:375-398`、`styles.ts:17-31`）：
     - 恢复深蓝灰 `#0f172a` 圆角顶栏：左侧 `Scrolltide 触感交互` + 蓝色 `#2563eb` `CSS 3D` 徽标 + 副标题；右侧仅保留原版蓝色 `全套 React JSX` 按钮；
     - 彻底移除顶栏硬塞的 `#st-theme-toggle` / `.st-palette` 3 圆点 / 3 布局切换条（全部交由 props / `SET_PARAMS` 驱动）；
  2. **100% 复活深黑对比画布与 6 组 3D 展台的纵深立体光影**（根治 `styles.ts:47, 83-150`、`scrolltide-theme.ts:12-17`）：
     - 恢复深黑底 `--st-bg: #07080c`、深蓝灰面 `#0f172a`、饱和蓝 `#2563eb`（修正被漂灰的 `#10151c` 与漂淡蓝 `#a9caff`）；
     - `max-width: 1376px` 居中 2 列 6 舞台，交错复原冷灰瓷（`#eef2f6 → #e2e8f0`）、白瓷（`#fff`）、炙铜（`#884520 → #743917`）三种高对比舞台材质；
     - `.st-viewport` 恢复饱满高度 `height: 270px` + 舞台级 `perspective: 900px`；
     - 逐一复原 6 组 3D 纵深景深细节：
       - **Folder**：`186px` 竖卡 + 彩色投影辉光；
       - **Bookmark**：`180px` 竖卡 + 波纹视窗 + 彩色轮廓辉光；
       - **Arc**：弧面阶梯透明度（`1 / 0.85 / 0.32`）+ 居底一体 `.arc-caption`；
       - **Cylinder**：炙铜 8 卡圆环背面 `filter: blur(1.2px) brightness(0.7)` + `opacity: 0.48` + 强投影 `0 20px 34px`；
       - **Spotlight**：天青光束 + 5 肖像远景 `brightness(0.72)` 与阶梯透明度（`1 / 0.55 / 0.25`）；
       - **Ring**：18 彩卡倾斜轨道 + 背面 `opacity: 0.7`；
  3. **契约与因果边必保**：18 EU 全量挂载、5 条 `replayPlan`（`edge-st-folder-toggle`, `edge-st-arc-step`, `edge-st-slider-reset`, `edge-st-open-source`, `edge-st-return-focus`）与 14/14（含 `WB-01/WB-02`）双产物门禁全绿。

---

## 3. 轻量自检与交付标准（必须全部退出码 `0`）

1. `pnpm --filter @kaiwu/registry typecheck`
2. 3 套严格语义审计全部 `100/100`
3. 实测 `pnpm sign:manifest -- --project flagship-kinetic-loaders-18,v34-ui-moments-36,flagship-scrolltide-3d` 全部双产物 `14/14 PASS`，随后**务必执行 `git checkout -- apps/workbench/templates/v34/flagship-kinetic-loaders-18/witness.json apps/workbench/templates/v34/v34-ui-moments-36/witness.json apps/workbench/templates/v34/flagship-scrolltide-3d/witness.json` 还原 witness**！
4. 确认三断点零横向溢出、零外链、零调试标、`git status` 洁净且 100% 落在白名单内；提交清晰 commit 后回报 SHA 与实测摘要（禁启常驻服务）。
