# L12 单机复验

基点 a48bcef65064fa5a193b6e5ea19cc8bd451ac937。**实机签收 0/6，六项均 UNKNOWN，发布 BLOCKED。** 本机仅用仓内测试素材及临时信任根。未提供第二台设备、授权原创模型、匹配 SDK/Core、Editor 操作批准或正式发布许可。未操作用户文档、断开宿主网卡、外发或付费。[结果与清单、入口摘要](results.json) 中每对值依次为 manifest 和 index 的 SHA-256。

|用例|本机实际核查|放行前还需|
|---|---|---|
|L2D01 关闭|L04 模拟框架 23 点，缺图集和改名动作分别定位 cast/atlas.png、cast/hello.motion3.json。下述浏览器入口对拒权、SIM、异模摘要、无 SDK 均回静态，资源读取 0 次|两机真实纹理、可动录像、Core 和渲染器版本、两份坏包|
|L2D02 关闭|按 L06 记录核对 ±25° 和 0° 的眼口组合，12 张不同 PNG 均解码|角色师在真实网格逐帧看遮挡、回弹、中间值、复位并签收|
|L2D03 关闭|复读 L07 回环轨迹，拒权零写，预览恢复原值，冲突未追加写入|获准副本切工程、断连、撤权、恢复，重开 .cmo3 与 .can3 再改表情并导出|
|L2D04 关闭|复查 L09 的 356 个参数样本。STAGE 合成音暂停、跳段、变速成功，1.5× 日期标记偏差 5.278 ms 只测 DOM|实模短句、停顿、快语速及十分钟外录，至少 30 处手标，绝对偏差 P95 ≤100 ms，漏触发阻断，停播 150 ms 内闭口|
|L2D05 关闭|STAGE 撤权清源，切换重开无旧票。L04 模拟实例创建与释放各 16 次。Chrome 360 px 减动效，[音轨 404](audio404.png) 仍有禁用播放器，[独立无声包](silent.png) 无播放器。两者均有立绘、产品全文和两条字幕|实模热点连击、后台、互斥、上下文丢失和资源计数|
|L2D06 关闭|新目录读回源件和两种运行包，L11 ZIP 全部 13 项逐字节一致。临时只读回环端口，页面外部请求 0。F03 仅证明 SVG、PNG 的拒绝逻辑|授权负责人核对两机、渠道、接收方、用途、逐件摘要与时限，编辑端再导出、第二设备断网录像和人工决定|

## 本次定向复验

仓根执行。Node 24，Python 3.13、Pillow、Playwright、Chrome。以下使用本次保留的隔离输出。首次入口不存在报 MODULE_NOT_FOUND。以下两条退出 0，3 组破坏测试及一次六项证据核查。退出 0 只说明采集成功。

~~~powershell
$b='D:\kw37-build\a48bcef6-L12-291eeb30'
$env:TEMP=$env:TMP="$b\tmp"
$env:CARGO_TARGET_DIR="$b\cargo-target"
$env:CARGO_BUILD_JOBS='2'
python -B -X utf8 tests/v37/L12/test_reopen.py -v
node tests/v37/live2d_release.ts --local "$b\tmp\L11-ukeh3649\out\moved" "$b\tmp\L04\tmp198h1wiz\results.json"
~~~

重采时以新输出替换上面两条路径。在独立副本设置隔离数据根、信任根、端口 0、上述临时目录及离线锁定依赖。实际定向命令均退出 0。

- `python -B -X utf8 tests/v37/L11/run.py`，Node 2 项、Rust 3 组 14 件逐件缺失、换字节、失权及冲突拒绝，Chrome 离线冷开两包。见 l11.log。
- `python -B -X utf8 tests/v37/character/test_preflight.py CliTests.test_missing_voice_grant CliTests.test_reopen_after_revocation`，2 项。
- `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu f03`，3 项。隔离副本首次漏带 tests/fixtures/media/cohort/conflict-01.wav 编译失败，补同基点文件后通过，见 f03-2.log。
- `node tests/v37/STAGE/workbench.mjs`，本次构建的 CLI 和工作台 1 条实链 3 组，见 stage.log 及 tmp/stage-jPrERW。没有提交生成作业或调用计费接口。
- L04 原 run.py 等待 window.lab 超时 30 秒，退出 1。只在隔离副本复制 run.py、fixture.js 到同一新目录，将 run.py 的脚本列表追加 `"lip-sync.js", "performance.js"`，运行 `python -B -X utf8 tests/v37/L12/check04.py`（复制时脚本名为 check04.py），见 l04-2.log。原脚本仍需所属人补两项。新增两份 TS 已通过严格类型检查。

## 授权后双机补测

1. 按 [L01](../../live2d-rights.md) 分别完成 edit 与 fixed 审查。编辑端仅由批准人员操作。两机各自使用受信控制端按 [L11](../L11/README.md) 为接收方重建的 cubism 目录，独立取得清单与入口摘要。断开外网，分别记录物理设备、时间、修订、模型摘要、录像和命令输出。不得将源件或审批台账放进运行目录。
2. 每台在仓根执行 `node tests/v37/live2d_release.ts --device RUNTIME ASSETS LEDGER MANIFEST_SHA256 INDEX_SHA256`。ASSETS 和 LEDGER 为 L01 fixed / offline-delivery 独立文件，覆盖每项同源、同许可、同摘要的文件。still、copy、captions、performance 归 material，sound 归 voice。命令复核字节、权限及音轨故障后的静态页，服务仅返回静态白名单，不执行包内脚本。无法独立认证台账、设备身份或签发许可。
3. 在每台获批的 [L04 宿主](../L04/README.md) 内导入 `tests/v37/L12/live.ts` 并运行 `await observeOriginal(host, approvedMocSha256)`。host 为 PreviewHost，配套真实 Framework、Core 和 L02 预检包，逐次重取授权。入口调用动作和表情并对图集、动作各中断一次读取。另在授权坏包副本实删图集、改名动作重跑 L02。按表补录像与人工复核，测试代码不自动放行。
