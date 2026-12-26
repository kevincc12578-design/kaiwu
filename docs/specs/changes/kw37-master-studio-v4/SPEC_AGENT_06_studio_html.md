# 施工单 06：可编辑多图层画布编辑器 + Live2D 舞台 + 风格 DNA 实验室 + 单文件 HTML 封装（`kw37v4-studio-html` · Wave 2）

## 1. 任务目标与模型约束
- **唯一目标**：在 Wave 1 全部 5 路合入之后，将 `EditorialStudio` 与单文件离线 HTML 封装器全面升级为真正的**开物 v3.7 平面与 Live2D 创作工作室**——支持 16 套全集母版按家族切换、**画布直接点击选中任意图层鼠标拖拽移动/缩放/旋转**、每层真实混合模式（`difference/screen/multiply/...`）与独立属性精调、Live2D 60fps 播放/时间轴/参数滑块/WebM 视频导出、拖入任意参考图一键「识别风格 DNA → 裂变再创造」、并一键打包输出零后端双击即开的 `D:\orca库\开物v3.7\build\开物v3.7-平面与Live2D创作工作室.html`。
- **执行配置**：`codex` / `gpt-6.3-astra` / `medium` / 标准服务档 `default`。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`apps/workbench/src/v37/editorial/{EditorialStudio.tsx,editorial.css,standalone.tsx}`、`scripts/v37/{build-standalone-editorial-html.mjs,render-editorial-gallery.mjs}`
- **独占写入白名单**：
  - `apps/workbench/src/v37/editorial/EditorialStudio.tsx`
  - `apps/workbench/src/v37/editorial/editorial.css`
  - `apps/workbench/src/v37/editorial/standalone.tsx`
  - `apps/workbench/src/v37/editorial/LayerCanvasStage.tsx`（新建）
  - `apps/workbench/src/v37/editorial/LayerInspectorPanel.tsx`（新建）
  - `apps/workbench/src/v37/editorial/StyleDnaLabPanel.tsx`（新建）
  - `apps/workbench/standalone-editorial.html`
  - `scripts/v37/build-standalone-editorial-html.mjs`
  - `scripts/v37/render-editorial-gallery.mjs`
  - `skills/kaiwu-workbench/SKILL.md`
  - `skills/kaiwu-workbench/references/editorial-poster-sop.md`
  - `skills/kaiwu-workbench/references/cli-and-rules.md`
- **严禁触碰**：`packages/**`、`rust/**`、`tests/v37/D07/**`、冻结目录、v3.6 模板。

## 3. 专业级交互与视觉设计规格（工业级设计工具美学，零溢出）

### A. 三栏布局与零学习成本体验
1. **顶栏（克制单行）**：
   - 左：`开物 v3.7 平面与 Live2D 创作工作室` + 模式切换胶囊：**「16 套母版复刻」** | **「风格识别再创造」** | **「Live2D 动效舞台」**；
   - 中：画幅切换 `3:4` / `16:9` / `1:1` / `9:16` / `21:9` + 撤销/重做（`Ctrl+Z / Ctrl+Y`）；
   - 右：导出按钮组：**导出 PNG** · **导出 SVG** · **导出离线动态 HTML** · **导出 WebM（Live2D 模式）** · **导出/导入工程 JSON**。
2. **左栏（两段式：母版库 + 真·PS 图层堆栈）**：
   - 上段 **16 套母版库**：带 3 个分类筛选标签 **`舟式美学 (4)`** | **`概念拼贴 (11)`** | **`Live2D (1)`**，懒加载缩略图避免冷开卡顿；
   - 下段 **真·PS 顺序可编辑图层堆栈（顶 → 底）**：
     - 顶部快捷操作栏：`+ 文字层` / `+ 色块层` / `+ 图片层` / `重置`；
     - 每行显示图层类型徽标 + 真实中文名 + 当前混合模式角标（如 `差值`、`滤色`）+ `↑` / `↓` / `👁` / `🔒` / `🗑`；点击行高亮选中并与中央画布双向联动！
3. **中央画布舞台（`LayerCanvasStage.tsx`）**：
   - **直接交互操控**：点击画布上任意可见非锁图层即可选中，显示精确蓝色包围框与 4 角缩放手柄 + 旋转手柄；按住拖拽实时更新 `transform.x / y`（带中心中轴吸附线！），支持方向键 1px 微调、`Delete` 删非锁层；
   - **Live2D 实时舞台条（当处于 Live2D 模板或开启动效时显示）**：
     - 60fps `requestAnimationFrame` 驱动 `evaluateLive2DState` + `applyLive2DStateToDoc`；
     - 底部悬浮控制条：播放/暂停按钮、时间轴进度滑块 `0.00s / 7.13s`、表情预设切换（`甜蜜偏执循环` / `甜美闭眼` / `偏执心瞳`）、鼠标 3D 视差开关。
4. **右栏检查器（`LayerInspectorPanel.tsx` & `StyleDnaLabPanel.tsx`）**：
   - **图层精调模式**：
     - 几何位置 `X / Y / W / H / 旋转° / 不透明度%` + **混合模式下拉框（正常 / 差值 difference / 正片叠底 multiply / 滤色 screen / 叠加 overlay / 排除 exclusion / 颜色减淡 color-dodge）**；
     - 若选中 `subject-image`：置顶「拖入/替换主图 + 智能去背开关 + 灵敏度/羽化滑块 + 下载透明主体 PNG + 轮廓描边（颜色/偏移/粗细）」；
     - 若选中文字/卡片/弹窗/播放卡/原语层：直出对应文案、字体、字号、配色、密度与种子控件；
   - **风格 DNA 识别再创造模式（`StyleDnaLabPanel.tsx`）**：
     - 虚线拖拽区：拖入任意本地参考海报 PNG/JPG/WebP → 毫秒级展示 **12 维风格 DNA 卡片**（提取的 5 色色卡、构图骨架标签、纹理指数条、推荐混合模式、最相似的 Top-3 母版及中文理由）；
     - 下方用户内容区：上传自己想做海报的产品/角色图（自动智能去背）+ 填主标题/副标题/后景巨字 → 点击 **「按此风格一键再创造」** 立即生成全新可编辑多图层文档，支持点击 **「再裂变一版（换构图种子）」** 与 **「导出风格基因 JSON」**！

### B. 单文件离线 HTML 封装器与全集实拍验证脚本
1. 更新 `scripts/v37/build-standalone-editorial-html.mjs`：默认输出 `D:\orca库\开物v3.7\build\开物v3.7-平面与Live2D创作工作室.html`，静态扫描零外网脚本/样式，确保 IIFE 在 Chrome `file://` 协议下 `<= 400ms` 秒开零报错。
2. 更新 `scripts/v37/render-editorial-gallery.mjs`：
   - 输出 **16 套母版全集高清拼图与独立单图**（至 `D:\orca库\开物v3.7\build\Kaiwu-v3.7-Editorial-V4\`）；
   - 实拍 **Live2D 3 个时间点帧（`0.14s` / `2.85s` / `5.70s`）** 并写入帧 SHA-256 互异断言；
   - 实拍 **风格 DNA 识别再创造全链路**（在 `file://` 单文件 HTML 中真实上传参考图 + 上传未去背工业品 → 识别 12 维 DNA → 点击一键再创造 → 拖拽移动文字图层 → 拍下 `studio_v4_style_create.png`）；
   - 生成人类易览的交互式总览页 `D:\orca库\开物v3.7\build\开物v3.7-全量复刻与风格创造验收.html`。
3. 同步更新 `skills/kaiwu-workbench/{SKILL.md,references/editorial-poster-sop.md,references/cli-and-rules.md}`（**严守 `check:arch` 锚点：`<!-- kaiwu-version: 3.6.0 -->`、`4360`、`4361`、`kaiwu-mcp`**）。

## 4. 极轻自检（≤ 30 秒）
1. `pnpm --filter @kaiwu/workbench typecheck`
2. `pnpm check:arch`
3. `node --check scripts/v37/build-standalone-editorial-html.mjs`
