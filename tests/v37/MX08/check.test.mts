import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectMotion} from '../../../apps/workbench/src/v37/motion/responsive/check.ts';
import {open,source,links,scope} from './fixture.mts';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';

const board={width:300,height:160,safe:[10,10,10,10]};
const boxes={
  title:{x:20,y:20,width:20,height:20},
  brand:{x:120,y:20,width:20,height:20},
};
const track={id:'slide',target:'title',property:'x',interpolation:'linear',
  keys:[{t:0,v:0},{t:30000,v:200}]};
const timeline={fps:{num:30,den:1},durationUs:70000,tracks:[track]};
const run=(t=track,clips={})=>inspectMotion(board,boxes,['brand'],{...timeline,tracks:[t]},clips);

test('a locked mark is crossed entirely between rendered frames',()=>{
  const report=run();
  assert.ok(report.frames.every(p=>!p.issues.length));
  assert.deepEqual(report.intersections.map(hit=>hit.us),[12001]);
  assert.equal(report.accepted,false);
});

test('reading order also rejects a non-overlapping step past a fixed row',()=>{
  const report=inspectMotion(board,{...boxes,brand:{...boxes.brand,y:70}},['brand'],
    {...timeline,tracks:[{...track,property:'y',interpolation:'step',keys:[{t:0,v:0},{t:15000,v:80}]}]},
    {},{x:1,y:1},['title','brand']);
  assert.equal(report.intersections.length,0);
  assert.deepEqual(report.frames[1].issues,['READING_ORDER title brand']);
  assert.equal(report.accepted,false);
});

test('cubic handle overshoot beyond safe area at nonlinear time',()=>{
  const report=run({...track,interpolation:'cubic',
    keys:[{t:0,v:0,out:[1000,-20]},{t:30000,v:0,in:[-20000,-20]}]});
  assert.ok(report.frames.every(p=>!p.issues.length));
  assert.ok(report.extrema.find(p=>p.us===7875 && p.issues.includes('OUTSIDE_SAFE title')));
  assert.equal(report.accepted,false);
});
test('half-open clipping, grazing and independent moving targets',()=>{
  assert.equal(run(track,{slide:[0,12001]}).accepted,true);
  assert.equal(run(track,{slide:[0,12002]}).accepted,false);
  const second={...track,id:'other',target:'brand',keys:[{t:0,v:0},{t:30000,v:-80}]};
  const report=inspectMotion(board,boxes,[],{...timeline,tracks:[track,second]},{});
  assert.equal(report.intersections[0].us,8572);
  assert.equal(run({...track,interpolation:'step'}).accepted,true);
});
test('static overlap and unsupported or locked transforms fail closed',()=>{
  const report=inspectMotion(board,{...boxes,brand:boxes.title},['brand'],timeline,{});
  assert.ok(report.still.issues.length);
  assert.equal(report.accepted,false);
  assert.throws(()=>run({...track,target:'brand',property:'scale'}),/LOCKED_TARGET/);
  assert.throws(()=>run({...track,property:'rotation'}),/UNSUPPORTED_MOTION/);
  assert.throws(()=>run({...track,interpolation:'spring'}),/UNSUPPORTED_MOTION/);
});
test('three sizes reopen deterministically with fixed pins and distinct trajectories',()=>{
  const raw=JSON.stringify(source);
  const variants=open();
  assert.deepEqual(variants.map(v=>v.stacked),[false,false,true]);
  assert.deepEqual(variants.map(v=>v.report),open(JSON.parse(raw)).map(v=>v.report));
  assert.equal(JSON.stringify(source),raw);
  assert.equal(new Set(variants.map(v=>v.frame(0).boxes.title.x-v.frame(42).boxes.title.x)).size,3);
  for (const v of variants) {
    assert.equal(v.report.accepted,true);
    assert.equal(v.report.frames.length,240);
    assert.equal(v.frame(96).accent,true);
    assert.equal(v.frame(95).accent,false);
    assert.equal(v.frame(null).caption,undefined);
    assert.ok(v.report.frames.every(f=>f.boxes.brand.x===48 && f.boxes.brand.y===25 &&
      f.boxes.brand.width===371 && f.boxes.booth.y===v.frame(null).boxes.booth.y));
    assert.notEqual(v.frame(45).boxes.product.y,v.frame(0).boxes.product.y);
    assert.throws(()=>v.frame(240),/INVALID_FRAME/);
  }
});
test('authority, detached copy, stale revision and transformed brand rejected',()=>{
  assert.throws(()=>open(source,links,{...scope,authorize:()=>false}));
  const stale=structuredClone(source);
  stale.motion.revision++;
  assert.throws(()=>open(stale),/STALE_BASE/);
  const detached=structuredClone(links);
  detached.copies[0].linked=false;
  assert.throws(()=>open(source,detached),/VARIANT_CONFLICT/);
  const warped=structuredClone(source);
  warped.doc.project.layers.find(l=>l.id==='square-brand').matrix[0]=1.1;
  assert.throws(()=>open(warped),/INVALID_BINDING/);
});
test('between-frame crossing in actual MX04 timeline blocks the consumer',()=>{
  const bad=structuredClone(source);
  const slide=bad.doc.project.timelines[0].tracks[1];
  slide.property='y';
  slide.keys=[{t:0,v:0},{t:15000,v:-40},{t:30000,v:0}];
  const rejected=open(bad);
  for (const v of rejected) {
    assert.ok(v.report.frames.every(f=>!f.issues.length));
    assert.ok(v.report.intersections[0].issues.includes('OCCLUDED brand title'));
    assert.throws(()=>v.frame(0),/UNSAFE_MOTION/);
  }
  if (process.env.MX08_OUTPUT) {
    const save=(name,data)=>writeFileSync(join(process.env.MX08_OUTPUT,name+'.json'),JSON.stringify(data)+'\n');
    const trace=({board,sourceHash,readingOrder,report})=>({board,sourceHash,readingOrder,...report});
    save('trajectories',open().map(trace));
    save('rejected',{slide,variants:rejected.map(trace)});
  }
});
