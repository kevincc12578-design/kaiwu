# SPEC_AGENT_01 · Rust 核心契约、Canonical JSON、Ed25519 Trust Root 与语义审计（`rs1-01-contracts-crypto`）

## 1. 任务唯一目标
在 `rust/crates/kaiwu-contracts` 中实现 100% 与现有 TypeScript `@kaiwu/core-contracts` 字节级兼容的 Rust 核心契约库，并通过全仓 **32 份真实 `contract.json` 解析 + 32/32 语义健康分 100/100 + 32 份真实 `witness.json`（含顶层与 `.react` 共 64 份 Ed25519 签名）真实离线验签测试**。

## 2. 文件边界
- **必读上下文（只读参考源）**：
  - `docs/specs/changes/v36-rust-foundation/SPEC_00_MASTER_CONTRACT.md`
  - `rust/Cargo.toml`、`rust/crates/kaiwu-contracts/Cargo.toml`
  - `packages/core-contracts/src/protocol.ts`
  - `packages/core-contracts/src/hash.ts`
  - `packages/core-contracts/src/signing.ts`、`node-signing.ts`、`crypto-node.ts`、`signature-verification.ts`
  - `packages/core-contracts/src/eu-level.ts`、`semantics.ts`、`epistemic.ts`
  - `packages/core-contracts/src/contract.ts`、`witness.ts`、`witness-core.ts`、`policy.ts`、`registry.ts`
  - `packages/core-contracts/policies/kaiwu-policies.json`
  - `packages/kernel/src/operators/verify-witness.ts`（重点看 L44-L97、L187-L191 的 `witnessCore` 载荷构造与签名校验公式）
- **独占白名单（仅允许创建/修改）**：
  - `rust/crates/kaiwu-contracts/src/**`
  - `rust/crates/kaiwu-contracts/tests/**`
- **严禁触碰黑名单**：
  - `rust/Cargo.toml`、`rust/crates/kaiwu-contracts/Cargo.toml`（依赖已在 Wave 0 冻结）
  - `rust/crates/kaiwu-fonts/**`、`rust/crates/kaiwu-preview/**`
  - `packages/**`、`apps/**`、`scripts/**`、`tests/**`

## 3. 现状与精确代码锚点
- `rust/crates/kaiwu-contracts/Cargo.toml` 已锁定依赖：`base64 0.22.1`、`chrono 0.4.45`、`ed25519-dalek 3.0.0 (features = ["pkcs8", "pem"])`、`getrandom 0.3.4`、`hex 0.4.3`、`regex 1.13.2`、`ryu 1.0.23`、`serde 1.0.229`、`serde_json 1.0.154`、`sha2 0.10.9`、`thiserror 2.0.21`。
- `ed25519-dalek 3.0.0` 真实已核实 API：
  - `use ed25519_dalek::{Signature, Signer, SigningKey, Verifier, VerifyingKey};`
  - `use ed25519_dalek::pkcs8::{DecodePrivateKey, DecodePublicKey, EncodePrivateKey, EncodePublicKey};`
  - `use ed25519_dalek::pkcs8::spki::der::pem::LineEnding;`
  - 生成随机密钥使用 `let mut seed = [0u8; 32]; getrandom::fill(&mut seed)?; SigningKey::from_bytes(&seed)`（禁止依赖 `rand`）。
- 现有 32 份模板位于仓库相对路径 `apps/workbench/templates/v34/*/contract.json` 与 `witness.json`；本机 Trust Root 位于 `~/.kaiwu-trust-root/v36/verifier-public.pem`。

## 4. 精确接口与数据契约（零省略）
在 `rust/crates/kaiwu-contracts/src/` 中模块化实现并从 `lib.rs` 统一 `pub use`：

1. **`protocol.rs`**：
   - 常量：`KAIWU_VERSION = "3.6.0-phase3"`、`KAIWU_PROTOCOL_VERSION = "kaiwu-3.6"`、`DEFAULT_CONTROL_PORT = 4360`、`DEFAULT_PREVIEW_PORT = 4361`、`SESSION_HEADER_NAME = "x-kaiwu-session"`。
   - 统一响应结构：`ApiSuccess<T> { ok: bool, data: T }`、`ApiErrorBody { code: String, message: String, #[serde(skip_serializing_if = "Option::is_none")] details: Option<serde_json::Value> }`、`ApiFailure { ok: bool, error: ApiErrorBody }`。
   - `PROJECT_ID_REGEX` 校验函数 `pub fn is_valid_project_id(id: &str) -> bool`（`^[a-z0-9][a-z0-9_-]{1,63}$`）。

2. **`hash.rs`**：
   - `pub fn sha256_hex(bytes: &[u8]) -> String`（64 位小写 hex）。
   - `pub fn canonical_json(value: &serde_json::Value) -> String`：
     - 严格对齐 `packages/core-contracts/src/hash.ts`：
       - 对象键按 **UTF-16 code unit 序**排序（`a.encode_utf16().cmp(b.encode_utf16())`）；
       - 数组与嵌套对象递归无空格；
       - 数字序列化遵循 ECMAScript `Number::toString`（`-0.0` 输出 `"0"`，整值 `f64` 在 `|x| < 1e21` 且 `x.fract() == 0.0` 时无 `.0` 尾缀，其余用 `ryu` 并保证与 V8 `JSON.stringify` 匹配科学计数边界 `1e-6 .. 1e21`）；
   - `pub fn hash_canonical<T: serde::Serialize>(value: &T) -> Result<String, ContractError>` -> `"sha256:<64hex>"`。
   - `pub fn hash_canonical_value(value: &serde_json::Value) -> String`。

3. **`signing.rs`**：
   - `AttestationSignature { key_id: String, algorithm: String, payload_hash: String, signature: String, signed_at: String }`（`#[serde(rename_all = "camelCase")]`）。
   - `TrustRootMaterial { dir: PathBuf, key_id: String, public_key_pem: String, private_key_pem: Option<String> }`。
   - `pub fn resolve_trust_root_dir(override_dir: Option<&Path>) -> PathBuf`（遵循 `override_dir` > `KAIWU_TRUST_ROOT_DIR` > `<USERPROFILE|HOME>/.kaiwu-trust-root/v36`）。
   - `pub fn compute_key_id(public_key_pem: &str) -> String`（`sha256_hex(public_key_pem.as_bytes())[..16]`）。
   - `pub fn load_or_create_trust_root(override_dir: Option<&Path>) -> Result<TrustRootMaterial, ContractError>`（读取既有 PEM；若均不存在则原子生成新密钥对并以 LF PEM 写盘，已存在公钥但缺私钥时报错不覆盖）。
   - `pub fn load_public_trust_root(override_dir: Option<&Path>) -> Result<TrustRootMaterial, ContractError>`（只读公钥，供离线验签）。
   - `pub fn sign_payload_value(payload: &serde_json::Value, trust_root: &TrustRootMaterial, signed_at: &str) -> Result<AttestationSignature, ContractError>`：计算 `payload_hash = hash_canonical_value(payload)`，对 **`payload_hash.as_bytes()`（71 字节）** Ed25519 签名，无填充 `BASE64_URL_SAFE_NO_PAD` 编码。
   - `pub fn verify_payload_signature(payload: &serde_json::Value, attestation: &AttestationSignature, public_key_pem: &str) -> Result<(), ContractError>`：
     - 校验 `attestation.algorithm == "Ed25519"`；
     - 校验 `attestation.key_id == compute_key_id(public_key_pem)`；
     - 校验 `attestation.payload_hash == hash_canonical_value(payload)`；
     - 严格校验 `BASE64_URL_SAFE_NO_PAD` 解码为 64 字节且重编码逐字相等；
     - 用 `VerifyingKey::from_public_key_pem(public_key_pem)` 对 `attestation.payload_hash.as_bytes()` 真实验签！

4. **`contract.rs`、`witness.rs`、`registry.rs`、`policy.rs`**：
   - 定义与 TypeScript Schema 100% 键名对齐（`#[serde(rename_all = "camelCase")]`）的强类型 Rust 结构体，**对未知/扩展字段保留透明兼容性（反序列化再序列化不得丢失字段导致 canonical hash 漂移！）**：
     - 重要工程提示：`EUContractGraph`、`RuntimeObservation`、`ScopedProofWitness` 与 `WitnessBundle` 的部分节点（如 `atoms.value`、`observation` 的扩展探针字段、`witness.json` 顶层的 `react` 子证物）在跨版本或不同探针组合下有可选字段！结构体中的可选字段必须正确使用 `#[serde(default, skip_serializing_if = "Option::is_none")]`（对 TS 中存在 `null` 的字段如 `parentId: Option<String>`、`templateSlot: Option<String>`、`evidenceRef: Option<String>`、`cssVar: Option<String>`、`unit: Option<String>`、`confirmedAt: Option<String>`、`scroll: Option<...>`、`webgl: Option<...>`、`observationHash: Option<String>`、`reusedObservationFromRev: Option<String>`、`parentObservationHash: Option<String>`、`collectorAttestation: Option<...>`、`witnessAttestation: Option<...>`、`visualReview: Option<...>` **不得**跳过 `null` 序列化，必须忠实保留 `null` 以保证 `canonical_json` 与原 JSON 字节级一致！）。
     - 同时提供直接基于原始 `serde_json::Value` 的哈希与验签助手：
       - `pub fn compute_visual_contract_hash_value(contract_val: &serde_json::Value) -> Result<String, ContractError>`
       - `pub fn compute_observation_core_hash_value(obs_val: &serde_json::Value) -> Result<String, ContractError>`
       - `pub fn verify_collector_attestation_value(obs_val: &serde_json::Value, visual_contract_hash: &str, artifact_hash: &str, public_key_pem: &str) -> Result<(), ContractError>`
       - `pub fn verify_witness_bundle_offline_value(bundle_val: &serde_json::Value, public_key_pem: &str) -> Result<OfflineBundleVerifySummary, ContractError>`（同时支持校验顶层主证物与可选 `.react` 第二份证物！）
   - 完整实现 `EUContractGraph::validate(&self) -> Result<(), Vec<String>>`（复现 `contract.ts:L207-L250` 全部图不变量：root 存在且 `parentId == None`、L0-L5 层级、`childrenIds.len() <= 7`、FSM 禁用 `DRIVES_SCROLL_PROGRESS`、`node.atomRefs <-> atom.usedBy` 双向一致、边起止存在、`3.6.0 + flagshipSemantics` 槽位 `rendered == true`）。
   - `policy.rs`：解析 `packages/core-contracts/policies/kaiwu-policies.json`（并内嵌默认 JSON 或从仓库读取），实现 `compute_rule_set_rev(rule_ids: &[&str], policy: &KaiwuPolicy) -> Result<String, ContractError>`（对齐 `policy.ts:L75-L77`）。
   - `registry.rs`：定义 `ComponentManifest`、`ArtDirectionRecipe`、`TemplateManifest`、`TemplateManifestEntry`、`RegistryCatalogSnapshot`（对齐 `SPEC_00` §3.4）。

5. **`eu_level.rs` 与 `semantics.rs`**：
   - `pub fn find_eu_level_violations(contract: &EUContractGraph) -> Vec<EuLevelViolation>`（100% 复现 `eu-level.ts:L22-L69` 3 步检查）。
   - `pub fn find_raw_eu_display_name_violations(contract: &EUContractGraph) -> Vec<RawEuNameViolation>`（空/空白名或 `\beu_L\d+_[a-zA-Z0-9_]+`）。
   - `pub fn audit_contract_semantics(contract: &EUContractGraph, strict: bool) -> SemanticAuditResult`（100% 复现 `semantics.ts:L134-L190` 全部 8 桶检查、`Math.round(100 * passed / 8)` 计分规则、`level_violations` 封顶 99 与 `ok` 判定）。
   - `pub const FORBIDDEN_DEFENSIVE_MICROCOPY: &[&str]`（100% 复制 `packages/core-contracts/src/epistemic.ts:L3-L16` 的 12 条中文禁用词，供 Wave 2 规则引擎直接引用）。

- **契约冲突熔断条款**：若 `ed25519-dalek 3.0.0` 或任何缓存 crate API 与本 Spec 描述存在差异，禁止硬编假实现或降级验签，立刻通过 `orca orchestration ask` 向 Master 汇报精确报错并等待裁决。

## 5. 逐步施工步骤
1. 通读 `packages/core-contracts/src/**` 与 `packages/kernel/src/operators/verify-witness.ts` 中哈希/验签精确代码。
2. 先实现 `protocol.rs`、`hash.rs`、`signing.rs`，写单元测试确保对浮点、UTF-16 排序、Ed25519 71 字节消息签名与本机 `~/.kaiwu-trust-root/v36/verifier-public.pem` 的 `keyId`（`80da72038b31e779`）100% 精确匹配。
3. 实现 `contract.rs`、`witness.rs`、`registry.rs`、`policy.rs`、`eu_level.rs`、`semantics.rs` 及 `lib.rs` 导出。
4. 编写集成测试 `rust/crates/kaiwu-contracts/tests/real_repo_32_templates.rs`：
   - 读取 `apps/workbench/templates/v34/manifest.json`（确认 32 条）；
   - 逐一反序列化全部 32 份 `contract.json`，验证 `validate()` 全绿、`find_eu_level_violations` 为 0、`find_raw_eu_display_name_violations` 为 0、`audit_contract_semantics(strict=true)` 全部 `ok == true && score == 100`；
   - 逐一读取全部 32 份 `witness.json`，使用真实公钥 `~/.kaiwu-trust-root/v36/verifier-public.pem`（若测试环境无该目录则显式失败报错，绝不静默跳过！）对 **32 份主证物 + 32 份 `.react` 证物 = 共 64 份 Ed25519 证物** 逐一执行真实验签（校验 `visualContractHash`、`observationHash`、`collectorAttestation`、`witnessId`、`witnessAttestation`、`ruleSetRev`、`keyId`），全部 64/64 PASS；
   - 增加篡改负测试（改 1 字符 `title`/`nodes`/`signature`/`artifactHash`）证明验签必然拒绝！

## 6. 边界条件与严禁事项（Don'ts）
- 严禁修改 `rust/Cargo.toml` 或任何 TS 文件。
- 严禁在测试中静默跳过缺失的 Trust Root 或用 mock 签名替代真实 32 套 `witness.json` 验签。
- 严禁跑重型全仓回归、启动常驻服务或占用端口。
- 所有 Cargo 命令必须设置仓级共享缓存：
  ```powershell
  $env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"
  $env:CARGO_BUILD_JOBS = "4"
  ```

## 7. 轻量自检指令（≤ 60 秒）
```powershell
$env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"
$env:CARGO_BUILD_JOBS = "4"
cargo test --manifest-path rust/Cargo.toml -p kaiwu-contracts
```
必须真实退出码 `0`，且测试输出明确显示 32/32 语义 100/100 与 64/64 真实 Ed25519 证物离线验签通过 + 篡改负测试通过。

## 8. 极简完工回执格式
将所有白名单改动干净 `git commit` 到当前子分支，发送 `worker_done`（3~6 行中文摘要：提交 SHA、变更文件数、单测通过数与 64/64 真实证物验签结果）。
