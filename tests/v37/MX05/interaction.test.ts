import { test } from 'node:test';
import assert from 'node:assert/strict';
import { idle, response, transition, springPath, type Gesture } from '../../../packages/layout-engine/src/motion/interaction.js';
import { compileMotionStudio37 } from '../../../packages/compiler/src/v37-motion/studio.js';

function after(...events: Gesture[]) {
  return events.reduce(transition, idle);
}

test('drag is exclusive, foreign cancellation and a late release cannot steal the next gesture', () => {
  const drag = after({ type: 'enter' }, { type: 'down', id: 1 }, { type: 'drag', id: 1 });
  assert.equal(response(drag), -0.5);
  assert.equal(transition(drag, { type: 'lost', id: 2 }), drag);
  assert.equal(transition(drag, { type: 'down', id: 2 }), drag);
  const cancelled = transition(drag, { type: 'lost', id: 1 });
  assert.deepEqual(cancelled, idle);
  const next = transition(cancelled, { type: 'down', id: 2 });
  assert.equal(transition(next, { type: 'up', id: 1 }), next);
});

test('keyboard repeat, Escape and blur clear pressed feedback without stealing focus', () => {
  const press = { type: 'press', key: ' ' } as const;
  assert.equal(transition(idle, press), idle);
  const active = after({ type: 'focus' }, press);
  assert.equal(response(active), -1);
  assert.equal(transition(active, press), active);
  assert.equal(transition(active, { type: 'release', key: 'Enter' }), active);
  assert.equal(response(transition(active, { type: 'cancel' })), 0.45);
  assert.deepEqual(transition(active, { type: 'blur' }), idle);
});

test('scroll and reset interrupt without resuming an old drag', () => {
  const scroll = after({ type: 'focus' }, { type: 'down', id: 1 }, { type: 'scroll' });
  assert.equal(response(scroll), 0);
  assert.equal(scroll.pointer, null);
  assert.equal(response(transition(scroll, { type: 'settle' })), 0.45);
  assert.equal(transition(scroll, { type: 'reset' }), idle);
});

test('ten subframe reversals retain position and velocity, with deterministic replay', () => {
  let current = { position: 0, velocity: 0, atRest: true };
  for (let i = 0; i <= 10; ++i) {
    const target = (i + 1) % 2;
    const path = springPath(current, target);
    assert.deepEqual(path.at(0), { ...current, atRest: false });
    assert.deepEqual(path.at(850), { position: target, velocity: 0, atRest: true });
    assert.deepEqual(path.at(35.5), springPath(current, target).at(35.5));
    current = path.at(35.5);
    assert.ok(Math.abs(current.velocity) > 0.01);
    if (i === 0) {
      const reverse = springPath(current, 0);
      assert.ok(reverse.at(4).position > current.position);
      assert.ok(reverse.at(100).velocity < 0);
    }
  }
  assert.throws(() => springPath(current, NaN));
});

test('unsupported studio inputs fail closed', () => {
  assert.throws(() => compileMotionStudio37('<html></html>'));
});
