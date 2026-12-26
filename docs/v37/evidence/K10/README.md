# K10 知识清单和撤回

基点 `ed29eb29f36cffd9137ecfc89a7037eabc53d3a1`。隔离副本仅声明模块时，知识包编译报 E0583，缺少 releases。补入实现后在仓根运行

```powershell
python -B -X utf8 tests/v37/K10/run.py D:\kw37-build\ed29eb29-K10-a2e7bb6d
```

退出 0，项目服务 3 项、CLI 边界 1 项。脚本只在临时副本注册模块、复用 KBWIRE 和 R03 夹具并注入断写和权限变化。未启动监听或外部作业。原始回执和强制依赖闭包见 [fixture.json](fixture.json)。

- KB05 从越界锚点建 K07 卡，提交场景修正并复测，K09 按名单重算 42 个测试样本。代理、同人、无精确权限、换人、删反例、留出同源、缺样、异体重试、过期基版和改写回执被拒。模拟名单使用测试数据覆盖独立样本分支，不能证明真实盲测或签收。
- KB06 清单序号 1 → 2，撤回 epoch 4 超过项目 pin epoch 3。alpha 的时间线有一项在途被拦，一项交付保留原字节并追加提示。beta 只留 HINT 历史，gamma 无引用，两者均完成。三份 state 未改写。并发同号撤回只有一个回执。替换前断写保留旧清单，重开重试一次生效。
- 接线由管控应用 `git apply tests/v37/K10/wire.patch`，无新依赖。私有控制面在已有项目根一次性调用 `Service::provision_release_book`。仅 Workbench，签收需 `knowledge.release`。独立授权端核实名单后在 Policy 的 permissions 安装 `roster_grant(release_roster(...))`，核实独立人员身份与签名后安装 `approval_grant(prepare_release(...).binding)`。调用 `commit_release` 时发布带原报告字节，撤回带空切片。批准指向精确请求、修订、权限 epoch、父清单、范围、评估和影子结果。私有目录须受保护，校验和不能抵御整个目录回滚。
- K11 使用 `kaiwu_project::releases` 和 Service 的 `release_manifest / release_history`，要求 `knowledge.history`。分别返回有效清单和本项目历史、分组计数及任务影响。选用另走 R03 明确授权。每个输出成员使用独立 job，渲染前 `begin_output`，最终本地交付记账时 `finish_output` 传不可变字节，均需要 RequestExport 和成员权限。只覆盖已登记任务。知识锁先于项目锁，不在已持有项目锁的回调内调用。
- CLI 的 `studio_release::Local` 是私有适配器，未接现有 jobs、正式工作台或生产签发，存在未调用方法警告。真实人工签名、真实独立样本和正式导出链仍待验。没有付费、上传或发布。
