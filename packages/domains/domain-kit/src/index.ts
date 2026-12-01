import { KAIWU_VERSION } from '@kaiwu/core-contracts';
import type { DomainPack, RegisteredRule, RuleEvalOutput, RuleEvaluationContext } from '@kaiwu/core-contracts';

function kitSamples({ contract, observation }: RuleEvaluationContext) {
  const samples = observation?.kitProbes;
  if (!samples || samples.length === 0) return null;
  const measured = new Set(samples.map((sample) => sample.componentId));
  if (measured.size !== samples.length || contract.nodes.some((node) =>
    node.rendered && node.componentRef && !measured.has(node.componentRef.registryId),
  )) return null;
  return samples;
}

function extremes(context: RuleEvaluationContext): RuleEvalOutput {
  const maxErrors = Number(context.thresholds.max_console_errors);
  const maxOverflow = Number(context.thresholds.max_overflow_px);
  const samples = kitSamples(context);
  const presets = ['min', 'default', 'max'] as const;
  if (!samples || samples.some(({ extremesTested }) => extremesTested.length !== presets.length ||
    presets.some((preset) => !extremesTested.some((sample) => sample.preset === preset)),
  )) return {
    verdict: 'UNKNOWN', metric: 'kit-extremes', detail: 'Each component requires one sample for min, default, and max presets.', violatedNodeIds: [],
  };
  const failed = samples.filter(({ extremesTested }) => extremesTested.some((sample) =>
    sample.consoleErrors > maxErrors || sample.overflowPx > maxOverflow || !sample.passed,
  ));
  const failedComponents = new Set(failed.map((sample) => sample.componentId));
  return {
    verdict: failed.length > 0 ? 'FAIL' : 'PASS', metric: `component_extremes=${samples.length - failed.length}/${samples.length}`,
    detail: 'Each measured preset must complete without console errors or horizontal overflow.',
    falsificationTarget: failed.length > 0 ? 'implementation_conformance' : null,
    violatedNodeIds: context.contract.nodes.filter((node) =>
      node.componentRef && failedComponents.has(node.componentRef.registryId),
    ).map((node) => node.id),
  };
}

function styleIsolation(context: RuleEvaluationContext): RuleEvalOutput {
  const maxStyleLeaks = Number(context.thresholds.max_global_style_leaks);
  const samples = kitSamples(context);
  if (!samples) return {
    verdict: 'UNKNOWN', metric: 'kit-style-isolation', detail: 'Kit style isolation measurements are missing or ambiguous.', violatedNodeIds: [],
  };
  const leaks = samples.reduce((total, sample) => total + sample.globalStyleLeaks, 0);
  const leakingComponents = new Set(samples.filter((sample) => sample.globalStyleLeaks > 0).map((sample) => sample.componentId));
  return {
    verdict: leaks <= maxStyleLeaks ? 'PASS' : 'FAIL', metric: `global_style_leaks=${leaks}/${maxStyleLeaks}`,
    detail: 'Component styles must remain scoped to the component.',
    falsificationTarget: leaks > maxStyleLeaks ? 'implementation_conformance' : null,
    violatedNodeIds: context.contract.nodes.filter((node) =>
      node.componentRef && leakingComponents.has(node.componentRef.registryId),
    ).map((node) => node.id),
  };
}

export function createKitDomainPack(): DomainPack {
  const rules: Array<Pick<RegisteredRule, 'ruleId' | 'name' | 'thresholds' | 'evaluate'>> = [
    { ruleId: 'KT-01', name: 'Slider extreme robustness', thresholds: { max_console_errors: 0, max_overflow_px: 0 }, evaluate: extremes },
    { ruleId: 'KT-02', name: 'Global style isolation', thresholds: { max_global_style_leaks: 0 }, evaluate: styleIsolation },
  ];
  return {
    id: 'kit', name: 'Component kit', branch: 'WIDGET_ASSET', version: KAIWU_VERSION,
    atomSectionsRequired: ['surface', 'layout', 'motion', 'evidence'],
    slotSchemas: [{ slotId: 'widget_root', level: 'L1', required: false, description: '组件的根容器槽位' }],
    rules: rules.map((rule) => ({
      ...rule, domain: 'kit', severity: 'BLOCKER', description: rule.name, requiredProbes: ['kit-extremes'],
      requiresRuntimeObservation: true, declaredThresholdKeys: Object.keys(rule.thresholds),
    })),
    requiredProbes: ['kit-extremes'],
    falsifiers: [{ id: 'global-style-escape', targetRuleId: 'KT-02', expectedTarget: 'implementation_conformance',
      description: 'Mount a component stylesheet with an unscoped body selector that alters the host page.' }],
  };
}
