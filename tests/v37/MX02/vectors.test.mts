import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decode } from '../../../packages/core-contracts/src/v37/index.ts';
import { frameCount, frameUs, playback, sourceIndex } from '../../../apps/workbench/src/v37/motion/clock.ts';
import { sampler } from '../../../apps/workbench/src/v37/motion/sample.ts';

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const scope = { projectId:'mx02', revision:1, authorize:() => false,
  eu:read('apps/workbench/templates/v34/v34-defined-aurora/contract.json') };
const input = read('tests/v37/MX02/fixture.json');
const root = join(process.env.ORCA_CHAT_SCRATCH_DIR!, 'mx02');
function open(f = structuredClone(input)) {
  const t = decode('Timeline', JSON.stringify(f.timeline), scope);
  return { t, sample:sampler(t, f.springs) };
}

test('same negative vectors as Rust', () => {
  for (const [path,value,code] of input.rejects) {
    const f = structuredClone(input);
    const keys = path.slice(1).split('/');
    const last = keys.pop();
    keys.reduce((obj:any,key:string) => obj[key], f)[last] = value;
    assert.throws(() => open(f), new RegExp(code), path);
  }
});

test('R01 disk reopen, full Rust parity, continuous and 20 round trips per grid', async () => {
  const rust = read(join(root,'rust.json'));
  const table = ['num,den,n,us,opacity,caption,x,velocity,checkpointUs,y,rotation,maxDelta'];
  for (const [i,fps] of [{num:30,den:1},{num:30000,den:1001}].entries()) {
    const file = join(root,'saved.json');
    writeFileSync(file,JSON.stringify({timeline:{...input.timeline,fps},springs:input.springs}));
    const {t,sample} = open(read(file));
    const audio = {currentTime:0, pause(){}, async play(){}, seeking:false, ended:false};
    const player = playback(t,{audio},open(read(file)).sample);
    await player.resume();
    let count = 0;
    for (let n=0; n<frameCount(t); n++) {
      const us = frameUs(t,n);
      const state = sample(us);
      const [time, expected] = rust[i][n];
      assert.equal(us,time);
      assert.deepEqual(state,expected);
      audio.currentTime = us / 1e6;
      const tick = player.tick();
      assert.deepEqual(tick.state,state);
      count += tick.events.length;
      table.push([fps.num,fps.den,n,us,state[0]!.value,state[1]!.value,state[2]!.value,state[2]!.velocity,
        state[2]!.checkpointUs,state[3]!.value,state[4]!.value,Math.max(...state.map((s,k)=>Math.abs(s.value-expected[k].value)))].join(','));
    }
    assert.equal(count,1);
    for (let round=0; round<20; round++) {
      for (const us of [...input.jumps,...input.jumps.toReversed()]) {
        assert.deepEqual(player.seek(us),{us,state:sample(us),events:[]});
        assert.deepEqual(player.tick().events,[]);
      }
    }
    assert.equal(player.seek(t.durationUs).state,null);
    assert.throws(()=>sample(t.durationUs),/INVALID_TIME/);
  }
  writeFileSync(join(root,'frames.csv'),table.join('\n')+'\n');
});

test('audio is sole source, pause freezes, seek is silent, recrossing cannot replay cues', async () => {
  const {t,sample} = open();
  const audio = {currentTime:0, pause(){}, async play(){}, seeking:false, ended:false};
  const p = playback(t,{audio},sample);
  await p.resume();
  audio.currentTime = 1.6;
  assert.deepEqual(p.tick().events.map(m=>m.id),['date']);
  const frozen = p.pause();
  audio.currentTime = 2.5;
  assert.deepEqual(p.tick(),frozen);
  assert.deepEqual((await p.resume()).state,sample(2500000));
  audio.seeking = true;
  p.seek(100003);
  audio.currentTime = 4;
  assert.equal(p.tick().us,100003);
  audio.seeking = false;
  assert.deepEqual(p.tick(),{us:4000000,state:sample(4000000),events:[]});
  audio.currentTime = 6;
  assert.deepEqual(p.tick(),{us:6000000,state:null,events:[]});
  assert.throws(()=>p.seek(-1),/INVALID_TIME/);
  assert.throws(()=>playback(t,{nowMs:()=>0},sample),/CLOCK_MISMATCH/);
});

test('monotonic anchoring and variable source PTS', async () => {
  const {t,sample} = open();
  let ms = 500;
  const p = playback({...t,clock:'monotonic'},{nowMs:()=>ms},sample);
  await p.resume();
  ms += 100;
  assert.equal(p.pause().us,100000);
  ms += 900;
  assert.equal((await p.resume()).us,100000);
  p.seek(199999);
  ms += 1;
  assert.equal(p.tick().us,200999);
  const index = sourceIndex([3000,20001,80003,81000]);
  assert.deepEqual([0,3000,79000,80002,80003,90000].map(index),[-1,0,1,1,2,3]);
  assert.throws(()=>sourceIndex([1,1]),/INVALID_TIME/);
});

test('pending media start, abort, play rejection, skipped ranges and exclusive end', async () => {
  const {t,sample} = open();
  let abort!: () => void;
  let pauses = 0;
  const audio = {currentTime:0, seeking:false, ended:false, pause(){pauses++},
    play:()=>new Promise<void>((_, reject)=>{abort=()=>reject(Error('cancelled'))})};
  const p = playback(t,{audio},sample);
  const pending = p.resume();
  p.pause();
  abort();
  await pending;
  audio.currentTime = 2;
  assert.equal(p.tick().us,0);
  audio.play = async ()=>{throw Error('blocked')};
  await assert.rejects(p.resume(),/blocked/);
  audio.play = async ()=>{};
  await p.resume();
  assert.deepEqual(p.tick().events,[]);
  p.seek(t.durationUs);
  assert.equal(pauses,2);
  assert.equal(p.tick().state,null);
  p.seek(1599999);
  audio.play = async ()=>{audio.currentTime=1.61};
  await p.resume();
  assert.deepEqual(p.tick().events.map(m=>m.id),['date']);
  assert.deepEqual(p.tick().events,[]);
});

test('large products, empty timeline and cold checkpoint limit', () => {
  const max = Number.MAX_SAFE_INTEGER;
  const grid = {durationUs:max,fps:{num:max,den:max}};
  assert.equal(frameCount(grid),9007199255);
  assert.equal(frameUs(grid,9007199254),9007199254000000);
  assert.equal(frameCount({...grid,durationUs:0}),0);
  const f = structuredClone(input);
  Object.assign(f.timeline,grid);
  assert.throws(()=>open(f).sample(max-1),/CHECKPOINT_LIMIT/);
});

test('off-grid target splits a step, checkpoint is independent of partial renders', () => {
  const {sample} = open();
  assert.equal(sample(100003)[2]!.velocity,0);
  assert.equal(sample(100004)[2]!.velocity,180*100/1e6);
  assert.equal(sample(1600000)[1]!.value,1);
  assert.equal(sample(1660000)[0]!.value,0.5);
  assert.equal(sample(256001)[2]!.checkpointUs,256000);
  assert.throws(()=>sample(1.2),/INVALID_TIME/);
});

test('MXT04 date marker, displaced revision fails, corrected file reopens', () => {
  const rows = [];
  for (const offset of [240000,-80001,-80000,80000,80001,0]) {
    const f = structuredClone(input);
    for (const k of f.timeline.tracks[0]!.keys) k.t += offset;
    const path = join(root,'revision-'+offset+'.json');
    writeFileSync(path,JSON.stringify(f));
    const {t,sample} = open(read(path));
    const at = t.markers[0]!.atUs;
    const start = t.tracks[0]!.keys[0]!.t;
    assert.equal(sample(start)[0]!.value,0);
    assert.ok(sample(start+1)[0]!.value > 0);
    const delta = start-at;
    const verdict = Math.abs(delta)<=80000 ? 'PASS' : 'FAIL';
    assert.equal(verdict,[-80000,80000,0].includes(offset)?'PASS':'FAIL');
    rows.push({at,start,delta,verdict});
  }
  writeFileSync(join(root,'date.json'), JSON.stringify(rows,null,2)+'\n');
});
