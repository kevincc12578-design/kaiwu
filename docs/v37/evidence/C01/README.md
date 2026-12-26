# C01 平面工程契约与 V06 读取证据

基点 `222b7834d688347ad0c22220d13540b0eb877374`。本次仅验证契约读取、授权重查与重开。双端 37 例一致，3 例按摘要重开，34 例按错误码拒绝。另读 v34 清单对应的 31 份旧工程，Rust 和 TS 校验并重算的摘要都等于原 JSON 的 canonical hash。逐项记录见 [results.json](results.json)。

## 分派与注册

沿现有 `kaiwu_contracts::v37` 和 `import { v37 } from '@kaiwu/core-contracts'` 导出，无新依赖和公共模块注册。Rust 的 `v37/mod.rs` 定义字段及枚举，`node scripts/v37/contracts/rust.mjs --generate` 生成只读 TS 绑定，普通测试检查未漂移。

按已保存的记录种类选读取器，失败即拒绝。v3.6 继续使用 EUContractGraph，R01 的 Project、K02 与 B04 记录继续走各自入口。保留旧图四分支、六域及旧签名输入。平面规则注册在独立的 v37 记录上，避免将旧网页渲染策略套在画板上。

| 用途 | Rust | TS |
| --- | --- | --- |
| 结构、引用、作用域校验 | `decode::<GraphicProject>(raw, &scope)` | `v37.decode('GraphicProject', raw, scope)` |
| B04 首稿重开 | `GraphicProject::reopen_brief(raw, original, &catalog, &bindings, &scope)` | `v37.reopenGraphicBrief(raw, original, catalog, bindings, scope)` |

`GraphicProject { ruleDomain: "graphic", project: Project, bindings: FieldBinding[] }` 包含冻结的 `project.branch = "GRAPHIC_DESIGN"` 和 `project.identity.schemaVersion = "3.7.0"`。内层 Project 不增加字段。首次接线约定如下。

- **R03** 从独立快照取项目号、修订、EU、授权、B04 原请求 JSON 字符串 original、BriefCatalog 和有序 FieldBinding 列表。首稿入口重建 B04，逐项核对身份、pinHash、assets、sources、findings、unresolved、字段归属和绑定。catalog.assets 应为首稿的完整有序素材表。仅有结构解码不能证明来源。快照还需独立核对完整 GraphicProject 摘要、EU 摘要和 payloadRef 对应字节。pinHash 是无前缀的 64 位小写值，文档 hashCanonical 带 sha256 前缀。后续修订需按实际版本取得新授权和快照。
- **R02 接线边界** 当前 Service::provision(project, eu, policy) 及 snapshot 只处理内层 Project。接入方需在同一事务保留外层域、绑定和独立凭据，不能仅保存内层再猜测绑定。Access::allows 目前不提供 KnowledgePin、KnowledgeUse，R03 需组合已授权的 K02 解析器，缺权保持 DENIED。未新增写入口。
- **C02** Board.layerIds 列全板成员，父子用 Layer.parentId，根为 null，同板同父按 order 排序，重复位置拒绝。层编号与 EU 编号互斥，防止 Track.target 歧义。矩阵和层序变化不改 EU 层级。
- **C03** 文字层用 kind=text 及 payloadRef 定位排版内容。businessRefs 存 Finding.id，Finding.target 指 FieldBinding.id 即 B04 BusinessField.id。绑定的 objectId 对应业务对象，euId 必须与图层所属 EU 一致。unresolved 存待确认字段 ID，冲突不能自行消失。原 R01 样例的 unresolved 是发现编号，继续按 R01 读取，导入新格式须凭原目录解析字段。
- **C04** 以 Layer.id 寻址，按业务绑定反查跨板同字段图层，提交前重验授权、锁区、基础修订及 successor。结构校验允许合法移动和换组，不提供写权限。反例见 [cases.json](../../../../tests/v37/C01/cases.json)。

## 复验

基点先执行 `node --import tsx tests/v37/C01/red.ts` 退出 1，合法平面记录在 v37/index.ts:16 报 `WireError: INVALID_WIRE`。修复后入口同时验证正确记录及错绑拒绝。首次离线 cargo 冷编译 27.68 秒。以下在仓根运行，均退出 0。使用锁定离线依赖，不开启端口。

```powershell
$env:CARGO_BUILD_JOBS='2'
$env:CARGO_TARGET_DIR=Join-Path $env:ORCA_CHAT_SCRATCH_DIR 'cargo-target'
$env:TEMP=$env:ORCA_CHAT_SCRATCH_DIR
$env:TMP=$env:TEMP
node --import tsx tests/v37/C01/verify.ts
pnpm --filter @kaiwu/core-contracts typecheck
node scripts/v37/contracts/verify.mjs
node --import tsx tests/v37/K02/verify.ts
python tests/v37/B04/run.py
```

C01 入口执行 `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-contracts --lib c01_graphic_project` 命中 1 项，在输出的隔离目录生成 fixture.json（doc、original、catalog、results、legacy）及 3 个实写重读 JSON。TS 用同一输入独立重建、比对 Rust 结果和冻结记录。相邻复验命中 Rust v37 单测 7 项，R01 73 例、K02 54 例、B04 46 例（含 6 次重开及 1 项 Rust 开发媒体测试），均与各自原证据一致。

样本复用 v34-defined-aurora 的 24 个 EU，原图摘要保持不变。两板各 10 级组、1 层文字和 89 条路径，最内组有 90 个直接子层。180 个非组层共享同一条日期观察，追溯到 event.date、event 和 eu_L2_df_brand。05.28 与 05.29 产生冲突，保持待确认。移动文字、换组各生成不同文档摘要。该样本使用合成目录、授权和占位载荷摘要，仅用于契约测试。

V06 仅覆盖旧新读取隔离、过期修订拒绝及文件重开。工作台与 MCP 并发、写盘中断恢复、回调、分组撤销及录像待集成实测。未验真实排版、载荷字节、视觉质量、生产签名或发布。
