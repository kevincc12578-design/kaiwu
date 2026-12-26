# 施工蓝图 01：平面视觉通解引擎、12 枚构成原语与 3 大顶级复刻母版（`kw37e-engine`）

## 1. 任务目标与执行配置
- **唯一目标**：在 `packages/graphic-engine` 内构建开物 v3.7 旗舰级**平面视觉通解引擎（`@kaiwu/graphic-engine/editorial`）**，从 3 组真实顶级设计样板抽象出 **12 枚可复用构成原语** 与 **3 套高保真、高审美、全参数化的复刻母版（`ark-chronos`、`kinetic-collage`、`anime-duality`）**，支持任意换文案、换色板/明暗反相极性、换主体图、切 4 种画幅（`3:4`/`16:9`/`1:1`/`9:16`）与双态切换，并输出 100% 离线自包含的高保真 SVG 与可交互 HTML。
- **执行配置**：`--agent codex --model gpt-6.3-astra --effort high`，服务档锁定 `default`（禁加速）。

## 2. 文件边界
- **必读上下文（只读）**：
  - `docs/specs/changes/kw37-editorial-v1/SPEC_00_MASTER_CONTRACT.md`（严格照抄冻结的全部类型、枚举、函数名与色板规范！）
  - `assets/v37/editorial/manifest.json`（确认 4 张透明 RGBA 主体尺寸与文件名）
  - `packages/graphic-engine/tsconfig.json`
- **独占可写白名单（仅可改/建以下 7 个文件）**：
  1. `packages/graphic-engine/package.json`（仅增加 `"./editorial": "./src/editorial.ts"`）
  2. `packages/graphic-engine/src/editorial.ts`（新建总导出入口）
  3. `packages/graphic-engine/src/editorial/schema.ts`（新建类型、常量、校验与 `auditEditorialSpec`）
  4. `packages/graphic-engine/src/editorial/primitives.ts`（新建 12 枚参数化 SVG/CSS 视觉构成原语）
  5. `packages/graphic-engine/src/editorial/templates.ts`（新建 3 大复刻母版工厂、`listEditorialTemplates`、`createEditorialSpec`、`applyPolarityPreset`）
  6. `packages/graphic-engine/src/editorial/render.ts`（新建 `renderEditorialSvg` 与 `renderEditorialHtml`）
  7. `tests/v37/EDITORIAL/engine.test.ts`（新建定向单测，验证 3 母版复刻、换料换文案换极性泛化、4 尺寸重排、双态切换、零外网与锁区审计）
- **严禁触碰黑名单**：`apps/**`、`rust/**`、`packages/mcp-server/**`、`skills/**`、`scripts/**`、`docs/**`、`assets/**`。

## 3. 现状与精确代码锚点
- `packages/graphic-engine/package.json:6-17`：当前导出 `./archive`、`./typography`、`./variants` 等 10 个子路径，缺少 `./editorial`；
- 现有 `apps/workbench/src/v37/studio/templates/project.ts` 仅支持单色底 + 矩形图 + 禁重叠文字，完全无法表达现代顶级海报的 **5 层景深穿插、半调网点、像素故障切片、罗马星盘刻度、中/日竖排、后景巨字描边穿插、发光果冻贴纸与双极反相**；本模块正是把这些能力沉淀为开物 v3.7 通用视觉内核！

## 4. 精确接口与高审美视觉渲染契约（零省略，必须达到艺术品级精致度！）
1. **严格遵循 `SPEC_00` 第 3.1 / 3.2 节的全部导出类型与函数签名**（零重命名、零缺字段）。
2. **12 枚构成原语必须个个精雕细琢（`primitives.ts`）**：
   - 使用确定性伪随机数（基于 `spec.knobs.seed` 的 mulberry32）保证同参 100% 确定性复现；
   - **`DepthStack`**：严格渲染 5 个具名 `<g data-eu-id="..." data-layer-role="...">` 分层容器：`backdrop` → `bgTypography` → `midSubject`（标注 `data-eu-mutable="LOCKED"`）→ `fgAccent` → `fgTypography`；
   - **`HalftoneMatrix`**：基于 SVG `<pattern>` 与渐变蒙版生成的真半调圆点/菱形网点矩阵（根据 `halftoneDensity` 控制点径与覆盖区，带柔和径向衰落，不喧宾夺主）；
   - **`GlitchSlice`**：将主体图或背景局部通过多个错位 `<clipPath>` 条带进行水平微偏移 + 青/黄/红单通道微色散叠层（`glitchIntensity === 0` 时零偏移，`> 0` 时呈现凌厉的故障拉丝/撕裂切片感）；
   - **`AstrolabeDial`**：舟式美学精密双环天文钟盘（含 12 宫罗马数字 `I..XII`、60 细刻度短线、精密经纬同心虚线圆环、四角十字准星 `+`、对角细指示线与微坐标标尺）；
   - **`VerticalCalligraphy`**：高韵味中/日竖排大字原语（逐字垂直排布 + 精致衬线宋体栈 `"Songti SC", "Noto Serif SC", "STSong", "SimSun", Georgia, serif` + 可控字距与微弱金属/发光外晕 + 精致竖细线与侧边微英文字 `TIME HAS ITS ORDER`）；
   - **`StrokedBackdropType`**：后景巨幅倾斜粗体描边字（默认 `-7deg` 倾斜，超粗无衬线/日文黑体栈 `"Hiragino Sans", "Yu Gothic", "Microsoft YaHei", "Noto Sans SC", sans-serif`，**多层绘制**：底层硬偏移深阴影 `#3A0E05` → 中层宽白/亮色描边 `stroke-width: 14px; paint-order: stroke fill; stroke-linejoin: round;` → 表层深邃实心填色 `#140B09` + 微弱高光切线），在主体两侧舒展横跨画幅并从透明主体背后优雅穿过！
   - **`EditorialSerifLockup`**：前景重叠雕花衬线主标（如 `CHERRY` / `KISS` 两行微叠、极紧行距 `0.82`、高级衬线字体栈 `"Didot", "Bodoni MT", "Playfair Display", "Times New Roman", "Songti SC", Georgia, serif`、亮白渐变填充 + 精细暗描边与立体投影）+ 右侧斜体花体英文副标（`"Brush Script MT", "Snell Roundhand", "Segoe Script", Georgia, italic`）；
   - **`GlassCardOverlay`**：工业级磨砂毛玻璃信息浮窗/音乐卡片（半透明微光边框 `rgba(255,255,255,0.28)` + 内柔和渐变底 + 左侧高亮明黄/撞色微型专辑封面方块 + 曲目标题 + 精细播放进度条与 `◀ ▶` 控件图标）；
   - **`LuminousStickerField`**：
     - 面向 `anime-duality`：绘制多枚环绕人物但**严格避开面部中心安全椭圆**的**半透明发光果冻立体桃心**（每枚桃心使用独立径向高光渐变 + 亮粉外光晕滤镜 + 内部月牙形镜面反光高光弧 + 随机倾斜角与景深大小层级，部分小桃心带暖金/透明玻璃质感，极大还原《CHERRY KISS》神韵！）；
     - 面向 `ark-chronos`：绘制高对比精致**飞鸟剪影群**与几何星芒菱形，分布于主体左上/右上与底部留白区形成绝佳疏密对比；
     - 面向 `kinetic-collage`：绘制**像素故障光块、星轨弧线、月相序列圆与光晕闪星**。
   - **`InvertedPolarityTheme`**：为 3 套母版提供精准的 `dark` / `vivid` / `inverted` 极性预设（尤其 `kinetic-collage` 切 `inverted` 时呈现类似样板 2 图 7/12 的**纯白极光纸底 `#F5F7FB` + 蓝紫电光丝带与半调反相**，视觉对比极其惊艳！）。
   - **`DualityStateSwitch`**：在 `renderEditorialSvg` 中根据 `dualityState` 切换主体（当 `secondaryDataUri` 存在且为 `intense` 时切换至 State B，且在 `renderEditorialHtml` 开启 `interactiveControls: true` 时提供精致悬浮切换条，支持一键无闪烁切换 `甜美闭眼 ↔ 偏执睁眼` 与 `极性切换`，遵循 `prefers-reduced-motion`！）。
   - **`SubjectLockZone`**：在 SVG 中为主体区域标定 `data-eu-id="eu_L1_subject_lock"` 与 `data-eu-mutable="LOCKED"`，确保 `auditEditorialSpec` 校验核心主体尺寸与位置严格落在画布安全约束内、无外部 URL、文字非空。
3. **3 大母版精细构图契约（`templates.ts` & `render.ts`）**：
   - **`ark-chronos`（默认 `3:4`，`900×1200`）**：
     - 顶/底 24px 精密战术坐标标尺线 + 微码 `ARK-01 // 05.30`；
     - 左上大幅竖排古韵宋体「时序」（主字号 104px，旁配微英文字 `TIME HAS ITS ORDER` 与细纵线），右下错落竖排「流转」（主字号 104px），形成绝妙对角张力；
     - 中下层 `AstrolabeDial` 大型罗马数字双环星盘 + 右上倾斜 `-10deg` 的高饱和克莱因蓝 `#1B3BFF` 矩形色块贴片（内含倾斜排布的高密度微字 `microNote`）穿过羽翼后景与前景边缘；
     - 中心 `midSubject` 透明去背羽翼天使与天文钟盘雕像（在 `chronos-wings.png` 缺省时降级为精致矢量羽翼与钟盘占位图形，确保零图也能优雅渲染！）；
     - `LuminousStickerField` 飞鸟剪影群沿左上至中右形成飞翔韵律。
   - **`kinetic-collage`（默认 `3:4`，`900×1200`）**：
     - 底层深黑 `#0A0B0D`（`inverted` 时为 `#F5F7FB`）+ 左上大块几何警戒明黄 `#FFD400` 色域（`inverted` 时变为电光克莱因蓝+紫渐变弧带）+ 底部精密透视地板网格线 + 边缘 `HalftoneMatrix` 半调圆点渐变；
     - 左侧露半张精细黑胶唱片同心纹理圆盘；
     - 后景大号粗体英文 `FRACTURE` 横穿构图；
     - 中景 `midSubject` 裂解石膏白鸽透明雕像 + 3~6 条水平 `GlitchSlice` 像素拉丝错位切片；
     - 中右优雅叠放 `GlassCardOverlay`（磨砂玻璃音乐/概念信息浮卡，内嵌小方色块与播放进度条）；
     - 前景精炼双行主副标 `SOLAR FRACTURE / 失真重构` + 底部斜体金句微文。
   - **`anime-duality`（默认 `16:9`，`1280×720`）**：
     - 底层暖琥珀暗红径向光晕（中心 `#B64818` → 四周暗角 `#240A05`）+ 极细暗纹理噪点；
     - L2 `StrokedBackdropType` 超巨幅倾斜日/中文粗体描边字（默认左半区 `チュ`、右半区 `ッ` 或自动按 `backdropDisplay` 均分横跨整个画幅背后，字高约占画幅高度 62%，从女孩栗色蓬松卷发后方完美穿出！）；
     - L3 `midSubject` 透明去背比心少女（严格居中贴底，高度占画幅 96%，State A `sweet` / State B `intense` 像素对齐无缝切换！）；
     - L4 `LuminousStickerField` 12~16 枚大小错落的发光半透明果冻立体桃心（围绕脸周、肩头、双手心形处与左右留白分布，心形手势正中放置 1 枚最璀璨的粉光果冻桃心，严格避开眼睛与嘴唇！）；
     - L5 `EditorialSerifLockup` 下方正中紧邻双手下方重叠大字 `CHERRY` + `KISS`（行距紧致微重叠，精致白色金属感衬线 + 深棕柔和投影）+ 右侧中下优雅花体斜字 `Sweet Obsession`！
   - **4 尺寸自适应重排（`3:4`、`16:9`、`1:1`、`9:16`）**：所有元素坐标均基于画布宽高 `(W, H)` 与最小边 `E = min(W, H)` 按比例智能计算（横版 `16:9` 左右延展、竖版 `3:4`/`9:16` 纵深延展、方图 `1:1` 紧致居中），绝不出现文字裁切出画板或比例失真！
4. **必须写清 `renderEditorialHtml`**：输出完整 `<!doctype html>` 单文件，零外链，包含响应式居中展示与（可选）右上角精致悬浮工具条（切换双态 `甜笑/偏执`、切换极性、下载 SVG），满足零控制台报错、零横向溢出。

## 5. 逐步施工步骤
1. 在 `packages/graphic-engine/package.json` 添加 `"./editorial": "./src/editorial.ts"`。
2. 创建 `schema.ts`、`primitives.ts`、`templates.ts`、`render.ts` 与 `editorial.ts`。
3. 编写 `tests/v37/EDITORIAL/engine.test.ts`（至少 10 个断言：3 母版默认复刻渲染、换文案换色板换主图泛化、4 画幅无越界、3 极性切换、双态切换、零外网 URL、锁区属性、非法参数拒绝）。
4. 跑轻量自检并提交干净 commit 回报 `ctrl-kw37`。

## 6. 边界条件与严禁事项
- 严禁写入任何 `https://` 或 `http://` 外链（包括 Google Fonts、CDN、外链图片）；
- 严禁使用未转义的 XML 字符拼装 SVG（所有用户输入文案必须严格 `escapeXml` 防注入与 XML 解析错误！）；
- 严禁修改黑名单内文件，严禁启动常驻服务。

## 7. 轻量自检指令（≤ 60 秒）
```powershell
pnpm --filter @kaiwu/graphic-engine typecheck
pnpm exec vitest run tests/v37/EDITORIAL/engine.test.ts
```

## 8. 完工回执格式
提交干净 commit 后发 `worker_done` 给 `ctrl-kw37`，附分支名、commit SHA、`git diff --stat` 与 2 条轻量自检退出码。
