import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readdir } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import {
  AdmissionStatusSchema, ArtDirectionRecipeSchema, AssumptionRecordSchema, BranchIdSchema, ChangeInputEUSchema,
  ComponentCategorySchema, ComponentManifestSchema, CoverageReportSchema, DomainIdSchema, EUContractGraphSchema, KAIWU_VERSION,
  ParamValueSchema, PermissionsSchema, PolicyIdSchema, ProjectIdSchema, ScopedProofWitnessSchema, SemanticHealthSchema, Sha256DigestSchema,
  SourceManifestSchema, SpatialTierSchema, SparseDeltaLedgerSchema, VisualReviewRecordSchema, hashCanonical,
  type CoverageReport, type RuntimeObservation, type ScopedProofWitness,
} from '@kaiwu/core-contracts';
import { z } from 'zod';
import { TemplateFormatSchema, TemplateManifestEntrySchema, TemplateTierSchema, WitnessBundleSchema } from './templates-support.js';

export const KAIWU_MCP_TOOL_NAMES = [
  'kaiwu_artifact_export',
  'kaiwu_assumptions_manage',
  'kaiwu_contract_lift',
  'kaiwu_contract_patch',
  'kaiwu_project_inspect',
  'kaiwu_registry_search',
  'kaiwu_templates_list',
  'kaiwu_verify_run',
  'kaiwu_visual_review_signoff',
  'kaiwu_witness_verify',
] as const;

const projectId = ProjectIdSchema;
const nonempty = z.string().min(1);
const count = z.number().int().nonnegative();

export const RegistrySearchInputSchema = z.object({
  category: ComponentCategorySchema.optional(),
  spatialTier: SpatialTierSchema.optional(),
  query: nonempty.optional(),
}).strict();
export const RegistrySearchResultSchema = z.object({
  // The SDK's Zod 3 startsWith converter escapes literal hyphens invalidly in Unicode regexes.
  components: z.array(ComponentManifestSchema.extend({ tokensRequired: z.array(z.string().regex(/^--kw-/)) })),
  recipes: z.array(ArtDirectionRecipeSchema),
});

export const ContractLiftInputSchema = z.object({
  manifest: SourceManifestSchema,
  draftContract: EUContractGraphSchema,
}).strict();
export const ContractLiftResultSchema = z.object({
  contract: EUContractGraphSchema,
  coverage: CoverageReportSchema,
  activatedRuleIds: z.array(nonempty),
  obligationsMissing: z.array(nonempty),
});
export const ContractPatchInputSchema = ChangeInputEUSchema.strict();
export const ContractPatchResultSchema = SparseDeltaLedgerSchema.extend({
  scopedPatchDigest: nonempty.optional(),
  lockedGeometryVerified: z.boolean().optional(),
  circuitBreakerHalted: z.boolean().optional(),
});

export const ArtifactExportInputSchema = z.object({
  projectId: projectId.optional(),
  componentId: nonempty.optional(),
  paramOverrides: z.record(ParamValueSchema).optional(),
  target: z.enum(['react-source', 'single-file-html']),
  renderMode: z.enum(['csr', 'prerender']).optional(),
  fontMode: z.enum(['inline', 'link', 'none']).optional(),
}).strict();
export const ArtifactExportResultSchema = z.object({
  target: ArtifactExportInputSchema.shape.target,
  files: z.array(z.object({ path: nonempty, content: z.string() })),
  artifactHash: nonempty,
});

const localVerify = {
  contract: EUContractGraphSchema,
  artifactDir: nonempty,
  artifactHash: nonempty.optional(),
  sourceDir: nonempty.optional(),
  policyId: PolicyIdSchema.optional(),
  timeoutMs: z.number().int().positive().max(2_147_483_647).optional(),
  includeKitSliderExtremes: z.boolean().optional(),
  shotsDir: nonempty.optional(),
};
const projectVerify = {
  projectId, forceRebuild: z.boolean().optional(), policyId: PolicyIdSchema.optional(), shotsDir: nonempty.optional(),
};
const LocalVerifyInputSchema = z.object(localVerify).strict();
export const VerifyRunInputSchema = z.union([z.object(projectVerify).strict(), LocalVerifyInputSchema]);
// The SDK publishes an object input schema. This preserves property discovery in tools/list
// while VerifyRunInputSchema enforces the two mutually exclusive request forms on dispatch.
export const VerifyRunToolSchema = z.object({
  projectId: projectVerify.projectId.optional(),
  forceRebuild: projectVerify.forceRebuild,
  ...LocalVerifyInputSchema.partial().shape,
}).strict();

export const AssumptionsManageInputSchema = z.object({
  projectId,
  expectedRevision: nonempty,
  action: z.enum(['confirm', 'confirm_all', 'reset']),
  assumptionId: nonempty.optional(),
}).strict();
export const AssumptionsManageResultSchema = z.object({
  assumptions: z.array(AssumptionRecordSchema),
  admission: AdmissionStatusSchema,
  witness: ScopedProofWitnessSchema.nullable(),
});

export const TemplatesListInputSchema = z.object({
  format: TemplateFormatSchema.optional(),
  tier: TemplateTierSchema.optional(),
  primaryBranch: BranchIdSchema.optional(),
  query: nonempty.optional(),
}).strict();
export const TemplatesListResultSchema = z.object({
  version: z.literal(KAIWU_VERSION),
  totalCount: count,
  templates: z.array(TemplateManifestEntrySchema),
}).strict();

export const ProjectInspectInputSchema = z.object({ projectId }).strict();
export const ProjectInspectResultSchema = z.object({
  version: z.literal(KAIWU_VERSION),
  source: z.enum(['stored', 'template']),
  projectId,
  revision: nonempty,
  format: TemplateFormatSchema,
  title: nonempty,
  primaryBranch: BranchIdSchema,
  activeDomains: z.array(DomainIdSchema),
  lockedEuIds: z.array(nonempty),
  euCount: count,
  openAssumptionsCount: count,
  semanticHealth: SemanticHealthSchema.optional(),
  contentDigest: Sha256DigestSchema.optional(),
  latestWitness: ScopedProofWitnessSchema.nullable(),
  witnessVerifiedOffline: z.boolean(),
  permissions: PermissionsSchema,
  capabilities: z.object({
    totalRules: count,
    registryCount: count,
    supportsScopedCssPatch: z.literal(true),
    supportsVisualReviewSignoff: z.literal(true),
  }).strict(),
}).strict();

export const WitnessVerifyInputSchema = z.union([
  z.object({ bundlePath: nonempty }).strict(),
  WitnessBundleSchema.strict(),
]);
// A single object publishes all fields to MCP clients. Dispatch validates the exclusive request forms.
export const WitnessVerifyToolSchema = z.object({
  bundlePath: nonempty.optional(),
  ...WitnessBundleSchema.partial().shape,
}).strict();
export const WitnessVerifyResultSchema = z.object({
  ok: z.boolean(),
  trustRootKeyId: nonempty,
  witnessId: nonempty,
  admission: AdmissionStatusSchema,
  permissions: PermissionsSchema,
  errors: z.array(z.object({ code: nonempty, detail: z.string() }).strict()),
}).strict();

const reviewDecision = z.enum(['approved', 'rejected']);
const shotsChecked = z.array(nonempty);
export const VisualReviewSignoffInputSchema = z.object({
  projectId,
  reviewer: nonempty,
  decision: reviewDecision,
  notes: z.string().optional(),
  shotsChecked,
}).strict();
export const VisualReviewSignoffResultSchema = z.object({
  visualReview: VisualReviewRecordSchema.extend({ decision: reviewDecision, shotsChecked }).strict(),
  admission: AdmissionStatusSchema,
  witness: ScopedProofWitnessSchema,
  witnessVerifiedOffline: z.literal(true),
  permissions: PermissionsSchema,
}).strict();

export type RegistrySearchInput = z.infer<typeof RegistrySearchInputSchema>;
export type RegistrySearchResult = z.infer<typeof RegistrySearchResultSchema>;
export type ContractLiftInput = z.infer<typeof ContractLiftInputSchema>;
export type ContractLiftResult = z.infer<typeof ContractLiftResultSchema>;
export type ArtifactExportInput = z.infer<typeof ArtifactExportInputSchema>;
export type ArtifactExportResult = z.infer<typeof ArtifactExportResultSchema>;
export type VerifyRunInput = z.infer<typeof VerifyRunInputSchema>;
export type AssumptionsManageInput = z.infer<typeof AssumptionsManageInputSchema>;
export type AssumptionsManageResult = z.infer<typeof AssumptionsManageResultSchema>;
export type TemplatesListInput = z.infer<typeof TemplatesListInputSchema>;
export type TemplatesListResult = z.infer<typeof TemplatesListResultSchema>;
export type ProjectInspectInput = z.infer<typeof ProjectInspectInputSchema>;
export type ProjectInspectResult = z.infer<typeof ProjectInspectResultSchema>;
export type WitnessVerifyInput = z.input<typeof WitnessVerifyInputSchema>;
export type WitnessVerifyResult = z.infer<typeof WitnessVerifyResultSchema>;
export type VisualReviewSignoffInput = z.infer<typeof VisualReviewSignoffInputSchema>;
export type VisualReviewSignoffResult = z.infer<typeof VisualReviewSignoffResultSchema>;
export type InstallComponentsInput = { componentIds: string[]; recipeId: 'pro-workbench' | 'tactile-editorial'; outDir: string };
export type InstallComponentsResult = { files: Array<{ path: string; content: string }>; npmDependencies: string[] };
type MaybePromise<T> = T | Promise<T>;

export interface KaiwuRuntimeDeps {
  registrySearch(input: RegistrySearchInput): MaybePromise<RegistrySearchResult>;
  contractLift(input: ContractLiftInput): MaybePromise<ContractLiftResult>;
  contractPatch(input: z.infer<typeof ContractPatchInputSchema>): MaybePromise<z.infer<typeof ContractPatchResultSchema>>;
  artifactExport(input: ArtifactExportInput): MaybePromise<ArtifactExportResult>;
  verifyRun(input: VerifyRunInput): MaybePromise<ScopedProofWitness>;
  assumptionsManage(input: AssumptionsManageInput): MaybePromise<AssumptionsManageResult>;
  templatesList(input: TemplatesListInput): MaybePromise<TemplatesListResult>;
  projectInspect(input: ProjectInspectInput): MaybePromise<ProjectInspectResult>;
  witnessVerify(input: WitnessVerifyInput): MaybePromise<WitnessVerifyResult>;
  visualReviewSignoff(input: VisualReviewSignoffInput): MaybePromise<VisualReviewSignoffResult>;
  installComponents(input: InstallComponentsInput): MaybePromise<InstallComponentsResult>;
}

export class KaiwuRuntimeError extends Error {
  constructor(readonly code: string, message: string, readonly details?: unknown) {
    super(message);
    this.name = 'KaiwuRuntimeError';
  }
}

export function createKaiwuRuntimeDeps(deps: Partial<KaiwuRuntimeDeps> = {}): KaiwuRuntimeDeps {
  function missing(name: keyof KaiwuRuntimeDeps): never {
    throw new KaiwuRuntimeError('RUNTIME_UNCONFIGURED', 'Kaiwu runtime service is unavailable: ' + name);
  }
  return {
    registrySearch: (input) => deps.registrySearch ? deps.registrySearch(input) : missing('registrySearch'),
    contractLift: (input) => deps.contractLift ? deps.contractLift(input) : missing('contractLift'),
    contractPatch: (input) => deps.contractPatch ? deps.contractPatch(input) : missing('contractPatch'),
    artifactExport: (input) => deps.artifactExport ? deps.artifactExport(input) : missing('artifactExport'),
    verifyRun: (input) => deps.verifyRun ? deps.verifyRun(input) : missing('verifyRun'),
    assumptionsManage: (input) => deps.assumptionsManage ? deps.assumptionsManage(input) : missing('assumptionsManage'),
    templatesList: (input) => deps.templatesList ? deps.templatesList(input) : missing('templatesList'),
    projectInspect: (input) => deps.projectInspect ? deps.projectInspect(input) : missing('projectInspect'),
    witnessVerify: (input) => deps.witnessVerify ? deps.witnessVerify(input) : missing('witnessVerify'),
    visualReviewSignoff: (input) => deps.visualReviewSignoff ? deps.visualReviewSignoff(input) : missing('visualReviewSignoff'),
    installComponents: (input) => deps.installComponents ? deps.installComponents(input) : missing('installComponents'),
  };
}

type LocalVerifyInput = z.infer<typeof LocalVerifyInputSchema>;
type PreparedArtifact = LocalVerifyInput & {
  artifactHash: string;
  coverage?: CoverageReport;
  cleanup?: () => Promise<void>;
};

export interface VerifyRunDeps {
  verifier: { runIsolated(input: Omit<PreparedArtifact, 'coverage' | 'cleanup' | 'policyId'> & {
    sourceDir: string;
    trustRootDir?: string;
  }): Promise<RuntimeObservation> };
  resolveProject?: (input: Extract<VerifyRunInput, { projectId: string }>) => MaybePromise<PreparedArtifact>;
  trustRootDir?: string;
  admit(input: {
    contract: LocalVerifyInput['contract'];
    observation: RuntimeObservation;
    artifactHash: string;
    coverage?: CoverageReport;
    policyId?: LocalVerifyInput['policyId'];
    storedProject: boolean;
  }): MaybePromise<ScopedProofWitness>;
}

export async function hashArtifactDirectory(path: string) {
  if (process.platform === 'win32' && (path.startsWith('\\\\') || path.startsWith('//'))) {
    throw new KaiwuRuntimeError('INVALID_ARTIFACT', 'Expected a local artifact directory');
  }
  const root = resolve(path);
  if (!(await lstat(root)).isDirectory()) throw new KaiwuRuntimeError('INVALID_ARTIFACT', 'Expected a local artifact directory');
  const files: Array<{ path: string; sha256: string }> = [];
  async function readDirectory(directory: string) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const current = join(directory, entry.name);
      if (entry.isDirectory()) await readDirectory(current);
      if (!entry.isFile()) continue;
      const hash = createHash('sha256');
      for await (const chunk of createReadStream(current)) hash.update(chunk);
      files.push({ path: relative(root, current).split(sep).join('/'), sha256: hash.digest('hex') });
    }
  }
  await readDirectory(root);
  files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  return hashCanonical(files);
}

export function createVerifyRun(deps: VerifyRunDeps): KaiwuRuntimeDeps['verifyRun'] {
  return async (input) => {
    let artifact: PreparedArtifact;
    if ('projectId' in input) {
      if (!deps.resolveProject) throw new KaiwuRuntimeError('RUNTIME_UNCONFIGURED', 'Kaiwu project artifact resolver is unavailable');
      artifact = await deps.resolveProject(input);
    } else {
      artifact = { ...input, artifactHash: input.artifactHash ?? await hashArtifactDirectory(input.artifactDir) };
    }
    const { coverage, cleanup, policyId, ...options } = artifact;
    try {
      const observation = await deps.verifier.runIsolated({
        ...options,
        ...(input.shotsDir === undefined ? {} : { shotsDir: input.shotsDir }),
        sourceDir: options.sourceDir ?? options.artifactDir,
        trustRootDir: deps.trustRootDir,
      });
      return ScopedProofWitnessSchema.parse(await deps.admit({
        contract: options.contract,
        observation,
        artifactHash: options.artifactHash,
        coverage,
        policyId: input.policyId ?? policyId,
        storedProject: 'projectId' in input,
      }));
    } finally {
      await cleanup?.();
    }
  };
}
