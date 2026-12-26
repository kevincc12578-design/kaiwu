# E05 批次导入与恢复

基点 1a4ee978d3194d116708f7b9ad2d78a925ced3ba。仅在 D:\kw37-build\1a4ee978-E05-d834a206\copy 的 kaiwu-cli/src/main.rs 注册 `mod batch;`。基线报 E0583，见同级构建根 red.txt。增量测试 3/3 通过，见 test.txt。原始首轮和末轮清单、SVG 与第 8 行三版 Chrome 截图在构建根 out，摘要与重试见 [manifest.csv](manifest.csv)。

- 合成表 20 行，首行表头。完成 11 项后关闭账本，再开完成 57 项，第 8 行 P07 缺参数，三版阻断。补入 7 mm 后仅发出 3 个新作业。每个最终请求只经历一次 SENT，重试指从缺参阻断恢复。已完成的 57 项不重新渲染，摘要不变。
- Python 逐项读取 XML、核对尺寸、摘要和 180 个内嵌 PNG。内存反例定位到第 2 行 wide/model 的 KW-009（应为 KW-001）和 portrait/date 的 2026-12-12（应为 2026-12-13）。离线 Chrome 重开 60 个 SVG，核对 300 个字段。
- 覆盖拒绝授权、旧修订、同批改型号、受损输出拒绝及还原、SENT 中断重开后未知费用不再发。TS 严格检查通过，另试 TSV 空参数保留和重复 SKU 拒绝。

## 接线

管控注册模块并在项目修订锁内复用 B01 Ledger、服务端 Scope。工作台 `batch/BatchPanel.tsx` 的 prepareBatch 读取 E01 固定版本并导入 TSV。服务端 `samples` 返回前三条完整产品的三种尺寸 SVG 供抽检，`run(ledger, scope, plan, limit, authorize)` 每次最多新增 limit 个本地作业，返回 Item[]。authorize 须独立核对品牌版本与有效期、来源许可、写权限、预算及与本次完整表内容绑定的人工确认。补参也需复核，不能信任客户端传入的标识。用 `reopen(ledger, scope, batch_id)` 取回表格，按行填空后再 run。BatchPanel 接收 items、resume 和 open，由宿主调服务并按 output.id 经受控读取打开成品。原表不可覆盖，另改规格或已填字段需新批号。未加依赖或公共路由。

## 定向复验

在注册模块的隔离副本执行，使用独占 D 盘目录，Chrome、Pillow 和离线锁定依赖已安装。

~~~powershell
$env:TEMP=$env:TMP="$b/tmp"
$env:KAIWU_DATA_DIR="$b/data"
$env:KAIWU_TRUST_ROOT_DIR="$b/trust"
$env:CARGO_TARGET_DIR="$b/cargo-target"
$env:CARGO_BUILD_JOBS=2
$env:E05_OUTPUT="$b/out"
cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu batch::
python tests/v37/E05/verify.py $env:E05_OUTPUT
node tests/v37/E05/reopen.mjs
pnpm exec tsc --noEmit --target es2022 --module ESNext --moduleResolution Bundler --jsx react-jsx --strict --noUncheckedIndexedAccess --skipLibCheck apps/workbench/src/v37/studio/batch/BatchPanel.tsx
~~~

四条命令退出码均为 0。仅验证本地 SVG 和合成 PNG 绑定，图像为像素夹具，不验证实拍图、扫码或品牌视觉签收。正式工作台入口、真实人工审批、外部授权和计费仍待接线实测。没有外发或付费。