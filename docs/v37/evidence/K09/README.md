# K09 独立留出评估 · KB05 / KB07

基点 `1a4ee978d3194d116708f7b9ad2d78a925ced3ba`。隔离副本初次未接模块，零分母反例触发 E0583、E0433，退出 101。修订后定向 6 通过，0 失败，16 过滤，退出 0。末次增量构建 17.00 秒，测试 0.05 秒。未用网络、服务端口、外发或计费路径。

```powershell
$root='D:\kw37-build\1a4ee978-K09-c5e1e200'
$env:TEMP=$env:TMP="$root\tmp"
$env:CARGO_BUILD_JOBS=2
$env:CARGO_TARGET_DIR="$root\cargo-target"
New-Item -Type Directory -Force $env:TEMP | Out-Null
python tests/v37/knowledge_holdout/run.py
```

跑法只在临时副本接模块和 K07 私有测试夹具，执行 `cargo test --offline --manifest-path rust/Cargo.toml -p kaiwu-knowledge --lib ::k09:: -- --nocapture`。输出根下的 [k09-synthetic.json](k09-synthetic.json) 是植入双故障的合成复核单。四行分别为原题、旧正样、未见稿、异渠道。基准漏拦 2/2、误拦 0/2，候选漏拦 1/2（未见稿豁免）、误拦 1/2（异渠道新增失败）。另测文字锚点和日期强调、已发布强制规则与提示候选、无权限、三轴串组、重复内容、未评、反例删除、复测冲突、落盘重开和撤回。基准保持不变。

**缺证**　两个域均未获得经授权、独立标注的真实四组样本，真实未见母稿族 0/3、正例 0/20、负例 0/20，率为 null。异渠道需与开发及其他组渠道不同，纳入独立未见计数。合成结果单列，不能据此签收。A06 为合成视听集，无核定答案。生产授权、真实盲测及 K10 人工发布链待验。

**接线**　ctrl 在知识 crate 声明 `pub mod holdout;` 即可，无新依赖。项目服务在锁内以可信 K07 最新 Head、原固定快照及 K08 修复前后快照和已提交回执构造 `Study`，对 `roster_key(&Batch)` 核验独立保管方封存的完整批次和本地使用权限，禁止从提案接收授权或分组标签。调用 `evaluate(&Batch) -> Result<Review>`，保存 serde_json::to_vec 原字节，复核时调用 `recheck(&Batch, &[u8])`。错误或 blockers 非空均阻断，空也不授予发布权。K07 比较器私有，K09 通过 path 编译相同 shadow.rs，仅评估该卡对应的不变量。
