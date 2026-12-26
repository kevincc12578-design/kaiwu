# F07 · 隔离副本灰度及回退

基点 `958c311e4d708042c0453b65c93c156280c68c9b`。原基点 build 报 `no bin target named kaiwu-migrate`。Cargo 自动发现独立子入口，无需注册或新依赖。Windows 本机冷编译依赖 69 秒。测试用当前服务写入的隔离合成数据，无网络、端口、生产信任根或真实扣费。

## 复验与 R06 回放

从仓根执行，预设自有 D 盘 TEMP、TMP、CARGO_TARGET_DIR 和 CARGO_BUILD_JOBS=2。

```powershell
cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu-migrate
./tests/v37/F07/run.ps1
```

两项单测和一次独立进程演练均退出 0。脚本保留 PASS 目录。仅输入停写的私有隔离数据副本，传 KAIWU_DATA_DIR 对应的目录，默认分仓时对 studio 和 workbench-store 副本分别执行。运行目录必须全新且与源、收件目录互不嵌套。摘要保存在运行目录外，校验完整性，不授予权限。

```powershell
$cli = Join-Path $env:CARGO_TARGET_DIR 'debug/kaiwu-migrate.exe'
$pin = (& $cli backup $source $run | ConvertFrom-Json).backupSha256
& $cli migrate $run $pin --interrupt   # 可选故障注入，退出 74
& $cli migrate $run $pin
& $cli replay $run $pin --project studio:standard
& $cli rollback $run $pin --inbox $inbox
& $cli replay $run $pin --project legacy:v34-defined-aurora
```

迁移将未编目存储另存为 trial/store、manifest.json 和 documents.json。3.7 回放文档封装旧合同或工作台授权快照，保留原修订、签名与作业字节。replay 不带项目参数时列出 manifest.projects 的 key。中断后从已校验备份重做，忽略临时目录。试用副本有变更时拒绝覆盖。控制开关为 `feature_flags::Gate::acquire(run,pin)`，持锁检查 `trial_enabled()`，只经 `migrate::replay(run,pin,key)` 取已核验结果。rollback 先调用 `disable()`，失败后也只可重试回退。uncommitted-* 保存整个试用副本，inbox-* 保存调用方已落盘的草稿或迟到文件，重复回退按内容另存。只读文件通过临时克隆重验当前授权，禁止将恢复目录或隔离件作为在线写库。开关只覆盖独立 CLI，未接共享工作台，不能抓取浏览器内存或替代系统 ACL。

## 实测

- 本机 `D:\kw37-build\958c311e-F07-651189fc\tmp\.tmpYGgS0n`，同级构建根下 run.log。二进制 SHA-256 为 `817ec78224df665d1bcc78a9f2d483e8f25a68c5b002f5907cf251f32000d6c2`。
- 备份 20.253 ms，中断重试 414.900 ms，试用含索引共 111654 字节。台账占用触发 STORE_BUSY，入口仍关闭。释放后回退 150.220 ms，另存 112082 字节及独立收件 3 字节。第二次同名迟到件另存，第一次仍可读。均为单次进程内计时。
- [独立 Get-FileHash 核对](bytes.csv) 源、备份、恢复各 11 文件共 64187 字节，清单摘要 `6c3b05e342a4eb96d86b48c563b34ae4face4bed8c5e01321375c62f92d0860a`。旧合同 v36-0001、C08 和标准图形由实际 RevisionStore、Service 读回。未提交改稿可再预览。Ledger 未知扣费 SENT 重开进入 RECONCILE，同号复用、换号拦截，迟到结果另存后重开为 RECEIVED。
- 无授权、错误基点、备份或迁移文档篡改、写入冲突、目录联接越界均拒绝。未验断电、完整 V09 历史模板与双出口、正式工作台灰度切换、异机灾后恢复及生产上线。