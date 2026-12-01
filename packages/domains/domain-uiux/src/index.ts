import { KAIWU_VERSION, ViewportMeasurementSchema } from '@kaiwu/core-contracts';
import type {
  CausalEdgeType, DomainPack, EUContractGraph, InteractionReplayResult, ProbeCapability,
  RegisteredRule, RuleEvalOutput, RuleEvaluationContext,
} from '@kaiwu/core-contracts';

const TOKEN_SECTIONS = ['surface', 'typography', 'layout', 'motion', 'spatial3d', 'narrative'] as const;
const INTERACTIVE_EDGES: ReadonlySet<CausalEdgeType> = new Set([
  'TRIGGERS_STATE', 'RESTORES_FOCUS', 'FILTERS_VIEW', 'MODULATES_NEIGHBOR', 'SCROLLS_INDEPENDENTLY',
]);

function sampleViewports({ observation }: RuleEvaluationContext) {
  const expected = ViewportMeasurementSchema.shape.viewport.options;
  const views = observation?.viewports;
  return views?.length === expected.length && expected.every((viewport) => views.some((view) => view.viewport === viewport))
    ? views : null;
}

function result(verdict: RuleEvalOutput['verdict'], metric: string, detail: string, ids: string[] = []): RuleEvalOutput {
  return { verdict, metric, detail, violatedNodeIds: ids,
    falsificationTarget: verdict === 'FAIL' ? 'implementation_conformance' : null };
}

function layout(context: RuleEvaluationContext): RuleEvalOutput {
  const limit = Number(context.thresholds.max_overflow_px);
  const views = sampleViewports(context);
  if (!views) return result('UNKNOWN', 'viewport-layout', 'Exactly one layout sample is required at each prescribed breakpoint.');
  const overflow = Math.max(...views.map((view) => Math.max(view.horizontalOverflowPx, view.scrollWidth - view.clientWidth)));
  return result(overflow <= limit ? 'PASS' : 'FAIL', `overflow_px=${overflow}/${limit}`, 'Horizontal overflow across all three breakpoints.');
}

function computedTokens(context: RuleEvaluationContext): RuleEvalOutput {
  const minimumCoverage = Number(context.thresholds.min_token_coverage);
  const requireReducedMotion = context.thresholds.require_reduced_motion === true;
  const views = sampleViewports(context);
  if (!context.observation || !views) return result('UNKNOWN', 'token-computed', 'Token measurements require all three breakpoints.');
  const tokenNames = [...new Set(TOKEN_SECTIONS.flatMap((section) => Object.values(context.contract.atoms[section])
    .flatMap((atom) => atom.cssVar ? [atom.cssVar] : [])))];
  const tokens = views.flatMap((view) => tokenNames.map((name) =>
    Object.hasOwn(view.computedTokens, name) ? view.computedTokens[name] : undefined,
  ));
  if (tokens.some((token) => token === undefined)) {
    return result('UNKNOWN', 'token-computed', 'At least one required CSS variable has no measurement.');
  }
  if (requireReducedMotion) {
    const { executedProbes, missingProbes, astAudit } = context.observation;
    if (!executedProbes.includes('reduced-motion') || missingProbes.includes('reduced-motion')) {
      return result('UNKNOWN', 'reduced-motion', 'Reduced-motion execution evidence is missing.');
    }
    if (!astAudit.hasReducedMotionQuery) return result('FAIL', 'reduced_motion=false', 'The reduced-motion media query is missing.');
  }
  if (tokens.length === 0) return result('NOT_APPLICABLE', 'tokens=0', 'The contract declares no CSS tokens to measure.');
  const good = tokens.filter((token) => token?.declared && token.referenced && token.resolvedValue.trim() !== '').length;
  return result(good / tokens.length >= minimumCoverage ? 'PASS' : 'FAIL', `token_coverage=${good}/${tokens.length}`,
    'Each required token must be declared, referenced, and resolved at every breakpoint.');
}

function replayInputs(contract: EUContractGraph) {
  const edges = new Set(contract.edges.filter((edge) => edge.replayPlan?.steps.length || INTERACTIVE_EDGES.has(edge.edgeType)));
  const nodeIds = new Set(contract.nodes.map((node) => node.id));
  const invalid = new Set<string>();
  for (const node of contract.nodes) {
    if (!node.fsm) continue;
    if (!node.fsm.states.includes(node.fsm.initial)) invalid.add(node.id);
    for (const transition of node.fsm.transitions) {
      const matches = contract.edges.filter((edge) => edge.sourceEuId === node.id &&
        edge.targetEuId === transition.targetEuId && edge.edgeType === transition.causalEdge);
      if (matches.length === 0 || !node.fsm.states.includes(transition.target)) invalid.add(node.id);
      for (const edge of matches) edges.add(edge);
    }
  }
  const edgeIds = new Set<string>();
  for (const { edgeId, sourceEuId, targetEuId } of edges) {
    if (edgeIds.has(edgeId) || !nodeIds.has(sourceEuId) || !nodeIds.has(targetEuId)) invalid.add(sourceEuId);
    edgeIds.add(edgeId);
  }
  return { edges: [...edges], invalid: [...invalid] };
}

function replayResult(checks: Array<{ euId: string; samples: InteractionReplayResult[] }>, probe: ProbeCapability): RuleEvalOutput {
  const missing = checks.filter(({ samples }) => samples.length !== 1 || !samples[0]?.executed).map(({ euId }) => euId);
  if (missing.length > 0) return result('UNKNOWN', probe, 'Replay evidence is missing, ambiguous, or unexecuted.', [...new Set(missing)]);
  const failed = checks.filter(({ samples }) => !samples[0]?.passed).map(({ euId }) => euId);
  return result(failed.length > 0 ? 'FAIL' : 'PASS', `replays=${checks.length - failed.length}/${checks.length}`,
    'Executed replays must satisfy the declared interaction or focus contract.', [...new Set(failed)]);
}

function interactions({ contract, observation, thresholds }: RuleEvaluationContext): RuleEvalOutput {
  const minimumEdges = Number(thresholds.min_causal_edges);
  if (contract.edges.length < minimumEdges) return {
    ...result('FAIL', `causal_edges=${contract.edges.length}/${minimumEdges}`, 'The policy requires more declared causal edges.'),
    falsificationTarget: 'rule_applicability',
  };
  if (!observation) return result('UNKNOWN', 'interaction', 'Interaction observation is missing.');
  const { edges, invalid } = replayInputs(contract);
  if (invalid.length > 0) return {
    ...result('FAIL', 'fsm-contract', 'The FSM has invalid states, targets, or causal edge declarations.', invalid),
    falsificationTarget: 'input_assumption',
  };

  const probe = edges.length > 0 ? 'fsm-replay' : 'keyboard-focus';
  if (!observation.executedProbes.includes(probe) || observation.missingProbes.includes(probe)) {
    return result('UNKNOWN', probe, `Execution evidence for ${probe} is missing.`);
  }
  if (edges.length > 0) {
    return replayResult(edges.map((edge) => ({
      euId: edge.sourceEuId,
      samples: observation.interactions.filter((sample) => sample.edgeId === edge.edgeId && sample.edgeType === edge.edgeType),
    })), probe);
  }

  const rendered = contract.nodes.filter((node) => node.rendered);
  const required = rendered.filter((node) => node.assertions.some(({ ruleId, params }) =>
    ruleId === 'UI-03' && (params.requireKeyboardFocus === true || params.requireFocusRing === true),
  ));
  const slots = required.length > 0 ? required : rendered.filter((node) => node.templateSlot !== null);
  if (slots.length === 0) return result('UNKNOWN', probe, 'An empty FSM requires a focus measurement for declared rendered slots.');
  return replayResult(slots.map((node) => ({
    euId: node.id,
    samples: observation.interactions.filter((sample) => sample.edgeType === 'RESTORES_FOCUS' &&
      (sample.metrics.euId === node.id || sample.edgeId === `keyboard-focus:${node.id}`)),
  })), probe);
}

function visualIntegrity(context: RuleEvaluationContext): RuleEvalOutput {
  const maxBitmap = Number(context.thresholds.max_non_allowed_bitmap_ratio);
  const minBinding = Number(context.thresholds.min_eu_binding_coverage);
  const maxMicrocopy = Number(context.thresholds.max_defensive_microcopy_hits);
  const views = sampleViewports(context);
  if (!views) return result('UNKNOWN', 'viewport-layout', 'Bitmap, binding, and copy evidence require all three breakpoints.');
  const expected = context.contract.nodes.filter((node) => node.rendered).map((node) => node.id);
  const violations = new Set<string>();
  let minimum = 1;
  for (const view of views) {
    const counts = new Map<string, number>();
    for (const id of view.boundEuIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    for (const [id, count] of counts) {
      if (count > 1) violations.add(id);
    }
    for (const id of view.duplicateEuIds) violations.add(id);
    if (expected.length === 0) continue;
    const missing = expected.filter((id) => counts.get(id) !== 1 || view.duplicateEuIds.includes(id));
    const fraction = (expected.length - missing.length) / expected.length;
    minimum = Math.min(minimum, fraction);
    if (fraction < minBinding) for (const id of missing) violations.add(id);
  }
  const bitmap = Math.max(...views.map((view) => view.nonAllowedBitmapAreaRatio));
  const hits = views.reduce((total, view) => total + view.defensiveMicrocopyHits.length, 0);
  const failed = violations.size > 0 || bitmap > maxBitmap || hits > maxMicrocopy;
  return result(failed ? 'FAIL' : 'PASS', `bitmap_ratio=${bitmap}, eu_coverage=${minimum}, copy_hits=${hits}`,
    'Verify approved bitmap use, unique bindings for rendered EUs, and visible copy.', [...violations]);
}

type RuleDefinition = Pick<RegisteredRule, 'ruleId' | 'name' | 'requiredProbes' | 'thresholds' | 'evaluate'>;

export function createUiuxDomainPack(): DomainPack {
  const definitions: RuleDefinition[] = [
    { ruleId: 'UI-01', name: 'Responsive overflow', requiredProbes: ['viewport-layout'],
      thresholds: { max_overflow_px: 0 }, evaluate: layout },
    { ruleId: 'UI-02', name: 'Computed tokens and reduced motion', requiredProbes: ['token-computed', 'reduced-motion'],
      thresholds: { min_token_coverage: 1, require_reduced_motion: true }, evaluate: computedTokens },
    { ruleId: 'UI-03', name: 'FSM and keyboard replay', requiredProbes: [], thresholds: { min_causal_edges: 0 },
      evaluate: interactions },
    { ruleId: 'UI-04', name: 'Bitmap, EU bindings, and copy', requiredProbes: ['viewport-layout'],
      thresholds: { max_non_allowed_bitmap_ratio: 0, min_eu_binding_coverage: 1, max_defensive_microcopy_hits: 0 },
      evaluate: visualIntegrity },
  ];
  return {
    id: 'uiux', name: 'UI/UX', branch: 'APP_WORKBENCH', version: KAIWU_VERSION,
    atomSectionsRequired: ['surface', 'typography', 'layout', 'motion', 'evidence'],
    slotSchemas: [{ slotId: 'primary_surface', level: 'L1', required: true, description: '核心工作区或主内容容器' }],
    rules: definitions.map((rule) => ({
      ...rule, domain: 'uiux', severity: 'BLOCKER', description: rule.name, requiresRuntimeObservation: true,
      declaredThresholdKeys: Object.keys(rule.thresholds),
    })),
    requiredProbes: ['viewport-layout', 'token-computed', 'fsm-replay', 'keyboard-focus', 'reduced-motion'],
    falsifiers: [{ id: 'narrow-viewport-overflow', targetRuleId: 'UI-01', expectedTarget: 'implementation_conformance',
      description: 'Force a rendered panel to exceed the narrow viewport using a fixed minimum width.' }],
  };
}
