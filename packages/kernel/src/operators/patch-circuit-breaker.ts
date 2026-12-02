import { canonicalJson, hashCanonical } from '@kaiwu/core-contracts';
import type { EUContractGraph, ScopedProofWitness } from '@kaiwu/core-contracts';

export interface CircuitBreakerState {
  projectId: string;
  maxRounds: number;
  maxRepeatedSignature: number;
  lastPassedRevision: string | null;
  lastPassedContract: EUContractGraph | null;
  attempts: Array<{ round: number; revision: string; failureSignature: string | null; passed: boolean }>;
  halted: boolean;
  haltReason: 'CIRCUIT_BREAKER_REPEATED_SIGNATURE' | 'CIRCUIT_BREAKER_MAX_ROUNDS' | null;
}

export function computeFailureSignature(
  witness: Pick<ScopedProofWitness, 'ruleResults'> & { extraErrorCodes?: string[] },
): string {
  const rules = witness.ruleResults
    .filter(({ verdict }) => verdict === 'FAIL' || verdict === 'UNKNOWN')
    .map(({ ruleId, verdict, violatedNodeIds }) =>
      canonicalJson({ ruleId, verdict, violatedNodeIds: [...new Set(violatedNodeIds)].sort() }))
    .sort();
  const extraErrorCodes = [...new Set(witness.extraErrorCodes ?? [])].sort();
  return hashCanonical({ rules, extraErrorCodes });
}

export function createPatchCircuitBreaker(input: {
  projectId: string;
  lastPassedContract?: EUContractGraph | null;
  maxRounds?: number;
  maxRepeatedSignature?: number;
}): CircuitBreakerState {
  const { projectId, lastPassedContract = null, maxRounds = 3, maxRepeatedSignature = 2 } = input;
  return {
    projectId, maxRounds, maxRepeatedSignature, lastPassedRevision: lastPassedContract?.revision ?? null,
    lastPassedContract: structuredClone(lastPassedContract), attempts: [], halted: false, haltReason: null,
  };
}

export function recordPatchVerificationAttempt(state: CircuitBreakerState, input: {
  revision: string;
  contract: EUContractGraph;
  witness: ScopedProofWitness;
  extraErrorCodes?: string[];
}): {
  nextState: CircuitBreakerState;
  action: 'PASS_COMMIT' | 'CONTINUE_PATCH' | 'HALT_AND_ROLLBACK';
  rollbackContract: EUContractGraph | null;
} {
  if (state.halted) return { nextState: state, action: 'HALT_AND_ROLLBACK', rollbackContract: state.lastPassedContract };
  const { revision, contract, witness, extraErrorCodes } = input;
  const passed = witness.engineering === 'PASS' && !extraErrorCodes?.length;
  const failureSignature = passed ? null : computeFailureSignature({ ruleResults: witness.ruleResults, extraErrorCodes });
  const attempts = [...state.attempts, { round: state.attempts.length + 1, revision, failureSignature, passed }];
  const nextState = { ...state, attempts };
  if (passed) {
    return {
      nextState: { ...nextState, lastPassedRevision: revision, lastPassedContract: structuredClone(contract) },
      action: 'PASS_COMMIT', rollbackContract: null,
    };
  }
  const repeatLimit = state.maxRepeatedSignature;
  const repeated = attempts.length >= repeatLimit && attempts.slice(-repeatLimit)
    .every((attempt) => attempt.failureSignature === failureSignature);
  const haltReason = repeated ? 'CIRCUIT_BREAKER_REPEATED_SIGNATURE'
    : attempts.length >= state.maxRounds ? 'CIRCUIT_BREAKER_MAX_ROUNDS' : null;
  if (haltReason) {
    return {
      nextState: { ...nextState, halted: true, haltReason },
      action: 'HALT_AND_ROLLBACK', rollbackContract: state.lastPassedContract,
    };
  }
  return { nextState, action: 'CONTINUE_PATCH', rollbackContract: null };
}
