import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutText, readTextFont, reopenText, requireTextFont, textRef, scene, edit} from '../../../packages/graphic-engine/src/scene.ts';
import {samples, initial, title} from './samples.mjs';
import fixture from '../R01/cases.json' with {type:'json'};

const [cn,en] = samples.map(s=>s.font);
const layout = (text,style={})=>layoutText({...initial,text,...style},cn);
const saved = layout(title);
test('mixed long title replays with offsets, no data lost',()=>{
  const ref = textRef(saved);
  const reopened = reopenText(JSON.parse(JSON.stringify(saved)),ref,[cn]);
  assert.deepEqual(reopened,saved);
  assert.ok(saved.lines.length>3);
  assert.ok(saved.issues.some(i=>i.code==='WORD_SPLIT'));
  assert.ok(saved.lines.every(l=>l.width<=initial.width));
  assert.equal(saved.lines.map(l=>title.slice(l.start,l.end)).join(''),title.replace('\n',''));
  assert.deepEqual(layout('测量KW-36',{width:130}).lines.map(l=>l.start),[0,2]);
});
test('empty, CRLF, repeated line breaks and UTF-16 graphemes',()=>{
  assert.deepEqual(layout('\r\n测\n\n').lines.map(l=>[l.start,l.end]),[[0,0],[2,3],[4,4],[5,5]]);
  assert.equal(layout('').lines.length,1);
  const v = layout('e\u0301👩‍💻中',{width:20});
  assert.deepEqual(v.lines.map(l=>l.start),[0,2,7]);
  assert.ok(v.issues.some(i=>i.code==='UNSUPPORTED_CLUSTER'));
  assert.ok(v.issues.some(i=>i.code==='CLIPPED'));
});
test('font coverage and suspicious punctuation',()=>{
  const v = layoutText({...initial,text:'中A',fontHash:en.pin.sha256},en);
  assert.deepEqual(v.lines[0].glyphs.map(g=>!!g.id),[false,true]);
  assert.ok(v.issues.some(i=>i.code==='MISSING_GLYPH' && i.start===0));
  assert.ok(layout('字，',{width:36}).issues.some(i=>i.code==='PUNCTUATION'));
});
test('alignment, baseline, tracking and explicit clipping',()=>{
  const v = layout('中国\n人',{align:'right',width:200,tracking:4,height:60});
  assert.equal(v.lines[0].glyphs[0].x,124);
  assert.equal(v.lines[1].baseline-v.lines[0].baseline,initial.lineHeight);
  assert.ok(v.issues.some(i=>i.code==='CLIPPED' && i.start===3));
});
test('fail closed on invalid geometry, malformed text and font drift',()=>{
  for(const patch of [{width:NaN},{height:0},{tracking:Infinity},{size:-1},{align:'vertical'},{extra:1}])
    assert.throws(()=>layout('中',patch),/INVALID_TEXT/);
  assert.throws(()=>layout('\ud800'),/INVALID_TEXT/);
  assert.throws(()=>requireTextFont(cn),/FONT_NOT_LOADED/);
  assert.throws(()=>readTextFont(samples[0].bytes,'fake','local',samples[1].hash),/FONT_HASH/);
  assert.throws(()=>reopenText(saved,textRef(saved),[en]),/MISSING_FONT/);
  const altered = structuredClone(saved);
  altered.lines[0].glyphs[0].x++;
  assert.throws(()=>reopenText(altered,textRef(altered),[cn]),/RECHECK_REQUIRED/);
  assert.throws(()=>reopenText(saved,textRef(saved),[{...cn,pin:{...cn.pin,licenseRef:'other'}}]),/RECHECK_REQUIRED/);
});
test('scene checks target kind and inherited lock, preserves unrelated properties',()=>{
  const project=structuredClone(fixture.docs.Project);
  const tree=()=>scene({project},'main',()=>undefined);
  const op={type:'text',id:'leaf',payload:saved};
  assert.throws(()=>edit(tree(),op),/INVALID_TEXT_TARGET/);
  project.layers[1].kind='text';
  project.layers[0].locked=true;
  assert.throws(()=>edit(tree(),op),/LOCKED_TARGET/);
  project.layers[0].locked=false;
  const result=edit(tree(),op);
  const expected=structuredClone(project);
  expected.layers[1].payloadRef=textRef(saved);
  assert.deepEqual(result.project,expected);
});
