# K06 · KB04 本地提取与隔离重放

基点 `5b6f247edbeb8779264aefcf6e6d80cb20ce2fbd`。在仓根以独占 `D:\kw37-build\5b6f247e-K06-9c3f448c` 的 tmp 作 TEMP/TMP，cargo-target 作 CARGO_TARGET_DIR，CARGO_BUILD_JOBS=2。无网络、端口、模型、付费或上传。

```powershell
cargo test --locked --offline --manifest-path rust/crates/kaiwu-knowledge/Cargo.toml --test repro -- --nocapture --test-threads=1
```

基点把 [red-input.txt](red-input.txt) 放在该 crate 的 tests/repro.rs，首次冷编译约 25 秒，[缺少入口](red.txt) 退出 101。最终 [4 项通过](replay.txt) 退出 0。isolated_replay 向私域账本追加后重开，逐字段比较输出，删除临时账本后在只含 sample.json 的新工作目录以清空继承环境的子进程重放。子进程的 FAIL 是预期断言失败。该过程验证样本自足性，不提供操作系统级沙箱。

|合成私域输入|唯一允许的输出与复核|
|---|---|
|人名、路径、原日期、字体、步骤、来源、原图与声音、EXIF、编号和摘要|无原字段透传。固定 version 1、date 2000-01-01、font sans-serif、boardPx [320,180]，其余仅下列枚举及有限数值。|
|graphic 顶层可见文字原点 (1378.567,600)，画板宽 1080 px|TEXT_ANCHOR_ON_BOARD，anchorPx [320,90]，同为右越界。仅测锚点，单边越界映射到固定位置。|
|motion 的 date 标记 1.60 s，accent 阶跃 1.84 s|DATE_ACCENT_SYNC，anchorPx [80,90]，timing 标记 1 s、强调 1.24 s，仍晚于 80 ms 容差。偏移向零按 80 ms 分档，最大 240 ms，80.001 ms 脱敏后不再越限，拒绝转存。|

`tests/v37/K06` 只有自行合成夹具。Pillow 重开 2×2 纯色 PNG 读到 EXIF 作者 Fixture Author、路径 C:/fixture/portrait.jpg 和日期，Python wave 重开单声道 8 kHz、64000 帧的 WAV，含 1.60 s 起的 440 Hz 测试音。测试用原件字节登记摘要，模块本身不读媒体。未知声纹断言、静态或缺标记、非知识归因、证据撤权、过期修订、损坏账本及样本篡改均不发样。失败后重开原事件不变。

## 管控接线

无新增依赖。服务在项目锁内核对当前授权、撤回号、权威原修订与证据绑定，调用 `kaiwu_knowledge::repro::extract(&Scope, &Project, &[Record], triaged_event, permit_local_repro)`。传原修订的 v37 Scope、原工程、当前完整私账和最新 TRIAGED 事件号。独立提供 `Fn(&Record) -> bool` 逐事件检查本地提取用途、对象、素材及证据范围，禁止从请求接收授权。仅 K03 的 DeidentifySample 可出样。错误只留私域，成功返回 Vec<u8>，原字节交 `repro::replay(&bytes)` 重算 Failure，可取 assertion()。跨存储须由服务另绑定样本摘要，重放不证明来源。

登记时 pattern.code 与 assertionId 同取 repro::ANCHOR（graphic、px、0、无时间段）或 repro::ACCENT（motion、ms、80、date 文字层与同名标记、单时间线 visual 阶跃脉冲），versionFamily 为 3.7。仅支持上述两类断言。未接 K05 界面与项目控制面，未验真实授权或渲染、人工签收、K08 修订版复测及外部服务。