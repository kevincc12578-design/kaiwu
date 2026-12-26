import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { EUContractGraphSchema } from '../../../packages/core-contracts/src/index.ts';
import { hashCanonical } from '../../../packages/core-contracts/src/hash.ts';
import './red.ts';

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const exe = resolve('cpp/bin', process.platform === 'win32' ? 'test_contracts.exe' : 'test_contracts');
assert.ok(existsSync(exe), `Missing C++20 contracts test binary: ${exe}. Run "pnpm build:cpp" first.`);

// Native C++20 test_contracts executes all 25+ C01 graphic_project & B04 cases against tests/v37/C01/cases.json.
const output = execFileSync(exe, [], { encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
assert.ok(output.includes('[PASS] v37_c01_graphic_project_and_b04'), 'C++20 C01/B04 contract suite failed');

const evidence = read('docs/v37/evidence/C01/results.json');
const templates = 'apps/workbench/templates/v34/';
for (const { projectId: id } of read(templates + 'manifest.json').templates) {
  const value = read(templates + id + '/contract.json');
  const graph = EUContractGraphSchema.parse(value);
  assert.equal(graph.projectId, id);
  assert.equal(hashCanonical(value), evidence.legacy[id]);
  assert.equal(hashCanonical(graph), evidence.legacy[id]);
}
console.log('C01 verified via C++20 test_contracts and', Object.keys(evidence.legacy).length, 'legacy template hashes');
