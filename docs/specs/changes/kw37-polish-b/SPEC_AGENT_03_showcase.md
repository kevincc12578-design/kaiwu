# 施工蓝图 03：真图展示包构建与实机自验截屏脚本（`kw37b-showcase`）

## 1. 任务目标与执行配置
- **唯一目标**：编写独立可复跑的 `scripts/v37/build-showcase.mjs`，基于 Wave 0 已落盘的 3 张 `gflow` 真实工业级产品摄影 PNG（`assets/v37/showcase/{lamp-hero,industrial-hero,spring-hero}.png` 与 `manifest.json`）以及当前工作区构建产物，自动构建全新隔离展示包（默认输出到 `--out` 指定目录，如 `D:\orca库\开物v3.7\build\Kaiwu-v3.7-Showcase`），生成 4 套真图可编辑工程（`c08-lamp`、`std-test r3`、`std-test r9`、`kbwire-demo r4`）与 4 个一键启动器（`Open-Lamp.cmd`、`Open-Channels.cmd`、`Open-Edited.cmd`、`Open-Notebook.cmd`），并以真实 Chrome 1440×900 自动验证冷开耗时、单画布、零报错、零横向溢出，截取 4 张高清实机验收截图并输出 `showcase-report.json`。
- **执行配置**：`--agent codex --model gpt-6.3-astra --effort medium`，服务档锁定 `default`（禁加速）。

## 2. 文件边界
- **必读上下文（只读）**：
  - `docs/specs/changes/kw37-polish-b/SPEC_00_MASTER_CONTRACT.md`（特别是 3.1 / 3.2 Schema）
  - `assets/v37/showcase/manifest.json`
  - `scripts/v37/open-c08.mjs`（复用本机启动器协议）
  - `tests/v37/C08/trial.mjs`、`tests/v37/STANDARD/host.mjs`、`tests/v37/STANDARD/channels.mjs`、`tests/v37/F06/handoff.mjs`、`tests/v37/KBWIRE/workbench.mjs`（参考真实创建工程、一次性核准码提取、多渠道七版生成、高级排版与限定区域换图、错题登记与复测交互流程！）
- **独占可写白名单（仅可新建/修改 1 个文件）**：
  1. `scripts/v37/build-showcase.mjs`
- **严禁触碰黑名单**：全部 `apps/**`、`rust/**`、`packages/**`、`tests/**`、`docs/**`、`assets/**`。

## 3. 现状与精确代码锚点
- 此前 `Review-94e97e1` 展示包中：
  - `std-test r3` 用的是 64×64 纯绿方块（`tests/v37/STANDARD/host.mjs:75`）
  - `std-test r9` 用的是 64×64 模糊同心圆靶子（`tests/v37/F06/handoff.mjs:23-29`）
  - `kbwire-demo r4` 用的是 80×80 纯黑方块（`tests/v37/KBWIRE/workbench.mjs:60-61`）
- 本轮 Wave 0 已落盘 3 张真实 `gflow` Nano Banana 2.1 工业棚拍 8-bit RGB PNG：
  - `assets/v37/showcase/lamp-hero.png`（374×470，160.3 KB）→ 用于 `c08-lamp` 台灯展海报 & `kbwire-demo` 错题本样例
  - `assets/v37/showcase/industrial-hero.png`（440×330，171.2 KB）→ 用于 `std-test r3` 砺川工业精密传动多渠道原稿
  - `assets/v37/showcase/spring-hero.png`（440×330，157.0 KB）→ 用于 `std-test r9` 春季新品改稿（在 `wide`、`square`、`story` 三版用真实 `spring-hero.png` 经裁切适配换图，彻底替换纯绿方块与黑白靶子！）

## 4. 精确接口与脚本契约（零省略）
1. **CLI 参数**：
   - `node scripts/v37/build-showcase.mjs --out <OUTPUT_DIR> [--bin <KAIWU_EXE_PATH>] [--skip-build-check]`
   - 若未传 `--bin`，按顺序查找 `join(process.env.CARGO_TARGET_DIR || join(repo, 'rust/target'), 'debug', 'kaiwu.exe')`。
   - 核验 `apps/workbench/dist/index.html`、`assets/v37/showcase/manifest.json`、3 张 PNG（逐一校验 SHA-256 与 `manifest.json` 一致！）以及 `C:\Windows\Fonts\simhei.ttf` 存在。
2. **输出目录结构（全隔离、可独立双击运行，不依赖源码目录）**：
   - `<OUT>/kaiwu.exe`（从 `--bin` 复制）
   - `<OUT>/apps/workbench/dist/`（从当前工作区复制）
   - `<OUT>/apps/workbench/templates/v34/`（仅复制必需 manifest 或模板支撑，确保 `kaiwu.exe workbench` 独立可起）
   - `<OUT>/scripts/v37/open-c08.mjs`（复制）
   - `<OUT>/inputs/`（复制 3 张 `gflow` 真图与 `manifest.json`）
   - `<OUT>/data/{Lamp,Channels,Edited,Notebook}` 与 `<OUT>/runtime/{Lamp,Channels,Edited,Notebook}`（隔离数据根与运行根）
   - `<OUT>/Open-Lamp.cmd`、`Open-Channels.cmd`、`Open-Edited.cmd`、`Open-Notebook.cmd`（格式同现有 `Open-*.cmd`，支持 `--check` 参数）
   - `<OUT>/Preview-Lamp.png`、`Preview-Channels.png`、`Preview-Edited.png`、`Preview-Notebook.png`（1440×900 真 Chrome 实拍图）
   - `<OUT>/showcase-report.json`（严格满足 `SPEC_00` 第 3.2 节 Schema）
   - `<OUT>/使用说明.txt`（简明中文说明，含 3 张 `gflow` 真图来源回执与 4 入口使用方式）
3. **4 套真图工程通过真实界面 + 真实核准码端到端生成（绝不手捏假 JSON 绕过后端！）**：
   - **场景 1 `Lamp`（`c08-lamp`）**：
     - 独立启服务，用真实 Chrome 打开，测 `coldStartMs.rootNavigation` 与 `coldStartMs.studioDirectLamp`；
     - 上传 `assets/v37/showcase/lamp-hero.png`（许可依据 `gflow nano2 棚拍台灯主图 · 仅限本机展示`），创建「橙屿造物 / 一盏春光 / 03.19 / D-18」完整海报并经真实终端核准码推进到定稿修订（标题改为「一盏春光 · 加场」、确认标题与日期、导出 PNG/ZIP 到 `<OUT>/outputs/Lamp/`）；
     - 重开 `/?studio=c08-lamp` 点「读取快照」，核对 `consoleErrors=[]`、`pageErrors=[]`、`externalRequests=[]`、`horizontalOverflowPx===0`、视口内可见 `<svg data-testid="kw37-board">` 数 === 1，截 `Preview-Lamp.png`。
   - **场景 2 `Channels`（`std-test r3`）**：
     - 独立启服务，用真实 Chrome 打开，测 `coldStartMs.standardOpen`（**严禁放宽默认 5s 导航超时，验证冷开 < 3500 ms！**）；
     - 进「标准图形工程」，加载本机 `simhei.ttf`，上传 `assets/v37/showcase/industrial-hero.png`（许可依据 `gflow nano2 精密传动主图 · 仅限本机展示`，标题 `精密传动新品`），创建七版多尺寸工业新品模板（品牌 `砺川工业`，日期 `2027.03.25`）并同步日期到七版至 r3，导出 r3 工程包与 PNG 到 `<OUT>/outputs/Channels/`；
     - 复制 data 目录给 `Edited` 使用前，先重开 `std-test r3`，验证视口内可见主画布数 `visibleCanvases === 1`（无双画布！）、零横向溢出，截 `Preview-Channels.png`。
   - **场景 3 `Edited`（`std-test r9`）**：
     - 基于 `Channels` 的 r3 数据副本独立启动，逐版将 `wide`、`square`、`story` 的标题经高级排版改为「春季\n新品」，并将图片区用 `spring-hero.png`（在浏览器 canvas 或 Python 裁切匹配每版允许区域尺寸的真实 8-bit RGB PNG，保留精美相机主体而非纯色靶子！）完成限定区域重绘替换并推进修订；导出 r9 横版 PNG 与离线动态 HTML 到 `<OUT>/outputs/Channels/`；
     - 重开 `std-test r9`，验证 `visibleCanvases === 1`（高级扩展预览默认折叠不形成双画布！）、零横向溢出，截 `Preview-Edited.png`。
   - **场景 4 `Notebook`（`kbwire-demo r4`）**：
     - 独立启服务，上传 `lamp-hero.png`（替换掉旧 80×80 纯黑方块！），创建 `kbwire-demo` 并按 `KBWIRE/workbench.mjs` 真实走通「检查并定位 → 登记错题 → 根因 KNOWLEDGE → 脱敏复现 → 修正标题保存 → 发起复测 → 保留独立签核阻断状态」至 r4；
     - 重开 `/?studio=kbwire-demo` 点「读取快照」，确认右栏首屏直接可见错题本/错题摘要与复测状态，验证零报错零溢出，截 `Preview-Notebook.png`。
4. **收尾核验**：
   - 关闭所有本次启动的子进程（确保 `finally` 块清理浏览器与 `kaiwu.exe`，绝不留孤儿进程）；
   - 对生成的 4 个 `Open-*.cmd` 逐一执行 `--check`，确认 4/4 退出 `0`；
   - 写出 `<OUT>/showcase-report.json` 并打印精炼汇总表。
5. **关键注意（避免 2 MiB 限制）**：
   - `StandardStudio` 单次保存请求体限制为 `2,090,000` 字节（`standard/index.tsx:110`）。因为 3 张真图单张仅 157~171 KB，在 `Edited` 场景对 3 个画板做重绘替换时，如每次都将整张 160 KB 重复塞进 `assets` 映射，累计 JSON（base64/byte array）可能接近上限——务必在裁切适配每个画板重绘区时，控制重绘区贴图尺寸为对应原图裁切区精确像素（≤ 440×330，且可复用同图资产或适当尺寸），并在脚本内加清晰日志防止超限！

## 5. 逐步施工步骤
1. 只读熟悉 `tests/v37/C08/trial.mjs`、`STANDARD/channels.mjs`、`F06/handoff.mjs`、`KBWIRE/workbench.mjs` 的确切操作序列与核准码匹配正则。
2. 编写 `scripts/v37/build-showcase.mjs`，模块化实现资产校验、目录装包、4 场景真 Chrome 端到端构造、冷开测速、单画布/零溢出/零报错断言、截图落盘与 `--check` 校验。
3. 运行轻量语法与只读前置校验，确保代码无语法错误、参数解析正确，提交干净 commit 并回报 `ctrl-kw37`。

## 6. 边界条件与严禁事项
- 严禁修改 `tests/**`、`apps/**`、`rust/**`、`assets/**`、`docs/**`；
- 在施工分支自检阶段**严禁跑完整 Rust 编译或长耗时全套展示包生成**（完整实跑由 `ctrl-kw37` 在合入 UI 与性能修复后的 Tier 1 阶段统一执行一次！）；
- 确保所有网络请求阻断外网（仅放行 `127.0.0.1`、`data:`、`blob:`）。

## 7. 轻量自检指令（≤ 30 秒）
```powershell
node --check scripts/v37/build-showcase.mjs
node scripts/v37/build-showcase.mjs --help
```

## 8. 完工回执格式
完成后在本施工分支执行干净 `git commit`，向 `ctrl-kw37` 发送 `worker_done` 附：
- 分支名与 commit SHA；
- `git diff --stat`；
- `node --check` 与 `--help` 真实退出码。
