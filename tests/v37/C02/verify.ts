import assert from 'node:assert/strict';
import { scene, edit } from '../../../packages/graphic-engine/src/scene.ts';
import fixture from '../R01/cases.json';
import eu from '../../../apps/workbench/templates/v34/v34-defined-aurora/contract.json';
import { v37 } from '../../../packages/core-contracts/src/index.ts';

const project = structuredClone(fixture.docs.Project);
project.unresolved = ['event.date'];
project.layers[0]!.matrix = [0,2,-2,0,100,60];
const decode = (value: unknown) => v37.decode('GraphicProject', JSON.stringify(value), {
  ...fixture.scope, eu, authorize: (purpose,id) => fixture.scope.grants[purpose]?.includes(id) ?? false
});
const doc = decode({project,ruleDomain:'graphic',bindings:[{id:'event.date',objectId:'event',euId:'eu_L2_df_brand'}]});
const tree = scene(doc,'main',()=>({x:0,y:0,width:20,height:10}));
assert.deepEqual(tree.nodes.get('leaf')!.box,{x:80,y:57.5,width:20,height:40});
const moved = decode(edit(tree,{type:'move',ids:['leaf'],dx:10,dy:-4}));
assert.deepEqual(moved.project.layers[1]!.matrix,[1,0,0,1,-3.25,-5]);
assert.deepEqual(moved.bindings,doc.bindings);
assert.throws(()=>edit(tree,{type:'move',ids:['group','leaf'],dx:1,dy:1}));
assert.throws(()=>edit(tree,{type:'move',ids:['leaf'],dx:NaN,dy:1}));
const bounds=()=>({x:0,y:0,width:20,height:10});
const locked=scene(decode(edit(tree,{type:'lock',id:'leaf'})),'main',bounds);
assert.throws(()=>edit(locked,{type:'move',ids:['group'],dx:1,dy:1}),/LOCKED_TARGET/);
const parentLocked=scene(decode(edit(tree,{type:'lock',id:'group'})),'main',bounds);
assert.throws(()=>edit(parentLocked,{type:'lock',id:'leaf'}),/LOCKED_TARGET/);
assert.throws(()=>edit(parentLocked,{type:'move',ids:['leaf'],dx:1,dy:1}),/LOCKED_TARGET/);
assert.throws(()=>edit(scene(doc,'second',bounds),{type:'lock',id:'leaf'}),/UNKNOWN_LAYER/);
project.layers[0]!.matrix=[0,0,0,0,0,0];
const singular=scene(decode({...doc,project}),'main',bounds);
assert.throws(()=>edit(singular,{type:'move',ids:['leaf'],dx:1,dy:1}),/INVALID_TRANSFORM/);
console.log('10 scene checks passed');
