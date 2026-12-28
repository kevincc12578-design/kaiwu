import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { reviewAssemblyCopy } from './eu-design-review.js';
import {
  buildEuAssemblySingleFileHtml,
  compileEuAssemblyProject,
  isEuAssemblyCompileError,
  type EuAssemblyCompileResult,
} from '@kaiwu/compiler';
import { ScopedProofWitnessSchema, Sha256DigestSchema, type EUContractGraph, type VisualReviewRecord } from '@kaiwu/core-contracts';
import {
  EU_ARCHETYPE_CATALOG,
  EU_ARCHETYPE_IDS,
  EU_ASSEMBLY_BINDING_TYPES,
  EU_ASSEMBLY_SCHEMA_VERSION,
  EU_BASELINE_LIMITS,
  EU_FUTURE_ACTIONS,
  EU3_EDGE_KINDS,
  EU3_META_SLOTS,
  KAIWU_FROZEN_SKINS,
  KAIWU_FROZEN_THEMES,
  projectAssemblyToEu3,
  validateEu3Projection,
  verifyEuAssembly,
  type Eu3Projection,
  type EuAssemblyDocument,
  type EuAssemblyIssue,
  type EuAssemblyVerificationReport,
  type EuAttributionKind,
  type KaiwuFrozenSkinId,
} from '@kaiwu/core-contracts/eu3';
import { planAssemblyRegistration } from './eu-assembly-registration.js';
import { publishEuOutputs, type EuOutputFiles } from './eu-output.js';
import { EU3_BASELINE_MANIFESTS } from '@kaiwu/registry/eu3-baseline';
import { createVerifierRunner } from '@kaiwu/verifier';
import { z } from 'zod';
import { KaiwuRuntimeError } from './runtime.js';
import { createWitnessAuthority, createWitnessKernel } from './witness-runtime.js';

export const KAIWU_V37_EU_ASSEMBLY_TOOL_NAMES = [
  'kaiwu_eu_archetypes_list',
  'kaiwu_eu_assembly_verify',
  'kaiwu_eu_assembly_compile',
] as const;

export { EU_ASSEMBLIES_SUBDIR, EU_ASSEMBLY_SUFFIX } from './eu-assembly-registration.js';

const FROZEN_SKIN_DESCRIPTIONS: Readonly<Record<KaiwuFrozenSkinId, readonly [name: string, tagline: string]>> = {
  'kaiwu-paper': ['开物宣纸', '宣纸暖白 / 墨夜黑 + 朱砂主色（默认官方皮肤）'],
  'linear-obsidian': ['深墨冷靛', '极简工程师风 · 锐利细线 + 冷靛主色'],
  'daylight-ink': ['纸墨护眼', '暖米纸 / 深咖炭 + 墨绿主色'],
};

const EDGE_KIND_DESCRIPTIONS: Readonly<Record<(typeof EU3_EDGE_KINDS)[number], string>> = {
  compose: '组成边：单父无环绝对参照层级 L0→L5 拓扑关系',
  constrain: '约束边：锁区保护（⊥_A）与空间/容量护栏约束',
  reference: '引用边：筛选栏、分段 Tab、列表行点击与抽屉/弹窗联动',
  account: '核算边：指标卡带对业务数据记录的确定性公式统计（严禁重复双计）',
  joint_verify: '联合验收边：父级容器对子单元整体协同可行性（⊥_D）联检',
};

const EDGE_BINDING_DESCRIPTIONS: Readonly<Record<(typeof EU_ASSEMBLY_BINDING_TYPES)[number], string>> = {
  header_opens_modal: '页头主动作按钮打开受控新建/提交弹窗',
  tab_filter: '分段 Tab 按字段过滤目标数据表或看板',
  filter_target: '搜索与状态筛选栏联动过滤与排序目标载体',
  row_opens_drawer: '点击数据表行或看板卡片打开右侧详情抽屉',
  modal_appends_record: '受控表单弹窗提交后向业务载体追加新记录',
  lock_protects_record: '声明锁定态记录受 ⊥_A 保护，需显式 approvalChannel 方可写操作',
  metric_accounts_records: '指标卡带按 count/sum/pending_count/blocked_count/verified_ratio 实时核算记录',
};

const ATTRIBUTION_BUCKETS: Readonly<Record<EuAttributionKind, '⊥_D' | '⊥_A' | 'H_cut' | 'H_bind'>> = {
  support_infeasible: '⊥_D',
  joint_infeasible: '⊥_D',
  action_forbidden: '⊥_A',
  update_pollution: '⊥_A',
  H_cut: 'H_cut',
  H_bind: 'H_bind',
};

export const EuArchetypesListInputSchema = z.object({
  mediaFamily: z
    .enum(['APP_WORKBENCH', 'NARRATIVE_SITE', 'SPATIAL_3D', 'GRAPHIC_DESIGN', 'EDITORIAL', 'MOTION', 'LIVE2D'])
    .optional(),
  metaSlot: z.enum(EU3_META_SLOTS).optional(),
  includeSkinCatalog: z.boolean().optional(),
  includeLimits: z.boolean().optional(),
  includeEdgeBindings: z.boolean().optional(),
}).strict();

export const EuAssemblyVerifyInputSchema = z.object({
  document: z.record(z.unknown()).optional(),
  assemblyPath: z.string().min(1).optional(),
}).strict();

export const EuAssemblyCompileInputSchema = z.object({
  document: z.record(z.unknown()).optional(),
  assemblyPath: z.string().min(1).optional(),
  target: z.enum(['react-source', 'single-file-html', 'dual']).default('dual'),
  outDir: z.string().min(1).optional(),
  fontMode: z.enum(['inline', 'link', 'external', 'none']).default('inline'),
  renderMode: z.enum(['csr', 'prerender']).default('prerender'),
  includeBridge: z.boolean().optional(),
  controlOrigin: z.string().min(1).optional(),
  skin: z.enum(KAIWU_FROZEN_SKINS).optional(),
  theme: z.enum(KAIWU_FROZEN_THEMES).optional(),
  runVerify: z.boolean().optional(),
  shotsDir: z.string().min(1).optional(),
  registerInWorkbench: z.boolean().optional(),
  expectedBaseRevision: z.string().trim().min(1).optional(),
  expectedContentDigest: Sha256DigestSchema.optional(),
  dataDir: z.string().min(1).optional(),
}).strict();

export type EuArchetypesListInput = z.infer<typeof EuArchetypesListInputSchema>;
export type EuAssemblyVerifyInput = z.infer<typeof EuAssemblyVerifyInputSchema>;
export type EuAssemblyCompileInput = z.infer<typeof EuAssemblyCompileInputSchema>;

export interface EuAssemblyToolContext {
  readonly dataDir?: string;
  readonly trustRootDir?: string;
}

function formatIssueForAgent(issue: EuAssemblyIssue) {
  return {
    code: issue.code,
    severity: issue.severity,
    epistemicStatus: issue.epistemicStatus,
    attribution: issue.attribution,
    attributionBucket: ATTRIBUTION_BUCKETS[issue.attribution],
    ...(issue.nodeEid ? { nodeEid: issue.nodeEid } : {}),
    ...(issue.edgeId ? { edgeId: issue.edgeId } : {}),
    message: issue.message,
    suggestion: issue.suggestion,
  };
}

function rejectAssembly(assemblyId: string, message: string, report: EuAssemblyVerificationReport): never {
  throw new KaiwuRuntimeError('EU_ASSEMBLY_REJECTED', message, {
    assemblyId,
    verdict: report.verdict,
    verdictLabelZh: report.stats.verdictLabelZh,
    primaryAttribution: report.stats.primaryAttribution,
    attributionCounts: report.stats.attributionCounts,
    issues: report.issues.map(formatIssueForAgent),
    designReview: reviewAssemblyCopy(null),
  });
}

function summarizeProjection(projection: Eu3Projection) {
  const slotCounts: Record<string, number> = {};
  const levelCounts: Record<string, number> = {};
  const statusCounts: Record<string, number> = {};
  const lockedUnitEids: string[] = [];

  for (const unit of projection.units) {
    slotCounts[unit.metaSlot] = (slotCounts[unit.metaSlot] ?? 0) + 1;
    levelCounts[unit.level] = (levelCounts[unit.level] ?? 0) + 1;
    statusCounts[unit.guard.status] = (statusCounts[unit.guard.status] ?? 0) + 1;
    if (unit.traits.lockGuard?.mutability === 'LOCKED') lockedUnitEids.push(unit.identity.eid);
  }

  return {
    schemaVersion: projection.schemaVersion,
    rootEid: projection.rootEid,
    unitCount: projection.units.length,
    edgeCount: projection.edges.length,
    slotCounts,
    levelCounts,
    statusCounts,
    lockedUnitEids,
  };
}

function assertSafeLocalPath(rawPath: string, fieldName: string): string {
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.includes('\0') || trimmed.startsWith('--')) {
    throw new KaiwuRuntimeError('INVALID_ARGUMENT', `Invalid ${fieldName}: ${rawPath}`);
  }
  return path.resolve(trimmed);
}

const errText = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function loadEuAssemblyDocumentInput(input: {
  readonly document?: Record<string, unknown>;
  readonly assemblyPath?: string;
}): Promise<{ readonly document: EuAssemblyDocument; readonly sourcePath: string | null }> {
  if (Boolean(input.document) === Boolean(input.assemblyPath)) {
    throw new KaiwuRuntimeError(
      'INVALID_ARGUMENT',
      input.document
        ? 'Provide either document or assemblyPath, not both.'
        : 'Provide either document (inline JSON object) or assemblyPath (.eu3.json file path).',
    );
  }
  if (input.document) return { document: input.document as unknown as EuAssemblyDocument, sourcePath: null };

  const resolvedPath = assertSafeLocalPath(input.assemblyPath!, 'assemblyPath');
  let rawText: string;
  try {
    rawText = await readFile(resolvedPath, 'utf8');
  } catch (error) {
    throw new KaiwuRuntimeError('INPUT_NOT_FOUND', `Unable to read EU assembly file "${resolvedPath}": ${errText(error)}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new KaiwuRuntimeError('INVALID_ASSEMBLY_JSON', `Invalid JSON in "${resolvedPath}": ${errText(error)}`);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new KaiwuRuntimeError('INVALID_ASSEMBLY_JSON', `EU assembly file "${resolvedPath}" must contain a top-level JSON object.`);
  }
  return { document: parsed as EuAssemblyDocument, sourcePath: resolvedPath };
}

export function runEuArchetypesList(input: EuArchetypesListInput = {}): Record<string, unknown> {
  const parsed = EuArchetypesListInputSchema.parse(input);
  const archetypes = EU_ARCHETYPE_IDS
    .map((id) => EU_ARCHETYPE_CATALOG[id])
    .filter((spec) => !parsed.metaSlot || spec.metaSlot === parsed.metaSlot)
    .map(({ archetypeId, displayName, componentName, metaSlot, defaultLevel, defaultMutability,
      rolePromise, supportContract, allowedFutureActions, falsifiers }) => ({
      archetypeId, displayName, componentName, metaSlot, defaultLevel, defaultMutability,
      rolePromise, supportContract, allowedFutureActions, falsifiers,
    }));

  return {
    schemaVersion: EU_ASSEMBLY_SCHEMA_VERSION,
    mediaFamily: parsed.mediaFamily ?? 'APP_WORKBENCH',
    totalArchetypes: archetypes.length,
    metaSlots: EU3_META_SLOTS,
    archetypes,
    futureActions: EU_FUTURE_ACTIONS,
    ...(parsed.includeLimits !== false ? { limits: EU_BASELINE_LIMITS } : {}),
    ...(parsed.includeSkinCatalog !== false
      ? {
          skins: KAIWU_FROZEN_SKINS.map((id) => {
            const [name, tagline] = FROZEN_SKIN_DESCRIPTIONS[id];
            return { id, name, tagline, themes: KAIWU_FROZEN_THEMES };
          }),
        }
      : {}),
    ...(parsed.includeEdgeBindings !== false
      ? {
          edgeKinds: EU3_EDGE_KINDS.map((kind) => ({ kind, description: EDGE_KIND_DESCRIPTIONS[kind] })),
          edgeBindings: EU_ASSEMBLY_BINDING_TYPES.map((type) => ({ type, description: EDGE_BINDING_DESCRIPTIONS[type] })),
          accountFormulas: ['count', 'sum', 'pending_count', 'blocked_count', 'verified_ratio'],
        }
      : {}),
    // Keep the template examples discoverable next to the allowed root layout.
    // These are references for an EU assembly, never extra nodes or a required skin.
    ...(archetypes.some(({ archetypeId }) => archetypeId === 'eu.work.app') ? {
      layoutPresets: [{
        id: 'ledger',
        root: { archetypeId: 'eu.work.app', config: { layout: 'ledger' } },
        requires: 'eu.subject.table',
        excludes: 'eu.subject.board',
        examplePath: 'skills/kaiwu-workbench/assets/incoming-inspection.eu3.json',
        secondaryField: {
          source: 'support.detail.metadataFields', target: 'support.table.columns[].secondaryField',
          formats: ['text', 'mono'], allowDuplicate: false,
        },
        references: [
          { projectId: 'flagship-talmo-studio', use: '指标主次与分段筛选', reuse: 'layout' },
          { projectId: 'v34-refract-crm', use: '放行比例环', reuse: 'shared', component: 'OrbitProgressGraphic' },
          { projectId: 'v34-linear-workspace', use: '编号、名称和行内状态', reuse: 'layout' },
          { projectId: 'flagship-veltrix-revenue', use: '按原记录比较数量', reuse: 'layout' },
        ],
      }],
    } : {}),
    baselineComponents: EU3_BASELINE_MANIFESTS.map(({ id, displayName, layer, metaSlot, defaultLevel, defaultMutability }) => ({
      id, displayName, layer, metaSlot, defaultLevel, defaultMutability,
    })),
  };
}

export async function runEuAssemblyVerify(input: EuAssemblyVerifyInput): Promise<Record<string, unknown>> {
  const { document: doc, sourcePath } = await loadEuAssemblyDocumentInput(EuAssemblyVerifyInputSchema.parse(input));
  const report = verifyEuAssembly(doc);
  // Never mask a useful validation error by trying to project malformed input.
  const projection = report.ok ? projectAssemblyToEu3(doc) : null;
  const projectionValidation = projection ? validateEu3Projection(projection) : { ok: false, issues: [], skipped: true };

  return {
    ok: report.ok && projectionValidation.ok,
    assemblyId: typeof doc.assemblyId === 'string' ? doc.assemblyId : '',
    revision: typeof doc.revision === 'string' ? doc.revision : '',
    ...(sourcePath ? { sourcePath } : {}),
    verdict: report.verdict,
    verdictLabelZh: report.stats.verdictLabelZh,
    summary: report.summary,
    primaryAttribution: report.stats.primaryAttribution,
    attributionCounts: report.stats.attributionCounts,
    stats: report.stats,
    issues: report.issues.map(formatIssueForAgent),
    designReview: reviewAssemblyCopy(report.ok && projectionValidation.ok ? doc : null),
    projectionValidation: {
      ok: projectionValidation.ok,
      issueCount: projectionValidation.issues.length,
      issues: projectionValidation.issues,
      ...(!projection ? { skipped: true } : {}),
    },
    projectionSummary: projection ? summarizeProjection(projection) : null,
  };
}

const toSafeSlug = (rawId: string): string =>
  rawId.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'eu-assembly';

async function verifyCompiledAssembly(options: {
  readonly doc: EuAssemblyDocument;
  readonly compiled: EuAssemblyCompileResult;
  readonly contract: EUContractGraph;
  readonly slug: string;
  readonly includeBridge?: boolean;
  readonly rawShotsDir?: string;
  readonly trustRootDir?: string;
  readonly visualReview?: VisualReviewRecord;
}) {
  const { doc, compiled, contract, slug, includeBridge, rawShotsDir, trustRootDir, visualReview } = options;
  const verifyHtml =
    compiled.singleFileHtml && !includeBridge
      ? compiled.singleFileHtml
      : await buildEuAssemblySingleFileHtml(doc, {
          includeBridge: false, renderMode: 'prerender', fontMode: 'inline',
          skin: compiled.skin, theme: compiled.theme,
        });

  const requestedShots = rawShotsDir ? assertSafeLocalPath(rawShotsDir, 'shotsDir') : undefined;
  const tempArtifactDir = await mkdtemp(path.join(tmpdir(), `kaiwu-eu-verify-${slug}-`));
  const stagedShots = requestedShots ? path.join(tempArtifactDir, 'shots') : undefined;
  try {
    if (stagedShots) await mkdir(stagedShots);
    await writeFile(path.join(tempArtifactDir, 'index.html'), verifyHtml.html, 'utf8');
    const authority = createWitnessAuthority(createWitnessKernel(), trustRootDir);
    const observation = await createVerifierRunner().runIsolated({
      contract,
      artifactDir: tempArtifactDir,
      sourceDir: tempArtifactDir,
      artifactHash: verifyHtml.artifactHash,
      ...(stagedShots ? { shotsDir: stagedShots } : {}),
      trustRootDir: authority.trustRootDir,
    });

    const witness = ScopedProofWitnessSchema.parse(
      authority.admit({
        contract, observation, artifactHash: verifyHtml.artifactHash,
        policyId: 'standard_v36', visualReview: visualReview?.artifactHash === verifyHtml.artifactHash ? visualReview : null,
      }),
    );
    const checked = authority.verify({
      witness, contract, artifactHash: verifyHtml.artifactHash,
      observation: witness.observationHash ? observation : null,
      expectedPolicyId: 'standard_v36',
    });

    const ok = checked.ok && witness.engineering === 'PASS';
    const shotsDir = requestedShots && !ok ? path.join(requestedShots, 'failed-' + randomUUID()) : requestedShots;
    const bundlePath = shotsDir ? path.join(shotsDir, 'witness-bundle.json') : undefined;
    const outputs: EuOutputFiles = new Map();
    if (stagedShots && shotsDir && bundlePath) {
      for (const file of await readdir(stagedShots)) {
        outputs.set(path.join(shotsDir, file), await readFile(path.join(stagedShots, file)));
      }
      outputs.set(bundlePath, JSON.stringify({
        witness, contract, artifactHash: verifyHtml.artifactHash,
        observation: witness.observationHash ? observation : null, expectedPolicyId: 'standard_v36',
      }));
    }
    const verification = {
      ...(bundlePath ? { bundlePath } : {}),
      artifactHash: verifyHtml.artifactHash,
      ok,
      scope: verifyHtml.renderMode === 'prerender' && verifyHtml.fontMode === 'inline' ? 'workbench-html' : 'export-html',
      verifiesOutputHtml: compiled.singleFileHtml?.artifactHash === verifyHtml.artifactHash,
      witnessVerifiedOffline: checked.ok,
      admission: witness.admission,
      engineering: witness.engineering,
      visual: witness.visual,
      witness,
      ...(shotsDir ? { shotsDir } : {}),
      observationSummary: {
        observationId: observation.observationId,
        consoleErrorCount: observation.consoleErrors.length,
        externalRequestsBlockedCount: observation.externalRequestsBlocked.length,
        viewports: observation.viewports.map((vp) => ({
          viewport: vp.viewport,
          horizontalOverflowPx: vp.horizontalOverflowPx,
          duplicateEuIdCount: vp.duplicateEuIds.length,
        })),
        visualShotCount: observation.visualShots?.length ?? 0,
      },
    };
    if (!verification.ok) {
      await publishEuOutputs(outputs);
      throw new KaiwuRuntimeError('EU_VERIFICATION_FAILED', '实机核验未通过，未发布本次产物或替换工作台工程。', {
        verification, failedRules: witness.ruleResults.filter(rule => rule.verdict === 'FAIL' || rule.verdict === 'UNKNOWN'),
      });
    }
    return { verification, observation, outputs };
  } finally {
    await rm(tempArtifactDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
  }
}

export async function runEuAssemblyCompile(
  input: EuAssemblyCompileInput,
  context: EuAssemblyToolContext = {},
): Promise<Record<string, unknown>> {
  const parsed = EuAssemblyCompileInputSchema.parse(input);
  if (parsed.expectedBaseRevision !== undefined && !parsed.registerInWorkbench) {
    throw new KaiwuRuntimeError('INVALID_ARGUMENT', 'expectedBaseRevision requires registerInWorkbench.');
  }
  if (parsed.expectedContentDigest !== undefined && !parsed.registerInWorkbench) {
    throw new KaiwuRuntimeError('INVALID_ARGUMENT', 'expectedContentDigest requires registerInWorkbench.');
  }
  const { document: doc, sourcePath } = await loadEuAssemblyDocumentInput(parsed);

  const precheck = verifyEuAssembly(doc);
  if (!precheck.ok) {
    rejectAssembly(
      doc.assemblyId ?? '',
      `装配单 "${doc.assemblyId || 'unknown'}" 联合验收未通过（${precheck.stats.verdictLabelZh}）：${precheck.summary}`,
      precheck,
    );
  }

  const projectionCheck = validateEu3Projection(projectAssemblyToEu3(doc));
  if (!projectionCheck.ok) {
    throw new KaiwuRuntimeError('EU_ASSEMBLY_REJECTED', '装配投影校验未通过，请修正后再编译。', {
      assemblyId: doc.assemblyId, issues: projectionCheck.issues,
    });
  }
  let compiled: EuAssemblyCompileResult;
  try {
    compiled = await compileEuAssemblyProject(doc, {
      target: parsed.target, fontMode: parsed.fontMode, renderMode: parsed.renderMode,
      includeBridge: parsed.includeBridge, controlOrigin: parsed.controlOrigin,
      skin: parsed.skin, theme: parsed.theme,
    });
  } catch (error) {
    if (isEuAssemblyCompileError(error)) rejectAssembly(error.assemblyId, error.message, error.report);
    throw error;
  }

  const slug = toSafeSlug(compiled.assemblyId);
  const activeDataDir = parsed.registerInWorkbench ? assertSafeLocalPath(
    parsed.dataDir ?? context.dataDir ?? process.env.KAIWU_DATA_DIR ?? path.join(process.cwd(), '.kaiwu-data', 'mcp-store'),
    'dataDir',
  ) : undefined;
  const registration = activeDataDir
    ? await planAssemblyRegistration(activeDataDir, { ...doc, skin: compiled.skin, theme: compiled.theme },
        compiled.contract, parsed.expectedBaseRevision, parsed.controlOrigin, parsed.expectedContentDigest)
    : undefined;
  const activeContract = registration?.contract ?? compiled.contract;
  const checked = parsed.runVerify
    ? await verifyCompiledAssembly({
        doc, compiled, contract: activeContract, slug, includeBridge: parsed.includeBridge,
        rawShotsDir: parsed.shotsDir, trustRootDir: context.trustRootDir, visualReview: registration?.current?.visualReview,
      })
    : undefined;
  const verification = checked?.verification;
  const outputs = checked?.outputs ?? new Map<string, string | Buffer>();
  let writtenOutDir: string | undefined;
  let reactSourceDir: string | undefined;
  let singleFileHtmlPath: string | undefined;
  let writtenFileCount = 0;

  if (parsed.outDir) {
    writtenOutDir = assertSafeLocalPath(parsed.outDir, 'outDir');

    if (compiled.reactSource) {
      reactSourceDir = parsed.target === 'dual' ? path.join(writtenOutDir, 'react-source') : writtenOutDir;
      for (const file of compiled.reactSource.files) {
        outputs.set(path.join(reactSourceDir, ...file.path.split('/')), file.content);
        writtenFileCount++;
      }
    }
    if (compiled.singleFileHtml) {
      const htmlDir = parsed.target === 'dual' ? path.join(writtenOutDir, 'single-file-html') : writtenOutDir;
      singleFileHtmlPath = path.join(htmlDir, `${slug}.standalone.html`);
      outputs.set(singleFileHtmlPath, compiled.singleFileHtml.html);
      outputs.set(path.join(htmlDir, 'index.html'), compiled.singleFileHtml.html);
      writtenFileCount += 2;
    }
  }

  if (registration) {
    const { store, commit } = registration;
    // A CSR or linked-font export is a distinct artifact. Its evidence must
    // never replace the workbench's inline, prerendered HTML witness.
    const witness = verification?.scope === 'workbench-html' ? verification.witness : undefined;
    try {
      if (witness?.observationHash && checked) await store.saveObservationAtomic(activeContract.projectId, checked.observation);
      await store.saveEuAssemblyAtomic({ ...commit, witness, publishOutputs: () => publishEuOutputs(outputs) });
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'REVISION_CONFLICT' || code === 'VISUAL_REVIEW_SCOPE_MISMATCH') {
        throw new KaiwuRuntimeError(code, '编译期间工程或签收信息已变更，请先读取最新修订。', {
          projectId: activeContract.projectId, expectedBaseRevision: commit.expectedBaseRevision,
          expectedContentDigest: parsed.expectedContentDigest,
        });
      }
      throw error;
    }
  } else {
    await publishEuOutputs(outputs);
  }

  return {
    ok: true,
    target: compiled.target,
    assemblyId: compiled.assemblyId,
    projectId: compiled.projectId,
    revision: activeContract.revision,
    skin: compiled.skin,
    theme: compiled.theme,
    artifactHash: compiled.artifactHash,
    ...(sourcePath ? { sourcePath } : {}),
    verdict: compiled.report.verdict,
    verdictLabelZh: compiled.report.stats.verdictLabelZh,
    designReview: reviewAssemblyCopy(doc),
    projectionSummary: summarizeProjection(compiled.projection),
    contractSummary: {
      projectId: activeContract.projectId,
      revision: activeContract.revision,
      rootId: activeContract.rootId,
      nodeCount: activeContract.nodes.length,
      edgeCount: activeContract.edges.length,
      primaryBranch: activeContract.primaryBranch,
    },
    ...(compiled.reactSource
      ? {
          reactSource: {
            artifactHash: compiled.reactSource.artifactHash,
            fileCount: compiled.reactSource.files.length,
            lockFileCount: compiled.reactSource.lockFileCount,
            filePaths: compiled.reactSource.files.map((f) => f.path),
            ...(reactSourceDir ? { outDir: reactSourceDir } : {}),
          },
        }
      : {}),
    ...(compiled.singleFileHtml
      ? {
          singleFileHtml: {
            artifactHash: compiled.singleFileHtml.artifactHash,
            bytes: Buffer.byteLength(compiled.singleFileHtml.html, 'utf8'),
            renderMode: compiled.singleFileHtml.renderMode,
            fontMode: compiled.singleFileHtml.fontMode,
            ...(singleFileHtmlPath ? { filePath: singleFileHtmlPath } : {}),
          },
        }
      : {}),
    ...(writtenOutDir ? { outDir: writtenOutDir, writtenFileCount } : {}),
    ...(registration ? {
      workbenchRegistration: {
        ...registration.registration,
        verificationSaved: verification?.scope === 'workbench-html',
      },
    } : {}),
    ...(verification ? { verification } : {}),
  };
}
