# R04 独立读回与权限复验

基点 `5b6f247edbeb8779264aefcf6e6d80cb20ce2fbd`。[结果摘录](results.txt) 含二进制摘要、依赖图、拒绝回执、工件路径及事务。CLI 冷构建 74 秒。基点试跑 `cargo run --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-verifier --bin kaiwu-readback` 退出 101，提示 no bin target named kaiwu-readback。新增进程后发现 Chromium 接受损坏的内嵌图，测试退出 1。逐图解码后同一文件拒绝。

## C08 接口

控制端在有权读取的固定修订上启动一次 `kaiwu-readback.exe <受控导出目录绝对路径>`，标准输入写一个 UTF-8 JSON 后关闭。文件名限该目录直接子文件。目录和基准由可信控制端选定，不能透传模型提供的路径、批准或自报摘要。以测试产物 `tmp\R04-2rrmkbqx\reopen` 为例。

```json
{"file":"card.png","mime":"image/png","width":96,"height":64,"outputHash":"6c6d22dd739c7a4d7e6511cfd422d36246df5ed17e15ed7bceb607fc34f13dfe"}
```

仅退出 0 且 stdout JSON 的 code 为 OK 才表示文件摘要、格式、尺寸和解码通过。返回 bytes、mime、width、height、outputHash 和解码后逐行 RGBA8 的 rgbaHash，均用 SHA-256。支持 PNG、JPG/JPEG、基础静态 SVG 和内嵌 PNG/JPEG，限 32 MiB、单边 16384、4000 万像素。需本机 Chromium。控制端应绑定 projectId、revision、pinHash、epoch、读取器摘要及输出摘要，交付前复核文件未再变化。进程不签收、不写工程、不替代内容比对。只使用受控私有目录，未隔离可改写宿主目录的同权限进程。

## 复验

仓根 PowerShell，Node 24、Python Pillow 12.3。以下均退出 0。构建和测试根按派工设置，换机替换为独占新根。

```powershell
$r='D:\kw37-build\5b6f247e-R04-67dfe461'
$env:CARGO_TARGET_DIR="$r\cargo-target"
$env:TEMP=$env:TMP="$r\tmp"
$env:CARGO_BUILD_JOBS='2'
$env:KAIWU_TRUST_ROOT_DIR="$r\trust"
$env:KAIWU_DATA_DIR="$r\data"
$env:KAIWU_STUDIO_BIN="$env:CARGO_TARGET_DIR\debug\kaiwu.exe"
$env:D07_REPO=$PWD.Path
$env:KAIWU_REPO_ROOT=$PWD.Path
$env:TEMP,$env:KAIWU_TRUST_ROOT_DIR,$env:KAIWU_DATA_DIR | ForEach-Object { [void][IO.Directory]::CreateDirectory($_) }
pnpm install --offline --frozen-lockfile --ignore-scripts --filter @kaiwu/mcp-server... --filter .
cargo build --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-verifier --bin kaiwu-readback -p kaiwu-cli --bin kaiwu
node scripts/v37/boundaries/check.mjs
node tests/v37/R04/boundaries.mjs
python -B -X utf8 tests/v37/R04/readback.py
cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu -- d07_cases::scene_transports d07_cases::job_transports --nocapture --test-threads=1
cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-project --test snapshots -- exact_approval_revocation_and_stale_callbacks replacement_denied_reopens_intact deny_drift_even_with_a_recomputed_store_checksum --nocapture --test-threads=1
```

- 7 个 crate 的声明及 48 个前端和校验源文件。5 例内存注入全拒，覆盖改名反向依赖、工作台直写和生成器引入签名端口。检查静态依赖，未覆盖任意动态执行。ctrl 可将 check.mjs 接入架构检查。
- 真实 CLI，R03 隔离夹具 1 项，预览、暂存、直提 COMMIT、MCP 带 approvalRef 四次拒绝，state 字节不变。另跑 D07 两项，含可提案 MCP 在已有精确审批时仍不能提交、HTTP 和 MCP 同回执、重试、预算与核账拦截。项目三项覆盖 ID_REUSE、STALE_BASE、损坏拒绝及替换失败后重开 7 再提交 8。沿用 D07 权限，不新增审批端口。账目为合成数据。
- 读回 7 正例、10 反例。样图由 Pillow 和手写 SVG 生成。未验真实 C08 导出、视觉、外部服务、生产签收或整套 AR01。D07 平面 VERIFY 仍为 CAPABILITY_GAP，需 ctrl 接独立进程，未改 CLI、App、项目服务、锁或根配置。
