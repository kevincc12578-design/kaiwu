# 施工蓝图 01：专业三栏工作室重构与 v3.7 视觉升级（`kw37b-ui`）

## 1. 任务目标与执行配置
- **唯一目标**：将开物 v3.7 创作工程界面（`StudioOpen` 海报/错题本与 `StandardStudio` 标准多渠道工程）重构为 **100vw × 100dvh 沉浸式专业三栏设计工作台**，消灭顶部外露 `v3.6` 顶栏、消灭 `StandardStudio` 上下重复双画布与满屏原生 `<details>` 堆砌、让错题本首屏一目了然可见、升级工作台视觉品牌至 `v3.7`，并 **100% 兼容所有既有 E2E DOM/ARIA 选择器**。
- **执行配置**：`--agent codex --model gpt-6.3-astra --effort medium`，服务档锁定 `default`（禁加速）。

## 2. 文件边界
- **必读上下文（只读）**：
  - `docs/specs/changes/kw37-polish-b/SPEC_00_MASTER_CONTRACT.md`
  - `apps/workbench/src/styles.css`（复用 `--kw-*` 主题变量）
  - `apps/workbench/src/v37/studio/authoring/PosterDelivery.tsx`、`apps/workbench/src/v37/studio/standard/panels.tsx`、`apps/workbench/src/v37/knowledge/Notebook.tsx`（仅只读确认类名与 DOM 结构）
- **独占可写白名单（仅可改以下 13 个文件）**：
  1. `apps/workbench/index.html`
  2. `apps/workbench/src/components/TopBar.tsx`
  3. `apps/workbench/src/v37/studio/StudioOpen.tsx`
  4. `apps/workbench/src/v37/studio/studio-open.css`
  5. `apps/workbench/src/v37/studio/GraphicStudio.tsx`
  6. `apps/workbench/src/v37/studio/graphic.css`
  7. `apps/workbench/src/v37/studio/authoring/Editor.tsx`
  8. `apps/workbench/src/v37/studio/authoring/PosterReview.tsx`
  9. `apps/workbench/src/v37/studio/standard/index.tsx`
  10. `apps/workbench/src/v37/studio/standard/standard.css`
  11. `apps/workbench/src/v37/studio/standard/Channels.tsx`
  12. `apps/workbench/src/v37/studio/batch/workspace.css`
  13. `apps/workbench/src/v37/providers/providers.css`
- **严禁触碰黑名单**：`apps/workbench/src/App.tsx`、`PreviewStage.tsx`、全部 `rust/**`、`tests/**`、`docs/**`、`package.json`、`assets/**`。

## 3. 现状与精确代码锚点
- `apps/workbench/index.html:14`：`<title>开物 v3.6 · 三域隔离实时调参工作台</title>` → 改为 `开物 v3.7 · 平面与空间设计工程工作台`
- `apps/workbench/src/components/TopBar.tsx:198`：版本徽章硬编码 `v3.6` → 改为 `v3.7`（保留第 62-63 行 `standard_v36` / `flagship_strict_v36` 策略枚举键与标签）
- `apps/workbench/src/v37/studio/studio-open.css:28`：`.kw-studio-open.poster-open { width:calc(100vw - 20px); max-height:96dvh; padding:12px }` —— 导致顶部露出 v3.6 旧顶栏与红黄徽章
- `apps/workbench/src/v37/studio/standard/standard.css:19`：`.kw-studio-open.standard-open { width:calc(100vw - 20px); max-height:96dvh; padding:12px }` —— 同样露出顶栏
- `apps/workbench/src/v37/studio/standard/index.tsx:193-204`：把 `<Channels>`、`<VerificationPanel>`、`<DeliveryButtons>`、`<details open><summary>扩展效果预览...</summary><Preview/></details>` 全竖着堆在 `<GraphicStudio>` 上方，造成上下双画布并把真正的编辑画布挤出首屏
- `apps/workbench/src/v37/studio/StudioOpen.tsx:103-110`：把 `<ProviderPanel>` 和 `<BatchWorkspace>` 竖着铺在 `<GraphicStudio>` 下面拉长整页
- `apps/workbench/src/v37/studio/authoring/Editor.tsx:52-79`：右侧检查器把 `poster-edit`、`Rehearsal`、`VerificationPanel`、`PosterDelivery`、`PosterReview`（含错题本）全部无样式竖排，导致 `kbwire-demo` 打开时首屏完全看不到错题本

## 4. 精确视觉与交互契约（零省略）
1. **全视口沉浸式工作室壳体（`poster-open` 与 `standard-open`）**：
   - 当工程已打开（`.kw-studio-open.poster-open` 与 `.kw-studio-open.standard-open`），`<dialog>` 设为全屏贴边沉浸布局：
     - `inset: 0; width: 100vw; height: 100dvh; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; border-radius: 0; overflow: hidden; display: grid; grid-template-rows: 48px minmax(0, 1fr); background: var(--kw-studio-bg, #F3F4F6);`
   - 保留 `<dialog>` 元素的 `showModal()`、`aria-labelledby`、`aria-label`、Escape 关闭与焦点归还；
   - **重要**：未打开工程时的选择/新建弹窗（不带 `.poster-open` / `.standard-open` 的 `.kw-studio-open`）保持优雅居中卡片弹窗样式（`width: min(620px, calc(100vw - 32px))`，精致圆角 14px，清晰层次，内嵌表单网格整齐）。
   - **保留错误条选择器**：`.poster-open > [role=alert]` 在出错时作为直接子元素置顶悬浮或占 1 行醒目告警条（不得嵌套进内层 div 破坏 `>` 直接子选择器！）。
2. **48px 专业顶栏（Header）**：
   - 浅色底 `#FFFFFF` / 深色底 `#151820`，底边 `1px solid #E2E6EC` / `#262B36`，水平 flex 居中对齐，`padding: 0 16px`；
   - 左区：品牌圆点 + `开物 v3.7` 徽标 + `<h2>`（`创作工程` / `标准图形工程`）+ `<strong>` 修订胶囊（保留 `view.projectId` + `修订 N` 文案供 `.poster-open header strong` / `.standard-open header strong` 匹配）；
   - 右区：精炼次级按钮（「切换工程」「重新读取」「返回工作台」或「恢复上一版」「返回」），精致圆角 7px、高度 30px、清晰的 hover 与 `:focus-visible`。
3. **`GraphicStudio` 三栏专业布局与舞台升级**：
   - 新增可选 props `stageHeaderExtra?: ReactNode` 与 `inspectorBanner?: ReactNode`（见 `SPEC_00` 第 4 节）；
   - `.gs` 撑满剩余全部高度（`display: grid; grid-template-rows: 42px minmax(0, 1fr) 28px; height: 100%; min-height: 0; overflow: hidden;`）；
   - `.gs-tools`（42px 顶部精炼工具栏）：背景 `#FFFFFF` / `#151820`，底边 `1px solid`，控件按功能轻微分组（画板选择 | 缩放胶囊 `- 100% +` | 交互模式 `平移/吸附` | 层级与撤销），右端承载 `stageHeaderExtra`；
   - `.gs-layout`（`grid-template-columns: 256px minmax(0, 1fr) 348px; height: 100%; min-height: 0; overflow: hidden;`；断点 `1279px` / `899px` 保持响应式切换且无横向溢出）；
   - `.gs-stage`（中区唯一主画布舞台）：
     - 浅色背景 `#E9EDF2` + `radial-gradient(#CBD2DC 1px, transparent 1px)`（`background-size: 16px 16px`）；深色背景 `#0F1218` + `radial-gradient(#232936 1px, transparent 1px)`；
     - `padding: 24px; display: flex; align-items: center; justify-content: center; overflow: hidden; min-height: 0;`
     - `svg[data-testid="kw37-board"]` 呈现清晰的工业级白画板卡片感（`filter: drop-shadow(0 12px 28px rgba(15, 23, 42, 0.10)) drop-shadow(0 1px 3px rgba(15, 23, 42, 0.06))`），唯一主画板居中舒展；
   - `.gs-layers`（左栏 256px）：独立垂直滚动，优雅图层行样式（选中态左蓝条 `#1358B3` + 柔和 `#EEF5FF` 背景，细圆角 6px，清晰分层缩进）；
   - `.gs-inspector`（右栏 348px）：独立垂直滚动，左边框 `1px solid`，内部采用清晰卡片分组间距（12px）与细滚动条；顶部可固定展示 `inspectorBanner`；
   - 底部 28px 精致状态栏（`[role="status"]`）：单行显示选中层数、画布提示、修订号，视觉轻盈不抢戏。
4. **`StandardStudio`（`standard/index.tsx` & `standard.css` & `Channels.tsx`）彻底消灭双画布**：
   - 移除画布上方竖排堆叠的 4 大块！重新排布如下：
     - **顶栏或 `stageHeaderExtra`**：放精炼单行 `<DeliveryButtons />`（保留 `aria-label="工程与交付"` 及其内 `工程另存为 / 导出 PNG / 导出 JPG / 导出 SVG` 全部按钮！）+ 当 `advanced` 为真时，把「扩展效果预览」改为**默认折叠的紧凑胶囊 `<details className="kw-ext-preview-drawer">`**（去掉 `open` 属性！展开时以右上角精致悬浮浮层卡片预览 `<Preview a={current} board={board}/>`，严禁默认铺开形成第二块重复画布！）；
     - **右栏顶部（传入 `inspector` 或 `inspectorBanner`）**：放置精炼手风琴卡片 `<Channels .../>`（保留 `.channel-tools` 与 `.channel-tools > summary` 及全部按钮文案）和 `<VerificationPanel .../>`，紧随其后是文字/对象/高级排版/曲线蒙版/限定区域重绘面板；
     - **左栏（传入 `assets`）**：紧凑折叠的「导入分层 SVG」「本机品牌草稿」位于图层列表下方或上方紧凑卡片中，避免挤压图层行。
   - **自检硬指标**：打开 `std-test r3` 或 `std-test r9` 时，视口内仅可见 **1 块清晰居中的主画布**（`visibleCanvases === 1`），无上下双画布分裂！
5. **`StudioOpen`（`StudioOpen.tsx` & `Editor.tsx` & `PosterReview.tsx`）三栏收口与错题本首屏可见**：
   - 将原先铺在 `<GraphicStudio>` 底部撑破页面的 `<ProviderPanel>` 与 `<BatchWorkspace>` 收纳到全屏工作室底部的紧凑停靠区 `.kw-studio-dock`（固定柔和底栏，含两个紧凑 `<details>` 胶囊条，保持 `.kw-batches` 与 `summary` 直接可见可点击，展开时在 `max-height: 42vh; overflow: auto;` 内清晰滚动，收起时仅占 ~38px 绝不撑出滚动条！）；
   - 在 `Editor.tsx` 右栏顶部（通过 `inspectorBanner`）提供 **4 枚轻量平滑滚动锚点胶囊**（「内容」「错题本」「核验」「交付」）+ **未结案错题醒目摘要提示**（从 `PosterReview` 或当工程号含 `kb` / `notebook` 或已登记错题数 > 0 时，高亮提示「错题本 · N 条待复核」并在 `kbwire-demo` 打开时平滑定位/置顶展示错题本核心区块，使 `Preview-Notebook.png` 首屏直观看到错题本与复测状态，**同时绝不使用 `display:none` 隐藏任何右栏控件**，确保 `C08/trial.mjs`、`KBWIRE/workbench.mjs`、`BATCHAPP/trial.mjs` 全部按钮始终在 DOM 中可见可点！）；
   - 美化 `.poster-assets`（左栏顶部素材缩略图卡片，清晰展示 `product.hero` 真产品图 + 锁定状态徽章）和 `.poster-edit`（精致卡片容器、输入框与主操作按钮，底栏粘性「审阅并保存 / 撤销上次保存」）。
6. **契约冲突熔断条款**：若某个既有子组件（如 `BatchWorkspace` / `ProviderPanel` / `PosterDelivery`）的 DOM 要求与上述布局冲突，严禁删改其业务语义或破坏选择器，应优先调整外层容器 CSS 或 `ask` 管控确认。

## 5. 逐步施工步骤
1. 更新 `apps/workbench/index.html` 与 `apps/workbench/src/components/TopBar.tsx` 版本显示为 `v3.7`。
2. 升级 `apps/workbench/src/v37/studio/GraphicStudio.tsx` 与 `graphic.css`：新增 `stageHeaderExtra` / `inspectorBanner` 插槽、专业点阵主舞台、精致三栏与响应式断点样式。
3. 重构 `apps/workbench/src/v37/studio/standard/index.tsx`、`standard.css`、`Channels.tsx`：全视口沉浸式三栏、消除重复双画布（扩展预览默认收起胶囊）、交付条进顶栏/工具栏、渠道与核验进右栏紧凑卡片。
4. 重构 `apps/workbench/src/v37/studio/StudioOpen.tsx`、`studio-open.css`、`authoring/Editor.tsx`、`authoring/PosterReview.tsx`、`batch/workspace.css`、`providers/providers.css`：全视口沉浸式三栏、底部停靠抽屉收拢 `ProviderPanel`/`BatchWorkspace`、右栏锚点导航条 + 错题本首屏可见摘要与置顶优化、保留全部 E2E 选择器。
5. 运行轻量自检，确保零 TypeScript 错误、零 Vite 构建错误，提交干净 commit 并回报 `ctrl-kw37`。

## 6. 边界条件与严禁事项
- 严禁修改黑名单内文件；严禁在 CSS 中将 `.kw-batches`、`PosterDelivery`、`PosterReview`、`Channels` 等 E2E 交互区设为 `display: none` 导致 Playwright 找不到按钮；
- 严禁启用常驻开发服务器、严禁跑 Rust 全仓构建或全量 19 项回归测试；
- 所有新增文字使用简体中文，保持浅/深双主题下对比度 ≥ 4.5:1。

## 7. 轻量自检指令（≤ 60 秒）
```powershell
pnpm --filter @kaiwu/workbench typecheck
pnpm --filter @kaiwu/workbench build
```

## 8. 完工回执格式
完成后在本施工分支执行干净 `git commit`，向 `ctrl-kw37` 发送 `worker_done` 附：
- 分支名与 commit SHA；
- `git diff --stat`；
- `typecheck` 与 `build` 真实退出码及保留 E2E 选择器自查确认。
