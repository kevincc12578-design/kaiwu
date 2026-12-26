import assert from 'node:assert/strict';
import { buildMediaBrief, reopenMediaBrief } from '../../../packages/core-contracts/src/index.ts';
import { hashCanonical } from '../../../packages/core-contracts/src/hash.ts';
import { WireError } from '../../../packages/core-contracts/src/v37/values.ts';
import { readFileSync, writeFileSync } from 'node:fs';
const { request, catalog, results } = JSON.parse(readFileSync(process.env.B04_CASE!, 'utf8'));
const scope = {
  projectId: 'sunframe', revision: 7, eu: {} as never,
  authorize(purpose: string, id: string) {
    if (purpose === 'KnowledgePin') return id === hashCanonical(['sunframe', catalog.pin]);
    if (purpose === 'KnowledgeUse') return id === hashCanonical(['sunframe', catalog.pin.uses[0]]);
    if (purpose === 'Evidence') return ['screen','sound','date','before','after','unknown'].includes(id);
    return ['License','Origin','Permission'].includes(purpose) && id === 'local';
  },
};
const wrong = structuredClone(request);
wrong.observations[0].content.target = 'event.ghost';
assert.throws(() => buildMediaBrief(JSON.stringify(wrong), catalog, scope), /DANGLING_REF/);

const report = [];
for (const {case: c, input, brief} of results) {
  const scoped = {...scope, authorize: (purpose: string, id: string) =>
    purpose !== c.deny && scope.authorize(purpose, id)};
  const snapshot = JSON.stringify(input);
  const raw = JSON.stringify(input.request);
  let code = 'OK';
  try {
    const value = buildMediaBrief(raw, input.catalog, scoped);
    assert(Object.isFrozen(value.request.observations[0].content));
    const saved = structuredClone(value);
    for (const [pointer, change] of Object.entries(c.saved ?? {})) {
      const parts = pointer.slice(1).split('/');
      const last = parts.pop()!;
      parts.reduce((o: any, part) => o[part], saved)[last] = change;
    }
    const reopened = reopenMediaBrief(JSON.stringify(saved), raw, input.catalog, scoped);
    assert.deepEqual(reopened, brief);
    assert.deepEqual(value, reopened);
    assert.deepEqual(value.unresolved, ['event.date', 'event.booth']);
    assert.deepEqual(value.findings.filter(f => f.kind === 'conflict').map(f => f.target),
      c.name === 'consistent' ? ['event.date'] : value.unresolved);
    assert(value.findings.every(f => !f.decisionRef && f.kind !== 'confirmed'));
    assert(value.suggestions.every(f => f.decision === 'needs_confirmation' && f.objectId === 'event'));
    assert.deepEqual(value.suggestions.map(f => f.candidate),
      [c.name === 'negation' || c.name === 'only-unknown-correction' ? null : '05.26',
        c.name === 'no-revival' ? null : c.name === 'consistent' ? 'B-25' : 'B-26']);
    assert.deepEqual(value.sources.map(s => s.spanUs),
      input.request.observations.map((o: any) => o.content.spanUs));
    if (c.name === 'negation') assert.equal(value.findings[1].value, null);
  } catch (err) {
    if (!(err instanceof WireError)) throw err;
    code = err.code;
  }
  assert.equal(code, c.expect, c.name);
  assert.equal(snapshot, JSON.stringify(input));
  report.push({name:c.name, code, ...(brief && {hash:hashCanonical(brief)})});
}
const artifact = JSON.stringify({report, example:results[0].brief}, null, 2) + '\n';
const file = 'docs/v37/evidence/B04/results.json';
if (process.env.B04_GENERATE) writeFileSync(file, artifact);
assert.equal(readFileSync(file, 'utf8').replaceAll('\r\n','\n'), artifact);
console.log(report.length, 'C++20/TS cases matched, including', report.filter(r => r.code === 'OK').length, 'reopens');
