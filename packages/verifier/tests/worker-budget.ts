import { AsyncLocalStorage } from 'node:async_hooks';
import { expect, it } from 'vitest';
import { DEFAULT_TIMEOUT_MS } from '../src/observation.js';

export const workerTimings = new AsyncLocalStorage<(id: symbol, phase: string) => void>();

// Pause only when every in-flight worker is shutting down or cleaning up.
// One probe still running counts as active time, even if four peers are exiting.
export class WorkerBudget {
  private readonly pending = new Map<symbol, boolean>();
  private pausedAt: number | undefined;
  private shutdown = 0;

  step(id: symbol, phase: string, now: number) {
    if (phase === 'done') this.pending.delete(id);
    else this.pending.set(id, ['closing', 'disconnected', 'terminating', 'cleanup'].includes(phase));
    const paused = this.pending.size > 0 && [...this.pending.values()].every(Boolean);
    if (paused) this.pausedAt ??= now;
    else if (this.pausedAt !== undefined) {
      this.shutdown += now - this.pausedAt;
      this.pausedAt = undefined;
    }
  }

  get shutdownMs() {
    if (this.pending.size) throw Error('Verifier did not finish its shutdown');
    return this.shutdown;
  }
}

// Preserve each original test's active budget. Windows can hold the process
// after Chromium disconnects. Give shutdown its own bounded wall-clock guard,
// leaving the verifier's hard per-worker deadline in force throughout.
export function workerTest(name: string, body: () => Promise<void>, budgetMs: number, waves = 1) {
  if (process.platform !== 'win32') return it(name, body, budgetMs);
  return it(name, async () => {
    const clock = new WorkerBudget();
    const start = performance.now();
    const trace: string[] = [];
    const onPhase = (id: symbol, phase: string) => {
      const now = performance.now() - start;
      clock.step(id, phase, now);
      trace.push(phase + '=' + Math.round(now));
    };
    try {
      await workerTimings.run(onPhase, body);
      const active = performance.now() - start - clock.shutdownMs;
      expect(active, trace.join(' ')).toBeLessThan(budgetMs);
    } finally {
      if (process.env.KAIWU_VERIFY_TIMING === '1') console.log('[worker]', trace.join(' '));
    }
  }, budgetMs + waves * DEFAULT_TIMEOUT_MS);
}
