# SPEC_AGENT_01 — 内核可信底座、Ed25519 信任根验签与 Tier 0 重新裁决

- **Branch Name**: `w12-contracts-kernel`
- **Agent**: Codex (`gpt-6.2-sol`, `effort: max`)
- **Master Contract**: 必先通读 `docs/specs/changes/v36-wave1-2/SPEC_00_MASTER_CONTRACT.md`

---

## 1. 任务唯一目标

升级 `@kaiwu/core-contracts` 与 `@kaiwu/kernel`，一次性落盘 **Ed25519 信任根离线验签原语、外置分级策略 `kaiwu-policies.json`、`EUContractGraphSchema.superRefine` + `ReplayPlan`、两轴正交状态与只读派生 3 档 `permissions`、离线纯函数 `verifyWitness()`、`GN-03` 臆测升格封堵、`GN-05` 安全/AST 硬门禁、`patch.ts` 保护补漏，以及 `node-store.ts` 观测持久化 + Tier 0 审批 `<50ms` 重新裁决**。

---

## 2. 文件边界（严守 100% 互斥）

- **必读上下文（只读）**：
  - `docs/specs/changes/v36-wave1-2/SPEC_00_MASTER_CONTRACT.md`
  - `packages/core-contracts/src/{index,hash,epistemic,contract,witness,domain-pack,protocol}.ts`
  - `packages/kernel/src/{index,model,general-rules,integrity,node-store}.ts`
  - `packages/kernel/src/operators/{admit,patch,lens,falsify}.ts`
- **独占写白名单（仅允许创建/修改此范围内文件）**：
  - `packages/core-contracts/**`
  - `packages/kernel/**`
- **严禁触碰黑名单**：
  - `packages/domains/**`, `packages/verifier/**`, `packages/mcp-server/**`, `apps/**`, `scripts/**`, `tests/**`, 根目录 `package.json`, 以及任何历史只读旧仓（`D:\orca库\开物v3.5` 等）。

---

## 3. 现状与精确代码锚点

1. `packages/core-contracts/src/protocol.ts#L4-L8`：现为 `3.5.0-phase1` / `4350` / `4351`。
2. `packages/core-contracts/src/contract.ts#L116-L181`：`CausalEdgeSchema` 无 `replayPlan`；`EUContractGraphSchema` 硬锁 `'3.5.0'`、`projectId` 限制 `{1,47}`、无 `.superRefine(...)`。
3. `packages/core-contracts/src/witness.ts#L113-L185`：`RuntimeObservationSchema` 与 `ScopedProofWitnessSchema` 硬锁 `'3.5.0'`，缺 `observationHash`、`visualContractHash`、签名证明、两轴状态与 `permissions`。
4. `packages/kernel/src/operators/admit.ts#L28-L109`：L108 `witnessId = hashCanonical({ witness, observation })` 混算未持久化 `observation`，无法离线验签；无外置策略阈值覆盖；无两轴/权限派生。
5. `packages/kernel/src/general-rules.ts#L73-L174`：`GN-02` 仅查 `primaryBranch` 槽位；`GN-03` L159-L165 放任 `origin: 'inferred'|'hypothesis'` 且 `validation !== 'verified'` 在无 `AssumptionRecord` 时直接 `PASS`；缺 `GN-05` 消费 `astAudit.forbiddenPatternsFound` / `externalRequestsBlocked` / `consoleErrors`。
6. `packages/kernel/src/operators/patch.ts#L57-L156`：未保护 `SLOT_ONLY`；改写节点/Atom 后未降级 `epistemic.validation` 为 `'pending'`。
7. `packages/kernel/src/node-store.ts#L82-L120, L263-L292`：`.write-lock` 无过期清理；Windows `rename` 无重试；`updateAssumptionsAtomic` 清空 `witness` 导致确认假设反退 `BLOCKED`；缺不可变 `observation-<hash>.json` 存储与 `contentDigest` 元数据支持。
8. `packages/kernel/src/model.ts#L15-L21` & `packages/kernel/src/integrity.ts#L104-L105`：硬编码 `GENERAL_RULE_IDS`（4 条），需扩为 5 条含 `GN-05`。

---

## 4. 精确接口契约（零省略）

严格遵守 `SPEC_00_MASTER_CONTRACT.md` 第 2 节与第 3 节定义的全部 Schema、常量与签名，额外明确以下关键函数：
- `packages/core-contracts/src/signing.ts`：
  - 使用 `node:crypto` 的 `generateKeyPairSync('ed25519', ...)`、`sign(null, Buffer.from(payloadHash), privateKey)`、`verify(null, Buffer.from(payloadHash), publicKey, sigBuf)`；
  - `keyId = sha256Hex(publicKeyPem).slice(0, 16)`；
  - `resolveTrustRootDir(overrideDir?)` 优先 `overrideDir ?? process.env.KAIWU_TRUST_ROOT_DIR ?? path.join(os.homedir(), '.kaiwu-trust-root', 'v36')`；
  - **注意浏览器兼容性**：`packages/core-contracts` 会被 Vite 打包进 `apps/workbench` 前端！所以**禁止在 `packages/core-contracts/src/index.ts` 中顶层静态 `import fs/os/path`**！将纯 Zod Schema（`AttestationSignatureSchema`、`PolicyIdSchema`、`KaiwuPolicySchema`、`KAIWU_POLICIES_DATA` 静态 JSON 导入）放进浏览器安全入口 `index.ts`，而涉及 `node:fs`/`node:os`/`node:path`/`node:crypto` 的文件系统信任根操作通过子路径导出 `@kaiwu/core-contracts/node-signing`（在 `packages/core-contracts/package.json` 的 `exports` 中新增 `"./node-signing": "./src/node-signing.ts"`）！
- `packages/core-contracts/src/witness-core.ts`（浏览器安全纯计算辅助）：
  - `computeVisualContractHash(contract)`：对 `{ projectId, activeDomains, primaryBranch, recipeId, rootId, nodes, edges, atoms, opaqueArtifactRefs, unresolvedRegions }` 做 `hashCanonical`（剔除 `revision`, `title`, `assumptions`）；
  - `computeObservationCoreHash(observation)`：剥离 `observationHash` 与 `collectorAttestation` 后做 `hashCanonical`；
  - `collectorAttestationPayload(obs, visualContractHash)`：精确结构 `{ observationId: obs.observationId, observationHash, visualContractHash, artifactHash: obs.artifactHash, verifierRev: obs.verifierRev, observedAt: obs.observedAt }`。
- `packages/kernel/src/operators/admit.ts`：
  - `AdmitInput` 新增可选参数：`policyId?: PolicyId`（默认 `'standard_v36'`）、`visualReview?: VisualReviewRecord | null`、`adjudicationTier?: AdjudicationTier`、`reusedObservationFromRev?: string | null`、`trustRootDir?: string`（用于对 `witnessAttestation` 签名及预验 `collectorAttestation`）、`publicKeyPem?: string`；
  - 从 `loadKaiwuPolicy(policyId)` 加载策略，将 `policy.thresholdOverrides[ruleId]` 合并注入对应规则评估的 `thresholds`（并把 `policy.policyHash` 算入 `ruleSetRev`）；
  - `GN-05` 作为通用规则参与评估；
  - 严格调用 `deriveVerdictsAndPermissions(...)` 产出 `engineering`、`visual`、`permissions`、`admission`。
- `packages/kernel/src/operators/verify-witness.ts`：
  - `export { verifyWitness, deriveVerdictsAndPermissions }` 并在 `packages/kernel/src/index.ts` 中导出 `verifyWitness`、`deriveVerdictsAndPermissions`、`computeVisualContractHash`、`computeObservationCoreHash`。
- `packages/kernel/src/node-store.ts`：
  - 新增 `saveObservationAtomic(projectId: string, observation: RuntimeObservation): Promise<{ observationHash: string; path: string }>`；
  - 新增 `readObservationByHash(projectId: string, observationHash: string): Promise<RuntimeObservation | null>`；
  - 新增 `saveContentDigest(projectId: string, digest: string)` / 在 `index.json`（`ProjectSummary`）支持持久化 `contentDigest?: string`、`engineering`、`visual`、`permissions`、`policyId`；
  - 新增 `invalidateWitnessAtomic(projectId: string, reason: string): Promise<void>`（热更新后清空并作废旧 Witness）；
  - `updateAssumptionsAtomic` 增加可选 `reAdjudicate?: (nextContract: EUContractGraph, cachedObservation: RuntimeObservation | null, prevWitness: ScopedProofWitness | null) => Promise<ScopedProofWitness | null>` 回调：若回调返回新 Witness（Tier 0 重签），则原子保存该 Witness 并更新 `index.json`；否则置 `witness = null` 且 `admission = 'BLOCKED'`；
  - 修复 `.write-lock`：若锁目录 `mtimeMs` 超过 `30_000ms` 自动清理陈旧锁；Windows `rename` 在 `EPERM/EBUSY` 时最多退避重试 5 次。

---

## 5. 逐步施工步骤

1. **Step 1 (`core-contracts` 协议、策略与签名原语)**：
   - 更新 `protocol.ts` 至 `3.6.0-wave12` / `kaiwu-3.6` / `4360` / `4361`；
   - 新增 `policies/kaiwu-policies.json` 与 `src/policy.ts`（静态导入 JSON，浏览器/Node 双安全）；
   - 新增 `src/signing.ts`（纯 Zod Schema）与 `src/node-signing.ts`（Ed25519 信任根 + 签/验原语），更新 `packages/core-contracts/package.json` 的 `exports`；
   - 升级 `src/contract.ts`（`ReplayPlanSchema`、`3.5.0|3.6.0`、`projectId` 64 字符、`.superRefine` 5 项校验）与 `src/witness.ts`（两轴、`permissions`、签名、哈希字段）与 `src/witness-core.ts`；在 `src/index.ts` 导出全部浏览器安全符号。
2. **Step 2 (`kernel` 通用规则与 `admit`/`verifyWitness`)**：
   - 更新 `model.ts`：`GENERAL_RULE_IDS` 增 `GN-05`；新增 `computeVisualContractHash` 重导出；
   - 更新 `general-rules.ts`：
     - `GN-02`：兼容检查所有 `activeDomains` 的必选 `slotSchemas`（匹配 `node.templateSlot === slot.slotId || node.role === slot.slotId`）；
     - `GN-03`：补齐 AI `inferred/hypothesis` 未验证渲染节点及引用 Atom 必须挂 `AssumptionRecord` 否则 `FAIL(input_assumption)`；`validation === 'falsified'` 直接 `FAIL`；
     - 新增 `GN-05`（`securityAndIntegrityGuard`）：`requiresRuntimeObservation: true`, `requiredProbes: ['static-ast']`, 阈值 `max_forbidden_ast_patterns: 0, max_external_requests_blocked: 0, max_console_errors: 0`；
   - 新增 `operators/verify-witness.ts` 实现 `deriveVerdictsAndPermissions` 与离线 `verifyWitness()`（逐项落实 `SPEC_00` §3.5 全部校验点，含 Ed25519 验签）；
   - 升级 `operators/admit.ts`：入口校验 `EUContractGraphSchema.parse`、加载 `policy` 覆写阈值并计入 `ruleSetRev`、验 `collectorAttestation` 完整性、派生两轴与只读 `permissions`、可选签名 `witnessAttestation`、计算自包含 `witnessId`；
   - 修复 `operators/patch.ts`：拦截修改/删除 `SLOT_ONLY` 节点结构字段（仅允许改 `componentRef.paramOverrides` / `atomRefs` 槽位内容）；被改写的节点/Atom 自动将 `epistemic.validation` 从 `'verified'` 降级为 `'pending'`。
3. **Step 3 (`kernel/node-store.ts` 与单元测试)**：
   - 升级 `node-store.ts`：stale lock 清理、Windows `rename` 重试、不可变 `observations/obs-<hash>.json` 持久化、`invalidateWitnessAtomic`、`updateAssumptionsAtomic` 支持 Tier 0 `reAdjudicate` 回调；
   - 更新/新增 `packages/core-contracts` 与 `packages/kernel` 下的 Vitest 单元测试，覆盖：
     - `superRefine` 拦截 `DRIVES_SCROLL_PROGRESS` 挂 FSM、出度 `>7`、悬空边；
     - `verifyWitness()` 拦截“同时改观测 + 重算全部裸哈希”伪造、手改 `permissions.productionExport: true`、手改 `admission`；
     - `GN-03` 拦截未挂假设的 `inferred` 节点；`GN-05` 拦截 `forbiddenPatternsFound`；
     - Tier 0 重新裁决：确认最后一条假设后 0 次 Chromium 直接由 `PROVISIONAL → RELEASE_READY`。

---

## 6. 边界条件与严禁事项（Don'ts）

- **严禁破坏浏览器打包**：`packages/core-contracts/src/index.ts` 与 `packages/kernel/src/index.ts` 不得引入 `node:fs` / `node:os` / `node:path`（含直接或间接 import `node-signing.ts` 或 `node-store.ts`）；`admit()` 如需签名，由外部 Node 运行时显式传入 `signWitness?: (payload: unknown) => AttestationSignature` 和 `verifyCollector?: (payload: unknown, att: AttestationSignature) => { ok: boolean; reason?: string }` 钩子（默认在 `packages/kernel/src/node-signing-bridge.ts` 或 `@kaiwu/kernel/node-store` 中提供一键 Node 绑定辅助），保证浏览器 Vite 构建 100% 零报错！
- **严禁破坏 32 套 v3.5 模板兼容**：确保 `schemaVersion: '3.5.0'` 与 `atoms.evidence` 单向 `usedBy` 在 `superRefine` 中 100% 合法；`policyId` 默认 `'standard_v36'`。
- **免跑全量重验**：严禁跑 Playwright、Vite 打包或 `pnpm verify:gate`。

---

## 7. 秒级自检指令

```powershell
pnpm --filter @kaiwu/core-contracts typecheck
pnpm --filter @kaiwu/kernel typecheck
pnpm --filter @kaiwu/core-contracts test
pnpm --filter @kaiwu/kernel test
```

---

## 8. 完工回执要求

将白名单内全部改动做一次干净 `git commit` 到 `w12-contracts-kernel` 分支，向管控总管发送 `worker_done`，3~5 行汇报：分支名、commit SHA、改动文件列表、上述 4 条定向检查通过摘要。
