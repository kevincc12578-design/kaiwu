import { KAIWU_VERSION } from '@kaiwu/core-contracts';
import type { DomainPack, RegisteredRule, RuleEvalOutput, RuleEvaluationContext } from '@kaiwu/core-contracts';

function result(
  verdict: RuleEvalOutput['verdict'],
  metric: string,
  detail: string,
  nodeIds: string[] = [],
): RuleEvalOutput {
  return {
    verdict,
    metric,
    detail,
    violatedNodeIds: [...new Set(nodeIds)],
    falsificationTarget: verdict === 'FAIL' ? 'implementation_conformance' : null,
  };
}

function hasMotionProbe({ observation }: RuleEvaluationContext): boolean {
  return observation?.executedProbes.includes('motion-craft') === true
    && !observation.missingProbes.includes('motion-craft');
}

function compositorOnlyAudit(context: RuleEvaluationContext): RuleEvalOutput {
  const maxThrash = Number(context.thresholds.max_layout_thrash_properties);
  const maxTransitionAll = Number(context.thresholds.max_transition_all_rules);
  const motion = context.observation?.motionCraft;
  if (!motion || !hasMotionProbe(context)) {
    return result('UNKNOWN', 'motion-craft', 'Compositor-only motion audit evidence is missing.');
  }
  const thrashCount = motion.layoutThrashProperties.length;
  const transitionAllCount = motion.transitionAllCount;
  const passed = thrashCount <= maxThrash && transitionAllCount <= maxTransitionAll;
  const detail = passed
    ? 'All transitions and animations stay on compositor-safe properties with zero transition-all rules.'
    : `Layout-thrashing animated properties=[${motion.layoutThrashProperties.join(', ')}], transition_all=${transitionAllCount}.`;
  return result(
    passed ? 'PASS' : 'FAIL',
    `layout_thrash=${thrashCount}/${maxThrash}, transition_all=${transitionAllCount}/${maxTransitionAll}`,
    detail,
    passed ? [] : motion.violatedEuIds,
  );
}

function interactionFrameAndStability(context: RuleEvaluationContext): RuleEvalOutput {
  const maxP95 = Number(context.thresholds.max_interaction_p95_frame_ms);
  const maxJitter = Number(context.thresholds.max_neighbor_jitter_px);
  const motion = context.observation?.motionCraft;
  if (!motion || !hasMotionProbe(context)) {
    return result('UNKNOWN', 'motion-craft', 'Interaction frame budget and neighbor stability evidence is missing.');
  }
  if (!(motion.sampledControls > 0)) {
    return result('UNKNOWN', 'motion-craft', 'No controls were sampled.');
  }
  const p95 = motion.interactionP95FrameMs;
  if (p95 === null) {
    return result('UNKNOWN', 'motion-craft', 'Interaction frame time samples were not captured.');
  }
  const jitter = motion.maxNeighborJitterPx;
  const passed = p95 <= maxP95 && jitter <= maxJitter;
  return result(
    passed ? 'PASS' : 'FAIL',
    `p95_frame_ms=${Number(p95.toFixed(2))}/${maxP95}, neighbor_jitter_px=${Number(jitter.toFixed(2))}/${maxJitter}`,
    'Interactive transitions must maintain frame budget without shifting neighboring EUs.',
    passed ? [] : motion.violatedEuIds,
  );
}

function interruptibleRetarget(context: RuleEvaluationContext): RuleEvalOutput {
  const requireInterruptible = context.thresholds.require_interruptible_pass === true;
  const maxStuck = Number(context.thresholds.max_stuck_animations);
  const motion = context.observation?.motionCraft;
  if (!motion || !hasMotionProbe(context)) {
    return result('UNKNOWN', 'motion-craft', 'Interruptible retargeting evidence is missing.');
  }
  if (!(motion.sampledControls > 0)) {
    return result('UNKNOWN', 'motion-craft', 'No controls were sampled.');
  }
  const passed = (!requireInterruptible || motion.interruptiblePassed)
    && motion.stuckAnimationsCount <= maxStuck;
  return result(
    passed ? 'PASS' : 'FAIL',
    `interruptible=${motion.interruptiblePassed}, stuck_animations=${motion.stuckAnimationsCount}/${maxStuck}`,
    'Rapid mid-flight interaction reversals must retarget cleanly with zero stuck animations.',
    passed ? [] : motion.violatedEuIds,
  );
}

function responseSnappiness(context: RuleEvaluationContext): RuleEvalOutput {
  const maxFirstResponse = Number(context.thresholds.max_first_response_ms);
  const maxSettle = Number(context.thresholds.max_settle_ms);
  const requireReduced = context.thresholds.require_reduced_motion_settled === true;
  const motion = context.observation?.motionCraft;
  if (!motion || !hasMotionProbe(context)) {
    return result('UNKNOWN', 'motion-craft', 'Response snappiness evidence is missing.');
  }
  if (!(motion.sampledControls > 0)) {
    return result('UNKNOWN', 'motion-craft', 'No controls were sampled.');
  }
  if (requireReduced) {
    const reducedExecuted = context.observation?.executedProbes.includes('reduced-motion') === true
      && !context.observation.missingProbes.includes('reduced-motion');
    if (!reducedExecuted) {
      return result('UNKNOWN', 'reduced-motion', 'Reduced-motion convergence evidence is missing.');
    }
  }
  const firstResponse = motion.firstResponseMs;
  const settle = motion.maxSettleMs;
  if (firstResponse === null || settle === null) {
    return result('UNKNOWN', 'motion-craft', 'Interaction response or settle timing was not measured.');
  }
  const passed = firstResponse <= maxFirstResponse
    && settle <= maxSettle
    && (!requireReduced || motion.reducedMotionSettled);
  return result(
    passed ? 'PASS' : 'FAIL',
    `first_response_ms=${Number(firstResponse.toFixed(1))}/${maxFirstResponse}, settle_ms=${Number(settle.toFixed(1))}/${maxSettle}, reduced_settled=${motion.reducedMotionSettled}`,
    'Controls must respond immediately, settle within the micro-interaction budget, and converge cleanly under reduced motion.',
    passed ? [] : motion.violatedEuIds,
  );
}

type RuleDefinition = Pick<RegisteredRule, 'ruleId' | 'name' | 'requiredProbes' | 'thresholds' | 'evaluate'>;

export function createMotionDomainPack(): DomainPack {
  const definitions: RuleDefinition[] = [
    {
      ruleId: 'M-01',
      name: 'Compositor-only motion audit',
      requiredProbes: ['motion-craft'],
      thresholds: { max_layout_thrash_properties: 0, max_transition_all_rules: 0 },
      evaluate: compositorOnlyAudit,
    },
    {
      ruleId: 'M-02',
      name: 'Interaction frame budget and neighbor stability',
      requiredProbes: ['motion-craft'],
      thresholds: { max_interaction_p95_frame_ms: 34, max_neighbor_jitter_px: 1 },
      evaluate: interactionFrameAndStability,
    },
    {
      ruleId: 'M-03',
      name: 'Interruptible rapid retarget',
      requiredProbes: ['motion-craft'],
      thresholds: { require_interruptible_pass: true, max_stuck_animations: 0 },
      evaluate: interruptibleRetarget,
    },
    {
      ruleId: 'M-04',
      name: 'Response snappiness and reduced-motion convergence',
      requiredProbes: ['motion-craft', 'reduced-motion'],
      thresholds: { max_first_response_ms: 100, max_settle_ms: 850, require_reduced_motion_settled: true },
      evaluate: responseSnappiness,
    },
  ];

  return {
    id: 'motion',
    name: 'Motion Craft & Fluidity Gate (M-Gate)',
    branch: 'APP_WORKBENCH',
    version: KAIWU_VERSION,
    atomSectionsRequired: ['motion', 'layout'],
    slotSchemas: [],
    requiredProbes: ['motion-craft', 'reduced-motion'],
    rules: definitions.map((rule) => ({
      ...rule,
      domain: 'motion',
      severity: 'BLOCKER',
      description: rule.name,
      requiresRuntimeObservation: true,
      declaredThresholdKeys: Object.keys(rule.thresholds),
    })),
    falsifiers: [
      {
        id: 'layout-thrashing-transition',
        targetRuleId: 'M-01',
        expectedTarget: 'implementation_conformance',
        description: 'Animate width or transition: all on a stateful control instead of transform/opacity.',
      },
      {
        id: 'neighbor-layout-jitter',
        targetRuleId: 'M-02',
        expectedTarget: 'implementation_conformance',
        description: 'Change button label width on click without reserving layout space, displacing sibling EUs.',
      },
    ],
  };
}
