import { Sha256DigestSchema, ViewportMeasurementSchema } from '@kaiwu/core-contracts';
import type {
  AdjudicationTier,
  AssumptionRecord,
  CausalEdgeType,
  DomainId,
  DomainPack,
  EUContractGraph,
  ProbeCapability,
  RegisteredRule,
  RuntimeObservation,
  VisualReviewRecord,
  ViewportMeasurement,
} from '@kaiwu/core-contracts';

export const ATOM_SECTIONS = ['surface', 'typography', 'layout', 'motion', 'spatial3d', 'narrative'] as const;
export { computeVisualContractHash } from '@kaiwu/core-contracts';

export const GENERAL_RULE_IDS = ['GN-01', 'GN-02', 'GN-03', 'GN-04', 'GN-05'] as const;
export const DOMAIN_RULE_IDS: Readonly<Record<DomainId, readonly string[]>> = {
  uiux: ['UI-01', 'UI-02', 'UI-03', 'UI-04'],
  web: ['WB-01', 'WB-02'],
  '3d': ['S3D-01', 'S3D-02', 'S3D-03', 'S3D-04'],
  kit: ['KT-01', 'KT-02'],
  visual: ['V-01', 'V-02', 'V-03'],
  motion: ['M-01', 'M-02', 'M-03', 'M-04'],
};

export const TIER1_FRESH_PROBES = [
  'static-ast', 'viewport-layout', 'token-computed', 'visual-composition', 'visual-contrast', 'locked-geometry',
] as const satisfies readonly ProbeCapability[];
export const TIER1_REUSABLE_PROBES = [
  'fsm-replay', 'keyboard-focus', 'scroll-monotonic', 'webgl-budget', 'webgl-context-loss', 'reduced-motion', 'motion-craft',
] as const satisfies readonly ProbeCapability[];
const reusableProbes = new Set<string>(TIER1_REUSABLE_PROBES);

export type PackIndex = ReadonlyMap<DomainId, DomainPack>;
export type RuleIndex = ReadonlyMap<string, RegisteredRule>;

export function activeRuleIds(contract: EUContractGraph, packs: PackIndex): string[] {
  const ids = new Set<string>(GENERAL_RULE_IDS);
  for (const domain of contract.activeDomains) {
    for (const id of DOMAIN_RULE_IDS[domain]) ids.add(id);
    for (const rule of packs.get(domain)?.rules ?? []) ids.add(rule.ruleId);
  }
  for (const node of contract.nodes) {
    for (const assertion of node.assertions) ids.add(assertion.ruleId);
  }
  for (const assumption of contract.assumptions) ids.add(assumption.boundRuleId);
  return [...ids];
}

export function hasProbe(observation: RuntimeObservation | null, probe: ProbeCapability): boolean {
  return observation !== null &&
    observation.executedProbes.includes(probe) &&
    !observation.missingProbes.includes(probe);
}

export function hasProbeReuse(observation: RuntimeObservation): boolean {
  return Boolean(observation.reusedProbes?.length || observation.reusedFromObservationHash != null);
}

export function observationMatchesTier(observation: RuntimeObservation, tier: AdjudicationTier): boolean {
  if (tier !== 'tier1_partial') return !hasProbeReuse(observation);
  const probes = observation.reusedProbes ?? [];
  const parentHash = observation.reusedFromObservationHash;
  return Sha256DigestSchema.safeParse(parentHash).success && parentHash !== observation.observationHash &&
    new Set(probes).size === probes.length && probes.every((probe) => reusableProbes.has(probe) && !observation.missingProbes.includes(probe));
}

export function matchesVisualReview(
  review: VisualReviewRecord | null | undefined, artifactHash: string, visualContractHash: string,
): review is VisualReviewRecord {
  return review?.artifactHash === artifactHash && review.visualContractHash === visualContractHash;
}

export function completeViewports(observation: RuntimeObservation): ViewportMeasurement[] | null {
  const measured = new Map(observation.viewports.map((sample) => [sample.viewport, sample]));
  const expected = ViewportMeasurementSchema.shape.viewport.options;
  if (observation.viewports.length !== expected.length || measured.size !== expected.length) return null;
  const samples = expected.flatMap((viewport) => {
    const sample = measured.get(viewport);
    return sample ? [sample] : [];
  });
  return samples.length === expected.length ? samples : null;
}

export function confirmedAtRevision(assumption: AssumptionRecord, revision: string): boolean {
  return assumption.status === 'confirmed' && assumption.boundSnapshotRev === revision &&
    Boolean(assumption.confirmedAt?.trim());
}

export function tokenNames(contract: EUContractGraph): string[] {
  return [...new Set(ATOM_SECTIONS.flatMap((section) =>
    Object.values(contract.atoms[section]).flatMap((atom) => atom.cssVar ? [atom.cssVar] : []),
  ))].sort();
}

const REPLAY_TYPES: ReadonlySet<CausalEdgeType> = new Set([
  'TRIGGERS_STATE', 'FILTERS_VIEW', 'RESTORES_FOCUS', 'SCROLLS_INDEPENDENTLY', 'MODULATES_NEIGHBOR',
]);

export function replayRequirements(contract: EUContractGraph) {
  const edges = new Set(contract.edges.filter((edge) => REPLAY_TYPES.has(edge.edgeType)));
  const missing: Array<{ id: string; euId: string }> = [];
  for (const node of contract.nodes) {
    for (const transition of node.fsm?.transitions ?? []) {
      const matches = contract.edges.filter((edge) => edge.sourceEuId === node.id &&
        edge.targetEuId === transition.targetEuId && edge.edgeType === transition.causalEdge);
      if (matches.length === 0) {
        missing.push({ id: `${node.id}:${transition.on}:${transition.targetEuId}`, euId: node.id });
      }
      for (const edge of matches) edges.add(edge);
    }
  }
  return { edges: [...edges], missing };
}
