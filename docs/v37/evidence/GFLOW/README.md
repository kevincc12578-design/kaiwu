# GFLOW · B05 / V05 待外部实测

基点 71778a77f614ba62df88fdbd98f412869090b2a6。原 PATH 实测 0.114.0，静态 nano3 查询退出 2。对照 [上游用法](https://github.com/ffroliva/gflow-cli/blob/v0.117.0/docs/USAGE.md) 与 [PyPI 0.117.0](https://pypi.org/project/gflow-cli/0.117.0/) 后核验 wheel SHA-256 为 d411a0996de1ca96982bd3b851349ab67412670be4801c0da370eca32290cffa，uv 在下列 pin 试装 56 包，版本、image 帮助与 capabilities 退出 0。新版声明 generate.image、reconcile 为 partial，idempotent_submit 为 no。跳过新版在线模型查询。未读取宿主凭据，未登录、外发素材或计费。

## 本机复验

~~~powershell
$b='D:\kw37-build\71778a77-GFLOW-cdba51f9'
$env:TEMP=$env:TMP="$b\tmp"
$env:CARGO_TARGET_DIR="$b\cargo-target"
$env:CARGO_BUILD_JOBS=2
$env:GFLOW_TEST_EXE="$b\pin\Scripts\gflow.exe"
$env:B05_LOCAL_PROBE=(Get-Command gflow).Source
cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu b05_cases:: -- --nocapture --test-threads=1 --include-ignored
~~~

修复前 gflow_cases:: 的 paint @me 反例退出 101，冷编译 76 秒。修复后上述命令退出 0，9 过 0 失败。覆盖 B07 权限及预算拒绝、旧版、未知结果禁重发、缺模型保留回执、过期修订、独立批准、账本缺失与篡改、采用幂等和重开。成功分支使用私有 dispatch 注入，调用隔离包真实参数解析、image_result 和 OperationRecorder，构造服务数据。两张合成 PNG 重开摘要如下，费用均为 UNKNOWN。

- t2i  f01a6ad0892eedf260e0247e6e0882912ed0229eb77cad05a14c426c97b8b0d9
- i2i  b713d7bbf11d8bf939761142c122ff12bcabb1ec795ce323425b4b02fd2167b0

## 管控接线

已有 gflow 模块，无新增依赖。服务端固定受控 venv（含同目录 Python 与 SQLite）、独立账号 home、profile、生成工作根和启动器摘要，两个模型字段均为 gflow::NANO3。启动器摘要不覆盖依赖。0.117.0 的 api/dto.py 明示 ogiZ0b 缺 model_name_type，未核实可返回实际模型的路径时 entitlement 应返回 CAPABILITY_GAP。提示走进程参数，含 @ 的输入拒绝，PNG 引用仅走已批准的单独素材。

1. 服务生成 Request，payload_ref 用 Params::payload，B07 grant_outbound 按 Prompt 或 Reference 原件摘要授权。调用 Installation::submit_nano3，服务回调核实账号、方案、观测能力、授权范围与可信上限报价。不要另行 submit。
2. Installation::inspect_local 按原请求参数、账号、项目号和媒体号只读查 gflow.db。缺标识、无唯一记录时保持待对账。无模型证据不采用。目录仅证明本机记录，可信费用凭证另走 Ledger::account。
3. Installation::preview_nano3 返回 Candidate 和 PNG，会话持有 Candidate。人工选择经 Installation::adopt_nano3 以独立批准号交 Tray::confirm，重开走 Tray::list/read。共享命令、UI 与身份授权由管控接线。尚缺两次真实生成、服务回执与图片、账单、工作台及人工视觉验收。
