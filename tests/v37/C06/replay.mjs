import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readFileSync,writeFileSync } from 'node:fs';
import { join,resolve } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { hashCanonical,v37 } from '../../../packages/core-contracts/src/index.ts';
import { evidenceRows,reviewRequest } from '../../../apps/workbench/src/v37/studio/evidence.ts';

const out=process.env.TEMP;
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const {results}=read(process.env.B04_CASE);
const manifest=read('tests/fixtures/media/manifest.json');
assert.equal(manifest.permissionRef,'A06-local-synthetic');
const media={};
for (const a of results[0].input.catalog.assets) {
  assert(manifest.cases.some(c=>c.split==='development' && c.files.some(f=>f.file===a.id && f.sha256===a.sha256)));
  const bytes=readFileSync(join('tests/fixtures/media/cohort',a.id));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),a.sha256);
  media[a.sha256]='data:'+a.mime+';base64,'+bytes.toString('base64');
}
function setup(name='V03') {
  const {brief,input:{request,catalog}}=results.find(r=>r.case.name===name);
  const project=read('tests/v37/R01/cases.json').docs.Project;
  const eu=read('apps/workbench/templates/v34/v34-defined-aurora/contract.json');
  const {projectId,revision}=catalog.identity;
  eu.projectId=projectId;
  const grants={Origin:['local'],Permission:['local'],License:['local'],Decision:['review-8'],
    Evidence:catalog.receipts.map(r=>r.id),KnowledgePin:[hashCanonical([projectId,catalog.pin])],
    KnowledgeUse:[hashCanonical([projectId,catalog.pin.uses[0]])]};
  const scope={projectId,revision,eu,authorize:(p,id)=>grants[p]?.includes(id)??false};
  const {pinHash,sources,findings,unresolved}=brief;
  Object.assign(project,{identity:catalog.identity,assets:catalog.assets,pinHash,sources,findings,unresolved});
  const leaf=project.layers[1];
  project.layers=brief.suggestions.map(({id},i)=>({...leaf,id,parentId:null,assetIds:[],
    boardId:project.boards[i].id,matrix:[1,0,0,1,20,20],businessRefs:findings.filter(f=>f.target===id).map(f=>f.id)}));
  project.boards.forEach((b,i)=>{b.layerIds=[project.layers[i].id];b.height=640});
  project.timelines[0].tracks=[];
  const bindings=brief.suggestions.map(({id,objectId})=>({id,objectId,euId:leaf.euId}));
  const original=JSON.stringify(request);
  const doc=v37.reopenGraphicBrief(JSON.stringify({project,bindings,ruleDomain:'graphic'}),original,catalog,bindings,scope);
  return {initial:{doc,decisions:[],values:Object.fromEntries(catalog.fields.map(f=>[f.id,f.current]))},
    host:{catalog,scope,original,grants,decisions:[],canReview:()=>true}};
}
const {initial,host}=setup();
const {doc}=initial;
const rows=evidenceRows(doc,host);
assert.equal(rows.filter(r=>r.conflict).length,2);
assert.deepEqual(rows[0].sources.map(s=>s.label),['画面','原声','语音']);
assert.equal(rows[1].sources[1].content.spanUs[0],3823537);
for (const name of ['negation','only-unknown-correction']) {
  const s=setup(name);
  assert.throws(()=>reviewRequest(s.initial.doc,s.host,'event.date','confirm'),/NEED_EVIDENCE/);
}
const unknown=setup('unknown');
assert.equal(reviewRequest(unknown.initial.doc,unknown.host,'event.date','confirm').candidate,'05.26');
const stale=structuredClone(doc);
stale.project.identity.revision++;
assert.throws(()=>reviewRequest(stale,host,'event.date','reject'),/STALE_BASE/);
assert.throws(()=>reviewRequest(doc,{...host,canReview:()=>false},'event.date','confirm'),/DENIED/);
const decision={...reviewRequest(doc,host,'event.date','confirm'),revision:8,decisionRef:'review-8'};
assert.throws(()=>evidenceRows(stale,{...host,decisions:[{...decision,candidate:'05.29'}]}),/RECHECK_REQUIRED/);
console.log('Domain checks passed');

const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:join(out,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},
  build:{outDir:out,emptyOutDir:false,lib:{entry:resolve('tests/v37/C06/mount.tsx'),formats:['iife'],name:'Replay',fileName:()=> 'app.js',cssFileName:'app'}}});
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
try {
  const page=await browser.newPage({viewport:{width:1440,height:940}});
  page.setDefaultTimeout(3500);
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(e)});
  await page.route('**/*',route=>route.request().url()==='https://c06.invalid/' ?
    route.fulfill({contentType:'text/html',body:'<!DOCTYPE html><meta charset="UTF-8"><div id="root"></div><video width="220" muted></video>'}) : route.abort());
  async function mount(state=initial,h=host) {
    await page.goto('https://c06.invalid/');
    await page.addStyleTag({path:join(out,'app.css')});
    await page.addScriptTag({path:join(out,'app.js')});
    await page.evaluate(data=>window.mount(data),JSON.parse(JSON.stringify({initial:state,host:h,media})));
    await page.getByTestId('kw37-board').waitFor();
  }
  const panel=page.getByRole('region',{name:'制作证据'});
  const btn=name=>panel.getByRole('button',{name}).click();
  const state=()=>page.evaluate(()=>({calls:window.calls,snapshot:window.snapshot,locations:window.locations,selection:window.selection}));
  async function seek(name,id) {
    await btn(name);
    const d=(await state()).locations.at(-1);
    assert.equal(d.source.id,id);
    const expected=doc.project.sources.find(s=>s.id===id);
    assert.deepEqual(d.source,expected);
    await page.waitForFunction(t=>{
      const v=document.querySelector('video');
      return v.readyState>=2 && !v.seeking && Math.abs(v.currentTime-t)<0.001;
    },expected.spanUs[0]/1e6);
  }
  await mount();
  await page.getByTestId('kw37-timeline').locator('summary').click();
  await page.getByText('宿主属性').waitFor();
  await seek(/原声/,'sound');
  await seek(/^画面/,'screen');
  await seek(/建议把日期/,'date');
  await btn(/旧值/);
  assert.equal((await state()).locations.at(-1).value,'05.25');
  await btn(/图层/);
  await page.waitForFunction(()=>window.selection[1][0]==='event.date');
  assert.deepEqual((await state()).calls,[]);
  for (const width of [360,390,1024,1440,1920]) {
    await page.setViewportSize({width,height:940});
    if (width<1280 && !await panel.isVisible()) await page.getByRole('button',{name:'属性',exact:true}).click();
    await panel.waitFor();
    assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth && document.body.scrollWidth<=innerWidth));
  }
  await page.screenshot({path:join(out,'open.png')});
  await page.evaluate(()=>window.deny=true);
  await btn('确认采纳');
  await panel.getByRole('alert').waitFor();
  assert.deepEqual((await state()).snapshot,initial);
  await page.evaluate(()=>window.deny=false);
  await btn('确认采纳');
  await btn(/已确认/);
  const saved=await state();
  assert.deepEqual(saved.snapshot.values,{...initial.values,'event.date':'05.26'});
  assert.deepEqual(saved.snapshot.decisions,[decision]);
  assert.equal(saved.locations.at(-1).revision,8);
  writeFileSync(join(out,'confirmed.json'),JSON.stringify(saved.snapshot));
  await mount(read(join(out,'confirmed.json')));
  await btn(/已确认/);
  await seek(/原声/,'sound');
  await page.getByLabel('业务字段').selectOption('event.booth');
  await panel.getByText(/修订已变化/).waitFor();
  await btn(/图层/);
  await page.waitForFunction(()=>window.selection[0]==='second' && window.selection[1][0]==='event.booth');
  await page.evaluate(()=>window.focusEvidence({decisionRef:'review-8'}));
  await btn(/已确认/);
  await mount();
  await page.getByLabel('业务字段').selectOption('event.booth');
  await page.locator('[data-row="event.date"]').click();
  await panel.getByText(/画面上的日期/).waitFor();
  await page.evaluate(()=>window.focusEvidence({sourceId:'after'}));
  await seek(/改口/,'after');
  await btn('驳回');
  await btn(/已驳回/);
  const rejected=await state();
  assert.deepEqual(rejected.snapshot.values,initial.values);
  await mount(rejected.snapshot);
  await page.getByLabel('业务字段').selectOption('event.booth');
  await btn(/已驳回/);
  await seek(/展位是/,'before');
  const undecided=setup('negation');
  await mount(undecided.initial,undecided.host);
  await panel.getByText(/未决，需补证/).waitFor();
  assert.equal(await panel.getByRole('button',{name:'确认采纳'}).count(),0);
  await mount();
  await page.evaluate(()=>window.delaySnapshot=true);
  await btn('确认采纳');
  await panel.getByText(/等候工程更新/).waitFor();
  assert.equal(await panel.getByRole('button',{name:'确认采纳'}).count(),0);
  assert.equal((await state()).calls.length,1);
  await mount(initial,{...host,grants:{...host.grants,Permission:[]}});
  await page.getByText(/缺少授权/).waitFor();
  assert.equal(await panel.count(),0);
  assert.deepEqual(errors,[]);
  console.log('Chrome replay passed',out);
} finally { await browser.close(); }
