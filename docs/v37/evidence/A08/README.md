# A08 · V09 双轨基准

**V09 未通过。** 基点 22323e35c40906a891c674ca1315cc928ae04ede，2026-12-13 本机 Windows，Chromium 156.0.8078.4。兼容工具链 31 对产物全部重开，旧签名覆盖的摘要命中 0/62。原生工作台非 Shift 组 5/10 套完成两种导出和逐文件复核。另 21 套原生回放与全仓主门禁由管控独占执行，尚未计入。无生产签收、人工视觉结论、跨机结论或外部服务调用。

## 两种交付物

- [构建及首次交互 62 条](dual.jsonl) 来自当前源码。单文件使用默认内联字体 CSR。React 在逐套空目录中写入脱离工作区包的源码，链接锁定的本机依赖，tsc --noEmit 和 Vite build 成功 31/31。source 与 built 的 SHA-256 按目录逐层排序，累加 JSON 编码的相对路径和长度数组及文件字节。React 的 source 排除 node_modules、dist。artifactHash 沿用原门禁的网页和 dist 摘要，各自和对应归档值比较。dir 为本次临时根内的相对目录。
- 首测在动态回环端口运行原 interact、刷新并检查单元，60/62。Kinetic 两种格式均在 page.waitForFunction 8 秒超时。scripts/dual-export-probes.ts:304–305 查找打开的检查器内部显式 [role="dialog"]，实际检查器自身是 dialog。此处和历史 compare 点击失败分开。未改选择器、超时或原门禁。
- [独立重开 62 条](reopen.jsonl) 由另一进程重新读盘、重算当前摘要，以仓内公开测试公钥独立验签旧件 62/62。对 31 个 HTML 以断网 file: 打开，对 React dist 通过动态回环 HTTP 打开，拦截外部请求。1440×900 下全部加载、刷新、显示锚点，零控制台错误、外部请求与横向溢出。排序后的 data-eu-id 列表逐对相同。Kinetic 两次实点后均见 DIALOG、open=true、显式子角色数 0。未用该观察改写首测失败。重开不覆盖完整 Tier 2、五态、主门禁或原生下载许可。

## 程序和原生工作台

[构建记录和计划摘要](identity.json) 的 installedBeforeBuild 为 null。当前工作区没有旧 rust/bin/kaiwu.exe，未借用或替换旧仓程序。历史审计记录的 3.6.0-phase3 期待 51 组件、32 壳层，无法读取新目录，本单没有旧程序实测。当前 debug 冷编译 4m08s，16 条警告，未安装到 rust/bin。kaiwu 3.6.0 读取 68 组件、2 配方、31 壳层、31 模板。组件和配方对照 registry-catalog.json，模板逐项对照 manifest.json，目录与浏览器探针执行源码 --check。动态双端口启动实际工作台，读健康与项目列表后结束。未执行前端界面操作。

[非 Shift 10 套](native10.jsonl) 通过工作台 HTTP 强制重建。9 套 HTML 导出读回，5 套源码导出读回，成功组为 Veltrix、Kinetic、Aurora、Kinetix、Aether。输出逐文件写入隔离根，读取后按原算法复算并比对对应出口。验证器另在本机构建源码，分别观测 HTML 和 React，TS 使用临时根公钥核对落盘观测和凭证。每行展示一条原计划，双轨通过还要求原 requireEquivalentReplay 的完整断言。

[新根重试 5 套](retry5.jsonl) 仍失败。仅将日志中临时绝对路径替换为 <scratch>。

- Talmo、Edith、Refract、Quadrupole 的 React 导出均两次返回 HTTP 403 RECHECK_REQUIRED / INVALID_WITNESS。重试的两个观测均通过独立验签与计划读回，签发时工程 PASS 仍不能替代下载。Quadrupole 首次 React 另有 WebGL context-loss 事件缺失，GN-05 FAIL，GN-02、S3D-04 UNKNOWN，重试工程 PASS。需由原生出口维护者排查 proof.rs 的 check_react_export，未判定根因。
- Haven 两次 verify 返回 422 VERIFICATION_FAILED，kaiwu-verifier 临时目录出现 Windows os error 32 文件占用，缺双出口实物。
- 原生 21 套使用 --native-21。逐份 JSON 对照 cc1f648 的完整契约和解析后的所有边，固定 21 个不同项目，校验原 click、Escape、独立 Shift、:focus 与收起断言。执行时发送 forceRebuild 和原策略，逐份读取实际存储的 HTML observation 与 ReactProof，校验摘要、签名、计划总数和通过步数、UI-03、权限、双轨等价和两个下载响应。htmlReplayVerified / reactReplayVerified 标识独立计划检查，passed 还要求出口和文件焦点检查。fileFocus 来自已导出网页的另一次断网浏览器实测，记录可信 ShiftLeft 按下和释放及焦点，不能冒充 Rust 内部事件日志。原生入口已验证启动和非 Shift 分支，21 套真实执行待管控。

## 19 项与缺口

同机《开物v3.6全量审计_土豆姐版.spec.json》SHA-256 a22c4c4c1e12335b6d08e47e2f0b85883ecab219f5202dd595b730142f35cec7，历史通过 4/19。下表列本次相关实测与仍待管控复跑的部分。未把历史通过数移作当前统计。[历史性能逐套表](performance.md) 的 17 份含 16 套预算通过和 Code XR 超限，14 套缺失。缺失中 9 套对应 [A02 控件定位](../A02/README.md)，另 5 套缺原始原因。A02 单独测 Code XR 客户端 P95 49.9 ms，预算 40 ms，本次未重测性能。

|VG-RB|历史|A08 结论|
|---|---|---|
|01|缺 v3.5|预检失败。缺 v3.5 指定修订和 Scrolltide3DComponents.tsx，31 个冻结 HTML 校验通过|
|02|通过|元数据已读，语义全项与六反例待跑|
|03|通过|四套叙事改稿及双出口待跑|
|04|通过|31 套兼容源码类型检查、独立构建和重开成功，原门禁待跑|
|05|Edith drift 超时|首交互成功，drift 待跑，原生源码 403|
|06|Quadrupole 摘要差异|两种旧摘要均不匹配，原生源码 403|
|07|Kinetic compare 超时|首次交互更早在检查器等待超时，compare 待跑|
|08|通过|原生清单相符，MCP 全项待跑|
|09|报告缺失|预检缺同批 31 份，历史报告不能替代|
|10|五态缺 14 套|本单只重开，五态待跑|
|11|Code XR 摘要差异|两种旧摘要均不匹配，原生待跑|
|12|Haven focus 超时|首交互成功，focus 待跑，原生 422|
|13|Refract focus 超时|首交互成功，focus 待跑，原生源码 403|
|14|Aurora matrix 超时|首交互成功，关窗后 matrix 待跑|
|15|Atelier focus 超时|首交互成功，focus 待跑|
|16|Kinetix focus 超时|首交互成功，focus 待跑|
|17|Aether 摘要差异|两种旧摘要均不匹配，原生双出口成功|
|18|Scrolltide focus 超时|首交互成功，focus 待跑，缺历史源件|
|19|UI Moments spotlight 超时|首交互成功，spotlight 待跑|

## 复跑

仓根 Windows PowerShell，使用本次独立 ORCA_CHAT_SCRATCH_DIR。下列安装、冷编译、两个资产检查与 --check 退出 0，--preflight 退出 1。首次缺 run.ts 报 ERR_MODULE_NOT_FOUND，补入口后 run.ts 退出 1 并保留全部记录，最终版本额外将摘要不符计为非零退出。reopen.ts 退出 0，参数换成本次 run.ts 首行输出的目录末段，每个新批次只写一次。--other-10 及其五套重试均退出 1。Vitest 首次缺 dual.jsonl 为 9 过 1 败。合成弹窗首次读回 aria-expanded 仍为 true，改为同时等焦点和 aria-expanded=false 后通过，未放宽超时。最终 11/11 和定向 tsc 均退出 0。

```powershell
$s=$env:ORCA_CHAT_SCRATCH_DIR
$env:CARGO_BUILD_JOBS='2'
$env:CARGO_TARGET_DIR="$s\cargo-target"
$env:TEMP="$s\tmp"
$env:TMP=$env:TEMP
$env:KAIWU_DATA_DIR="$s\data"
$env:KAIWU_TRUST_ROOT_DIR="$s\trust"
New-Item -ItemType Directory -Force $env:TEMP,$env:KAIWU_DATA_DIR,$env:KAIWU_TRUST_ROOT_DIR
pnpm install --offline --frozen-lockfile
cargo build --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli
node --import tsx scripts/export-rust-catalog.ts --check
node --import tsx scripts/export-rust-probe.ts --check
node --import tsx tests/verify_v36_rebirth_gate.ts --preflight
node --import tsx tests/v37/A08/native.ts --check
pnpm exec tsx tests/v37/A08/run.ts
node --import tsx tests/v37/A08/reopen.ts dual-00ayR4
node --import tsx tests/v37/A08/native.ts --other-10
node --import tsx tests/v37/A08/native.ts --other-10 v34-haven-admin flagship-quadrupole-field flagship-talmo-studio flagship-edith-monitor v34-refract-crm
pnpm exec vitest run tests/v37/A08 --passWithNoTests=false
pnpm exec tsc --noEmit --module ESNext --moduleResolution Bundler --target ES2022 --skipLibCheck --jsx react-jsx --strict --noUncheckedIndexedAccess --resolveJsonModule tests/v37/A08/run.ts tests/v37/A08/reopen.ts tests/v37/A08/native.ts tests/v37/A08/baseline.test.ts
```

管控独占执行 `node --import tsx tests/v37/A08/native.ts --native-21`，禁止带筛选。输出到首行打印的新 native-* 目录。查看 identity.json、native.jsonl 的 21 行、各项目响应和 data 下的观测。trust 含临时私钥，禁止提交整个目录。全仓主门禁仍使用原 pnpm verify:gate，历史资料和同批报告按 A02 要求准备。无新增依赖或公共接线。
