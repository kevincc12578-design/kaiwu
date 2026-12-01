import { z } from 'zod';
import { CausalEdgeTypeSchema, DomainIdSchema } from './contract.js';
import { AdmissionStatusSchema, FalsificationTargetSchema, RuleVerdictSchema } from './epistemic.js';
import { PolicyIdSchema } from './policy.js';
import { AttestationSignatureSchema, Sha256DigestSchema } from './signing.js';

export const SourceManifestSchema = z.object({
  manifestId: z.string().min(1),
  modality: z.enum(['requirement', 'web', 'image', 'video']),
  sourceHash: z.string().min(1),
  frozenAt: z.string().min(1),
  partitions: z.array(
    z.object({
      partitionId: z.string().min(1),
      label: z.string().min(1),
      anchor: z.string().min(1),
      required: z.boolean(),
    }),
  ),
  obligations: z.array(
    z.object({
      obligationId: z.string().min(1),
      ruleId: z.string().min(1),
      targetRole: z.string().min(1),
      mandatory: z.boolean(),
    }),
  ),
});
export type SourceManifest = z.infer<typeof SourceManifestSchema>;

export const CoverageReportSchema = z.object({
  manifestId: z.string().min(1),
  totalPartitions: z.number().int().nonnegative(),
  coveredPartitionIds: z.array(z.string()),
  uncoveredPartitionIds: z.array(z.string()),
  totalObligations: z.number().int().nonnegative(),
  fulfilledObligationIds: z.array(z.string()),
  unfulfilledObligationIds: z.array(z.string()),
});
export type CoverageReport = z.infer<typeof CoverageReportSchema>;

export const ViewportMeasurementSchema = z.object({
  viewport: z.enum(['1440x900', '768x1024', '390x844']),
  clientWidth: z.number().int().positive(),
  scrollWidth: z.number().int().positive(),
  horizontalOverflowPx: z.number().nonnegative(),
  boundEuIds: z.array(z.string()),
  duplicateEuIds: z.array(z.string()),
  textNodeCount: z.number().int().nonnegative(),
  interactiveControlCount: z.number().int().nonnegative(),
  nonAllowedBitmapAreaRatio: z.number().min(0),
  defensiveMicrocopyHits: z.array(z.string()),
  computedTokens: z.record(
    z.object({
      declared: z.boolean(),
      referenced: z.boolean(),
      resolvedValue: z.string(),
    }),
  ),
  occludedTextEuIds: z.array(z.string()),
});
export type ViewportMeasurement = z.infer<typeof ViewportMeasurementSchema>;

export const InteractionReplayResultSchema = z.object({
  edgeId: z.string().min(1),
  edgeType: CausalEdgeTypeSchema,
  executed: z.boolean(),
  passed: z.boolean(),
  detail: z.string(),
  metrics: z.record(z.union([z.number(), z.string(), z.boolean()])),
});
export type InteractionReplayResult = z.infer<typeof InteractionReplayResultSchema>;

export const ScrollProbeResultSchema = z.object({
  samples: z.array(
    z.object({
      scrollY: z.number().nonnegative(),
      chapters: z.record(z.number()),
    }),
  ),
  monotonic: z.boolean(),
  reachedEnd: z.boolean(),
  detail: z.string(),
});
export type ScrollProbeResult = z.infer<typeof ScrollProbeResultSchema>;

export const WebGLProbeResultSchema = z.object({
  activeContexts: z.number().int().nonnegative(),
  maxDrawCallsPerFrame: z.number().int().nonnegative(),
  maxTrianglesPerFrame: z.number().int().nonnegative(),
  undisposedResourcesDelta: z.number().int(),
  pausedWhenHidden: z.boolean(),
  maxDomSyncDriftPx: z.number().nonnegative(),
  contextLostFallbackMs: z.number().nonnegative().nullable(),
  contextLostFallbackVisible: z.boolean(),
  reducedMotionZeroed: z.boolean(),
  telemetryP95FrameMs: z.number().nonnegative().nullable(),
});
export type WebGLProbeResult = z.infer<typeof WebGLProbeResultSchema>;

export const KitSliderProbeResultSchema = z.object({
  componentId: z.string().min(1),
  extremesTested: z.array(
    z.object({
      preset: z.enum(['min', 'default', 'max']),
      consoleErrors: z.number().int().nonnegative(),
      overflowPx: z.number().nonnegative(),
      passed: z.boolean(),
    }),
  ),
  globalStyleLeaks: z.number().int().nonnegative(),
});
export type KitSliderProbeResult = z.infer<typeof KitSliderProbeResultSchema>;

export const RuntimeObservationSchema = z.object({
  schemaVersion: z.enum(['3.5.0', '3.6.0']),
  observationId: z.string().min(1),
  observedAt: z.string().min(1),
  contractHash: z.string().min(1),
  artifactHash: z.string().min(1),
  verifierRev: z.string().min(1),
  env: z.object({
    chromiumVersion: z.string(),
    platform: z.string(),
    webglRenderer: z.string(),
    headless: z.boolean(),
  }),
  executedProbes: z.array(z.string()),
  missingProbes: z.array(z.string()),
  consoleErrors: z.array(z.string()),
  externalRequestsBlocked: z.array(z.string()),
  astAudit: z.object({
    passed: z.boolean(),
    staticTraceIds: z.array(z.string()),
    forbiddenPatternsFound: z.array(z.string()),
    hasReducedMotionQuery: z.boolean(),
  }),
  viewports: z.array(ViewportMeasurementSchema),
  interactions: z.array(InteractionReplayResultSchema),
  scroll: ScrollProbeResultSchema.nullable(),
  webgl: WebGLProbeResultSchema.nullable(),
  kitProbes: z.array(KitSliderProbeResultSchema),
  observationHash: Sha256DigestSchema.optional(),
  collectorAttestation: AttestationSignatureSchema.optional(),
});
export type RuntimeObservation = z.infer<typeof RuntimeObservationSchema>;

export const RuleEvaluationResultSchema = z.object({
  ruleId: z.string().min(1),
  domain: z.union([DomainIdSchema, z.literal('general')]),
  name: z.string().min(1),
  severity: z.literal('BLOCKER'),
  verdict: RuleVerdictSchema,
  metric: z.string(),
  detail: z.string(),
  violatedNodeIds: z.array(z.string()),
  thresholdsUsed: z.array(z.string()),
  falsificationTarget: FalsificationTargetSchema.nullable(),
});
export type RuleEvaluationResult = z.infer<typeof RuleEvaluationResultSchema>;

export const EngineeringVerdictSchema = z.enum(['PASS', 'FAIL', 'UNKNOWN']);
export type EngineeringVerdict = z.infer<typeof EngineeringVerdictSchema>;

export const VisualReviewStatusSchema = z.enum(['PENDING', 'SIGNED_OFF', 'REJECTED']);
export type VisualReviewStatus = z.infer<typeof VisualReviewStatusSchema>;

export const VisualReviewRecordSchema = z.object({
  reviewId: z.string().min(1),
  artifactHash: Sha256DigestSchema,
  visualContractHash: Sha256DigestSchema,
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
}).readonly();
export type KaiwuPermissions = z.infer<typeof PermissionsSchema>;

export const AdjudicationTierSchema = z.enum(['tier0_readjudicate', 'tier1_partial', 'tier2_full']);
export type AdjudicationTier = z.infer<typeof AdjudicationTierSchema>;

export const ScopedProofWitnessSchema = z.object({
  schemaVersion: z.enum(['3.5.0', '3.6.0']),
  witnessId: z.string().min(1),
  issuedAt: z.string().min(1),
  projectId: z.string().min(1),
  snapshotRevision: z.string().min(1),
  contractHash: z.string().min(1),
  artifactHash: z.string().min(1),
  ruleSetRev: z.string().min(1),
  verifierRev: z.string().min(1),
  assumptionRev: z.string().min(1),
  env: RuntimeObservationSchema.shape.env,
  coverage: z.object({
    totalObligations: z.number().int().nonnegative(),
    measuredObligations: z.number().int().nonnegative(),
    uncoveredObligations: z.array(z.string()),
  }),
  summary: z.object({
    totalActive: z.number().int().nonnegative(),
    passed: z.number().int().nonnegative(),
    failed: z.number().int().nonnegative(),
    unknown: z.number().int().nonnegative(),
    notApplicable: z.number().int().nonnegative(),
  }),
  ruleResults: z.array(RuleEvaluationResultSchema),
  admission: AdmissionStatusSchema,
  policyId: PolicyIdSchema.default('standard_v36'),
  observationHash: Sha256DigestSchema.nullable().default(null),
  visualContractHash: Sha256DigestSchema.or(z.literal('')).default(''),
  engineering: EngineeringVerdictSchema.default('UNKNOWN'),
  visual: VisualReviewStatusSchema.default('PENDING'),
  permissions: PermissionsSchema.default({ preview: false, stagingShare: false, productionExport: false }),
  adjudicationTier: AdjudicationTierSchema.default('tier2_full'),
  baseObservationTier: z.enum(['tier2_full', 'none']).default('none'),
  reusedObservationFromRev: z.string().nullable().default(null),
  collectorAttestation: AttestationSignatureSchema.nullable().default(null),
  witnessAttestation: AttestationSignatureSchema.nullable().default(null),
  visualReview: VisualReviewRecordSchema.nullable().default(null),
});
export type ScopedProofWitness = z.input<typeof ScopedProofWitnessSchema>;
export type AdjudicatedWitness = z.output<typeof ScopedProofWitnessSchema>;
