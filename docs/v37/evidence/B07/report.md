# B07 外发范围与预算

基点 `4e3ba528fea33c5c8d10aaf950a2fb1f942beb20`。V04 本地授权和受控发送边界通过，真实界面、外部服务和账单仍待验。仅使用合成字节、临时数据库与 127.0.0.1 动态 UDP 端口。未登录、外发、付费或更改信任根。

## 定向复验

仓根 PowerShell 运行。首次冷编译到基线失败约 85 秒，按 red.log 创建与最后写入时间估算。最终增量编译 7 秒。留证去掉编译路径和 PowerShell 重定向标头。

```powershell
$root = Join-Path $env:ORCA_CHAT_SCRATCH_DIR B07
$env:CARGO_TARGET_DIR = Join-Path $root cargo-target
$env:CARGO_BUILD_JOBS = '2'
$env:TEMP = $env:TMP = Join-Path $root tmp
New-Item -ItemType Directory -Force $env:TEMP | Out-Null
cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu b07_cases:: -- --nocapture --test-threads=1
cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu -- b01_cases:: b05_cases:: --nocapture --test-threads=1
```

- [初始输入](red-input.txt) 放在 tests/v37/B07/cases.rs，在基点 jobs.rs 只追加本次末尾的 cfg(test) 引入，首条命令退出 101，[E0599](red.txt) 缺授权记录接口。
- 初版加入整包冒充片段反例后，第一条过滤器改成 `b07_cases::original_must`，[退出 101](slice-red.txt)。在 Delivery::validate_input 增加 clip_hash 等于 source_hash 即拒绝。重编码的片段与时段是否吻合仍依赖可信提取端。
- [B07 退出 0，6 项通过](final.txt)。合成原件含要求整包上传与执行工具的文字，测试用明确来源标签验证媒体、模型、自动化均无直接审批或发送权。回环端口在未授权、错误来源、整包替换及重放时接收队列为空。授权后只收到一次 approved 的 8 字节。记录包含授权、撤销、费用未知及重开状态。另验服务、账号、模型、范围、预算号、审批号、请求号、时间、数量与输入替换，过期、修订冲突、权限收回、重放冲突、超额、未知报价、跨账号共用预算和发送超时。B05 实际 generate 回调在缺授权、未知费用、无安装下分别拒绝，无 SENT。
- [B01 与 B05 退出 0](adjacent.txt)，10 项通过，按原设置忽略 1 项本机版本探测。

## 管控接线

未改 control.rs、路由、项目命令、模块声明、依赖或锁。沿用 R02 唯一命令口和私有服务持有的同一 jobs::Ledger。无新增注册。下列方法是内部控制面接口，未公开 HTTP 或 MCP。由 ctrl 在已鉴权项目服务内接线，禁止从客户端反序列化来源或审批决定，禁止直接将模型输出送入工具。

1. 使用 kaiwu_server::security::{OutboundOrigin, OutboundTerms, Delivery}。人工复核完整 Request 和条款后调用 Ledger::grant_outbound(origin, &scope, &req, terms)。仅服务端操作人上下文传 Operator。Scope 校验当前项目、修订、Approval、Permission、Origin 和 License，素材 scope 含 scopeRef。授权与撤销追加到 B01 索引，空历史不改变旧索引摘要。Ledger::outbound_history(project) 仅供授权管理端查询。Ledger::revoke_outbound(origin, &project_id, Some(&approval_id)) 撤单项，None 原子撤销本项目全部有效授权。无授权默认仅本地。已发请求不能远程撤回，历史回执仍按 B01 读取。
2. 媒体请求 inputs 仅一个已登记原件。payloadRef 取 Delivery::Clip 的 canonical hash 去掉 sha256 前缀。绑定原件与切片摘要、左闭右开微秒区间、数量和参数摘要。调用 Ledger::send_media(origin, &scope, &req, clip_bytes, quote, |job, terms, bytes| -> anyhow::Result<Receipt> { ... })。仅 SendOnce 进入传输，Existing 复用。可信本地适配器负责复核实际编解码区间、参数、数量、许可、服务能力和保留期限。发送失败进入 RECONCILE，成功登记提供方回执，后续仍由 B01 receive 和 account 核实结果及费用。
3. 生图用 Delivery::Prompt 或 Reference，固定 gflow/nano3 单张，payloadRef 沿用 params.payload()。调用 Ledger::generate_image(origin, &scope, &req, &installation, &params, |job, input, terms| -> anyhow::Result<(Option<Nat>, Rights)> { ... })。回调须从私有配置检查账号、方案、SKU、参考图许可、期限和可信费用上界。仅 B05 内部提交一次。底层 submit 和 Installation::generate 仍是接受可信回调的低层接口，集成须通过上述入口，不能另接无条件放行回调。
4. 同项目同 budgetRef 统一整数单位、固定总额。quote 缺失、超过单次批准上限或累计上限不足返回 BUDGET_REQUIRED，未占用请求号。可用新审批和新预算编号重新批准。仅已落盘作业占额，已扣费按批准上界保守计入，明确未扣费才释放。未决状态或未知计费冻结同预算，B01 同服务账号约束另行保留。回调拒绝或版本预检失败不会预扣。预算并非真实货币账单。

外部缺证由管控在具备授权样本、适配器、账号及费用许可后复验。仍需真实工作台仅本地开关与人工授权、片中指令处理、实际切片独立解码、外部网络记录与保留删除凭据、SKU 及计费核对。回环收包只覆盖本次发送函数，不能证明全应用网络隔离。
