// Exercise the actual C02 edit implementation. The Rust harness supplies each
// accepted document as HEAD before the next request, including after reopen.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { edit, scene } from '../../../packages/graphic-engine/src/scene.ts';

const { base, undo } = JSON.parse(readFileSync(0, 'utf8'));
const boardId = 'main';
const payloadRef = createHash('sha256').update('{}').digest('hex');
const steps = [
  {type:'move', ids:['leaf'], dx:6, dy:4},
  {type:'raise', id:'leaf'},
  {type:'lower', id:'leaf'},
  {type:'group', ids:['other','leaf'], id:'bundle', payloadRef},
  {type:'move', ids:['bundle'], dx:6, dy:4},
  {type:'lock', id:'bundle'},
  {type:'lock', id:'bundle'},
];
const operation = undo ? {type:'undo', revision:base.project.identity.revision}
  : steps[base.project.identity.revision-7];
const candidate = undo ? {...base, project:{...base.project,
  layers:undo.layers, boards:undo.boards}} : edit(scene(base,boardId,()=>undefined),operation);
process.stdout.write(JSON.stringify({base,boardId,operation,candidate}));
