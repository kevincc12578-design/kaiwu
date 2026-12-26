# D07 工作台和 MCP 交接

基点 f5fd7e8c71ed3c9cfd1c470c881cf3e6cb1b733c。真实回环 HTTP、原生与 TS stdio 使用同一隔离工程，独立进程重读修订 8。样例见 [transport.rs](../../../../tests/v37/D07/transport.rs) 的 fixture、grant、setup、scene_transports 和 job_transports。无新依赖、公共模块、锁文件、路由或 App 改动。

## C08 接线顺序

1. 工作台与 MCP 使用同一个私有 KAIWU_DATA_DIR，缺省由 KaiwuEngine::studio_root() 归到 .kaiwu-data/studio。TS 配置绝对 KAIWU_STUDIO_BIN。控制端在本地认证操作人，先从受信目录取得首稿、原始 B04、独立绑定、EU、载荷、已发布 claims、Access、K02 授权与期限。按 R03 组装 GraphicSnapshot、Policy、GraphicGrant。每 actor/修订仅一项，只有明确开放 MCP 时才加 Mcp。按项目控制 targets、actions 和范围。新建时调用下列第一段，重开只需同根 Service。目录整体保留 projects-v37、jobs-v37 及关联私有材料。
2. GET /api/v1/studio/projects/{id}/snapshot 的 data 为 GraphicProject。原会话 X-Kaiwu-Session、控制台同源、application/json，以下均 POST /api/v1/studio/projects/{id}/commands。发送 {projectId,sceneChange}，sceneChange 是 C02 的 {base,boardId,operation,candidate}。返回 data={projectId,baseRev,payloadRef,staged:false,diff:[{target,field,before,after}]}。仅显示允许重放的字段，不返回私有快照。新增或移除组的缺侧为 null。
3. 由独立本机审批端核实完整提交、板、操作、字段和 epoch，使用下列第二段。不得将客户端输入、预演差异或摘要直接充当批准。服务在同一事务从 HEAD 重放独立操作，核对摘要与范围，继承当前有效授权的期限和知识权限，安装 Workbench 继任授权、字段和精确批准。已有不同继任授权返回 RECHECK_REQUIRED，需可信目录管理者先核对并撤换。独立 MCP 授予仍用 set_graphic_grants 完整目录及 set_scene_fields(Actor::Mcp,id,epoch,key,allowed)，只允许提案。撤销字段传空向量。无公开审批入口。

~~~rust
let s = Service::new(&engine.studio_root())
    .with_clock(|| Time(chrono::Utc::now().to_rfc3339()));
s.provision_graphic(snapshot, eu, policy, grants)?; // 仅新建

// 测试目录中独立审批的示例，实际值由获授权的操作人提供
let commit: Command = serde_json::from_value(json!({
    "projectId":"v34-defined-aurora","baseRev":7,"requestId":"c7",
    "action":"COMMIT","approvalRef":"review7",
    "payloadRef":"88204bf9ac37370179fdfea5d2ae4f3e8760d6e2b054718995eefc2bd88fff86"
})).unwrap();
s.approve_scene_edit(Nat(3), commit, Id("main".into()),
    json!({"type":"move","ids":["leaf"],"dx":9,"dy":-2}),
    vec![SceneWrite {target:Id("leaf".into()), field:SceneField::Matrix}])?;
~~~

4. 原预演体加 payloadRef 再 POST，确认 staged:true。分别发送下列两条命令。每步同时检查 HTTP error.code 和 data.status/code。STORE_IO 重发原请求，ID_REUSE 表示同号变体。STALE_BASE 重读，不能给旧候选换修订。DENIED、LOCKED_TARGET、RECHECK_REQUIRED 暂停并复核。成功后重读 snapshot 并用 C01 解码，确认修订等于回执再更新界面。撤销用 C04 的 undo SceneChange 和新号、新批准。

~~~json
{"projectId":"v34-defined-aurora","baseRev":7,"requestId":"p7","action":"PROPOSE","payloadRef":"88204bf9ac37370179fdfea5d2ae4f3e8760d6e2b054718995eefc2bd88fff86"}
{"projectId":"v34-defined-aurora","baseRev":7,"requestId":"c7","action":"COMMIT","approvalRef":"review7","payloadRef":"88204bf9ac37370179fdfea5d2ae4f3e8760d6e2b054718995eefc2bd88fff86"}
~~~

## I09 和边界

- Rust standalone 无 projects-v37 时保留旧十工具发现，建库后重新发现 13 项。TS 无 studioCommand 的注入运行时仍是十项。kaiwu_contract_patch 用 {command:上述原体}。kaiwu_verify_run 和 kaiwu_artifact_export 接受对应的 {command}，受原策略和服务能力限制，平面 VERIFY 当前 CAPABILITY_GAP，MCP REQUEST_EXPORT 拒绝。旧参数仍走旧路径。
- 先用 B07 私有 grant_outbound 绑定完整 Request 和条款，项目 Access 同时授予对应动作和素材范围。HTTP 发不带 approvalRef 的 Command，MCP kaiwu_media_analyze 或 kaiwu_image_generate 传 {projectId,baseRev,requestId,payloadRef}。项目事务保存 PENDING/LOCAL_ONLY 回执，refs[0] 为 B01 同算法作业号。HTTP 或 kaiwu_job_inspect 传 {projectId,jobId}，只读本项目已申请的状态、用量、输出摘要。申请未进入 B01 发送时显示 DRAFT，不预扣或占额。两端读取原子发布的同一索引，MCP 不开第二写租约。申请检查预算余量，只有 B07 操作人发送端核真实报价并占额。无自动派发，未调用外部服务。
- 待接真实 App、独立审批交互与首稿初始化来源、标题和日期等 C04 操作集外的业务修改、K04 投影、平面验证和导出。未做真实素材、生产授权、计费、浏览器视觉、跨目录灾备、V06 回滚录像。合成账目仅测政策。

## 定向复验

PowerShell 在仓根，离线锁定安装 pnpm install --offline --frozen-lockfile --ignore-scripts 后执行。基点只加 tools.rs 中 i09_tools 与测试引入，[冷编译 75 秒退出 101](red.txt)。最终下列命令均退出 0，[CLI 六项](transport.txt) 含 D07 五项和 B07 一项，项目三项，TS 两项及类型检查。CLI 另传过 r02_incident_transports 过滤器，当前目标未注册该项，不计错题传输复测。

~~~powershell
$r=Join-Path $env:ORCA_CHAT_SCRATCH_DIR D07
$env:CARGO_TARGET_DIR=Join-Path $r cargo-target
$env:CARGO_BUILD_JOBS='2'
$env:TEMP=$env:TMP=Join-Path $r tmp
$env:KAIWU_TRUST_ROOT_DIR=Join-Path $r trust
[void][IO.Directory]::CreateDirectory($env:TEMP)
[void][IO.Directory]::CreateDirectory($env:KAIWU_TRUST_ROOT_DIR)
$env:D07_REPO=$PWD.Path
$env:KAIWU_STUDIO_BIN=Join-Path $env:CARGO_TARGET_DIR debug/kaiwu.exe
cargo build --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu
cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu -- d07_cases:: b07_cases::budget_is_shared_after_restart_and_revocation --nocapture --test-threads=1
cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-project --test snapshots -- graphic_incident_and_snapshot_share_the_same_transaction approved_successor_and_read_only_replay exact_approval_revocation_and_stale_callbacks
pnpm --filter @kaiwu/mcp-server typecheck
pnpm --filter @kaiwu/mcp-server exec vitest run tests/mcp.test.ts -t 'advertises ten|rejects malformed'
~~~
