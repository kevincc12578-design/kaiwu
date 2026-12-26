# B05 本机 gflow 适配

基点 `5310d94e95eb10a044cea26c27a9addb8b887834`。V05 仍待验。本机仅探测版本、帮助、能力与旧版静态模型表，未登录、上传、提交生成或付费。文生图和授权参考图各缺一次真实调用、服务回执、计量、图片摘要、重开与内容核对。离线夹具仅测试代码分支。

## 复验

在仓根执行。临时副本、测试数据及 cargo-target 位于 ORCA_CHAT_SCRATCH_DIR/B05，CARGO_BUILD_JOBS=2，无监听端口，无生产信任根写入。基线冷编译约 85 秒。运行器仅在临时副本注册模块和解码依赖，在 Windows 离线解析增量锁后执行 `cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu b05_cases:: -- --nocapture --test-threads=1`，本机检查另加 `--ignored`。

```powershell
python -B -X utf8 tests/v37/B05/run.py --baseline
python -B -X utf8 tests/v37/B05/run.py
python -B -X utf8 tests/v37/B05/run.py --local
```

- [基线](red.txt) 退出 101。首条反例为提示词 `--help`，注册模块即 E0583。
- [离线](green.txt) 退出 0，5 项通过。分别验证选项注入、授权预算及版本、两种模式、17 种发送后异常。夹具用合成 PNG、构造 JSON 和私有闭包，核对精确参数、提示词及模型绑定，候选重开后重算摘要和解码。异常包括中断、非零退出、错模式、换模型、数量不符、部分返回、重试、路径逃逸、损坏、原图回显和缺图。逐例重开后同号取原记录，新号仍被对账拦截。
- [本机版本拒绝](local.txt) 退出 0，1 项通过。仅允许 `--version`，即使版本改变也不会生成。实测 0.114.0 在 B01 交出发送权前被拒，未产生作业。[独立探测](inventory.json) 来自 A07 的 `probe.inventory(shutil.which("gflow"), tmp.name)`，以独立临时目录调用。旧版 `models show nano3 --json` 退出 2，MODEL_UNKNOWN。charged=no 仅指本次查询。

首次本机检查退出 101，Windows 下 shutil.which 给出 gflow.EXE，原文件名比较在读取版本前拒绝。修订为 EXE 名称忽略 ASCII 大小写，保留绝对路径与文件摘要检查。测试先核对真实版本，再走拒绝分支，防止把启动前的拒绝误计为版本验证。

## 管控接线

- 在 kaiwu-cli/src/main.rs 加 `mod gflow;`，kaiwu-cli 的 dependencies 加 `png = "=0.18.1"` 并由管控更新锁。测试已由 gflow.rs 的 cfg(test) 引入。未改 B01、公共声明、清单、锁、路由及工作台。
- 服务构造 `gflow::Params {prompt, aspect}`，用 `params.payload()?` 填 Request.command.payload_ref。动作 IMAGE_GENERATE，provider=gflow，model=nano3，approvalRef 必填。inputs 为空或一个已登记且获准外发的 PNG 素材 ID。B01 绑定原件摘要、请求号和授权。调用 `Installation::generate(&self, &mut Ledger, &Scope, &Request, &Params, impl FnOnce(&Job, Option<&Asset>) -> anyhow::Result<Rights>) -> anyhow::Result<Record>`，在阻塞工作线程使用同一台账。入口自行 submit，外层不得预先 submit。只有 SendOnce 执行生成，Existing 不重发。
- Installation 由服务固定私有安装、可执行文件 SHA-256、隔离账号目录、工作根、accountRef 和 profile。启动器摘要无法覆盖其 Python 依赖，要求受控安装。授权回调须按完整请求和输入核实真实账号、方案、nano3 支持、素材条款、外发范围、审批及预算，返回候选来源、许可、范围和期限。服务需预先核实 nano3 的 model 和 model_name_type 两个返回标识并固定配置，禁止用用户输入或当前返回值自动填充。
- 依据本机 `image gen --help`、cli_gen.py、cli_image.py 与 json_output.py 的桥接模式和字段实现。固定单张、单提示、指定 profile、`--out-file result.png`，参考模式仅追加 `--ref reference.png`。不记原文、签名 URL 或 stderr，提示词会进入本机进程参数。要求 0.117.0，尚未验证该版字段、模型映射、CLI 内部重试策略及真实输出格式，核实前保持禁用。严格接受静态 PNG、文件 8 KiB 至 50 MiB、解码缓冲至多 128 MiB、宽高比偏差至多 1%。不符转对账。
- 成功仅登记 RECEIVED 候选，providerId 存 Flow 项目号，mediaIds 存媒体号。费用保持 UNKNOWN，需可信账单调用 B01 account。中断只停止本地直接子进程，无法证明远端停止。无有效回执时按请求号和配置核账。已核对回执但文件失败时保留项目和媒体号。未实测远端迟到结果、账单、真实界面、内容或视觉质量。
