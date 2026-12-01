import { hashCanonical, RuntimeObservationSchema } from '@kaiwu/core-contracts';
import type {
  CoverageReport, EUContractGraph, ProbeCapability, RuleEvaluationResult, RuntimeObservation, ScopedProofWitness,
} from '@kaiwu/core-contracts';
import type { GateContext } from '../general-rules.js';
import { evaluateTracked } from '../integrity.js';
import { activeRuleIds, confirmedAtRevision, hasProbe } from '../model.js';
import type { PackIndex, RuleIndex } from '../model.js';
import { classifyFalsification } from './falsify.js';

export interface AdmitInput {
  contract: EUContractGraph;
  observation: RuntimeObservation | null;
  coverage?: CoverageReport;
  artifactHash: string;
  expectedBaseLockedDigest?: string;
}

function scopedObservation(input: AdmitInput, contractHash: string): { observation: RuntimeObservation | null; gap: string } {
  if (input.observation === null) return { observation: null, gap: 'No runtime observation.' };
  if (input.observation.contractHash !== contractHash || input.observation.artifactHash !== input.artifactHash) {
    return { observation: null, gap: 'Observation hashes do not match this contract and artifact.' };
  }
  const parsed = RuntimeObservationSchema.safeParse(input.observation);
  return parsed.success ? { observation: parsed.data, gap: '' } : { observation: null, gap: 'Malformed runtime observation.' };
}

export function admit(input: AdmitInput, packs: PackIndex, rules: RuleIndex): ScopedProofWitness {
  const { contract, artifactHash } = input;
  const contractHash = hashCanonical(contract);
  const { observation, gap } = scopedObservation(input, contractHash);
  const active = activeRuleIds(contract, packs);
  const applicableProbes = new Set<ProbeCapability>();
  const incompleteProbeRuleIds: string[] = [];
  function evaluate(ruleId: string): RuleEvaluationResult {
    const rule = rules.get(ruleId);
    const unknown = (detail: string, thresholdsUsed: string[] = []): RuleEvaluationResult => ({
      ruleId, domain: rule?.domain ?? 'general', name: rule?.name ?? ruleId, severity: 'BLOCKER',
      verdict: 'UNKNOWN', metric: 'unverified', detail, violatedNodeIds: [], thresholdsUsed,
      falsificationTarget: 'evaluator_behavior',
    });
    if (!rule) return unknown(`Rule ${ruleId} is not registered.`);
    if (rule.requiresRuntimeObservation && observation === null) return unknown(gap);
    let result: RuleEvaluationResult;
    try {
      const context: Omit<GateContext, 'thresholds' | 'recordThresholdRead'> = rule.domain === 'general'
        ? { contract, observation, coverage: input.coverage, packs, applicableProbes, incompleteProbeRuleIds,
          expectedBaseLockedDigest: input.expectedBaseLockedDigest }
        : { contract: structuredClone(contract), observation: structuredClone(observation), coverage: structuredClone(input.coverage) };
      result = evaluateTracked(rule, context);
    } catch (error) {
      return unknown(`Rule evaluator error: ${String(error)}`);
    }
    if (result.verdict !== 'NOT_APPLICABLE') {
      const missing = rule.requiredProbes.filter((probe) => !hasProbe(observation, probe));
      if (missing.length > 0) return unknown(`Probes have no execution evidence: ${missing.join(', ')}.`, result.thresholdsUsed);
    }
    result.falsificationTarget = result.verdict === 'PASS' ? null :
      classifyFalsification({ ruleResult: result, contract, observation }, rule).target;
    return result;
  }

  // GN-02 aggregates applicable evidence obligations from the other evaluations.
  const evaluated = new Map<string, RuleEvaluationResult>();
  for (const id of active) {
    if (id === 'GN-02') continue;
    const result = evaluate(id);
    evaluated.set(id, result);
    const rule = rules.get(id);
    if (result.verdict !== 'NOT_APPLICABLE') {
      for (const probe of rule?.requiredProbes ?? []) applicableProbes.add(probe);
    }
    if (rule?.requiresRuntimeObservation && result.verdict === 'UNKNOWN' && result.falsificationTarget === 'evaluator_behavior') {
      incompleteProbeRuleIds.push(id);
    }
  }
  evaluated.set('GN-02', evaluate('GN-02'));
  const ruleResults = active.map((id) => evaluated.get(id)!);

  const measuredObligations = new Set(input.coverage?.fulfilledObligationIds ?? []);
  const uncoveredObligations = [...new Set(input.coverage?.unfulfilledObligationIds ?? [])];
  const summary = {
    totalActive: ruleResults.length, passed: 0, failed: 0, unknown: 0, notApplicable: 0,
  };
  for (const { verdict } of ruleResults) {
    switch (verdict) {
      case 'PASS': summary.passed++; break;
      case 'FAIL': summary.failed++; break;
      case 'UNKNOWN': summary.unknown++; break;
      case 'NOT_APPLICABLE': summary.notApplicable++; break;
    }
  }
  const hasOpenAssumptions = contract.assumptions.some((assumption) => !confirmedAtRevision(assumption, contract.revision));
  const admission = summary.failed > 0 || summary.unknown > 0 || uncoveredObligations.length > 0
    ? 'BLOCKED' : hasOpenAssumptions ? 'PROVISIONAL' : 'RELEASE_READY';
  const ruleSetRev = hashCanonical({
    packs: Object.fromEntries([...packs].map(([id, pack]) => [id, pack.version])),
    rules: Object.fromEntries([...rules].map(([id, { evaluate, ...metadata }]) => [id, metadata])),
  });
  const witness: Omit<ScopedProofWitness, 'witnessId'> = {
    schemaVersion: '3.5.0', issuedAt: observation?.observedAt ?? '1970-01-01T00:00:00.000Z',
    projectId: contract.projectId, snapshotRevision: contract.revision, contractHash, artifactHash, ruleSetRev,
    verifierRev: observation?.verifierRev ?? 'unobserved', assumptionRev: hashCanonical(contract.assumptions),
    env: observation?.env ?? { chromiumVersion: '', platform: '', webglRenderer: '', headless: false },
    coverage: { totalObligations: input.coverage?.totalObligations ?? 0, measuredObligations: measuredObligations.size, uncoveredObligations },
    summary, ruleResults, admission,
  };
  return { ...witness, witnessId: hashCanonical({ witness, observation }) };
}
