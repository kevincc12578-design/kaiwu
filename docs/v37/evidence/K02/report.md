# K02 · 知识条目与项目读取权限

基点 `22323e35c40906a891c674ca1315cc928ae04ede`。I16 与总契约第 4 节的离线契约层检查通过。KB02 仍待分流、检索和工作台联调。使用合成记录、授权表、固定摘要与 R01 旧图，无真实客户、信任根、付费请求或端口。

## KB02 读取轨迹

[输入与授权表](../../../../tests/v37/K02/cases.json) 中项目 A 临时偏红，项目 B 品牌偏蓝，分别使用相反的正反样本。两端对同一输入独立重开。[逐例结果](results.json) 记录重开摘要或错误码。

| 输入 | 项目 A | 项目 B |
| --- | --- | --- |
| a，个人提示 | read-a 通过 | project-b-reads-a 返回 DENIED，即使回调全放行也拒绝 |
| b，条件规则 | project-a-reads-b 返回 DENIED | read-b 通过 |
| shared，明确共享的组织规则 | read-shared 通过 | project-b-reads-shared 通过，摘要相同 |
| p 和 u，A 修订 7 的固定记录与引用 | read-p、read-u 通过 | 相同修订仍拒绝 pin-same-revision-foreign、use-foreign |

伪造受众、版本、对象、用途、撤回号、清空 uses 或缺独立授权均为 DENIED。测试的 allowAll 仅用于隔离字段约束及验证受众硬拒绝。授权表来自未修改的 docs，patch 只改请求。

## 字段字典与本次解释

沿用 R01 的 Id、Nat、Hash、Time，问号表示可省略且不收 null。未知键拒绝。

| 记录 | 字段 | 语义 |
| --- | --- | --- |
| KnowledgeClaim | id、version、domain、owner | 条目 ID、版本 Nat、领域 ID、验证责任人 ID |
| | scope、audience | 适用域权限 ID、获准项目 ID 数组。按项目显式列举，空列表无人可读 |
| | validFrom、validTo? | UTC 起点与可选终点，左闭右开，终点严格大于起点 |
| | kind、when、assertion、exceptions | HINT 提示、CONDITIONAL 条件规则、REFUTES 反例。条件摘要、单个断言摘要、去重例外摘要列表 |
| | sourceRefs、positiveRefs、negativeRefs | 来源 ID 至少一条，正反样本 ID 分列、互斥，发布时两列均需有样本 |
| | status、reviewedBy?、reviewRef? | CANDIDATE、UNDER_REVIEW、PUBLISHED、REVOKED。独立复核人及凭据成对，发布必需，责任人不能自审 |
| | supersedes?、revokedAt? | 被替代条目 ID、撤回 UTC 时间，仅撤回状态有且必有时间 |
| KnowledgeUse | claimId、version、objectId、mode | 条目 ID、版本 Nat、对象 ID、HINT 或 PREMISE。每个 Pin 内同一条目和对象只保留一个版本及用途 |
| KnowledgePin | projectRev、epoch、parentPin? | 项目修订、撤回序号、可选父固定记录摘要 |
| | inputRoot、kbRoot、assetRoot | 输入、知识库、素材根摘要 |
| | ruleSetHash、engineHash、validatorHash、fontSetHash、compilerHash、manifestHash、uses | 规则集、引擎、验证器、字体集、编译器、清单摘要，以及 KnowledgeUse 数组 |

## 接线边界

已有出口。Rust 用 `kaiwu_contracts::v37::decode::<KnowledgeClaim>(raw, &scope)`，TS 用 `v37.decode('KnowledgeClaim', raw, scope)`，另外两个类型同理。Rust 的 records! 和 choices! 生成只读 TS 绑定，无新增依赖。单独 serde 解析不做授权。

项目服务从已鉴权身份、项目、修订和请求用途构造 Scope，未知授权一律拒绝。新增 Purpose 的 KnowledgeClaim、KnowledgeUse、KnowledgePin 各自取 **独立可信目录** 里已获准的 `hashCanonical([projectId, record])`，Rust 等价 `hash_canonical(&(project_id, record))`，保留 sha256: 前缀。不能根据来件即时授予摘要权限。Pin 没有 projectId 字段，因此必须核对整份 Pin 及每条 Use 的项目授权，不能只查修订号。另用 Permission、Origin、Evidence、Review 分别核对 scope、来源、正反样本和复核凭据。未经授权不得向客户端传记录或索引信息。

本单允许授权侧重开历史，包括候选和已撤回记录。读取不授予应用或发布权。摘要只约束单个引用，内容是否确为单一断言、证据真实性、真实授权目录与撤回状态需服务侧核验。检索时仍需检查当前时效、条件、例外、版本与用途，提示不可升级为强制前提。未测 K03 环境与冲突分流、K04 实际搜索、K05 界面、真实 HTTP/MCP、撤回联动或人工签收。

## 定向复现

仓根 PowerShell，使用新的隔离目录。缺依赖时先运行 `pnpm install --offline --frozen-lockfile --ignore-scripts --filter @kaiwu/core-contracts --filter .`，本次退出 0。

```powershell
$root = Join-Path $env:ORCA_CHAT_SCRATCH_DIR ([guid]::NewGuid().ToString())
New-Item -ItemType Directory $root | Out-Null
$env:TEMP = $root
$env:TMP = $root
$env:CARGO_TARGET_DIR = Join-Path $root 'cargo-target'
$env:CARGO_BUILD_JOBS = '2'
node --import tsx tests/v37/K02/verify.ts
pnpm --filter @kaiwu/core-contracts typecheck
```

- 基点运行 `node --import tsx tests/v37/K02/verify.ts` 的初始断言，现保留在 [red.ts](../../../../tests/v37/K02/red.ts)。退出 1，原文 `AssertionError [ERR_ASSERTION]: The input did not match the regular expression /DENIED/. Input: 'Error: INVALID_WIRE'`。基点不认识新记录。最终 verify.ts 导入同一断言通过。
- 生成命令 `node scripts/v37/contracts/rust.mjs --generate` 退出 0，首次冷编译 1m23s，生成阶段 4 项 R01 测试通过。
- 最终 verify.ts 退出 0，内部运行 `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-contracts --lib v37 -- --nocapture`，5 项通过，含 1 项 K02 共享用例。Rust 与 TS 比对 54 例，12 例通过重开，42 例拒绝，与落盘结果一致。包 typecheck 退出 0。
