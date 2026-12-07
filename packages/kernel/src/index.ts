import type {
  AdjudicatedWitness, ComponentManifest, CoverageReport, DomainId, DomainPack, EUContractGraph, FalsificationTarget,
  RegisteredRule, RuntimeObservation, SourceManifest, ChangeInputEU,
} from '@kaiwu/core-contracts';
import { generalRules } from './general-rules.js';
import { assertRulesIntegrity, copyPack } from './integrity.js';
import { admit } from './operators/admit.js';
import type { AdmitInput } from './operators/admit.js';
import { classifyFalsification } from './operators/falsify.js';
import type { FalsificationInput } from './operators/falsify.js';
import { projectScaffold, putBackDiff } from './operators/lens.js';
import { lift } from './operators/lift.js';
import { patch } from './operators/patch.js';
import type { PatchResult } from './operators/patch.js';

export { computeLockedDigest } from './general-rules.js';
export { computeVisualContractHash, computeObservationCoreHash } from '@kaiwu/core-contracts';
export { deriveVerdictsAndPermissions, verifyWitness } from './operators/verify-witness.js';
export type { VerifyWitnessInput, VerifyWitnessResult } from './operators/verify-witness.js';
export type { AdmitInput } from './operators/admit.js';
export * from './operators/patch-guard.js';
export * from './operators/locked-geometry.js';
export * from './operators/patch-circuit-breaker.js';
export * from './operators/reuse-planner.js';

export interface KernelEngine {
  registerDomainPack(pack: DomainPack): void;
  getRegisteredDomains(): DomainPack[];
  assertIntegrity(): { ok: true; totalRules: number; totalThresholds: number };
  lift(input: { manifest: SourceManifest; draftContract: EUContractGraph }): {
    contract: EUContractGraph;
    coverage: CoverageReport;
    activatedRuleIds: string[];
    obligationsMissing: string[];
  };
  patch(input: { baseContract: EUContractGraph; change: ChangeInputEU }): PatchResult;
  projectScaffold(contract: EUContractGraph, registryIndex: Map<string, ComponentManifest>): {
    slots: Array<{ euId: string; role: string; mutable: string; componentId: string | null }>;
    cssVariables: Record<string, string>;
    fsmBindings: Array<{ euId: string; initial: string; events: string[] }>;
    requiredProbes: string[];
  };
  putBackDiff(contract: EUContractGraph, observation: RuntimeObservation): {
    missingEuIds: string[];
    duplicateEuIds: string[];
    brokenFsmEdges: string[];
    unconsumedTokens: string[];
    lockedLayoutBroken: boolean;
  };
  admit(input: AdmitInput): AdjudicatedWitness;
  classifyFalsification(input: FalsificationInput): {
    target: FalsificationTarget;
    rationale: string;
    recommendedAction: string;
  };
}

export function createKernel(packs: DomainPack[] = []): KernelEngine {
  const general = generalRules();
  const domains = new Map<DomainId, DomainPack>();
  const rules = new Map<string, RegisteredRule>(general.map((rule) => [rule.ruleId, rule]));

  function registerDomainPack(pack: DomainPack) {
    if (domains.has(pack.id)) throw new Error(`Duplicate domain pack: ${pack.id}.`);
    const candidate = copyPack(pack);
    assertRulesIntegrity(general, [...domains.values(), candidate]);
    domains.set(candidate.id, candidate);
    for (const rule of candidate.rules) rules.set(rule.ruleId, rule);
  }

  if (packs.length === 0) assertRulesIntegrity(general, []);
  for (const pack of packs) registerDomainPack(pack);
  return {
    registerDomainPack,
    getRegisteredDomains: () => [...domains.values()].map(copyPack),
    assertIntegrity: () => assertRulesIntegrity(general, domains.values()),
    lift: ({ manifest, draftContract }) => lift(manifest, draftContract, domains, rules),
    patch: ({ baseContract, change }) => patch(baseContract, change),
    projectScaffold: (contract, registryIndex) => projectScaffold(contract, registryIndex, domains, rules),
    putBackDiff,
    admit: (input) => admit(input, domains, rules),
    classifyFalsification: (input) => classifyFalsification(input, rules.get(input.ruleResult.ruleId)),
  };
}
