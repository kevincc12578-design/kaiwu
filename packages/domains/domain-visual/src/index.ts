import type { DomainPack, RegisteredRule, RuleEvalOutput, RuleEvaluationContext } from '@kaiwu/core-contracts';

function result(verdict: RuleEvalOutput['verdict'], metric: string, detail: string, nodeIds: string[] = []): RuleEvalOutput {
  return {
    verdict, metric, detail, violatedNodeIds: [...new Set(nodeIds)],
    falsificationTarget: verdict === 'FAIL' ? 'implementation_conformance' : null,
  };
}

function compositionBudget({ observation, thresholds }: RuleEvaluationContext): RuleEvalOutput {
  const maxHeaderRatio = Number(thresholds.max_header_ratio);
  const maxFirstFoldRatio = Number(thresholds.max_first_fold_doc_ratio);
  const desktop = observation?.visualComposition?.find(({ viewport }) => viewport === '1440x900');
  if (!desktop) return result('UNKNOWN', 'visual-composition', 'Desktop composition evidence at 1440x900 is missing.');

  const { headerRatio, firstFoldDocRatio } = desktop;
  const passed = headerRatio <= maxHeaderRatio && firstFoldDocRatio <= maxFirstFoldRatio;
  return result(passed ? 'PASS' : 'FAIL', `header_ratio=${headerRatio}/${maxHeaderRatio}, doc_ratio=${firstFoldDocRatio}/${maxFirstFoldRatio}`,
    'Desktop header height and document height relative to the viewport.');
}

function textContrastCheck({ observation, thresholds }: RuleEvaluationContext): RuleEvalOutput {
  const minNormal = Number(thresholds.min_normal_text_contrast);
  const minLarge = Number(thresholds.min_large_text_contrast);
  const maxViolations = Number(thresholds.max_contrast_violations);
  const contrast = observation?.visualContrast;
  if (!contrast) return result('UNKNOWN', 'visual-contrast', 'Text contrast evidence is missing.');

  const violations = contrast.violations.filter(({ isLargeText, ratio }) => ratio < (isLargeText ? minLarge : minNormal));
  const detail = violations.length > 0
    ? violations.map(({ euId, textPreview, ratio }) => `${euId || textPreview} (${ratio.toFixed(3)}:1)`).join(', ')
    : `Computed text-to-surface contrast sampled at ${contrast.checkedNodes} text nodes.`;
  return result(violations.length > maxViolations ? 'FAIL' : 'PASS', `contrast_violations=${violations.length}/${maxViolations}`,
    detail, violations.flatMap(({ euId }) => euId ? [euId] : []));
}

function clippingAndVisibility({ observation, thresholds }: RuleEvaluationContext): RuleEvalOutput {
  const maxClipped = Number(thresholds.max_clipped_text_elements);
  const maxZeroInteractive = Number(thresholds.max_zero_size_interactive_controls);
  const samples = observation?.visualComposition;
  if (!samples?.length) return result('UNKNOWN', 'visual-composition', 'Viewport clipping and control visibility evidence is missing.');

  const failed = samples.filter(({ clippedTextEuIds, zeroSizeInteractiveCount }) =>
    clippedTextEuIds.length > maxClipped || zeroSizeInteractiveCount > maxZeroInteractive);
  const metric = samples.map(({ viewport, clippedTextEuIds, zeroSizeInteractiveCount }) =>
    `${viewport} clipped=${clippedTextEuIds.length}/${maxClipped}, zero_size_controls=${zeroSizeInteractiveCount}/${maxZeroInteractive}`);
  const clippedIds = failed.flatMap(({ clippedTextEuIds }) => clippedTextEuIds.length > maxClipped ? clippedTextEuIds : []);
  return result(failed.length > 0 ? 'FAIL' : 'PASS', metric.join(' | '),
    'Text clipping and zero-size interactive controls at each measured viewport.', clippedIds);
}

type RuleDefinition = Pick<RegisteredRule, 'ruleId' | 'name' | 'requiredProbes' | 'thresholds' | 'evaluate'>;

export function createVisualDomainPack(): DomainPack {
  const definitions: RuleDefinition[] = [
    { ruleId: 'V-01', name: 'Desktop composition budget', requiredProbes: ['visual-composition'],
      thresholds: { max_header_ratio: 0.10, max_first_fold_doc_ratio: 1.45 }, evaluate: compositionBudget },
    { ruleId: 'V-02', name: 'Sampled text contrast', requiredProbes: ['visual-contrast'],
      thresholds: { min_normal_text_contrast: 4.5, min_large_text_contrast: 3.0, max_contrast_violations: 0 }, evaluate: textContrastCheck },
    { ruleId: 'V-03', name: 'Text clipping and control visibility', requiredProbes: ['visual-composition'],
      thresholds: { max_clipped_text_elements: 0, max_zero_size_interactive_controls: 0 }, evaluate: clippingAndVisibility },
  ];
  return {
    id: 'visual', name: 'Visual Composition & Contrast Gate (V-Gate L0/L1)', branch: 'APP_WORKBENCH', version: '3.6.0-phase1',
    atomSectionsRequired: ['surface', 'typography', 'layout'], slotSchemas: [], requiredProbes: ['visual-composition', 'visual-contrast'],
    rules: definitions.map((rule) => ({
      ...rule, domain: 'visual', severity: 'BLOCKER', description: rule.name, requiresRuntimeObservation: true,
      declaredThresholdKeys: Object.keys(rule.thresholds),
    })),
    falsifiers: [],
  };
}
