# C04 受控场景修改和撤销

基点 ee7fbe767da4749d2d7e679b51a97f20a1297a27。实现位于 kaiwu-project 的 [snapshot/scene.rs](../../../../rust/crates/kaiwu-project/src/snapshot/scene.rs) 和 [snapshot.rs](../../../../rust/crates/kaiwu-project/src/snapshot.rs)。沿用 R02 文件锁、事务、回执、事件、待发记录和 R03 的私有授权目录。无需增加依赖、公共模块或改变 Command。旧升级载荷仍按 R03 原公式校验。

## 供 ctrl 接线

在可信本地控制面使用 KaiwuEngine::studio_root() 和 studio_request 的 UTC 时钟。保持现有会话、来源、CSRF、B01 写租约和隔离策略。新增候选适配由 ctrl 接到工作台，现有 POST /api/v1/studio/projects/{id}/commands 仅接收原 Command。Actor 由宿主决定，不能从请求解出。新入口应以 kaiwu_contracts::parse_canonical_json 解析原文，保留 JS 浮点精度。

GraphicStudio.onCommit 传入原始 SceneChange。以 TS 引擎构造一次移动的完整输入，base 为当前已解码 GraphicProject。

```ts
const boardId = 'main';
const operation = {type:'move' as const, ids:['leaf'], dx:9, dy:-2};
const change: SceneChange = {base, boardId, operation,
  candidate:edit(scene(base, boardId, bounds), operation)};
// 撤销时 before 为此步之前的 GraphicProject
const undo: SceneChange = {base, boardId, operation:{type:'undo', revision:base.project.identity.revision},
  candidate:{...base, project:{...base.project,
    boards:before.project.boards, layers:before.project.layers}}};
```

以下为本地可信调用次序。参数 grants 是独立核准的完整 R03 目录，含当前、继任及需复原的历史版本。approved_policy 由独立审批方对完整 commit 核准后交付，保留现有权限与 epoch。二者都不属于请求。例中 allowed 是独立核准的精确范围。真实适配器须在提交前展示变化、等待批准，禁止照抄请求或预演结果生成授权。目录替换与审批沿用 R03 私有 API，宿主应串行维护完整目录，避免用旧副本覆盖新授权。

```rust
use kaiwu_contracts::v37::{Id, Result, Status};
use kaiwu_project::{Actor, GraphicGrant, Policy, SceneField, SceneWrite, Service};
use serde_json::{Value, json};

fn move_leaf(s: &Service, body: Value, grants: Vec<GraphicGrant>,
             approved_policy: Policy) -> Result<Value> {
    let id = "v34-defined-aurora";
    let actor = Actor::Workbench;
    let plan = s.preview_scene(actor, id, body.clone())?;
    let allowed = [SceneWrite {target:Id("leaf".into()), field:SceneField::Matrix}];
    if plan.writes() != allowed { return Err("DENIED"); }
    s.set_graphic_grants(id, grants)?;
    let key = s.stage_scene(actor, id, body, &allowed)?;
    if key != plan.payload_ref { return Err("RECHECK_REQUIRED"); }
    let proposal = json!({"projectId":id,"requestId":"p7","baseRev":7,
                           "action":"PROPOSE","payloadRef":key});
    let commit = json!({"projectId":id,"requestId":"c7","baseRev":7,
                        "action":"COMMIT","payloadRef":key,"approvalRef":"review7"});
    let p = s.command(actor, id, proposal)?;
    if p.status != Status::Ok { return Ok(json!(p)); }
    s.set_policy(approved_policy)?;
    let c = s.command(actor, id, commit)?;
    if c.status != Status::Ok { return Ok(json!(c)); }
    let doc = s.snapshot_value(actor, id)?;
    if doc["project"]["identity"]["revision"] != json!(c.revision) {
        return Err("STALE_BASE");
    }
    Ok(doc)
}
```

实际可运行的完整调用见 [scene.rs](../../../../rust/crates/kaiwu-project/tests/snapshots/scene.rs) 的 staged、exact_approval_revocation_and_stale_callbacks 和 c02_replay_and_reverse_across_reopen，目录构造见父测试的 grant。preview_scene 返回 ScenePlan，含私有 snapshot、payload_ref 和 writes()，仅供本地核准和比较。不得把私有原文、目录或授权返回客户端。stage_scene 在锁内重算并校验后暂存，返回 Hash。PROPOSE、COMMIT 共用这个 Hash，分别使用全新且稳定的请求号。撤销走同一流程，使用最新基础修订、被撤销动作的字段集和新审批。失败检查 Err 与 Reply.status/code 两条路径，拒绝 onCommit。成功后 GET snapshot，用 v37.decode('GraphicProject', raw, scope) 规范字段顺序并核回执修订，再更新 doc 和 resolve，避免 C02 的 JSON.stringify 因键序不同清掉历史。

- 允许字段为无重复的精确集合。move 仅所选层 matrix 的平移部分，raise/lower 仅相邻两层 order，lock 仅一层 locked。group 需画板 layerIds、所选相邻层 parentId 和新层 group，所有目标含新 ID 都须在 Access.targets 内。groupPayloadRef 固定为 UTF-8 空对象 {} 的 SHA-256 44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a。服务自行提供字节。
- 当前 R03 workbench_graphic_fixture 只授权 leaf 目标和修订 7，分组前需控制面独立核准动态 ID 和画板。每个 actor 每修订一份有效 GraphicGrant。MCP 可在独立授权后 PROPOSE，不能签收。撤销按成功提交倒序配对，跳过失败、错题和已撤销步骤，跨知识升级停止。核对历史授权后复制旧场景及载荷，生成新修订、新 Pin 和父链。业务字段、载荷替换、时间线或绑定变更不属于 C02 Edit，均拒绝。
- STALE_BASE 表示旧基础、改标修订的旧候选或无可用撤销。LOCKED_TARGET 表示操作触及锁层、锁定 EU、锁祖先或受保护的后代。DENIED 包括夹带差异、越权字段、缺授权、假审批。INVALID_WIRE 包括自报授权或未知字段，DANGLING_REF 表示目标不在该板，INVALID_TRANSFORM 包括奇异反算或无位移。缺提案或证据为 NEED_EVIDENCE，摘要或有效期失配为 RECHECK_REQUIRED，索引不符为 CORRUPT_INDEX，同号异体为 ID_REUSE。STORE_IO 后可重开并原号重试。其他 C01/R03 校验码原样传出。

## 复验与证据

仓根 PowerShell，Node 24.20.0，Python 3.13.15，无监听端口。独立临时根内的测试副本注入进程退出点，产品代码不含退出开关。

```powershell
$env:CARGO_BUILD_JOBS='2'
$env:CARGO_TARGET_DIR=Join-Path $env:ORCA_CHAT_SCRATCH_DIR 'cargo-target'
$env:TEMP=Join-Path $env:ORCA_CHAT_SCRATCH_DIR 'C04'
$env:TMP=$env:TEMP
[void][IO.Directory]::CreateDirectory($env:TEMP)
$env:R03_UI_ROOT=Join-Path $env:TEMP ([guid]::NewGuid().ToString())
cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-project --tests -- --nocapture --test-threads=1
cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-project --test snapshots workbench_graphic_fixture -- --ignored --exact
python tests/v37/C04/crash.py
```

基点仅加 reject_untrusted_scope 和测试模块声明，首条 cargo 命令改用 --test snapshots scene::，冷编译退出 1，E0599 no method named `preview_scene` found for struct `Service`，无 Cargo 总用时。修订后三条均退出 0。第一条 16 过，含 C04 七项、R03 八项和原错题一项。第二条单跑被忽略的建库夹具 1 过。第三条 1 过，故障副本首次冷编译 39.50 秒，最终副本编译 16.52 秒。

1. [diff.jsonl](diff.jsonl) 取第一条输出的 C04 diff 行。Node [调用实际 C02 引擎](../../../../tests/v37/C04/changes.mjs)，每次用重开值产生下一候选。旋转缩放父层下进行 7 次编辑和 7 次撤销。修订 7→21，28 条事件，回到初始画板、图层和载荷。受保护层和父层逐次全值相等。锁层摘要含矩阵、资产引用、顺序和载荷摘要。负例覆盖提案后撤权、旧回调、锁祖先与锁后代、锁邻层、改绑定、业务值、资产、换字节后重算外层校验和及伪造撤销。
2. 单独的双层移动测试修订 7→8，payloadRef 为 a96b24fc2a9d9207a495943a2c865bc24eaa8f995fe3f8db2a7506e4e46d1b84，迟到提案回执 STALE_BASE，修订仍为 8。Windows 以文件共享模式阻止替换，实得 STORE_IO，state 前后逐字节相同，SHA-256 fd0846d7390aedad662de225120b3935b40cebcfb8a384f4e59bd105e49744f1，重开 7，重试 8。
3. [中断演示](../../../../tests/v37/C04/crash.rs) 的两次子进程退出结果如下。替换前孤立文件未被采纳。两次同号重试均只有两条成功事件。

```text
C04 before exit=73 revision=7 events=1 outbox=1 orphan=1 snapshot=72476b6f0a8c163cf1ac632c9a2dbebd8fc8c47050a672aea210330ad6024a6d retry=8
C04 after exit=74 revision=8 events=2 outbox=2 orphan=0 snapshot=c8103eb280cb024a717ad9d70963bc0580331e9af97eb00391e48dee61118b1e retry=8
```

V06、GD03 只有项目服务和引擎层证据。未接正式 App 和全局候选路由，未跑真实浏览器与 MCP 传输竞争、改日期流程、生产审批、跨板品牌迁移、锁区像素差异图或人工视觉签收，无回滚录像。合成数据、测试时钟及本地文件故障不能证明生产授权或整机掉电恢复。
