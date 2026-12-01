import { KAIWU_VERSION, ViewportMeasurementSchema } from '@kaiwu/core-contracts';
import type { DomainPack, RegisteredRule, RuleEvalOutput, RuleEvaluationContext } from '@kaiwu/core-contracts';

function result(verdict: RuleEvalOutput['verdict'], metric: string, detail: string, ids: string[] = []): RuleEvalOutput {
  return { verdict, metric, detail, violatedNodeIds: ids,
    falsificationTarget: verdict === 'FAIL' ? 'implementation_conformance' : null };
}

function contextBudget({ observation, thresholds }: RuleEvaluationContext): RuleEvalOutput {
  const maxContexts = Number(thresholds.max_active_contexts);
  const measured = observation?.webgl;
  if (!measured) return result('UNKNOWN', 'webgl-budget', 'WebGL context measurements are missing.');
  return result(measured.activeContexts <= maxContexts ? 'PASS' : 'FAIL',
    `active_contexts=${measured.activeContexts}/${maxContexts}`, 'Count live GPU contexts across the artifact.');
}

function softwareOnly({ contract, observation }: RuleEvaluationContext): boolean {
  const tiers = contract.nodes.flatMap((node) => node.spatial ? [node.spatial.tier] : []);
  return tiers.length > 0 && tiers.every((tier) => tier === 'CSS_3D' || tier === '2D') &&
    observation?.webgl?.activeContexts === 0 && observation.executedProbes.includes('webgl-budget') &&
    !observation.missingProbes.includes('webgl-budget');
}

function frameBudget(context: RuleEvaluationContext): RuleEvalOutput {
  const { contract, observation, thresholds } = context;
  const maxDrawCalls = Math.min(Number(thresholds.max_draw_calls), ...contract.nodes.flatMap((node) =>
    node.spatial?.maxDrawCalls === undefined ? [] : [node.spatial.maxDrawCalls],
  ));
  const maxTriangles = Math.min(Number(thresholds.max_triangles), ...contract.nodes.flatMap((node) =>
    node.spatial?.maxTriangles === undefined ? [] : [node.spatial.maxTriangles],
  ));
  const maxResourceDelta = Number(thresholds.max_undisposed_resources_delta);
  const mustPause = thresholds.require_pause_when_hidden === true;
  if (softwareOnly(context)) {
    return result('NOT_APPLICABLE', 'active_contexts=0', 'The declared 2D/CSS scene has no observed GPU context.');
  }
  const measured = observation?.webgl;
  if (!measured || measured.activeContexts === 0) return result('UNKNOWN', 'webgl-budget', 'A live GPU frame sample is required.');
  const passed = measured.maxDrawCallsPerFrame <= maxDrawCalls && measured.maxTrianglesPerFrame <= maxTriangles &&
    measured.undisposedResourcesDelta <= maxResourceDelta && (!mustPause || measured.pausedWhenHidden);
  return result(passed ? 'PASS' : 'FAIL',
    `draw_calls=${measured.maxDrawCallsPerFrame}/${maxDrawCalls}, triangles=${measured.maxTrianglesPerFrame}/${maxTriangles}, resources_delta=${measured.undisposedResourcesDelta}, paused=${measured.pausedWhenHidden}`,
    'Frame budget, resource disposal, and hidden-scene pause are measured requirements.');
}

function domSync({ contract, observation, thresholds }: RuleEvaluationContext): RuleEvalOutput {
  const maxDrift = Number(thresholds.max_dom_sync_drift_px);
  const maxOccluded = Number(thresholds.max_occluded_text_eus);
  const tier2 = contract.nodes.filter((node) => node.spatial?.tier === 'DOM_SYNCED_3D');
  if (tier2.length === 0) return result('NOT_APPLICABLE', 'tier_2_eus=0', 'No DOM-synced Tier 2 EU is declared.');
  const views = observation?.viewports;
  const expected = ViewportMeasurementSchema.shape.viewport.options;
  if (!observation?.webgl || observation.webgl.activeContexts === 0 || views?.length !== expected.length ||
      expected.some((viewport) => !views.some((view) => view.viewport === viewport))) {
    return result('UNKNOWN', 'dom-sync', 'Tier 2 requires live GPU measurements and text visibility at all breakpoints.', tier2.map((node) => node.id));
  }
  const drift = observation.webgl.maxDomSyncDriftPx;
  const limit = Math.min(maxDrift, ...tier2.map((node) => node.spatial?.maxSyncDriftPx ?? maxDrift));
  const occluded = [...new Set(views.flatMap((view) => view.occludedTextEuIds))];
  const failed = drift > limit || occluded.length > maxOccluded;
  const violated = drift > limit ? [...new Set([...tier2.map((node) => node.id), ...occluded])] : occluded;
  return result(failed ? 'FAIL' : 'PASS', `dom_sync_drift_px=${drift}/${limit}, occluded_eus=${occluded.length}`,
    'Tier 2 projections must stay aligned with their DOM proxies while text remains visible.', violated);
}

function degradation(context: RuleEvaluationContext): RuleEvalOutput {
  const maxFallbackMs = Number(context.thresholds.max_fallback_ms);
  const requireReducedMotion = context.thresholds.require_reduced_motion === true;
  if (softwareOnly(context)) {
    return result('NOT_APPLICABLE', 'active_contexts=0', 'The declared 2D/CSS scene has no GPU context to lose.');
  }
  const measured = context.observation?.webgl;
  if (!measured) return result('UNKNOWN', 'webgl-context-loss', 'Context loss and reduced-motion evidence are missing.');
  const { contextLostFallbackMs: elapsed, contextLostFallbackVisible: visible, reducedMotionZeroed: reduced } = measured;
  if (visible && elapsed === null) return result('UNKNOWN', 'fallback_timing', 'Visible fallback has no timing evidence.');
  const passed = visible && elapsed !== null && elapsed <= maxFallbackMs && (!requireReducedMotion || reduced);
  return result(passed ? 'PASS' : 'FAIL', `fallback_ms=${elapsed}/${maxFallbackMs}, visible=${visible}, reduced_motion=${reduced}`,
    'Context loss must yield visible fallback within budget, and reduced motion must suppress animation.');
}

export function create3dDomainPack(): DomainPack {
  const rules: Array<Pick<RegisteredRule, 'ruleId' | 'name' | 'thresholds' | 'requiredProbes' | 'evaluate'>> = [
    { ruleId: 'S3D-01', name: 'Single GPU context', thresholds: { max_active_contexts: 1 },
      requiredProbes: ['webgl-budget'], evaluate: contextBudget },
    { ruleId: 'S3D-02', name: 'GPU frame and resource budget',
      thresholds: { max_draw_calls: 120, max_triangles: 150_000, max_undisposed_resources_delta: 0, require_pause_when_hidden: true },
      requiredProbes: ['webgl-budget'], evaluate: frameBudget },
    { ruleId: 'S3D-03', name: 'Tier 2 DOM alignment', thresholds: { max_dom_sync_drift_px: 2, max_occluded_text_eus: 0 },
      requiredProbes: ['webgl-budget', 'viewport-layout'], evaluate: domSync },
    { ruleId: 'S3D-04', name: 'Context-loss and motion degradation',
      thresholds: { max_fallback_ms: 300, require_reduced_motion: true },
      requiredProbes: ['webgl-context-loss', 'reduced-motion'], evaluate: degradation },
  ];
  return {
    id: '3d', name: 'Spatial 3D', branch: 'SPATIAL_3D', version: KAIWU_VERSION,
    atomSectionsRequired: ['spatial3d', 'layout', 'motion', 'evidence'], slotSchemas: [],
    rules: rules.map((rule) => ({
      ...rule, domain: '3d', severity: 'BLOCKER', description: rule.name,
      requiresRuntimeObservation: true, declaredThresholdKeys: Object.keys(rule.thresholds),
    })),
    requiredProbes: ['webgl-budget', 'webgl-context-loss', 'viewport-layout', 'reduced-motion'],
    falsifiers: [{ id: 'duplicate-gpu-context', targetRuleId: 'S3D-01', expectedTarget: 'implementation_conformance',
      description: 'Create and retain a second WebGL context on an independent canvas.' }],
  };
}
