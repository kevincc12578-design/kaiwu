import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stepPath,beginPath,curveData,savePath} from '../../../packages/graphic-engine/src/path.ts';

const source={kind:'path',version:1,shape:'rect',width:320,height:240,fill:'#007766',stroke:'none',strokeWidth:0};
const pen=(x,y)=>({type:'pen',point:[x,y]});
const close={type:'close'};
const trace=(draft,...ops)=>ops.reduce(stepPath,draft);
test('collinear closure leaves original and open draft intact',()=>{
  const before=structuredClone(source);
  const line=trace(beginPath(source),pen(5,5),pen(20,20),pen(40,40));
  const copy=structuredClone(line);
  assert.throws(()=>stepPath(line,close),/DEGENERATE/);
  assert.deepEqual(line,copy);
  assert.deepEqual(source,before);
});

import {readFileSync} from 'node:fs';
import {editPath,openPath,pathPlan,pathBounds,undoPath} from '../../../packages/graphic-engine/src/path.ts';
import {objectRef,scene} from '../../../packages/graphic-engine/src/scene.ts';

const first=trace(beginPath(source),{...pen(10,10),id:'a',handle:[20,0]},pen(150,10),pen(150,100),pen(10,100),close);
const add=(p,op,id)=>trace(p,{...pen(30,30),op,id},pen(95,30),pen(75,80),close);
const stack=add(add(add(first,'subtract','b'),'mask','c'),'mask','d');
const locks=new Set();
function documentFor(p=source) {
  const {docs:{Project:project}}=JSON.parse(readFileSync('tests/v37/R01/cases.json','utf8'));
  const layer=project.layers[1];
  Object.assign(layer,{kind:'path',assetIds:[],payloadRef:p.version===2?savePath(p).ref:objectRef(p)});
  return {project};
}
const tree=doc=>scene(doc,'main',()=>undefined);
const edit=(doc,p=stack,rev=7,protectedIds=locks)=>editPath(tree(doc),'leaf',source,p,rev,protectedIds);

test('both handles and closing segment survive replay, no aliasing',()=>{
  const point=[0,26];
  const moved=stepPath(first,{type:'move',curve:0,index:0,part:'incoming',point});
  point[0]=999;
  assert.match(curveData(moved.curves[0]),/^M10,10 C20,0 .* 0,26 10,10 Z$/);
  assert.deepEqual(first.curves[0].points[0].incoming,[0,20]);
  assert.deepEqual(pathBounds(moved),{x:0,y:0,width:150,height:100});
  assert.equal(savePath(trace(beginPath(source),pen(1,2),pen(10,8))).ref.length,64);
});
test('duplicate, empty, non-finite, collapsed and malformed paths fail closed',()=>{
  assert.throws(()=>stepPath(beginPath(source),pen(NaN,3)),/INVALID_PATH/);
  assert.throws(()=>trace(beginPath(source),pen(0,0),pen(0,0)),/DEGENERATE/);
  assert.throws(()=>savePath(beginPath(source)),/EMPTY_PATH/);
  assert.throws(()=>savePath(stepPath(first,pen(5,6))),/OPEN_PATH/);
  assert.throws(()=>stepPath(first,{type:'move',curve:0,index:0,part:'at',point:[150,10]}),/DEGENERATE/);
  assert.throws(()=>savePath({...first,unknown:1}),/INVALID_PATH/);
  assert.throws(()=>add(first,'union','a'),/INVALID_PATH/);
  assert.throws(()=>add(stack,'union','e'),/MASK_ORDER/);
});
test('MX06 ordered plan and canonical reopen bind all contours',()=>{
  const doc=documentFor(stack), layer=doc.project.layers[1];
  const saved=savePath(stack);
  const reopened=openPath(doc,layer,saved.json);
  assert.deepEqual(reopened,stack);
  assert.deepEqual(pathPlan(reopened).map(c=>[c.id,c.op]),[['a','start'],['b','subtract'],['c','mask'],['d','mask']]);
  assert.throws(()=>openPath(doc,layer,saved.json.replace('subtract','xor')),/RECHECK_REQUIRED/);
  assert.throws(()=>openPath(doc,layer,saved.json.slice(1)),SyntaxError);
});
test('locked ancestry, protected target, mismatched source and conflict preserve base',()=>{
  const doc=documentFor();
  const before=structuredClone(doc);
  for(const id of ['group','leaf']) assert.throws(()=>edit(doc,stack,7,new Set([id])),/LOCKED_TARGET/);
  assert.throws(()=>edit(doc,stack,6),/STALE_BASE/);
  assert.throws(()=>edit(doc,{...stack,source:{...source,width:2}}),/SOURCE_MISMATCH/);
  assert.deepEqual(doc,before);
  doc.project.layers[0].locked=true;
  assert.throws(()=>edit(doc),/LOCKED_TARGET/);
});
test('accepted snapshot fixture supports inverse proposal only at bound revision, project and hash',()=>{
  const doc=documentFor(), change=edit(doc);
  const accepted=structuredClone(change.candidate);
  accepted.project.identity.revision++;
  assert.deepEqual(undoPath(tree(accepted),change,8,locks).candidate.project.layers,doc.project.layers);
  assert.throws(()=>undoPath(tree(accepted),change,9,locks),/STALE_BASE/);
  assert.throws(()=>undoPath(tree(accepted),change,8,new Set(['group'])),/LOCKED_TARGET/);
  accepted.project.identity.projectId='another';
  assert.throws(()=>undoPath(tree(accepted),change,8,locks),/STALE_BASE/);
  accepted.project.identity.projectId=doc.project.identity.projectId;
  accepted.project.layers[1].payloadRef=objectRef(source);
  assert.throws(()=>undoPath(tree(accepted),change,8,locks),/STALE_BASE/);
});

test('large collinear points reject rounding residue, two-anchor lens retains handles',()=>{
  assert.throws(()=>trace(beginPath(source),pen(0,0),pen(3000000,2000000),pen(9000000,6000000),close),/DEGENERATE/);
  const lens=trace(beginPath(source),{...pen(20,80),handle:[20,20]},{...pen(200,80),handle:[200,140]},close);
  assert.equal(pathPlan(lens)[0].closed,true);
  const restored=stepPath(lens,{type:'removeLast'});
  assert.deepEqual(restored,beginPath(source));
  const revert=editPath(tree(documentFor(lens)),'leaf',lens,restored.source,7,locks);
  assert.equal(revert.candidate.project.layers[1].payloadRef,objectRef(source));
});
