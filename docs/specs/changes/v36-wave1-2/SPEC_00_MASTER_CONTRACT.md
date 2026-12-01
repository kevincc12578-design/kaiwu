# SPEC_00_MASTER_CONTRACT — 开物 v3.6 首批（Wave 1 + Wave 2）总契约

- **Change Slug**: `v36-wave1-2`
- **Status**: `Done`（合入 Commit `a1408702ad5d1c9ef6b41a168592f8b579cafa18`，`typecheck` 13 包 0 错、`test` 157/157、`build` 0 错、`check:arch` 10/10、`verify:gate` 14/14 PASSED、`4360/4361` 实机通过）
- **Target Repo**: `D:\orca库\开物v3.6`（独立新仓，端口 `4360 / 4361`）
- **Architecture Reference**: [KAIWU_V36_ARCHITECTURE.md](../../../KAIWU_V36_ARCHITECTURE.md)

---

## 1. 架构总览、核心目标、非目标与绝对红线

### 1.1 本批目标（Wave 1 + Wave 2 合并落地，打造坚如磐石的 v3.6 可信底座）
1. **洁净迁移与双服务共存**：基于 `D:\orca库\开物v3.5\开物v3.5`（只读）洁净迁移 12 包 Monorepo 与 32 套 `legacy-html` 存量模板至 `D:\orca库\开物v3.6`，工作台默认端口定为 **`4360`（控制域）/ `4361`（预览与只读字体域）**（Vite dev `4362`），全仓自动化测试与门禁一律 `port: 0` 动态端口。
2. **可信证据与信任根离线验签（P0-1 升级版）**：独立受保护采集进程（`@kaiwu/verifier`）使用 **位于修补 Agent 写域之外的信任根 Ed25519 私钥** 签发观测证明 `collectorAttestation`；`ScopedProofWitness` 携带 `observationHash`、`visualContractHash`、`collectorAttestation`、`witnessAttestation`；新增微秒级零浏览器离线验签纯函数 `verifyWitness()`，100% 拦截“同时篡改观测文件并重算全部裸哈希”与“手改 `permissions`/`admission`”。
3. **权威守卫与安全硬门禁闭环（P0-2）**：强化 `GN-03` 阻止未挂 `AssumptionRecord` 的 AI `inferred/hypothesis` 静默升格；新增通用规则 **`GN-05`（`securityAndIntegrityGuard`）** 消费 `astAudit.forbiddenPatternsFound`、`externalRequestsBlocked`、`consoleErrors`；全链路强传 `sourceDir`（并兜底 `artifactDir`），彻底激活 `static-ast.ts` 死代码。
4. **门禁真实生效（UI-02 / UI-03 / P0-3）**：
   - `UI-02`：`browser-probe.ts` `readStyle()` 改为 `cssText`（剥离注释/字符串/自定义属性声明左侧）+ CSSOM + `<style>` 双扫，根治简写属性 `var()` 误杀；
   - `UI-03`：`CausalEdge` 新增可选 `replayPlan`，`EUContractGraphSchema` 新增 `.superRefine(...)` 编译期拦截（禁 `DRIVES_SCROLL_PROGRESS` 挂 FSM、出度 `<= 7`、悬空边、`atomRefs/usedBy` 双向一致）；
   - `P0-3`：激活 4 域最小真实 `slotSchemas`；收紧 `domain-3d`（`primaryBranch === 'SPATIAL_3D'` 必有真 3D 节点且实测 `activeContexts === 1`，`S3D-04` 在 `softwareOnly()` 下不得跳过 `reduced-motion`）；`flagship_strict_v36` 策略强制 `min_causal_edges >= 1`。
5. **两轴正交状态模型 + 外置策略 + Tier 0 审批重新裁决（P1-2 + P0-1）**：落地 `engineering` × `visual` 两轴结论与只读派生 3 档 `permissions { preview, stagingShare, productionExport }`，`admission` 仅作兼容投影；外置 `packages/core-contracts/policies/kaiwu-policies.json`（`standard_v36` / `flagship_strict_v36`）；`node-store.ts` 旁存不可变观测快照，确认人工假设走 **Tier 0 重新裁决（`< 50ms`、0 次 Chromium）**，彻底消除“确认最后一条假设倒退为 `BLOCKED`”且不洗白假设为实测 `PASS`。
6. **巨石拆解 + 单一注册源 + 内容哈希热更新 + 新版工作台 UI（P1-3）**：将 1,763 行 `preview-renderer.ts` 拆为 `preview/{token-css,shell-renderer,spatial-renderer,bridge-injector}.ts`（4 模块）；删除 `real-backend.ts` 的 `FLAGSHIP_ORDER` 与 `TopBar.tsx` 的硬编码 ID 集合，改为 `manifest.json`（含 `tier / group / sortOrder / format: 'legacy-html'`）单一驱动；模板缓存改按 `contentDigest = sha256(contract.json + template.html)` 自动热刷新并作废旧 Witness；新增 `scripts/check-architecture.ts`（`550L` 维护守卫）与新版 `v3.6` 顶栏/检查器 UI。

### 1.2 本批明确非目标（留待下一批 `v36-wave3-4`）
- 本批**不拆**独立 `@kaiwu/theme-engine` / `@kaiwu/layout-engine` 包；
- 本批**不实施** `flagship-veltrix-revenue` 的 React 路线 B 改写、`domain-visual`（V-Gate）、`LOCKED` AST/CSS `@layer`/`@scope` Patch 隔离、Tier 1 局部复用开放与 WebGPU。

### 1.3 绝对不可破坏红线
1. **历史旧仓绝对只读**：不得写入 `D:\orca库\开物v3.5\开物v3.5`、`D:\gemini库\开物v3.3`、`D:\gemini库\开物v3.2代码审查` 任何文件。
2. **三域物理隔离零妥协**：控制端 `127.0.0.1:4360`、预览/只读字体端 `127.0.0.1:4361`、无 `allow-same-origin` 沙盒 `iframe`；`/api/*` 严禁 CORS、必验 `X-Kaiwu-Session` 与 `Origin`。
3. **100% 离线零外链 & 零隐式 PASS**：信任根 Ed25519 使用纯 `node:crypto`，零新增第三方加密依赖；未知规则/缺失观测/验签失败一律 `BLOCKED`。
4. **向后兼容 `3.5.0` 契约与 32 套 `legacy-html` 存量模板**：`EUContractGraphSchema.schemaVersion` 接受 `'3.5.0' | '3.6.0'`，32 套模板在 `standard_v36` 策略下可正常预览、验证与导出。

---

## 2. 冻结端口、版本与目录拓扑契约

### 2.1 冻结常量（`packages/core-contracts/src/protocol.ts`）
```ts
export const KAIWU_VERSION = '3.6.0-wave12';
export const KAIWU_PROTOCOL_VERSION = 'kaiwu-3.6';
export const DEFAULT_CONTROL_PORT = 4360;
export const DEFAULT_PREVIEW_PORT = 4361;
export const SESSION_HEADER_NAME = 'x-kaiwu-session';
```
- `apps/workbench/vite.config.ts`：`server.port = 4362`。
- 信任根默认目录环境变量：`KAIWU_TRUST_ROOT_DIR`（未设置时默认 `path.join(os.homedir(), '.kaiwu-trust-root', 'v36')`，**严禁**默认放在仓库目录或 `.kaiwu-data` 内）。

### 2.2 新增 / 重构目录拓扑
```text
D:\orca库\开物v3.6\
├── packages/core-contracts/
│   ├── policies/kaiwu-policies.json        # [NEW] 外置策略预设 (standard_v36 / flagship_strict_v36)
│   └── src/
│       ├── policy.ts                       # [NEW] Policy Schema、加载器与 ruleSetRev 计算
│       ├── signing.ts                      # [NEW] 纯 node:crypto Ed25519 信任根与签/验原语
│       ├── contract.ts                     # [MOD] 兼容 3.5.0|3.6.0、ReplayPlan、superRefine 编译期校验
│       ├── witness.ts                      # [MOD] 收集器签名、两轴状态、只读 permissions、observationHash/visualContractHash
│       └── protocol.ts                     # [MOD] 4360/4361 与 3.6 版本常量
├── packages/kernel/src/
│   ├── operators/
│   │   ├── verify-witness.ts               # [NEW] 纯函数离线验签器 verifyWitness() + deriveVerdictsAndPermissions()
│   │   ├── admit.ts                        # [MOD] 接入策略、GN-05、两轴派生、Tier 0 重新裁决与签名透传
│   │   └── patch.ts                        # [MOD] 修复 SLOT_ONLY 保护、改后降级 validation=pending
│   ├── general-rules.ts                    # [MOD] 强化 GN-02(slotSchemas)/GN-03(臆测拦) + 新增 GN-05(AST/安全)
│   ├── model.ts                            # [MOD] GENERAL_RULE_IDS 增 GN-05 (总 17 规则) + computeVisualContractHash
│   └── node-store.ts                       # [MOD] 不可变 observation-<hash>.json、stale lock 清理、Windows rename 重试、Tier 0 重签、contentDigest 刷新
├── packages/domains/domain-{uiux,web,3d,kit}/src/index.ts  # [MOD] 最小 slotSchemas、domain-3d 堵假 3D、策略阈值消费
├── packages/verifier/src/
│   ├── browser-probe.ts                    # [MOD] UI-02 cssText+CSSOM 双扫 + body/[data-theme] 变量解析兜底
│   ├── interactions.ts                     # [MOD] UI-03 replayPlan 声明式回放执行器 + 启发式回退
│   ├── worker-entry.ts                     # [MOD] 强制 sourceDir(兜底 artifactDir) 静态审计 + Ed25519 采集签名 + webgl 子步骤容错
│   └── index.ts                            # [MOD] 透传 trustRootDir 给独立采集子进程、对外导出 verifier 公钥读取辅助
├── packages/mcp-server/src/{cli,runtime,live-runtime}.ts   # [MOD] verify --source、强传 sourceDir、清理临时目录、Tier 0 assumptionsManage
├── apps/workbench/server/
│   ├── preview/                            # [NEW] 拆解 preview-renderer.ts 的 4 个独立模块
│   │   ├── token-css.ts
│   │   ├── shell-renderer.ts
│   │   ├── spatial-renderer.ts
│   │   └── bridge-injector.ts
│   ├── preview-renderer.ts                 # [MOD] 精简汇总入口 (<= 150L)
│   ├── v34-templates.ts                    # [MOD] 复用 bridge-injector、contentDigest、tier/sortOrder/format/witnessFile
│   ├── real-backend.ts                     # [MOD] 删除 FLAGSHIP_ORDER、按 contentDigest 热更新、强传 sourceDir、透传 forceRebuild/policyId、Tier 0 重签
│   ├── security.ts                         # [MOD] 统一 PROJECT_ID_REGEX = /^[a-z0-9][a-z0-9_-]{1,63}$/
│   └── index.ts                            # [MOD] 透传 forceRebuild/policyId、统一正则、导出两轴与权限字段
├── apps/workbench/src/                     # [MOD] 去硬编码分组、v3.6 品牌、两轴+3档权限+离线验签+Tier0 UI
├── scripts/
│   ├── verify-witness.ts                   # [NEW] CLI 离线验签命令 pnpm verify:witness
│   ├── check-architecture.ts               # [NEW] 架构维护守卫（<=550L 维护提醒、manifest 1:1 校验）
│   └── verify-flagship-template.ts         # [MOD] 适配 v3.6 策略与验签输出
└── tests/verify_v36_wave12_gate.ts         # [NEW] 全动态端口 port:0 完整门禁（14 项，含 3 大反向拒绝用例）
```

---

## 3. 全量零省略数据 Schema 契约（必须逐字段照抄实现）

### 3.1 `packages/core-contracts/src/signing.ts`
```ts
import { z } from 'zod';

export const AttestationSignatureSchema = z.object({
  keyId: z.string().min(8),
  algorithm: z.literal('Ed25519'),
  payloadHash: z.string().regex(/^sha256:[0-9a-f]{64}$/),
  signature: z.string().min(32), // base64url 编码的 Ed25519 签名
  signedAt: z.string().min(1),
});
export type AttestationSignature = z.infer<typeof AttestationSignatureSchema>;

export interface TrustRootKeyMaterial {
  trustRootDir: string;
  keyId: string;
  publicKeyPem: string;
  privateKeyPem?: string;
}

export function resolveTrustRootDir(overrideDir?: string): string;
export function ensureTrustRoot(overrideDir?: string): TrustRootKeyMaterial; // 生成或读取 Ed25519 密钥对（私钥 0o600）
export function readTrustRootPublicKey(overrideDir?: string): { keyId: string; publicKeyPem: string };
export function signCanonicalPayload(payload: unknown, privateKeyPem: string, keyId: string, signedAt?: string): AttestationSignature;
export function verifyCanonicalSignature(payload: unknown, attestation: AttestationSignature, publicKeyPem: string): { ok: boolean; reason?: string };
```

### 3.2 `packages/core-contracts/src/policy.ts` 与 `policies/kaiwu-policies.json`
```ts
export const PolicyIdSchema = z.enum(['standard_v36', 'flagship_strict_v36']);
export type PolicyId = z.infer<typeof PolicyIdSchema>;

export const KaiwuPolicySchema = z.object({
  id: PolicyIdSchema,
  version: z.string().min(1),
  description: z.string().min(1),
  requireVisualSignoffForExport: z.boolean(),
  requireZeroOpenAssumptionsForExport: z.boolean(),
  minCausalEdgesForFlagship: z.number().int().min(0),
  thresholdOverrides: z.record(z.record(z.union([z.number(), z.boolean()]))),
});
export type KaiwuPolicy = z.infer<typeof KaiwuPolicySchema>;

export interface LoadedPolicy {
  policy: KaiwuPolicy;
  policyHash: string; // sha256:...
}

export function loadKaiwuPolicy(policyId?: PolicyId): LoadedPolicy;
export function listKaiwuPolicies(): LoadedPolicy[];
export function computeRuleSetRev(ruleIds: string[], policy: LoadedPolicy): string;
```
- `packages/core-contracts/policies/kaiwu-policies.json` 必须精确包含两项：
  1. `standard_v36`：`version: "3.6.0"`, `requireVisualSignoffForExport: false`, `requireZeroOpenAssumptionsForExport: true`, `minCausalEdgesForFlagship: 0`, `thresholdOverrides: {}`。
  2. `flagship_strict_v36`：`version: "3.6.0"`, `requireVisualSignoffForExport: false`, `requireZeroOpenAssumptionsForExport: true`, `minCausalEdgesForFlagship: 1`, `thresholdOverrides: { "S3D-02": { "max_draw_calls": 4, "max_triangles": 150000, "max_undisposed_resources_delta": 0, "require_pause_when_hidden": true }, "S3D-03": { "max_dom_sync_drift_px": 1, "max_occluded_text_eus": 0 }, "S3D-04": { "max_fallback_ms": 50, "require_reduced_motion": true } }`。

### 3.3 `packages/core-contracts/src/contract.ts` 增量冻结契约
```ts
export const ReplayPlanStepSchema = z.object({
  selector: z.string().min(1).optional(),
  action: z.enum(['click', 'hover', 'input', 'keypress', 'drag']),
  inputValue: z.string().optional(),
  key: z.string().optional(),
  dragDelta: z.object({ dx: z.number(), dy: z.number() }).optional(),
  expectAttr: z.string().min(1).optional(),
  expectAttrValue: z.string().optional(),
  expectTextDelta: z.boolean().optional(),
});
export type ReplayPlanStep = z.infer<typeof ReplayPlanStepSchema>;

export const ReplayPlanSchema = z.object({
  steps: z.array(ReplayPlanStepSchema).min(1).max(8),
});
export type ReplayPlan = z.infer<typeof ReplayPlanSchema>;
```
- `CausalEdgeSchema` 新增可选字段：`replayPlan: ReplayPlanSchema.optional()`。
- `EUContractGraphSchema`：
  - `schemaVersion`: `z.enum(['3.5.0', '3.6.0'])`
  - `projectId`: `z.string().regex(/^[a-z0-9][a-z0-9_-]{1,63}$/)`
  - 附加 `.superRefine((graph, ctx) => { ... })` 编译期 5 项强校验：
    1. 任一节点 `fsm?.transitions` 中 `causalEdge === 'DRIVES_SCROLL_PROGRESS'` → `ctx.addIssue`；
    2. 任一节点 `childrenIds.length > 7` → `ctx.addIssue`；
    3. 任一边 `sourceEuId` 或 `targetEuId` 不在 `nodeIds` 集合中 → `ctx.addIssue`；
    4. 节点 `atomRefs` 与 `atoms[sec][atomId].usedBy` 双向一致（节点引用的 atom 必须存在且 `usedBy` 含该 `node.id`；`atoms[sec][atomId].usedBy` 中的 `euId` 必须存在于 `nodeIds` 且对应节点 `atomRefs` 含 `atomId`；注意：`atoms.evidence` 仅校验 `usedBy` 指向有效 `nodeId`，不强求节点 `atomRefs` 反向列出 evidence ID，保持与 v3.5 全部 32 套模板 100% 兼容！）；
    5. `rootId` 必须存在于 `nodes` 且该节点 `parentId === null`。

### 3.4 `packages/core-contracts/src/witness.ts` 增量冻结契约
```ts
export const EngineeringVerdictSchema = z.enum(['PASS', 'FAIL', 'UNKNOWN']);
export type EngineeringVerdict = z.infer<typeof EngineeringVerdictSchema>;

export const VisualReviewStatusSchema = z.enum(['PENDING', 'SIGNED_OFF', 'REJECTED']);
export type VisualReviewStatus = z.infer<typeof VisualReviewStatusSchema>;

export const VisualReviewRecordSchema = z.object({
  reviewId: z.string().min(1),
  artifactHash: z.string().regex(/^sha256:[0-9a-f]{64}$/),
  visualContractHash: z.string().regex(/^sha256:[0-9a-f]{64}$/),
  status: VisualReviewStatusSchema,
  reviewer: z.string().min(1),
  reviewedAt: z.string().min(1),
  notes: z.string().default(''),
});
export type VisualReviewRecord = z.infer<typeof VisualReviewRecordSchema>;

export const PermissionsSchema = z.object({
  preview: z.boolean(),
  stagingShare: z.boolean(),
  productionExport: z.boolean(),
});
export type KaiwuPermissions = z.infer<typeof PermissionsSchema>;

export const AdjudicationTierSchema = z.enum(['tier0_readjudicate', 'tier1_partial', 'tier2_full']);
export type AdjudicationTier = z.infer<typeof AdjudicationTierSchema>;
```
- `RuntimeObservationSchema`：
  - `schemaVersion`: `z.enum(['3.5.0', '3.6.0'])`
  - 新增可选兼容字段（v3.6 独立采集器必产）：
    - `observationHash?: string`（`sha256:...`，基于剔除 `observationHash` 与 `collectorAttestation` 的规范 JSON 计算）
    - `collectorAttestation?: AttestationSignature`（对 `{ observationId, observationHash, contractHash, artifactHash, verifierRev, observedAt }` 的 Ed25519 签名）
- `ScopedProofWitnessSchema`：
  - `schemaVersion`: `z.enum(['3.5.0', '3.6.0'])`
  - 保留全部 v3.5 字段（含 `witnessId, issuedAt, projectId, snapshotRevision, contractHash, artifactHash, ruleSetRev, verifierRev, assumptionRev, env, coverage, summary, ruleResults, admission`）
  - 新增 v3.6 字段（设为可选或带默认以支持读取旧 3.5 存档，但 v3.6 `admit()` 必须全部产出）：
    - `policyId: PolicyIdSchema.default('standard_v36')`
    - `observationHash: z.string().regex(/^sha256:[0-9a-f]{64}$/).nullable().default(null)`
    - `visualContractHash: z.string().regex(/^sha256:[0-9a-f]{64}$/).default('')`
    - `engineering: EngineeringVerdictSchema.default('UNKNOWN')`
    - `visual: VisualReviewStatusSchema.default('PENDING')`
    - `permissions: PermissionsSchema.default({ preview: false, stagingShare: false, productionExport: false })`
    - `adjudicationTier: AdjudicationTierSchema.default('tier2_full')`
    - `baseObservationTier: z.enum(['tier2_full', 'none']).default('none')`
    - `reusedObservationFromRev: z.string().nullable().default(null)`
    - `collectorAttestation: AttestationSignatureSchema.nullable().default(null)`
    - `witnessAttestation: AttestationSignatureSchema.nullable().default(null)`
    - `visualReview: VisualReviewRecordSchema.nullable().default(null)`

### 3.5 `packages/kernel/src/operators/verify-witness.ts` 精确签名
```ts
export interface VerifyWitnessInput {
  witness: ScopedProofWitness;
  contract: EUContractGraph;
  artifactHash: string;
  publicKeyPem: string;
  expectedPolicyId?: PolicyId;
  observation?: RuntimeObservation | null;
}

export interface VerifyWitnessResult {
  ok: boolean;
  errors: Array<{
    code:
      | 'SCHEMA_INVALID'
      | 'PROJECT_MISMATCH'
      | 'REVISION_MISMATCH'
      | 'CONTRACT_HASH_MISMATCH'
      | 'VISUAL_CONTRACT_HASH_MISMATCH'
      | 'ARTIFACT_HASH_MISMATCH'
      | 'ASSUMPTION_REV_MISMATCH'
      | 'POLICY_MISMATCH'
      | 'MISSING_COLLECTOR_ATTESTATION'
      | 'INVALID_COLLECTOR_SIGNATURE'
      | 'INVALID_WITNESS_SIGNATURE'
      | 'OBSERVATION_HASH_MISMATCH'
      | 'SUMMARY_MISMATCH'
      | 'VERDICT_OR_PERMISSION_MISMATCH'
      | 'WITNESS_ID_MISMATCH';
    detail: string;
  }>;
}

export function verifyWitness(input: VerifyWitnessInput): VerifyWitnessResult;
export function computeVisualContractHash(contract: EUContractGraph): string;
export function computeObservationCoreHash(observation: RuntimeObservation): string;
```
- **核心校验纪律**：
  - `witnessCore` 为 `ScopedProofWitness` 剔除 `witnessId` 与 `witnessAttestation` 后的对象；`witnessId === hashCanonical({ witnessCore, observationHash: witness.observationHash })`；
  - 若 `witness.baseObservationTier === 'tier2_full'`（即声称具备实机观测），`collectorAttestation` 必须非空、通过 `publicKeyPem` 的 Ed25519 验签，且 `collectorAttestation.payloadHash` 对应 `{ observationId, observationHash: witness.observationHash, contractHash: ... , artifactHash: witness.artifactHash, verifierRev: witness.verifierRev, observedAt }`（注意：Tier 0 重新裁决复用旧观测时，`contract.revision` 与 `contractHash` 会因 `assumptions` 确认而前进，但 **`visualContractHash`、`artifactHash`、`observationHash` 严格不变**！因此 `collectorAttestation` 签名的绑定字段精确锁定为 `{ observationId, observationHash, visualContractHash, artifactHash, verifierRev, observedAt }` —— 这样既 100% 防伪造篡改，又让 Tier 0 审批重签在 0ms 内天然通过原始采集者 Ed25519 验签！！太绝了！！）。

---

## 4. 冻结全局 API 签名与 `manifest.json` 契约

### 4.1 `apps/workbench/templates/v34/manifest.json`（单一注册源）
顶层 `schemaVersion: "3.6.0"`，每条模板必须具备：
```ts
export interface TemplateManifestEntry {
  projectId: string;
  sourceCase: string;
  title: string;
  group: string;
  tier: 'chief_flagship' | 'original_flagship' | 'classic_flagship' | 'sample';
  sortOrder: number;
  format: 'legacy-html' | 'v36-dual';
  primaryBranch: BranchId;
  recipeId: RecipeId;
  admission: AdmissionStatus;
  passedRules: number;
  totalRules: number;
  euCount: number;
  tokenCount: number;
  witnessFile?: string | null;
}
```
- 存量 32 套模板的 `format` 全部显式标注为 `'legacy-html'`；`tier` 与 `sortOrder` 从原 `FLAGSHIP_ORDER` 与 `ORIGINAL_FLAGSHIP_IDS`/`CLASSIC_FLAGSHIP_IDS` 一次性迁移入 `manifest.json`，**彻底删除** `real-backend.ts` 与 `TopBar.tsx` 中的任何硬编码 ID 集合。

### 4.2 Control API DTO 扩展（向后兼容增量字段）
- `ProjectSummaryDto`（`GET /api/v1/projects`）：保留全部 v3.5 字段，新增：
  ```ts
  group: string;
  tier: 'chief_flagship' | 'original_flagship' | 'classic_flagship' | 'sample';
  sortOrder: number;
  format: 'legacy-html' | 'v36-dual';
  policyId: PolicyId;
  engineering: EngineeringVerdict;
  visual: VisualReviewStatus;
  permissions: KaiwuPermissions;
  witnessVerifiedOffline: boolean;
  ```
- `GET /api/v1/projects/:id`：保留 `{ contract, latestWitness, previewUrl }`，新增 `{ witnessVerifiedOffline: boolean, format: 'legacy-html' | 'v36-dual', policyId: PolicyId }`。
- `POST /api/v1/projects/:id/verify`：请求体 `{ forceRebuild?: boolean, policyId?: PolicyId }`（**必须真实透传至 `deps.verifyProject(projectId, parsed.data)`**！）；响应新增 `{ witnessVerifiedOffline: boolean }`。
- `POST /api/v1/projects/:id/assumptions`：调用 `store.updateAssumptionsAtomic` 后，若存在同 `visualContractHash + artifactHash` 的已签名观测快照，执行 **Tier 0 重新裁决（`< 50ms`、0 次 Chromium）**，返回最新签名 `witness`、派生 `admission`、`engineering`、`visual`、`permissions` 与 `witnessVerifiedOffline`。
- `GET /api/v1/health`：新增 `policyIds: ['standard_v36', 'flagship_strict_v36']`, `trustRootKeyId: string`。

---

## 5. 跨端视觉 Token 与工作台 UI 量化规范（供 `w12-workbench-ui` 严格执行）

沿用开物工作台「宣纸浅模 / 炭墨深模」专业工具美学，严禁花哨霓虹与占位词：
- **浅模 Token**：Canvas `#F5F4F0`、Surface `#FFFFFF`、Border `#E4E2DC`、Ink `#141413`、Muted `#6B6963`；
- **深模 Token**：Canvas `#0E0F12`、Surface `#16181D`、Border `#272A33`、Ink `#F2F1EC`、Muted `#9A9CA6`；
- **状态语义色（浅 / 深对比度均 `>= 4.5:1`）**：
  - `PASS / ALLOWED / Verified`：前景 `#0E6F4E`（深 `#34D399`），底色 `rgba(16, 185, 129, 0.12)`
  - `PENDING / PROVISIONAL`：前景 `#9A5B06`（深 `#FBBF24`），底色 `rgba(245, 158, 11, 0.14)`
  - `FAIL / BLOCKED / UNKNOWN`：前景 `#B42318`（深 `#F87171`），底色 `rgba(239, 68, 68, 0.14)`
  - `legacy-html` 徽章：中性灰 `#52525B`（深 `#A1A1AA`），字号 `11px`，等宽字体。
- **响应式断点**：`1440px`（三栏完整显示 0 溢出）、`768px`（稳定不重叠）、`390px`（无水平溢出）。
- **必含 DOM 锚点**：`data-testid="kw-engineering-badge"`、`data-testid="kw-visual-badge"`、`data-testid="kw-perm-preview"`、`data-testid="kw-perm-staging"`、`data-testid="kw-perm-export"`、`data-testid="kw-witness-signature-badge"`、`data-testid="kw-policy-select"`。

---

## 6. 100% 互斥文件归属矩阵与合入依赖顺序

| 分支名称 | 执行模型 | 独占写白名单（100% 物理互斥） | 合入顺序 |
| :--- | :--- | :--- | :---: |
| `ctrl-v36-wave1-2`（管控总管） | AGY | Wave 0.5 种子拷贝 + 根 `package.json`（只改元数据/scripts）+ 合入期跨文件胶水微调 + 统一验收 | 基线 & 集成 |
| `w12-contracts-kernel` | Codex (`gpt-6.2-sol max`) | `packages/core-contracts/**`, `packages/kernel/**` | **#1** |
| `w12-domains-verifier` | Codex (`gpt-6.2-sol max`) | `packages/domains/**`, `packages/verifier/**` | **#2** |
| `w12-server-mcp-gate` | Codex (`gpt-6.2-sol max`) | `apps/workbench/server/**`, `packages/mcp-server/**`, `apps/workbench/templates/v34/manifest.json`, `scripts/**`, `tests/**` | **#3** |
| `w12-workbench-ui` | Antigravity | `apps/workbench/src/**`, `apps/workbench/index.html`, `apps/workbench/vite.config.ts` | **#4** |

> **越界零容忍**：任一施工分支不得修改其独占白名单之外的任何文件；严禁修改任意历史只读旧仓。
