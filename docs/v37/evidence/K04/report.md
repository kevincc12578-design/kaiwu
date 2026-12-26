# K04 按范围取用知识

基点 `ee7fbe767da4749d2d7e679b51a97f20a1297a27`。KB03 的 Rust 离线检索、合成授权隔离和真实本地服务重开测试通过。未注册控制面或 MCP 工具。真实身份、客户目录、工作台展现、生产撤回、强制规则执行和人工签收待验。

## 复验

仓根 PowerShell。无端口、网络请求、外部模型或生产信任根。两个入口各用当前 Orca 会话的 scratch，服务数据在独立 tempdir。

```powershell
$root=Join-Path $env:ORCA_CHAT_SCRATCH_DIR 'K04'
$env:TEMP=$env:TMP=Join-Path $root 'tmp'
$env:CARGO_TARGET_DIR=Join-Path $root 'cargo-target'
$env:CARGO_BUILD_JOBS='2'
[void][IO.Directory]::CreateDirectory($env:TEMP)
cargo test --offline --locked --manifest-path rust/crates/kaiwu-knowledge/Cargo.toml --test query -- --nocapture --test-threads=1
powershell -NoProfile -File tests/v37/K04/reopen.ps1
```

- 红灯是在基点仅加入 [query.rs](../../../../rust/crates/kaiwu-knowledge/tests/query.rs) 的 `use kaiwu_knowledge::query::Request;` 和 `rejects_authority_in_request`。上面 cargo 命令退出 1，`error[E0432]: unresolved import kaiwu_knowledge::query`，冷编译失败无 Cargo 总时长。
- 绿灯退出 0，6 项通过，最终增量编译 3.07 秒，测试 0.03 秒。输入由 R01 Project 和 K02 b、p 合成，分别替换授权、时间、事实或单个记录。该组单独验证查询边界，未走 R03 初始化。
- [reopen.ps1](../../../../tests/v37/K04/reopen.ps1) 退出 0，1 项通过，过滤掉 9 项上游用例。首次编译 13.33 秒，最终增量编译 4.49 秒，测试 0.44 秒。下游临时 manifest 复制工作区锁到 scratch，离线解析测试消费者。仓库无依赖与锁文件改动。[reopen.rs](../../../../tests/v37/K04/reopen.rs) 复用 R03 的 fixture、grant 和 policy，实际 provision_graphic、stage_report、LOG_INCIDENT、重开 graphic_snapshot 和 Ledger。查询前后 state 文件字节和错题记录相同。最后撤掉图形授权，重新读取返回 DENIED。

## 命中和排除

重开测试只用合成工程 v34-defined-aurora、修订 7、leaf、用途 design、3.7 版本族。下表为一次 debug 实测，包含摘要核对、过滤、临时本地倒排索引与检索，不含磁盘读入、序列化和界面。前五行目录各含一条知识和一条错题，后五行各只放一条变体。耗时不代表大库性能。

|查询或隔离输入|投影或排除|微秒|
|---|---|---:|
|配色|color-a v1 HINT，OBJECT + TAG|891|
|为什么源码漏件|source / initial，OPEN，OBJECT + TAG|414|
|源文件不全怎么办|与上一行投影相同，两种说法来自授权标签|622|
|交付包|source / initial，OBJECT + FULL_TEXT|630|
|customer|空，原件私有正文不入索引|1111|
|错题 scope 为 other|空|321|
|同修订换 Pin|空|872|
|版本族 3.6 并重算指纹|空|278|
|未来修订 8|空|443|
|无证据权限|空|315|

领域测试逐项断言如下。排除明细只保存在离线测试中，工具响应不含拒绝列表。

|变体|观察|
|---|---|
|混入其他项目、用途、目标、版本 0、同版本不同断言和拒权目录|单查空，条件调用零次。混查与只查可见条目的完整投影逐字节相等|
|错受众、未发布、撤回、提示升级前提、缺 Claim / Review / Origin / Evidence / Permission 授权|均不参与召回或条件求值|
|错项目、错对象、缺 Use / Pin 授权|DENIED|
|修订不符、epoch 或知识根漂移|分别 STALE_BASE、RECHECK_REQUIRED、RECHECK_REQUIRED|
|有效期起点、起点前、终点等值含小数尾零和 +00:00|只命中起点|
|F1 改 F2、print 改 web、m1 改 m2、条件假或例外成立|分别排除|
|仅遮字体|color-b v1 CONDITIONAL，OBJECT，pending 为 ["FONT"]|
|三项事实与条件、例外都未知|保留 FONT、CHANNEL、MODEL、CONDITION、EXCEPTION 五项待核|
|五条前提、倒序目录、无关文本|默认展示三条，展开五条，排序稳定。无关查询展示空，五条前提仍保留给服务|
|客户端夹带 projectId、位置数组、513 字查询|拒绝|

## 接线与信任边界

`kaiwu-project` 已依赖 `kaiwu-knowledge`。新增公开模块 [kaiwu_knowledge::query](../../../../rust/crates/kaiwu-knowledge/src/query.rs)，无反向依赖。如下调用的完整可运行版本见 reopen.rs。

```rust
use kaiwu_knowledge::query as k;
let s = k::Snapshot {
    project: &view.snapshot.document.project,
    pin: &view.snapshot.catalog.pin,
    claims: &view.snapshot.claims,
};
let q = kaiwu_contracts::v37::decode::<k::Request>(raw, access.scope)?;
let results = k::search(&s, &access, &entries, &q)?;
let hits = results.display(false);
```

- `search(&Snapshot, &Access, &[Entry], &Request) -> kaiwu_contracts::v37::Result<Results>`。服务从当前操作者、QUERY_KNOWLEDGE 动作、获准目标、用途、项目和 baseRev 构造 Access。在同一授权窗口内取 R03 GraphicView、可信 UTC、当前 epoch、版本族、事实和 K02 Scope。接入已有事务时复用内部已验视图，避免递归锁。过期图形授权或整个快照过期时沿用 R03 的拒绝，禁止降级读取旧副本。查询会再核 Identity、Pin、Use、输入根、知识根、epoch 和声明。
- 独立可信目录提供 Entry，绑定项目、目标、用途、要求、获准搜索正文和同义标签。`permits` 按当前身份逐行核验整条目录记录、授权有效期、版本与撤回状态。知识原条目必须逐字段等于快照中该版且通过 K02。对象没有既定 Use 时，只能经独立授权作为 HINT 建议。错题用本项目截至选定修订的每题最新已验证 Record，回调还要核验原对象、历史 Pin、前驱链及证据读取权。不同对象的相似映射须由目录明确授权。不可信任客户端拼接的目录、单个 eventId 或裸 serde 记录。
- `requires` 中 None 表示目录无该限制，`facts` 中 None 表示现场未知。condition 回调按目标、快照和 when / exceptions 摘要读取可信判定，冲突或缺证返回 None，私域保留双方原文。pending 非空一律待核。索引按标签词 3 分、正文词 1 分，平分优先同对象、已知条件和稳定编号。每次只索引通过过滤的行，无跨请求缓存。中文双字与英文词匹配依赖受控标签，未测开放语义召回或计时侧信道。
- MCP 投影建议沿用 Rust `kaiwu_contract_patch.command` 已列出的 QUERY_KNOWLEDGE，服务校验会话和项目、基点、请求号、payloadRef，拒绝 approvalRef。受控解析的载荷仅 `{"objectId":"leaf","text":"源码漏件"}`，空文本用于开工推荐。只序列化 `display(false)`，明确展开用 `display(true)`。命中含 citation、reasons、pending。例 `{"citation":{"type":"INCIDENT","issueId":"source","eventId":"initial","state":"OPEN"},"reasons":["OBJECT","TAG"],"pending":[]}`。禁止返回原文、私有目录、分数、标题、缩略图、计数、排除记录或授权回调。无权行和无命中同为空数组，每次读或重试重新鉴权。
- `Results.premises` 仅供内部检查，含通过过滤的待核和已知前提，不受文本或前三条限制。执行器仍须按完整 Pin 核齐全部强制项，缺项或待核不得判通过。查询不执行、签收或写入任何规则。控制面载荷解析、会话授权、回执与结果引用、MCP / HTTP 注册及界面由管控接手。
