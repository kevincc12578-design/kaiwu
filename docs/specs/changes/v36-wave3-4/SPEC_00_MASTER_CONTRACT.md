# SPEC_00_MASTER_CONTRACT — 开物 v3.6 第二批（Wave 3 + Wave 4）总契约

- **Change Slug**: `v36-wave3-4`
- **Status**: `Done`（合入 Commit `dba808bb144ba424f270e97ac589b41fb292aa90`，`typecheck` 14/14、`test` 13/13、`build` 0 错、`check:arch` 0 错、`sign:manifest` 通过、`bench:dual` CSR FLIP p95 `7.3ms`、`verify:gate:w12` 14/14、`verify:gate` 12/12 PASSED、4 态截图肉眼终审通过、`4360/4361` 实机核验通过）
- **Base Commit**: `master@89b3324`（已完成 `v36-wave1-2` 14/14 全绿基线）
- **Target Repo**: `D:\orca库\开物v3.6`（端口 `4360 / 4361`，全仓门禁动态 `port: 0`）
- **Architecture Reference**: [KAIWU_V36_ARCHITECTURE.md](../../../KAIWU_V36_ARCHITECTURE.md)

---

## 1. 本批核心目标、非目标与绝对红线

### 1.1 本批目标（Wave 3 + Wave 4 彻底打通开物 v3.6 Phase 1 终极闭环）
1. **打破“两张皮”的路线 B 收敛版单旗舰闭环**：
   - 将黄金标杆旗舰 **`flagship-veltrix-revenue`** 升级为 `format: 'v36-dual'`：
     - 无框架纯 TS 行为内核暂孵化于 `packages/registry/src/internal/{theme-engine,layout-engine,veltrix-metrics}.ts`（严守 Phase 2 才拆独立包的纪律）；
     - 唯一 React 19 + Tailwind/CSS 视图层落盘于 `packages/registry/src/components/veltrix-revenue-dashboard/`，严守 **DOM 属性写入者唯一铁律**（纯内核仅经 `Element.animate` / 独立叶子 `ref` 执行 FLIP 与数字缓动，严禁逐帧 `setState`、严禁私自增删 React 托管子节点）；
     - 升级 `@kaiwu/compiler`（接入 `@kaiwu/fonts` 子集内联），从同一份 React 真源产出两份独立可运行产物：
       - **产物 1（React 源码工程）**：完整可直接 `tsc --noEmit` + `vite build` 的干净 TSX + 可编辑 TS 内核工程，0 编辑器/IR/门禁胶水污染；
       - **产物 2（离线单文件 HTML）**：支持 `mode: 'csr' | 'prerender'`（默认 `'csr'` 无水合闪烁）+ `fontMode: 'inline' | 'link' | 'none'`，零外链离线独立打开运行；
     - 其余 31 套存量模板原样走 `legacy-html` 兼容通道，零破坏。
2. **`domain-visual`（`V-Gate` 视觉构图门禁：严格三层解耦）**：
   - 新增工作区包 `packages/domains/domain-visual`（`@kaiwu/domain-visual`），注册 3 条确定性规则（`V-01` 按 `Branch × Recipe × Viewport` 冻结构图约束、`V-02` 文本/表面真实对比度核查 Contrast Check、`V-03` 文本裁切与零尺寸交互控件拦截），总规则数 `17 → 20`；
   - **L2 视觉审查与签收出 `admit()`**：`@kaiwu/verifier` 支持按需产出多态截图矩阵与 `visual-report.json`；`node-store` + Workbench API + UI 补齐 `POST /api/v1/projects/:id/visual-review` 签收接口，**Visual Critic / 审图永不生成工程 `PASS`**。
3. **`LOCKED` 物理隔离（废弃 Shadow DOM）+ 防“自改卷子” + 3 轮/同签名 2 轮熔断器**：
   - `flagship-veltrix-revenue/contract.json` 将 `eu_L2_vx_hero_mrr` 与 `eu_L2_vx_pipeline` 显式升级为 `mutable: 'LOCKED'`，同 Grid 内的 `eu_L2_vx_kpi_primary` 等保持 `OPEN`；
   - 编译期 **AST CSS 禁改黑名单** + 固定层序 `@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;`（锁区保护层置后）+ `@scope ([data-eu-id="<target>"]) to ([data-eu-mutable="LOCKED"])`；
   - **防“自改卷子”权限隔离**：`actorRole === 'patch_agent'`（默认）严禁删除/修改/削弱 `assertions`、`fsm` 预期或 `edges[].replayPlan`（返回 `ASSERTION_TAMPER_FORBIDDEN`）；
   - **沙盒锁区几何与哨兵实测拒收**：新增 `locked-geometry` 探针测量全部 `LOCKED` 节点 `DOMRect`、计算样式、中心命中遮挡及文档/滚动/Proxy 哨兵；哪怕源码未改锁区，兄弟卡片文字增高挤压同 Grid 内锁区产生 `> 0.5px` 位移即判定 `LOCKED_GEOMETRY_DRIFT` 拒收并回滚；
   - **Patch ↔ Verify 熔断器**：同一失败签名连续 **2 轮** 或总计达 **3 轮** 未收敛即刻熔断并自动回滚至最近一次通过版本。
4. **Wave 4 性能实测基准 + 保守 Tier 1 增量复用对照证伪开放 + 清单去自引用**：
   - 同机实测对比 `legacy-vanilla` vs `v36-react-csr` vs `v36-react-prerender` 字节、首帧、首交互与 FLIP 帧耗时；
   - 实现保守 **Tier 1 局部复用**（踢出 `typography`、阴影及共享 Shader/FSM 依赖，仅允许读写闭包严格不相交的纯非几何 `surface` 色彩变更 + 哨兵零漂移校验；`productionExport` 强制 Tier 2 全量），并经 **Tier 1 vs Tier 2 全量对照证伪** 0 假阴性才启用；
   - 解决 `manifest.json` 自引用：先对 `flagship-veltrix-revenue` 双产物全量 Tier 2 取证签发并持久化 `witness.json`，最后写入 `manifest.json` 的 `witnessFile` 字段。

### 1.2 明确非目标（严防范围蔓延）
- **不拆分**独立 `@kaiwu/theme-engine` 与 `@kaiwu/layout-engine` 包（留待 Phase 2 达 ≥2 套不同结构旗舰 0 特判复用后再拆）；
- **不重写**其余 31 套 `legacy-html` 存量模板；
- **不做** WebGPU、视频全链路解剖与自动多轮多模态 Critic 博弈。

### 1.3 绝对不可破坏红线
1. **3 处历史只读旧仓零改动**（`开物v3.3`、`开物v3.2代码审查`、`开物v3.5`）；
2. **Wave 1-2 已建立的 14 项门禁与 157 项单测零回退**（仅按规则总数 `17 → 20` 合理同步测试期望，严禁削弱任何已有反向拒绝用例）；
3. **三域物理隔离 + 零外链离线自包含 + Ed25519 写域外信任根 + 浏览器打包零 `node:*` 泄漏**；
4. **`integrity.ts` 规则约束**：所有新规则（`V-01/02/03`）必须在检查 `observation === null` 之前先读取全部 `thresholds` 键，且与 `declaredThresholdKeys` 严格双射！

---

## 2. 全量零省略数据 Schema 与接口契约（4 路必须 100% 严格一致）

### 2.1 `packages/core-contracts/src/contract.ts` 增量冻结
- `DomainIdSchema` 更新为：`z.enum(['uiux', 'web', '3d', 'kit', 'visual'])`；
- `BranchIdSchema` 保持不变（`domain-visual` 横切绑定于全部 Branch，其 `DomainPack.branch` 设为主默认 `'APP_WORKBENCH'` 并在 `GN-02` 槽位校验中不阻塞非 APP 分支）；
- `PatchActorRoleSchema`：
  ```ts
  export const PatchActorRoleSchema = z.enum(['patch_agent', 'gate_admin', 'human']);
  export type PatchActorRole = z.infer<typeof PatchActorRoleSchema>;

  export const StylePatchSchema = z.object({
    targetEuId: z.string().min(1),
    css: z.string().min(1).max(32_768),
  });
  export type StylePatch = z.infer<typeof StylePatchSchema>;
  ```
- `ChangeInputEUSchema` 新增可选字段（100% 向后兼容旧输入）：
  - `actorRole: PatchActorRoleSchema.default('patch_agent')`
  - `stylePatches: z.array(StylePatchSchema).default([])`
  - `edgePatches: z.array(z.object({ op: z.enum(['add', 'update', 'remove']), edgeId: z.string().min(1), edge: CausalEdgeSchema.optional() })).default([])`（用于测试与拦截 `patch_agent` 篡改/删除因果边及 `replayPlan`！）

### 2.2 `packages/core-contracts/src/domain-pack.ts` 增量冻结
- `ProbeCapability` 扩充 3 项（共 13 项）：
  ```ts
  export type ProbeCapability =
    | 'static-ast' | 'viewport-layout' | 'token-computed' | 'fsm-replay'
    | 'keyboard-focus' | 'scroll-monotonic' | 'webgl-budget' | 'webgl-context-loss'
    | 'reduced-motion' | 'kit-extremes'
    | 'visual-composition' | 'visual-contrast' | 'locked-geometry';
  ```

### 2.3 `packages/core-contracts/src/policy.ts` & `policies/kaiwu-policies.json` 增量冻结
- `KaiwuPolicySchema` 新增冻结视觉构图矩阵字段（带默认兼容值，计入 `policyHash → ruleSetRev`）：
  ```ts
  export const VisualCompositionBudgetSchema = z.object({
    max_header_ratio: z.number().positive().max(1),
    max_first_fold_doc_ratio: z.number().positive(),
  });
  export type VisualCompositionBudget = z.infer<typeof VisualCompositionBudgetSchema>;
  ```
  - `KaiwuPolicySchema` 增加：`visualBudgetsByBranch: z.record(BranchIdSchema, VisualCompositionBudgetSchema).default({ APP_WORKBENCH: { max_header_ratio: 0.10, max_first_fold_doc_ratio: 1.45 }, NARRATIVE_SITE: { max_header_ratio: 0.25, max_first_fold_doc_ratio: 25 }, SPATIAL_3D: { max_header_ratio: 0.25, max_first_fold_doc_ratio: 25 }, WIDGET_ASSET: { max_header_ratio: 0.30, max_first_fold_doc_ratio: 4 } })`
  - `policies/kaiwu-policies.json` 中同时为 `standard_v36` 与 `flagship_strict_v36` 显式写入完整 `visualBudgetsByBranch`（`flagship_strict_v36` 对 `APP_WORKBENCH` 冻结 `max_header_ratio: 0.10, max_first_fold_doc_ratio: 1.25`）。

### 2.4 `packages/core-contracts/src/witness.ts` 增量冻结
新增 3 个可选测量块（兼容旧 3.5/3.6-w12 观测反序列化，Wave 3-4 Verifier 全量采集）：
```ts
export const VisualCompositionProbeSchema = z.object({
  viewport: z.enum(['1440x900', '768x1024', '390x844']),
  viewportHeight: z.number().positive(),
  docHeight: z.number().nonnegative(),
  headerHeight: z.number().nonnegative(),
  headerRatio: z.number().nonnegative(),
  firstFoldDocRatio: z.number().nonnegative(),
  clippedTextEuIds: z.array(z.string()),
  zeroSizeInteractiveCount: z.number().int().nonnegative(),
});
export type VisualCompositionProbe = z.infer<typeof VisualCompositionProbeSchema>;

export const ContrastViolationSchema = z.object({
  euId: z.string(),
  textPreview: z.string(),
  ratio: z.number().nonnegative(),
  required: z.number().positive(),
  isLargeText: z.boolean(),
  foreground: z.string(),
  background: z.string(),
});
export type ContrastViolation = z.infer<typeof ContrastViolationSchema>;

export const VisualContrastProbeSchema = z.object({
  checkedNodes: z.number().int().nonnegative(),
  minObservedRatio: z.number().nonnegative().nullable(),
  violations: z.array(ContrastViolationSchema),
});
export type VisualContrastProbe = z.infer<typeof VisualContrastProbeSchema>;

export const ElementRectSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});

export const LockedNodeSentinelSchema = z.object({
  euId: z.string(),
  rect: ElementRectSchema,
  styleSignature: z.string(),
  hitTestable: z.boolean(),
});

export const LockedGeometrySnapshotSchema = z.object({
  viewport: z.enum(['1440x900', '768x1024', '390x844']),
  docWidth: z.number().nonnegative(),
  docHeight: z.number().nonnegative(),
  lockedNodes: z.array(LockedNodeSentinelSchema),
  scrollAnchors: z.array(z.object({ id: z.string(), top: z.number(), height: z.number() })),
  proxies: z.array(z.object({ id: z.string(), rect: ElementRectSchema })),
  sentinelDigest: z.string().regex(/^sha256:[0-9a-f]{64}$/),
});
export type LockedGeometrySnapshot = z.infer<typeof LockedGeometrySnapshotSchema>;
```
- `RuntimeObservationSchema` 新增可选字段：
  - `visualComposition?: VisualCompositionProbe[]`
  - `visualContrast?: VisualContrastProbe | null`
  - `lockedGeometry?: LockedGeometrySnapshot[]`
  - `reusedProbes?: string[]`
  - `reusedFromObservationHash?: string | null`
  - `visualShots?: Array<{ label: string; file: string; sha256: string }>`
- `ScopedProofWitnessSchema` 新增可选字段（带默认值）：
  - `reusedProbes: z.array(z.string()).default([])`
  - `parentObservationHash: z.string().regex(/^sha256:[0-9a-f]{64}$/).nullable().default(null)`

### 2.5 `packages/core-contracts/src/protocol.ts`
- `KAIWU_VERSION = '3.6.0-phase1'`
- 其余常量保持 `KAIWU_PROTOCOL_VERSION = 'kaiwu-3.6'`, `DEFAULT_CONTROL_PORT = 4360`, `DEFAULT_PREVIEW_PORT = 4361`。

### 2.6 `packages/kernel` 新增核心纯函数与导出（`packages/kernel/src/index.ts`）
1. **CSS / AST 局部 Patch 守卫** (`src/operators/patch-guard.ts`)：
   ```ts
   export interface StylePatchAuditResult {
     ok: boolean;
     violations: Array<{ code: 'FORBIDDEN_GLOBAL_SELECTOR' | 'FORBIDDEN_AT_RULE' | 'FORBIDDEN_IMPORTANT' | 'FORBIDDEN_SHARED_TOKEN_OVERRIDE' | 'FORBIDDEN_EXTERNAL_URL' | 'FORBIDDEN_SCRIPT_INJECTION' | 'LOCKED_TARGET'; detail: string }>;
     scopedCss: string; // 自动封装 @layer patch-eu { @scope ([data-eu-id="..."]) to ([data-eu-mutable="LOCKED"]) { ... } }
   }
   export function auditAndScopeStylePatch(input: { contract: EUContractGraph; targetEuId: string; css: string }): StylePatchAuditResult;
   ```
2. **沙盒锁区几何漂移评估器** (`src/operators/locked-geometry.ts`)：
   ```ts
   export interface LockedDriftResult {
     ok: boolean;
     maxDriftPx: number;
     drifts: Array<{ viewport: string; euId: string; code: 'LOCKED_RECT_DRIFT' | 'LOCKED_STYLE_DRIFT' | 'LOCKED_OCCLUDED' | 'LOCKED_MISSING'; detail: string; deltaPx?: number }>;
   }
   export function evaluateLockedGeometryDrift(baseline: LockedGeometrySnapshot[], candidate: LockedGeometrySnapshot[], tolerancePx?: number): LockedDriftResult;
   ```
3. **Patch ↔ Verify 熔断器** (`src/operators/patch-circuit-breaker.ts`)：
   ```ts
   export interface CircuitBreakerState {
     projectId: string;
     maxRounds: number;          // 默认 3
     maxRepeatedSignature: number; // 默认 2
     lastPassedRevision: string | null;
     lastPassedContract: EUContractGraph | null;
     attempts: Array<{ round: number; revision: string; failureSignature: string | null; passed: boolean }>;
     halted: boolean;
     haltReason: 'CIRCUIT_BREAKER_REPEATED_SIGNATURE' | 'CIRCUIT_BREAKER_MAX_ROUNDS' | null;
   }
   export function computeFailureSignature(witness: Pick<ScopedProofWitness, 'ruleResults'> & { extraErrorCodes?: string[] }): string;
   export function createPatchCircuitBreaker(input: { projectId: string; lastPassedContract?: EUContractGraph | null; maxRounds?: number; maxRepeatedSignature?: number }): CircuitBreakerState;
   export function recordPatchVerificationAttempt(state: CircuitBreakerState, input: { revision: string; contract: EUContractGraph; witness: ScopedProofWitness; extraErrorCodes?: string[] }): { nextState: CircuitBreakerState; action: 'PASS_COMMIT' | 'CONTINUE_PATCH' | 'HALT_AND_ROLLBACK'; rollbackContract: EUContractGraph | null };
   ```
4. **保守 Tier 1 增量复用规划器** (`src/operators/reuse-planner.ts`)：
   ```ts
   export interface ReusePlanDecision {
     tier: 'tier0_readjudicate' | 'tier1_partial' | 'tier2_full';
     reason: string;
     probesToRun: ProbeCapability[];
     probesEligibleForReuse: ProbeCapability[];
   }
   export function planVerificationTier(input: {
     baseContract: EUContractGraph;
     nextContract: EUContractGraph;
     change?: ChangeInputEU;
     prevObservation: RuntimeObservation | null;
     isProductionExport: boolean;
     policyChanged?: boolean;
     htmlStructureChanged?: boolean;
   }): ReusePlanDecision;
   ```
   - **严格保守规则**：
     - `isProductionExport || policyChanged || htmlStructureChanged || !prevObservation` → `tier2_full`；
     - `computeVisualContractHash(base) === computeVisualContractHash(next)` → `tier0_readjudicate`；
     - `change` 存在且 `nodePatches.length === 0 && (change.edgePatches?.length ?? 0) === 0 && (change.stylePatches?.length ?? 0) === 0 && change.atomPatches.length > 0`：
       - 若任一 `atomPatch.section !== 'surface'`（**`typography`、`layout`、`motion`、`spatial3d`、`narrative` 全部踢出！**）→ `tier2_full`；
       - 若任一 `atomPatch.atomId` 或对应 `cssVar` 命中阴影/光晕/框模型正则 `/shadow|glow|blur|border-width|padding|margin|gap|radius|font|line-height|size/i` → `tier2_full`；
       - 若任一被改 Atom 的 `usedBy` 节点中存在 `mutable === 'LOCKED'`、`spatial` 非空、`fsm` 非空，或作为任一 `edges` 的 `sourceEuId/targetEuId`（读依赖闭包相交或未知依赖）→ `tier2_full`；
       - 仅全部通过时返回 `tier1_partial`，`probesToRun: ['static-ast', 'viewport-layout', 'token-computed', 'visual-composition', 'visual-contrast', 'locked-geometry']`，`probesEligibleForReuse: ['fsm-replay', 'keyboard-focus', 'scroll-monotonic', 'webgl-budget', 'webgl-context-loss', 'reduced-motion']`；
       - 任何无法静态证明不相交的情况，一律返回 `tier2_full`！
5. **`NodeRevisionStore` 新增方法** (`packages/kernel/src/node-store.ts`)：
   - `updateVisualReviewAtomic(input: { projectId: string; expectedRevision: string; review: VisualReviewRecord }, reAdjudicate: ReAdjudicate): Promise<{ contract: EUContractGraph; witness: AdjudicatedWitness | null }>`。
   - `patch.ts` 扩展：新增错误码 `'ASSERTION_TAMPER_FORBIDDEN'` 与 `'STYLE_PATCH_FORBIDDEN'`；当 `change.actorRole === 'patch_agent'`（默认）且 `nodePatches` 修改了 `assertions`/`fsm` 或 `edgePatches` 修改/删除了任何边时，直接返回 `{ ok: false, code: 'ASSERTION_TAMPER_FORBIDDEN', ... }`；校验所有 `stylePatches` 经 `auditAndScopeStylePatch`。

---

## 3. 100% 互斥文件归属矩阵与合入顺序

| 分支名 | Agent / 模型 | 独占写白名单（100% 物理互斥） | 合入顺序 |
| :--- | :--- | :--- | :---: |
| `ctrl-v36-wave3-4`（管控总管） | Antigravity | 根 `package.json`（scripts）+ `pnpm install` + 跨包合入胶水微调 + 全量验收 + 性能基准实跑 | 基线 & 集成 |
| `w34-contracts-kernel` | Codex (`gpt-6.2-sol max`) | `packages/core-contracts/**`, `packages/kernel/**` | **#1** |
| `w34-visual-verifier` | Codex (`gpt-6.2-sol max`) | `packages/domains/**`, `packages/verifier/**` | **#2** |
| `w34-veltrix-compiler` | Antigravity | `packages/registry/**`, `packages/compiler/**`, `apps/workbench/templates/v34/flagship-veltrix-revenue/contract.json` | **#3** |
| `w34-server-ui-gate` | Codex (`gpt-6.2-sol max`) | `apps/workbench/server/**`, `apps/workbench/src/**`, `apps/workbench/package.json`, `apps/workbench/templates/v34/manifest.json`, `packages/mcp-server/**`, `scripts/**`, `tests/**` | **#4** |

> **越界零容忍**：每个分支只能读写自己白名单路径，严禁触碰历史只读旧仓。
