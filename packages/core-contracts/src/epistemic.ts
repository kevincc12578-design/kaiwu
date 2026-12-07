import { z } from 'zod';

export const DEFAULT_FORBIDDEN_PHRASES = [
  '不会丢失',
  '不会丢',
  '仍可用',
  '仍然可用',
  '仅供演示',
  '仅供参考',
  '仅作示意',
  '请放心',
  '无需担心',
  '温馨提示',
  '本页面仅',
  '以下内容仅',
] as const;

export const EpistemicOriginSchema = z.enum(['observed', 'inferred', 'hypothesis', 'unknown']);
export type EpistemicOrigin = z.infer<typeof EpistemicOriginSchema>;

export const EpistemicValidationSchema = z.enum(['unknown', 'pending', 'verified', 'falsified']);
export type EpistemicValidation = z.infer<typeof EpistemicValidationSchema>;

export const RuleVerdictSchema = z.enum(['PASS', 'FAIL', 'UNKNOWN', 'NOT_APPLICABLE']);
export type RuleVerdict = z.infer<typeof RuleVerdictSchema>;

export const AdmissionStatusSchema = z.enum(['BLOCKED', 'PROVISIONAL', 'RELEASE_READY']);
export type AdmissionStatus = z.infer<typeof AdmissionStatusSchema>;

export const FalsificationTargetSchema = z.enum([
  'implementation_conformance',
  'rule_applicability',
  'empirical_rule_claim',
  'evaluator_behavior',
  'input_assumption',
]);
export type FalsificationTarget = z.infer<typeof FalsificationTargetSchema>;

export const EpistemicLineageSchema = z.object({
  sourceRefs: z.array(z.string()),
  parentRefs: z.array(z.string()),
  operatorRef: z.string().min(1),
  ruleRevRefs: z.array(z.string()),
  baseSnapshotRev: z.string().min(1),
});
export type EpistemicLineage = z.infer<typeof EpistemicLineageSchema>;

export const EpistemicStateSchema = z.object({
  origin: EpistemicOriginSchema,
  validation: EpistemicValidationSchema,
  lineage: EpistemicLineageSchema,
});
export type EpistemicState = z.infer<typeof EpistemicStateSchema>;

export const AssumptionCategorySchema = z.enum([
  'unobserved_interaction_payload',
  'inferred_token_value',
  'placeholder_asset',
  'scope_boundary',
  'degradation_fallback',
]);
export type AssumptionCategory = z.infer<typeof AssumptionCategorySchema>;

export const AssumptionRecordSchema = z.object({
  assumptionId: z.string().min(1),
  euId: z.string().min(1),
  title: z.string().min(1),
  category: AssumptionCategorySchema,
  assumedValue: z.string(),
  evidenceGap: z.string().min(1),
  boundRuleId: z.string().min(1),
  status: z.enum(['open', 'confirmed']),
  confirmedAt: z.string().nullable(),
  boundSnapshotRev: z.string().min(1),
});
export type AssumptionRecord = z.infer<typeof AssumptionRecordSchema>;
