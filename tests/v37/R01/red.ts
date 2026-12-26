import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EUContractGraphSchema } from '../../../packages/core-contracts/src/contract.js';
import { hashCanonical } from '../../../packages/core-contracts/src/hash.js';

const graph = JSON.parse(readFileSync('apps/workbench/templates/v34/v34-defined-aurora/contract.json', 'utf8'));
console.log(graph.schemaVersion, graph.revision, hashCanonical(graph));
graph.approvalRef = 'self';
const result = EUContractGraphSchema.safeParse(graph);
console.log('legacy accepted unknown approvalRef:', result.success);
assert.equal(result.success, false, 'legacy parser alone cannot enforce strict studio fields');
