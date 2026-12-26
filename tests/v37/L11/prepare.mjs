import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { candidate, stageParts, templateCopy } from '../../../apps/workbench/src/v37/character/bundle/index.ts';
import { performanceFor } from '../../../apps/workbench/src/v37/motion/rehearsal/performance.ts';

const root = process.env.L11;
const sha = b => createHash('sha256').update(b).digest('hex');
const read = name => readFileSync(join(root,name));
const original = JSON.parse(read('contracts/graphic.json'));
const { layers } = original.project;
const payloads = new Map(layers.map(({payloadRef:h}) => [h, JSON.parse(read('payloads/'+h+'.json'))]));
// E07's original date is unresolved. Only a separate synthetic project has
// the fixture decision. Keep the original as a mandatory rejection case.
const doc = structuredClone(original);
const identity = { ...original.project.identity, projectId:'l11-synthetic', inputRoot:sha(read('contracts/graphic.json')) };
doc.project.identity = identity;
doc.project.unresolved = [];
Object.assign(doc.project.findings[0],{kind:'confirmed',decisionRef:'test-1',value:'2027.03.18'});
const copy = templateCopy({doc,payloads}, 'wide');
const [brand,title,date] = [copy.text.split('\n')[0], '精密传动\n新品发布', '2027.03.18'];
const target = {identity,channel:'local-demo',recipient:'l11-isolated-test'};
const controller = new AbortController();
const wav = read('test.wav');
const still = readFileSync('docs/v37/evidence/L06/p01.png');
const lines = [title,date].map((value,i) => {
  const target = i ? 'event.date' : 'event.title';
  return {id:'confirmed.'+target, target, kind:'confirmed', decisionRef:'test-'+i, value, sourceIds:['test']};
});
// Local synthetic STAGE input, no server credentials or claim of a live approval.
const stage = await performanceFor({doc,view:{projectId:identity.projectId,baseRev:identity.revision,title,date}},{
  identity, lines, windows:[[0,900000],[1000000,2000000]], localDemo:true, ticket:'private-ticket',
  approvalRef:'private-test', expiresAt:Date.now()+60000, audio:{
    asset:{id:'stage.wav',sha256:sha(wav)},source:{id:'stage.voice',assetId:'stage.wav',track:'audio',spanUs:[0,2000000]},
    replayHex:wav.toString('hex'),replaySha256:sha(wav)
  }
},controller.signal);
const credits = parts => new Map(parts.map(({path,role},i) =>
  [path,{sourceRef:'fixture-'+role+i,licenseRef:'test-only-'+role+i}]));
function persist(name, output) {
  const dir=join(root,name);
  mkdirSync(dir);
  for (const [h,b] of output.store) {
    assert.equal(sha(b),h);
    assert(!Buffer.from(b).includes('private-'));
    writeFileSync(join(dir,h),b);
  }
  assert.equal(sha(output.manifest), output.manifestSha256);
  writeFileSync(join(dir,'manifest.json'),output.manifest);
  console.log(name,output.manifestSha256);
}

test('separate Xiaohe PSD handoff, E07 + STAGE replay and text-only speech fallback',async()=>{
  assert.equal(copy.text,[brand,title,date].join('\n'));
  const parts=['xiaohe.psd','master.svg','parts.json','rig.json','performance.json'].map(name=>({
    role:'source',path:'source/'+name,data:readFileSync('assets/v37/character/xiaohe/'+name)
  }));
  persist('source',await candidate(target,'source',parts[0].path,{identity,parts},credits(parts)));
  await assert.rejects(candidate(target,'static','index.html',{identity,parts},credits(parts)),/DENIED/);
  for (const audio of [true,false]) {
    const input=await stageParts(stage,copy,still,audio);
    const output=await candidate(target,'static','index.html',input,credits(input.parts));
    persist(audio?'runtime':'silent',output);
    assert.equal(output.store.size,audio?5:4);
    await assert.rejects(candidate(target,'static','index.html',input,new Map()),/NEED_EVIDENCE/);
  }
});
test('stale project, invalid payload, denial, no resurrection of STAGE ticket',async()=>{
  assert.throws(()=>templateCopy({doc:original,payloads},'wide'),/NEED_EVIDENCE/);
  assert.throws(()=>templateCopy({doc,payloads:new Map()},'wide'),/NEED_EVIDENCE/);
  await assert.rejects(stageParts(stage,{...copy,identity:{...identity,revision:8}},still,true),/STALE_BASE/);
  const muted={...stage,grant:{...stage.grant,voice:undefined}};
  await assert.rejects(stageParts(muted,copy,still,true),/DENIED/);
  assert.equal((await stageParts(muted,copy,still,false)).parts.length,4);
  controller.abort();
  await assert.rejects(stageParts(stage,copy,still,false),/DENIED/);
});
