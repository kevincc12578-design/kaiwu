# 施工 06 · 凭证与项目服务

本次首单 A04，仅在 Orca 任务明确指定后续编号时改用该编号的卡片及其档位。不得无指令扩大到其他卡片。你是被派遣的施工 Worker，只在本工作区实施代码、测试与证据，不递归派发。首单参数 --agent codex --model gpt-6.3-astra --effort high。标准服务选项 {"id":"serviceTier","value":"default"}，fastMode=false，不得提速。以实际派发回执为准。

## 1 目标

首单交付 A04 同步签名与导出。收到后直接实施并提交，不止于评审或写方案。后续编号按下方阶段卡给出的依赖和范围处理，其余事项交由 ctrl 统筹。

## 2 文件

先读仓根 AGENTS.md、docs/specs/changes/kaiwu-v37/SPEC_00_MASTER_CONTRACT.md、WIRE_APPENDIX.md 对应接口及 SPEC_VERIFY_GATE.md 对应用例。独占白名单为 rust/crates/kaiwu-cli/src/artifact.rs、rust/crates/kaiwu-cli/src/workbench.rs、rust/crates/kaiwu-cli/src/proof.rs、rust/crates/kaiwu-cli/src/project.rs、rust/crates/kaiwu-cli/src/jobs.rs、rust/crates/kaiwu-cli/src/asset_store.rs、rust/crates/kaiwu-cli/src/job_ledger.rs、rust/crates/kaiwu-cli/src/batch.rs、rust/crates/kaiwu-cli/src/feature_flags.rs、rust/crates/kaiwu-cli/src/migrate.rs、rust/crates/kaiwu-cli/src/mcp*.rs、rust/crates/kaiwu-project/**、rust/crates/kaiwu-server/src/**、rust/crates/kaiwu-kernel/src/operators/patch.rs、rust/crates/kaiwu-kernel/src/operators/brand_migrate.rs、packages/mcp-server/src/**、rust/crates/kaiwu-kernel/src/operators/locked_geometry.rs，另可写 tests/v37/当前任务号/ 和 docs/v37/evidence/当前任务号/。仅修改本单所需文件。任务 CSV 的建议位置和本单不同时按白名单实现领域逻辑，并回传实际接线代码/签名给 ctrl。其他文件不得改动，尤其是根依赖与锁文件、共用模块声明、全局路由和其他分支目录。禁动旧仓与基线证据。

## 3 起点

rust/crates/kaiwu-cli/src/artifact.rs:230,296–325 检查 production_export 和 artifact_hash 后分流。proof.rs:187,225,240、project.rs:474、workbench.rs:83,164。kaiwu-server/src/control.rs:44–58。store.rs:118,205。行号基于 cc1f648，先核对当前文件。后续卡的拟增文件并非已存在的 API。接线点按真实源码核实。

## 4 接口与交付契约

遵守总契约和附录。保留 v3.6 的兼容边界、现有数据与失败记录。缺少接口先确认是否正是本单待建部分。遇到真实跨路签名矛盾、需要扩大写集或假 API，立即用 Orca ask 附最小差异和建议给 ctrl，照版本指南结束回合等待答复。不得伪造观察或成功值。

## 5 实施顺序

1. 先重现失败或写一条针对性反例，确认确有缺口。保存输入与测试命令。
2. 首单具体动作如下。区分产物变化、缺凭证、失效凭证与未授权。仍拒绝失效产物，返回可操作的复验原因，核对 React 与 HTML 各自的文件清单和摘要。新增故意过期、替换字节、缺文件、有效重验的对照，不写生产密钥。
3. 针对当次编号实现下列验收动作需要的代码、夹具、错误分支和重开路径。补原始红灯、修订后绿灯、相邻失败样例及缺证情形。给出管控分支可执行的验收入口。
4. 检查 diff 和越界路径，提交本单范围内的可复查增量。外部能力未实测时，提交可独立验证的实现和缺口清单，不得用说明文件替代有条件完成的代码。

## 6 边界

禁止启动常驻进程、占用固定端口、操作独占编辑器、操作生产信任根、上传用户资料、付费生成、推送或全量回归。无凭据时继续离线和本地开发，明确待实测项。仅用自己的临时目录。允许为定向检查在本工作区离线安装锁定依赖。不得改共用配置，不得改其他工作区。

## 7 自检

首单目标 30–60 秒，建议执行 cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli export。若新文件采用其他语言或测试框架，改用等价的定向命令并说明。先核实测试有命中，0 个用例不能算通过。未入 workspace 的新 crate 可将自身与必要文件复制到临时副本，临时注册成员后编译和测试，回传真实接线要求，禁止在多个分支写锁文件。首次冷编译时间单列。后续单按本包与所属用例选 1–2 条定向检查，缺依赖随附错误原文。

## 8 完工回执

本地 git commit 只暂存本单文件。按 orchestration 工作者指引给直接负责人发 worker_done，含任务号、实际提交 SHA、范围、实际命令和退出码、测试数、复现及结果路径、未验项、需要接线的模块与依赖。遇到未完成项按真实状态汇报，工作区保持可接手。不清理别人的改动。

## 本路卡片

### A04 同步签名与导出 · P0 基线与首题

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 A01。牵头 引擎。估计 2 人周。
- 拟议落点 kaiwu-cli/src/workbench.rs、artifact.rs、proof.rs。
- 验收动作 旧凭证与最新产物不同就提示重验。网页和源码分别验证，再在空目录核对两个真实文件。
- 留证 两类摘要、拒绝旧证据的测试。关联用例 V09。

### B01 作业和素材台账 · P1 模型与契约

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 A01,A07。牵头 引擎。估计 2 人周。
- 拟议落点 拟增 kaiwu-cli/src/jobs.rs、asset_store.rs。
- 验收动作 按项目、修订、输入摘要与请求号持久保存。重启可恢复，重复请求复用已有结果，费用未知时不自动再发。
- 留证 重启及重复提交轨迹。关联用例 V05。

### B07 外发范围与预算 · P1 模型与契约

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 B01。牵头 引擎。估计 2 人周。
- 拟议落点 kaiwu-server/src/control.rs、security.rs。
- 验收动作 针对服务、素材区间和数量单独授权。拒绝外发时网络记录为空，预算不足时暂停，媒体内容不能主动调用工具。
- 留证 授权与撤销记录、费用未知用例。关联用例 V04。

### R02 建立唯一写入口 · P1 模型与契约

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 R01,B01。牵头 引擎。估计 2 人周。
- 拟议落点 拟增 kaiwu-project，接入 kaiwu-server。
- 验收动作 UI、MCP 以同一命令口申请修改。旧修订被拒，相同请求重发只记一次。令一个工作进程中途退出，验证事务恢复无半成品。
- 留证 冲突记录、重启后账目及故障注入结果。关联用例 AR01,AR03。

### C04 建立受控修改机制 · P2 首稿与回放

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 C01,B04。牵头 引擎。估计 3 人周。
- 拟议落点 kaiwu-kernel/src/operators/patch.rs、locked_geometry.rs。
- 验收动作 按基础修订和允许字段提交。旧候选、锁区漂移和越权变更全部拒绝，撤销后恢复此前有效版本。
- 留证 差异记录及失败回滚演示。关联用例 V06,GD03。

### R03 固定工程知识快照 · P2 首稿与回放

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 R02,K02,C01。牵头 引擎。估计 2 人周。
- 拟议落点 kaiwu-project 的快照与迁移模块。
- 验收动作 保存输入、已发布知识、引擎、规则、校验器、字体及素材摘要。迁移前后用同一输入重放，只在新修订接受知识升级。
- 留证 快照清单、签收差异与只读复原。关联用例 AR02。

### D07 打通 MCP 和界面 · P3 重构与复测

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 B07,C04。牵头 引擎。估计 2 人周。
- 拟议落点 kaiwu-cli/src/mcp_tools.rs、packages/mcp-server。
- 验收动作 同一工程与基础修订执行相同操作，两入口共享任务记录、锁区和费用上限。旧十工具保持兼容。
- 留证 两入口结果及权限反例。关联用例 V06。

### E02 品牌版本迁移 · P4 批量与撤回

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 E01,C04。牵头 引擎。估计 2 人周。
- 拟议落点 拟增 kaiwu-kernel/src/operators/brand_migrate.rs。
- 验收动作 升级品牌时列出影响画板与例外。未批准的旧稿不改变，批准后能撤回到指定版本。
- 留证 变更预览、批准和回滚记录。关联用例 GD03。

### E05 批次导入与恢复 · P4 批量与撤回

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 E01,B01。牵头 模型。估计 2 人周。
- 拟议落点 拟增 kaiwu-cli/src/batch.rs。
- 验收动作 20 款产品映射到三版。按行号与输出规格记录结果，补齐一条缺失记录后仅重跑三项。
- 留证 60 项清单与重试次数。关联用例 GD05,V07。

### R05 增量计算与依赖失效 · P4 批量与撤回

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 R04,K07,E02。牵头 引擎。估计 2 人周。
- 拟议落点 kaiwu-project 依赖图与编译缓存。
- 验收动作 标记从素材、字体、知识到图层、片段、出口的实际依赖。局部改字后只重算受影响项，和全量输出独立比对。未知依赖转全检。
- 留证 命中清单、全量对照、未知降级记录。关联用例 AR02,KB06。

### F04 预算与服务故障 · P5 签收与回退

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 B08,D07。牵头 模型。估计 2 人周。
- 拟议落点 拟增 kaiwu-cli/src/job_ledger.rs。
- 验收动作 超额、任务迟到、账号失效与异常退出分别演练。已采纳的本地素材仍可用，已扣费未知时无重复生成。
- 留证 脱敏用量表与断网记录。关联用例 V04。

### F07 灰度及回退演练 · P5 签收与回退

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 E08,F03,F04。牵头 引擎。估计 3 人周。
- 拟议落点 拟增 kaiwu-cli/src/migrate.rs、feature_flags.rs。
- 验收动作 备份后迁移副本，模拟中断和恢复。关掉新入口后恢复旧只读工程，并另存未提交的用户修改和晚到结果。
- 留证 回退时间与前后文件核对。关联用例 V09。

### R06 迁移与灾后回放 · P5 签收与回退

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 R05,F07。牵头 引擎。估计 1 人周。
- 拟议落点 kaiwu-project 的迁移与恢复工具。
- 验收动作 在干净机器导入签收包，恢复历史知识版本和媒体引用。损坏索引时从日志重建。缺授权旧快照只可查看，不能重新发布。
- 留证 迁移前后摘要和灾后回放录像。关联用例 AR03。

Placement: this machine (local), 本地开物 v3.7 工作区及其已安装工具。
