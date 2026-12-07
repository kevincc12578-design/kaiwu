# SPEC_AGENT_01 — V-Gate 契约、AST/CSS 局部 Patch 守卫、防自改卷子、熔断器与保守 Tier 1 规划

- **Branch Name**: `w34-contracts-kernel`
- **Agent**: Codex (`gpt-6.2-sol`, `effort: max`)
- **Master Contract**: 必先通读 `docs/specs/changes/v36-wave3-4/SPEC_00_MASTER_CONTRACT.md`

---

## 1. 任务唯一目标

升级 `@kaiwu/core-contracts` 与 `@kaiwu/kernel`，一次性落盘：**`visual` 域与 3 个新探针能力 Schema、冻结在 `kaiwu-policies.json` 的 `visualBudgetsByBranch`、`V-01/V-02/V-03` 离线规则映射、CSS/AST 局部 Patch 守卫与 `@layer`/`@scope` 封装、防“自改卷子”权限隔离、沙盒锁区几何漂移评估器、Patch ↔ Verify 3 轮/同签名 2 轮熔断器、保守 Tier 1 增量复用规划器（踢出 `typography`/阴影），以及 `node-store.ts` 的 `updateVisualReviewAtomic` 持久化**。

---

## 2. 文件边界（严守 100% 互斥）

- **必读上下文（只读）**：
  - `docs/specs/changes/v36-wave3-4/SPEC_00_MASTER_CONTRACT.md`
  - `packages/core-contracts/src/{index,contract,domain-pack,policy,witness,protocol}.ts`, `packages/core-contracts/policies/kaiwu-policies.json`
  - `packages/kernel/src/{index,model,integrity,node-store}.ts`
  - `packages/kernel/src/operators/{admit,patch,verify-witness}.ts`
- **独占写白名单**：
  - `packages/core-contracts/**`
  - `packages/kernel/**`
- **严禁触碰黑名单**：
  - `packages/domains/**`, `packages/verifier/**`, `packages/registry/**`, `packages/compiler/**`, `packages/mcp-server/**`, `apps/**`, `scripts/**`, `tests/**`, 根目录 `package.json`, 以及任何历史只读旧仓。

---

## 3. 现状与精确代码锚点

1. `packages/core-contracts/src/contract.ts#L13, L234-273`：`DomainIdSchema` 仅含 4 域（无 `'visual'`）；`ChangeInputEUSchema` 缺 `actorRole`、`stylePatches`、`edgePatches`。
2. `packages/core-contracts/src/domain-pack.ts#L5-15`：`ProbeCapability` 共 10 项（无 `'visual-composition'`, `'visual-contrast'`, `'locked-geometry'`）。
3. `packages/core-contracts/src/policy.ts#L9-18` & `policies/kaiwu-policies.json#L1-35`：无 `visualBudgetsByBranch`。
4. `packages/core-contracts/src/witness.ts#L115-229`：`RuntimeObservationSchema` 缺 `visualComposition`, `visualContrast`, `lockedGeometry`, `reusedProbes`, `reusedFromObservationHash`, `visualShots`；`ScopedProofWitnessSchema` 缺 `reusedProbes`, `parentObservationHash`。
5. `packages/kernel/src/model.ts#L17-23`：`DOMAIN_RULE_IDS` 仅含 4 域 12 条规则（`verify-witness.ts:82,168` 传空 Map 调用 `activeRuleIds`，必须同步加入 `visual: ['V-01', 'V-02', 'V-03']`！）。
6. `packages/kernel/src/operators/admit.ts#L37-172`：`scopedObservation` 仅处理 `tier0_readjudicate` / `tier2_full`，需支持 `tier1_partial` 透传 `reusedProbes` 与 `parentObservationHash`，并按 `policy.visualBudgetsByBranch[contract.primaryBranch]` 为 `V-01` 注入分支冻结构图预算；同时确保 `tier1_partial` 绝不会把 `permissions.productionExport` 置 `true`（`verify-witness.ts:L93` 已有 `adjudicationTier !== 'tier1_partial'` 守卫，继续强化校验！）。
7. `packages/kernel/src/operators/patch.ts#L5-280`：需增加 `ASSERTION_TAMPER_FORBIDDEN` 与 `STYLE_PATCH_FORBIDDEN` 拦截，处理 `actorRole`、`edgePatches` 与 `stylePatches`。
8. `packages/kernel/src/node-store.ts#L29-39, L340-490`：尚无 `updateVisualReviewAtomic` 持久化与 Tier 0 视觉签收重裁接口。

---

## 4. 精确接口与实现契约（严格对齐 `SPEC_00` §2）

1. **`packages/core-contracts`**：
   - `protocol.ts`：`KAIWU_VERSION = '3.6.0-phase1'`；
   - `contract.ts`：新增 `'visual'` 到 `DomainIdSchema`；导出 `PatchActorRoleSchema/PatchActorRole`、`StylePatchSchema/StylePatch`；扩展 `ChangeInputEUSchema` 支持 `actorRole`（默认 `'patch_agent'`）、`stylePatches`（默认 `[]`）、`edgePatches`（默认 `[]`）；
   - `domain-pack.ts`：扩充 `ProbeCapability` 新增 `'visual-composition' | 'visual-contrast' | 'locked-geometry'`；
   - `policy.ts` + `policies/kaiwu-policies.json`：导出 `VisualCompositionBudgetSchema`，两套预设显式冻结全部 4 个 `BranchId` 的 `max_header_ratio` 与 `max_first_fold_doc_ratio`（`flagship_strict_v36` 对 `APP_WORKBENCH` 冻结 `0.10 / 1.25`）；
   - `witness.ts`：导出 `VisualCompositionProbeSchema`、`ContrastViolationSchema`、`VisualContrastProbeSchema`、`ElementRectSchema`、`LockedNodeSentinelSchema`、`LockedGeometrySnapshotSchema`，扩展 `RuntimeObservationSchema` 与 `ScopedProofWitnessSchema`（全向后兼容旧数据）。
2. **`packages/kernel/src/operators/patch-guard.ts` [NEW]**：
   - 实现 `auditAndScopeStylePatch({ contract, targetEuId, css })`：
     - 目标节点不存在或 `mutable === 'LOCKED'` → `LOCKED_TARGET`；
     - 剥离注释后静态校验黑名单：
       - 选择器匹配 `/(^|[,{}\s])(html|body|:root)(?=[\s.{:#\[,]|$)/i` → `FORBIDDEN_GLOBAL_SELECTOR`；
       - `@layer` / `@property` / `@font-face` / `@import` / `CSS.registerProperty` → `FORBIDDEN_AT_RULE`；
       - `!important` → `FORBIDDEN_IMPORTANT`；
       - 覆盖共享全局前缀变量声明（如 `/--(?:kw|vx)-[\w-]+\s*:/`）→ `FORBIDDEN_SHARED_TOKEN_OVERRIDE`；
       - `url\(\s*['"]?https?:/i` → `FORBIDDEN_EXTERNAL_URL`；
       - `<script|javascript:|expression\(/i` → `FORBIDDEN_SCRIPT_INJECTION`；
     - 局部 `@keyframes <name>` 名称自动改写为 `<name>_${shortHash}` 并同步替换同段 CSS 中 `animation`/`animation-name` 引用；
     - 通过后封装输出：`@layer patch-eu {\n@scope ([data-eu-id="${targetEuId}"]) to ([data-eu-mutable="LOCKED"]) {\n${rewrittenCss}\n}\n}`。
3. **`packages/kernel/src/operators/locked-geometry.ts` [NEW]**：
   - 实现 `evaluateLockedGeometryDrift(baseline, candidate, tolerancePx = 0.5)`：按 `viewport` 与 `euId` 比对每个 `LOCKED` 节点的 `rect (x/y/width/height)` 绝对差值（`> tolerancePx` → `LOCKED_RECT_DRIFT`）、`styleSignature`（不等 → `LOCKED_STYLE_DRIFT`）、`hitTestable`（由 `true` 变 `false` → `LOCKED_OCCLUDED`）、节点消失（`LOCKED_MISSING`），返回 `{ ok, maxDriftPx, drifts }`。
4. **`packages/kernel/src/operators/patch-circuit-breaker.ts` [NEW]**：
   - 实现 `computeFailureSignature`、`createPatchCircuitBreaker`、`recordPatchVerificationAttempt`：
     - 若本次 `witness.engineering === 'PASS'` 且 `!(extraErrorCodes?.length)` → 更新 `lastPassedRevision` / `lastPassedContract`，返回 `PASS_COMMIT`；
     - 否则计算 `failureSignature`：若与上一轮失败签名相同（连续 2 轮同签名）→ `HALT_AND_ROLLBACK`（`CIRCUIT_BREAKER_REPEATED_SIGNATURE`）；若已累计 `attempts.length >= maxRounds`（默认 3）→ `HALT_AND_ROLLBACK`（`CIRCUIT_BREAKER_MAX_ROUNDS`）；否则 `CONTINUE_PATCH`。
5. **`packages/kernel/src/operators/reuse-planner.ts` [NEW]**：
   - 严格按 `SPEC_00` §2.6 #4 实现 `planVerificationTier(...)`，保证：`typography`、阴影、结构/脚本、锁区/FSM/3D/滚动相关 Atom、未知依赖与 `isProductionExport` 100% 强制 `tier2_full`；纯非几何色彩 `surface` 隔离 Atom 才返回 `tier1_partial`。
6. **`packages/kernel/src/operators/patch.ts`**：
   - 在入口检查 `actorRole = change.actorRole ?? 'patch_agent'`：
     - 若 `actorRole === 'patch_agent'`：
       - 任何 `nodePatches` 的 `op === 'update'` 若 `partial` 包含 `assertions` 或 `fsm` 改动，或 `op === 'remove'` 删除带 `assertions`/`fsm` 的节点 → 立刻返回 `{ ok: false, code: 'ASSERTION_TAMPER_FORBIDDEN', ... }`；
       - 任何 `edgePatches` 若 `op === 'remove'` 或修改了 `replayPlan` / 边目标 → 立刻返回 `{ ok: false, code: 'ASSERTION_TAMPER_FORBIDDEN', ... }`！
     - 校验全部 `change.stylePatches` 调用 `auditAndScopeStylePatch`，任一违规返回 `{ ok: false, code: 'STYLE_PATCH_FORBIDDEN', ... }`；
     - 成功时在 `PatchResult` 新增可选 `scopedPatchCss?: string`（拼接全部通过的 `scopedCss`）。
7. **`packages/kernel/src/operators/admit.ts` & `verify-witness.ts` & `model.ts` & `node-store.ts`**：
   - `model.ts`：`DOMAIN_RULE_IDS` 增加 `visual: ['V-01', 'V-02', 'V-03']`；
   - `admit.ts`：为 `V-01` 按 `policy.policy.visualBudgetsByBranch[contract.primaryBranch]` 覆盖 `max_header_ratio` 与 `max_first_fold_doc_ratio`；支持 `tier1_partial` 透传 `reusedProbes` 与 `parentObservationHash`；
   - `node-store.ts`：新增 `updateVisualReviewAtomic`（绑定当前 `artifactHash` + `visualContractHash`，持久化 `visualReview` 并在既有全量观测命中时触发 `reAdjudicate` 0ms 生成新 Witness 更新 `visual` 与 `permissions.productionExport`）。

---

## 5. 逐步施工步骤

1. 更新 `packages/core-contracts/src/{protocol,contract,domain-pack,policy,witness,index}.ts` 与 `policies/kaiwu-policies.json`。
2. 在 `packages/kernel/src/operators/` 新增 `patch-guard.ts`、`locked-geometry.ts`、`patch-circuit-breaker.ts`、`reuse-planner.ts` 并统一从 `packages/kernel/src/index.ts` 导出。
3. 更新 `packages/kernel/src/{model,node-store}.ts` 与 `packages/kernel/src/operators/{patch,admit,verify-witness}.ts`。
4. 在 `packages/core-contracts/tests/` 与 `packages/kernel/tests/` 补充 Vitest 单测：覆盖防“自改卷子”、AST CSS 禁改黑名单、`@layer`/`@scope` 封装、锁区漂移检测、3 轮/同签名 2 轮熔断器、保守 Tier 1 规划（`typography` 退回 Tier 2、隔离 `surface` 色彩进 Tier 1）与 `updateVisualReviewAtomic`。

---

## 6. 边界条件与严禁事项

- **浏览器零 `node:*` 泄漏**：`packages/core-contracts/src/index.ts` 与 `packages/kernel/src/index.ts`（含新增 4 个 operator 文件）不得 import 任何 `node:fs`/`node:os`/`node:path`/`node:crypto`；
- 保持 `v36-wave1-2` 既有全部 157 单测兼容通过（更新旧测中涉及新错误码/新字段的断言时严禁弱化安全检查）；
- **免跑重验收**：严禁跑 Playwright 或 `pnpm verify:gate`。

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

将白名单内全部改动做一次干净 `git commit` 到 `w34-contracts-kernel` 分支，向管控总管发送 `worker_done`，3~5 行汇报分支名、commit SHA、改动文件列表与上述 4 条定向自检结果。
