# SPEC_AGENT_01 · Wave 2 剩余 3 套 P0 重灾区像素级复原（`fid2-01-screen-pool-charts`）

> 适用施工分支：`fid2-01-screen-pool-charts`（`codex / gpt-6.2-sol / max`）
> 负责 3 套 P0 旗舰：`v34-screen-studio`、`v34-poolsuite-os`、`v34-data-charts-12`

---

## 1. 独占白名单与黑名单

- **允许修改（仅限以下路径）**：
  - `packages/registry/src/components/screen-studio-editor/**`
  - `packages/registry/src/components/poolsuite-retro-desktop/**`
  - `packages/registry/src/components/data-charts-gallery/**`
  - `apps/workbench/templates/v34/v34-screen-studio/contract.json`
  - `apps/workbench/templates/v34/v34-poolsuite-os/contract.json`
  - `apps/workbench/templates/v34/v34-data-charts-12/contract.json`
- **严禁触碰（违者直接 `REJECT`）**：
  - 全部 32 份 `apps/workbench/templates/v34/*/template.html`
  - 全部 `witness.json`（本地可跑 `pnpm sign:manifest` 实测，但提交前**必须** `git checkout -- apps/workbench/templates/v34/*/witness.json` 还原）
  - 其余组件目录、`apps/workbench/src/**`、`apps/workbench/server/**`、`rust/**`

---

## 2. 逐套像素级 1:1 复原规范

> 施工前务必逐一阅读原版 `template.html` 与参考截图，100% 对齐构图与材质！

### 2.1 `v34-screen-studio`（Screen Studio · `https://screen.studio`）
- **视觉真源**：
  - `apps/workbench/templates/v34/v34-screen-studio/template.html`
  - `D:\gemini库\开物v3.3\cases\screen_studio_video\frames\seg_01..04.png`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-v34-screen-studio.png`
- **必须根治的失真缺陷**：
  1. **剥离顶栏 `<Appearance>` 切换条**（当前 `index.tsx:104-121, 303`）：顶栏严格复原原版 `.ss-topbar`（标题 + 4 模式 Tab + `Play 2.0x Auto-Zoom` + `Export MP4`），外观/色板/布局切换完全交由 props / `SET_PARAMS` 驱动（可于页面最底部保留低存在感尾条，绝不侵入顶栏）；
  2. **取消左右两栏挤窄，100% 恢复单列通栏大宽幅暗紫 macOS 预览窗**（根治 `index.tsx:312-331`、`styles.ts:147-164`）：
     - 保留左侧 `76px` 磁吸图标导轨（`SS` 紫蓝渐变徽标 + 4 路由按钮 + `60fps`）；
     - 右侧主舞台 `max-width: 1240px` 单列纵排，**彻底移除右侧检查器分栏**；
     - 暗紫摄影室渐变壁纸 `linear-gradient(135deg, #3b1d68 0%, #6d28d9 45%, #1e1b4b 100%)` + 顶光紫晕，内置 `92%` 宽 macOS 采集预览窗（红黄绿三点、`1.00x Center` 缩放徽章、3 热点卡、青色平滑光标、右下 `Camera PiP` 胶囊）；
     - 预览窗正下方放置水平紧凑 `ss-inspector-strip`（音频模式 3 键 + `Reset 1.0x`）；
     - 最下方通栏 3 轨时间轴（Video 60fps / Zoom Keyframes / Audio 48kHz 40 根青色波形）；
  3. **恢复原版深紫摄影室底色**（根治 `screen-studio-theme.ts:27-36`）：默认暗色 `violet-cinema` 还原 `#0e0b1a` 背景、`#19152b` 玻璃板、`#8b5cf6` 紫与 `#14b8a6` 青，且 3 色板 × 2 明暗模式对比度达标；
  4. **契约与因果边必保**：24 EU 全量唯一可见挂载，5 条 `replayPlan`（`edge-ss-route-cursor`, `edge-ss-keys`, `edge-ss-audio`, `edge-ss-open-dialog`, `edge-ss-return-focus`）与 12/12 双产物门禁全绿。

### 2.2 `v34-poolsuite-os`（Poolsuite OS 9 · `https://poolsuite.net`）
- **视觉真源**：
  - `apps/workbench/templates/v34/v34-poolsuite-os/template.html`
  - `D:\gemini库\开物v3.3\cases\poolsuite_os_web\frames\ref_ps_desktop.png`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-v34-poolsuite-os.png`
- **必须根治的失真缺陷**：
  1. **1:1 复原经典 Mac OS 9 悬浮菜单栏**（根治 `index.tsx:109-127, 250`、`styles.ts:30-31, 67`）：恢复 `max-width: 1380px` 居中内嵌的 `2px` 黑边 + `3px 3px 0` 硬阴影悬浮菜单栏（太阳图标 + `Poolsuite OS 9.2` + `File / Radio / Charts` + 原版自带的 `Malibu Peach / Tokyo Mint / Platinum 9` 复古文字切换 Tab + `2:07 PM` + `About OS`），彻底移除多余现代圆点/布局图标条；
  2. **彻底删除压扁首屏的巨型 `.ps-intro` 斜体标题块与 `.ps-dock` 116px 下移**（根治 `index.tsx:260-261`、`styles.ts:79, 87-92`）；
  3. **恢复等高齐平的 3 列经典 Mac OS 9 窗口网格**（根治 `styles.ts:93-97`）：左侧 `84px` 桌面图标列（FM Deck / Stats.app / SysInfo）+ `repeat(3, minmax(0, 1fr))` 等宽齐平三窗（零阶梯 `margin-top` 错位！），带经典横纹条纹标题栏 + 左侧小方块关闭框（Win1 磁带机 + 16 柱频谱 + `<< Prev / Pause(实心蓝 #3b6ef6) / Next >>`；Win2 HyperStats 14,820 折线 + 环图；Win3 System 9 资源条 + 21 天热力格）；
  4. **底栏 Channel Queue 必须恢复为 4 列横向复古频道卡网格**（根治 `index.tsx:289-292`、`styles.ts:147-152`）：`grid-template-columns: repeat(4, minmax(0, 1fr))`，当前调谐卡为蜜桃底 `#ffb7a5` + 2px 黑边，彻底替换扁平纵向表格行；
  5. **恢复原版 16px 点阵暖米桌布 `#f4ece1` 与 `#fbf7f0` 复古窗体**，并保留 props `theme` / `palette` / `layout` 联动、22 EU 全量挂载、5 条 `replayPlan`（`edge-ps-spotlight`, `edge-ps-tune`, `edge-ps-genre`, `edge-ps-open`, `edge-ps-focus`）与 12/12 双产物门禁全绿。

### 2.3 `v34-data-charts-12`（One Dataset · 12 Charts）
- **视觉真源**：
  - `apps/workbench/templates/v34/v34-data-charts-12/template.html`
  - `D:\gemini库\开物v3.3\cases\data_charts_12_video\frames\seg_01..04.png`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-v34-data-charts-12.png`
- **必须根治的失真缺陷**：
  1. **恢复极简单行悬浮玻璃顶栏**（根治 `index.tsx:71-83, 269-286`、`styles.ts:31-37, 91-93`、`data-charts-theme.ts:38`）：合并双层大标题与工具条为单行紧凑 `.dc-topbar`（左 `One dataset. 12 charts.` 精致尺寸 + 中 5 家族过滤 Tab + 右 `Auto Morph / Slow Mo / Specs`），移除顶栏 `<Appearance>` 控件条（由 props / `SET_PARAMS` 驱动，页尾可留极简调色板尾注）；
  2. **恢复全宽居中霓虹辉光 Hero 主舞台**（根治 `index.tsx:289-312`、`styles.ts:95-112`）：彻底取消左窄右宽分栏与左侧 244px 黑框！改为通栏单列居中舞台（`.dc-hero-canvas-wrap { max-width: 780px; margin: 0 auto }`），主图下方排布图名 + `← 01 / 12 →` + 12 段发光白条进度条（如契约含统计读数 EU，请以精致紧凑的辅助角标/副标题行优雅融入，严禁切分挤窄主图！）；
  3. **复活 `#heroGlow` 霓虹辉光滤镜与纯深黑底 `#050508`**（根治 `index.tsx:207-231`、`styles.ts:116`、`data-charts-theme.ts:19`）：恢复 SVG `<filter id="heroGlow"><feGaussianBlur stdDeviation="3.4" .../></filter>`、24 小时昼夜四色霓虹光谱（`#4c63ff` / `#9e5ef0` / `#f16795` / `#fbbc52`）、悬浮白色胶囊 Tooltip `20:00 · 9.4k` 与 3×4 缩略图矩阵，同时注意动画时长克制且遵守 `prefers-reduced-motion: reduce` 零 rAF；
  4. **契约与因果边必保**：18 EU 全量挂载、5 条 `replayPlan`（`edge-dc-family`, `edge-dc-clock`, `edge-dc-donut`, `edge-dc-inspect`, `edge-dc-return`）与 14/14（含 `WB-01/WB-02`）双产物门禁全绿。

---

## 3. 轻量自检与交付标准（必须全部退出码 `0`）

1. `pnpm --filter @kaiwu/registry typecheck`
2. 3 套严格语义审计全部 `100/100`（`pnpm audit:semantics` 或针对 3 套校验）
3. 实测 3 套双产物门禁全绿（`pnpm sign:manifest -- --project v34-screen-studio,v34-poolsuite-os,v34-data-charts-12` 均 `PASS`，随后**务必执行 `git checkout -- apps/workbench/templates/v34/v34-screen-studio/witness.json apps/workbench/templates/v34/v34-poolsuite-os/witness.json apps/workbench/templates/v34/v34-data-charts-12/witness.json` 还原 witness**！）
4. 确认三断点（1440/768/390）零横向溢出、零 `http(s)://` 外链、零 `SETTLED` 调试标、`git status` 干净且所有改动 100% 落在白名单内；提交单个清晰 commit 后回报 SHA 与实测摘要（禁启常驻服务）。
