# OUTBOUND 本地交接

基点 `1a4ee978d3194d116708f7b9ad2d78a925ced3ba`。公共文件只在隔离副本修改。管控合入后在副本运行 `git apply docs/v37/evidence/OUTBOUND/wiring.patch`。补丁注册 main、project 的现有 Ledger 分派、Service::with_provider 持锁读取权限及 StudioOpen 面板。与其他接线冲突时按这四处移植。无新增依赖。工作台 → 创作工程 → 读取或新建 → 本机素材与外发授权。

- `ProviderPanel({api,projectId,baseRev})` 调用 studioCommand，正文 `{projectId,provider:{baseRev,op:{type,...}}}`。入口 `studio_provider::handle(&Service,Actor,&str,&Value,&mut Ledger)`。status/import/review/grant/send/revoke/receipt/reconcile/list/read/preview/confirm 见 Op。仅 Workbench + Commit。GRANT、ADOPT 分别在启动终端核准，五分钟有效。共享预算 studio，计价单位由供给方统一，单图或单段，64 MiB 本机导入上限。导入保存到 B01，预览采用保存到 B06，不修改海报。
- 默认海报只做本机核对。解码用 MEDIA_PYTHON 绝对路径及 PyAV。外发需要独立配置对应 MediaAnalyze 或 ImageGenerate、Permission provider.send。输入还需 Origin provider.input、License provider.use。生图采用需 Origin provider.output、License 和 Permission provider.use。权限和账号均不由页面授予。
- 供给接口采用受信服务进程专用目录 `KAIWU_PROVIDER_ROOT/<项目编号UTF8的sha256>/`，必须在工程之外，目录和文件仅可信供给方可写。无默认账号或估价。每次发送须有独立 `quote-<grantHash>.json`，字段 grantHash、model、accountRef、expires、upperBound。账号别名 openai.studio 或 gflow.studio。前者由服务进程提供 KAIWU_MEDIA_TOKEN，后者使用 gflow.json 的 Flow 字段及固定 0.117.0 适配器。账单 `bill-<receiptHash>.json` 含 receiptHash、usage（B01 Usage）、confirmedFailure。目录命中不代表扣费。报价与账单生产方未随单提供，详见 studio_provider/supply.rs。未知状态不重发。
- 隔离根 `D:\kw37-build\1a4ee978-OUTBOUND-06a78807`。初始注册缺模块 E0583 见 red.log。补丁验证正反向均为 0。指定独占 CARGO_TARGET_DIR、TEMP、TMP、CARGO_BUILD_JOBS=2 和 MEDIA_PYTHON 后在隔离副本执行下列命令，退出均为 0。

```
cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu studio_provider
cargo build --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli
pnpm --filter @kaiwu/workbench typecheck
pnpm --filter @kaiwu/workbench build
node tests/v37/OUTBOUND/workbench.mjs
```

Rust 3/3，覆盖越权、串改、过期修订、预算、撤权重开、中断费用未知、合成目录及账单、入库撤权后离线读取。Chrome 一条真实工作台流程，两次启动，WAV 500–1000 ms、MP4 500–2000 ms，未提交任务缺回执，快照及三锁区不变，浏览器外站请求为零。日志 test.log、build.log、ts.log、vite.log、chrome.log，截图 tmp/handoff-A6LrQi/panel.png。未外发、登录、付费或调用真实账号。原生远端理解、实际 SKU、真实账单、真实生成采用、人工视觉签收待验。
