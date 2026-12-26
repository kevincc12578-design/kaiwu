# D01 · 离线拆层导入与重开

基点 718d26a8bf979998859727d13bb20f56aae9be47。V05 真实拆层仍待验。本机 gflow 0.114.0 的 image 帮助没有 layers，仅查询版本与帮助。未发送图片、调用生成、改配置或付费。没有已核实的第三方响应映射、授权账号、样本、预算、真实账单或人工视觉签收。

## 复验

在仓根运行 `python -B -X utf8 tests/v37/D01/run.py --evidence`。需要 Pillow、离线 Cargo 缓存及 ORCA_CHAT_SCRATCH_DIR。仅在临时副本补模块声明，使用现有锁、独立数据和信任根、D01/cargo-target、两个编译作业，不监听端口。去掉 --evidence 可免留临时结果。改用 --baseline 复现[原始红灯](red.txt)。

[对照目录](comparison/)内为代码生成的 4×2 测试 PNG。000 底层、001 上层，original 为原件，composite 为重开后叠回，review 是独立透明标记层。左上角为 (0,0)。上层非零 alpha 包围框 [1,0,3,1)，(2,0) 的半透明红叠蓝得 [128,0,127,255]。蓝色 (1,0) 表示不透明上层盖住了底层内容，提醒核查潜在补画。红色 (3,1) 是刻意保留的可见差异。两者重合时为洋红。遮挡推断不证明实际生成区域。按 8 位直通 alpha 在样本值域逐层 source-over，逐层舍入，透明像素隐藏 RGB 不参与可见差异。未做 ICC 色彩管理。

## ctrl 接线

在 kaiwu-cli 的 main.rs 加 `mod gflow_layers;`，无新增依赖。服务只读调用 `gflow_layers::import_layers(&Ledger, &Scope, &Grant, Input<'_>) -> anyhow::Result<Preview>`。当前项目服务必须从独立审批记录解析原件 ID、批准 ID、用途与确切清单字节 SHA-256，绑定项目修订与来源。不得把清单自报或客户端传来的许可当作 Grant。原件经 B01 读回、验权及解码后，Preview 保留原字节与 Asset。split 为 Err 时可保留整图，外层 Err 时禁止展示。成功返回按底到顶排列的 Asset、PNG 字节及非透明边界，另含尺寸、合成和标记 RGBA 与像素数。只提供候选，不改项目、签收、核账或重派。交给控制面做候选隔离、层 ID 绑定及人工采用，工作台、HTTP/MCP 尚未接通。

- Input::Directory 接受服务冻结且无并发写入的私有绝对目录，祖先路径由服务控制。只读 [layers.json](comparison/layers.json) 及按序号固定命名的 PNG，忽略其他文件。origin 为 local。清单是开物内部格式。原件支持静态 RGB/RGBA8 PNG，各层要求同画布静态 RGBA8、2–64 层、序号从 0 连续、非空、上层不得全不透明。单图最多 16 Mi 像素、50 MiB，层文件合计 128 MiB。越限保留已验证原件。
- Input::Received 接受服务保存的完整 Request 与独立批准的内部清单字节，origin 为 {"job":"请求号"}。重核最近 B07 授权、保留期、请求、B01 RECEIVED、已知费用、回执、顺序、输出绑定及文件摘要。测试用 B07 参考图策略和模拟 B01 多输出记录，未运行模型。现有 B07 的 nano3 参考图许可不能充当真实拆层授权。待主管核实能力、费用、实际模型与结果结构后另接正式发送端，沿用单次提交和未知先对账。