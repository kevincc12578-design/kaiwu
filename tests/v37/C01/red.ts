import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { v37 } from '../../../packages/core-contracts/src/index.ts';
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const fixture = read('tests/v37/R01/cases.json');
const eu = read('apps/workbench/templates/v34/v34-defined-aurora/contract.json');
const scope = { ...fixture.scope, eu,
  authorize: (purpose: string, id: string) => fixture.scope.grants[purpose]?.includes(id) ?? false };
const project = fixture.docs.Project;
project.unresolved = ['event.date'];
const graphic = { project, ruleDomain: 'graphic',
  bindings: [{ id: 'event.date', objectId: 'event', euId: 'eu_L2_df_brand' }] };
assert.deepEqual(v37.decode('GraphicProject', JSON.stringify(graphic), scope), graphic);
graphic.bindings[0]!.euId = eu.rootId;
assert.throws(() => v37.decode('GraphicProject', JSON.stringify(graphic), scope), /BUSINESS_MISMATCH/);
