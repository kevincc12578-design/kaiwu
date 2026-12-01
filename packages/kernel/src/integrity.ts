import { RuleEvaluationResultSchema } from '@kaiwu/core-contracts';
import type { DomainPack, EUContractGraph, RegisteredRule, RuleEvaluationResult } from '@kaiwu/core-contracts';
import type { GateContext } from './general-rules.js';
import { DOMAIN_RULE_IDS, GENERAL_RULE_IDS } from './model.js';

export function evaluateTracked(
  rule: RegisteredRule,
  context: Omit<GateContext, 'thresholds' | 'recordThresholdRead'>,
): RuleEvaluationResult {
  const thresholdsUsed = new Set<string>();
  const reported = new Set<string>();
  const thresholds = new Proxy(rule.thresholds, {
    get(target, key, receiver) {
      if (typeof key === 'string' && Object.hasOwn(target, key)) thresholdsUsed.add(key);
      return Reflect.get(target, key, receiver);
    },
    set() { return false; },
    deleteProperty() { return false; },
    defineProperty() { return false; },
  });
  const result = rule.evaluate({ ...context, thresholds, recordThresholdRead: (key) => reported.add(key) });
  for (const key of reported) {
    if (!thresholdsUsed.has(key)) throw new Error(`${rule.ruleId} reported a threshold without reading it: ${key}.`);
  }
  return RuleEvaluationResultSchema.parse({
    ...result,
    ruleId: rule.ruleId, domain: rule.domain, name: rule.name, severity: rule.severity,
    thresholdsUsed: [...thresholdsUsed], falsificationTarget: result?.falsificationTarget ?? null,
  });
}

// Startup exercises the real evaluators without supplying runtime proof. Each evaluator
// reads its threshold configuration on entry, before checking evidence applicability.
const integrityContract: EUContractGraph = {
  schemaVersion: '3.5.0', projectId: 'kernel-integrity', revision: 'integrity', title: 'Kernel integrity',
  activeDomains: ['uiux'], primaryBranch: 'APP_WORKBENCH', recipeId: 'pro-workbench', rootId: 'root',
  nodes: [{
    id: 'root', name: 'Root', level: 'L0', parentId: null, childrenIds: [], nodeKind: 'root', role: 'root',
    templateSlot: null, rendered: false, mutable: 'OPEN', atomRefs: [], assertions: [],
    epistemic: {
      origin: 'observed', validation: 'pending',
      lineage: { sourceRefs: [], parentRefs: [], operatorRef: 'integrity', ruleRevRefs: [], baseSnapshotRev: 'integrity' },
    },
  }],
  edges: [], opaqueArtifactRefs: [], unresolvedRegions: [], assumptions: [],
  atoms: { surface: {}, typography: {}, layout: {}, motion: {}, spatial3d: {}, narrative: {}, evidence: {} },
};

export function copyPack(pack: DomainPack): DomainPack {
  const { rules, ...metadata } = pack;
  return {
    ...structuredClone(metadata),
    rules: rules.map(({ evaluate, ...rule }) => {
      const cloned = structuredClone(rule);
      for (const value of Object.values(cloned.thresholds)) {
        if (Array.isArray(value)) Object.freeze(value);
      }
      Object.freeze(cloned.thresholds);
      return { ...cloned, evaluate };
    }),
  };
}

export function assertRulesIntegrity(
  general: readonly RegisteredRule[],
  packs: Iterable<DomainPack>,
): { ok: true; totalRules: number; totalThresholds: number } {
  const rules = new Map<string, RegisteredRule>();
  let totalThresholds = 0;

  function checkGroup(group: readonly RegisteredRule[], required: readonly string[], domain: RegisteredRule['domain']) {
    for (const rule of group) {
      if (!rule.ruleId.trim() || !rule.name.trim() || rule.domain !== domain || typeof rule.evaluate !== 'function') {
        throw new Error(`Invalid or empty rule implementation: ${rule.ruleId || domain}.`);
      }
      if (rules.has(rule.ruleId)) throw new Error(`Duplicate rule ID: ${rule.ruleId}.`);
      rules.set(rule.ruleId, rule);

      const keys = Object.keys(rule.thresholds);
      const declared = new Set(rule.declaredThresholdKeys);
      if (declared.size !== rule.declaredThresholdKeys.length || keys.length !== declared.size ||
          keys.some((key) => !declared.has(key))) {
        throw new Error(`${rule.ruleId} threshold declarations do not match its configuration.`);
      }

      let result: RuleEvaluationResult;
      try {
        result = evaluateTracked(rule, { contract: structuredClone(integrityContract), observation: null });
      } catch (error) {
        throw new Error(`Invalid rule implementation ${rule.ruleId}: ${String(error)}`, { cause: error });
      }
      if (rule.requiresRuntimeObservation && result.verdict === 'PASS') {
        throw new Error(`Invalid rule implementation ${rule.ruleId}: runtime rule passed without evidence.`);
      }
      const unused = keys.filter((key) => !result.thresholdsUsed.includes(key));
      if (unused.length > 0) throw new Error(`${rule.ruleId} has unconsumed thresholds: ${unused.join(', ')}.`);
      totalThresholds += keys.length;
    }
    const ids = new Set(group.map((rule) => rule.ruleId));
    const missing = required.filter((id) => !ids.has(id));
    if (missing.length > 0) throw new Error(`Missing required ${domain} rules: ${missing.join(', ')}.`);
  }

  checkGroup(general, GENERAL_RULE_IDS, 'general');
  for (const pack of packs) checkGroup(pack.rules, DOMAIN_RULE_IDS[pack.id], pack.id);
  return { ok: true, totalRules: rules.size, totalThresholds };
}
