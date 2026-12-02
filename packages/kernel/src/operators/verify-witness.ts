import {
  collectorAttestationPayload, computeObservationCoreHash, computeRuleSetRev, computeVisualContractHash,
  EUContractGraphSchema, hashCanonical, loadKaiwuPolicy, RuntimeObservationSchema, ScopedProofWitnessSchema,
  verifyCanonicalSignature,
} from '@kaiwu/core-contracts';
import type {
  AdjudicatedWitness, EUContractGraph, EngineeringVerdict, LoadedPolicy, PolicyId, RuleEvaluationResult,
  RuntimeObservation, ScopedProofWitness,
} from '@kaiwu/core-contracts';
import { activeRuleIds, confirmedAtRevision, matchesVisualReview, observationMatchesTier } from '../model.js';

export interface VerifyWitnessInput {
  witness: ScopedProofWitness;
  contract: EUContractGraph;
  artifactHash: string;
  publicKeyPem: string;
  expectedPolicyId?: PolicyId;
  observation?: RuntimeObservation | null;
}

export interface VerifyWitnessResult {
  ok: boolean;
  errors: Array<{
    code:
      | 'SCHEMA_INVALID'
      | 'PROJECT_MISMATCH'
      | 'REVISION_MISMATCH'
      | 'CONTRACT_HASH_MISMATCH'
      | 'VISUAL_CONTRACT_HASH_MISMATCH'
      | 'ARTIFACT_HASH_MISMATCH'
      | 'ASSUMPTION_REV_MISMATCH'
      | 'POLICY_MISMATCH'
      | 'MISSING_COLLECTOR_ATTESTATION'
      | 'INVALID_COLLECTOR_SIGNATURE'
      | 'INVALID_WITNESS_SIGNATURE'
      | 'OBSERVATION_HASH_MISMATCH'
      | 'SUMMARY_MISMATCH'
      | 'VERDICT_OR_PERMISSION_MISMATCH'
      | 'WITNESS_ID_MISMATCH';
    detail: string;
  }>;
}

export type WitnessCore = Omit<AdjudicatedWitness, 'witnessId' | 'witnessAttestation'>;

export function witnessSigningPayload(witnessCore: WitnessCore) {
  return { witnessCore, observationHash: witnessCore.observationHash };
}

export function summarizeRuleResults(ruleResults: RuleEvaluationResult[]): AdjudicatedWitness['summary'] {
  const summary = { totalActive: ruleResults.length, passed: 0, failed: 0, unknown: 0, notApplicable: 0 };
  for (const { verdict } of ruleResults) {
    switch (verdict) {
      case 'PASS': summary.passed++; break;
      case 'FAIL': summary.failed++; break;
      case 'UNKNOWN': summary.unknown++; break;
      case 'NOT_APPLICABLE': summary.notApplicable++; break;
    }
  }
  return summary;
}

type VerdictInput = Pick<WitnessCore, 'artifactHash' | 'visualContractHash' | 'visualReview' | 'adjudicationTier' |
  'baseObservationTier' | 'ruleResults' | 'coverage'> & Partial<Pick<WitnessCore, 'reusedProbes' | 'parentObservationHash'>> & {
  contract: EUContractGraph;
  policy: LoadedPolicy['policy'];
  hasVerifiedObservation: boolean;
  hasWitnessAttestation: boolean;
};

export function deriveVerdictsAndPermissions({
  contract, artifactHash, visualContractHash, visualReview, adjudicationTier, baseObservationTier,
  ruleResults, coverage, policy, hasVerifiedObservation, hasWitnessAttestation, reusedProbes, parentObservationHash,
}: VerdictInput): Pick<AdjudicatedWitness, 'engineering' | 'visual' | 'permissions' | 'admission'> {
  const summary = summarizeRuleResults(ruleResults);
  const passed = new Set(ruleResults.filter(({ verdict }) => verdict === 'PASS').map(({ ruleId }) => ruleId));
  const complete = new Set(ruleResults.map(({ ruleId }) => ruleId));
  const needsMoreEdges = contract.edges.length < policy.minCausalEdgesForFlagship;
  const engineering: EngineeringVerdict = summary.failed > 0 || coverage.uncoveredObligations.length > 0 || needsMoreEdges
    ? 'FAIL'
    : !hasVerifiedObservation || summary.unknown > 0 || !passed.has('GN-05') ||
      activeRuleIds(contract, new Map()).some((id) => !complete.has(id))
      ? 'UNKNOWN'
      : 'PASS';
  const visual = matchesVisualReview(visualReview, artifactHash, visualContractHash) ? visualReview.status : 'PENDING';
  const assumptionsClosed = contract.assumptions.every((item) => confirmedAtRevision(item, contract.revision));
  const preview = hasVerifiedObservation && passed.has('GN-01') && passed.has('GN-05');
  const stagingShare = preview && engineering === 'PASS' && hasWitnessAttestation;
  const productionExport = stagingShare && baseObservationTier === 'tier2_full' && adjudicationTier !== 'tier1_partial' &&
    !reusedProbes?.length && parentObservationHash == null &&
    (!policy.requireZeroOpenAssumptionsForExport || assumptionsClosed) && visual !== 'REJECTED' &&
    (!policy.requireVisualSignoffForExport || visual === 'SIGNED_OFF');
  return {
    engineering, visual, permissions: Object.freeze({ preview, stagingShare, productionExport }),
    admission: productionExport ? 'RELEASE_READY' : stagingShare ? 'PROVISIONAL' : 'BLOCKED',
  };
}

export function verifyWitness(input: VerifyWitnessInput): VerifyWitnessResult {
  const errors: VerifyWitnessResult['errors'] = [];
  const add = (code: VerifyWitnessResult['errors'][number]['code'], detail: string) => { errors.push({ code, detail }); };
  const parsedWitness = ScopedProofWitnessSchema.safeParse(input.witness);
  const parsedContract = EUContractGraphSchema.safeParse(input.contract);
  const parsedObservation = input.observation == null ? null : RuntimeObservationSchema.safeParse(input.observation);
  if (!parsedWitness.success || parsedWitness.data.schemaVersion !== '3.6.0') {
    add('SCHEMA_INVALID', 'Expected a v3.6 scoped proof witness.');
  }
  if (!parsedContract.success) add('SCHEMA_INVALID', 'Invalid EU contract graph.');
  if (parsedObservation?.success === false) add('SCHEMA_INVALID', 'Invalid runtime observation.');
  if (errors.length > 0 || !parsedWitness.success || !parsedContract.success) return { ok: false, errors };

  const witness = parsedWitness.data;
  const contract = parsedContract.data;
  const observation = parsedObservation?.success ? parsedObservation.data : null;
  const contractHash = hashCanonical(contract);
  const visualContractHash = computeVisualContractHash(contract);
  if (witness.projectId !== contract.projectId) add('PROJECT_MISMATCH', 'Witness belongs to another project.');
  if (witness.snapshotRevision !== contract.revision) add('REVISION_MISMATCH', 'Witness revision does not match the snapshot.');
  if (witness.contractHash !== contractHash) add('CONTRACT_HASH_MISMATCH', 'The contract has changed.');
  if (witness.visualContractHash !== visualContractHash) add('VISUAL_CONTRACT_HASH_MISMATCH', 'The visual contract has changed.');
  if (witness.artifactHash !== input.artifactHash) add('ARTIFACT_HASH_MISMATCH', 'Witness belongs to another artifact.');
  if (witness.assumptionRev !== hashCanonical(contract.assumptions)) add('ASSUMPTION_REV_MISMATCH', 'The assumption ledger has changed.');

  const policy = loadKaiwuPolicy(witness.policyId);
  const ruleIds = witness.ruleResults.map(({ ruleId }) => ruleId);
  if ((input.expectedPolicyId !== undefined && witness.policyId !== input.expectedPolicyId) ||
      witness.ruleSetRev !== computeRuleSetRev(ruleIds, policy)) {
    add('POLICY_MISMATCH', 'Witness policy or rule-set revision differs.');
  }

  const reused = witness.adjudicationTier === 'tier0_readjudicate';
  const reviewingCurrentRevision = reused && witness.reusedObservationFromRev === witness.snapshotRevision;
  if (reused ? !witness.reusedObservationFromRev || (reviewingCurrentRevision &&
      (observation?.contractHash !== contractHash || !matchesVisualReview(witness.visualReview, input.artifactHash, visualContractHash)))
    : witness.reusedObservationFromRev !== null) {
    add('REVISION_MISMATCH', 'The source revision does not match the claimed full observation reuse.');
  }

  let hasVerifiedObservation = false;
  if (witness.baseObservationTier === 'tier2_full') {
    if (!witness.collectorAttestation) add('MISSING_COLLECTOR_ATTESTATION', 'Full runtime evidence requires a collector signature.');
    if (!observation) {
      add('OBSERVATION_HASH_MISMATCH', 'Supply the runtime observation bound to this witness.');
    } else {
      const matches = observation.observationHash === witness.observationHash &&
        computeObservationCoreHash(observation) === witness.observationHash &&
        observation.artifactHash === witness.artifactHash && observation.verifierRev === witness.verifierRev &&
        (reused || observation.contractHash === contractHash) && hashCanonical(observation.env) === hashCanonical(witness.env) &&
        observationMatchesTier(observation, witness.adjudicationTier) &&
        hashCanonical(observation.reusedProbes ?? []) === hashCanonical(witness.reusedProbes) &&
        (observation.reusedFromObservationHash ?? null) === witness.parentObservationHash;
      if (!matches) add('OBSERVATION_HASH_MISMATCH', 'The observation does not match the signed runtime evidence.');
      if (witness.collectorAttestation) {
        const verified = verifyCanonicalSignature(
          collectorAttestationPayload(observation, visualContractHash), witness.collectorAttestation, input.publicKeyPem,
        );
        const sameAttestation = hashCanonical(observation.collectorAttestation ?? null) === hashCanonical(witness.collectorAttestation);
        if (!sameAttestation || !verified.ok) {
          add('INVALID_COLLECTOR_SIGNATURE', verified.reason ?? 'The witness and observation collector attestations differ.');
        }
        hasVerifiedObservation = matches && sameAttestation && verified.ok;
      }
    }
  } else if (reused || witness.observationHash !== null || witness.collectorAttestation !== null || observation !== null ||
      witness.reusedProbes.length > 0 || witness.parentObservationHash !== null) {
    add('OBSERVATION_HASH_MISMATCH', 'The witness has no authenticated base observation.');
  }

  const summary = summarizeRuleResults(witness.ruleResults);
  const distinctRuleIds = new Set(ruleIds);
  const uncovered = new Set(witness.coverage.uncoveredObligations);
  if (hashCanonical(summary) !== hashCanonical(witness.summary) || distinctRuleIds.size !== ruleIds.length ||
      activeRuleIds(contract, new Map()).some((id) => !distinctRuleIds.has(id)) ||
      uncovered.size !== witness.coverage.uncoveredObligations.length ||
      witness.coverage.measuredObligations + uncovered.size > witness.coverage.totalObligations) {
    add('SUMMARY_MISMATCH', 'Rule totals, active rules, or coverage counts are inconsistent.');
  }
  const derived = deriveVerdictsAndPermissions({
    ...witness, contract, artifactHash: input.artifactHash, visualContractHash, policy: policy.policy, hasVerifiedObservation,
    hasWitnessAttestation: witness.witnessAttestation !== null,
  });
  const { engineering, visual, permissions, admission } = witness;
  if (hashCanonical(derived) !== hashCanonical({ engineering, visual, permissions, admission })) {
    add('VERDICT_OR_PERMISSION_MISMATCH', 'Verdicts, permissions, and admission must match the evidence and policy.');
  }

  const { witnessAttestation, witnessId, ...witnessCore } = witness;
  const payload = witnessSigningPayload(witnessCore);
  if (witnessId !== hashCanonical(payload)) add('WITNESS_ID_MISMATCH', 'Witness ID does not match the canonical witness.');
  const signature = witnessAttestation && verifyCanonicalSignature(payload, witnessAttestation, input.publicKeyPem);
  if (!signature?.ok) add('INVALID_WITNESS_SIGNATURE', signature?.reason ?? 'Missing witness attestation.');
  return { ok: errors.length === 0, errors };
}
