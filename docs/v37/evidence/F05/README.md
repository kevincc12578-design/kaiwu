# F05 · V09 未通过

基点 `958c311e4d708042c0453b65c93c156280c68c9b`。本机隔离根 `D:\kw37-build\958c311e-F05-651189fc`，日志按 [diagnostics.json](diagnostics.json) 的 exit 键加 .log 查找。逐件摘要、门禁、双轨和同批性能见 [release.json](release.json)。原版 cc1f648 的 v34 目录无差异，pnpm、Cargo 锁文件相对原版各增加 23、139 行。无旧仓写入、外发、付费、生产签收或跨机结论。

## pnpm verify:gate 退出 1，首轮 3/19

|VG-RB|结果与复查位置|
|---|---|
|01|缺 bfc3736 的开物 v3.5 仓与 Scrolltide3DComponents.tsx。预检另验 31 份冻结 HTML 通过。|
|02、03、04|通过。语义与六反例、四套叙事双出口、31 份脱离工作区的源码构建。|
|05、07、12、13、14、16、18、19|点击 8 秒超时。依次为 Edith drift、Kinetic compare、Haven focus、Refract focus、Aurora matrix、Kinetix focus、Scrolltide focus、UI Moments spotlight。A02 单测原九控件含 15 的 focus，八个不存在，matrix 在已关闭的 df-dialog 内。|
|06、11、17|Quadrupole、Code XR、Aether 在 checkPublishedWitnesses 处摘要不符。|
|08|隔离根空缺公钥。仅用仓内 template-verifier-public.pem 规范为 LF 后以 --mcp-only 复跑退出 0，真实 stdio 返回 68 组件、31 份 Tier 2。未改首轮。|
|09|bench:dual 退出 1，同批仅 17 份。Code XR CSR / 预渲染 P95 为 33.4 / 50 ms，后者超 40 ms。负载含并行回归。|
|10|17 套五态报告复核通过。缺失与 09 同为上列九控件对应模板加 Linear、Screen Studio、Poolsuite、Axiom、Data Charts。Kinetic 等待交互状态超时，其余主题切换点击超时，见 gate.log。|
|15|Atelier React 在原 focus 点击前已触发 UI-03，4/5，eu_L2_at_collapse 对应 edge-at-fold-dock。|

## 交付和回退

- A08 兼容构建首交互 60/62，Kinetic 两格式等待检查器超时。独立进程从文件及回环地址刷新 62/62，双轨 EU 一致。归档签名验证 62/62，新产物匹配归档摘要 0/62，未重签。
- 原生同一 debug 程序，31 套逐一核对 cc1f648。原 21 套 Shift 边两轨均 3/3，文件按下释放及焦点首轮 20/21。全项 20/21、另组 9/10，首轮下载 59/62。POST projects/{id}/verify 中 Data Charts HTML 的 edge-dc-inspect、Refract React 的 rf-open-sales-pipeline 首步无稳定且无遮挡的指针目标，各 4/5。POST registry/export 分别双出口和 React 返回 403。独立新根 retry.mjs 复测两套均 5/5，四件读回，Data Charts 文件焦点通过。偶发风险保留。
- Code XR 正式界面 ZIP 的 22 件与原生下载一致，另带锁文件，离线空目录构建、刷新成功。dark 未提交时停机，保留截断的暂存副本，cc1f648 独立构建的 TS 工作台从完整副本读回 v36-0001，异根两出口均 403。仅覆盖副本回退，未证明掉电、旧 Rust 程序或未提交草稿可恢复。
- C08 四进程至 r7，旧修订、破损、缺授权和冲突拒绝，锁区像素不变，作业账本为空。C08APP 截断提交后重开、撤销、续改至 r9。STANDARD 至 r12，ZIP、PNG、JPEG、SVG 独立检查通过。均为同机自动操作。

## 复跑与限制

提交后在仓根运行 `python -B tests/v37/F05/run.py`，自动建独占目录、离线安装、构建并串行复跑，首行打印根。可设置 KAIWU_V33_ROOT、KAIWU_V35_ROOT、KAIWU_SCROLLTIDE_FILE 指向获准只读原件。本次分步执行，封装脚本做语法检查，未重复全套。复查本次结果可在隔离根 src 设置 ORCA_CHAT_SCRATCH_DIR 为父目录后运行 `node --import tsx tests/v37/release.ts`，缺 01、10 时拒绝汇总，完整后输出 release.json 并退出 1。定向复验为 `node --import tsx tests/v37/F05/retry.mjs v34-data-charts-12 v34-refract-crm`，保留同批构建及隔离环境变量。

pnpm build、typecheck、build:rust --debug（冷编译 87 秒）、定向 tsc 均 0。首次指定空元数据缓存离线安装失败，复用已安装只读元数据后成功。首次 ZIP 检查未计工作台附加锁文件，修正后通过。pnpm test 退出 1，400 过 1 败，server-security.test.ts 在 App.tsx:131 服务端读取 window。pnpm test:rust 首轮缺 D07_REPO、KAIWU_STUDIO_BIN、MEDIA_PYTHON，退出 101。补环境后 --no-fail-fast 退出 101，253 过 1 败 11 忽略。C04/changes.mjs 无法解析 TS 依赖，NODE_OPTIONS=--import=tsx 定向重跑 scene::c02_replay_and_reverse_across_reopen 通过。Node 首轮缺 MX02、MX03 向量，生成后 85/85。A02、A08 Vitest 18/18。忽略的专用夹具、真实外部服务、人工视觉及异机交接均未签收。
