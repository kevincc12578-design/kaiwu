import { hashCanonical } from '@kaiwu/core-contracts';
import type {
  EUContractGraph, FalsificationTarget, RegisteredRule, RuleEvaluationResult, RuntimeObservation,
} from '@kaiwu/core-contracts';
import { confirmedAtRevision, hasProbe } from '../model.js';

export interface FalsificationInput {
  ruleResult: RuleEvaluationResult;
  contract: EUContractGraph;
  observation: RuntimeObservation | null;
}

export function classifyFalsification(
  { ruleResult, contract, observation }: FalsificationInput, rule?: RegisteredRule, observationAlreadyScoped = false,
) {
  const classification = (target: FalsificationTarget, rationale: string, recommendedAction: string) =>
    ({ target, rationale, recommendedAction });
  const indicated = ruleResult.falsificationTarget;
  const missingRuntime = rule?.requiresRuntimeObservation &&
    (!observation || (!observationAlreadyScoped && observation.contractHash !== hashCanonical(contract)) ||
      rule.requiredProbes.some((probe) => !hasProbe(observation, probe)));

  if (indicated === 'evaluator_behavior' || (missingRuntime && ruleResult.verdict !== 'NOT_APPLICABLE')) {
    return classification('evaluator_behavior', ruleResult.detail, 'Repair or rerun the evaluator with observation bound to this artifact and contract.');
  }
  if (ruleResult.verdict === 'NOT_APPLICABLE' || indicated === 'rule_applicability') {
    return classification('rule_applicability', ruleResult.detail, 'Keep the scope exemption with the rule and verify its applicability after scope changes.');
  }
  if (indicated === 'empirical_rule_claim') {
    return classification('empirical_rule_claim', ruleResult.detail, 'Reproduce the counterevidence and review the empirical claim and its threshold.');
  }
  if (indicated === 'input_assumption') {
    return classification('input_assumption', ruleResult.detail, 'Resolve the prerequisite or obtain evidence scoped to this revision.');
  }
  if (ruleResult.verdict === 'UNKNOWN') {
    return classification('evaluator_behavior', ruleResult.detail, 'Obtain the missing probe evidence and rerun the evaluator.');
  }
  const gap = contract.assumptions.find((assumption) => assumption.boundRuleId === ruleResult.ruleId &&
    (ruleResult.violatedNodeIds.length === 0 || ruleResult.violatedNodeIds.includes(assumption.euId)) &&
    !confirmedAtRevision(assumption, contract.revision));
  if (ruleResult.verdict === 'FAIL' && indicated !== 'implementation_conformance' && gap) {
    return classification('input_assumption', `Assumption ${gap.assumptionId} is unconfirmed for ${gap.euId}: ${gap.evidenceGap}`,
      'Supply the missing evidence or revise the assumption before evaluating the implementation again.');
  }
  return classification('implementation_conformance', ruleResult.detail, 'Inspect the measured violation and repair the affected implementation.');
}
