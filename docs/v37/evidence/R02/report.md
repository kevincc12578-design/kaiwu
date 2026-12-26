# R02 统一写入与事务恢复

基点 `5310d94e95eb10a044cea26c27a9addb8b887834`。临时接线上 6 项通过，涉及 AR01 的命令权限和断线重发、AR03 的进程退出恢复。尚未合入公共注册，也未验收完整 AR01、AR03。夹具沿用 R01 的合成 Project 和 v34-defined-aurora 旧 EU 图，独立权限表和本地 JSON 内容。无客户数据、上传、生成或计费。

## 复跑

仓根 PowerShell 运行。需要本机 Rust 和 Node、pnpm 锁定依赖，以及独立 ORCA_CHAT_SCRATCH_DIR。离线安装与下述两条绿灯均退出 0。

```powershell
pnpm install --offline --frozen-lockfile --ignore-scripts --filter @kaiwu/mcp-server... --filter @kaiwu/fonts --filter .
python -B -X utf8 tests/v37/R02/run.py --baseline
python -B -X utf8 tests/v37/R02/run.py
pnpm --filter @kaiwu/mcp-server typecheck
```

- [原始红灯](red.txt) 从 git archive 提取基点，冷编译 71 秒，命中 1 项，退出 101。原工具没有 command 属性。red.rs 后经 rustfmt 排版，原日志行号对应排版前。
- [绿灯](green.txt) 保存测试段并去行尾空白。[run.py](../../../../tests/v37/R02/run.py) 在临时副本中注册新 crate 和公共入口，离线构建原生 CLI，同步临时锁文件。最终编译 47.32 + 20.07 秒，测试 8.18 秒。自动设置 CARGO_BUILD_JOBS=2、聊天 scratch 下的 cargo-target、临时信任根、数据根与双回环端口 0。内部执行 `cargo build --offline --manifest-path rust/Cargo.toml -p kaiwu-cli` 和 `cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu r02_ -- --nocapture --test-threads=1`。现有未调用模块有 dead_code 告警。
- [用例](../../../../tests/v37/R02/cases.rs) 走真实 Axum TCP、原生 CLI stdio 以及 Node TS MCP stdio → SDK Client → 原生 CLI stdio。HTTP 和原生 MCP 并发提交同一 proposal，TS 再重发，均返回修订 7 和 draft，只留一项。改 payloadRef 后三者均 ID_REUSE。预览来源 403，无效会话 401，伪造 scope 为 INVALID_WIRE。跨项目、MCP 自动确认、换请求号借用审批及借 Origin 充 Evidence 均 DENIED。撤回后旧草稿 RECHECK_REQUIRED。
- 已批准 change 修改 leaf.payloadRef，重发仍是修订 8。旧基点 late 回执 STALE_BASE。重开 3 个事件、2 个待发项。另测两笔独立批准的并发提交，仅一笔成功，另一笔 STALE_BASE。缺内容 NEED_EVIDENCE，损坏索引 CORRUPT_INDEX，不自动重建。只读 GET 未创建 B01，工作台写入后第二个 Ledger 打不开，关闭后可重开。
- 故障只在测试副本注入，父进程等真实子进程退出再开锁。文件同步后替换前 exit(73)，重开修订 7、1 事件、1 待发、1 孤立暂存。替换后回包前 exit(74)，重开修订 8、2 事件、2 待发、0 暂存。两边均比对快照规范摘要、图层清单和事件，再重复提交两次，最终各有 2 个事件。摘要见 green.txt。

## ctrl 必需接线

公共文件未改。仅有本提交时原工作树缺新依赖和 engine 字段，需同步下列改动才能编译。可逐行对照 [wire.py](../../../../tests/v37/R02/wire.py) 的生产部分。**禁止把故障注入写入生产**。建议合入后复跑上面脚本，脚本临时注册测试，无需常设 main.rs 测试模块。

1. rust/Cargo.toml members 增加 `"crates/kaiwu-project",`，kaiwu-cli/Cargo.toml 的 [dependencies] 增加 `kaiwu-project = { path = "../kaiwu-project" }`，在管控工作区运行 `cargo check --offline --manifest-path rust/Cargo.toml -p kaiwu-cli` 同步并检查 Cargo.lock。无新增第三方包。
2. kaiwu-cli/src/engine.rs 的 KaiwuEngine 增加 `pub(crate) studio_jobs: Arc<Mutex<Option<crate::jobs::Ledger>>>,`，new 初始化 `studio_jobs: Arc::default(),`。Arc 和 Mutex 已导入，main.rs 已有 jobs 和 asset_store。不要另开 Ledger。
3. kaiwu-server/src/control.rs 顶部加 `mod studio;`，在 router 内 HEALTH_PATH 后、原安全中间件之前接下列路由。

```rust
.route("/api/v1/studio/projects/{id}/snapshot", any(studio::snapshot))
.route("/api/v1/studio/projects/{id}/commands", any(studio::commands))
```

4. 工作台按旧会话和来源策略 GET snapshot、POST 原始 Command，返回 data 为 Project 或 Reply。业务冲突如 STALE_BASE 返回 Reply.status=REJECTED，不能仅凭 HTTP 200 判通过。ID_REUSE 返回 409，DENIED 返回 403。MCP 复用 kaiwu_contract_patch 的 `{command: Command}` 形式，不混旧字段。TS 运行端由部署方指定 `KAIWU_STUDIO_BIN` 为本版原生 CLI 绝对路径，缺失报 CAPABILITY_GAP。旧 ChangeInputEU 仍走各自的 v3.6 分支。
5. 两端共用相同 repo root 和 studio_root()。默认两个旧目录映射到 .kaiwu-data/studio，自定义 KAIWU_DATA_DIR 须指向同一私有根。首个工作台命令经项目读取授权后持有 jobs-v37 的 B01 实例，MCP 不重开。B05 只通过既有 Ledger 读取接口使用该实例。本单没有 provider 调度。

## 接口与限制

`control::studio / mcp_tools → KaiwuEngine::studio_request → kaiwu_project::Service::command → kaiwu_contracts::v37`。按项目摘要目录取跨进程锁，锁内重开校验和、构造 Scope、校验授权与幂等键、校对 epoch、修订和目标，最后一次替换 state。授权按工作台和 MCP 两类本机身份，客户端不能选择身份。项目级访问表分 Origin、License、Permission、Decision、Evidence 和写目标，审批须由工作台匹配独立授权的完整 Command。其他用途默认拒绝。撤回方需在 set_policy 提高 epoch。

- 受信控制面用 `Service::new(&private_root)`、`provision(Project, EUContractGraph, Policy)` 初始化，用 `stage(Draft, Vec<Value>) -> Result<Hash>` 登记本地 JSON 内容并取得草稿摘要，写入 Command.payloadRef。Operation.from/to 指向图层旧、新 payloadRef。PROPOSE 只记提案，COMMIT 要求提案已存在、证据齐备、无待决问题及独立批准。批准与撤回用 `set_policy(Policy)`，无客户端授予入口。读取用 `snapshot(Actor, id)` 和内部 `audit(id)`。仅支持这两种修改动作，其他动作未获准时 DENIED，已获准但无实现时 CAPABILITY_GAP。
- 尚需管控和相应卡片接实际 UI 按钮、真实项目初始化与审批来源、领域内容解析和 pin 更新、作业授权与待发消费。未执行浏览器交互、生产签收、旧十工具全回归、校验器反向调用注入、干净机器重建和物理掉电。当前按整份项目重写，适用于本地小型草稿。校验和只检测意外损坏，依赖可信私有目录，不防本机有写权限者回滚。Windows 实测进程退出，未证明断电持久性。与 B01 一样使用 File 锁，未在最低 Rust 1.85 上实测。
