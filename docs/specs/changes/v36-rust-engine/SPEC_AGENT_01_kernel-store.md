# SPEC_AGENT_01 · Rust 20 规则裁决内核、Patch/熔断算子与原子 RevisionStore（`rs2-01-kernel-store`）

## 1. 任务唯一目标
在 `rust/crates/kaiwu-kernel` 中 100% 移植开物 v3.6 全部 20 条规则裁决引擎、`standard_v36`/`flagship_strict_v36` 策略引擎、`lift`/`patch`/`admit`/`verify_witness`/`assumptions_manage`/`visual_review_signoff`、`PatchCircuitBreaker`、以及完全兼容 `.kaiwu-data` 磁盘结构的原子 `RevisionStore`（含目录原子锁与内容寻址 `.scoped-css`），并通过全仓 32 套真实 `witness.json` 的 Rust 内核复判与离线验签测试。

## 2. 文件边界
- **必读上下文（只读参考源）**：
  - `docs/specs/changes/v36-rust-engine/SPEC_00_MASTER_CONTRACT.md`
  - `rust/crates/kaiwu-contracts/src/**`（Wave 1 已冻结的契约类型、哈希与 Ed25519 API）
  - `packages/kernel/src/**`（重点：`model.ts`, `general-rules.ts`, `integrity.ts`, `node-store.ts`, `patch-circuit-breaker.ts`, `operators/{lift,patch,admit,verify-witness,falsify,locked-geometry}.ts`）
  - `packages/domains/domain-{uiux,web,3d,kit,visual}/src/index.ts`
  - `packages/core-contracts/policies/kaiwu-policies.json`
  - `packages/mcp-server/src/scoped-patch.ts`（了解 `kaiwu-workbench-scoped-css` evidence 绑定规范）
- **独占白名单**：`rust/crates/kaiwu-kernel/src/**`、`rust/crates/kaiwu-kernel/tests/**`
- **严禁触碰黑名单**：`rust/Cargo.toml`、`rust/Cargo.lock`、`rust/crates/kaiwu-contracts/**`、其他 crate、`packages/**`、`apps/**`。

## 3. 现状与精确代码锚点
- `rust/crates/kaiwu-kernel/Cargo.toml` 已冻结依赖：`kaiwu-contracts`, `chrono`, `hex`, `regex`, `serde`, `serde_json`, `sha2`, `thiserror`, `uuid` 及 dev 依赖 `tempfile`。
- 若当前子分支 HEAD 未包含 Wave 2.0 基线提交（`git status` / `rust/crates/kaiwu-kernel/Cargo.toml` 缺失），请先执行 `git merge --ff-only main` 对齐本地基线再施工。

## 4. 精确接口与模块设计（零省略）
在 `rust/crates/kaiwu-kernel/src/` 中拆分清晰子模块并在 `lib.rs` 统一导出：
1. **`error.rs`**：`KernelError { code: String, message: String, details: Option<Value> }`，覆盖 `SPEC_00` §2.1 全部结构化错误码。
2. **`rules/`（20 条规则全实现 + 策略阈值注入）**：
   - `general.rs`：`GN-01`..`GN-05`
   - `uiux.rs`：`UI-01`..`UI-04`（含 `FORBIDDEN_DEFENSIVE_MICROCOPY` 12 条中文禁词检查）
   - `web.rs`：`WB-01`, `WB-02`
   - `spatial3d.rs`：`S3D-01`..`S3D-04`（含与节点 `spatial.maxDrawCalls/maxTriangles` 取 min、`DOM_SYNCED_3D` 不存在时 `S3D-03` 判 `NOT_APPLICABLE`、`spatialBudgetsByTier` 动态覆盖）
   - `kit.rs`：`KT-01`, `KT-02`
   - `visual.rs`：`V-01`, `V-02`, `V-03`（按 `primaryBranch` 注入 `visualBudgetsByBranch`）
   - `registry.rs`：`all_rules()` 恰好返回 20 条规则、`active_rule_ids(&EUContractGraph)` 精确返回 12/14/18/20 条规则 ID、`compute_rule_set_rev`。
3. **`operators/`**：
   - `admit.rs`：`admit(AdmitInput) -> Result<ScopedProofWitness, KernelError>`：根据激活规则、策略、`RuntimeObservation`、`visual_review`、复用探针元数据计算全部 `RuleEvaluationResult`、派生 `engineering / visual / permissions / admission`、计算 `witnessId` 并用 `TrustRootMaterial` 签发 `witnessAttestation`（严格对齐 `packages/kernel/src/operators/admit.ts`）。
   - `verify_witness.rs`：`verify_witness_offline(VerifyWitnessInput) -> VerifyWitnessReport`：校验 `collectorAttestation` + `witnessAttestation` + `keyId` 一致性 + `visualContractHash` + `observationHash` + `ruleSetRev` + 重算全部规则与 `engineering/visual/permissions/admission` 确认无篡改、无权限抬升！
   - `lift.rs`：`lift_contract(manifest, draft_contract) -> Result<LiftOutput, KernelError>`：计算 coverage、activatedRuleIds、obligationsMissing 并规范化契约。
   - `patch.rs` + `circuit_breaker.rs`：`apply_patch(contract, change_input, breaker) -> Result<PatchOutput, KernelError>`：
     - 强制校验 `expectedBaseRevision`、`writeSet` 边界、`LOCKED` 节点保护、`opaqueArtifactRefs` 保护、禁止篡改 `assertions`（当 `actorRole == patch_agent`）、`stylePatches` 作用域合法性校验（仅允许瞄准 `[data-eu-id="..."]` 且不得修改 `LOCKED` 节点几何/定位红线、防 `!important` 逃逸）、计算 `scopedPatchDigest` 与 `SparseDeltaLedger`；
     - `PatchCircuitBreaker`（`max_rounds = 3`, `max_repeated_signature = 2`）追踪连续失败签名并按错误码熔断。
   - `assumptions.rs` & `visual_review.rs`：
     - `manage_assumptions(store, project_id, expected_revision, action, assumption_id, trust_root)`（支持 `confirm` / `confirm_all` / `reset` 并执行 Tier 0 重判刷新 `witness`）；
     - `signoff_visual_review(store, project_id, expected_revision, status, reviewer, notes, shots_checked, trust_root)`（校验已有 verified observation/witness、校验 `expected_revision` 与 scope 匹配、执行 Tier 0 零浏览器重判并签发新 `ScopedProofWitness`）。
4. **`store.rs`（`.kaiwu-data` 原子 `RevisionStore`）**：
   - 完全兼容 `packages/kernel/src/node-store.ts` 磁盘布局：
     - `<storeDir>/.scoped-css/<sha256>.css`（内容寻址写入，提供 `write_scoped_css` / `read_scoped_css`）；
     - `<storeDir>/<projectId>/.write-lock/`（临时目录 + `.owner` + atomic rename 拿锁，5s 超时报 `WRITE_LOCK_TIMEOUT`，30s 过期清理，Drop 自动释放锁）；
     - `<storeDir>/<projectId>/index.json`、`revisions/<sha256(rev)>.json`、`revisions/witness-<sha256(witnessHash)>.json`、`observations/obs-<sha256>.json`；
     - 所有 JSON 写入必须走“临时文件 + atomic rename”防半截写损坏。

- **契约冲突熔断条款**：若 `kaiwu-contracts` 中缺失某个 `kaiwu-kernel` 必需的字段访问器或导出，严禁擅自修改 `kaiwu-contracts`，立刻通过 `orca orchestration ask` 向 Master 汇报精确缺失项。

## 5. 逐步施工步骤
1. 通读 `packages/kernel/src/**` 与 5 个 `packages/domains/**`，核清每一条规则阈值和 `admit`/`verify-witness` 边角分支。
2. 先实现 `error.rs`、`rules/*` 与 `admit.rs`/`verify_witness.rs`，用真实仓库 32 份 `apps/workbench/templates/v34/*/witness.json` 跑通 Rust `verify_witness_offline` 全量复判（32/32 主证物 + 32/32 `.react` 证物 = 64/64 PASS，且对全部 32 套重跑 `admit` 生成的 `engineering`/`admission`/`passedRules` 与原证物 100% 一致！）。
3. 实现 `lift.rs`、`patch.rs`、`circuit_breaker.rs`、`store.rs`、`assumptions.rs`、`visual_review.rs`。
4. 编写单元与集成测试（覆盖 20 条规则正负用例、策略差异 `standard_v36` vs `flagship_strict_v36`、`LOCKED` 保护、`PatchCircuitBreaker` 熔断、`.write-lock` 并发/超时、Tier 0 `assumptions` 与 `visual_review` 零浏览器复判、`productionExport` 权限翻转闭环）。

## 6. 边界条件与严禁事项（Don'ts）
- 严禁修改黑名单内任何文件（尤其 `rust/Cargo.toml`、`kaiwu-contracts`、`packages/**`、`apps/**`）。
- 严禁使用 `todo!()` / `unimplemented!()` / 静默跳过测试。
- 共享缓存强制配置：`$env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"`, `$env:CARGO_BUILD_JOBS = "4"`。

## 7. 轻量自检指令（≤ 60 秒）
```powershell
$env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"
$env:CARGO_BUILD_JOBS = "4"
cargo test --manifest-path rust/Cargo.toml -p kaiwu-kernel
cargo clippy --manifest-path rust/Cargo.toml -p kaiwu-kernel --all-targets -- -D warnings
```
两条命令真实退出码均必须为 `0`。

## 8. 极简完工回执格式
白名单改动干净 `git commit` 后发送 `worker_done`（3~6 行中文摘要：提交 SHA、变更文件数、单测通过数、64/64 真实证物内核复判与 clippy 结论）。
