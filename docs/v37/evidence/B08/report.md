# B08 · V05 模型链路验收

**V05 未通过，真实任务回执 0 份。** 基点 222b7834d688347ad0c22220d13540b0eb877374。实机仅作本地拒绝检查。无外发、登录、客户素材、模型付费或宿主配置变更。

## 复验

在仓根运行 `python -B -X utf8 tests/v37/B08/run.py`。需 ORCA_CHAT_SCRATCH_DIR、Cargo 离线缓存、PyAV、Pillow、NumPy、本机旧版 gflow。脚本生成临时测试包，引用当前仓源码，复制锁后离线解析，CARGO_BUILD_JOBS=2，目标在会话 scratch/B08/cargo-target。数据、信任根、模拟账号和动态回环端口均隔离。只对 0.114.0 使用 A07 的本地静态查询。安装发生变化时旧版拒绝断言会失败，脚本没有真实生成开关。

- [红灯](red.txt) 记录入口缺失及首次编译。首轮冷编译至失败约 50 秒，按日志时间估算。补临时依赖 hex 后修正作业 ID 与 Hash 的类型比较和测试借用周期。
- [最终标准输出](green.txt) 退出 0。B04 开发样本 1 项，B08 5 项，B05 实装版本拒绝 1 项，共 7 项。中断用例的子进程主动退出 29，单独的 running 1 test 不另计。ruff check 和 rustfmt --check 通过。
- 实装 gflow 0.114.0 的 B05 版本检查返回 CAPABILITY_GAP，未派单。A07 的 `models show nano3 --json` 退出 2，MODEL_UNKNOWN。charged=no 仅针对这次静态查询。未升级、切换模型或尝试真实生成。

## 实测范围

1. B04 probe 生成本次开发目录，取 conflict-02.mp4 的前 4 秒画面与原声、conflict-02.wav 的 [500000,4167981) 微秒片段。B02 实解并复核 PTS，B03 提取独立 WAV。各自登记原件，B07 拒绝整包后仅把批准片段交给进程内模拟回调。用开发标注返回观察数组，B01 接收和记模拟账，B04 重算并重开，05.26 仍待确认。没有识别准确性结论。
2. 使用单独合成的参考 PNG 和固定提示。B07 无许可和无报价均拒绝。获测试授权后，B05 通过真实子进程协议启动 Cargo 在私有目标目录编译的模拟程序。它只认固定参数与参考图字节，模拟版本与成功 JSON 不能作为实装依据。重复请求进程调用共一次。B06 重开只预览，Pillow 独立解码 160×90 单帧 PNG，SHA-256 与台账相同。缺用量、替换账号、错回执摘要、损坏简报和试图将模拟结果计入真实验收均拒绝。另以独立模拟确认重复采用两次，重开只有一个版本，此后候选隔离检查拒绝。
3. 动态 UDP 回环只收到一次 5 字节，发送端实际读超时。另在 SENT 后让发送进程直接退出，以及给回执附上含 confirmed 的非法观察。三者重开均为 RECONCILE，未知费用不重发，同号异体 ID_REUSE，新号受阻。非法回复保留提供方编号。
4. 先确认一张模拟图片，再让替换作业的模拟进程异常退出。重开后模拟迟到回执和候选入账，拒绝二次写入、拒绝未经确认及旧修订替换。重开采用库逐字节比较原图，版本与原图均未改变。未模拟物理断电或远端自动重试。

## 管控接线与缺证

验收代码位于 [media_live.rs](../../../../tests/v37/B08/media_live.rs)，由 [cases.rs](../../../../tests/v37/B08/cases.rs) 演示。仅用于服务侧定向验收。测试包按现有路径引入 asset_store、jobs、gflow、asset_tray，直接依赖 kaiwu-contracts、kaiwu-server、kaiwu-media 等已有包。未改公共路由、Cargo 清单或锁。

1. 项目控制面须在真实会话提供 Scope、当前审批、素材许可、外发范围、保留期、价格上限与独立预算。人工批准后用同一 Ledger 的 grant_outbound，禁止复用测试 scope 或测试报价。实际权限 UI、撤权与项目事务未联验。
2. 录屏、独立语音依次调用 `send_reviewed(&mut Ledger, OutboundOrigin, &Scope, &Request, &[u8], Option<Nat>, send) -> anyhow::Result<Record>`。仅 B07 send_media 的首次发送才进入 send。缺 GPT-6.3 Astra 授权账号、I01/I02 原生调用与续传、I03 音频提交、可信提取范围复核及提供方响应映射。同步适配回调签名为 `FnOnce(&Job, &OutboundTerms, &[u8]) -> Result<(Receipt, Asset, Vec<u8>)>`，输出按单作业归一为 application/json 的 B04 Observation 数组。服务独立提供 BriefCatalog，按视频、语音顺序组成 BriefRequest，调用 build 并保留原稿。未知结果先核账，不重派。
3. 参考图由 B07 Ledger::generate_image 接 B05，缺合规 0.117.0 安装、nano3 双标识、账号方案及素材外发授权。调用方核实每单回执和账单后用 Ledger::account，费用未知时不得推进。尚缺真实文件、模型、用量、保留删除与迟到结果凭据。
4. 用隔离服务重开 Ledger 和 Tray，构造 `Run { scope, ledger, tray, plan, catalog, saved }`。plan 为三组独立批准的 (Request, OutboundTerms)，顺序为有声录屏、独立语音、单参考生图。replay 核对授权、输入、状态历史、回执、账单、输出、B04 重算和 B06 候选隔离。只作结构与文件核验。真实验收调用 `verify_live(lookup: impl Fn(&Request) -> Result<Hash>)`。缺可信服务端核账查询。lookup 必须由独立核实的服务记录与账单按源码 B08-v1 元组计算摘要，禁止回填 replay 的输出或客户端自报值。函数本身不鉴定第三方签名。模拟标识会被拒绝，真实路径未验证。
5. 待授权后仍需工作台、HTTP/MCP 一致性、人工确认、视觉和内容签收。V05 其余文生图、拆层、分层 SVG、保护层和限区重绘不由本卡结论覆盖。
