# K12 独立核查 · KB07 / KB08

**业务签收阻断**。基点 `15bf51d16660729f1767dd7e41b2bc994d7c8ae5`。全部为本机合成工程、自动操作与隔离测试授权。尚无第二位设计师接手录像、独立签核、真实盲测和完整 30 天业务观察。

## 接手记录

从实际工作台进入「创作工程」，读取 `kbwire-poster`。两套数据根分别从 r1 开始，使用同一错误码查找，再打开唯一命中的引用核对原修订和失败证据。接口为 `POST /api/v1/studio/projects/{id}/commands` 下的 `posterCheck`、`queryKnowledge`、`inspectIncident` 和 `knowledge`。CLI 从原始基点构建，仅在临时测试 crate 注册 KBWIRE、K10 和本单用例。无产品接线变更。

|样例|实测|限制|
|---|---|---|
|标题未确认 `UNCONFIRMED_FIELD`|Chrome 将 A 改为 B，确认后保存 r2。正例通过，反例仍未确认。原题保留 r1 FAIL。无签关单返回 NEED_EVIDENCE，自签 DENIED。隔离签核夹具关单后，r3 再次未确认，界面登记、归因、关联原题重开，刷新后可回看 r1。|本题脱敏返回 PRIVATE_ONLY。测试身份仅用于检查 CLOSED → REOPENED。|
|勾选「单独检查文字锚点越界」，查 `TEXT_ANCHOR_ON_BOARD`|r1 脱敏后提出项目内前提，正例、反例、不可见例外分别为 PASS、FAIL、EXEMPT。另一工程查无命中，直读卡片 DENIED，两边 pin 未改。服务修正 x 从 −45 到 54 px，重启工作台复测，反例 Left。案例已修复，候选仍未发布，可单独撤回。|海报界面移动标题返回 LOCKED_TARGET。坐标修正走 K10 测试授权下的场景提案和提交。另起无候选样本，先复测再首次提规则，原归因事件返回 STALE_BASE，已修复事件返回 PRIVATE_ONLY。当前只能提前试跑。|

## 撤回与统计

- K10 隔离发布夹具使用 42 个生成探针模拟已分类组。独立重算两组误拦均 0/21，空组 0/0 显示待测。逐行核对项目和母稿分组。误放、新增失败、未评、全合成组均拒绝准备发布，跨组母稿重复返回 SAMPLE_CONFLICT。缺授权及 MCP 提交均被拒绝。
- 撤回序号 2、epoch 4。两项强制前提在途任务复核被拒，一项已交付留提示，一项提示引用留历史，无关任务和提示任务可完成。幂等重试未增加记录，旧 pin 保持。K11 与 Chrome 核对召回 1/3 → 2/3、采用 1/2 → 2/3。候选复发 0/1 缺一簇，少观察一秒仍显示待测。
- **明细一致性未证实**。截断账本返回 CORRUPT_INDEX，改回执计数后版本不可见。仅在隔离副本移除 alpha 的 second 任务并重算文件校验和，K10 明细剩一项在途复核，K11 仍读出原签批回执的两项。历史数有依据，但无法据此证明现存任务完整。已恢复原字节并重开核对。核查入口为 `snapshot/releases/store.rs` 的 `Book::verify` 和 `snapshot/releases/metrics.rs` 的 `read_metrics`。

## 定向复跑

仓根运行 `python -B -X utf8 tests/v37/knowledge_release/run.py`。使用离线锁定依赖、本机 Chrome、FFmpeg 和新临时根。原夹具授权截止 2027-01-01 UTC，过期应重新准备合成夹具。脚本打印目录，退出 2 表示核查完成且存在技术阻断，执行异常另报错。即使消除技术阻断，人工签收仍需另验。

本次退出 2。5 个 Rust 定向用例各命中 1 次，5 段 Chrome 操作及 FFmpeg 解码均退出 0。两个创作根外发任务账为空。未连接付费服务，未验证真实扣费。首次首页加载超时后调整等待条件，使用新根完整复跑。

- [判定与原始回执摘录](proof.json)、[未发布候选](candidate.png)、[拒绝关单](UNCONFIRMED_FIELD-replay.png)、[复发重开](recurrence.png)、[撤回统计](metrics.png)。
- 本机 `D:\kw37-build\15bf51d1-K12-44e10810\tmp\k12-u30hsh3k` 含 5 段同名 WebM、JSON、项目与截图。日志在构建根 `run-115057.log`。身份、临时信任根及原始运行目录均不随提交交付。
- 收紧误放和未评对照后，在同级 `k12-contrast/src` 临时注册副本执行 `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-project --lib kbwire::k12::withdrawal -- --nocapture`，退出 0，1 项命中。对照更换一条负例的锚点且保留样本数，另组追加一条未评。两次 metrics、jobs、impact、loss、study、cohort 六份 JSON 解析后一致。

## 管控定向复验

原始记录保留。下列检查在隔离目录复用合成输入，三处技术阻断已修复。独立业务签收仍缺证。[复测记录和录像摘要](recheck.json)

- 0bebbf9 设 K12_BUILD_ROOT 为 `D:\kw37-build\ctrl-resume-ed29eb2\k12`，仓根运行 `python -B -X utf8 tests/v37/knowledge_release/run.py` 退出 0。输出在该目录的 tmp/k12-lpdfks6n。五个 Rust 用例、五段工作台回放与 FFmpeg 解码通过。对照原先退出 2，技术阻断列表已空，业务发布仍为 BLOCKED。
- 现仅允许将负横坐标的标题恢复到 54。其他位移仍拒绝。前端改用统一场景引擎后的 94e97e1 用相同 seed、独立空目录和新工作台重跑 `node tests/v37/knowledge_release/ui.mjs handoff` 及 correction，均退出 0。记录在 `D:\kw37-build\ctrl-resume-ed29eb2\verify2\title`。两次均实测普通移动被拒、核准后从 −45 到 54、跨项目拒绝和旧修订冲突。
- 复测通过后可从当前修订对紧邻的归因事件生成项目私有候选，直接用结果事件仍拒绝。撤回绑定在途 2 项、交付 1 项、提示 1 项。删去一项并重算外层校验和后，任务详情和统计均返回 CORRUPT_INDEX。依赖受保护的服务目录，未验证拥有全目录写权限者对全部数据的重造。
- `python -B tests/v37/K11/run.py D:/kw37-build/ctrl-resume-ed29eb2/k12` 退出 0，两个用例通过，29 文件恢复一致。未代签独立评审、真人操作、四组盲测或 30 天跟踪。
