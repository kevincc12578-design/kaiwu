# K03 根因分流

基点 `4e3ba528fea33c5c8d10aaf950a2fb1f942beb20`。单包领域测试通过，KB01、KB02 仅覆盖下表所列部分。没有启动服务、占用端口或调用外部生成。

## 复验

仓根 PowerShell，使用隔离临时根。账本和 K01 签名测试分别使用新建的临时目录。

```powershell
$root = Join-Path $env:ORCA_CHAT_SCRATCH_DIR 'K03-b54f3f7c'
$env:TEMP = $env:TMP = Join-Path $root 'tmp'
$env:CARGO_TARGET_DIR = Join-Path $root 'cargo-target'
$env:CARGO_BUILD_JOBS = '2'
New-Item -ItemType Directory -Force $env:TEMP | Out-Null
cargo test --offline --locked --manifest-path rust/crates/kaiwu-knowledge/Cargo.toml --lib --test triage -- --nocapture --test-threads=1
```

红灯只在基点的 `src/ledger/tests.rs` 末尾添加现有 `triage_code_cannot_be_relabeled_as_knowledge` 测试至第一条长度断言。用 WK-001 的隔离副本构造 OPEN/CODE，追加同题 TRIAGED/KNOWLEDGE，前驱正确且按新类别重算指纹。没有更改种子或原审计结论。以下为冷编译 37.65 秒后结果摘录，退出码 1。

```text
cargo test --offline --locked --manifest-path rust/crates/kaiwu-knowledge/Cargo.toml triage_code -- --nocapture
running 1 test
thread 'ledger::tests::triage_code_cannot_be_relabeled_as_knowledge' (25408) panicked at crates\kaiwu-knowledge\src\ledger\tests.rs:237:5:
assertion failed: matches!(book.append(&row), Err(Error::History))
test result: FAILED. 0 passed; 1 failed; 0 ignored; 0 measured; 6 filtered out; finished in 0.10s
```

修订后退出码 0，8 项单元测试、4 项集成测试。[green.txt](green.txt) 摘录已去掉路径和重复的 K01 种子正文。输入 [cases.json](../../../../tests/v37/K03/cases.json) 各列为用例、期望、现象、已判根因、预期去向、规则初态。没有根据自由文本猜测根因。

|根因|TRIAGED 去向|规则初态|
|---|---|---|
|CODE 解析故障|代码回归|需代码修复|
|ENV 缺字体或凭据过期|环境修复|无需推广|
|CONFLICT 品牌资料与现场意见相反|人工澄清|无需推广|
|KNOWLEDGE 折页例外遗漏|提取脱敏样本|知识缺口|
|PREFERENCE 临时换色|本项目获准范围内的偏好|无需推广|

- KB01 见 `triage_recurrence_keeps_rule_track_and_original_bytes`。同号重发一次入账，修订 7、8 两个原始现场同簇。归因改变指纹，用前驱保持原题关联。模拟修复与复测引用后在修订 11 重开，从磁盘重建后再次归因，代码与知识两条链各 7 件。逐字节比较首件，禁止重开时更换已知根因。关单不使规则生效。
- KB02 见 `triage_preference_is_project_and_scope_local`。A 蓝转红、B 红转蓝，各自目录、同题号和同指纹，alice、bob 分别可见本域，交叉读取、交叉归因和撤销归因证据权限后均 DENIED。冲突意见保留原文，拒绝夹带审批、路由或规则字段。没有生成任何 Claim。
- K01 复发测试现使用已分类 CODE 样本。旧 TRIAGED/UNRESOLVED 文件仍可重读、幂等重发和追加归因，新写缺根因拒绝 NEED_EVIDENCE。已知类别被替换或归因时换掉原始断言等不一致历史会拒读，原文件留存待核。原有 ruleRef 不赋予审批权，当前新增事件拒带 ruleRef。

## 管控接线

`kaiwu-knowledge` 已入工作区，新增公开模块 `kaiwu_knowledge::triage`，无新增库依赖。R02 的 `kaiwu-project/src/lib.rs` 中 `Service::command` 持有事务，`State::evaluate` 当前仅接受 Propose、Commit，其他动作返回 CAPABILITY_GAP。由管控在项目服务侧引入 `kaiwu-knowledge = { path = "../kaiwu-knowledge" }` 并接 LOG_INCIDENT 的归因载荷，沿用受控命令和独立授权，禁止把裸 Record 作为客户端写入口。

```rust
// history 为服务已核验的本项目有序记录，含全部前驱。作用域由服务独立解析。
let access = kaiwu_knowledge::triage::Access {
    actor: actor_id, scope: granted_scope, allows_evidence: &allows_evidence,
};
let proposed = kaiwu_knowledge::triage::plan(&history, &access, &request)?;
if let Some(row) = proposed {
    history.push(row);
}
let view = kaiwu_knowledge::triage::status(&history, &access, issue_id)?;
```

- `Request` 必填 eventId、previousEventId、at、causeClass、owner、evidenceRef。请求摘要、精确对象形状、项目、基点、角色、责任人和证据真实性由服务核对。不要依赖客户端指定 actor、scope 或规则状态。授权回调对前驱和新证据分别检查。模型只能提案，人工审批权不通过该端口授予。
- `plan(&[Record], &Access, &Request) -> Result<Option<Record>, ledger::Error>` 纯计算，None 为同事件重发，Reuse 对应 ID_REUSE。Some 时由服务将新事件、回执与待发记录同事务提交，按事件号幂等投影至私域 Ledger。不要在项目事务前独立写账。服务按项目隔离历史，不能把不同项目混入同一切片。
- `status(&[Record], &Access, &str) -> Result<Status, ledger::Error>` 第三参数为 issueId，只返回 state、causeClass、route、ruleState。去向描述处理类型，不是每次读状态都发送任务。仅知识缺口可进入后续脱敏流程，候选、评估和独立签收另行处理。

未验项目服务事务接线、真实身份与授权来源、HTTP/MCP、工作台搜索、真实修复复测、组织规则审批发布和人工验收。上述重开为真实文件账本读回，业务数据与证据引用为合成样本。
