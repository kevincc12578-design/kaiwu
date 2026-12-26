# K01 · KB01 离线复现

基线 992ab12ad456adec6811ee5b4c3b31df81796a1f。Windows，Rust/Cargo 1.99.1，Python 3.13.15，Node 24.20.0。初始执行 `cargo test --offline --manifest-path rust/crates/kaiwu-knowledge/Cargo.toml ledger` 退出 1，原文如下。

```
error: manifest path `rust/crates/kaiwu-knowledge/Cargo.toml` does not exist
```

在仓根运行 `python -B tests/v37/K01/run.py`。脚本在临时副本注册两个成员，复制锁文件及策略，只在副本执行上述命令并加 `-- --nocapture`。首次冷编译 17.90 秒，缺 ledger 模块 E0583。中间测试曾因 v3.6 摘要带 sha256 前缀失败 4 项，改用同库 canonical_json 和 sha256_hex 生成裸摘要。最终退出 0，冷构建 12.34 秒，Cargo 共 12.55 秒，6 项通过。见 [输出摘录](results.txt)，含三条原题、原文规范摘要和同一指纹的六次事件。三份输入见 tests/v37/fixtures/notebook。

- WK-001 从当前仓 Git 对象 cc1f648 提取 press 的按键解析段编译。Tab、Shift+Tab 可解析，Shift 和 BadKey 被拒。未连接 CDP，21 套真实焦点恢复待复测。
- WK-002 使用临时信任根和两种合成出口载荷。原签名验证原载荷成功，换构建后拒绝，新签名验证新载荷成功。31 套旧凭证和正式双出口待复测。
- WK-003 提取 cc1f648 的 handleDownload 函数体，在下载边界收集参数。四项只收到入口，缺图、字体样式和依赖清单。工作台真实下载、离线重建待复测。
- WK-004 仅为互动演示，未入账。原审计均为待复测，未导入规则。原件引用指向种子 issues 对应 ID 和 evidence，evidenceRef 绑定该条规范摘要。原审计现场文件和真实 Pin 未提供。夹具时间、修订、输入摘要代用的 pinHash、环境描述和复发链只用于隔离试验。历史计数来自种子。

## 管控接线

在 rust/Cargo.toml 注册 crates/kaiwu-knowledge，由管控更新锁文件。依赖同级 kaiwu-contracts 和工作区 chrono、serde、serde_json、tempfile、thiserror。入口 kaiwu_knowledge::ledger。项目服务鉴权后按项目提供专用私域目录，Ledger::open(root) 返回 Result<Ledger, Error>。Record 包含冻结 Incident 及 Pattern，受控词表提供领域、断言、错误码、版本族、单位及阈值，Pattern::fingerprint(&Incident) 计算指纹。私域原文、客户、路径、流水号均不得放入词表。Record::redacted() 只返回状态与根因类别。

Ledger::append(&Record) 返回 Result<bool, Error>，首次为 true，重试为 false。同号异体拒绝。records() 和 cluster(scope, fingerprint) 返回 Result<Vec<Record>, Error>，仅供授权侧读取。复发由调用方选定旧 issueId、最后事件 previousEventId 并提交 REOPENED，按指纹与作用域核对。追加文件不覆盖已有序号，不提供防管理员篡改或跨项目事务保证。真实证据引用校验、项目锁和命令事务、UI/MCP 接入及正式复测仍需后续接线。
