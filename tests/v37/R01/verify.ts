import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EUContractGraphSchema } from '../../../packages/core-contracts/src/contract.js';
import { hashCanonical } from '../../../packages/core-contracts/src/hash.js';
import { decode, successor, WireError, type Wire } from '../../../packages/core-contracts/src/v37/index.js';

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const fixture = read('tests/v37/R01/cases.json');
const eu = read('apps/workbench/templates/v34/v34-defined-aurora/contract.json');
assert.equal(hashCanonical(eu), fixture.legacyHash);
assert.equal(eu.revision, 'v36-0001');
assert(EUContractGraphSchema.safeParse(eu).success);
const scope = { ...fixture.scope, eu,
  authorize: (purpose: string, id: string) => fixture.scope.grants[purpose]?.includes(id) ?? false,
};
const results: Record<string, string> = {};
for (const c of fixture.cases) {
  const doc = structuredClone(fixture.docs[c.kind]);
  const edit = (path: string, value?: unknown) => {
    const parts = path.slice(1).split('/');
    const key = parts.pop()!;
    const parent = parts.reduce((node, field) => node[field], doc);
    if (value === undefined) {
      assert(Object.hasOwn(parent, key));
      delete parent[key];
    } else parent[key] = value;
  };
  for (const [path, value] of Object.entries(c.patch ?? {})) edit(path, value);
  if (c.remove) edit(c.remove);
  assert(!Object.hasOwn(results, c.name));
  try {
    const kind = c.kind as keyof Wire;
    const parsed = decode(kind, c.raw ?? JSON.stringify(doc), scope);
    assert(Object.isFrozen(parsed));
    const reopened = decode(kind, JSON.stringify(parsed), scope);
    assert.deepEqual(reopened, doc);
    assert.equal(c.expect, 'OK', c.name);
    results[c.name] = hashCanonical(reopened);
  } catch (e) {
    if (!(e instanceof WireError)) throw e;
    assert.equal(e.code, c.expect, c.name);
    results[c.name] = e.code;
  }
}
const raw = JSON.stringify(fixture.docs.Project);
const project = decode('Project', raw, scope);
assert(Object.isFrozen(project.layers) && Object.isFrozen(project.layers[0]));
assert.equal(Reflect.set(project.layers[0]!, 'locked', true), false);
for (const revision of [6, 7, 8, 9007199254740992]) {
  const advance = () => successor(project.identity, { ...project.identity, revision });
  if (revision === 8) advance();
  else assert.throws(advance, /STALE_BASE/);
}
for (const mutate of [
  (g: typeof eu) => { g.nodes[1].level = 'L5'; },
  (g: typeof eu) => { g.nodes[0].childrenIds = []; },
]) {
  const graph = structuredClone(eu);
  mutate(graph);
  assert.throws(() => decode('Project', raw, { ...scope, eu: graph }), /INVALID_EU/);
}
assert.equal(hashCanonical(eu), fixture.legacyHash);
console.log('R01_RESULTS ' + JSON.stringify(results));
