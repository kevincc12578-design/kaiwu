# SPEC AGENT 03 · 开物瑞士画室 UI、离线单文件编译与真 Chrome E2E 穿刺

- **Worker Branch**: `sw-studio-ui`
- **Model & Effort**: `--agent codex --model gpt-6.3-astra --effort medium`（标准服务档 `service_tier = "default"`、`fast_mode = false`）
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务唯一目标

交付完整开物瑞士现代主义精装画室前端界面与交互系统（`src/styles.css`, `src/ui.ts`, `src/main.ts`）、零外网单文件离线构建脚本（`build.mjs`，内联 WOFF2 字体与 4 张原创测试底图生成 `demos/swiss-overprint-studio/index.html` 与 `build/开物-现代主义套印海报工坊.html`）以及基于本机真 Chrome 的端到端 3 点穿刺验证脚本（`tests/verify-e2e.mjs`）。

---

## 2. 文件边界（100% 互斥白名单）

- **必读上下文**：
  - `docs/specs/changes/swiss-overprint-studio/SPEC_00_MASTER_CONTRACT.md`
  - `docs/specs/changes/swiss-overprint-studio/SPEC_VERIFY_GATE.md`
  - 可参考 `demos/hut-blueprint-home/index.html` 与 `demos/motion-craft-studio/index.html` 的开物暖纸美学克制感
- **独占写入白名单（严禁写入其他任何文件）**：
  - `demos/swiss-overprint-studio/src/styles.css`
  - `demos/swiss-overprint-studio/src/ui.ts`
  - `demos/swiss-overprint-studio/src/main.ts`
  - `demos/swiss-overprint-studio/build.mjs`
  - `demos/swiss-overprint-studio/tests/verify-e2e.mjs`
- **严禁触碰黑名单**：
  - 严禁创建或修改 `src/types.ts`、`src/analyzer.ts`、`src/presets.ts`、`src/renderer.ts`、`tests/analyzer.test.ts`、`tests/renderer.test.ts`；
  - 严禁在本分支提交 `demos/swiss-overprint-studio/index.html`（由 `ctrl-swiss-overprint` 在 3 路合齐后统一跑 `build.mjs` 生成并提交）；
  - 严禁触碰 `packages/`、`apps/`、`rust/`、`ctrl-kw37/`、`package.json`、`pnpm-lock.yaml`。

> **并发隔离说明**：本分支与 Worker 1 / Worker 2 并发执行，开工时本 worktree 尚未合入 `src/types.ts`、`src/analyzer.ts`、`src/presets.ts`、`src/renderer.ts`。请严格依照 `SPEC_00_MASTER_CONTRACT.md` 第 3、4 节冻结的导出名与签名编写 `import ... from './types.js'`、`./analyzer.js`、`./presets.js`、`./renderer.js`，严禁私自新增或改名跨模块符号！

---

## 3. 现状与已实核的依赖锚点

- `esbuild` 实核位置：`createRequire(import.meta.url).resolve('esbuild', { paths: [path.resolve(repoRoot, 'packages/compiler')] })`（`esbuild@0.25.12`）。
- 离线 WOFF2 字体实核路径（均位于仓根相对路径）：
  - `packages/fonts/node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2`
  - `packages/fonts/node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2`
  - `packages/fonts/node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2`
- 4 张原创测试底图实核路径：
  - `demos/swiss-overprint-studio/assets/bridge-maples.jpg`
  - `demos/swiss-overprint-studio/assets/window-cat.jpg`
  - `demos/swiss-overprint-studio/assets/ginkgo-eaves.jpg`
  - `demos/swiss-overprint-studio/assets/alpine-steeple.jpg`
- Playwright 与本机浏览器实核存在：根目录直接可 `import { chromium } from 'playwright-core'`；Chrome 路径 `C:\Program Files\Google\Chrome\Application\chrome.exe`（回退 Edge `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`）。

---

## 4. 零省略 UI、交互、构建与 E2E 契约

### 4.1 视觉审美与布局（`src/styles.css` & `src/ui.ts`）
打造**开物瑞士现代主义精装画室（1px 细线暖纸网格美学）**：
- 严禁廉价暗黑霓虹、花哨渐变或拥挤表单堆砌；采用 `SPEC_00` 第 5.2 节精确 Hex 色值（画廊台面 `#ECE7DD`、面板 `#F7F4EE`、1px 细线 `#D6CFC2`、墨黑 `#1C1A17`、朱红强调色 `#B93F26`）。
- **顶栏（`52px`）**：
  - 品牌字标：`开物 · 现代主义套印海报工坊`（附副标 `SWISS OVERPRINT STUDIO · 2:3`）
  - 4 套内置原创样片切换按钮（带精确 `data-testid="sample-btn-<id>"`）：`拱桥红枫`、`青窗黑猫`、`银杏飞檐`、`雪山尖塔`
  - 显眼但克制的「上传照片」按钮（触发 `[data-testid="upload-photo-input"]`，同时整个主舞台支持直接拖放本地图片文件！）
  - 右侧动作区：「原图对比」（`[data-testid="compare-toggle"]`）、「复制 AI 提示词」（`[data-testid="copy-prompt-btn"]`）、「导入/导出配方」（含 `[data-testid="import-json-input"]`）、「导出 2K PNG」（`[data-testid="export-png-2k"]`，朱红主按钮）。
- **中央画布舞台（`1fr`）**：
  - 居中呈现带极克制画框投影的 2:3 主预览 `<canvas data-testid="poster-canvas">`（内部高分渲染 `1000×1500`，CSS 响应式保持 2:3 严丝合缝，绝不裁切溢出）；
  - 画布**直接交互**：
    - `pointer` 模式：点击选中色块 / 跨界突变区 / 细线 / 标题，直接拖拽移动位置；滚轮或底部滑杆微调缩放/尺寸；
    - `eyedropper`（吸管）模式：点击画布任意处调用 `samplePosterSourceHex`，立即将取到的原图真实 Hex 填入当前跨界突变区的 `targetHex`（或选中背景色块的 `backdropKey.targetHex`），实时预览跨边界剪影！
    - `compare` 卷帘模式开启时：可直接在画布上左右拖动卷帘分割线（`0..1`）丝滑对比原始实拍照片 vs 现代主义海报！
  - 舞台底部精简浮动栏：工具切换（拖拽 / 吸管取靶色 / 重置当前配方）、缩放/卷帘滑杆、以及显式状态与报错栏 `[data-testid="studio-status"]`（含 `data-status-code` 属性）。
- **右侧 5 组有序工艺面板（桌面 `360px`，平板 `768px` 自动叠排且 `scrollWidth <= clientWidth`）**：
  采用清晰 5 组折叠/标签区（默认展开最核心区，无视觉噪点）：
  1. **构图拓扑与取景**：6 套瑞士拓扑下拉/网格（`[data-testid="topology-select"]`）、一键「按当前照片智能重排构图」、竖幅缩放与 X/Y 平移滑杆、四边暖纸边距调节。
  2. **专色油墨与色块层**：5 色专色油墨色卡（可点开原生 color picker 微调、`一键从原图重新提色`、`轮转主次色`）、色块列表（开关 / 层级切换 `藏于主体后`·`半透明套印`·`暖白纸切角` / 形状 / 透明度 / 透底纹理 / 天空键控容差 / 新增与删除色块）。
  3. **跨界材质突变（灵魂工艺）**：跨界区列表（开关 / 区域形状矩形·圆弧·斜切 / 效果模式 `纸白留白剪影`·`双色版画`·`平涂剪影` / 特征靶向 `指定颜色`·`深色剪影`·`高光`·`高饱和` / 靶色吸管按钮 / 阈值滑杆 / 边缘清晰度 / 反相开关 / 填充专色底开关 / 新增与删除跨界区）。
  4. **精密细线与暖白纸纹**：4 款哑光暖白纸预设切换、棉纸纤维纹滑杆、油墨微颗粒滑杆、自然胶片光影滑杆、几何细线列表（开关 / 线型 / 线色 / 线宽 / 虚线 / 端头圆点）。
  5. **英文标题与高清导出**：英文标题文本框（`[data-testid="title-input"]`，支持双行换行）、字体（`Space Grotesk` / `Inter`）、字号、字距（tracking）、对齐与边线装饰（`无` / `两侧细线` / `底线` / `左侧色块`）、1200×1800 与 2000×3000 高清 PNG 导出按钮、可展开预览并一键复制的定制 Cooper AI 提示词文本框。

### 4.2 显式报错与禁止静默降级（`src/main.ts` & `src/ui.ts`）
- 读取用户上传的图片文件失败、格式非图片或 `Image.onerror` 触发时：必须设置 `[data-testid="studio-status"]` 的 `data-status-code="IMG_DECODE_FAILED"` 并显示清晰中文报错文案，保持上一张有效画布不崩不白屏。
- 导入工程 JSON 解析失败或 `validatePosterDocument(parsed).ok === false` 时：必须设置 `data-status-code="DOC_SCHEMA_INVALID"` 并展示首条错误路径与原因，拒绝破坏当前作品。
- 导出 PNG 捕获异常时：设置 `data-status-code="EXPORT_PNG_FAILED"` 并暴露真实异常。
- 正常完成操作后更新为 `data-status-code="OK"`（并可带非阻断 `advisory` 提示）。
- 在 `window.__KAIWU_SWISS_STUDIO__` 暴露只读调试句柄（含 `getDocument()`, `exportPngDataUrl(w, h)`, `getStatus()`），方便 E2E 脚本精确核验，不破坏正常用户交互。

### 4.3 单文件离线编译器（`demos/swiss-overprint-studio/build.mjs`）
- 通过 `createRequire(import.meta.url).resolve('esbuild', { paths: [path.resolve(repoRoot, 'packages/compiler')] })` 加载仓内 `esbuild`；
- 将 `src/main.ts` 打包为单份浏览器 IIFE JS 字符串（`bundle: true, format: 'iife', target: ['es2022'], minify: false`）；
- 读取 `src/styles.css`；
- 读取 3 枚 WOFF2 字体文件转为 `@font-face` 内联 `data:font/woff2;base64,...`；
- 读取 4 张 `assets/*.jpg` 转为 `window.__KAIWU_BUILTIN_ASSETS__ = { 'bridge-maples': 'data:image/jpeg;base64,...', ... }`；
- 拼装成**零外链、断网 `file:///` 双击即开**的完整 HTML，写入：
  1. `demos/swiss-overprint-studio/index.html`
  2. `build/开物-现代主义套印海报工坊.html`（自动 `mkdirSync('build', { recursive: true })`）
- 打印编译体积报告与 0 外链自检结果（校验产物内不包含 `<script src="http`、`<link href="http`、`url(http`）。

### 4.4 真 Chrome 端到端 3 点穿刺脚本（`demos/swiss-overprint-studio/tests/verify-e2e.mjs`）
- 解析 `--out-dir <path>`（默认 `path.join(os.tmpdir(), 'kw-swiss-overprint-verify')`），自动 `mkdirSync`。
- 使用 `playwright-core` 的 `chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--allow-file-access-from-files'] })`（自动探测 Chrome / Edge，使用隔离临时上下文，绝不碰用户默认 Chrome Profile！）。
- 通过 `file:///` URL 直接打开 `demos/swiss-overprint-studio/index.html`，挂接全部事件监听（外部 http/https 请求计数、`console` error 计数、`pageerror` 计数）。
- 严格执行 `SPEC_VERIFY_GATE.md` 第 2 节全部 3 项穿刺：
  1. 校验 `document.fonts` 已加载 `Space Grotesk`；点击全部 4 个内置样片，核验画布非单色且切换前后内容 SHA-256 互异，保存 4 张导出海报图 `poster-<id>.png` 与 1440×900 / 768×1024 工作台截图（校验 `scrollWidth <= clientWidth`）；
  2. 用纯 JS/Canvas 在页面外或 Node 现场构造一张 600×900 真实 PNG（含蓝天、赤日、翠山、红塔几何场景）写入 `--out-dir/synthetic-input.png`，通过 `[data-testid="upload-photo-input"]` 上传，核验自动提色更新、修改标题为 `AUTUMN HORIZON`、切换对比滑杆、并点击 `[data-testid="export-png-2k"]` 截获真实下载文件，**解析 PNG 二进制 IHDR 硬断言 `width === 2000 && height === 3000 && bytes > 150000`**，另存为 `poster-custom-upload.png`；
  3. 负测：投喂 `broken.png`（随机非图片文本字节）→ 断言 `data-status-code === 'IMG_DECODE_FAILED'`；投喂非法 JSON → 断言 `data-status-code === 'DOC_SCHEMA_INVALID'`；
  4. 输出简洁 JSON 摘要行，全部通过退出 `0`，任何硬断言失败退出非 `0`。

---

## 5. 逐步施工步骤

1. 编写 `demos/swiss-overprint-studio/src/styles.css`（完整暖纸瑞士网格画室样式，支持 1440 桌面态与 768 平板态，无外网引用）。
2. 编写 `demos/swiss-overprint-studio/src/ui.ts`（完整顶栏、中央交互画布与拖拽/吸管/卷帘手势、右侧 5 组工艺面板与所有 `data-testid` 锚点）。
3. 编写 `demos/swiss-overprint-studio/src/main.ts`（初始化 4 张内联样图加载、文件拖放/上传解码、错误码保护、导出 PNG/JSON、复制 Cooper 提示词与 `window.__KAIWU_SWISS_STUDIO__` 句柄）。
4. 编写 `demos/swiss-overprint-studio/build.mjs`（esbuild 打包 + 3 枚 WOFF2 字体内联 + 4 张 JPG 内联 + 零外链校验 + 双路径输出）。
5. 编写 `demos/swiss-overprint-studio/tests/verify-e2e.mjs`（严格落实 `SPEC_VERIFY_GATE` 真 Chrome `file:///` 3 点穿刺与负测）。

---

## 6. 严禁事项（Don'ts）

- 严禁修改白名单外任何文件，严禁在本分支创建 `types.ts`/`analyzer.ts`/`presets.ts`/`renderer.ts` 副本，严禁提交 `index.html`。
- 严禁引入任何外网字体 CDN、图片 URL 或外部脚本链接。
- 严禁在 `verify-e2e.mjs` 中修改用户真实 Chrome 配置目录或将测试截图写入仓库目录内。
- 严禁跑全仓重构建或启动常驻 HTTP 服务。

---

## 7. 极轻自检指令（≤ 30 秒）

仅执行以下 2 条语法与脚本检查命令（均须退出码 `0`）：
```powershell
node --check demos/swiss-overprint-studio/build.mjs
node --check demos/swiss-overprint-studio/tests/verify-e2e.mjs
node -e "const path=require('path'); const esbuild=require(require.resolve('esbuild',{paths:[path.resolve('packages/compiler')]})); for(const f of ['demos/swiss-overprint-studio/src/ui.ts','demos/swiss-overprint-studio/src/main.ts']){esbuild.buildSync({entryPoints:[f],bundle:false,write:false,format:'esm',loader:'ts'});} console.log('UI_SYNTAX_OK');"
```

---

## 8. 极简完工回执格式

完成后将仅白名单内 5 个文件干净 `git commit`，向 `ctrl-swiss-overprint` 发送 `worker_done`，回执 ≤ 5 行：
- Commit SHA 与改动文件列表
- 自检命令退出码
- 是否有任何契约风险提示（无则写 `None`）
