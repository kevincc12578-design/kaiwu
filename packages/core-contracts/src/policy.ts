import { z } from 'zod';
import presets from '../policies/kaiwu-policies.json' with { type: 'json' };
import { hashCanonical } from './hash.js';
import { KAIWU_VERSION } from './protocol.js';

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
