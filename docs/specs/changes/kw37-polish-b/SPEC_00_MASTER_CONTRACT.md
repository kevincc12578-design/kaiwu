# 开物 v3.7 方案 B（体验重构 + 架构清债 + 冷开提速 + 真图展示包）总契约

Status: Done · 2026-12-13 · 集成提交 `b46efdd319515654550a52276098d22de3702d61`（分支 `kevincc/ctrl-kw37`）

## 1. 架构总览、核心目标、非目标与绝对红线

### 核心目标
基于 `kevincc/ctrl-kw37`（87 项功能集成基线）开展定向体验升级与工程清债，直接交付一套**视觉与交互达专业设计工作台水准、架构目录边界干净、冷启动稳定 < 1.5s、并搭载 `gflow` 真实工业产品摄影素材**的全新实机展示包（`build/Kaiwu-v3.7-Showcase/`），供用户零动手直接看图与验收：

1. **专业三栏沉浸式工作室 UI（消灭工程测试壳观感）**：
   - 将 `StudioOpen`（海报/错题本）与 `StandardStudio`（多尺寸渠道/高级排版）从浮在 v3.6 页面上的半屏弹窗升级为 **100vw × 100dvh 沉浸式三栏专业工作台**，彻底遮蔽不再露出底部 `v3.6` 旧顶栏与 `ENG: UNKNOWN / VTS: PENDING`；
   - 彻底消除 `StandardStudio` 中**上下重复两块画布**与**画布上方竖向堆砌 `<details>` 面板**的问题；
   - 升级 `TopBar`、`index.html`、`control.rs` 的界面品牌与标题为 **`开物 v3.7`**；
   - 优化错题本首屏可见性：在右栏顶部提供紧凑锚点导航条（内容 | 错题本 | 核验交付 | 素材批产），且当工程存在错题记录或工程号包含 `kb` / `notebook` 时在右栏顶部亮出未结案错题摘要徽章并一键直达错题区；
   - 精简底部 `ProviderPanel` 与 `BatchWorkspace` 停靠区，主画布舞台占视口面积 ≥ 65%，配专业中性浅灰细点阵舞台底纹与柔和画板投影。
2. **冷启动提速与架构清债**：
   - 根治 `page.goto(origin)` 6.8 秒冷开超时（`TRIAL.md` 记载 5,101~6,823 ms）：将 `App.tsx` 首屏 3D WebGL 旗舰预览 iframe 加载与 `listRegistry` 解耦非阻塞化，且 `?studio=...` 直达创作工程时**不挂载后台 v3.6 3D 预览 iframe**，确保冷开导航稳定 **< 1,500 ms**（远低于默认 5,000 ms 时限）；
   - 清除跨层代码偷渡：将 `apps/workbench/src/v37/studio/asset_tray.rs` 迁回 `rust/crates/kaiwu-cli/src/asset_tray.rs`，移除 `rust/crates/kaiwu-cli/src/main.rs:3` 的 `#[path = "../../../../apps/workbench/..."]` 跨四层路径 hack，并同步更新全部 6 处测试引用路径。
3. **本机 `gflow` 真图素材驱动全新实机展示包**：
   - 使用 Wave 0 已由本机 `gflow`（Nano Banana 2.1 `nano2`，`flow_project_id: LOCAL_PROJECT`）生成的 3 张严格 8-bit RGB Truecolor PNG（见 `assets/v37/showcase/manifest.json`）：
     - `assets/v37/showcase/lamp-hero.png`（374×470，160.3 KB，SHA-256 `c6d83fe397876152...`）
     - `assets/v37/showcase/industrial-hero.png`（440×330，171.2 KB，SHA-256 `9fcc7273988f7eca...`）
     - `assets/v37/showcase/spring-hero.png`（440×330，157.0 KB，SHA-256 `2833e544c46a9b8b...`）
   - 提供独立一键脚本 `scripts/v37/build-showcase.mjs`，基于当前工作区编译产物与上述 3 张真图，在全新目录 `build/Kaiwu-v3.7-Showcase/` 生成 4 套真机可编辑展示工程（灯展 `c08-lamp`、精密传动多渠道 `std-test r3`、春季新品改稿 `std-test r9`、错题本 `kbwire-demo r4`），并用真 Chrome 实机运行采集 4 张 1440×900 验收截图与冷开耗时实测报告。

### 非目标（本轮明确不做）
- 不修改 v3.6 冻结模板（`apps/workbench/templates/v34/**`）与 31 套旧 witness；
- 不修改 `KAIWU_VERSION` / `package.json` / `Cargo.toml` 中的 `3.6.0` 契约版本号（防止破坏 `tests/v37/A08/native.ts:56-57` 的 `assert.equal(version, 'kaiwu 3.6.0')` 与 `checkVersionConsistency`；正式发版升 `3.7.0` 留待封板统一执行）；
- 不修改任何历史冻结证据目录（`docs/specs/changes/kaiwu-v37/**`、`docs/v37/evidence/**`、`docs/v37/release-matrix/**`、`docs/v37/status/**`）以及旧试用包 `build/Kaiwu-v3.7-Review-94e97e1`、`D:\kw37-build\ctrl-resume-ed29eb2`；
- 不改动任何后端安全/授权/一次性核准码机制（保持完整事务安全与防重放）。

### 绝对红线
1. **100% 兼容既有 E2E DOM/ARIA 选择器**：以下选择器、角色与按钮精确文案必须保持存在、可交互且可见（严禁把既有 E2E 要直接点击的按钮用 `display:none` 或 `hidden` 隐藏到未打开的 Tab 里导致 Playwright 报不可见超时）：
   - Dialog/结构选择器：`.kw-studio-open`、`.poster-open`、`.poster-open header strong`、`.poster-open > [role=alert]`、`.standard`、`.standard-open`、`.standard-open header strong`、`.kw-batches`、`.channel-tools`、`.channel-tools > summary`、`.gs-redraw`、`.kw-typography`、`[data-testid="kw37-studio"]`、`[data-testid="kw37-board"]`、`[data-testid="kw37-assets"]`、`[data-row="<layerId>"]`、`[data-layer="<layerId>"]`
   - 精确按钮文案：`创作工程`、`标准图形工程`、`读取快照`、`新建工程`、`读取标准工程`、`恢复上一版`、`审阅并保存`、`撤销上次保存`、`工程另存为`、`导出 PNG`、`导出 JPG`、`导出 SVG`、`检查并定位`、`登记错题`、`核准驳回`、`发起复测`、`查找`、`查看引用`、`收起原修订`、`确认写入`、`同步日期到七版`、`静态海报 PNG`、`离线动态 HTML`、`网页首屏`、`大屏循环`、`裁切授权区域`、`合成预览`、`交给工程审阅`、`提交提案`、`请求导出副本`
   - 精确标签/组名：`工程编号`、`标准工程编号`、`画板`、`标题`、`日期`、`终端核准码`、`工程与交付`、`内容与来源`、`交稿检查与驳回`、`人工核准`、`高阶排版与效果`/`高级排版与效果`、`限定区域重绘 · 本机 PNG`、`导入分层 SVG`、`本机品牌草稿`
2. **禁止放宽任何既有测试断言**，禁止写入用户真实 `%APPDATA%` 或 `~/.kaiwu`；所有运行测试必须使用隔离临时 `KAIWU_DATA_DIR`、`KAIWU_TRUST_ROOT_DIR` 及动态端口 `--control-port 0 --preview-port 0`。
3. **唯一共享构建缓存（防 D 盘爆满）**：Rust 构建与测试统一使用 `CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37` 与 `CARGO_BUILD_JOBS=4`，严禁在 `D:\kw37-build` 下为每个分支冷编独立 target。
4. **服务档与模型红线**：全员 `codex` + `gpt-6.3-astra`，严禁开启 `fast` / `ultrafast` / `priority`，保持 `service_tier = "default"`、`fast_mode = false`。

---

## 2. 冻结路由与目录拓扑契约

- HTTP 路由保持 100% 不变：`/`、`/?studio=<projectId>`、`/api/v1/studio/projects/{id}/snapshot`、`/api/v1/studio/projects/{id}/commands` 以及全部 v3.6 `/api/v1/*` 路由。
- 新增静态展示资源目录（Wave 0 已提交）：
  - `assets/v37/showcase/lamp-hero.png`
  - `assets/v37/showcase/industrial-hero.png`
  - `assets/v37/showcase/spring-hero.png`
  - `assets/v37/showcase/manifest.json`
- Rust 模块迁移拓扑：
  - `apps/workbench/src/v37/studio/asset_tray.rs` → **移至** `rust/crates/kaiwu-cli/src/asset_tray.rs`
- 新建展示包一键构建与验收脚本：
  - `scripts/v37/build-showcase.mjs`
  - 运行输出目录（不提交 Git，写入 `.gitignore` 或忽略于 `build/`）：`D:\orca库\开物v3.7\build\Kaiwu-v3.7-Showcase\`（含 `Open-Lamp.cmd`、`Open-Channels.cmd`、`Open-Edited.cmd`、`Open-Notebook.cmd`、`Preview-Lamp.png`、`Preview-Channels.png`、`Preview-Edited.png`、`Preview-Notebook.png`、`showcase-report.json`）。

---

## 3. 全量零省略数据 Schema

### 3.1 `assets/v37/showcase/manifest.json`（Wave 0 已落盘，只读契约）
```json
{
  "schema": "kw37.showcase-assets.v1",
  "generatedAt": "UTC RFC3339 string",
  "provider": "gflow",
  "profile": "string",
  "assets": [
    {
      "id": "lamp-hero | industrial-hero | spring-hero",
      "file": "assets/v37/showcase/<id>.png",
      "width": "number (positive int)",
      "height": "number (positive int)",
      "bytes": "number (positive int)",
      "sha256": "64-char lowercase hex",
      "sourceSha256": "64-char lowercase hex",
      "provider": "gflow",
      "model": "nano2",
      "taskId": "string",
      "flowProjectId": "string",
      "flowMediaId": "string",
      "seed": "number",
      "usage": "string"
    }
  ]
}
```

### 3.2 `build/Kaiwu-v3.7-Showcase/showcase-report.json`（`build-showcase.mjs` 输出契约）
```json
{
  "schema": "kw37.showcase-report.v1",
  "generatedAt": "UTC RFC3339 string",
  "commit": "40-char git HEAD sha",
  "coldStartMs": {
    "rootNavigation": "number (ms, target < 1500, hard fail >= 3500)",
    "studioDirectLamp": "number (ms, target < 1200, hard fail >= 3000)",
    "standardOpen": "number (ms, target < 1500, hard fail >= 3500)"
  },
  "scenarios": [
    {
      "name": "Lamp | Channels | Edited | Notebook",
      "projectId": "c08-lamp | std-test | kbwire-demo",
      "revision": "number",
      "launcher": "Open-Lamp.cmd | Open-Channels.cmd | Open-Edited.cmd | Open-Notebook.cmd",
      "previewScreenshot": "Preview-<Name>.png",
      "previewSha256": "64-char lowercase hex",
      "heroAssetId": "lamp-hero | industrial-hero | spring-hero",
      "heroAssetSha256": "64-char lowercase hex",
      "consoleErrors": "string[] (must be empty)",
      "pageErrors": "string[] (must be empty)",
      "externalRequests": "string[] (must be empty)",
      "horizontalOverflowPx": "number (must be 0)",
      "visibleCanvases": "number (must be 1)",
      "checkExitCode": "number (must be 0)"
    }
  ]
}
```

---

## 4. 冻结全局 API 签名与组件契约

1. `PreviewStage`（`apps/workbench/src/components/PreviewStage.tsx`）：
   - 保持现有全部 `PreviewStageProps` 字段向后兼容；
   - 新增可选属性 `suspended?: boolean`（默认 `false`）：当 `suspended === true`（例如 `studioOpen === true` 沉浸式工作台打开时）不渲染/不加载后台重型 3D WebGL `<iframe>`，立即释放 GPU 与主线程；当 `suspended` 切回 `false` 时恢复渲染并重新触发 `bridgeRef.current?.prepare(...)`。
   - 首帧非阻塞渲染：当 `previewUrl` 首次到位且 `suspended !== true` 时，使用微延迟（`requestAnimationFrame` 后挂载 `src`）避免阻塞浏览器 `window.onload` / `page.goto()` 的 `load` 事件，同时保持 `iframe` 在首帧后 ≤ 50 ms 内立即开始加载，不影响任何 v3.6 交互或门禁。
2. `GraphicStudio`（`apps/workbench/src/v37/studio/GraphicStudio.tsx`）：
   - 保持 `GraphicStudioProps` 全部原有属性不变；
   - 新增可选属性 `stageHeaderExtra?: ReactNode`（用于在画板工具栏右侧注入紧凑交付或「扩展效果预览」胶囊切换，不额外增加垂直占高）与 `inspectorBanner?: ReactNode`（用于在右栏顶部放置紧凑锚点跳转条或错题摘要条）。
3. `TopBar` / `index.html` / `control.rs`：
   - `TopBar.tsx:198` 版本徽章显示 `v3.7`；
   - `apps/workbench/index.html:14` 与 `rust/crates/kaiwu-server/src/control.rs:36` 标题均为 `开物 v3.7 · 平面与空间设计工程工作台`；
   - `POLICY_LABELS` 保留 `standard_v36` 与 `flagship_strict_v36` 键名与可读标签。

---

## 5. 跨端视觉 Token 与量化规范（Apple Pro / 瑞士精密工作台风格）

| 视觉维度 | 浅色模式 (`light`) | 深色模式 (`dark`) | 硬性量化底线 |
|---|---|---|---|
| 全局壳体底色 (`--kw-studio-bg`) | `#F3F4F6` | `#0B0D12` | 全视口 `100vw × 100dvh`，`overflow: hidden`，零横向溢出 |
| 侧栏与顶栏面板 (`--kw-studio-surface`) | `#FFFFFF` | `#151820` | 细线边框 `1px solid #E2E6EC` / `#262B36` |
| 主画布舞台底纹 (`--kw-studio-canvas-bg`) | `#E9EDF2` + `radial-gradient(#CBD2DC 1px, transparent 1px)` 16px 点阵 | `#0F1218` + `radial-gradient(#232936 1px, transparent 1px)` 16px 点阵 | 画板卡片带 `box-shadow: 0 12px 36px rgba(15,23,42,0.10), 0 0 0 1px rgba(15,23,42,0.06)`，单画板视觉唯一 |
| 正文主色 / 次要色 | `#141B29` / `#526075` | `#F1F5F9` / `#94A3B8` | 正文对比度 ≥ 4.5:1 |
| 主操作强调色 (`--kw-studio-accent`) | `#1358B3`（悬停 `#0E4691`） | `#60A5FA`（悬停 `#93C5FD`） | 焦点环 `2px solid var(--kw-studio-accent)`，对比度 ≥ 3:1 |
| 告警 / 错题强调色 | `#B42318`（底 `#FEF2F2`） | `#F87171`（底 `#2A1419`） | 错题本未结案红点徽章清晰醒目 |
| 三栏骨架尺寸（≥ 1280px） | 顶栏 `48px`；左栏 `256px`；中区舞台 `minmax(0, 1fr)`；右栏 `348px`；底部停靠抽屉 `38px`（收起态） | 同左 | 主舞台高度 `calc(100dvh - 48px - 工具栏/状态栏)`，严禁画布被挤压到 < 50% 视口高度 |
| 响应式断点 | `900–1279px`：保留单侧切换栏；`< 900px`：抽屉模式 | 同左 | 1440×900 与 1280×800 下 `documentElement.scrollWidth <= window.innerWidth` |

---

## 6. 100% 物理互斥文件归属矩阵与依赖顺序

| 施工分支 | 档位 | 独占可写文件白名单（严禁越界） | 依赖 |
|---|---|---|---|
| `kw37b-ui` | `gpt-6.3-astra` · `medium` | `apps/workbench/index.html`, `apps/workbench/src/components/TopBar.tsx`, `apps/workbench/src/v37/studio/StudioOpen.tsx`, `apps/workbench/src/v37/studio/studio-open.css`, `apps/workbench/src/v37/studio/GraphicStudio.tsx`, `apps/workbench/src/v37/studio/graphic.css`, `apps/workbench/src/v37/studio/authoring/Editor.tsx`, `apps/workbench/src/v37/studio/authoring/PosterReview.tsx`, `apps/workbench/src/v37/studio/standard/index.tsx`, `apps/workbench/src/v37/studio/standard/standard.css`, `apps/workbench/src/v37/studio/standard/Channels.tsx`, `apps/workbench/src/v37/studio/batch/workspace.css`, `apps/workbench/src/v37/providers/providers.css` | 无（Wave 1 并行） |
| `kw37b-perf-arch` | `gpt-6.3-astra` · `high` | `apps/workbench/src/App.tsx`, `apps/workbench/src/components/PreviewStage.tsx`, `rust/crates/kaiwu-server/src/control.rs`, `rust/crates/kaiwu-cli/src/main.rs`, `rust/crates/kaiwu-cli/src/asset_tray.rs`（新增）, `apps/workbench/src/v37/studio/asset_tray.rs`（删除）, `tests/v37/F07/drill.rs`, `tests/v37/B08/run.py`, `tests/v37/D01/run.py`, `tests/v37/K05/run.py`, `tests/v37/K10/run.py`, `tests/v37/R02/run.py` | 无（Wave 1 并行） |
| `kw37b-showcase` | `gpt-6.3-astra` · `medium` | `scripts/v37/build-showcase.mjs`（新建） | 无（Wave 1 并行；合入后由 `ctrl` 实跑生成展示包） |
