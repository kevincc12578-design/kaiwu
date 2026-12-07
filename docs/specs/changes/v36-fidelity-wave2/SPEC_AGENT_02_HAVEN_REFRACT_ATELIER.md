# SPEC_AGENT_02 · Wave 2 三套折光暖玉毛玻璃旗舰像素级复原（`fid2-02-haven-refract-atelier`）

> 适用施工分支：`fid2-02-haven-refract-atelier`（`codex / gpt-6.2-sol / max`）
> 负责 3 套同源折光/暖玉毛玻璃旗舰：`v34-haven-admin`、`v34-refract-crm`、`flagship-atelier-os`

---

## 1. 独占白名单与黑名单

- **允许修改（仅限以下路径）**：
  - `packages/registry/src/components/haven-admin-workspace/**`
  - `packages/registry/src/components/refract-crm-workspace/**`
  - `packages/registry/src/components/atelier-os-workspace/**`
  - `apps/workbench/templates/v34/v34-haven-admin/contract.json`
  - `apps/workbench/templates/v34/v34-refract-crm/contract.json`
  - `apps/workbench/templates/v34/flagship-atelier-os/contract.json`
- **严禁触碰（违者直接 `REJECT`）**：
  - 全部 32 份 `apps/workbench/templates/v34/*/template.html`
  - 全部 `witness.json`（本地可跑 `pnpm sign:manifest` 实测，但提交前**必须** `git checkout -- apps/workbench/templates/v34/*/witness.json` 还原）
  - 其余组件目录、`apps/workbench/src/**`、`apps/workbench/server/**`、`rust/**`

---

## 2. 毛玻璃家族公共性能与视觉铁律（承接 Wave 1 Code XR 经验）

1. **绝不嵌套内层 `backdrop-filter`**：仅外层侧栏与外层玻璃主窗体使用 `backdrop-filter`，内层子卡片一律通过精细半透明底色 + 1px 亮折边高光 + `inset 0 1px 0` 内顶光实现通透玻璃层次，彻底杜绝 SwiftShader 软渲帧耗时过长导致 `UI-03` 稳定判定超时！
2. **折栏与切页动画时长收敛至 `180ms~210ms`**，数字滚轮动画收敛至 `<= 280ms`，且绝不显示 `ExactGlyphReel` 默认调试标；
3. **100% 离线零外链（`GN-05`）**：景深背景（客厅光影 / 百叶窗 / 宣纸日光）与肖像头像全部以离线多层渐变、光学阴影与精细矢量 SVG 重建。

---

## 3. 逐套像素级 1:1 复原规范

### 3.1 `v34-haven-admin`（CodeXr UI · Glassy Dashboard v30 Haven · `https://codexrui.com`）
- **视觉真源**：
  - `apps/workbench/templates/v34/v34-haven-admin/template.html`
  - `D:\gemini库\开物v3.3\cases\haven_admin_web\frames\ref_haven_desktop.png`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-v34-haven-admin.png`
- **必须根治的失真缺陷**：
  1. **恢复暖灰景深空间 + 高透暖灰毛玻璃大圆角主窗**（根治 `haven-theme.ts:29-35`）：复原 `.spatial-room` 暖灰光影背景（`linear-gradient(125deg, #64615c 0%, #86827b 42%, #aba69e 76%, #595651 100%)`）与 `30px` 大圆角通透主窗（`rgba(42,40,38,0.79)`、亮白 `1px` 玻璃边框 `rgba(255,255,255,0.30)` + `inset 0 1px 0 rgba(255,255,255,0.42)`），内层卡片用通透半透明 `rgba(53,51,49,0.63)`（不叠加内层 `backdrop-filter`）；
  2. **清理侵入式顶栏**（根治 `index.tsx:690-711`、`styles.ts:127-142`）：移除左端多余两行 `.hv-stage-title` 与右端硬塞的 `#hv-theme-toggle` / `.hv-palette` / `.hv-layouts`；左端直接呈现带发光滑块的极简 Tab 栏（`Overview / Sales / Ops / Support`），右端仅留 Replay / CSV / `+` 虚线圆键 / `SC` 蓝色渐变头像（`theme`/`palette`/`layout` 由 props / `SET_PARAMS` 驱动，或于设置弹窗/极简底栏可调）；
  3. **100% 复活左下 Quarterly Target 招牌 `Metric` 4 枚圆形按钮 `.metric-orbs`**（根治 `index.tsx:248-273`）：36 刻度 + `#3b82f6` 蓝弧 + 右上 Forecast 开关 + 步进器 + 左下 `Metric (Revenue)` 4 枚圆形切换键（`$/D/C/M` 切换 Revenue / Deals / Calls / Meetings，激活态白圆黑字）；
  4. **100% 复活右下 `Discovery Call · Northwind Co.` 彩色渐变波形与纯白大圆播放键**（根治 `index.tsx:182-212`、`styles.ts:237-245`）：已播渐变蓝波形 `linear-gradient(180deg, #93c5fd, #3b82f6)` + 当前条高亮 + `Positive sentiment` 绿字 + 居中**纯白大圆播放按钮**，移除冗余底部 `<details>Transcript</details>` 挤占卡片；
  5. **契约与因果边必保**：41 EU 全量挂载、5 条 `replayPlan`（`edge-hv-domain-revenue`, `edge-hv-orders-route`, `edge-hv-advance-approval`, `edge-hv-open-target-editor`, `edge-hv-return-settings-focus`）与 12/12 双产物门禁全绿。

### 3.2 `v34-refract-crm`（CodeXr UI · Glassy Dashboard v31 Refract · `https://codexrui.com`）
- **视觉真源**：
  - `apps/workbench/templates/v34/v34-refract-crm/template.html`
  - `D:\gemini库\开物v3.3\cases\refract_crm_web\frames\ref_refract_desktop.png`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-v34-refract-crm.png`
- **必须根治的失真缺陷**：
  1. **复活暖棕百叶窗客厅暖光背景 + 左青右珊瑚色散液态玻璃质感**（根治 `refract-theme.ts:31-45`、`styles.ts:64-75`）：背景复原 `linear-gradient(128deg, #271b16 0%, #5b4334 36%, #886c57 68%, #d7c7b7 100%)` + 四角暖橘/米白/青灰光晕；外层侧栏（`246px` 可折 + 右缘悬浮圆折叠钮 + Q4 quota 92% 暖橘条 + `Leah Moreno` 琥珀圆头像）与主壳呈现通透暖棕玻璃（`rgba(44,36,32,0.70)` + 暖金描边 `rgba(255,232,211,0.35)` + 左青右珊瑚色散内晕 `inset 2px 0 14px rgba(102,210,255,0.10), inset -2px 0 14px rgba(255,118,86,0.14)`）；
  2. **恢复招牌问候 `Good morning, Leah` 与极简顶栏**（根治 `refract-data.ts:1`、`index.tsx:821-840`、`styles.ts:233-287`）：标题恢复 `Good morning, Leah` + `Monday, November 23 · Refract Liquid-Glass CRM`（同步更新 `contract.json` `rf.narrative.stage_title`）；彻底清理顶栏硬塞的 `#rf-theme-toggle` / `<select>` 色板 / `.rf-layout-controls`；右侧仅保留 `245px` 胶囊搜索框 `⌘K` + Replay + 珊瑚橘渐变胶囊 `+ New deal`；
  3. **100% 复活拨号台金棕正圆头像 + 居中通话 3 圆键**（根治 `index.tsx:555-571`、`styles.ts:163-172, 361-363`）：`SB` 恢复金棕色渐变正圆头像，底部操作按钮恢复原版居中 **3 枚圆形按键**（`38px` 上一位圆键 + **`54px` 纯白大圆电话主按钮** + `38px` 下一位圆键），彻底替换 3 个方角矩形按钮；
  4. **契约与因果边必保**：38 EU 全量挂载、5 条 `replayPlan`（`rf-collapse-dock`, `rf-open-sales-pipeline`, `rf-filter-revenue-period`, `rf-open-command-dialog`, `rf-restore-command-focus`）与 12/12 双产物门禁全绿（折叠动画 `<= 200ms` 保障 `rf-collapse-dock` 零超时）。

### 3.3 `flagship-atelier-os`（霁云 Atelier OS · 暖玉折光工作台）
- **视觉真源**：
  - `apps/workbench/templates/v34/flagship-atelier-os/template.html`
  - `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-flagship-atelier-os.png`
- **必须根治的失真缺陷**：
  1. **恢复宣纸暖阳底图 + 朱漆毛玻璃边栏 + `25px` 暖玉半透明大玻璃托盘 `.main-glass`**（根治 `styles.ts:83-84`、`atelier-theme.ts:18-20`）：全屏 `#eacdb7` 暖陶/暖黄/金白斜向日光底图 + `224px` 朱漆毛玻璃边栏（`linear-gradient(163deg, #6a3836e8 0%, #502a2bf4 38%, #3c2329f1 100%)`、金瓷印章 + `沈砚 · 事务所主理人`）+ 右侧包裹在 `#fbf0dfbb` 暖玉玻璃大盘内的主工作区；
  2. **恢复「小太阳日期行 + `40px` 宋体 `上午好，沈砚`」与纯净顶栏**（根治 `index.tsx:617-625`、`atelier-data.ts:2`、`styles.ts:96-111, 308-316`）：同步恢复标题为 `上午好，沈砚`（或按时段问候 + 日期行），彻底移除顶栏硬塞的 `#at-theme-toggle` / `.at-palettes` / `.at-layouts`，右侧仅保留 `重播动效` + `命令盘 ⌘K` + **朱漆主按钮 `#743326` `新建委任`**；
  3. **100% 复活层次饱满的暖棕朱漆渐变主卡 + 陶土强调 KPI 卡**（根治 `styles.ts:125-131`）：首张冲刺主卡恢复 `linear-gradient(127deg, #853e2b 0%, #6f3428 51%, #4b2625 100%)` + 右上暖金高光 `#d7956eac` + 等高同心纹 + 双环金铜星盘与 5 枚主创头像；4 列经营指标卡恢复原版 1 枚朱漆陶土渐变 `.spark-clay` 强调卡对比；
  4. **契约与因果边必保**：22 EU 全量挂载、5 条 `replayPlan`（`edge-at-fold-dock`, `edge-at-open-studio`, `edge-at-revenue-period`, `edge-at-open-command`, `edge-at-restore-focus`）与 12/12 双产物门禁全绿（折叠动画 `<= 200ms`）。

---

## 4. 轻量自检与交付标准（必须全部退出码 `0`）

1. `pnpm --filter @kaiwu/registry typecheck`
2. 3 套严格语义审计全部 `100/100`
3. 实测 `pnpm sign:manifest -- --project v34-haven-admin,v34-refract-crm,flagship-atelier-os` 全部双产物 `12/12 PASS`（`UI-03` 5/5 零超时），随后**务必执行 `git checkout -- apps/workbench/templates/v34/v34-haven-admin/witness.json apps/workbench/templates/v34/v34-refract-crm/witness.json apps/workbench/templates/v34/flagship-atelier-os/witness.json` 还原 witness**！
4. 确认三断点零横向溢出、零外链、零调试标、`git status` 洁净且 100% 落在白名单内；提交清晰 commit 后回报 SHA 与实测摘要（禁启常驻服务）。
