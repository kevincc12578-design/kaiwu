import test from 'node:test';
import assert from 'node:assert/strict';
import {input, trusted, payloads, rig} from './fixture.mjs';
import {apply,reopen} from '../../../apps/workbench/src/v37/motion/edit.ts';
import {bindSpatial} from '../../../apps/workbench/src/v37/motion/spatial/bind.ts';

const scope={...trusted,authorize:(p:string,id:string)=>trusted.grants[p]?.includes(id) ?? false};
const open=(raw=input)=>reopen(JSON.stringify(raw),scope);
test('MX03 frame indices, clip end, path, perspective and focus survive reopen',()=>{
  const a=bindSpatial(open(),rig,payloads);
  const b=bindSpatial(open(JSON.parse(JSON.stringify(input))),rig,payloads);
  for(const n of [60,0,30,44,45,179,30]) {
    const project=(s:typeof a)=>s.frame(n).planes.map(({corners,...p})=>({...p,vertices:corners()}));
    assert.deepEqual(project(a),project(b));
  }
  const f=a.frame(30);
  assert.equal(f.camera.yaw,12.5);
  const vertices=f.planes[1]!.corners();
  assert.notEqual(vertices[2],vertices[5]); // near/far edges differ after orbit
  assert.deepEqual(f.planes.map(p=>p.id),['sky','sun']);
  assert.equal(f.planes[1]!.progress,0.5);
  assert.equal(f.planes[1]!.blur,0);
  assert.ok(f.planes[0]!.blur>0);
  assert.equal(f.planes[1]!.masks[0]!.x,-50);
  assert.equal(a.frame(45).planes[1]!.masks[0]!.x,0);
  assert.throws(()=>a.frame(180));
});
test('duplicate writers, stale revisions, locked edits and substituted paths fail closed',()=>{
  assert.throws(()=>reopen(JSON.stringify(input),{...scope,authorize:()=>false}),/DENIED/);
  const raw=structuredClone(input);
  const tracks=raw.doc.project.timelines[0].tracks;
  tracks.push({...tracks[0],id:'duplicate'});
  assert.throws(()=>open(raw),/WRITER_CONFLICT/);
  tracks.pop();
  raw.motion.revision++;
  assert.throws(()=>open(raw),/STALE_BASE/);
  raw.motion.revision--;
  raw.motion.locked.push('t7');
  assert.throws(()=>apply(open(raw),{type:'removeTrack',id:'t7'},scope),/LOCKED_TARGET/);
  const ref=raw.doc.project.layers[2].payloadRef;
  assert.throws(()=>bindSpatial(open(),rig,{...payloads,[ref]:payloads[raw.doc.project.layers[1].payloadRef]}),/RECHECK_REQUIRED/);
  tracks[7].property='mask.missing.x';
  assert.throws(()=>bindSpatial(open(raw),rig,payloads),/INVALID_BINDING/);
});
test('missing content, locked ancestors, invalid camera and wrong guides cannot animate',()=>{
  const raw=structuredClone(input);
  assert.throws(()=>bindSpatial(open(),rig,{}),/NEED_EVIDENCE/);
  const invalid=structuredClone(rig);
  invalid.planes[1].follow.curveId='replaced';
  assert.throws(()=>bindSpatial(open(),invalid,payloads),/INVALID_BINDING/);
  const {layers,timelines,boards}=raw.doc.project;
  layers.push({...layers[2],kind:'group',id:'group',order:4,locked:true});
  boards[0].layerIds.push('group');
  layers[2].parentId='group';
  assert.throws(()=>bindSpatial(open(raw),rig,payloads),/LOCKED_TARGET/);
  layers[4].locked=false;
  timelines[0].tracks[1].keys[0].v=0;
  assert.throws(()=>bindSpatial(open(raw),rig,payloads).frame(0),/INVALID_CAMERA/);
  assert.equal(bindSpatial(open(),rig,payloads).frame(0).camera.distance,960);
});
