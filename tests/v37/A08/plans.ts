import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_TEMPLATE_ROOT } from '../../../apps/workbench/server/v34-templates.js';
import { computeObservationCoreHash, hashCanonical, type RuntimeObservation } from '../../../packages/core-contracts/src/index.js';
import { allFlagshipIds, loadFlagship } from '../../v36-rebirth-flagships.js';

const original = 'cc1f64831c23aa6ca833c73f4fb4b3166596bf5c';

export function plans() {
  const selected = allFlagshipIds.flatMap(id => {
    const { contract, policyId } = loadFlagship(id);
    const stored = JSON.parse(readFileSync(path.join(DEFAULT_TEMPLATE_ROOT, id, 'contract.json'), 'utf8'));
    const baseline = JSON.parse(execFileSync('git', ['show', original + ':apps/workbench/templates/v34/' + id + '/contract.json'],
      { encoding: 'utf8', maxBuffer: 8 << 20 }));
    assert.deepEqual(stored, baseline, id);
    assert.deepEqual(contract.edges, baseline.edges, id);
    return contract.edges.filter(e => e.replayPlan?.steps.some(s => s.key === 'Shift')).map(edge => {
      const steps = edge.replayPlan!.steps;
      assert.equal(edge.edgeType, 'RESTORES_FOCUS');
      assert.deepEqual(steps.map(s => s.key ?? s.action), ['click', 'Escape', 'Shift']);
      assert.match(steps[2]!.selector!, /:focus$/);
      assert.equal(steps[2]!.expectAttr, 'aria-expanded');
      assert.equal(steps[2]!.expectAttrValue, 'false');
      return { id, contract, policyId, edge };
    });
  });
  assert.equal(selected.length, 21);
  assert.equal(new Set(selected.map(e => e.id)).size, 21);
  return selected;
}

export function readReplay(plan: ReturnType<typeof plans>[number], observation: RuntimeObservation, hash: string) {
  assert.equal(observation.contractHash, hashCanonical(plan.contract));
  assert.equal(observation.observationHash, hash);
  assert.equal(computeObservationCoreHash(observation), hash);
  const matches = observation.interactions.filter(i => i.edgeId === plan.edge.edgeId);
  assert.equal(matches.length, 1);
  const replay = matches[0]!;
  assert.equal(replay.edgeType, plan.edge.edgeType);
  assert.ok(replay.executed && replay.passed, JSON.stringify(replay));
  const n = plan.edge.replayPlan!.steps.length;
  assert.equal(replay.metrics.planSteps, n);
  assert.equal(replay.metrics.stepsPassed, n);
  assert.equal(replay.metrics.failedStep, undefined);
  return replay;
}
