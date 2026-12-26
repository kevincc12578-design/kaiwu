import test from 'node:test';
import assert from 'node:assert/strict';
import { frameCount, frameUs } from '../../../apps/workbench/src/v37/motion/clock.ts';

test('six seconds, half-open, no rounded frame accumulation', () => {
  for (const [num, den, last] of [[30, 1, 5966666], [30000, 1001, 5972633]] as const) {
    const timeline = { durationUs: 6000000, fps: { num, den } };
    assert.equal(frameCount(timeline), 180);
    assert.equal(frameUs(timeline, 179), last);
    assert.throws(() => frameUs(timeline, 180), /INVALID_FRAME/);
  }
});
