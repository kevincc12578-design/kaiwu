import { describe, expect, it } from 'vitest';
import { WorkerBudget } from './worker-budget.js';

describe('isolated Chromium shutdown accounting', () => {
  it('counts a shared shutdown interval once and keeps concurrent probes and finalization on the clock', () => {
    const a = Symbol(), b = Symbol();
    const timer = new WorkerBudget();
    timer.step(a, 'start', 0);
    timer.step(b, 'start', 2);
    timer.step(a, 'closing', 10);
    timer.step(a, 'disconnected', 11);
    timer.step(b, 'closing', 24);
    timer.step(b, 'disconnected', 26);
    timer.step(a, 'finalizing', 40);
    timer.step(a, 'cleanup', 46);
    timer.step(b, 'finalizing', 47);
    timer.step(a, 'done', 50);
    timer.step(b, 'cleanup', 54);
    timer.step(b, 'done', 62);
    // [24,40), [46,47), [54,62). No subtraction while signing or validating.
    expect(timer.shutdownMs).toBe(16 + 1 + 8);
  });

  it('includes the deadline itself and requires termination and cleanup to finish', () => {
    const a = Symbol();
    const timer = new WorkerBudget();
    timer.step(a, 'start', 0);
    timer.step(a, 'terminating', 1500);
    timer.step(a, 'cleanup', 2400);
    expect(() => timer.shutdownMs).toThrow('did not finish');
    timer.step(a, 'done', 2450);
    expect(timer.shutdownMs).toBe(950);
  });
});
