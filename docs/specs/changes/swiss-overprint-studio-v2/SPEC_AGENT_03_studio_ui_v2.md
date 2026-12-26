# SPEC AGENT 03 · v2 混合画室 UI、内联打包与双入口真 Chrome E2E 穿刺

- **Worker Branch**: `sw2-studio-ui`
- **Model & Effort**: `--agent codex --model gpt-6.3-astra --effort medium`（标准服务档 `service_tier = "default"`、`fast_mode = false`）
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务唯一目标

升级开物瑞士画室前端界面（`src/styles.css`、`src/ui.ts`、`src/main.ts`）、单文件离线编译器（`build.mjs`，同步内联 4 组原图 + 4 组 AI 封神成品图 + 3 枚 WOFF2 字体，并同步输出 `build/开物-现代主义套印海报工坊.html` 与 `build/启动-现代主义海报工坊(含AI重绘).cmd`）以及覆盖 **`http://127.0.0.1` 桥接态 + `file:///` 离线态双入口**的真 Chrome E2E 验证脚本（`tests/verify-e2e.mjs`）。

---

## 2. 文件边界（100% 互斥白名单）

- **必读上下文**：
  - `docs/specs/changes/swiss-overprint-studio-v2/SPEC_00_MASTER_CONTRACT.md`
  - `docs/specs/changes/swiss-overprint-studio-v2/SPEC_VERIFY_GATE.md`
  - 现有待升级文件：`src/styles.css`、`src/ui.ts`、`src/main.ts`、`build.mjs`、`tests/verify-e2e.mjs`
- **独占写入白名单（严禁写入其他任何文件）**：
  - `demos/swiss-overprint-studio/src/styles.css`
  - `demos/swiss-overprint-studio/src/ui.ts`
  - `demos/swiss-overprint-studio/src/main.ts`
  - `demos/swiss-overprint-studio/build.mjs`
  - `demos/swiss-overprint-studio/tests/verify-e2e.mjs`
- **严禁触碰黑名单**：
  - 严禁创建或修改 `src/types.ts`、`src/analyzer.ts`、`src/presets.ts`、`src/renderer.ts`、`studio-server.mjs`、`Start-Studio.cmd`、`tests/analyzer.test.ts`、`tests/renderer.test.ts`、`tests/server.test.ts`；
  - 严禁提交 `demos/swiss-overprint-studio/index.html`（由 `ctrl-swiss-v2` 合齐后统一运行 `build.mjs` 生成提交）；
  - 严禁触碰 `packages/`、`apps/`、`rust/`、`ctrl-kw37/`、`package.json`、`pnpm-lock.yaml`。

> **并发隔离说明**：本分支与 Worker 1、Worker 2 并发执行，请严格依照 `SPEC_00_MASTER_CONTRACT.md` 第 3、4、6 节冻结的字段名、API 路由与 `data-testid` 编写代码，严禁私自改名跨模块符号！

---

## 3. 现状与已实核的依赖锚点

- `esbuild` 通过 `createRequire(import.meta.url).resolve('esbuild', { paths: [path.resolve(repoRoot, 'packages/compiler')] })` 加载。
- 8 张静态资产均已落盘在 `demos/swiss-overprint-studio/assets/`：
  - 原图：`bridge-maples.jpg`, `window-cat.jpg`, `ginkgo-eaves.jpg`, `alpine-steeple.jpg`
  - AI 成品：`bridge-maples-ai.jpg`, `window-cat-ai.jpg`, `ginkgo-eaves-ai.jpg`, `alpine-steeple-ai.jpg`
- 3 枚 WOFF2 字体位于 `packages/fonts/node_modules/@fontsource-variable/{space-grotesk,inter,jetbrains-mono}/files/*-latin-wght-normal.woff2`。
- 根目录直接可 `import { chromium } from 'playwright-core'`，Chrome 路径 `C:\Program Files\Google\Chrome\Application\chrome.exe`。

---

## 4. 零省略 v2 画室 UI、打包与双入口 E2E 契约

### 4.1 升级画室 UI（`src/styles.css`, `src/ui.ts`, `src/main.ts`）
保留 v1 已获好评的开物暖纸 1px 瑞士网格高审美骨架，升级交互重心为 **「AI 一键重绘 + 本地精细排版微调」**：
1. **顶栏（`52px`）**：
   - 左侧：品牌字标 `开物 · 现代主义套印海报工坊 v2` + 4 套内置样片切换胶囊（`data-testid="sample-btn-bridge-maples"` 等，切过去直接展示对应的封神 AI 成品，点「原图对比」可拉卷帘对比原实拍底图！）；
   - 中间：清晰的**双模切换分段器**（`[data-testid="mode-btn-ai-studio"]`「✦ AI 重绘与精修」/ `[data-testid="mode-btn-local-collage"]`「离线瑞士版画」）+ `gflow` 桥接连接状态徽章（`[data-testid="gflow-status-badge"]`，含 `data-bridge-state="online" | "offline" | "auth-expired"`，在线时显示如 `gflow 就绪 · 23,613 积分`；离线时显示 `离线模式 · 未连 gflow` 并可点击查看启动说明）；
   - 右侧：「+ 上传照片」（`[data-testid="upload-photo-input"]`）、「原图对比」（`[data-testid="compare-toggle"]`）、「复制 AI 提示词」（`[data-testid="copy-prompt-btn"]`）、「导出高清 PNG」（`[data-testid="export-png-2k"]`）。
2. **中央大画幅舞台**：
   - 按当前画幅（`2:3` 或 `3:4`）自适应居中展示 `<canvas data-testid="poster-canvas">`；
   - 当 AI 生成产生多张候选（或用户历史生成过多个版本）时，画布下方展示优雅的候选缩略图条 `[data-testid="ai-candidates-bar"]`，点击即刻切换画布当前展示的 AI 成品，同时始终保持对应原照片可用于卷帘对比；
   - 画布底部工具栏保留拖拽/吸管/卷帘滑杆/重置以及显式状态报错条 `[data-testid="studio-status"]`（含 `data-status-code`）。
3. **右侧自适应工艺栏（`368px`，随当前模式聚焦最实用控件，拒绝无用杂项堆砌！）**：
   - **当处于 `ai-studio`（默认主模式）时，展示 3 个极其趁手的精炼面板**：
     1. **✦ 本机 gflow AI 重绘（Nano Banana）**：
        - 模型选择 `[data-testid="ai-model-select"]`（`nano2` Nano Banana 2.1 推荐 / `nano-pro` Nano Banana Pro / `nano2-lite` 极速轻享）；
        - 生成比例 `[data-testid="ai-aspect-select"]`（`3:4` 海报竖幅推荐 / `9:16` / `1:1` / `4:3`）；
        - 候选张数（`1 张` / `2 张`）、Flow 项目下拉选择（自动填 `defaultProjectId`）；
        - 勾选开关 `[data-testid="ai-no-text-toggle"]`：「AI 出纯净无字海报（由我本地精排标题）」；
        - 可选英文标题提示输入框 + 额外构图修饰输入框（如“保留人物五官、将右方树枝转纸白剪影”）；
        - 醒目朱红主按钮 `[data-testid="ai-generate-btn"]`「✦ 用当前照片 AI 生成现代主义海报」（运行中变为进度态 + 耗时秒数 + 「取消生成」按钮）；
        - 离线或鉴权失效时，点击该按钮或状态栏直接显式给出 `[AI_BRIDGE_OFFLINE]` / `[GFLOW_AUTH_EXPIRED]` 与可执行引导（绝不静默失败！）。
     2. **本地无损精修与中/英文重排版**：
        - 输出画幅切换（`2:3 · 2000×3000` / `3:4 · 1800×2400`）；
        - 四周博物馆暖白纸框滑杆（`frameMargin`）；
        - **底栏暖纸盖字条** `[data-testid="footer-cover-slider"]`（拉高即可干净遮住 AI 原图底字，自动点亮本地标题重排！）；
        - 叠加本地标题开关 `[data-testid="title-overlay-toggle"]` + 标题输入框 `[data-testid="title-input"]`（支持中文/英文双行，纤细 Light/Regular 宽字距，可直接在画布拖拽位置！）+ 字重（`300` / `400` / `500`）/ 字号 / 字距 / 边线装饰；
        - 叠加瑞士细线开关 + 轻棉纸纹滑杆。
     3. **高清导出、配方与 Cooper 提示词**：
        - 一键导出 `2000×3000 (2:3)` / `1800×2400 (3:4)` 无损 PNG、导出/导入工程 JSON（含 `[data-testid="import-json-input"]`）、可展开查看并一键复制的实时 Cooper 提示词预览。
   - **当切换至 `local-collage`（纯离线瑞士版画模式）时**：
     - 展示非矩形大裁切选择器（拱门 / 双圆 / 斜切 / 阶梯框 / 椭圆形 / 全幅）、6 大瑞士拓扑 `[data-testid="topology-select"]`、5 色专色油墨（含一键从原图重新提色）、平滑双色丝网版画跨界区与细线/纸纹/标题面板。

### 4.2 自动桥接探测逻辑（`src/main.ts`）
- 页面启动时探测桥接基址：
  - 若 `window.location.protocol === 'http:'` 或 `'https:'`：基址为 `''`（同源 `/api/gflow/status`）；
  - 若 `window.location.protocol === 'file:'`：尝试请求 `http://127.0.0.1:4388/api/gflow/status`（超时 `1200ms`，捕获失败时**不向控制台报错**，而是将桥接状态准确标为 `offline` 并在用户点击 AI 生成时在 `[data-testid="studio-status"]` 明确暴露 `data-status-code="AI_BRIDGE_OFFLINE"`！）。
- 用户上传自己的新照片时：
  - 解码验证失败 → 明确报 `IMG_DECODE_FAILED` 保留旧图；
  - 解码成功 → 自动跑 `analyzeImagePixels` 提取 5 色与建议构图；若当前处于 `ai-studio` 模式且桥接在线，展示刚上传的实拍图并友好高亮「点击左侧/右侧『✦ AI 生成现代主义海报』立即重绘（或先切到离线瑞士版画实时预览）」！

### 4.3 `demos/swiss-overprint-studio/build.mjs`
- 内联全部 **8 张** `assets/*.jpg`（4 张原实拍图 + 4 张 AI 封神成品图）至 `window.__KAIWU_BUILTIN_ASSETS__`；
- 内联 3 枚 WOFF2 字体 + `styles.css` + `esbuild` 打包的 `src/main.ts`；
- 输出并验证零外链（`externalLinks === 0`）：
  1. `demos/swiss-overprint-studio/index.html`
  2. `build/开物-现代主义套印海报工坊.html`
  3. 同时将 `demos/swiss-overprint-studio/Start-Studio.cmd` 复制同步至 `build/启动-现代主义海报工坊(含AI重绘).cmd`（若 `Start-Studio.cmd` 存在）。

### 4.4 `demos/swiss-overprint-studio/tests/verify-e2e.mjs`
严格实现 `SPEC_VERIFY_GATE.md` 第 2 节全部双入口穿刺与 6 张实拍截图：
1. 在临时目录写一个轻量确定性 `--gflow-stub`（Node 脚本：处理 `credits user --json`、`project list --limit 15 --json` 与 `image i2i ... --out <dir> --json`，直接把现有高质量样图复制到 `<dir>` 并打印合法 JSON，0 积分消耗！）；
2. 通过 `import { startStudioServer } from '../studio-server.mjs'` 以 `port: 0` + `gflowStub` 启动隔离本地桥接服务；
3. 真 Chrome 打开 **入口 A (`http://127.0.0.1:<port>/`)**：
   - 核验 `gflow-status-badge` 显示 `data-bridge-state="online"` 与积分；
   - 拍 `v2-desktop-ai-mode-1440.png`（1440×900）；
   - 点击 `[data-testid="compare-toggle"]` 拍 `v2-desktop-compare-1440.png`；
   - 拉动 `[data-testid="footer-cover-slider"]`、开启标题重排并输入 `SILENT HARBOR`，触发 `[data-testid="export-png-2k"]` 截获下载 PNG，校验 IHDR 精确 `2000×3000` 并存 `v2-ai-polished-2k.png`；
   - 切换 `[data-testid="mode-btn-local-collage"]`，分别在 `bridge-maples` 与 `alpine-steeple` 下导出/保存 `v2-local-collage-bridge.png` 与 `v2-local-collage-alpine.png`；
   - 切回 `ai-studio`，上传现场合成的测试 PNG → 点击 `[data-testid="ai-generate-btn"]` → 等待 `[data-testid="ai-candidates-bar"]` 出现候选并断言生成成功、导出 `2000×3000` PNG；
   - 切 `768×1024` 断言 `scrollWidth <= clientWidth` 并拍 `v2-tablet-768.png`；
4. 关闭桥接服务后，真 Chrome 直接通过 `file:///` 冷打开 **入口 B (`demos/swiss-overprint-studio/index.html`)**：
   - 断言外部非 loopback 请求数 `=== 0`、`pageErrors === 0`；
   - 断言 `[data-testid="gflow-status-badge"]` 为 `data-bridge-state="offline"`，点击 `[data-testid="ai-generate-btn"]` 后 `[data-testid="studio-status"]` 明确呈 `data-status-code="AI_BRIDGE_OFFLINE"`；
   - 负测：`broken.png` → `IMG_DECODE_FAILED`；非法 JSON → `DOC_SCHEMA_INVALID`；
5. `finally` 块彻底关闭 browser 与 server 并清理临时 stub，打印 JSON 摘要并退出 `0`。

---

## 5. 逐步施工步骤

1. 升级 `demos/swiss-overprint-studio/src/styles.css`（v2 双模极简高级暖纸画室样式，支持 1440 桌面与 768 平板零溢出）。
2. 升级 `demos/swiss-overprint-studio/src/ui.ts`（AI 重绘面板、状态徽章、候选条、底栏盖字精修、双模切换与全部稳定 `data-testid`）。
3. 升级 `demos/swiss-overprint-studio/src/main.ts`（桥接自动探测、异步作业轮询与取消、4 组 8 图内联加载、显式错误码保护与导出）。
4. 升级 `demos/swiss-overprint-studio/build.mjs`（内联 8 图 + 3 字体 + 同步生成 HTML 与 `.cmd`）。
5. 升级 `demos/swiss-overprint-studio/tests/verify-e2e.mjs`（双入口真 Chrome 3 点穿刺 + 6 实拍 + 负测）。

---

## 6. 严禁事项（Don'ts）

- 严禁修改白名单外任何文件，严禁提交 `index.html`。
- 严禁引入任何外网字体/CDN/图片链接。
- 严禁静默吞掉桥接离线或鉴权失败报错。
- 严禁在 E2E 中调用消耗真实积分的 `gflow image i2i` 或污染用户 Chrome 配置。

---

## 7. 极轻自检指令（≤ 30 秒）

```powershell
node --check demos/swiss-overprint-studio/build.mjs
node --check demos/swiss-overprint-studio/tests/verify-e2e.mjs
node -e "const path=require('path'); const esbuild=require(require.resolve('esbuild',{paths:[path.resolve('packages/compiler')]})); for(const f of ['demos/swiss-overprint-studio/src/ui.ts','demos/swiss-overprint-studio/src/main.ts']){esbuild.buildSync({entryPoints:[f],bundle:false,write:false,format:'esm',loader:'ts'});} console.log('V2_UI_SYNTAX_OK');"
```

---

## 8. 极简完工回执格式

干净 `git commit` 仅白名单内 5 文件，向 `ctrl-swiss-v2` 发送 `worker_done`（≤ 5 行）：Commit SHA、改动文件、自检退出码、风险提示（无则 `None`）。
