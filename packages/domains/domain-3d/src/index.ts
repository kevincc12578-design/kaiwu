import { KAIWU_VERSION, ViewportMeasurementSchema } from '@kaiwu/core-contracts';
import type {
  DomainPack, EUContractGraph, ProbeCapability, RegisteredRule, RenderBudgetTier, RuleEvalOutput, RuleEvaluationContext,
} from '@kaiwu/core-contracts';

function result(verdict: RuleEvalOutput['verdict'], metric: string, detail: string, ids: string[] = []): RuleEvalOutput {
  return { verdict, metric, detail, violatedNodeIds: ids,
    falsificationTarget: verdict === 'FAIL' ? 'implementation_conformance' : null };
}

function hasProbe(observation: RuleEvaluationContext['observation'], probe: ProbeCapability): boolean {
  return observation?.executedProbes.includes(probe) === true && !observation.missingProbes.includes(probe);
}

function contextBudget({ contract, observation, thresholds }: RuleEvaluationContext): RuleEvalOutput {
  const maxContexts = Number(thresholds.max_active_contexts);
  const spatialPrimary = contract.primaryBranch === 'SPATIAL_3D';
  if (spatialPrimary && !contract.nodes.some(({ rendered, spatial }) =>
    rendered && (spatial?.tier === 'DOM_SYNCED_3D' || spatial?.tier === 'SCROLL_STAGE_3D'),
  )) return {
    ...result('FAIL', 'rendered_gpu_stages=0', 'SPATIAL_3D primaryBranch requires at least one rendered DOM_SYNCED_3D or SCROLL_STAGE_3D node'),
    falsificationTarget: 'rule_applicability',
  };
  const measured = observation?.webgl;
  if (!measured || !hasProbe(observation, 'webgl-budget')) {
    return result('UNKNOWN', 'webgl-budget', 'WebGL context measurements are missing.');
  }
  if (spatialPrimary && measured.activeContexts !== 1) return result('FAIL', `active_contexts=${measured.activeContexts}/1`,
    'SPATIAL_3D requires exactly one measured WebGL context.');
  return result(measured.activeContexts <= maxContexts ? 'PASS' : 'FAIL',
    `active_contexts=${measured.activeContexts}/${maxContexts}`, 'Count live GPU contexts across the artifact.');
}

function softwareOnly({ contract, observation }: RuleEvaluationContext): boolean {
  const tiers = contract.nodes.flatMap((node) => node.spatial ? [node.spatial.tier] : []);
  return contract.primaryBranch !== 'SPATIAL_3D' && tiers.length > 0 && tiers.every((tier) => tier === 'CSS_3D' || tier === '2D') &&
    observation?.webgl?.activeContexts === 0 && hasProbe(observation, 'webgl-budget');
}

function resolveDeclaredBudgetTier(contract: EUContractGraph): RenderBudgetTier | 'default' {
  let tier: RenderBudgetTier | 'default' = 'default';
  for (const { rendered, spatial } of contract.nodes) {
    if (!rendered || (spatial?.tier !== 'DOM_SYNCED_3D' && spatial?.tier !== 'SCROLL_STAGE_3D')) continue;
    if (spatial.renderBudgetTier === 'instanced_mesh') return 'instanced_mesh';
    if (spatial.renderBudgetTier === 'shader_single_pass') tier = 'shader_single_pass';
  }
  return tier;
}

function frameBudget(context: RuleEvaluationContext): RuleEvalOutput {
  const { contract, observation, thresholds } = context;
  const policyDrawCalls = Number(thresholds.max_draw_calls);
  const policyTriangles = Number(thresholds.max_triangles);
  const maxResourceDelta = Number(thresholds.max_undisposed_resources_delta);
  const mustPause = thresholds.require_pause_when_hidden === true;
  const tier = resolveDeclaredBudgetTier(contract);
  if (softwareOnly(context)) {
    return result('NOT_APPLICABLE', `tier=${tier}, active_contexts=0`, 'The declared 2D/CSS scene has no observed GPU context.');
  }
  const measured = observation?.webgl;
  if (!measured || measured.activeContexts === 0 || !hasProbe(observation, 'webgl-budget')) {
    return result('UNKNOWN', `tier=${tier}, webgl-budget`, 'A live GPU frame sample is required.');
  }
  const maxDrawCalls = Math.min(policyDrawCalls, ...contract.nodes.flatMap((node) =>
    node.spatial?.maxDrawCalls === undefined ? [] : [node.spatial.maxDrawCalls],
  ));
  const maxTriangles = Math.min(policyTriangles, ...contract.nodes.flatMap((node) =>
    node.spatial?.maxTriangles === undefined ? [] : [node.spatial.maxTriangles],
  ));
  const passed = measured.maxDrawCallsPerFrame <= maxDrawCalls && measured.maxTrianglesPerFrame <= maxTriangles &&
    measured.undisposedResourcesDelta <= maxResourceDelta && (!mustPause || measured.pausedWhenHidden);
  return result(passed ? 'PASS' : 'FAIL',
    `tier=${tier}, draw_calls=${measured.maxDrawCallsPerFrame}/${maxDrawCalls}, triangles=${measured.maxTrianglesPerFrame}/${maxTriangles}, resources_delta=${measured.undisposedResourcesDelta}, paused=${measured.pausedWhenHidden}`,
    'Frame budget, resource disposal, and hidden-scene pause are measured requirements.');
}

function domSync({ contract, observation, thresholds }: RuleEvaluationContext): RuleEvalOutput {
  const maxDrift = Number(thresholds.max_dom_sync_drift_px);
  const maxOccluded = Number(thresholds.max_occluded_text_eus);
  const tier2 = contract.nodes.filter((node) => node.spatial?.tier === 'DOM_SYNCED_3D');
  if (tier2.length === 0) return result('NOT_APPLICABLE', 'tier_2_eus=0', 'No DOM-synced Tier 2 EU is declared.');
  const views = observation?.viewports;
  const expected = ViewportMeasurementSchema.shape.viewport.options;
  if (!observation?.webgl || observation.webgl.activeContexts === 0 || observation.missingProbes.includes('webgl-projection') ||
      views?.length !== expected.length ||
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
  const { observation } = context;
  const maxFallbackMs = Number(context.thresholds.max_fallback_ms);
  const requireReducedMotion = context.thresholds.require_reduced_motion === true;
  const measured = observation?.webgl;
  if (!measured) return result('UNKNOWN', 'webgl-context-loss', 'Context loss and reduced-motion evidence are missing.');
  const { contextLostFallbackMs: elapsed, contextLostFallbackVisible: visible, reducedMotionZeroed: reduced } = measured;
  if (requireReducedMotion) {
    if (!hasProbe(observation, 'reduced-motion')) return result('UNKNOWN', 'reduced-motion', 'Reduced-motion execution evidence is missing.');
    if (!observation?.astAudit.hasReducedMotionQuery || !reduced) {
      return result('FAIL', `reduced_motion=${reduced}`, 'A reduced-motion media query and suppression of animation are required.');
    }
  }
  if (softwareOnly(context)) {
    return requireReducedMotion
      ? result('PASS', 'reduced_motion=true', 'The declared 2D/CSS scene suppresses animation under reduced motion.')
      : result('NOT_APPLICABLE', 'active_contexts=0', 'The 2D/CSS scene has no GPU context and reduced motion is optional.');
  }
  if (!hasProbe(observation, 'webgl-context-loss')) return result('UNKNOWN', 'webgl-context-loss', 'Context-loss execution evidence is missing.');
  if (visible && elapsed === null) return result('UNKNOWN', 'fallback_timing', 'Visible fallback has no timing evidence.');
  const passed = visible && elapsed !== null && elapsed <= maxFallbackMs;
  return result(passed ? 'PASS' : 'FAIL', `fallback_ms=${elapsed}/${maxFallbackMs}, visible=${visible}, reduced_motion=${reduced}`,
    'Context loss must yield visible fallback within budget, and reduced motion must suppress animation.');
}

export function create3dDomainPack(): DomainPack {
  const rules: Array<Pick<RegisteredRule, 'ruleId' | 'name' | 'thresholds' | 'requiredProbes' | 'evaluate'>> = [
    { ruleId: 'S3D-01', name: 'Single GPU context', thresholds: { max_active_contexts: 1 },
      requiredProbes: [], evaluate: contextBudget },
    { ruleId: 'S3D-02', name: 'GPU frame and resource budget',
      thresholds: { max_draw_calls: 120, max_triangles: 150_000, max_undisposed_resources_delta: 0, require_pause_when_hidden: true },
      requiredProbes: ['webgl-budget'], evaluate: frameBudget },
    { ruleId: 'S3D-03', name: 'Tier 2 DOM alignment', thresholds: { max_dom_sync_drift_px: 2, max_occluded_text_eus: 0 },
      requiredProbes: ['webgl-budget', 'viewport-layout'], evaluate: domSync },
    { ruleId: 'S3D-04', name: 'Context-loss and motion degradation',
      thresholds: { max_fallback_ms: 300, require_reduced_motion: true },
      requiredProbes: [], evaluate: degradation },
  ];
  return {
    id: '3d', name: 'Spatial 3D', branch: 'SPATIAL_3D', version: KAIWU_VERSION,
    atomSectionsRequired: ['spatial3d', 'layout', 'motion', 'evidence'],
    // Legacy 3d_stage roles identify canvases at several EU levels.
    slotSchemas: [{ slotId: 'spatial_stage', level: 'L1', required: false, description: '单画布 3D 舞台容器' }],
    rules: rules.map((rule) => ({
      ...rule, domain: '3d', severity: 'BLOCKER', description: rule.name,
      requiresRuntimeObservation: true, declaredThresholdKeys: Object.keys(rule.thresholds),
    })),
    requiredProbes: ['webgl-budget', 'webgl-context-loss', 'viewport-layout', 'reduced-motion'],
    falsifiers: [{ id: 'duplicate-gpu-context', targetRuleId: 'S3D-01', expectedTarget: 'implementation_conformance',
      description: 'Create and retain a second WebGL context on an independent canvas.' }],
  };
}
