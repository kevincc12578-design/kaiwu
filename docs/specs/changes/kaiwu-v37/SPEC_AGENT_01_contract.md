# 施工 01 · 分层契约

本次首单 R01，仅在 Orca 任务明确指定后续编号时改用该编号的卡片及其档位。不得无指令扩大到其他卡片。你是被派遣的施工 Worker，只在本工作区实施代码、测试与证据，不递归派发。首单参数 --agent codex --model gpt-6.3-astra --effort high。标准服务选项 {"id":"serviceTier","value":"default"}，fastMode=false，不得提速。以实际派发回执为准。

## 1 目标

首单交付 R01 冻结分层契约。收到后直接实施并提交，不止于评审或写方案。后续编号按下方阶段卡给出的依赖和范围处理，其余事项交由 ctrl 统筹。

## 2 文件

先读仓根 AGENTS.md、docs/specs/changes/kaiwu-v37/SPEC_00_MASTER_CONTRACT.md、WIRE_APPENDIX.md 对应接口及 SPEC_VERIFY_GATE.md 对应用例。独占白名单为 rust/crates/kaiwu-contracts/src/**、packages/core-contracts/src/**、scripts/v37/contracts/**，另可写 tests/v37/当前任务号/ 和 docs/v37/evidence/当前任务号/。仅修改本单所需文件。任务 CSV 的建议位置和本单不同时按白名单实现领域逻辑，并回传实际接线代码/签名给 ctrl。其他文件不得改动，尤其是根依赖与锁文件、共用模块声明、全局路由和其他分支目录。禁动旧仓与基线证据。

## 3 起点

rust/crates/kaiwu-contracts/src/contract.rs:190,376,397 的 EUContractNode、EUContractGraph 和校验实现。packages/core-contracts/src/contract.ts:252 的 EUContractGraphSchema 与 src/protocol.ts:76 的消息类型。行号基于 cc1f648，先核对当前文件。后续卡的拟增文件并非已存在的 API。接线点按真实源码核实。

## 4 接口与交付契约

遵守总契约和附录。保留 v3.6 的兼容边界、现有数据与失败记录。缺少接口先确认是否正是本单待建部分。遇到真实跨路签名矛盾、需要扩大写集或假 API，立即用 Orca ask 附最小差异和建议给 ctrl，照版本指南结束回合等待答复。不得伪造观察或成功值。

## 5 实施顺序

1. 先重现失败或写一条针对性反例，确认确有缺口。保存输入与测试命令。
2. 首单具体动作如下。引入独立 v3.7 wire 模块与共享夹具。旧图的语义及哈希不变。Rust 定义一次，脚本生成 TS 或通过同一机器定义导出两端。检查层次、未知字段、格式版本、空编号、未授权证据与非法修订，禁止复制造出第二套可变默认值。
3. 针对当次编号实现下列验收动作需要的代码、夹具、错误分支和重开路径。补原始红灯、修订后绿灯、相邻失败样例及缺证情形。给出管控分支可执行的验收入口。
4. 检查 diff 和越界路径，提交本单范围内的可复查增量。外部能力未实测时，提交可独立验证的实现和缺口清单，不得用说明文件替代有条件完成的代码。

## 6 边界

禁止启动常驻进程、占用固定端口、操作独占编辑器、操作生产信任根、上传用户资料、付费生成、推送或全量回归。无凭据时继续离线和本地开发，明确待实测项。仅用自己的临时目录。允许为定向检查在本工作区离线安装锁定依赖。不得改共用配置，不得改其他工作区。

## 7 自检

首单目标 30–60 秒，建议执行 cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-contracts v37；pnpm --filter @kaiwu/core-contracts typecheck。若新文件采用其他语言或测试框架，改用等价的定向命令并说明。先核实测试有命中，0 个用例不能算通过。未入 workspace 的新 crate 可将自身与必要文件复制到临时副本，临时注册成员后编译和测试，回传真实接线要求，禁止在多个分支写锁文件。首次冷编译时间单列。后续单按本包与所属用例选 1–2 条定向检查，缺依赖随附错误原文。

## 8 完工回执

本地 git commit 只暂存本单文件。按 orchestration 工作者指引给直接负责人发 worker_done，含任务号、实际提交 SHA、范围、实际命令和退出码、测试数、复现及结果路径、未验项、需要接线的模块与依赖。遇到未完成项按真实状态汇报，工作区保持可接手。不清理别人的改动。

## 本路卡片

### R01 冻结分层契约 · P0 基线与首题

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 A01。牵头 引擎。估计 2 人周。
- 拟议落点 rust/crates/kaiwu-contracts 与 packages/core-contracts。
- 验收动作 从 v3.6 固定 EU、素材、修订及校验结果。先用同一组正反样本核对 TS 与 Rust，再生成只读绑定。禁止同一字段两份可写定义。
- 留证 契约清单、依赖图、双端拒绝记录。关联用例 AR01。

### K02 定义知识条目与权限 · P1 模型与契约

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 R01,K01。牵头 知识。估计 2 人周。
- 拟议落点 kaiwu-contracts 中的 KnowledgeClaim 与 KnowledgePin。
- 验收动作 按一条一断言建模。区分提示、条件与反例，记录适用域、来源、例外、有效期、正反样本及验证责任人。拒绝越项目读取。
- 留证 字段字典与越权拒绝样本。关联用例 KB02。

### B04 构建设计要求 · P1 模型与契约

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 B02,B03,K02。牵头 设计。估计 2 人周。
- 拟议落点 拟增 packages/core-contracts/src/media-brief.ts。
- 验收动作 输出观察、推断、冲突和建议，带来源时间与业务对象。错误编号拒绝入库，矛盾字段等待确认。
- 留证 结构校验结果、原话与修改对照。关联用例 V03,GD05。

### C01 新增平面工程契约 · P2 首稿与回放

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 A01,B04,R02。牵头 引擎。估计 3 人周。
- 拟议落点 kaiwu-contracts/src/contract.rs、packages/core-contracts/src/contract.ts。
- 验收动作 双端同步分支、规则域与画板引用。用 200 层样本验证业务树与绘制树分离，旧类型仍能打开。
- 留证 跨语言样例与拒绝反例。关联用例 V06。

Placement: this machine (local), 本地开物 v3.7 工作区及其已安装工具。
