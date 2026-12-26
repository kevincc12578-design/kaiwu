import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {packGraphic,openGraphic} from '../../../packages/graphic-engine/src/archive.ts';
import {proposeChannel} from '../../../packages/graphic-engine/src/constraints.ts';
import {openTypography,layoutTypography,proposeTypography} from '../../../packages/graphic-engine/src/typography.ts';
import {objectRef} from '../../../packages/graphic-engine/src/objects.ts';
import {master,access,guard,roles,headline,channels,landscape,tiny} from './fixture.mjs';

const run=(c,doc=master,g=guard,a=access)=>proposeChannel(doc,roles,c,a,g);
const layer=(doc,id)=>doc.doc.project.layers.find(l=>l.id===id);
const payload=(doc,id)=>doc.payloads.get(layer(doc,id).payloadRef);
const original=packGraphic(master,access);
const snapshot=JSON.parse(readFileSync('docs/v37/evidence/E03/channels.json','utf8'));
for (const [name,c] of Object.entries(channels)) test(name+' snapshot and ZIP reopen',()=>{
  const {input,...report}=run(c);
  assert.deepEqual(c,snapshot[name].channel);
  assert.deepEqual(JSON.parse(JSON.stringify(report)),snapshot[name].report);
  const bytes=packGraphic(input,access);
  const reopened=openGraphic(bytes,access);
  const {layout,font}=openTypography(reopened,'title',access);
  assert.equal(layout.text.source.text,headline);
  assert.deepEqual(reopened.extension.notes,master.extension.notes);
  assert.deepEqual(reopened.doc.project.boards[1],master.doc.project.boards[1]);
  assert.deepEqual(reopened.doc.project.identity,master.doc.project.identity);
  assert.deepEqual(packGraphic(master,access),original);
  if (c===tiny) {
    const red=layoutTypography({...layout.text.source,width:260,height:16,size:28,lineHeight:40},font,layout.options);
    assert.equal(red.issues.filter(i=>i.code==='CLIPPED').length,3);
    assert.equal(report.status,'UNSATISFIABLE');
    assert.equal(report.conflict.reason,'MIN_SIZE_VS_PROTECTED_SPACE');
    assert.equal(input,master);
    assert.deepEqual(bytes,original);
    return;
  }
  assert.equal(report.status,'PROPOSED');
  assert.equal(report.mode,c.width>c.height?'columns':'stack');
  assert.deepEqual(layout.issues,[]);
  assert.deepEqual(layout.options,openTypography(master,'title',access).layout.options);
  assert.ok(report.rows>1 && report.size>=c.minSize && report.size<=c.preferredSize);
  assert.equal(layout.text.source.size,report.size);
  assert.equal(layout.rows.map(r=>headline.slice(r.start,r.end)).join(''),headline);
  const {image,title,crop}=report;
  const [top,right,bottom,left]=c.safe;
  for (const [id,b] of [['leaf',image],['title',title]]) {
    assert.ok(b.x>=left && b.y>=top && b.x+b.width<=c.width-right && b.y+b.height<=c.height-bottom);
    assert.deepEqual(layer(reopened,id).matrix,[1,0,0,1,b.x,b.y]);
    const p=payload(reopened,id);
    assert.equal((p.source??p).width,b.width);
    assert.equal((p.source??p).height,b.height);
  }
  assert.ok(image.x+image.width+c.gap<=title.x || image.y+image.height+c.gap<=title.y);
  assert.deepEqual(payload(reopened,'leaf').crop,crop);
  assert.ok(crop.x<=720 && crop.x+crop.width>=720 && crop.y<=40 && crop.y+crop.height>=40);
  assert.deepEqual(reopened.assets,master.assets);
  assert.ok(reopened.payloads.has(layer(master,'leaf').payloadRef));
  assert.deepEqual(reopened.doc.project.boards[0].bleed,c.bleed);
  assert.equal(payload(reopened,'shape').width,c.width+c.bleed[1]+c.bleed[3]);
  assert.equal(layer(reopened,'shape').matrix[4]+c.bleed[3],0);
  assert.deepEqual(packGraphic(run(c).input,access),bytes);
});

test('scope, write permissions, locked ancestors and stale revisions fail closed',()=>{
  const scope=patch=>({...access,scope:{...access.scope,...patch}});
  for (const [a,code] of [[scope({projectId:'other'}),/DENIED/],[scope({revision:99}),/STALE_BASE/],
    [scope({authorize:()=>false}),/DENIED/]]) assert.throws(()=>run(landscape,master,guard,a),code);
  for (const change of [{canResize:()=>false},{canEdit:l=>l.id!=='leaf'}])
    assert.throws(()=>run(landscape,master,{...guard,...change}),/DENIED/);
  for (const id of ['group','leaf','title','shape']) {
    const doc=structuredClone(master);
    layer(doc,id).locked=true;
    assert.throws(()=>run(landscape,doc),/LOCKED_TARGET/);
    assert.throws(()=>run(landscape,master,{...guard,protectedIds:new Set([id])}),/LOCKED_TARGET/);
  }
  assert.deepEqual(packGraphic(master,access),original);
});

test('focus cannot reveal excluded pixels, malformed and altered inputs rejected',()=>{
  const doc=structuredClone(master);
  const bitmap=structuredClone(payload(doc,'leaf'));
  bitmap.crop.width=600;
  const ref=objectRef(bitmap);
  doc.payloads.set(ref,bitmap);
  layer(doc,'leaf').payloadRef=ref;
  assert.equal(run(landscape,doc).conflict.reason,'FOCUS_OUTSIDE_CROP');
  const centered=run({...landscape,focus:[.55,.5]},doc);
  assert.ok(centered.crop.x+centered.crop.width<=600);
  for (const bad of [{focus:[-1,0]},{minSize:NaN},{gap:-1},{safe:[1,2]},{bleed:[-1,0,0,0]}])
    assert.throws(()=>run({...landscape,...bad}),/INVALID_CHANNEL/);
  doc.assets.values().next().value[0]^=1;
  assert.throws(()=>run(landscape,doc),/ASSET_MISMATCH/);
});

test('fixed mark stays clear, translated parent retained, overflow blocked',()=>{
  const doc=structuredClone(master);
  const group=layer(doc,'group');
  group.matrix=[1,0,0,1,5,10];
  const mark={...layer(doc,'shape'),id:'mark',locked:true,order:4,matrix:[1,0,0,1,35,20]};
  doc.doc.project.layers.push(mark);
  doc.doc.project.boards[0].layerIds.push(mark.id);
  const out=run(landscape,doc);
  assert.equal(out.status,'PROPOSED');
  assert.deepEqual(layer(out.input,'mark'),mark);
  assert.deepEqual(layer(out.input,'group'),group);
  assert.ok(out.image.x>=500+landscape.gap && out.title.x>=500+landscape.gap);
  assert.equal(layer(out.input,'title').matrix[4]+5,out.title.x);
  assert.equal(run(channels.paper,doc).conflict.reason,'FIXED_UNIT_CHANGE');
  mark.matrix[4]--;
  assert.equal(run(landscape,doc).conflict.reason,'OUTSIDE_SAFE_AREA');
});

test('required mode, empty safe frame and forced downsizing',()=>{
  assert.equal(run({...landscape,mode:'stack'}).mode,'stack');
  assert.equal(run({...landscape,minImage:[860,160]}).mode,'stack');
  assert.equal(run({...landscape,safe:[0,0,540,0]}).conflict.reason,'EMPTY_SAFE_AREA');
  assert.ok(run(channels.square).size<landscape.preferredSize);
  assert.equal(run({...tiny,minImage:[300,240]}).conflict.reason,'PROTECTED_SPACE');
});

test('missing glyph is not a sizing failure and tampered extension cannot be adopted',()=>{
  const {layout,base}=openTypography(master,'title',access);
  const doc=proposeTypography(master,base,{...layout.text.source,fontHash:access.fonts[1].pin.sha256},
    layout.options,access,guard);
  const out=run(landscape,doc);
  assert.equal(out.input,doc);
  assert.equal(out.conflict.reason,'TEXT_ISSUES');
  assert.ok(out.conflict.attempts.every(a=>a.issues.includes('MISSING_GLYPH')));
  const corrupt=structuredClone(master);
  corrupt.extension.typography[0].data.rows[0].glyphs[0].x++;
  assert.throws(()=>run(landscape,corrupt),/RECHECK_REQUIRED/);
});
