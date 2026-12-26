# B04 构建设计要求 · I04

基点 `a09d427e445d70dd860467033d638f8d1d97ce20`。本地契约层 V03、GD05 局部检查。项目写入、工作台签收、跨画板一致性和真实模型链路仍待验证。

## 开发样本与修改对照

实际读取 A06 开发集 conflict-02.mp4、conflict-02.wav 和 voice-01.wav。B02 返回原帧区域、帧时间及声音，B03 按分段键合并并回放。文字取 manifest 草稿，语气和建议资格由测试给定。视频的 quote 用画面标注值。未调用识别模型。下表时间为各自原片的左闭右开微秒区间。

|业务字段|原片及来源|时间|原话或画面|观察值|待确认建议|
|---|---|---|---|---|---|
|event.date|conflict-02.mp4 画面 screen|[0,4000000)|05.25|05.25|保留旧值证据|
|event.date|同片原声 sound|[500000,3323673)|画面上的日期先别定。|空|待定|
|event.date|conflict-02.wav date|[500000,4167981)|建议把日期改成5月26号。|05.26|05.25 → 05.26|
|event.booth|voice-01.wav before|[500000,3323537)|展位是B区25号。|B-25|保留改口前内容|
|event.booth|同段录音 after|[3823537,7376916)|不对，改成B区26号。|B-26|B-25 → B-26|

两个字段都绑定对象 event。基础样本输出五条观察、两条推断、两条冲突、两条待确认建议，无 confirmed。已批准值是测试目录设定。独立构造的未知人 05.29 保留作证据，不能替换 05.26，撤去其他建议资格后候选为空。否定 05.26 时保留原句并将对应观察值与候选置空。构造 product 对象 product.model 的 MX-170 → MX-171 以及 event.booth 的 B-28，均返回 INVALID_BUSINESS_VALUE，整批无结果。相同陈述不会多报改口。示例和全部结构检查见 [results.json](results.json)，变体见 [cases.json](../../../../tests/v37/B04/cases.json)。

## 接线给 ctrl、C01、B08 和项目服务

- 在 `rust/crates/kaiwu-contracts/src/v37/mod.rs` **末尾**追加 `pub mod media_brief;`，须在 records!、choices! 宏作用域内。TS 包入口可加 `export * from './media-brief.js';`。本单未改公共出口、根配置和锁文件，无新依赖。新类型由 Rust 生成独立只读绑定，使用既有 v37 schema。
- Rust `kaiwu_contracts::v37::media_brief::build(raw: &str, catalog: &BriefCatalog, s: &Scope) -> Result<MediaBrief>`，`reopen(saved, original, catalog, s)`。TS `buildMediaBrief(raw, catalog, scope)` 与 `reopenMediaBrief(saved, original, catalog, scope)`，raw、saved、original 均为 JSON 字符串。入库先 build，独立保留原请求，重开用当前权限和原请求重算。直接 serde、decode 或 Zod 只检查结构与嵌套授权，不能充当入库校验。
- [probe.rs](../../../../tests/v37/B04/probe.rs) 展示实际映射。[样例](results.json) 的 example.request 是入参。项目服务提供独立的 BriefCatalog，含 Identity、当前 K02 Pin、已授权 Asset 和 Source、字段及每条观察的 BriefReceipt。每次从可信项目重新解析授权、用途、有效期和撤回状态。Scope 沿用 R01 与 K02，另按 Evidence 核对每条片段编号。不能由模型提供目录、分配授权或声明确认。按项目和修订给每片段预留唯一编号，避免与已有 Source 重名。
- B02 用回包 video_id、sha256、clip.spanUs、原帧 clip.region、frames 的 ptsUs。画面至少命中一帧，原声单独绑定声音许可，hasAudio 取实际回传 audio 是否存在。B03 用 merge 的 Opinion 原样作 content 和可信回执 opinion，传原片 spanUs 与 indices，不能二次加片段起点。模型提取内容的真假仍由上游复核。
- 字段 id 是业务 target，objectId 是对象，current 是当前值，allowedValues 为编号白名单，空数组拒绝全部非空值，null 表示自由文本。编号字段必须提供有效目录。仅获 canSuggest 的声音可提候选，明确改口优先，同级多值、被否定或无有效依据留空。决定一律 needs_confirmation。建议 id 对应 target，sourceIds 可查 sources 中的片段及 request.observations 原话，原授权源在 content.sourceId。C01 使用对应资产、sources 和 findings，图层 businessRefs 指向 Finding.id，unresolved 列出待确认字段，pinHash 为 Pin 的规范摘要去掉前缀。修改、人工确认与写入走其他卡的项目服务，保留 B04 原稿。

## 定向复验

仓根需 ORCA_CHAT_SCRATCH_DIR、离线 Cargo 缓存、Python 可用 PyAV/Pillow/NumPy、Node 与 tsx。缺包可用 `pnpm install --offline --frozen-lockfile --ignore-scripts --filter @kaiwu/core-contracts --filter .`，本次退出 0。

- 基点运行 `node --import tsx tests/v37/B04/verify.ts` 退出 1，`ERR_MODULE_NOT_FOUND`，缺少 packages/core-contracts/src/media-brief.ts。反例把目标改成 event.ghost。中途测试误改观察外层 target 得到 INVALID_WIRE，改为 content.target 后返回 DANGLING_REF。
- `python -B -X utf8 tests/v37/B04/run.py --generate` 生成绑定和结果。去掉 --generate 为复验，核对已保存文件。临时副本仅补模块声明和测试 example，CARGO_BUILD_JOBS=2，cargo-target 在会话 scratch/B04。基线首次冷编译 35.61 秒。脚本以 --locked --offline 运行 kaiwu-contracts --lib v37（含 R01、K02 及 B04 绑定）和 kaiwu-media --example b04，再以 node --import tsx 执行同一批 TS 用例。
- 生成与复验各退出 0。Rust 契约 6 项、媒体集成 1 项通过，46 例 Rust 与 TS 结果一致，其中 6 例重开成功、40 例按预期拒绝。
- `pnpm --filter @kaiwu/core-contracts typecheck` 和两份新增 Rust 文件的 rustfmt --edition 2024 --check 均退出 0。

没有访问留出组、生产信任根、端口、上传或付费。未验证真人签收、语义识别准确率、真实权限目录、项目事务和审批后仅目标字段变更、整批画板重开或最终渲染。
