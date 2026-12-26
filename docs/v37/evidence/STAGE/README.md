# STAGE 本机讲解

基点 4c8c911d 缺少舞台入口和命令适配。只在隔离副本应用 `registration.patch`，接入 `Rehearsal({api,poster})` 与 `studio_stage::handle(&Service,Actor,&str,&Value)`。正式挂接由管控合入，命令分发在任务账本之前。未改共享文件或工程格式。

工作台 → 创作工程 → 确认标题和日期并保存 → 本机讲解演练。选择 1 MB 内 PCM WAV，填写许可依据和两段毫秒窗，按需申请小禾矢量演练。比对终端摘要后输入一次性码。受保护的 commands 接收 `{projectId,stage:{baseRev,op}}`，op.type 为 preview、approve、check、revoke。核准绑定工程、修订、权限版本、确认记录、音频摘要、许可、微秒窗与演练模式。B03 解码只读本机，授权限本次 10 分钟，每秒复核，复核超时 3 秒停止。切换或收起释放，重开需重新授权。

在已装锁定依赖的隔离副本，设置专用 TEMP/TMP、CARGO_TARGET_DIR 及 CARGO_BUILD_JOBS=2，执行一次挂接后复验。

~~~powershell
git apply docs/v37/evidence/STAGE/registration.patch
$env:MEDIA_PYTHON=(Get-Command python.exe).Source
cargo build --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli
pnpm --filter @kaiwu/workbench typecheck
pnpm --filter @kaiwu/workbench build
node tests/v37/STAGE/workbench.mjs
~~~

以上构建和测试退出 0。Chrome 单机 1 条实链，3 组检查通过。合成音测试覆盖未确认、会话缺失、旧修订、重叠、伪造批准、替换音频及模式、一次性码重放、暂停、变速、跳段、跨请求撤权、静态有声、手动撤权和切换重开，工程保持修订 2。无外发请求。见 stage.png 和 sync.txt。标记为 DOM 提交相对媒体时钟的单次观测。缺双机外录、真实语音口型测量、正式角色批准、Cubism SDK 和人工听看签收。
