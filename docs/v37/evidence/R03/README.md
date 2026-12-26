# R03 固定工程知识快照

基点 `c7e8584afb02a48e24edd530fc7cafeac577c79e`。在同一台机器的两个临时根之间复制已提交工程。首稿修订 7 和已批准升级的修订 8 都按 C01 重开。重放前后两个根中 state 的完整字节相同。旧 Project 仍按原形读取。

## 复验

仓根 PowerShell，使用独立 Orca scratch。无端口、外发、生产信任根或新依赖。

```powershell
$env:CARGO_BUILD_JOBS='2'
$env:CARGO_TARGET_DIR=Join-Path $env:ORCA_CHAT_SCRATCH_DIR 'cargo-target'
$env:TEMP=Join-Path $env:ORCA_CHAT_SCRATCH_DIR 'r03'
$env:TMP=$env:TEMP
[void][IO.Directory]::CreateDirectory($env:TEMP)
cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-project --tests -- --nocapture
cargo check --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli
```

- 基点只加入 [snapshots.rs](../../../../rust/crates/kaiwu-project/tests/snapshots.rs) 的 unknown_graphic_is_denied 及 Actor、Service 导入，首条命令将 `--tests -- --nocapture` 换成 `--test snapshots`。冷编译退出 1，原文 ``error[E0599]: no method named `graphic_snapshot` found for struct `Service` in the current scope``。失败构建无 Cargo 总用时。
- 中间反例 deny_drift_even_with_a_recomputed_store_checksum 第 6 号变体删掉 graphic 并重算外层校验和，7 过 1 败。初始化时增加 graphic-v1，随临时目录原子发布。缺外层或首稿摘要不一致均拒绝，后续修订另核成功 COMMIT 的载荷摘要与完整文档摘要。
- 最终测试退出 0，8 项快照和 1 项旧错题通过。CLI 检查退出 0，首次 34.36 秒，最终 4.21 秒，54 条警告。零命中目标不计。取测试输出中 R03 开头的 JSON 与 [replay.json](replay.json) 对照。

## 升级与只读复原

合成输入复用 R01 工程、v34-defined-aurora EU、K02 字段和 C01 的日期冲突场景。载荷为 group 和 bitmap 两段测试字节。原请求中的 05.29 与 05.28 的冲突保留。原请求字节、输入根、绑定、EU、规则、字体、引擎、编译器、校验器、素材根相同。提示 color-a 从版本 1 更换为版本 2，知识根、清单、目录、Pin 和完整文档摘要改变。原请求只在内存中调整修订号以重建 B04，存储原文不动。

先 PROPOSE。缺独立批准或提交前移除新修订权限均返回 DENIED，仍在修订 7。恢复授权并提交批准的同一请求后为 8，重开重发仍只有两条事件和两条待发记录。复制 state、graphic-v1、writer.lock 后，修订 7 的完整复原值与升级前相等。移除旧授权后只允许读 8。另测未发布、有效期边界、缺逐项授权、提示冒充前提、错误父 Pin、同修订覆盖、篡改及缺失载荷、绑定、EU 和目录漂移。平面错题实写和重开重试产生一行，引用对应 Pin。

## 供 C04、工作台与 K04 接入

- 使用 `kaiwu_project::Service::new(private_root).with_clock(fn() -> Time)`。控制侧提供可信 UTC。缺时钟拒绝平面工程。现有 CLI studio_request 已注入 UTC 并用 `snapshot_value(actor, id)` 分派 GET。旧记录返回 Project，新记录返回 GraphicProject。私有目录与原请求不进 GET。
- 控制面调用 `provision_graphic(GraphicSnapshot, EUContractGraph, Policy, Vec<GraphicGrant>)`。原始输入、完整 BriefCatalog、完整 GraphicProject、独立有序绑定、已发布 claims、按原字节 SHA-256 索引的图层 payloads 同事务落盘。工作台从可信适配器取得这些值，禁止将请求体直接用作授权目录。未增加客户可写的初始化路由。
- `GraphicGrant` 按 actor、项目、修订唯一，含 epoch、expires、独立 expected 摘要、复核 ID 和 K02 的三组带前缀 `hash_canonical(&(project_id, record))`。另按 Access 核 Origin、License、Permission、Evidence、Decision。授权变化用 `set_graphic_grants(id, grants)` 完整替换。epoch 不匹配会拒绝。受信私有存储与 R02 政策共用事务，不防有权限改写整个私有根和授权表的攻击者。
- `graphic_snapshot(actor, id, revision: u64) -> Result<GraphicView>` 提供授权后只读的 snapshot、eu、digests。裸 `snapshot` 兼容内层 Project。完整对象仅供可信控制面。C04 后续需在同一事务扩展候选校验及提交，旧 stage 没有继任凭据，对平面工程返回 NEED_EVIDENCE。
- `kbRoot = digest(&claims)`，`assetRoot = digest(&catalog.assets)`，数组顺序固定。R03 采用 [manifest_digest](../../../../rust/crates/kaiwu-project/src/snapshot.rs) 的 kaiwu.inputs.v1 八摘要元组，Pin 另绑定用途、父摘要、修订与 epoch。目录可信方预演 `GraphicSnapshot::upgraded(pin, claims)`，独立核准下一版清单后安装授权。`stage_upgrade(id, pin, claims)` 返回 payloadRef，沿原 `command` 走 PROPOSE、独立精确批准、COMMIT。该入口只替换版本清单和知识，不能改层。
- 已注册 crate 内私有模块，未改公共路由、工作区或锁文件。待接真实授权目录、初始化调用方、工作台交互及 MCP 联调。合成审批与版本摘要未验证真实人签、生产凭据、外部二进制、字体或原媒体字节。未做渲染视觉签收、R05 增量等价或 R06 异机灾备，AR02 仅有本卡的快照重放证据。
