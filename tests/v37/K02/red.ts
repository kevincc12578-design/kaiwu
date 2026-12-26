import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decode } from '../../../packages/core-contracts/src/v37/index.js';
const f = JSON.parse(readFileSync('tests/v37/K02/cases.json','utf8'));
assert.throws(() => decode('KnowledgeClaim', JSON.stringify(f.docs.a), {
  projectId: 'project-b', revision: 7, eu: JSON.parse(readFileSync('apps/workbench/templates/v34/v34-defined-aurora/contract.json','utf8')),
  authorize: () => true
}), /DENIED/);
