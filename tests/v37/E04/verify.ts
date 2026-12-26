import assert from 'node:assert/strict';
import test from 'node:test';
import { changeVariants, inspectVariants } from '../../../packages/graphic-engine/src/variants';
import { sample } from './sample';

test('母稿联动保留每版裁切及字样式', () => {
  const s = sample();
  const next = changeVariants(s,{type:'write',id:'wide',value:'12.25'},inspectVariants(s).stamp);
  assert.deepEqual(inspectVariants({...s,...next}).rows.map(r=>r.value),Array(3).fill('12.25'));
  assert.deepEqual(next.doc.project.layers.filter(l=>l.kind==='bitmap'),s.doc.project.layers.filter(l=>l.kind==='bitmap'));
});
import type {VariantState,VariantAction,VariantChange} from '../../../packages/graphic-engine/src/variants';

function run(s:VariantState,a:VariantAction) {
  return changeVariants(s,a,inspectVariants(s).stamp);
}
function accept(s:VariantState,{doc,links,texts}:VariantChange):VariantState {
  const next=structuredClone({doc,links,texts});
  next.doc.project.identity.revision++;
  return {...next,fonts:s.fonts};
}
const write={type:'write',id:'wide',value:'12.25'} as const;
test('取消、重开、独改、确认覆盖及撤销恢复原内容与绑定状态',()=>{
  const s=sample();
  assert.throws(()=>run(s,{...write,id:'square'}),/DETACH_FIRST/);
  const detached=accept(s,run(s,{type:'detach',id:'square'}));
  const local=accept(detached,run(detached,{...write,id:'square',value:'01.01'}));
  const updated=accept(local,run(local,write));
  const view=inspectVariants(updated);
  assert.deepEqual(view.rows.map(r=>r.value),['12.25','01.01','12.25']);
  assert.deepEqual(view.rows.map(r=>r.payload.source.size),[44,40,38]);
  const action={type:'restore',id:'square',before:'01.01',after:'12.25'} as const;
  assert.throws(()=>run(updated,{...action,before:'12.18'}),/STALE_PREVIEW/);
  const change=run(updated,action);
  const restored=accept(updated,change);
  assert.equal(inspectVariants(restored).rows[1]!.value,'12.25');
  const undo=change.undo(restored);
  assert.deepEqual(undo.links,updated.links);
  assert.deepEqual(undo.doc.project.layers,updated.doc.project.layers);
  restored.doc.project.identity.revision++;
  assert.throws(()=>change.undo(restored),/STALE_BASE/);
});
test('跨项目、重复绑定、锁、越界、缺字与单版溢出均拒绝整批',()=>{
  const s=sample();
  const before=JSON.stringify(s);
  for(const [mutate,error] of [
    [(v:VariantState)=>v.links.projectId='other',/INVALID_LINKS/],
    [(v:VariantState)=>v.links.copies[1]!.id='wide',/INVALID_TARGET/],
    [(v:VariantState)=>v.doc.project.layers.at(-1)!.locked=true,/LOCKED_TARGET/],
    [(v:VariantState)=>v.doc.project.layers.at(-1)!.matrix[4]=-2,/OUTSIDE_SAFE_AREA/],
  ] as const) {
    const v=sample();
    mutate(v);
    const base=JSON.stringify(v);
    assert.throws(()=>run(v,write),error);
    assert.equal(JSON.stringify(v),base);
  }
  assert.throws(()=>run(s,{...write,value:'日期'}),/MISSING_GLYPH/);
  assert.throws(()=>run(s,{...write,value:'123456789012'}),/CLIPPED tall/);
  assert.equal(JSON.stringify(s),before);
});
test('并发改动阻止旧预览，已绑定外改需显式解决，撤销不丢局部裁切',()=>{
  const s=sample();
  const stamp=inspectVariants(s).stamp;
  const updated=run(s,write);
  const layer=s.doc.project.layers.at(-1)!;
  layer.payloadRef=updated.doc.project.layers.at(-1)!.payloadRef;
  const drift={...s,texts:updated.texts};
  assert.throws(()=>changeVariants(drift,write,stamp),/STALE_BASE/);
  assert.throws(()=>run(drift,write),/LINK_CONFLICT tall/);
  const change=run(drift,{type:'restore',id:'tall',before:'12.25',after:'12.18'});
  const accepted=accept(drift,change);
  accepted.doc.project.layers[0]!.matrix[4]++;
  assert.throws(()=>change.undo(accepted),/STALE_BASE/);
});
