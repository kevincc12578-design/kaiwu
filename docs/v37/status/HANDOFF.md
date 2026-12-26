# 开物 v3.7 暂停交接

2026-12-13，按用户“这一轮过后交接，先暂停”收尾。**已暂停，须用户明确要求恢复后才继续。** 项目状态保留 In-Progress。没有推送、发布、合回主分支、登录外部账号、发送客户资料或发起付费作业。未代签人工验收。

## 当前分支与交付边界

- 本机集成工作区为 `D:\orca库\开物v3.7\ctrl-kw37`，分支 `kevincc/ctrl-kw37`。本轮基点 `4c8c911db88a65dd01dd43ec2a5b8808c7d7e425`。最后的实现提交为 `c324f5e392ff462bcc2f6e17cf7ab3597b8504aa`，本文件和矩阵另作交接提交。用 `git log -1 --format=%H -- docs/v37/status/HANDOFF.md` 核对交接提交。
- [87 项任务和 41 条验收矩阵](matrix.md)逐项区分已合入、定向检查与业务待验。本轮前已合入 68 项，补充接线单不重复计数。本轮合入 6 项计划任务和 3 项补充接线，累计 74/87 项，13 项尚未派发。41 条验收仍按证据逐项判断，未达到发布条件。
- 暂停消息到达时原三组分批命令仍在运行，最后两路在中止前已发出。只收这条命令的九路，保留分支、工作区、实物及证据。没有另开续派或返工单。

## 开箱复验

优先用本机固定试用版 `D:\kw37-build\ctrl-fcda9ac\Review-ee350d6`。程序、前端、六个 Fontsource 依赖和练习数据已分离存放。此版本固定于 `ee350d6`，不包含最后九路的新功能。需要本机 Node.js 和浏览器。一次开一个入口，保留终端用于一次码核准，结束时按 Ctrl+C。原始证据保存在旁边的 `tmp`，避免直接改动。

1. 运行 `Open-std-test.cmd`，点“标准图形工程”，确认编号为 `std-test`，选择本机获准的原字体 `C:\Windows\Fonts\simhei.ttf`，核实授权后点“读取标准工程”。已在 Chrome 重开 r12。目录 `outputs` 有 r5 的 960×540 PNG、JPG、基础 SVG，以及 r10 闭合曲线和 r12 渐变工程包。旧包不能覆盖新修订。ZIP 需要目标机上已有同修订授权工程和匹配字体。
2. 运行 `Open-kbwire-demo.cmd`，点“读取快照”，已在 Chrome 重开 r4。两条错题完成复测，缺独立签核时返回 `NEED_EVIDENCE`，仍未关单。原始轨迹在 `tmp\kbwire-M0AwAO\trace.json`。本机素材面板的切片、无回执、重开和锁区检查见 `tmp\handoff-6skq2m`。
3. 两个入口加 `--check` 初次缺字体依赖均退出 1，补全六个锁定包后均退出 0。上述两稿在独立目录用 Chrome 重开退出 0。标准稿原始目录为 `tmp\standard-6AUvAS`。操作限制见 [标准工程](../evidence/STANDARD/README.md)、[知识复测](../evidence/KBWIRE/README.md)和[本机供给](../evidence/OUTBOUND/README.md)。
4. [C08 工业海报](../evidence/C08APP/README.md)原交接工件在 `D:\kw37-build\ctrl-c08-7dd9479\handoff-gktBMQ`，其中旧启动器会引用工作区前端，避免跨版本混用。另有[独立灯展海报](../evidence/C08/README.md)材料在 `D:\kw37-build\bf03e941-C08-8c388eb1\c08-v3KWPX`，含 practice、transferred、delivery 和五段录像。两套都使用自制样本和人工意见。第二位设计师、整机离线和正式印刷仍待签收。

## 最后一轮

各分支带 `kevincc/` 前缀，目录位于集成工作区同级。下列检查引用各支实际结果，额外接线单独列出。

|分支|原提交 → 合入|结果与限制|
|---|---|---|
|kw37-d08|daad1b6 → 7751e2f|[本机评测](../evidence/D08/README.md) 6/6，10 例 11 文件匿名准备退出 0。audit 和 score 缺证退出 2，错摘要退出 1。没有两路实际分数。|
|kw37-e07|078d1e4 → 578c2d2|[模板](../evidence/E07/README.md)三套七档，105 层与 21 张 PNG 独立核对通过。跨目录依赖检查退出 1，ca34ba0 保留原目录入口并调整模块位置，边界与两入口 3×7 复验均退出 0。正式服务写入和印刷待验。|
|kw37-f03|981b013 → 1def65f|[逐件验签](../evidence/F03/README.md) 3/3，含篡改、到期和撤权。签发、生产下载和真人签收没有接通。|
|kw37-stage|1d38868 → 76168a3|[讲解演练](../evidence/STAGE/README.md)由 8eee064 注册，隔离 Chrome 一条链路三组检查通过，合成音日期偏差 3.067 ms。需配置 MEDIA_PYTHON 绝对路径和 PyAV。|
|kw37-f01|d667c49 → 29f2462|[审阅 PDF](../evidence/F01/README.md) 下载 4 件，7 项拒绝、6 次读回符合预期。预检退出 2，禁止生产。67cb1bc 将构建脚本移到浏览器源码目录外。|
|kw37-mx08|bd90ceb → e02e230|[三版轨迹](../evidence/MX08/README.md) 8 项及 9 次关键帧检查通过，每版 240 帧。仅平移，音频、公共入口及视觉待验。|
|kw37-batchapp|585455d → f6f59c6|[批次工作台](../evidence/BATCHAPP/README.md)由 c8b0e03 接现有账本。隔离测试 5/5，三次启动 6 → 57 → 60，仅补 3 项。旧批次只在原修订重开，升级前应先下载。|
|kw37-verify|b724f7f → 2857048|[平面核验](../evidence/VERIFY/README.md)由 ac58035 注册。独立读回器须与 CLI 同目录。隔离授权下 8 组浏览器检查通过，仅 SVG 的 GD04、GD05 有阳性实测。|
|kw37-r05|41f2472 → c7fd3e2|[增量计算](../evidence/R05/README.md)由 c324f5e 注册。隔离测试 8 项、账本重启 1 项、5 份独立读回通过。SVG 为测试编译器，正式出口与跨项目撤回待验。|

合入检查在 ctrl 根目录执行。九个提交均为交接实现提交的祖先，九个分支工作区检查时都无未提交改动。未发现本轮构建目录下仍运行的 kaiwu 或 kaiwu-readback。保留所有本轮工作区与证据。原始回执及最小检查日志在原 Orca 管控会话临时目录的 `CTRL_STATE.md` 和 `w13`。

- `node scripts/v37/boundaries/check.mjs` 因模板跨目录、审阅构建脚本引入 Node 依赖先后退出 1，修正后退出 0。用 `node apps/workbench/scripts/build-print-review.mjs` 构建本机审阅页退出 0，命令会打印 local.html 位置。[审阅样张](../evidence/F01/paper.pdf)已入库。
- `pnpm --filter @kaiwu/workbench typecheck` 及 `cargo check --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu --tests` 均退出 0。注册 R05 后 `cargo check --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-project -p kaiwu-cli --tests` 退出 0。保留编译警告。最后九路浏览器结果来自各自分支或隔离副本，未在最终合并版重复整套验收。

早期 A05、L08 与管控临时缓存的部分清理曾被自动策略拦截，未绕过限制。保留试用版、原始证据与已有工作区。恢复时不要将缓存或旧二进制当作当前构建。

## 主要缺口

- 真实模型、gflow 两种生成及账单没有验证。既有 0.114.0 保留，0.117.0 为本机隔离安装。严禁将工具可见、合成返回或本机回环计为实际供应商成功。
- V02 缺私域双人复核、隔离证明、独立转写、配对预测及成本。K09 合成候选漏拦 1/2、新增误拦 1/2，四组真实样本未齐，不得放行。独立错题签批仍缺。
- Live2D 仍缺获准的 SDK、Core、模型、Editor 官方工程重开和真实声画双机验证。视觉、版权、印前签样和发布均需授权人员确认。
- 历史仓 v3.5、Scrolltide 原件和同批 31 份报告缺失。A08 的 62 份重开未消除历史摘要差异，非 Shift 原生 5/10，21 套原计划及剩余全量回归见 [A08](../evidence/A08/README.md)。
- VERIFY 默认权限会拒绝，需独立配置 Verify、输出基准、字图、计划和证据授权。文件上限 1.5 MB。PNG/JPG 可读回但八项均未知，SVG 另六项未知。旧海报下载只检查来源，不能作为成品验签。F03 待审检查仍在项目锁外。生产下载应先解决锁内状态复查、独立批准存储、受信公钥和最终字节核验。审阅 PDF 合层栅格化，尚缺正式服务授权、印厂 ICC、PDF/X-4 认证及实体签样。

## 明确恢复后再执行

1. 在上述 ctrl 分支运行 `git status --short --branch`、`git rev-parse HEAD`、`git worktree list`。先对照本表、[任务依赖](../../specs/changes/kaiwu-v37/plan.json)、[交付调整](../../specs/changes/kaiwu-v37/DELIVERY_PRIORITY.md)和原 Orca 会话临时目录内的 `CTRL_STATE.md`。核对每路原提交是否已在当前 HEAD 的祖先链。未合入工作先读原分支 diff 与未跟踪文件，核实没有活动写者，不能重置或重复派发。
2. 优先复验最后合入的工作台入口和权限，保留现有证据。接入 E07、MX08、R05 的正式业务出口后，可按依赖并行推进 K10 知识签收和撤回、F02 动效网页映射、L11 角色包与低配回退。继而 E08 批次性能验收、L12 角色实机、MX09 成片读回。E08 等依赖满足后安排 F05 全量回归、F06 试用培训、F07 灰度回退。按 F07 → R06 → K11 → K12 完成迁移与知识验收，最后 F08 评审。外部缺证项不能自动转绿。
3. 按项目约定只用 codex、gpt-6.3-astra、medium 或 high，管控及验收 high。每批前显式校验 `{"id":"serviceTier","value":"default"}`，保持 `fast_mode=false`。本轮预检通过，运行回执未单独回显服务档。每个施工工作区使用独立构建、临时根、信任根和端口。按改动只复查受影响路径。
4. 若重建，使用新的独立目录和 `pnpm install --frozen-lockfile --offline --ignore-scripts`、`pnpm --filter @kaiwu/workbench build`、`cargo build --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu`，保留原试用版。独立读回还需构建 `kaiwu-verifier` 的 `kaiwu-readback`。禁止向旧仓、宿主设置或生产信任根写入。
