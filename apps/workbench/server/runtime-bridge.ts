import {
  ChangeInputEUSchema,
  DEFAULT_CONTROL_PORT,
  EUContractGraphSchema,
  FORBIDDEN_TREE_KIND_PREFIXES,
  ScopedProofWitnessSchema,
  hashCanonical,
  type AdjudicatedWitness,
  type AdmissionStatus,
  type ArtDirectionRecipe,
  type ChangeInputEU,
  type ComponentManifest,
  type DomainId,
  type EUContractGraph,
  type EngineeringVerdict,
  type Eu3Projection,
  type EuAssemblyDocument,
  type EuAssemblyVerificationReport,
  type KaiwuFrozenSkinId,
  type KaiwuPermissions,
  type ParamValue,
  type PolicyId,
  type RuleEvaluationResult,
  type ScopedProofWitness,
  type SparseDeltaLedger,
  type VisualReviewStatus,
} from '@kaiwu/core-contracts';
import type { Eu3BaselineComponentManifest } from '@kaiwu/registry/eu3-baseline';
import { cloneSeedProjects } from '../src/fixtures/seed-projects.js';
import {
  SEED_COMPONENTS,
  SEED_RECIPE_LIST,
  SEED_RECIPES,
  findSeedComponent,
} from '../src/fixtures/seed-registry.js';
import { renderComponentPreviewHtml, renderContractPreviewHtml } from './preview-renderer.js';
import { WorkbenchHttpError } from './security.js';
import type { TemplateManifestEntry } from './v34-templates.js';

export const BLOCKED_PERMISSIONS: KaiwuPermissions = { preview: false, stagingShare: false, productionExport: false };

export interface VerifyProjectOptions {
  forceRebuild?: boolean;
  policyId?: PolicyId;
}

export interface VisualReviewRequest {
  expectedRevision: string;
  status: Exclude<VisualReviewStatus, 'PENDING'>;
  reviewer: string;
  notes: string;
}

export type ProjectFormat = TemplateManifestEntry['format'] | 'eu3-assembly' | 'standalone-html';
export type ProjectTier = TemplateManifestEntry['tier'] | 'eu3_assembly';

export interface ProjectListItem {
  projectId: string;
  title: string;
  revision: string;
  primaryBranch: EUContractGraph['primaryBranch'];
  activeDomains: EUContractGraph['activeDomains'];
  admission: ScopedProofWitness['admission'];
  openAssumptions: number;
  updatedAt: string;
  group: string;
  tier: ProjectTier;
  sortOrder: number;
  format: ProjectFormat;
  contentDigest?: string;
  policyId: PolicyId;
  engineering: EngineeringVerdict;
  visual: VisualReviewStatus;
  permissions: KaiwuPermissions;
  witnessVerifiedOffline: boolean;
}

export interface WorkbenchProjectDetail {
  contract: EUContractGraph;
  latestWitness: ScopedProofWitness | null;
  witnessVerifiedOffline?: boolean;
  format?: ProjectFormat;
  policyId?: PolicyId;
  eu3Projection?: Eu3Projection | null;
  eu3Report?: EuAssemblyVerificationReport | null;
  assemblyDocument?: EuAssemblyDocument | null;
}

export interface WorkbenchBackendDeps {
  listProjects(): Promise<ProjectListItem[]>;
  getWholeWork?(projectId: string): Promise<import('@kaiwu/registry').WholeWork | undefined>;
  getProject(projectId: string): Promise<WorkbenchProjectDetail | null>;
  patchProject(
    projectId: string,
    change: ChangeInputEU,
    context?: { controlOrigin?: string },
  ): Promise<{
    contract: EUContractGraph;
    deltaLedger: SparseDeltaLedger;
    previewHtml: string;
    artifactHash: string;
  }>;
  verifyProject(projectId: string, options?: VerifyProjectOptions): Promise<{
    witness: AdjudicatedWitness;
    durationMs: number;
    consoleErrorCount?: number;
    witnessVerifiedOffline?: boolean;
  }>;
  submitVisualReview(projectId: string, review: VisualReviewRequest): Promise<{
    contract: EUContractGraph;
    witness: AdjudicatedWitness;
    witnessVerifiedOffline: boolean;
    permissions: KaiwuPermissions;
  }>;
  manageAssumptions(input: {
    projectId: string;
    expectedRevision: string;
    action: 'confirm' | 'confirm_all' | 'reset';
    assumptionId?: string;
  }): Promise<{ contract: EUContractGraph; witness: AdjudicatedWitness | null; witnessVerifiedOffline?: boolean }>;
  listRegistry(query: {
    category?: string;
    tier?: string;
    q?: string;
  }): Promise<{
    components: ComponentManifest[];
    recipes: ArtDirectionRecipe[];
    eu3Baseline?: readonly Eu3BaselineComponentManifest[];
    works?: readonly import('@kaiwu/registry').WholeWork[];
  }>;
  exportArtifact(input: {
    projectId?: string;
    componentId?: string;
    paramOverrides?: Record<string, ParamValue>;
    target: 'react-source' | 'single-file-html';
  }): Promise<{
    target: string;
    files: Array<{ path: string; content: string }>;
    artifactHash: string;
  }>;
  renderPreviewHtml(
    projectId: string,
    context?: { controlOrigin?: string; mode?: 'light' | 'dark'; skin?: KaiwuFrozenSkinId },
  ): Promise<{ html: string; artifactHash: string; revision: string } | null>;
  getHealthMeta?: () => Promise<{
    activeDomains: DomainId[];
    registeredRules: number;
    registryCount: number;
    policyIds?: PolicyId[];
    trustRootKeyId?: string;
  }>;
}

interface StoredProjectState {
  contract: EUContractGraph;
  latestWitness: AdjudicatedWitness | null;
  updatedAt: string;
}

function nextRevisionString(current: string): string {
  const match = /^rev-(\d+)$/.exec(current);
  if (match && match[1]) {
    const nextNum = Number(match[1]) + 1;
    return `rev-${String(nextNum).padStart(4, '0')}`;
  }
  return `${current}.1`;
}

function evaluateStaticContractRules(contract: EUContractGraph): RuleEvaluationResult[] {
  const results: RuleEvaluationResult[] = [];
  const nodeMap = new Map(contract.nodes.map((n) => [n.id, n]));

  // GN-01: 树结构、无环、度 <= 7、禁前缀
  const gn01Violations: string[] = [];
  for (const node of contract.nodes) {
    if (node.childrenIds.length > 7) {
      gn01Violations.push(node.id);
    }
    if (FORBIDDEN_TREE_KIND_PREFIXES.some((prefix) => node.nodeKind.startsWith(prefix))) {
      gn01Violations.push(node.id);
    }
    for (const childId of node.childrenIds) {
      const child = nodeMap.get(childId);
      if (!child || child.parentId !== node.id) {
        gn01Violations.push(node.id);
      }
    }
  }
  results.push({
    ruleId: 'GN-01',
    domain: 'general',
    name: 'EU 语义树拓扑与合法节点类型',
    severity: 'BLOCKER',
    verdict: gn01Violations.length === 0 ? 'PASS' : 'FAIL',
    metric: `nodes=${contract.nodes.length}, violations=${gn01Violations.length}`,
    detail:
      gn01Violations.length === 0
        ? '双向 parent/children 一致，度 <= 7，零非法事件节点。'
        : '存在父子索引失配、出度超限或非法节点类型。',
    violatedNodeIds: Array.from(new Set(gn01Violations)),
    thresholdsUsed: ['maxDegree=7'],
    falsificationTarget: gn01Violations.length === 0 ? null : 'implementation_conformance',
  });

  // GN-02: 槽位唯一性
  const seenSlots = new Set<string>();
  const dupSlots: string[] = [];
  for (const node of contract.nodes) {
    if (node.templateSlot) {
      if (seenSlots.has(node.templateSlot)) {
        dupSlots.push(node.id);
      }
      seenSlots.add(node.templateSlot);
    }
  }
  results.push({
    ruleId: 'GN-02',
    domain: 'general',
    name: '模板槽位唯一性与域声明完备',
    severity: 'BLOCKER',
    verdict: dupSlots.length === 0 ? 'PASS' : 'FAIL',
    metric: `slots=${seenSlots.size}, duplicates=${dupSlots.length}`,
    detail: dupSlots.length === 0 ? '全部模板槽位唯一。' : '发现重复模板槽位绑定。',
    violatedNodeIds: dupSlots,
    thresholdsUsed: ['uniqueTemplateSlots=true'],
    falsificationTarget: dupSlots.length === 0 ? null : 'implementation_conformance',
  });

  // GN-03: 7 区段原子双索引等价
  const atomViolations: string[] = [];
  const allAtoms = new Map<string, string[]>();
  for (const section of [
    contract.atoms.surface,
    contract.atoms.typography,
    contract.atoms.layout,
    contract.atoms.motion,
    contract.atoms.spatial3d,
    contract.atoms.narrative,
    contract.atoms.evidence,
  ]) {
    for (const [atomId, entry] of Object.entries(section)) {
      allAtoms.set(atomId, entry.usedBy);
    }
  }
  for (const node of contract.nodes) {
    for (const ref of node.atomRefs) {
      const users = allAtoms.get(ref);
      if (!users || !users.includes(node.id)) {
        atomViolations.push(node.id);
      }
    }
  }
  results.push({
    ruleId: 'GN-03',
    domain: 'general',
    name: '7 区段原子单源双索引等价',
    severity: 'BLOCKER',
    verdict: atomViolations.length === 0 ? 'PASS' : 'FAIL',
    metric: `atoms=${allAtoms.size}, mismatches=${atomViolations.length}`,
    detail: atomViolations.length === 0 ? 'atomRefs 与 usedBy 双向一致。' : '存在失配的原子引用索引。',
    violatedNodeIds: Array.from(new Set(atomViolations)),
    thresholdsUsed: ['bidirectionalAtomIndex=true'],
    falsificationTarget: atomViolations.length === 0 ? null : 'implementation_conformance',
  });

  // GN-04: 未决区与假设守恒
  const blockingUnresolved = contract.unresolvedRegions.filter((r) => r.blocksRelease);
  results.push({
    ruleId: 'GN-04',
    domain: 'general',
    name: '未决阻断区与存量锁定守恒',
    severity: 'BLOCKER',
    verdict: blockingUnresolved.length === 0 ? 'PASS' : 'FAIL',
    metric: `unresolvedBlocking=${blockingUnresolved.length}, openAssumptions=${contract.assumptions.filter((a) => a.status === 'open').length}`,
    detail:
      blockingUnresolved.length === 0
        ? '无阻断级未决区域。'
        : '存在尚未解决的阻断区域，禁止准入。',
    violatedNodeIds: [],
    thresholdsUsed: ['maxBlockingUnresolved=0'],
    falsificationTarget: blockingUnresolved.length === 0 ? null : 'input_assumption',
  });

  // 运行时域规则：在 stub 模式下诚实返回 UNKNOWN（绝不硬编码 PASS 冒充 Playwright 实机探针！）
  const runtimeCatalog: Array<{ ruleId: string; domain: DomainId; name: string }> = [
    { ruleId: 'UI-01', domain: 'uiux', name: '1440/768/390 三视口零横向溢出' },
    { ruleId: 'UI-02', domain: 'uiux', name: '计算样式 Token 消费与 Reduced Motion 覆盖' },
    { ruleId: 'UI-03', domain: 'uiux', name: 'FSM 交互回放与键盘焦点环归还' },
    { ruleId: 'UI-04', domain: 'uiux', name: '零位图贴皮、唯一 EU 绑定与零禁用文案' },
    { ruleId: 'WB-01', domain: 'web', name: '滚动叙事章节进度单调递增与触底' },
    { ruleId: 'WB-02', domain: 'web', name: '多断点文本无遮挡与零横向溢出' },
    { ruleId: 'S3D-01', domain: '3d', name: '全局单 WebGL Context 预算守卫' },
    { ruleId: 'S3D-02', domain: '3d', name: 'DrawCall/三角面预算与离屏暂停清理' },
    { ruleId: 'S3D-03', domain: '3d', name: 'Tier 2 DOM Proxy 投影漂移 <= 2.0px' },
    { ruleId: 'S3D-04', domain: '3d', name: 'webglcontextlost 300ms 2D 回退与降级归零' },
    { ruleId: 'KT-01', domain: 'kit', name: '活体组件 min/default/max 极值滑块鲁棒性' },
    { ruleId: 'KT-02', domain: 'kit', name: '活体组件零全局样式泄漏' },
  ];

  for (const item of runtimeCatalog) {
    if (!contract.activeDomains.includes(item.domain)) {
      results.push({
        ruleId: item.ruleId,
        domain: item.domain,
        name: item.name,
        severity: 'BLOCKER',
        verdict: 'NOT_APPLICABLE',
        metric: 'domain_inactive',
        detail: `项目未激活 ${item.domain} 领域包。`,
        violatedNodeIds: [],
        thresholdsUsed: [],
        falsificationTarget: null,
      });
      continue;
    }

    results.push({
      ruleId: item.ruleId,
      domain: item.domain,
      name: item.name,
      severity: 'BLOCKER',
      verdict: 'UNKNOWN',
      metric: 'runtime_observation=null',
      detail: '尚未挂载独立 Playwright 证伪子进程，严格遵循诚实门禁输出 UNKNOWN 并阻断放行。',
      violatedNodeIds: [],
      thresholdsUsed: ['requireRuntimeObservation=true'],
      falsificationTarget: 'evaluator_behavior',
    });
  }

  return results;
}

function computeAdmission(
  ruleResults: RuleEvaluationResult[],
  contract: EUContractGraph,
): AdmissionStatus {
  const hasBlockingRule = ruleResults.some(
    (r) => r.verdict === 'FAIL' || r.verdict === 'UNKNOWN',
  );
  if (hasBlockingRule || contract.unresolvedRegions.some((u) => u.blocksRelease)) {
    return 'BLOCKED';
  }
  const openAssumptions = contract.assumptions.filter((a) => a.status === 'open').length;
  return openAssumptions > 0 ? 'PROVISIONAL' : 'RELEASE_READY';
}

function generateReactSourceFiles(
  title: string,
  recipeId: 'pro-workbench' | 'tactile-editorial',
  componentManifest?: ComponentManifest,
  paramOverrides?: Record<string, ParamValue>,
): Array<{ path: string; content: string }> {
  const recipe = SEED_RECIPES[recipeId];
  const cssLines = [
    ':root {',
    ...Object.entries(recipe.modes.light).map(([k, v]) => `  ${k}: ${v};`),
    '}',
    '[data-theme="dark"] {',
    ...Object.entries(recipe.modes.dark).map(([k, v]) => `  ${k}: ${v};`),
    '}',
    '@media (prefers-reduced-motion: reduce) {',
    '  *, *::before, *::after { animation: none !important; transition: none !important; }',
    '}',
  ].join('\n');

  const componentName = componentManifest
    ? componentManifest.slug
        .split('-')
        .map((s) => (s[0] ? s[0].toUpperCase() + s.slice(1) : ''))
        .join('')
    : 'KaiwuWorkspaceApp';

  const defaults = componentManifest
    ? Object.fromEntries(
        componentManifest.controls.map((c) => [c.key, paramOverrides?.[c.key] ?? c.defaultValue]),
      )
    : paramOverrides ?? {};

  const tsxContent = `import React from 'react';
import './kaiwu-tokens.css';

export interface ${componentName}Props {
  euId?: string;
  params?: Record<string, number | string | boolean>;
}

const DEFAULT_PARAMS = ${JSON.stringify(defaults, null, 2)} as const;

export function ${componentName}({
  euId = ${JSON.stringify(componentManifest ? `eu-${componentManifest.slug}` : 'eu-root')},
  params = DEFAULT_PARAMS,
}: ${componentName}Props) {
  return (
    <section
      data-eu-id={euId}
      style={{
        background: 'var(--kw-surface)',
        color: 'var(--kw-ink)',
        border: '1px solid var(--kw-border)',
        borderRadius: 'var(--kw-radius-md)',
        padding: '16px',
      }}
    >
      <h2 style={{ margin: '0 0 8px', fontSize: '16px' }}>${title}</h2>
      <pre style={{ margin: 0, fontFamily: 'var(--kw-font-mono)', fontSize: '12px' }}>
        {JSON.stringify({ ...DEFAULT_PARAMS, ...params }, null, 2)}
      </pre>
    </section>
  );
}
`;

  return [
    { path: 'src/styles/kaiwu-tokens.css', content: cssLines },
    { path: `src/components/${componentName}.tsx`, content: tsxContent },
  ];
}

export interface StubBackendOptions {
  controlOrigin?: string;
  customVerifier?: (contract: EUContractGraph, artifactHash: string) => Promise<ScopedProofWitness>;
}

export function createStubWorkbenchBackend(options: StubBackendOptions = {}): WorkbenchBackendDeps {
  const controlOrigin = options.controlOrigin ?? `http://127.0.0.1:${DEFAULT_CONTROL_PORT}`;
  const store = new Map<string, StoredProjectState>();
  const nowIso = new Date().toISOString();

  for (const contract of cloneSeedProjects()) {
    store.set(contract.projectId, {
      contract,
      latestWitness: null,
      updatedAt: nowIso,
    });
  }

  return {
    async listProjects() {
      return Array.from(store.values()).map((item) => ({
        projectId: item.contract.projectId,
        title: item.contract.title,
        revision: item.contract.revision,
        primaryBranch: item.contract.primaryBranch,
        activeDomains: item.contract.activeDomains,
        admission: item.latestWitness?.admission ?? 'BLOCKED',
        openAssumptions: item.contract.assumptions.filter((a) => a.status === 'open').length,
        updatedAt: item.updatedAt,
        group: '项目',
        tier: 'sample',
        sortOrder: Number.MAX_SAFE_INTEGER,
        format: 'v36-dual',
        policyId: 'standard_v36',
        engineering: 'UNKNOWN',
        visual: 'PENDING',
        permissions: { ...BLOCKED_PERMISSIONS },
        witnessVerifiedOffline: false,
      }));
    },

    async getProject(projectId) {
      const entry = store.get(projectId);
      if (!entry) return null;
      return {
        contract: structuredClone(entry.contract),
        latestWitness: entry.latestWitness ? structuredClone(entry.latestWitness) : null,
      };
    },

    async patchProject(projectId, rawChange) {
      const entry = store.get(projectId);
      if (!entry) {
        throw new WorkbenchHttpError(404, 'PROJECT_NOT_FOUND', `Project "${projectId}" was not found.`);
      }

      const parsed = ChangeInputEUSchema.safeParse(rawChange);
      if (!parsed.success) {
        throw new WorkbenchHttpError(400, 'INVALID_PATCH', 'ChangeInputEU failed schema validation.');
      }
      const change = parsed.data;
      if (change.projectId !== projectId) {
        throw new WorkbenchHttpError(400, 'PROJECT_ID_MISMATCH', 'Patch projectId does not match route parameter.');
      }
      if (change.expectedBaseRevision !== entry.contract.revision) {
        throw new WorkbenchHttpError(
          409,
          'REVISION_CONFLICT',
          `Expected revision ${change.expectedBaseRevision}, but current revision is ${entry.contract.revision}.`,
        );
      }

      const nextContract = structuredClone(entry.contract);
      const nodeMap = new Map(nextContract.nodes.map((n) => [n.id, n]));
      const writeSet = new Set(change.writeSet);
      const changedIds = new Set<string>();
      const lostIds: string[] = [];

      for (const patch of change.nodePatches) {
        if (!writeSet.has(patch.nodeId)) {
          throw new WorkbenchHttpError(
            403,
            'WRITE_SET_OUT_OF_BOUNDS',
            `Node "${patch.nodeId}" is not declared in writeSet.`,
          );
        }
        const existing = nodeMap.get(patch.nodeId);
        if (existing && existing.mutable === 'LOCKED') {
          throw new WorkbenchHttpError(
            403,
            'LOCKED_NODE_VIOLATION',
            `Node "${patch.nodeId}" is LOCKED and cannot be modified.`,
          );
        }

        if (patch.op === 'update' && existing && patch.partial) {
          Object.assign(existing, patch.partial);
          changedIds.add(existing.id);
        } else if (patch.op === 'add' && patch.node) {
          nextContract.nodes.push(patch.node);
          nodeMap.set(patch.node.id, patch.node);
          changedIds.add(patch.node.id);
        } else if (patch.op === 'remove' && existing) {
          nextContract.nodes = nextContract.nodes.filter((n) => n.id !== existing.id);
          nodeMap.delete(existing.id);
          lostIds.push(existing.id);
        }
      }

      for (const atomPatch of change.atomPatches) {
        const section = nextContract.atoms[atomPatch.section];
        const existingAtom = section[atomPatch.atomId];
        if (existingAtom) {
          existingAtom.value = atomPatch.value;
          changedIds.add(atomPatch.atomId);
        }
      }

      const baseRevision = entry.contract.revision;
      const nextRevision = nextRevisionString(baseRevision);
      nextContract.revision = nextRevision;

      // 受影响节点的已签认假设必须重新置为 open
      for (const assumption of nextContract.assumptions) {
        if (changedIds.has(assumption.euId)) {
          assumption.status = 'open';
          assumption.confirmedAt = null;
        }
        assumption.boundSnapshotRev = nextRevision;
      }

      const validated = EUContractGraphSchema.parse(nextContract);
      const rendered = renderContractPreviewHtml({ contract: validated, controlOrigin });

      const deltaLedger: SparseDeltaLedger = {
        baseRevision,
        nextRevision,
        changedIds: Array.from(changedIds),
        lostIds,
        derivedIds: [],
        unresolvedIds: validated.unresolvedRegions.map((u) => u.regionId),
        preservedLockedIds: validated.nodes.filter((n) => n.mutable === 'LOCKED').map((n) => n.id),
        opaquePreservedRefs: [...validated.opaqueArtifactRefs],
      };

      // 契约版本前进后，旧 Witness 立即失效（待重新证伪）
      entry.contract = validated;
      entry.latestWitness = null;
      entry.updatedAt = new Date().toISOString();

      return {
        contract: structuredClone(validated),
        deltaLedger,
        previewHtml: rendered.html,
        artifactHash: rendered.artifactHash,
      };
    },

    async verifyProject(projectId) {
      const entry = store.get(projectId);
      if (!entry) {
        throw new WorkbenchHttpError(404, 'PROJECT_NOT_FOUND', `Project "${projectId}" was not found.`);
      }
      const started = Date.now();
      const rendered = renderContractPreviewHtml({ contract: entry.contract, controlOrigin });

      let witness: AdjudicatedWitness;
      if (options.customVerifier) {
        witness = ScopedProofWitnessSchema.parse(
          await options.customVerifier(entry.contract, rendered.artifactHash),
        );
      } else {
        const ruleResults = evaluateStaticContractRules(entry.contract);
        const passed = ruleResults.filter((r) => r.verdict === 'PASS').length;
        const failed = ruleResults.filter((r) => r.verdict === 'FAIL').length;
        const unknown = ruleResults.filter((r) => r.verdict === 'UNKNOWN').length;
        const notApplicable = ruleResults.filter((r) => r.verdict === 'NOT_APPLICABLE').length;
        const activeRules = ruleResults.filter((r) => r.verdict !== 'NOT_APPLICABLE');
        const uncovered = ruleResults
          .filter((r) => r.verdict === 'UNKNOWN')
          .map((r) => r.ruleId);

        witness = ScopedProofWitnessSchema.parse({
          schemaVersion: '3.5.0',
          witnessId: `wit-${projectId}-${Date.now()}`,
          issuedAt: new Date().toISOString(),
          projectId,
          snapshotRevision: entry.contract.revision,
          contractHash: hashCanonical(entry.contract),
          artifactHash: rendered.artifactHash,
          ruleSetRev: 'kaiwu-stub-rules@3.5.0-p1',
          verifierRev: 'kaiwu-stub-verifier@unattached',
          assumptionRev: hashCanonical(entry.contract.assumptions),
          env: {
            chromiumVersion: 'unattached-stub',
            platform: process.platform,
            webglRenderer: 'unattached-stub',
            headless: true,
          },
          coverage: {
            totalObligations: activeRules.length,
            measuredObligations: passed + failed,
            uncoveredObligations: uncovered,
          },
          summary: {
            totalActive: activeRules.length,
            passed,
            failed,
            unknown,
            notApplicable,
          },
          ruleResults,
          admission: computeAdmission(ruleResults, entry.contract),
        });
      }

      entry.latestWitness = witness;
      entry.updatedAt = new Date().toISOString();

      return {
        witness: structuredClone(witness),
        durationMs: Math.max(1, Date.now() - started),
      };
    },

    async submitVisualReview() {
      throw new WorkbenchHttpError(422, 'VISUAL_REVIEW_REQUIRES_WITNESS', '请先取得当前产物的实机证据。');
    },

    async manageAssumptions(input) {
      const entry = store.get(input.projectId);
      if (!entry) {
        throw new WorkbenchHttpError(404, 'PROJECT_NOT_FOUND', `Project "${input.projectId}" was not found.`);
      }
      if (input.expectedRevision !== entry.contract.revision) {
        throw new WorkbenchHttpError(
          409,
          'REVISION_CONFLICT',
          `Expected revision ${input.expectedRevision}, but current revision is ${entry.contract.revision}.`,
        );
      }

      const now = new Date().toISOString();
      if (input.action === 'confirm') {
        const target = entry.contract.assumptions.find((a) => a.assumptionId === input.assumptionId);
        if (!target) {
          throw new WorkbenchHttpError(404, 'ASSUMPTION_NOT_FOUND', 'Target assumption was not found.');
        }
        target.status = 'confirmed';
        target.confirmedAt = now;
        target.boundSnapshotRev = entry.contract.revision;
      } else if (input.action === 'confirm_all') {
        for (const a of entry.contract.assumptions) {
          a.status = 'confirmed';
          a.confirmedAt = now;
          a.boundSnapshotRev = entry.contract.revision;
        }
      } else if (input.action === 'reset') {
        for (const a of entry.contract.assumptions) {
          if (!input.assumptionId || a.assumptionId === input.assumptionId) {
            a.status = 'open';
            a.confirmedAt = null;
            a.boundSnapshotRev = entry.contract.revision;
          }
        }
      }

      if (entry.latestWitness) {
        entry.latestWitness = {
          ...entry.latestWitness,
          assumptionRev: hashCanonical(entry.contract.assumptions),
          admission: computeAdmission(entry.latestWitness.ruleResults, entry.contract),
        };
      }
      entry.updatedAt = now;

      return {
        contract: structuredClone(entry.contract),
        witness: entry.latestWitness ? structuredClone(entry.latestWitness) : null,
      };
    },

    async listRegistry(query) {
      const q = (query.q ?? '').trim().toLowerCase();
      const components = SEED_COMPONENTS.filter((comp) => {
        if (query.category && comp.category !== query.category) return false;
        if (query.tier && comp.spatialTier !== query.tier) return false;
        if (q.length > 0) {
          const hay = `${comp.id} ${comp.name} ${comp.description} ${comp.category} ${comp.spatialTier}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      return {
        components,
        recipes: SEED_RECIPE_LIST,
      };
    },

    async exportArtifact(input) {
      if (input.componentId) {
        const comp = findSeedComponent(input.componentId);
        if (!comp) {
          throw new WorkbenchHttpError(404, 'COMPONENT_NOT_FOUND', `Component "${input.componentId}" was not found.`);
        }
        if (input.target === 'single-file-html') {
          const rendered = renderComponentPreviewHtml({
            manifest: comp,
            paramOverrides: input.paramOverrides,
            controlOrigin,
            revision: `comp-${comp.version}`,
          });
          return {
            target: input.target,
            files: [{ path: `${comp.slug}.offline.html`, content: rendered.html }],
            artifactHash: rendered.artifactHash,
          };
        }
        const recipeId =
          comp.category === 'tactile-3d' || comp.category === 'narrative-blocks'
            ? 'tactile-editorial'
            : 'pro-workbench';
        const files = generateReactSourceFiles(comp.name, recipeId, comp, input.paramOverrides);
        return {
          target: input.target,
          files,
          artifactHash: hashCanonical({ target: input.target, files }),
        };
      }

      const projectId = input.projectId ?? 'kaiwu-pro-workbench';
      const entry = store.get(projectId);
      if (!entry) {
        throw new WorkbenchHttpError(404, 'PROJECT_NOT_FOUND', `Project "${projectId}" was not found.`);
      }

      if (input.target === 'single-file-html') {
        const rendered = renderContractPreviewHtml({
          contract: entry.contract,
          controlOrigin,
        });
        return {
          target: input.target,
          files: [{ path: `${projectId}.offline.html`, content: rendered.html }],
          artifactHash: rendered.artifactHash,
        };
      }

      const files = generateReactSourceFiles(entry.contract.title, entry.contract.recipeId);
      return {
        target: input.target,
        files,
        artifactHash: hashCanonical({ target: input.target, files, rev: entry.contract.revision }),
      };
    },

    async renderPreviewHtml(projectId, context) {
      const effectiveControlOrigin = context?.controlOrigin ?? controlOrigin;
      if (projectId.startsWith('comp-')) {
        const slug = projectId.slice('comp-'.length);
        const comp = findSeedComponent(slug);
        if (!comp) return null;
        const rendered = renderComponentPreviewHtml({
          manifest: comp,
          controlOrigin: effectiveControlOrigin,
          revision: `comp-${comp.version}`,
        });
        return {
          html: rendered.html,
          artifactHash: rendered.artifactHash,
          revision: `comp-${comp.version}`,
        };
      }

      const entry = store.get(projectId);
      if (!entry) return null;
      const rendered = renderContractPreviewHtml({
        contract: entry.contract,
        controlOrigin: effectiveControlOrigin,
      });
      return {
        html: rendered.html,
        artifactHash: rendered.artifactHash,
        revision: entry.contract.revision,
      };
    },

    async getHealthMeta() {
      return {
        activeDomains: ['uiux', 'web', '3d', 'kit'],
        registeredRules: 16,
        registryCount: SEED_COMPONENTS.length,
      };
    },
  };
}
