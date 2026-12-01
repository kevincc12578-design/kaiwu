import { KAIWU_VERSION, ViewportMeasurementSchema } from '@kaiwu/core-contracts';
import type { DomainPack, RegisteredRule, RuleEvalOutput, RuleEvaluationContext } from '@kaiwu/core-contracts';

function scrollIntegrity({ observation, thresholds }: RuleEvaluationContext): RuleEvalOutput {
  const minimumSamples = Number(thresholds.min_scroll_samples);
  const scroll = observation?.scroll;
  if (!scroll || scroll.samples.length < minimumSamples) return {
    verdict: 'UNKNOWN', metric: 'scroll-monotonic', detail: 'Scroll evidence needs an ordered sequence of samples.', violatedNodeIds: [],
  };
  const chapterProgress = new Map<string, number>();
  let previousY = scroll.samples[0]!.scrollY;
  let monotonic = true;
  for (const sample of scroll.samples) {
    if (sample.scrollY < previousY) monotonic = false;
    previousY = sample.scrollY;
    for (const [chapter, progress] of Object.entries(sample.chapters)) {
      if (progress < (chapterProgress.get(chapter) ?? progress)) monotonic = false;
      chapterProgress.set(chapter, progress);
    }
  }
  const passed = scroll.monotonic && monotonic && scroll.reachedEnd;
  return {
    verdict: passed ? 'PASS' : 'FAIL', metric: `scroll_samples=${scroll.samples.length}, end_reached=${scroll.reachedEnd}`,
    detail: passed ? 'Scroll progresses monotonically and reaches the end.' : 'Scroll regressed or failed to reach the end.',
    violatedNodeIds: [], falsificationTarget: passed ? null : 'implementation_conformance',
  };
}

function narrativeLayout({ contract, observation, thresholds }: RuleEvaluationContext): RuleEvalOutput {
  const maxOverflow = Number(thresholds.max_overflow_px);
  const minVisibleText = Number(thresholds.min_visible_text_nodes);
  if (!contract.nodes.some(({ level, parentId, rendered }) => level === 'L1' && parentId === contract.rootId && rendered)) {
    return {
      verdict: 'FAIL', metric: 'narrative_surfaces=0', detail: 'The narrative requires a rendered L1 surface.',
      violatedNodeIds: [], falsificationTarget: 'rule_applicability',
    };
  }
  const views = observation?.viewports;
  const expected = ViewportMeasurementSchema.shape.viewport.options;
  if (views?.length !== expected.length || expected.some((viewport) => !views.some((view) => view.viewport === viewport))) {
    return {
      verdict: 'UNKNOWN', metric: 'viewport-layout', detail: 'Narrative layout evidence requires all prescribed breakpoints.', violatedNodeIds: [],
    };
  }
  const occluded = [...new Set(views.flatMap((view) => view.occludedTextEuIds))];
  const overflow = Math.max(...views.map((view) => Math.max(view.horizontalOverflowPx, view.scrollWidth - view.clientWidth)));
  const text = Math.min(...views.map((view) => view.textNodeCount));
  const failed = overflow > maxOverflow || text < minVisibleText || occluded.length > 0;
  return {
    verdict: failed ? 'FAIL' : 'PASS',
    metric: `overflow_px=${overflow}, min_visible_text_nodes=${text}, occluded_eus=${occluded.length}`,
    detail: 'Narrative text must be visible and unobstructed, with no horizontal overflow at any breakpoint.', violatedNodeIds: occluded,
    falsificationTarget: failed ? 'implementation_conformance' : null,
  };
}

export function createWebDomainPack(): DomainPack {
  const rules: Array<Pick<RegisteredRule, 'ruleId' | 'name' | 'thresholds' | 'requiredProbes' | 'evaluate'>> = [
    { ruleId: 'WB-01', name: 'Monotonic scroll to end', thresholds: { min_scroll_samples: 2 },
      requiredProbes: ['scroll-monotonic'], evaluate: scrollIntegrity },
    { ruleId: 'WB-02', name: 'Responsive narrative visibility', thresholds: { max_overflow_px: 0, min_visible_text_nodes: 1 },
      requiredProbes: ['viewport-layout'], evaluate: narrativeLayout },
  ];
  return {
    id: 'web', name: 'Narrative web', branch: 'NARRATIVE_SITE', version: KAIWU_VERSION,
    atomSectionsRequired: ['narrative', 'layout', 'typography', 'evidence'],
    slotSchemas: [{ slotId: 'scroll_narrative', level: 'L1', required: false, description: '滚动叙事主内容容器' }],
    rules: rules.map((rule) => ({
      ...rule, domain: 'web', severity: 'BLOCKER', description: rule.name,
      requiresRuntimeObservation: true, declaredThresholdKeys: Object.keys(rule.thresholds),
    })),
    requiredProbes: ['scroll-monotonic', 'viewport-layout'],
    falsifiers: [{ id: 'scroll-progress-regression', targetRuleId: 'WB-01', expectedTarget: 'implementation_conformance',
      description: 'Make a later scroll chapter report progress lower than its earlier measured progress.' }],
  };
}
