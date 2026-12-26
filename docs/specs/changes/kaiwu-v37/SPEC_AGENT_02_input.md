# 施工 02 · 原生输入与独立核验

本次首单 A03，仅在 Orca 任务明确指定后续编号时改用该编号的卡片及其档位。不得无指令扩大到其他卡片。你是被派遣的施工 Worker，只在本工作区实施代码、测试与证据，不递归派发。首单参数 --agent codex --model gpt-6.3-astra --effort high。标准服务选项 {"id":"serviceTier","value":"default"}，fastMode=false，不得提速。以实际派发回执为准。

## 1 目标

首单交付 A03 修复按键回放。收到后直接实施并提交，不止于评审或写方案。后续编号按下方阶段卡给出的依赖和范围处理，其余事项交由 ctrl 统筹。

## 2 文件

先读仓根 AGENTS.md、docs/specs/changes/kaiwu-v37/SPEC_00_MASTER_CONTRACT.md、WIRE_APPENDIX.md 对应接口及 SPEC_VERIFY_GATE.md 对应用例。独占白名单为 rust/crates/kaiwu-verifier/src/**、rust/crates/kaiwu-kernel/src/rules/graphic.rs、rust/crates/kaiwu-kernel/src/rules/registry.rs、rust/crates/kaiwu-kernel/src/operators/verify_witness.rs、scripts/v37/boundaries/**、rust/crates/kaiwu-kernel/src/rules/mod.rs，另可写 tests/v37/当前任务号/ 和 docs/v37/evidence/当前任务号/。仅修改本单所需文件。任务 CSV 的建议位置和本单不同时按白名单实现领域逻辑，并回传实际接线代码/签名给 ctrl。其他文件不得改动，尤其是根依赖与锁文件、共用模块声明、全局路由和其他分支目录。禁动旧仓与基线证据。

## 3 起点

rust/crates/kaiwu-verifier/src/interactions.rs:209–270 的 press。拆分组合键时 Shift 被当作修饰符，末键分支缺失，最后返回 Unsupported key。对照 packages/verifier/src/interactions.ts。行号基于 cc1f648，先核对当前文件。后续卡的拟增文件并非已存在的 API。接线点按真实源码核实。

## 4 接口与交付契约

遵守总契约和附录。保留 v3.6 的兼容边界、现有数据与失败记录。缺少接口先确认是否正是本单待建部分。遇到真实跨路签名矛盾、需要扩大写集或假 API，立即用 Orca ask 附最小差异和建议给 ctrl，照版本指南结束回合等待答复。不得伪造观察或成功值。

## 5 实施顺序

1. 先重现失败或写一条针对性反例，确认确有缺口。保存输入与测试命令。
2. 首单具体动作如下。先让独立 Shift 键的无浏览器编码测试失败，再覆盖 CDP down/up、ShiftLeft、虚拟键 16、无文本、Shift+Tab、拒绝未知键。不得改模板、断言或只吞错误。把真机焦点序列及 21 套回放留给管控独占验收。
3. 针对当次编号实现下列验收动作需要的代码、夹具、错误分支和重开路径。补原始红灯、修订后绿灯、相邻失败样例及缺证情形。给出管控分支可执行的验收入口。
4. 检查 diff 和越界路径，提交本单范围内的可复查增量。外部能力未实测时，提交可独立验证的实现和缺口清单，不得用说明文件替代有条件完成的代码。

## 6 边界

禁止启动常驻进程、占用固定端口、操作独占编辑器、操作生产信任根、上传用户资料、付费生成、推送或全量回归。无凭据时继续离线和本地开发，明确待实测项。仅用自己的临时目录。允许为定向检查在本工作区离线安装锁定依赖。不得改共用配置，不得改其他工作区。

## 7 自检

首单目标 30–60 秒，建议执行 cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-verifier shift。若新文件采用其他语言或测试框架，改用等价的定向命令并说明。先核实测试有命中，0 个用例不能算通过。未入 workspace 的新 crate 可将自身与必要文件复制到临时副本，临时注册成员后编译和测试，回传真实接线要求，禁止在多个分支写锁文件。首次冷编译时间单列。后续单按本包与所属用例选 1–2 条定向检查，缺依赖随附错误原文。

## 8 完工回执

本地 git commit 只暂存本单文件。按 orchestration 工作者指引给直接负责人发 worker_done，含任务号、实际提交 SHA、范围、实际命令和退出码、测试数、复现及结果路径、未验项、需要接线的模块与依赖。遇到未完成项按真实状态汇报，工作区保持可接手。不清理别人的改动。

## 本路卡片

### A03 修复按键回放 · P0 基线与首题

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 A01。牵头 引擎。估计 2 人周。
- 拟议落点 rust/crates/kaiwu-verifier/src/interactions.rs。
- 验收动作 覆盖独立 Shift 的按下与释放、组合键和焦点恢复，原有 21 条失败计划均在未经删改的断言下通过。
- 留证 21 份原生回放记录、组合键反例。关联用例 V09。

### R04 隔离执行与验收 · P3 重构与复测

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 R03,D07。牵头 引擎。估计 1 人周。
- 拟议落点 kaiwu-verifier、kaiwu-server、拟增依赖检查。
- 验收动作 模型、生成器和预览只交提案。独立读回进程核对产物。用反向导入、越权直写和自行签收三份反例验证阻断。
- 留证 依赖检查和三份拒绝回执。关联用例 AR01。

### E06 八条平面规则 · P4 批量与撤回

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 C04,C07,E01。牵头 引擎。估计 2 人周。
- 拟议落点 kaiwu-kernel/src/rules/graphic.rs、registry.rs。
- 验收动作 为 GD 01 至 08 注入已知错误，八个正例通过、八个反例被正确拦截。缺证不得作通过。
- 留证 16 个最小样本和规则输出。关联用例 GD01。

### F03 生产权限与验签 · P5 签收与回退

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 E06,A04。牵头 引擎。估计 2 人周。
- 拟议落点 kaiwu-kernel/src/operators/verify_witness.rs、kaiwu-cli/src/artifact.rs。
- 验收动作 工程版本、规则、已签收变体与最终文件逐一匹配。改一字、换一图或过期签名都要求重新评审受影响输出。
- 留证 逐产物签名与篡改反例。关联用例 GD08。

Placement: this machine (local), 本地开物 v3.7 工作区及其已安装工具。
