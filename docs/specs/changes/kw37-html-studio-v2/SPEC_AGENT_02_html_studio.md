# 施工单 02：工作台智能去背 UI + 单文件离线 HTML 工作室封装 + 画廊实拍与 Skill 同步（`kw37h-html-studio`）

- **分支名**：`kw37h-html-studio`（模型 `codex` / `gpt-6.3-astra` / `medium` / 服务档 `default`）
- **基线**：`kevincc/ctrl-kw37` Wave 0（与 `kw37h-matting` 并行编写，严格遵循 [SPEC_00_MASTER_CONTRACT.md](./SPEC_00_MASTER_CONTRACT.md) 第 2 节冻结契约，待合入后再与 `kw37h-matting` 联调）

## 1. 独占修改边界（严禁越界）
- 可新建/修改：
  - `apps/workbench/src/v37/editorial/EditorialStudio.tsx`
  - `apps/workbench/src/v37/editorial/editorial.css`
  - `apps/workbench/src/v37/editorial/standalone.tsx`（新建）
  - `apps/workbench/standalone-editorial.html`（新建）
  - `apps/workbench/package.json`
  - `scripts/v37/build-standalone-editorial-html.mjs`（新建）
  - `scripts/v37/render-editorial-gallery.mjs`
  - `skills/kaiwu-workbench/SKILL.md`
  - `skills/kaiwu-workbench/references/editorial-poster-sop.md`
  - `package.json`
- **严禁修改**：`packages/graphic-engine/**`、`rust/**`、`tests/v37/EDITORIAL/**`、`apps/workbench/templates/v34/**`、冻结目录。

## 2. 核心实现要求（零占位、零外网、双击即开）

### 任务 A：工作台与独立 HTML 共享 `EditorialStudio` 升级（智能去背 + 双模式壳）
修改 `apps/workbench/src/v37/editorial/EditorialStudio.tsx` 与 `editorial.css`：
1. **双模式壳支持**：
   - 增加可选属性 `standalone?: boolean`（以及 `close?: () => void`）：
     - 工作台模式（`standalone` 缺省/`false`）：保持现有 `<dialog className="kw-editorial-studio">` 与「返回工作台」按钮不变；
     - 独立单文件 HTML 模式（`standalone: true`）：直接渲染全屏 `<div className="kw-editorial-studio kw-editorial-standalone">`（占满 `100vw × 100dvh`，无 modal 遮罩、无失效的「返回工作台」按钮，顶栏右侧显示精致的 `独立离线 HTML · 零依赖` 徽标），且支持导出 **高清 PNG / 矢量 SVG / 成品单页展示 HTML / 配置 JSON**！
2. **上传任意本机图自动智能去背（支持 PNG / JPG / WebP 全格式！）**：
   - 用户选择或拖拽图片文件时：
     - 先用 `<canvas>` 读取原始 RGBA 像素并保存为 `rawSource`（同时保留原图与去背参数，方便用户在开启/关闭去背或拖动灵敏度/羽化滑块时**毫秒级无损重算**，无需重复选文件！）；
     - 默认勾选 `autoMatte = true`（灵敏度 `tolerance = 0.34`，羽化 `feather = 0.28`，去溢色 `decontaminate = true`）；
     - 调用 `@kaiwu/graphic-engine/editorial` 的 `inspectRgbaAlpha` + `autoMatteRgba`，把处理后的 RGBA 写回离屏 `<canvas>` 转 `image/png` Data URI 更新主体；
     - 若原图本身已有透明背景（`applied === false`），状态显示「原图已带透明通道（无损直用）」；若执行了去背（`applied === true`），状态显示「已智能去背 · 透明边 XX%」；
     - 若用户手动关闭「智能去背」且 `inspectRgbaAlpha` 报 `likelyOpaqueBox === true`，在底部审计状态条和主体卡片上醒目显示橙红警告：「检测到实心底板方框，建议开启智能去背」（避免再产出贴膏药失败图！）。
   - 在右栏「本机主体图」区新增：
     - 拖放区 + 点击上传按钮；
     - 「智能去背」复选/胶囊开关 + 「去背灵敏度」滑块（10%–75%）+ 「边缘羽化」滑块（0%–60%）；
     - 「下载透明主体 PNG」按钮（直接把去背后的清晰透明主体存下来复用）；
     - 「重置 gflow 原图」按钮（清空自定义原图并恢复内置透明主图）。
3. **支持在右栏文案编辑区按需编辑 `coordLabel` / `footerCode`**（在 `ark-chronos` 母版下可见，方便工业/品牌换料彻底消灭“天文坐标”残留）。

### 任务 B：零外网双击即开单文件 HTML 工作室编译器（`scripts/v37/build-standalone-editorial-html.mjs`）
1. 新增 `apps/workbench/standalone-editorial.html` 与 `apps/workbench/src/v37/editorial/standalone.tsx`（直接挂载 `<EditorialStudio standalone initialId="ark-chronos" />`，支持 URL query `?template=kinetic-collage` 或 `?template=anime-duality`）。
2. 新增 `scripts/v37/build-standalone-editorial-html.mjs`：
   - 命令行支持 `--out <FILE>`（默认输出到 `resolve(repo, '../build/开物v3.7-平面母版工作室.html')` 或当前仓外上层 `build/` 目录——若主仓存在 `D:\orca库\开物v3.7\build` 优先遵循 `--out` 参数）与 `--help`；
   - 通过 Vite 编程 API 或独立 Vite 配置把 `standalone-editorial.html` 编译到临时目录（确保 CSS 与 JS 拆分成纯静态产物、不启用 code splitting、不污染正式 `apps/workbench/dist`）；
   - 将构建产物中的全部 CSS 内联进 `<style>`、全部 JS 内联进 `<script type="module">`（或 IIFE `<script>` —— **极其关键！Chrome 通过 `file://` 双击打开本地 HTML 时，`<script type="module">` 若有外链会触发 CORS 阻断，而内联 IIFE `<script>` 在 `file://` 下 100% 稳定秒开零 CORS 报错！请务必用 `format: 'iife'` 或确保内联脚本在 `file://` 协议 Chrome 下 0 consoleErrors / 0 pageErrors！**）；
   - 注意转义内联脚本中的 `</script`（替换为 `<\/script`）防止破坏 HTML 解析；
   - 写完单文件后立即做静态扫描断言：零 `http://` / `https://` 外链脚本与样式（SVG xmlns 实体除外）、零 `<script src=`、零 `<link rel="stylesheet"`，并打印输出路径、文件大小与 SHA-256。
3. 在根 `package.json` 增加脚本 `"build:editorial-html": "node scripts/v37/build-standalone-editorial-html.mjs"`（不修改版本号 `3.6.0` 与其他脚本）。

### 任务 C：升级画廊实拍脚本（`scripts/v37/render-editorial-gallery.mjs`）
1. 修复 `01_ark_chronos_generalized`（根治 `[Image #1]` 失败案例）：
   - 先用 `@kaiwu/graphic-engine/editorial` 的 `autoMattePngDataUri(gear, { tolerance: 0.34, feather: 0.28, decontaminate: true })` 对 `assets/v37/showcase/industrial-hero.png` 做真实去背（并同时调用 `auditEditorialAssetAlpha` 断言去背前 `likelyOpaqueBox === true`、去背后 `ok === true` 且 `borderTransparencyRatio >= 0.95`！）；
   - 把 `01_ark_chronos_generalized` 的全部文案彻底切换为工业精密谐波减速器主题（零天文穿帮）：
     - `primaryTitle: '精密'`、`secondaryTitle: '纪元'`、`backdropDisplay: 'CHRONO GEAR'`、`tagline: 'HARMONIC DRIVE'`
     - `stampCode: 'GEAR-01 // 09.26'`
     - `microNote: 'HARMONIC DRIVE SYSTEM\n01 / ZERO BACKLASH\n\nForged in titanium alloy,\ntransmitting torque in silent order.'`
     - `coordLabel: 'RATIO 100:1  /  ±10 ARCSEC'`
     - `footerCode: 'HD-14  —  CNC  +  0.002MM'`
     - `knobs: { subjectScale: 0.78 }`（去背紧裁后以饱满居中比例悬浮在星盘中心）。
2. 对全部 7 张海报增加 `assetAlphaAudit` 真实校验，写入 `editorial-gallery-report.json`，**凡 `assetAlphaAudit.ok !== true` 立即判 `FAIL`**（从源头彻底杜绝贴灰白膏药还能过门禁！）。
3. 新增 `--standalone <HTML_PATH>` 参数与第 9 张真机实拍 **`05_standalone_html_studio.png`**（1440×900）：
   - 在断网隔离 Chrome 中直接用 `file://` 协议打开该单文件 HTML（模拟用户真实双击，完全不启任何 HTTP 服务！）；
   - 验证首屏零报错、零外网、零横向溢出、默认 `ark-chronos` 渲染正常；
   - **真实点击文件上传控件，把未去背的 `assets/v37/showcase/industrial-hero.png` 传进单文件 HTML，等待自动去背完成后验证页面提示「已智能去背」且画布更新成功**，拍下 `05_standalone_html_studio.png`！

### 任务 D：升级仓内 Skill（保留 `check:arch` 全部锚点！）
- 更新 `skills/kaiwu-workbench/SKILL.md`（**必须保留 `<!-- kaiwu-version: 3.6.0 -->`、`4360`、`4361`、`kaiwu-mcp`**）与 `skills/kaiwu-workbench/references/editorial-poster-sop.md`：
  - 写入「主体透明防膏药门禁（`autoMattePngDataUri` / `auditEditorialAssetAlpha`）」规则；
  - 写入「单文件离线 HTML 工作室直出封装交付规范（`pnpm build:editorial-html`，双击即开、零后端零端口）」。

## 3. 极轻自检（≤ 30 秒，注意：因与 `kw37h-matting` 并行，本分支尚未含 `matting.ts` 实现，先查语法与结构，合入后由 `ctrl-kw37` 联调构建）
1. `node --check scripts/v37/build-standalone-editorial-html.mjs`
2. `node --check scripts/v37/render-editorial-gallery.mjs`
3. `pnpm check:arch`（确保 Skill 未破坏架构锚点）

完成自检后 commit 并向 `ctrl-kw37` 发 `worker_done`。
