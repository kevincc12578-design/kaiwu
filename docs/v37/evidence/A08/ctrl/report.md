# A08 管控复验

V09 未通过。以下结果只覆盖本机工程行为，不代替旧件一致性、跨机交付或人工签收。原始失败见 [A08 首测](../README.md)。

## 原生回放与重开

|提交|命令|结果|证据|
|---|---|---|---|
|926f1d6|pnpm exec vitest run tests/v37/A08 --passWithNoTests=false|退出 0，11 项通过|[测试](../../../../../tests/v37/A08/baseline.test.ts)|
|c09095f|node --import tsx tests/v37/A08/native.ts --other-10 v34-haven-admin flagship-quadrupole-field flagship-talmo-studio flagship-edith-monitor v34-refract-crm|退出 0，5/5|[程序](retry5.identity.json) · [逐项](retry5.jsonl)|
|d3b5f86|node --import tsx tests/v37/A08/native.ts --native-21|退出 0，21/21|[程序与原计划](native21.identity.json) · [逐项](native21.jsonl)|

两批使用同一 SHA-256 为 e4c24e65f50d8cfbf26947901abdaa19d3b93cf06c2b26163309303f1f9fc626 的 debug 程序，运行时报告 kaiwu 3.6.0。首次通过 PowerShell 单字符串展开传参时被入口断言拦下，退出 1，未执行任何项目。表中为直接传参的实际回放。独立临时目录、信任根和动态端口，未提交私钥。按 cc1f648 比较原契约、所有边及 21 个 Shift 计划。原始回放每份保留 HTML 和 React 的观测摘要、UI-03、步骤、独立验签与下载结果。fileFocus 另记导出网页上 Escape 恢复焦点后受信 ShiftLeft 按下与释放。未把浏览器补测当作 Rust 内部事件日志。

初次非 Shift 组的 5 个通过项仍属于 22323e3，不能与上述复测合并声称当前版本 31 套同批通过。兼容工具链 62 份实物已重开，62 个旧摘要仍不匹配，未改旧凭证、模板或断言。

## 故障复现与修复

在 rust/Cargo.toml 上运行 cargo test --locked --offline，分别指定包 kaiwu-cli 的 react_export_preserves_signed_binary64 和 kaiwu-verifier 的 profile_recovers_after_brief_sharing_violation。修改前均退出 101，修改后各命中 1 项，退出 0。

- 数值 0.11255924170616113 用普通 JSON 解析重开后的摘要为 8b57670577fa28e3b4977b55b097babfc4ec6c221959ee9c6fe084531bd037c8，签名前为 660281029a99ed56ad39c8b4cb30edca62d39fdb59cd8aea5185f4322981c06c。React 读回现使用已有 canonical 解析，再按原要求验证签名、观测、文件和授权。
- Windows 独占文件句柄延迟 120 ms 释放，原清理返回错误 32。仅对 Chromium 已退出后自建 profile 的共享冲突做有界重试，其他错误继续上报。Haven 复测通过。

## 全仓回归

基点 d3b5f86。pnpm typecheck、pnpm test、pnpm build、pnpm build:rust 分别退出 0，耗时 40、102、3、148 秒。本地生成的 release 文件 rust/bin/kaiwu.exe 的 SHA-256 为 e72df12c32305de94d24b5e2ea5d1ef71fef9854a9ea75dce95056063a66a046，未替换宿主程序。Rust 全量测试与 19 项主门禁见后续记录。

`pnpm test:rust` 耗时 93 秒，退出 101。kaiwu-kernel 的 real_witnesses.rs 第 21 行要求 verifier-private.pem。隔离信任根只放仓内公钥，缺少该私钥，未访问宿主私钥或修改断言。测试中止后未执行的目标不计通过。

`pnpm verify:gate` 耗时 696 秒，退出 1，4/19 通过。开始时为 d3b5f86，门禁执行期间合入了证据与 B05 Rust 适配，08 完成后合入 R02。以下历史结果不能覆盖变更后的 MCP 或新二进制。01、09、10 的缺口分别保留。对应性能样本与每套双出口重开见[首测明细](../README.md)。

|VG-RB|结论|原门禁观察|
|---|---|---|
|01|失败|未找到 v3.5，预检另缺 Scrolltide 原件|
|02|通过|31 套语义检查和 6 个拒绝用例符合预期|
|03|通过|Edith、Veltrix、Code XR、Aurora 双出口显示叙事修改|
|04|通过|31 个独立工程完成类型检查与 Vite 构建，无工作区导入|
|05|失败|Edith 点击 drift 超过 8 秒|
|06|失败|Quadrupole 已发布凭证指向不同产物|
|07|失败|Kinetic 点击 compare 超过 8 秒|
|08|通过|MCP Stdio 返回 68 个组件、31 套双出口项目和零旧模板，历史公钥验签成功|
|09|失败|缺同批 31 份基准报告|
|10|失败|17 套完成五态采集，另 14 套超时，未作人工签收|
|11|失败|Code XR 已发布凭证指向不同产物|
|12|失败|Haven 点击 focus 超过 8 秒|
|13|失败|Refract 点击 focus 超过 8 秒|
|14|失败|Aurora 点击 matrix 超过 8 秒|
|15|失败|Atelier 点击 focus 超过 8 秒|
|16|失败|Kinetix 点击 focus 超过 8 秒|
|17|失败|Aether 已发布凭证指向不同产物|
|18|失败|Scrolltide 点击 focus 超过 8 秒|
|19|失败|UI Moments 点击 spotlight 超过 8 秒|

10 的 14 套中，Kinetic 等待页面条件超时。Edith、Haven、Refract、Aurora、Atelier、Kinetix、Scrolltide、UI Moments、Linear、Screen Studio、Poolsuite、Axiom、Data Charts 均在主题按钮处超时。保留旧凭证、截图判据和无删改的原生计划，后续 F05 必须复核原门禁。
