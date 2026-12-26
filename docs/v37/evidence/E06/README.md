# E06 平面规则定向复验

基点 `1a4ee978d3194d116708f7b9ad2d78a925ced3ba`。先以 `KT-318 → KT-319` 写 GD05 测试，首次 cargo test 退出 101，E0433 缺 Requirement、Measurement，E0425 缺 compare。实现后 6 个 Rust 测试通过。[16 个输入和逐项结果](cases.jsonl) 中每条规则各一正一反，8 PASS、8 FAIL。每行独立运行，其余七项 UNKNOWN。也覆盖逐项抽掉测量、环境变化、拒绝自报、跨项目、旧修订和撤回号、换件、重复目标、多字段漏测及签样权限。

## VERIFY 接线

`kaiwu_kernel::rules::graphic::verify_graphic(&Scope, &Plan, Option<&Observations>) -> kaiwu_contracts::v37::Result<Proof>`。纯函数，无新依赖。每个画板每种输出各调用一次，由控制端核对全量清单，逐项看 checks，Ok 只表示成功生成报告。未列目标返回 UNKNOWN。不会签发审批或扩大 v3.6 的规则集。

1. 控制端在当前修订、pin、epoch、读取器摘要、输出摘要及环境下，从已批准数据生成完整 Plan。按画板采用 C04 锁区摘要和世界矩阵，E01 经 resolveBrand 复核许可后固定 id、版本、logoId、logoHash、primary、最小宽度与净空。业务字段目标需区分对象与字段。对 `plan.decision_id()?` 精确授予 Purpose::Decision。
2. 可信进程在受控目录按 [R04](../R04/README.md) 运行读取器，传 `Readback::from_process(output.status.code(), &output.stdout)`。补充独立测量，按规则和目标配对，仅对归档且来源核实的 `observations.evidence_id(&plan)?` 授予 Purpose::Evidence，印刷签样另核 Purpose::Review。禁止根据请求自动授权。环境变更 ENVIRONMENT_CHANGED、能力缺口 CAPABILITY_GAP、缺测 NEED_EVIDENCE 都是 UNKNOWN。旧绑定拒绝。提交前重核实时授权、版本和字节。
3. [实读](readback.json) 用 C07 已留存文件，复制到隔离目录后校验 ZIP 各项及原件尺寸，R04 独立解码 PNG、JPG、SVG，Pillow 核对 PNG RGBA，OpenCV 对原图读出 KW37-C07，对模糊图读空。换件和外链 SVG 分别返回 RECHECK_REQUIRED、DENIED。其余领域测量及授权为定向合成输入，包括版面、字形、品牌、尺寸、业务字段、印刷签样及重建摘要。没有据此认定真实印前、实体扫码、源包重新渲染或人工签收通过。正式服务及领域采集由集成端接入，R04 当前只支持三种图片。

## 仓根 PowerShell

下列三条均退出 0。读取器冷构建 74 秒。Python 需 Pillow、NumPy、OpenCV，读取器需本机 Chromium。复跑只测规则可省略构建和 Python，默认读取留存记录。换机替换为自有隔离目录。

```powershell
$b='D:/kw37-build/1a4ee978-E06-c5e1e200'
$env:TEMP=$env:TMP="$b/tmp"
$env:KAIWU_TRUST_ROOT_DIR="$b/trust"
$env:KAIWU_DATA_DIR="$b/data"
$env:KAIWU_REPO_ROOT=$PWD.Path
$env:CARGO_TARGET_DIR="$b/cargo-target"
$env:CARGO_BUILD_JOBS='2'
New-Item -ItemType Directory -Force $env:TEMP,$env:KAIWU_TRUST_ROOT_DIR,$env:KAIWU_DATA_DIR
cargo build --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-verifier --bin kaiwu-readback
python -B -X utf8 tests/v37/E06/readback.py
# 以脚本首行实际目录替换本次路径
$env:E06_READBACK="$b/tmp/E06-48nxi09a/readback.json"
cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-kernel --lib rules::graphic -- --nocapture
```
