# 施工蓝图 02：冷开提速与架构清债（`kw37b-perf-arch`）

## 1. 任务目标与执行配置
- **唯一目标**：
  1. 根治工作台冷开 `page.goto(origin)` 耗时高达 5.1~6.8 秒（触发 Playwright 默认 5 秒超时）的根因，使 `/` 与 `/?studio=...` 冷开稳定压至 **< 1,500 ms**；
  2. 清除 Rust/前端跨层偷渡：将 `apps/workbench/src/v37/studio/asset_tray.rs` 迁回 `rust/crates/kaiwu-cli/src/asset_tray.rs`，消除 `main.rs:3` 的跨四层 `#[path = ...]` hack，同步更新全仓 6 处测试路径引用；
  3. 更新 Rust 控制面回退 HTML 标题为 `开物 v3.7 · 平面与空间设计工程工作台`。
- **执行配置**：`--agent codex --model gpt-6.3-astra --effort high`，服务档锁定 `default`（禁加速）。

## 2. 文件边界
- **必读上下文（只读）**：
  - `docs/specs/changes/kw37-polish-b/SPEC_00_MASTER_CONTRACT.md`
  - `apps/workbench/tests/server-security.test.ts`（确保不破坏服务端渲染无 `window` 安全测试！）
  - `tests/v37/STANDARD/host.mjs`（确认冷开时序与默认 5s 导航断言）
- **独占可写白名单（仅可改以下 12 个路径）**：
  1. `apps/workbench/src/App.tsx`
  2. `apps/workbench/src/components/PreviewStage.tsx`
  3. `rust/crates/kaiwu-server/src/control.rs`
  4. `rust/crates/kaiwu-cli/src/main.rs`
  5. `rust/crates/kaiwu-cli/src/asset_tray.rs`（新增，从前端目录迁入）
  6. `apps/workbench/src/v37/studio/asset_tray.rs`（删除）
  7. `tests/v37/F07/drill.rs`
  8. `tests/v37/B08/run.py`
  9. `tests/v37/D01/run.py`
  10. `tests/v37/K05/run.py`
  11. `tests/v37/K10/run.py`
  12. `tests/v37/R02/run.py`
- **严禁触碰黑名单**：全部 `apps/workbench/src/v37/studio/*.tsx` / `*.css`、`TopBar.tsx`、`index.html`、`scripts/v37/build-showcase.mjs`、`docs/**`（含历史证据 `docs/v37/evidence/**` 与 `docs/v37/release-matrix/review.json`，严禁篡改历史冻结文件！）、`package.json`、`rust/Cargo.toml`。

## 3. 现状与精确代码锚点
- **冷开 6.8s 根因 1（`apps/workbench/src/App.tsx:258-304` & `801-816`）**：
  - 初始 `useEffect` 无条件同时发起 `api.listProjects()` + `api.listRegistry()`，紧接着立刻 `await loadProjectDetail(leadProject)` 把重型 3D WebGL 旗舰 `v34-defined-aurora` 塞进 `PreviewStage` 的 `<iframe>`，直接拖慢首屏 `load` 事件与主线程，甚至在 `studioOpen === true`（`/?studio=...` 直开创作工程）时仍在后台白白渲染 3D WebGL！
- **冷开 6.8s 根因 2（`apps/workbench/src/components/PreviewStage.tsx:116-191`）**：
  - `<iframe>` 在首帧直接同步设置 `src={previewUrl}`，如果恰逢 `window.onload` 尚未触发（例如首屏快速拉回项目列表），浏览器会等待重型 3D iframe 完成加载才结束 `page.goto(origin)` 的 `load` 事件，极易在冷启动/高负载下飙到 5,101~6,823 ms！
- **Control Server 标题（`rust/crates/kaiwu-server/src/control.rs:36`）**：
  - `<title>开物 v3.6 · 三域隔离实时调参工作台</title>` → 改为 `<title>开物 v3.7 · 平面与空间设计工程工作台</title>`
- **`asset_tray.rs` 跨层偷渡与全部 6 处测试引用（已 `git grep` 100% 锁定）**：
  1. `rust/crates/kaiwu-cli/src/main.rs:3-4`：`#[path = "../../../../apps/workbench/src/v37/studio/asset_tray.rs"] mod asset_tray;` → 改为 `mod asset_tray;`
  2. `tests/v37/F07/drill.rs:4-5`：`#[path = "../../../apps/workbench/src/v37/studio/asset_tray.rs"]` → 改为 `#[path = "../../../rust/crates/kaiwu-cli/src/asset_tray.rs"]`
  3. `tests/v37/B08/run.py:28`：`repo / "apps/workbench/src/v37/studio/asset_tray.rs"` → `repo / "rust/crates/kaiwu-cli/src/asset_tray.rs"`
  4. `tests/v37/D01/run.py:28`：`"apps/workbench/src/v37/studio/asset_tray.rs"` → `"rust/crates/kaiwu-cli/src/asset_tray.rs"`
  5. `tests/v37/K05/run.py:16`：`"apps/workbench/src/v37/studio/asset_tray.rs"` → `"rust/crates/kaiwu-cli/src/asset_tray.rs"`
  6. `tests/v37/K10/run.py:28`：`"apps/workbench/src/v37/studio/asset_tray.rs"` → `"rust/crates/kaiwu-cli/src/asset_tray.rs"`
  7. `tests/v37/R02/run.py:36`：`"apps/workbench/src/v37/studio/asset_tray.rs"` → `"rust/crates/kaiwu-cli/src/asset_tray.rs"`

## 4. 精确接口与实现契约
1. **`PreviewStage.tsx` 非阻塞挂载与挂起支持**：
   - 新增可选 prop `suspended?: boolean`（默认 `false`）；
   - 新增本地状态 `iframeReady`（初始 `false`）：在 `useEffect` 中，仅当 `!suspended && Boolean(previewUrl)` 时，待文档 `readyState === 'complete'`（或监听一次 `window.addEventListener('load', ..., { once: true })` 加 `setTimeout(..., 80)` 保底）后再将 `iframeReady` 设为 `true` 挂载 `<iframe>` 的 `src`！
   - 当 `suspended === true` 时，卸载/不渲染 `<iframe>`（显示轻量化暂停占位提示），并避免后台 3D WebGL 占用 GPU；
   - **严禁破坏服务端 SSR 安全**（所有 `window` / `document` 访问必须有 `typeof window !== 'undefined'` 守卫，确保 `apps/workbench/tests/server-security.test.ts` 12/12 全绿！）。
   - **严禁影响 v3.6 正常预览**：在普通页面访问 `/` 时，主页面 `load` 在 < 300 ms 完成后，iframe 立刻自动挂载并建立 `PreviewChannelBridge` 握手，用户与 v3.6 测试完全无感但 `page.goto()` 冷开不再被重型 3D iframe 拖死！
2. **`App.tsx` 首屏智能按需加载**：
   - 将 `suspended={studioOpen}` 传给 `<PreviewStage />`；
   - 当初始 `studioOpen === true`（`/?studio=...` 直入创作工程）时，**延迟后台 v3.6 项目列表与组件库拉取**，直到用户点击「返回工作台」（`studioOpen` 变为 `false`）才触发一次初始化拉取（用 `v36LoadedRef` 标记只拉一次）；
   - 当 `studioOpen === false`（访问 `/`）时，`api.listRegistry()` 改为非阻塞后台静默更新（与 `api.listProjects()` 解耦，不必阻塞 `loadProjectDetail`）；且 `api.getHealth()` 同样保持非阻塞。
   - **同时保持**：用户直接打开 `/` 后点击「创作工程」按钮零卡顿、不依赖后台项目是否拉完。
3. **`asset_tray.rs` 原样无损迁回 Rust crate**：
   - 使用 `git mv apps/workbench/src/v37/studio/asset_tray.rs rust/crates/kaiwu-cli/src/asset_tray.rs`（或等值复制+删除），保持其内部 Rust 逻辑、注释与公开签名 100% 不变（仅可将首行注释 `//! Included by kaiwu-cli.` 保留或微调，不改逻辑）；
   - 更新 `rust/crates/kaiwu-cli/src/main.rs` 与上述 6 处测试文件；
   - 检查 `tests/v37/B08/run.py`、`D01/run.py`、`K05/run.py`、`K10/run.py`、`R02/run.py` 中对临时沙盒复制文件的逻辑（确保它们把 `rust/crates/kaiwu-cli/src/asset_tray.rs` 复制到隔离副本里的对应 `rust/crates/kaiwu-cli/src/asset_tray.rs` 路径，而不是旧前端路径！如有差异务必逐文件读清并改对！）。
4. **契约冲突熔断条款**：若上述 5 个 Python 测试脚本内部在隔离构建副本时对 `asset_tray.rs` 目标路径有特殊硬编码或动态拼装且需要改动白名单之外文件，立即 `ask` 管控确认。

## 5. 逐步施工步骤
1. 检查 `tests/v37/{B08,D01,K05,K10,R02}/run.py` 与 `tests/v37/F07/drill.rs` 中引用 `asset_tray.rs` 的上下文，将 `apps/workbench/src/v37/studio/asset_tray.rs` 迁至 `rust/crates/kaiwu-cli/src/asset_tray.rs`，清理 `main.rs:3` `#[path = ...]` 并精准同步全部 6 个测试文件。
2. 更新 `rust/crates/kaiwu-server/src/control.rs:36` 标题为 `开物 v3.7 · 平面与空间设计工程工作台`。
3. 改造 `apps/workbench/src/components/PreviewStage.tsx` 与 `apps/workbench/src/App.tsx`，实现 `suspended={studioOpen}` 挂起、首帧不阻塞 `window.onload`、以及 `studioOpen` 初始直达时延迟 v3.6 后台数据拉取。
4. 在共享缓存下运行轻量自检，提交干净 commit 并回报 `ctrl-kw37`。

## 6. 边界条件与严禁事项
- Rust 检查必须使用共享构建目录 `$env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"; $env:CARGO_BUILD_JOBS = "4"`；
- 严禁触碰历史冻结文件 `docs/v37/evidence/**` 与 `docs/v37/release-matrix/review.json`；
- 严禁启常驻服务或占固定端口。

## 7. 轻量自检指令（≤ 60 秒）
```powershell
$env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"
$env:CARGO_BUILD_JOBS = "4"
cargo check --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --tests -p kaiwu-server
pnpm --filter @kaiwu/workbench typecheck
pnpm exec vitest run apps/workbench/tests/server-security.test.ts
node scripts/v37/boundaries/check.mjs
```

## 8. 完工回执格式
完成后在本施工分支执行干净 `git commit`，向 `ctrl-kw37` 发送 `worker_done` 附：
- 分支名与 commit SHA；
- `git diff --stat`；
- 4 条轻量自检命令的真实退出码，及 `git grep asset_tray` 在代码与测试目录的核对结果。
