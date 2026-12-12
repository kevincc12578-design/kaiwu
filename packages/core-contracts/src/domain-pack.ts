import type { AtomRegistry, BranchId, DomainId, EUContractGraph } from './contract.js';
import type { FalsificationTarget, RuleVerdict } from './epistemic.js';
import type { CoverageReport, RuntimeObservation } from './witness.js';

export type ProbeCapability =
  | 'static-ast'
  | 'viewport-layout'
  | 'token-computed'
  | 'fsm-replay'
  | 'keyboard-focus'
  | 'scroll-monotonic'
  | 'webgl-budget'
  | 'webgl-context-loss'
  | 'reduced-motion'
  | 'kit-extremes'
  | 'visual-composition'
  | 'visual-contrast'
  | 'locked-geometry'
  | 'motion-craft';

export interface RuleEvaluationContext {
  contract: EUContractGraph;
  observation: RuntimeObservation | null;
  coverage?: CoverageReport;
  thresholds: Record<string, number | string | boolean | readonly string[]>;
  recordThresholdRead: (key: string) => void;
}

export interface RuleEvalOutput {
  verdict: RuleVerdict;
  metric: string;
  detail: string;
  violatedNodeIds: string[];
  falsificationTarget?: FalsificationTarget | null;
}

export interface RegisteredRule {
  ruleId: string;
  domain: DomainId | 'general';
  name: string;
  description: string;
  severity: 'BLOCKER';
  requiresRuntimeObservation: boolean;
  requiredProbes: ProbeCapability[];
  thresholds: Record<string, number | string | boolean | readonly string[]>;
  declaredThresholdKeys: readonly string[];
  evaluate: (ctx: RuleEvaluationContext) => RuleEvalOutput;
}

export interface SlotSchema {
  slotId: string;
  level: 'L1' | 'L2';
  required: boolean;
  description: string;
}

export interface PerturbationCase {
  id: string;
  targetRuleId: string;
  expectedTarget: FalsificationTarget;
  description: string;
}

export interface DomainPack {
  id: DomainId;
  name: string;
  branch: BranchId;
  version: string;
  atomSectionsRequired: Array<keyof AtomRegistry>;
  slotSchemas: SlotSchema[];
  rules: RegisteredRule[];
  requiredProbes: ProbeCapability[];
  falsifiers: PerturbationCase[];
}
