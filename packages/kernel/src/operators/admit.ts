import {
  AttestationSignatureSchema, collectorAttestationPayload, computeObservationCoreHash, computeRuleSetRev,
  computeVisualContractHash, EUContractGraphSchema, EU_LEVEL_HIERARCHY_INVALID, hashCanonical, loadKaiwuPolicy, RuntimeObservationSchema,
  verifyCanonicalSignature, VisualReviewRecordSchema,
} from '@kaiwu/core-contracts';
import type {
  AdjudicatedWitness, AdjudicationTier, AttestationSignature, CoverageReport, EUContractGraph, PolicyId,
  ProbeCapability, RenderBudgetTier, RuleEvaluationResult, RuntimeObservation, VisualReviewRecord,
} from '@kaiwu/core-contracts';
import { z } from 'zod';
import type { GateContext } from '../general-rules.js';
import { evaluateTracked } from '../integrity.js';
import { activeRuleIds, hasProbe, matchesVisualReview, observationMatchesTier } from '../model.js';
import type { PackIndex, RuleIndex } from '../model.js';
import { classifyFalsification } from './falsify.js';
import { deriveVerdictsAndPermissions, summarizeRuleResults, witnessSigningPayload } from './verify-witness.js';
import type { WitnessCore } from './verify-witness.js';

export interface AdmitInput {
  contract: EUContractGraph;
  observation: RuntimeObservation | null;
  coverage?: CoverageReport;
  artifactHash: string;
  expectedBaseLockedDigest?: string;
  policyId?: PolicyId;
  visualReview?: VisualReviewRecord | null;
  adjudicationTier?: AdjudicationTier;
  reusedObservationFromRev?: string | null;
  /** Resolve this directory in the Node host when binding the signing hooks. */
  trustRootDir?: string;
  publicKeyPem?: string;
  signWitness?: (payload: unknown) => AttestationSignature;
  verifyCollector?: (payload: unknown, attestation: AttestationSignature) => { ok: boolean; reason?: string };
}

type SignedObservation = RuntimeObservation & { observationHash: string; collectorAttestation: AttestationSignature };

const admissionGraphShape = z.object(EUContractGraphSchema.shape);

function parseContractForAdmission(input: EUContractGraph): EUContractGraph {
  const parsed = EUContractGraphSchema.safeParse(input);
  if (parsed.success) return parsed.data;
  if (parsed.error.issues.some((issue) => issue.code !== 'custom' || issue.params?.code !== EU_LEVEL_HIERARCHY_INVALID)) {
    throw parsed.error;
  }
  // GN-01 reports the affected EUs when hierarchy issues are the only schema errors.
  return admissionGraphShape.parse(input);
}

function scopedObservation(input: AdmitInput, contractHash: string, visualContractHash: string):
  { observation: SignedObservation | null; gap: string } {
  const missing = (gap: string) => ({ observation: null, gap });
  if (input.observation === null) return missing('No runtime observation.');
  const parsed = RuntimeObservationSchema.safeParse(input.observation);
  if (!parsed.success) return missing('Malformed runtime observation.');
  const observation = parsed.data;
  const tier = input.adjudicationTier ?? 'tier2_full';
  const reused = tier === 'tier0_readjudicate';
  if (observation.artifactHash !== input.artifactHash || (!reused && observation.contractHash !== contractHash)) {
    return missing('Observation hashes do not match this contract and artifact.');
  }
  if (!observationMatchesTier(observation, tier)) return missing('Observation probe provenance does not match this tier.');
  if (reused) {
    const sourceRevision = input.reusedObservationFromRev;
    if (!sourceRevision || (sourceRevision === input.contract.revision &&
        (observation.contractHash !== contractHash || !matchesVisualReview(input.visualReview, input.artifactHash, visualContractHash)))) {
      return missing('Tier 0 requires the source revision of a full observation or a matching current visual review.');
    }
  }
  const { observationHash, collectorAttestation } = observation;
  if (!observationHash || !collectorAttestation || observationHash !== computeObservationCoreHash(observation)) {
    return missing('Collector attestation or observation hash is missing or invalid.');
  }
  const payload = collectorAttestationPayload(observation, visualContractHash);
  if (collectorAttestation.payloadHash !== hashCanonical(payload)) return missing('Collector attestation has a different scope.');
  try {
    const verified = input.publicKeyPem
      ? verifyCanonicalSignature(payload, collectorAttestation, input.publicKeyPem)
      : input.verifyCollector?.(payload, collectorAttestation);
    if (!verified?.ok) return missing(verified?.reason ?? 'Collector attestation could not be verified.');
  } catch {
    return missing('Collector attestation could not be verified.');
  }
  return { observation: { ...observation, observationHash, collectorAttestation }, gap: '' };
}

function signWitness(input: AdmitInput, core: WitnessCore, witnessId: string): AttestationSignature | null {
  if (!input.signWitness) return null;
  const payload = witnessSigningPayload(core);
  try {
    const parsed = AttestationSignatureSchema.safeParse(input.signWitness(payload));
    if (!parsed.success || parsed.data.payloadHash !== witnessId ||
        (core.collectorAttestation && core.collectorAttestation.keyId !== parsed.data.keyId)) return null;
    if (input.publicKeyPem && !verifyCanonicalSignature(payload, parsed.data, input.publicKeyPem).ok) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function resolveSpatialBudgetTier(contract: EUContractGraph): RenderBudgetTier | null {
  let tier: RenderBudgetTier | null = null;
  for (const { rendered, spatial } of contract.nodes) {
    if (!rendered || (spatial?.tier !== 'DOM_SYNCED_3D' && spatial?.tier !== 'SCROLL_STAGE_3D')) continue;
    if (spatial.renderBudgetTier === 'instanced_mesh') return 'instanced_mesh';
    if (spatial.renderBudgetTier === 'shader_single_pass') tier = 'shader_single_pass';
  }
  return tier;
}

export function admit(input: AdmitInput, packs: PackIndex, rules: RuleIndex): AdjudicatedWitness {
  const { artifactHash } = input;
  const contract = parseContractForAdmission(input.contract);
  const contractHash = hashCanonical(contract);
  const visualContractHash = computeVisualContractHash(contract);
  const policy = loadKaiwuPolicy(input.policyId);
  const { observation, gap } = scopedObservation(input, contractHash, visualContractHash);
  // Existing domain evaluators read executedProbes to find available measurements.
  // Keep this evaluation view separate from the signed record of fresh executions.
  const evaluationObservation = observation?.reusedProbes?.length
    ? { ...observation, executedProbes: [...new Set([...observation.executedProbes, ...observation.reusedProbes])] }
    : observation;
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
      const overrides = policy.policy.thresholdOverrides[ruleId];
      let policyThresholds = overrides;
      if (ruleId === 'UI-03') policyThresholds = { min_causal_edges: policy.policy.minCausalEdgesForFlagship, ...overrides };
      if (ruleId === 'V-01') policyThresholds = {
        ...overrides, ...policy.policy.visualBudgetsByBranch[contract.primaryBranch],
      };
      if (ruleId === 'S3D-02') {
        const tier = resolveSpatialBudgetTier(contract);
        if (tier) policyThresholds = { ...overrides, ...policy.policy.spatialBudgetsByTier[tier] };
      }
      const context: Omit<GateContext, 'thresholds' | 'recordThresholdRead'> = rule.domain === 'general'
        ? { contract, observation: evaluationObservation, coverage: input.coverage, packs, applicableProbes, incompleteProbeRuleIds,
          expectedBaseLockedDigest: input.expectedBaseLockedDigest }
        : { contract: structuredClone(contract), observation: structuredClone(evaluationObservation), coverage: structuredClone(input.coverage) };
      const configuredRule = policyThresholds ? { ...rule, thresholds: { ...rule.thresholds, ...policyThresholds } } : rule;
      result = evaluateTracked(configuredRule, context);
    } catch (error) {
      return unknown(`Rule evaluator error: ${String(error)}`);
    }
    if (result.verdict !== 'NOT_APPLICABLE') {
      const missing = rule.requiredProbes.filter((probe) => !hasProbe(evaluationObservation, probe));
      if (missing.length > 0) return unknown(`Probes have no execution evidence: ${missing.join(', ')}.`, result.thresholdsUsed);
    }
    result.falsificationTarget = result.verdict === 'PASS' ? null :
      classifyFalsification({ ruleResult: result, contract, observation: evaluationObservation }, rule, true).target;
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
  const ruleSetRev = computeRuleSetRev(active, policy);
  const adjudicationTier = input.adjudicationTier ?? 'tier2_full';
  const unsigned = {
    schemaVersion: '3.6.0', issuedAt: observation?.observedAt ?? '1970-01-01T00:00:00.000Z',
    projectId: contract.projectId, snapshotRevision: contract.revision, contractHash, artifactHash, ruleSetRev,
    verifierRev: observation?.verifierRev ?? 'unobserved', assumptionRev: hashCanonical(contract.assumptions),
    env: observation?.env ?? { chromiumVersion: '', platform: '', webglRenderer: '', headless: false },
    coverage: { totalObligations: input.coverage?.totalObligations ?? 0, measuredObligations: measuredObligations.size, uncoveredObligations },
    summary: summarizeRuleResults(ruleResults), ruleResults,
    policyId: policy.policy.id, visualContractHash, adjudicationTier,
    baseObservationTier: observation ? 'tier2_full' : 'none',
    reusedObservationFromRev: adjudicationTier === 'tier0_readjudicate' ? input.reusedObservationFromRev ?? null : null,
    reusedProbes: adjudicationTier === 'tier1_partial' ? observation?.reusedProbes ?? [] : [],
    parentObservationHash: adjudicationTier === 'tier1_partial' ? observation?.reusedFromObservationHash ?? null : null,
    observationHash: observation?.observationHash ?? null,
    collectorAttestation: observation?.collectorAttestation ?? null,
    visualReview: input.visualReview ? VisualReviewRecordSchema.parse(input.visualReview) : null,
  } as const;
  const derive = (hasWitnessAttestation: boolean): WitnessCore => ({
    ...unsigned,
    ...deriveVerdictsAndPermissions({
      ...unsigned, contract, policy: policy.policy, hasVerifiedObservation: observation !== null, hasWitnessAttestation,
    }),
  });
  const candidate = derive(input.signWitness !== undefined);
  const candidateId = hashCanonical(witnessSigningPayload(candidate));
  const witnessAttestation = signWitness(input, candidate, candidateId);
  if (witnessAttestation) return { ...candidate, witnessId: candidateId, witnessAttestation };
  const safe = input.signWitness ? derive(false) : candidate;
  return { ...safe, witnessId: hashCanonical(witnessSigningPayload(safe)), witnessAttestation: null };
}
