import test from 'node:test';
import assert from 'node:assert/strict';
import {packGraphic,openGraphic} from '../../../packages/graphic-engine/src/archive.ts';
import {layoutTypography,defaultTypography,openTypography,proposeTypography} from '../../../packages/graphic-engine/src/typography.ts';
import {input,access,guard,seedSource} from './fixture.mjs';

const opts=defaultTypography();
const layout=(text,mode='strict',style={})=>layoutTypography({...seedSource,text,width:110,...style},access.fonts[0],{...opts,mode});
const {base}=openTypography(input,'title',access);
const propose=(doc=input,b=base,g=guard,a=access)=>proposeTypography(doc,b,seedSource,opts,a,g);

test('C03 red case and corrected Chinese line boundaries',()=>{
  const text='甲乙丙，丁（戊）';
  const v=layout(text);
  assert.ok(v.text.issues.some(i=>i.code==='PUNCTUATION'));
  assert.deepEqual(v.rows.map(l=>text.slice(l.start,l.end)),['甲乙','丙，丁','（戊）']);
  assert.deepEqual(v.issues,[]);
  for (const text of ['甲乙（丙丁','甲乙丙！丁','甲乙《丙》','甲乙丙。”']) {
    const rows=layout(text).rows.map(r=>text.slice(r.start,r.end));
    assert.equal(rows.join(''),text);
    assert.ok(rows.every(r=>!/[（《]$|^[！”。]/u.test(r)));
  }
  assert.ok(layout('甲\r\n，乙').issues.some(i=>i.code==='PUNCTUATION'));
});
test('vertical order, model split, missing glyph, clusters, clipping and path errors',()=>{
  const v=layout('甲乙丙，丁（戊）','vertical',{width:210,height:110});
  assert.deepEqual(v.issues,[]);
  assert.ok(v.rows[0].glyphs[0].x>v.rows[1].glyphs[0].x);
  assert.ok(v.rows[0].glyphs[1].y>v.rows[0].glyphs[0].y);
  assert.ok(layout('KW-2026-123456789','vertical',{height:90}).issues.some(i=>i.code==='WORD_SPLIT'));
  assert.ok(layout('甲乙丙丁','path').issues.some(i=>i.code==='CLIPPED'));
  assert.ok(layout('甲\n乙','path').issues.some(i=>i.code==='PATH_NEWLINE'));
  assert.ok(layout('👩‍💻甲').issues.some(i=>i.code==='UNSUPPORTED_CLUSTER' && i.end===5));
  const font=access.fonts[1];
  assert.ok(layoutTypography({...seedSource,fontHash:font.pin.sha256},font,opts).issues.some(i=>i.code==='MISSING_GLYPH'));
  for (const option of [{mode:'path',curve:Array(8).fill(.2)},{curve:Array(8).fill(NaN)},
    {effects:{...opts.effects,from:'url(x)'}},{effects:{...opts.effects,blend:'copy'}},{extra:true}])
    assert.throws(()=>layoutTypography(seedSource,access.fonts[0],{...opts,...option}),/INVALID_/);
});
test('ZIP roundtrip, immutable payloads, repeat edit and tamper detection',()=>{
  const candidate=propose();
  const bytes=packGraphic(candidate,access);
  const restored=openGraphic(bytes,access);
  const reopened=openTypography(restored,'title',access);
  assert.deepEqual(reopened.layout.options,opts);
  assert.deepEqual(restored.extension.notes,['原有批注']);
  const changed=proposeTypography(restored,reopened.base,{...seedSource,text:'改字'},opts,access,guard);
  assert.equal(openTypography(changed,'title',access).layout.text.source.text,'改字');
  assert.equal(openTypography(restored,'title',access).layout.text.source.text,seedSource.text);
  assert.deepEqual(input.extension,{notes:['原有批注']});
  assert.deepEqual(packGraphic(restored,access),bytes);
  restored.extension.typography[0].data.rows[0].glyphs[0].x++;
  assert.throws(()=>openTypography(restored,'title',access),/RECHECK_REQUIRED/);
  assert.throws(()=>openTypography(candidate,'title',{...access,fonts:[]}),/MISSING_FONT/);
});
test('stale identity or style, locked ancestor, missing permissions and font grants',()=>{
  assert.throws(()=>propose(propose()),/STALE_BASE/);
  for (const change of [{projectId:'foreign'},{revision:0},{textRef:'bad'}])
    assert.throws(()=>propose(input,{...base,...change}),/STALE_BASE/);
  const locked=structuredClone(input);
  locked.doc.project.layers[0].locked=true;
  assert.throws(()=>propose(locked),/LOCKED_TARGET/);
  assert.throws(()=>propose(input,base,{...guard,protectedIds:new Set(['group'])}),/LOCKED_TARGET/);
  assert.throws(()=>propose(input,base,{...guard,canEdit:()=>false}),/DENIED/);
  for (const scope of [{authorize:()=>false},{projectId:'other'}])
    assert.throws(()=>propose(input,base,guard,{...access,scope:{...access.scope,...scope}}),/DENIED/);
  assert.throws(()=>propose(input,base,guard,{...access,scope:{...access.scope,revision:0}}),/STALE_BASE/);
});
