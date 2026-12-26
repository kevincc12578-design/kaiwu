import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {apply,frames,reopen,snapTime,timelineOf,type Operation} from '../../../apps/workbench/src/v37/motion/edit.ts';
import {frameUs,playback} from '../../../apps/workbench/src/v37/motion/clock.ts';
import type {v37} from '../../../packages/core-contracts/src/index.ts';

const read = (file:string)=>JSON.parse(readFileSync(file,'utf8'));
const saved = read('docs/v37/evidence/MX03/source.json');
const {scope:grants} = read('tests/v37/R01/cases.json');
const scope:v37.Scope = {...grants,revision:9,
  eu:read('apps/workbench/templates/v34/v34-defined-aurora/contract.json'),
  authorize:(p,id)=>grants.grants[p]?.includes(id) ?? false};
const base = reopen(JSON.stringify(saved),scope);
const [fade,spring] = timelineOf(base).tracks;
const id = spring!.id;
const change = (op:Operation)=>apply(base,op,scope);
test('nearest marker wins over frame',()=>{
  assert.equal(snapTime({fps:{num:30,den:1},durationUs:6000000,markers:[{atUs:1602000}],tracks:[]},1602100),1602000);
  assert.equal(snapTime(timelineOf(base),799123),800000);
  assert.equal(snapTime(timelineOf(base),5999999),6000000);
  assert.throws(()=>snapTime(timelineOf(base),-1),/INVALID_TIME/);
});
test('lock rejects edits even when bypassing disabled controls',()=>{
  const attempts:Operation[]=[
    {type:'put',id,key:{t:0,v:66},interpolation:'linear'},
    {type:'clip',id,span:[0,100]},
    {type:'removeKey',id,t:0},
    {type:'removeTrack',id},
  ];
  for (const op of attempts) assert.throws(()=>change(op),/LOCKED_TARGET/);
  const unlocked=change({type:'lock',id,locked:false});
  const removed=apply(unlocked,{type:'removeTrack',id},scope);
  assert.deepEqual(removed.motion.springs,{});
  assert.deepEqual(removed.motion.clips,{});
  assert.deepEqual(base.motion.locked,[id]);
});
test('locked text child protects group and duplicate writers fail closed',()=>{
  const copy=structuredClone(saved);
  copy.doc.project.layers[0].locked=true;
  const add:Operation={type:'add',id:'x2',property:'x',target:fade!.target,key:{t:0,v:0}};
  assert.throws(()=>apply(reopen(JSON.stringify(copy),scope),add,scope),/LOCKED_TARGET/);
  assert.throws(()=>change(add),/WRITER_CONFLICT/);
});
test('revision, missing parameters and orphan metadata',()=>{
  assert.throws(()=>reopen(JSON.stringify(saved),{...scope,revision:10}),/STALE_BASE/);
  for(const [patch,error] of [
    [{revision:10},/STALE_BASE/],[{locked:['unknown']},/INVALID_LOCK/],
    [{springs:{}},/MISSING_SPRING/],[{clips:{missing:[0,10]}},/INVALID_CLIP/],
    [{springs:{[id]:{mass:0,stiffness:100,damping:5}}},/INVALID_SPRING/]
  ] as const) assert.throws(()=>reopen(JSON.stringify({...saved,motion:{...saved.motion,...patch}}),scope),error);
});
test('invalid handles, empty clips and duplicate times',()=>{
  const id=fade!.id;
  assert.throws(()=>change({type:'put',id,key:{t:0,v:0,out:[1500000,0]},interpolation:'cubic'}),/INVALID_HANDLE/);
  assert.throws(()=>change({type:'clip',id,span:[7,7]}),/INVALID_CLIP/);
  const result=change({type:'put',id,key:{t:0,v:0},interpolation:'linear'});
  assert.equal(timelineOf(result).tracks[0]!.keys.length,2);
  assert.equal(frames(result)(0)[0]!.value,0);
  assert.equal(frames(base)(0)[0]!.value,0.2);
});
test('Rust and TS reopen, clip boundaries and 20 seeks with one marker',async ()=>{
  const path=process.env.MX03_ROWS ?? join(process.env.ORCA_CHAT_SCRATCH_DIR!,'mx03','rust.json');
  const root=dirname(path);
  const rust=read(path);
  const csv=['num,den,index,us,opacity,x,velocity,checkpointUs,maxDelta'];
  assert.equal(rust.length,360);
  for (const [num,den] of [[30,1],[30000,1001]] as const) {
    const doc=structuredClone(saved);
    doc.doc.project.timelines[0].fps={num,den};
    const restored=reopen(JSON.stringify(doc),scope);
    const t=timelineOf(restored);
    const sample=frames(restored);
    assert.throws(()=>sample(180),/INVALID_FRAME/);
    const rows=Array.from({length:180},(_,i)=>sample(i));
    for(let i=0;i<180;i++) {
      const us=frameUs(t,i);
      const [rate,index,at,states]=rust[(num===30?0:180)+i];
      assert.deepEqual([rate,index,at,states],[num,i,us,rows[i]]);
      const [a,b]=rows[i]!;
      assert.equal(!!b,us>=400000 && us<5000000);
      const delta=Math.max(...states.map((s:{value:number}|null,j:number)=>Math.abs((s?.value ?? 0)-(rows[i]![j]?.value ?? 0))));
      csv.push([num,den,i,us,a!.value,b?.value,b?.velocity,b?.checkpointUs,delta].join(','));
    }
    let now=0,events=0;
    const clock=playback({...t,clock:'monotonic'},{nowMs:()=>now/1000},us=>{
      const index=Number((BigInt(us+1)*BigInt(num)-1n)/(1000000n*BigInt(den)));
      return sample(index);
    });
    await clock.resume();
    for(let round=0;round<20;round++) {
      if(round) clock.seek(0);
      const origin=now;
      for(let i=0;i<180;i++) {
        now=origin+frameUs(t,i);
        const tick=clock.tick();
        events+=tick.events.length;
        assert.deepEqual(tick.state,rows[i]);
      }
      for(let i=179;i>=0;i--) assert.deepEqual(clock.seek(frameUs(t,i)).state,rows[i]);
    }
    assert.equal(events,1);
  }
  writeFileSync(join(root,'frames.csv'),csv.join('\n')+'\n');
});
