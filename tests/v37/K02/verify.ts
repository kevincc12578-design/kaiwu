import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { hashCanonical } from '../../../packages/core-contracts/src/hash.js';
import { decode, WireError, type Wire } from '../../../packages/core-contracts/src/v37/index.js';
import './red.js';

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const f = read('tests/v37/K02/cases.json');
const eu = read('apps/workbench/templates/v34/v34-defined-aurora/contract.json');
const results: Record<string, string> = {};
for (const c of f.cases) {
  const kind = f.kinds[c.doc] as keyof Wire;
  const doc = { ...f.docs[c.doc], ...c.patch };
  if (c.remove) delete doc[c.remove];
  const scope = {
    projectId: c.project, revision: c.revision ?? 7, eu,
    authorize(purpose: string, id: string) {
      if (c.allowAll) return true;
      return c.deny !== purpose && f.projects[c.project][purpose].some((grant: string) =>
        purpose.startsWith('Knowledge') ? hashCanonical([c.project, f.docs[grant]]) === id : grant === id);
    },
  };
  assert(!Object.hasOwn(results, c.name));
  try {
    const value = decode(kind, JSON.stringify(doc), scope);
    assert(Object.isFrozen(value));
    if ('uses' in value) assert(Object.isFrozen(value.uses) && Object.isFrozen(value.uses[0]));
    const reopened = decode(kind, JSON.stringify(value), scope);
    assert.deepEqual(reopened, doc);
    assert.equal(c.expect, 'OK', c.name);
    results[c.name] = hashCanonical(reopened);
  } catch (e) {
    if (!(e instanceof WireError)) throw e;
    assert.equal(e.code, c.expect, c.name);
    results[c.name] = e.code;
  }
}

const log = execFileSync(process.execPath, ['scripts/v37/contracts/rust.mjs'], {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
});
const rust = log.match(/^K02_RESULTS (.+)$/m);
assert(rust, 'missing K02 Rust results');
assert.deepEqual(results, JSON.parse(rust[1]!));
const accepted = Object.values(results).filter(v => v.startsWith('sha256:')).length;
console.error(log.match(/^test result: .+$/m)?.[0]);
console.error('K02 matched', f.cases.length, 'cases,', accepted, 'accepted,', f.cases.length - accepted, 'rejected');
if (process.argv.includes('--print')) console.log(JSON.stringify(results, null, 2));
else assert.deepEqual(results, read('docs/v37/evidence/K02/results.json'));
