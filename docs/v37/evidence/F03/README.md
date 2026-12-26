# F03 逐件生产验签

基点 `4c8c911db88a65dd01dd43ec2a5b8808c7d7e425`。在隔离海报工程提交修订 2，向原 `poster_download` 提交 `sha256_hex(b"replacement")` 和 SVG 格式。原入口返回 Ok，期望 NEED_EVIDENCE 的测试退出 101，首次编译 2 分 06 秒。该入口只核对来源，仍保留其兼容行为。

## 接线

- `artifact::studio_sign::Production` 已在 artifact.rs 内挂接。受信控制端提供 Service、actor、project、revision、当前有效的 A04 KaiwuPermissions 和逐项授权查询。只允许 Workbench、生产导出许可和 R03 的 RequestExport 同时有效。默认本地编辑授权没有该动作。不得根据客户端请求添加授权。
- 每个画板、格式和变体各建一个 `kaiwu_kernel::operators::verify_witness::production::Output`。由 VERIFY 提供当前 E06 Plan 和独立 Observations，控制端传入实际交付字节、变体、复核引用、签收时间和截止时间。对 E06 的 decision_id、evidence_id 和签样、复核引用分别查询 Decision、Evidence、Review。签收时间由控制端固定，验签用系统 UTC。R03 的 validator_hash 必须和采集计划一致。
- `approval_id(&output)` 返回含 sha256 前缀的精确审批摘要。仅在授权人逐件通过后独立记录 Purpose::Approval。签发用 `sign(&output, &root)`，保存 SignedOutput。下载时重新解析受信输入并调用 `verify(&output, Some(&receipt), &public_key_pem)`，只返回其成功交出的字节。签发与核验均在 with_provider 内复核当前修订和 epoch，授权回调不可重入项目锁。手工海报的待审检查沿用锁前的 poster_download，若需把待审变更与放行也串在同一事务，须由项目服务增加锁内检查。
- 未改公共路由。控制端仍需接入真实采集、逐件审批存储、受信公钥及生产下载调用。当前八项均要求 PASS，缺测 UNKNOWN 不放行。仅适用 E06 支持的图片，未验证源包重建、真实许可、生产信任根或人工视觉签收。

## 复跑

```powershell
$b='D:\kw37-build\4c8c911d-F03-54a1960c'
$env:TEMP=$env:TMP="$b\tmp"
$env:KAIWU_DATA_DIR="$b\data"
$env:KAIWU_TRUST_ROOT_DIR="$b\trust"
$env:KAIWU_REPO_ROOT=$PWD.Path
$env:CARGO_TARGET_DIR="$b\cargo-target"
$env:CARGO_BUILD_JOBS='2'
New-Item -ItemType Directory -Force $env:TEMP,$env:KAIWU_DATA_DIR,$env:KAIWU_TRUST_ROOT_DIR | Out-Null
cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu f03 -- --nocapture
```

退出 0，3 通过，62 过滤。[测试](../../../../tests/v37/F03/production.rs) 复用 C07 实际 SVG、PNG 和 E06 留存读回，其他测量、海报验证器标识、时限及授权为合成夹具。每次在临时目录生成新测试根，销毁服务后用公钥重开验签。[两件回执](receipts.jsonl) 只记录该次测试，未保留密钥。未启动网络服务、调用计费接口或变更旧下载路径。

| 反例 | 结果 |
|---|---|
| 缺凭证、缺 GD08 测量 | NEED_EVIDENCE |
| 无导出权、MCP、撤回单件批准、GD05 改字 | DENIED |
| 文件改字节、换图、串件、错公钥、篡改签名时间、有效签名已过期、pin 或验证器或 epoch 变化 | RECHECK_REQUIRED |
| 撤回 SVG 后重验 PNG | PNG 字节一致 |
| 提交重试、重复验签、撤销 | 重试返回原回执，验签未增加事件，撤销至新修订 3 后旧件 STALE_BASE |
