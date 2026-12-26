import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { samples } from '../C03/samples.mjs';
import { trusted } from '../MX03/fixture.mjs';
import { checkPoster, lettering } from '../../../apps/workbench/src/v37/motion/poster.ts';
import { frames, reopen } from '../../../apps/workbench/src/v37/motion/edit.ts';

const letters=lettering(samples[0].font);
function load(name,revision) {
  return reopen(readFileSync('docs/v37/evidence/MX04/'+name+'.json','utf8'),{
    ...trusted,revision,authorize:(purpose,id)=>trusted.grants[purpose]?.includes(id) ?? false});
}

test('reopen both revisions and check accent against every sampled frame',()=>{
  for(const [name,revision,start] of [['late-source',7,104],['source',8,96]]) {
    const snapshot=load(name,revision);
    const t=checkPoster(snapshot,letters);
    const sample=frames(snapshot);
    const at=property=>t.tracks.findIndex(tr=>tr.property===property);
    for(let i=0;i<240;i++) {
      const values=sample(i);
      assert.equal(values[at('accent')].value,Number(i>=start && i<147));
      assert.equal(values[at('caption')].value,i>=12 && i<75?0:i>=96 && i<153?1:i>=168 && i<234?2:-1);
    }
    assert.throws(()=>sample(240),/INVALID_FRAME/);
  }
});
test('reject a changed brand and a displaced audio marker',()=>{
  const s=structuredClone(load('source',8));
  const brand=s.doc.project.layers.find(l=>l.id==='brand');
  const original=brand.payloadRef;
  brand.payloadRef='0'.repeat(64);
  assert.throws(()=>checkPoster(s,letters),/POSTER_TEXT_MISMATCH/);
  brand.payloadRef=original;
  s.doc.project.timelines[0].markers[1].atUs+=240000;
  assert.throws(()=>checkPoster(s,letters),/POSTER_CUE_MISMATCH/);
});
test('reject unrelated or missing audio binding',()=>{
  const s=structuredClone(load('source',8));
  s.doc.project.layers.find(l=>l.id==='voice').assetIds=['still'];
  assert.throws(()=>checkPoster(s,letters),/POSTER_AUDIO_MISMATCH/);
});
