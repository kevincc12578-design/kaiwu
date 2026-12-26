import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { plan } from './matrix.js';
import vectors from './vectors.json' with { type: 'json' };

const demo = await readFile('demos/motion-craft-studio/index.html', 'utf8');
const ids = new Set(plan.map(item => item.id));
assert.equal(ids.size, 18);
assert.equal(plan.length, 90);
for (const id of ids) {
  assert(demo.includes('eu_demo_' + id), id);
  assert.deepEqual(plan.filter(r => r.id === id).map(r => r.mode),
    ['normal', 'rapid', 'reduced', 'touch', 'keyboard']);
}
const run = await mkdtemp(join(tmpdir(), 'mx01-vectors-'));
try {
  const rows = vectors.cases.map(([id, patch, expected, missing]) => ({
    id, motionCraft: { ...vectors.base, ...Object(patch) }, expected,
    executedProbes: ['motion-craft', 'reduced-motion'], missingProbes: missing ? [missing] : [],
  }));
  const empty = { motionCraft: null, expected: 'UUUU', missingProbes: [] };
  const input = [...rows, { ...empty, id: 'null', executedProbes: ['motion-craft'] },
    { ...empty, id: 'absent', executedProbes: [] }];
  await writeFile(join(run, 'replay.json'), JSON.stringify(input));
  const nativeExe = join(process.cwd(), 'cpp/bin', process.platform === 'win32' ? 'test_kernel_compiler.exe' : 'test_kernel_compiler');
  const nativeOut = execFileSync(nativeExe, [], { encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
  assert.ok(nativeOut.includes('[PASS] policy_budgets_microcopy_and_mx01_vectors'), 'C++20 MX01 vectors failed');
  console.log('MX01 offline only: 90 plan entries, C++20 MX01 policy/vector suite verified');
} finally {
  await rm(run, { recursive: true, force: true });
}
