import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

function run(args) {
  const output = execFileSync(process.execPath, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  const result = output.match(/^R01_RESULTS (.+)$/m);
  assert(result, 'missing fixture output');
  console.log(output.replace(result[0], '').trim());
  return JSON.parse(result[1]);
}
const native = run(['scripts/v37/contracts/cpp.mjs']);
const ts = run(['--import', 'tsx', 'tests/v37/R01/verify.ts']);
assert.deepEqual(native, ts);
const cases = Object.entries(native);
assert(cases.length >= 60);
const accepted = cases.filter(([, v]) => v.startsWith('sha256:')).length;
console.log('R01 matched', cases.length, 'cases,', accepted, 'accepted,', cases.length - accepted, 'rejected');
if (process.argv.includes('--print')) {
  console.log(JSON.stringify(native, null, 2));
} else {
  assert.deepEqual(native, JSON.parse(readFileSync('docs/v37/evidence/R01/results.json', 'utf8')));
}
