# R05 增量计算与依赖失效

基点 `4c8c911db88a65dd01dd43ec2a5b8808c7d7e425`。基线在 snapshots 测试引入 `use kaiwu_project::incremental::Cache;` 后退出 101，E0432。独占构建根 `D:\kw37-build\4c8c911d-R05-f9e2a6bd`。仓根复验如下，换机使用新的独占目录。

```powershell
python -B -X utf8 tests/v37/R05/run.py D:\kw37-build\4c8c911d-R05-f9e2a6bd
```

脚本只在隔离副本应用 [wire.patch](../../../../tests/v37/R05/wire.patch)，复用 E02 与 KBWIRE 私有夹具。退出 0，snapshots 7 项、lib 1 项、R04 独立读回 5 份。原始工件在构建根 `run-nj1pvmjv\out`，日志 `suite.txt`，读回器冷构建 59 秒。详见 [命中和失效记录](trace.jsonl)。

- R03 海报从 [原稿](before.svg) 改标题，重开后 5 层复用，只编译 event.title 和画板。[增量](local.svg) 与 [空缓存全量](full.svg) 逐节点字节、检查结果、最终 SVG 和 Chromium RGBA 一致。撤销产生修订 3，像素恢复。未知编译依赖 0 命中。无授权、过时修订和编码中断未替换缓存。重复提交返回原回执，写入失败后可重开。
- E02 实际升级和恢复复用了锁定项，保留 FONT_REVIEW。素材有效期、字体摘要和口型轨道键值使用隔离授权快照对照。轨道只重算所在片段和时间线，未映射 EU 转全检。HINT 升级无重算，PREMISE 变更命中图层、轨道、画板和时间线的反向闭包。K07 撤回序号 2，私有候选的影响未写入正式快照。

另在带接线补丁的完整隔离副本执行 `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu -- --exact b01_cases::restart --nocapture`，退出 0，1 项通过，构建 62 秒。中断后费用未知进入核账，重试复用原记录。合成账目见构建根 `ledger.txt`，没有实际外发或扣费。

## 接线

ctrl 在仓根执行 `git apply tests/v37/R05/wire.patch`，无需新依赖。共享控制面与模块声明未改。

- 控制面为每个授权工程与出口配置保留 `incremental::Cache::default()`。调用 `service.compile_incremental(Actor::Workbench, id, revision, &mut cache, &SceneCompiler)` 返回规范化场景、检查、依赖及命中记录。仅当前修订可编译，运行前后复核 R03。缓存只在内存，失败不替换。自定义本地 Compiler 必须把格式、选项和运行环境绑定到 profile，只依赖声明的输入，无法确认则 dependencies_known 返回 false。禁止回调外发或计费。
- R06 用 `service.dependency_graph(actor, id, revision)` 从授权历史重建。K07 用 `service.candidate_impact(actor, id, head_rev, &event, &request)` 查询独立候选。K10 在任务开始固定图，按受信撤回日志逐条 `graph.withdrawal(&claim, version, epoch)?.check_pending(&output)`。已交付件只附影响清单。控制面仍须在发布事务内检查完整日志、版本、授权和签收，图计算不授予发布权，不能绕过 R03 的 epoch 拒绝。

SVG 使用定向夹具编译器，片段粒度为单轨。未接正式工作台导出、真实字体替换、角色渲染或跨工程在途发布事务。AR02、KB06 全项与人工视觉签收仍待验。
