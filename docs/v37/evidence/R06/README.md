# R06 · AR03 本机离线回放

基点 `5b5b7d031205d961b30fb4ab80bef2cb89e2ec3a`。在仓根执行下列命令。脚本将 TEMP、TMP、数据根、信任根和独占 cargo-target 指向指定目录，使用两个构建任务。需要本机 Python、离线 Cargo 依赖和 FFmpeg。

```powershell
python -B tests/v37/R06/run.py D:\kw37-build\5b5b7d03-R06-f593e904
```

退出 0。隔离副本用 K10/K07 与 R03 测试准备代码建立自有工程，调用项目服务提交，Rust 夹具 1 项通过。随后一次端到端检查包含 33 次独立 CLI 调用，18 次成功、12 次预期拒绝、3 次注入退出 74。详见 [迁移摘要](summary.json) 和 [实际命令行回放](replay.cast)，后者为脚本实时记录的命令和回执摘要，可用 `asciinema play -s 0.15 replay.cast` 慢放。路径和命令中的长摘要缩写。原始目录为 `D:\kw37-build\5b5b7d03-R06-f593e904\ar03-kjbpbqse`。

- 截断 F07 trial/manifest.json 后原 replay 退出 1，报 RECHECK_REQUIRED。新目录只带 F07 清单、标记、锁和 trial 副本，移除 manifest、documents 和错题投影。R06 从 state、book、台账和原件生成独立索引，未修写 F07 文件。恢复三条错题、修订 7/8 的知识 v1/v2，复核两条 K10 决策绑定及撤回影响。FFmpeg 独立解码迁移的 MP4 和从副本提取的 PNG。
- 28 个文件共 327480 字节，迁移前后与回退摘要相同。断写不替换已有文件，重建、删除后重开与回退均得到同一 alpha 索引摘要。费用未知的合成记录保持待核对。重复请求、变造审批、缺授权、过期、替换媒体和项目冲突有定向检查。
- 仅同机隔离根实测。未验另一台干净机器、桌面 UI、真实签收人、真实扣费或断电。录制对象是 CLI。包内只有字体集合摘要，缺字体原件标记 NEED_EVIDENCE。未启动服务、联网生成或发布。

## K11 接口

Cargo 自动发现独立 bin，无共享注册或新增依赖。在私有离线环境用已停写的 F07 目录及独立保管的 backupSha256。项目号不加 studio 前缀，OUT 必须是新目录或相同参数的上次输出，临时目录须在包外。

```text
kaiwu-recover index RUN BACKUP_SHA256 PROJECT OUT AS_OF_UTC [--interrupt]
kaiwu-recover index offline eb3fc8ecb3948e3f0746cdde71032c4a39034f5236b9f031c12649fb33b829b0 alpha reader 2026-12-13T14:00:00Z
```

私有 bin 内 `recovery::index(&Path, &str, &str, &Path, fn() -> Time, bool) -> kaiwu_contracts::v37::Result<serde_json::Value>`。K11 使用命令行回执的 indexSha256 核对 OUT/index.json，读取 kaiwu-recovery-v1 的 revisions、events、incidents、knowledge 与 reconcile。每次重开均从包内复算，已有索引不作信任输入。只核对所选工程用到的受固定摘要保护的材料。回退后只读 restored，主日志、库存清单或必要媒体损坏时停止。缺历史授权仅留修订摘要和引用，隐藏文档及依赖图。时间戳用于历史投影，所有状态均禁止发布与派单。包摘要无法证明人的身份，接入端仍须独立核实档案查看权限与当前授权。
