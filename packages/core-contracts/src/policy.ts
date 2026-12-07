import { z } from 'zod';
import presets from '../policies/kaiwu-policies.json' with { type: 'json' };
import { BranchIdSchema } from './contract.js';
import type { BranchId } from './contract.js';
import { hashCanonical } from './hash.js';
import { KAIWU_VERSION } from './protocol.js';

export const PolicyIdSchema = z.enum(['standard_v36', 'flagship_strict_v36']);
export type PolicyId = z.infer<typeof PolicyIdSchema>;

export const VisualCompositionBudgetSchema = z.object({
  max_header_ratio: z.number().positive().max(1),
  max_first_fold_doc_ratio: z.number().positive(),
});
export type VisualCompositionBudget = z.infer<typeof VisualCompositionBudgetSchema>;

const visualBudgetsByBranch = z.record(BranchIdSchema, VisualCompositionBudgetSchema).default({
  APP_WORKBENCH: { max_header_ratio: 0.10, max_first_fold_doc_ratio: 1.45 },
  NARRATIVE_SITE: { max_header_ratio: 0.25, max_first_fold_doc_ratio: 25 },
  SPATIAL_3D: { max_header_ratio: 0.25, max_first_fold_doc_ratio: 25 },
  WIDGET_ASSET: { max_header_ratio: 0.30, max_first_fold_doc_ratio: 4 },
}).refine((budgets): budgets is Record<BranchId, VisualCompositionBudget> =>
  BranchIdSchema.options.every((branch) => Object.hasOwn(budgets, branch)), 'Every branch needs a visual composition budget.');

export const SpatialRenderBudgetSchema = z.object({
  max_draw_calls: z.number().int().positive(),
  max_triangles: z.number().int().positive(),
  max_undisposed_resources_delta: z.number().int().min(0),
  require_pause_when_hidden: z.boolean(),
});
export type SpatialRenderBudget = z.infer<typeof SpatialRenderBudgetSchema>;

const spatialBudgetsByTier = z.object({
  shader_single_pass: SpatialRenderBudgetSchema,
  instanced_mesh: SpatialRenderBudgetSchema,
}).strict().default({
  shader_single_pass: { max_draw_calls: 4, max_triangles: 150000, max_undisposed_resources_delta: 0, require_pause_when_hidden: true },
  instanced_mesh: { max_draw_calls: 32, max_triangles: 150000, max_undisposed_resources_delta: 0, require_pause_when_hidden: true },
});

export const KaiwuPolicySchema = z.object({
  id: PolicyIdSchema,
  version: z.string().min(1),
  description: z.string().min(1),
  requireVisualSignoffForExport: z.boolean(),
  requireZeroOpenAssumptionsForExport: z.boolean(),
  minCausalEdgesForFlagship: z.number().int().min(0),
  thresholdOverrides: z.record(z.record(z.union([z.number(), z.boolean()]))),
  visualBudgetsByBranch,
  spatialBudgetsByTier,
});
export type KaiwuPolicy = z.infer<typeof KaiwuPolicySchema>;

export interface LoadedPolicy {
  policy: KaiwuPolicy;
  policyHash: string;
}

export { presets as KAIWU_POLICIES_DATA };

const policies = new Map(z.array(KaiwuPolicySchema).parse(presets).map((policy) =>
  [policy.id, { policy, policyHash: hashCanonical(policy) }],
));

export function loadKaiwuPolicy(policyId: PolicyId = 'standard_v36'): LoadedPolicy {
  const loaded = policies.get(policyId);
  if (!loaded) throw new Error(`Unknown Kaiwu policy: ${policyId}.`);
  return structuredClone(loaded);
}

export function listKaiwuPolicies(): LoadedPolicy[] {
  return [...policies.keys()].map(loadKaiwuPolicy);
}

export function computeRuleSetRev(ruleIds: string[], { policyHash }: LoadedPolicy): string {
  return hashCanonical({ version: KAIWU_VERSION, ruleIds: [...new Set(ruleIds)].sort(), policyHash });
}
