# F04 · V04 隔离复验

基点 5b6f247edbeb8779264aefcf6e6d80cb20ce2fbd。只加换预算反例及测试引入时，B07 超时后返回 RECONCILE，D07 接受 DRAFT。[冷编译 53.05 秒，退出 101](red.txt)。[修订后 13 项退出 0](green.txt)，保留测试输出，去掉私有审批详情。首例增加不同模型，另测同一生成任务同时换账号和预算。

|隔离场景|输入 / 输出 / 图数|费用与处置|
|---|---|---|
|生图授权检查报 ACCOUNT_EXPIRED|未发送|无 SENT，无新增占额|
|回调报 ACCOUNT_EXPIRED，随后确认失败|2 / 0 / 0|未知时先核账，受控 CHARGED 后按上限占 6，下一笔 6 超过限额 10|
|超时后收到迟到 PNG|无账单，候选 1 张|UNKNOWN，同号复用，换账号及预算仍拒绝，独立 NOT_CHARGED 回执后才允许新申请|
|子进程发送中退出 74|无账单|UNKNOWN，重开 RECONCILE，回环 UDP 首次 8 字节，重试 0|

B07 仅本地及拒绝路径回环收包均为空。批准范围为合成片段 100–200 微秒，数量 2。子进程退出、索引损坏、迟到、失效及超额后用 Tray 重开已采纳 PNG 并解码核对原字节。D07 job_transports 走真实回环 HTTP、Rust 和 TS stdio，其他故障直接调 B07 及 D07 studio_job。未修改网卡，未登录、外发或付费，模拟账单不证明真实服务状态。供应商失效码映射、真实用量、物理断网和界面人工签收待验。

无新路由、依赖或持久格式。发送后适配器返回精确 ACCOUNT_EXPIRED 时保留原因，其他异常仍归 UNCONFIRMED。Ledger::account 的 reference 需项目内逐作业唯一。studio_job 返回的 usage.reference 为按作业脱敏的摘要，私有对账仍读 Ledger。新申请与发送共用未结检查，同账号 SENT 返回 ACCOUNT_BUSY。

在仓根复验，D07_REPO 也可使用已离线安装锁定依赖的本仓。本次为隔离依赖使用下列副本。

~~~powershell
$b='D:\kw37-build\5b6f247e-F04-67dfe461'
$env:TEMP=$env:TMP="$b\temp"
$env:KAIWU_TRUST_ROOT_DIR="$b\trust"
$env:KAIWU_DATA_DIR="$b\data"
$env:CARGO_TARGET_DIR="$b\cargo-target"
$env:CARGO_BUILD_JOBS=2
$env:CARGO_PROFILE_TEST_DEBUG=$env:CARGO_PROFILE_DEV_DEBUG=$env:CARGO_INCREMENTAL='0'
$env:D07_REPO="$b\d07"
$env:KAIWU_STUDIO_BIN="$env:CARGO_TARGET_DIR\debug\kaiwu.exe"
New-Item -Force -ItemType Directory $env:TEMP,$env:KAIWU_TRUST_ROOT_DIR,$env:KAIWU_DATA_DIR,$env:D07_REPO
git archive -o $b/d07.tar HEAD packages apps/workbench/package.json package.json pnpm-lock.yaml pnpm-workspace.yaml 'tsconfig*.json' 'apps/*/package.json'
tar -xf $b/d07.tar -C $env:D07_REPO
Push-Location $env:D07_REPO
pnpm install --offline --frozen-lockfile --ignore-scripts
Pop-Location
cargo build --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu
cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu -- b07_cases:: b01_cases::key_and_scope b01_cases::restart d07_cases::job_transports --nocapture --test-threads=1
~~~
