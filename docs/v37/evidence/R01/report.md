# R01 分层契约自检

基于 992ab12ad456adec6811ee5b4c3b31df81796a1f。Rust 的 4 项定向测试通过，TS 和 Rust 同跑 [73 例](../../../../tests/v37/R01/cases.json)，7 例接受并重开，66 例拒绝。[逐例结果](results.json) 保存两端一致的 canonical 摘要或错误码。范围为契约层，AR01 整体验收待联调。

## 重现

在仓根执行。依赖准备使用 `pnpm install --offline --frozen-lockfile --ignore-scripts --filter @kaiwu/core-contracts --filter .`，退出 0。未修改锁文件。

| 命令 | 退出码 | 观察 |
| --- | --- | --- |
| `pnpm exec tsx tests/v37/R01/red.ts` | 1，预期红灯 | 原模板加 approvalRef 后旧解析器返回 true，断言报 legacy parser alone cannot enforce strict studio fields。保留此旧行为，studio 对应 legacy-approval 返回 INVALID_WIRE |
| `node scripts/v37/contracts/rust.mjs --generate` | 0 | 从 Rust 字段、类型及枚举导出 generated.ts。只有显式再生成时使用 |
| `node scripts/v37/contracts/verify.mjs` | 0 | 检查生成漂移、修订递增、旧树错层和孤儿、共享夹具。TS 额外检查对子对象的写入失败。比较双端结果后再对照已存 results.json |
| `pnpm --filter @kaiwu/core-contracts typecheck` | 0 | 包内 TS 类型检查 |
| `cargo tree --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-contracts --depth 1 --prefix none` | 0 | 直接依赖如下 |

首次预热冷编译 28.05 秒，0 个用例，未计入通过数。最终定向复跑编译 10.22 秒，Rust 测试 0.05 秒。verify 调用 `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-contracts --lib v37 -- --nocapture` 和 `node --import tsx tests/v37/R01/verify.ts`。共用声明尚未接入时，脚本将本工作区 Rust 源码、清单、锁和 policies 复制到独立临时目录，仅在那里追加模块声明，测试后移除副本。接入后自动直接测试工作区。未接入时单跑根 cargo 命令不能命中新模块。

## 清单及依赖

| 所属 | 值与约束 |
| --- | --- |
| 兼容 | 旧 EUContractGraph 继续走原入口。studio 借助独立的已解析 EU 树检查 L0–L5、双向链接和可达性，横向边不参与父子遍历 |
| 身份与证据 | Identity、Asset、Source、Finding。版本 3.7.0、修订、范围、来源及按用途授权 |
| 文档 | Project、Board、Layer、Timeline、Fps、Track、Key、Marker。画板成员一致、同板无环父链、引用、坐标和时间边界 |
| 请求和结果 | Command、Operation、Draft、Reply、Job、Proof、Check。动作白名单、写集、锁区、证据和审批。原 FAIL、UNKNOWN、FAILED 和 REJECTED 均在重开夹具中保留 |

```text
kaiwu-contracts::v37 → crate::EUContractGraph + canonical_json + parse_canonical_json
                     → serde + serde_json + chrono + std
kaiwu-contracts (整包) → base64 chrono ed25519-dalek getrandom hex regex ryu serde serde_json sha2 thiserror
v37::records! + choices! → Rust 生成测试 → generated.ts
TS v37/index → generated → rules + values → 原 contract.ts + zod
两端测试 → cases.json + v34-defined-aurora/contract.json
```

旧图取自 apps/workbench/templates/v34/v34-defined-aurora/contract.json。修订 v36-0001，双端验证原始 JSON 摘要 `sha256:f6f9951054b9a80f085bf6a847794fea9dd515e75428282d320ff848c68ff2e3`。与 cc1f648 比对该图、Rust contract.rs、TS contract.ts 和 protocol.ts，git diff --exit-code 退出 0。新 wire 的 Hash 字段只收 64 位小写十六进制，复核文档摘要保留原 canonical 前缀。3.7 文档与授权清单是合成数据，未迁移或改签原件。

## 管控接线

- 在 rust/crates/kaiwu-contracts/src/lib.rs 添加 `pub mod v37;`。调用 `kaiwu_contracts::v37::decode::<Project>(raw, &scope)` 或 `decode::<Command>`。结果为 `Result<T, &'static str>`。反序列化本身没有授权语义。对校验过的前后 Identity 再用 `successor(&previous, &next)` 检查同项目且递增。
- 在 packages/core-contracts/src/index.ts 添加 `export * as v37 from './v37/index.js';`。调用 `v37.decode('Project', raw, scope)`，得到深只读值，拒绝抛出 WireError，读取 code。两端均无新增依赖。只在显式 studio 分派下使用，旧入口不回退重试新格式。
- Rust Scope 取 project_id、revision、eu 和 `authorize: &dyn Fn(Purpose, &str) -> bool`，TS 对应用 projectId、revision、eu 和 authorize。由上游按项目、修订、当前身份、操作和载荷独立构造，重开历史时使用相应历史修订。Origin、License、Permission、Decision、Evidence、Approval、Review 分开。模型不可取得人工授权。服务端须绑定真实证据、主体和请求，不能信任客户端清单。
- 本单把 businessRefs 解析到 findings，轨道 target 接受图层或 EU，COMMIT 与 REQUEST_EXPORT 需有效 approvalRef，PASS 需有授权证据。允许重开含失败项的 Proof。读取通过不授予发布权限。后续知识条目与固定版本、错题事件及平面编辑行为由相应卡片处理。

## 待联调

本次未改共用出口、路由、存储和生产信任根。尚未验证 AR01 的真实工作台直写拦截、校验器反向调用、模型自动确认、HTTP/MCP 同号重试与换载荷冲突、进程退出后的事务恢复。需 R02、R04 接线及故障注入。无真实审批、第三方能力或视觉签收结论。
