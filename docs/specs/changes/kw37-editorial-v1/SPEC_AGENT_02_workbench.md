# 施工蓝图 02：工作台「平面母版实验室」实时调参界面与 8 图实拍画廊脚本（`kw37e-workbench`）

## 1. 任务目标与执行配置
- **唯一目标**：
  1. 在开物 v3.7 工作台中新增**零核准码顺滑调参的「平面母版实验室」（`EditorialStudio`）**，从 `TopBar` 按钮「平面母版」或 URL `/?editorial=<templateId>` 一键沉浸式直达，支持切换 3 大复刻旗舰母版、实时改文案/改色/切双态/切极性/切 4 尺寸/调半调与故障强度/上传替换本机主图、一键导出高清 PNG / 离线可交互 HTML / 规格 JSON；
  2. 编写 `scripts/v37/render-editorial-gallery.mjs`，用真 Chrome 1440×900 实拍输出 **8 张高保真验收图 + 离线 HTML + 报告** 到 `--out` 目录，证明 3 大母版既能高保真复刻又能换料泛化。
- **执行配置**：`--agent codex --model gpt-6.3-astra --effort medium`，服务档锁定 `default`（禁加速）。

## 2. 文件边界
- **必读上下文（只读）**：
  - `docs/specs/changes/kw37-editorial-v1/SPEC_00_MASTER_CONTRACT.md`（严格按第 3.1 / 3.2 节的 `@kaiwu/graphic-engine/editorial` 冻结契约导入，即使当前分支尚未合入 `kw37e-engine` 也可按契约编写，由 `ctrl-kw37` 合入后统一编译联调！）
  - `apps/workbench/src/components/TopBar.tsx`、`apps/workbench/src/App.tsx`
  - `assets/v37/editorial/manifest.json`、`assets/v37/showcase/manifest.json`
- **独占可写白名单（仅可改/建以下 5 个文件）**：
  1. `apps/workbench/src/v37/editorial/EditorialStudio.tsx`（新建）
  2. `apps/workbench/src/v37/editorial/editorial.css`（新建）
  3. `apps/workbench/src/components/TopBar.tsx`（新增 `onOpenEditorial?: () => void` 与「平面母版」按钮）
  4. `apps/workbench/src/App.tsx`（解析 `?editorial=` 参数、管理 `editorialOpen`、传给 `<PreviewStage suspended={studioOpen || editorialOpen} />` 与 `<TopBar onOpenEditorial={...} />`）
  5. `scripts/v37/render-editorial-gallery.mjs`（新建）
- **严禁触碰黑名单**：`packages/graphic-engine/**`、`apps/workbench/src/v37/studio/**`、`rust/**`、`packages/mcp-server/**`、`tests/**`、`skills/**`、`docs/**`、`assets/**`。

## 3. 现状与精确代码锚点
- `apps/workbench/src/components/TopBar.tsx:28-30` 与 `:219-224`：目前顶栏模式组有「工作台项目」「活体组件库」「创作工程」，紧跟其后新增「平面母版」按钮即可（不得改动现有 3 个按钮的精确文案与 `aria-pressed`！）；
- `apps/workbench/src/App.tsx:131-132` 与 `:710-715`：目前支持 `?studio=...` 启动 `StudioOpen` 并挂起 `PreviewStage`；仿照同一模式支持 `?editorial=...`（如 `?editorial=ark-chronos`、`?editorial=kinetic-collage`、`?editorial=anime-duality`）打开 `<EditorialStudio />` 并挂起后台 3D iframe！
- 重要静态资源加载提示：`EditorialStudio` 位于前端 Vite 构建内，需支持将 `assets/v37/editorial/*.png` 静态打包（或通过 Vite `?inline` / URL import 从 `../../../../../assets/v37/editorial/*.png` 或相对路径加载，先检查 `apps/workbench/vite.config.ts` 允许的 `fs.allow` 或采用 `new URL` 相对导入，确保 `pnpm --filter @kaiwu/workbench build` 离线打包后 4 张默认透明主体图 100% 内嵌/可用、无需外网也不 404！）。

## 4. 精确功能与视觉契约
1. **`EditorialStudio.tsx` 沉浸式三栏专业平面母版实验室**：
   - 全视口 `100vw × 100dvh` `<dialog className="kw-editorial-studio" aria-label="平面母版实验室">`（保留 `showModal()`、Escape 退出与焦点归还）；
   - **48px 顶栏**：左：`● 开物 v3.7` + `平面母版实验室` + 当前母版徽标；中：**4 画幅一键切换胶囊**（`3:4 竖版`、`16:9 宽屏`、`1:1 方图`、`9:16 封面`）；右：`导出 PNG`、`导出离线 HTML`、`导出 JSON`、`返回工作台`；
   - **左栏（264px）**：
     - **3 大复刻旗舰母版卡片**（`舟式美学 · 时序流转`、`故障拼贴 · 失真重构`、`二次元双态 · 甜蜜偏执`），带风格标签与选中态左蓝指示条；
     - **EU 骨相与锁区清单**：直观展示当前母版的 `euNodes`（L0–L2，用锁图标标出 `LOCKED` 主体锁区）与已激活的 12 原语徽章列表；
   - **中区主舞台（`minmax(0, 1fr)`）**：
     - 点阵专业画布背景（浅色 `#E9EDF2` / 深色 `#0F1218`），居中渲染 `renderEditorialSvg(spec, assets)` 实时预览（柔和卡片阴影，自动等比适配视口，绝不溢出！）；
     - 舞台顶部或底部浮动轻量胶囊：若当前母版支持双态（`anime-duality`），显示醒目的 **「甜美闭眼 ↔ 偏执睁眼」双态一键切换按钮**；显示 **「暗黑 / 撞色 / 极光反相」极性一键切换按钮**；
   - **右栏（340px，零核准码 60fps 实时调参）**：
     - **文案区**：主标题、副标题、后景巨幅穿插字、英文副标、倾斜/卡片微字、序号印章（实时输入即刻重绘）；
     - **配色与极性区**：撞色取色器 + 快捷色板预设（克莱因蓝 `#1B3BFF`、警戒明黄 `#FFD400`、冰青 `#00C2D1`、炽红 `#E62020`、绯粉 `#FF4F8B`、霓虹紫 `#7B2EFF`）；
     - **通解原语滑块区**：半调网点密度（0–100%）、故障切片强度（0–100%）、刻度星盘不透明度（0–100%）、漂浮粒子/飞鸟/果冻桃心数量（0–24）、后景巨字缩放、主体缩放、随机分布种子刷新按钮；
     - **替换本机主体图**：上传本机 PNG/JPG/WebP（自动 FileReader 转 Data URI 替换主图或双态图，一键重置回默认 `gflow` 透明主体图！）；
     - **实时锁区与审计条**：实时显示 `auditEditorialSpec(spec)` 结果（锁区数量、零外网确认、通过徽章）。
   - **高清 PNG 导出实现**：将当前 SVG 序列化为 `Blob` → `Image` 绘制到真实目标像素分辨率的离屏 `<canvas>`（如 `900×1200` 或 `1280×720`）→ `toBlob('image/png')` 触发浏览器原生下载！
2. **`scripts/v37/render-editorial-gallery.mjs`（8 图实机渲染与验证脚本）**：
   - CLI：`node scripts/v37/render-editorial-gallery.mjs --out <OUT_DIR> [--bin <KAIWU_EXE>]`（支持 `--help`）；
   - 读取 `assets/v37/editorial/{chronos-wings,fracture-bust,duality-sweet,duality-obsess}.png` 及 `assets/v37/showcase/industrial-hero.png` 转 base64 Data URI；
   - 调用 `@kaiwu/graphic-engine/editorial` 编译生成以下 **7 套独立离线 HTML + SVG**，启动真实 Chrome 阻断一切外网请求，按各自原生宽高比高质量截图，再起隔离 `kaiwu.exe workbench` 实拍第 8 张 **工作台 1440×900 真实界面截图**：
     1. `01_ark_chronos_replica.png` + `.html`（舟式美学《时序·流转》默认复刻，`3:4`）
     2. `01_ark_chronos_generalized.png` + `.html`（舟式美学通解泛化：换用 `industrial-hero.png` CNC 谐波减速器 + 冰青色相 `#00D4E5` + 文案《精密 / 纪元》+ `CHRONO GEAR`）
     3. `02_kinetic_collage_yellow.png` + `.html`（故障拼贴《SOLAR FRACTURE / 失真重构》明黄黑底 `vivid` 复刻，`3:4`）
     4. `02_kinetic_collage_inverted.png` + `.html`（故障拼贴极光白底 `inverted` 反相泛化 + 蓝紫电光色板 + 文案《AURORA VOID / 极光反相》）
     5. `03_anime_duality_sweet.png` + `.html`（二次元情绪 KV《CHERRY KISS》State A `sweet` 甜美闭眼复刻，`16:9`）
     6. `03_anime_duality_obsess.png` + `.html`（二次元情绪 KV《CHERRY KISS》State B `intense` 偏执睁眼双态复刻，`16:9`）
     7. `03_anime_duality_generalized.png` + `.html`（二次元情绪 KV 通解泛化：霓虹夜色相 `#101638` + `#FF2E93`/`#38BDF8` + 中文主标《星夜悸动》+ 后景字 `星夜` + `1:1` 方图重排！）
     8. `04_workbench_editorial_studio.png`（启动隔离工作台直达 `/?editorial=anime-duality`，1440×900 实拍工作台三栏平面母版实验室，并测冷开时间！）
   - 校验全部 8 项：`consoleErrors=[]`、`pageErrors=[]`、`externalRequests=[]`、`horizontalOverflowPx===0`，写出 `<OUT>/editorial-gallery-report.json` 并关闭所有子进程！

## 5. 逐步施工步骤
1. 检查 `apps/workbench/vite.config.ts`（只读），确认静态 PNG 导入方式；
2. 编写 `apps/workbench/src/v37/editorial/EditorialStudio.tsx` 与 `editorial.css`；
3. 更新 `TopBar.tsx` 与 `App.tsx` 接入「平面母版」入口与 `?editorial=` 直达；
4. 编写 `scripts/v37/render-editorial-gallery.mjs`；
5. 运行轻量语法检查，提交干净 commit 回报 `ctrl-kw37`（若因 `kw37e-engine` 尚未合入导致本地 `typecheck` 缺 `@kaiwu/graphic-engine/editorial`，可在回执中明确说明并保证其余代码零语法错，由 `ctrl-kw37` 合入 `kw37e-engine` 后立即通过 Tier 0 完整 `typecheck` & `build`！）。

## 6. 边界条件与严禁事项
- 严禁触碰 `apps/workbench/src/v37/studio/**` 中任何已有文件；
- `App.tsx` 与 `EditorialStudio.tsx` 必须保持 SSR 无 `window` 安全（不破坏 `server-security.test.ts`）；
- 严禁启常驻服务或占固定端口。

## 7. 轻量自检指令（≤ 30 秒）
```powershell
node --check scripts/v37/render-editorial-gallery.mjs
pnpm exec vitest run apps/workbench/tests/server-security.test.ts
```

## 8. 完工回执格式
提交干净 commit 后发 `worker_done` 给 `ctrl-kw37`，附分支名、commit SHA、`git diff --stat` 与轻量自检结果。
