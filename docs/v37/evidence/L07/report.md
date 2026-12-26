# L07 · 联动编辑器参数

基点 ee7fbe767da4749d2d7e679b51a97f20a1297a27。I12 客户端在隔离回环夹具通过，L2D03 仍待实机。未连接 Cubism Editor、用户文档或生产服务。未改宿主、公共模块和依赖。未使用真实令牌、上传或付费。

## 复验

仓根运行，需设置 ORCA_CHAT_SCRATCH_DIR，依赖本机已缓存的 Rust 工作区锁定版本及 L06 的 Python 环境。脚本在 L07 临时副本编译，cargo-target 置于同一隔离根，CARGO_BUILD_JOBS=2。各测试由系统分配 127.0.0.1 临时端口，进程退出即释放。仅显式追加 --record 会写入 [loopback.json](loopback.json)。

```powershell
python -B -X utf8 tests/v37/L07/run.py
rustfmt --edition 2024 --check rust/crates/kaiwu-cli/src/cubism_editor.rs tests/v37/L07/cases.rs
```

- 原始红灯为第一条退出 1，FileNotFoundError 缺 cubism_editor.rs。隔离 Cargo 初次冷编译 14.79 秒。首版 8 项通过后追加反例，live_ranges_and_replaced_rig 复现 9 过 1 败。预览 ParamAngleX 后重连，复用文档、路径与模型 UID，仅将 ParamEyeLOpen 上限从 1 改为 2，旧实现仍返回成功。修复后核对所有参数 ID、最小值、默认值和最大值，返回 Conflict，不发恢复写入。最终 10 项通过，退出 0，Rust 测试运行 1.22 秒。
- [测试](../../../../tests/v37/L07/cases.rs)通过 WebSocket 实际收发合成响应。覆盖禁用、注册后拒绝、撤权、响应串号、缺项、重复、越界、非有限数、错误模式、同模型多文档歧义、读中切换、改路径、旧连接快照、实际范围缩窄、写入无效果、取消和丢失回执。拒绝授权时只有注册和批准查询。切换案例仅在原目标收到预览及恢复请求。
- [复验脚本](../../../../tests/v37/L07/run.py)从 L06 rig.py 取得 7 项范围，读取临时夹具回传快照并重开 Rig 渲染。preview 仅将转头 −5 调至 12.5、口开度 0 调至 0.75，再还原。三次 360 × 400 RGBA 的 SHA-256 见记录，首尾相同，中间不同。conflict 中手改为 8 后保留待核对，未覆盖。reconnect 中预览和恢复回执均丢失，重连后读回已恢复值，未重复发送，未选左眼保留 0.5。事件仅含操作、结果及是否待恢复。快照和写集为本地小禾夹具数据。

## 管控接线

在 kaiwu-cli 的模块入口声明 `mod cubism_editor;`，该包补下列已有工作区依赖，按集成流程更新锁文件。已有 tokio、serde_json 可直接复用。测试副本额外启用 server 特性，产品无需开启。

```toml
futures-util = { workspace = true, features = ["sink"] }
tokio-websockets.workspace = true
```

- 由可信本机控制面持有一个 Editor::new(port)，端口由用户本机设置提供。按 [L01](../../live2d-rights.md) 核实许可。布尔决定须来自可信用户确认，绑定作用域、当前选择和改值，禁止由 MCP、项目或模型提供。用户禁用或撤回本地授权时立即 disconnect()。connect(enabled_and_approved).await 仅注册，令牌随响应丢弃，重连重新注册。注册成功不代表批准。用户在 Editor 中允许后 inspect().await 返回 Snapshot，供本地显示 document_uid()、model_uid()、parameters()。拒绝时不读文档。
- preview(&selected, &[("ParamAngleX", 12.5)], approved).await 接收一批显式选择，返回读回快照。停止时 restore(&after, approved).await 返回恢复读回。失败时检查 baseline()，Some 表示待核对，保留原 Editor 实例，阻止新预览。断连后重新 connect、inspect、人工核对并授权 restore。UID、文档路径或参数结构不符时禁止迁移，已手改的目标参数保留冲突，需人工处理。events() 提供脱敏过程，控制面应按请求保留错误及待恢复标志。快照只驻内存，进程退出会丢失，退出前须处理待恢复项。
- 依据官方 [C3 指令表](https://docs.live2d.com/en/cubism-editor-manual/external-application-integration-api-list/) 和 [通信与认证](https://docs.live2d.com/en/cubism-editor-manual/external-application-integration-api/)。串行请求，按 RequestId 和 Method 关联，使用未指定版本的现代接口。仅支持已保存的 Modeling 视图，以 GetCurrentModelUID 唯一关联 GetDocuments 中的文档和视图。写请求始终明确指定原 ModelUID。每次读前后核对目标和权限。按文档缓冲说明选取 600 ms 后读回，要求数值严格相等。单请求限 4 秒，消息上限 4 MiB。以上为本单保守实现选择。官方接口未提供本单已核实的原子条件写，最后检查与发送之间仍有竞争窗口。换 UID 不自动恢复，相同身份与参数下也无法检测同值人工编辑。

## 待补

管控接入真实入口、权限和事件存储后，由获准用户与绑定师在明确许可的本机模型副本上核对 Editor 版本、注册与拒绝、字段和精度、缓冲时序、切换工程、撤权、断线及 UID 重分配。逐项保留实际前后值和错误目标零写入凭据。需另在真实 .cmo3 和 .can3 重开、微调、再导出并留录像，动画与物理模式及源稿签收仍待 L06/L08 和实机联合验证。
