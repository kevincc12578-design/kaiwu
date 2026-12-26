import {chromium} from 'playwright-core';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {sha256Hex} from '../../../packages/core-contracts/src/index.ts';
import {layoutText,textRef,objectRef} from '../../../packages/graphic-engine/src/scene.ts';
import {samples,initial} from '../C03/samples.mjs';
import {openGraphic,packGraphic,inspectGraphic} from '../../../packages/graphic-engine/src/archive.ts';
import {readZip,storeZip} from '../../../packages/graphic-engine/src/archive-zip.ts';

const out=mkdtempSync(join(tmpdir(),'C07-'));
console.log(out);
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:join(out,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  esbuild:{jsx:'automatic'},
  resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},
  build:{outDir:out,lib:{entry:resolve('tests/v37/C07/mount.tsx'),formats:['iife'],name:'Replay',fileName:()=> 'app.js',cssFileName:'app'}}});
const check=(...args)=>execFileSync('python',['tests/v37/C07/check.py',out,...args],{encoding:'utf8'});
check('generate');
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const {docs:{Project:project},scope}=read('tests/v37/R01/cases.json');
const eu=read('apps/workbench/templates/v34/v34-defined-aurora/contract.json');
const {hash,label,license,bytes,font}=samples[0];
scope.grants.License.push(license);
const file={hash,label,license,data:bytes.toString('base64')};
const access={scope:{...scope,eu,authorize:(kind,id)=>scope.grants[kind]?.includes(id) ?? false},fonts:[font]};
function seed(caseName) {
  const p=structuredClone(project);
  const [group,leaf]=p.layers;
  const image=readFileSync(join(out,caseName+'.png'));
  const sha256=sha256Hex(image);
  Object.assign(p.assets[0],{bytes:image.length,sha256});
  const bitmap={kind:'bitmap',version:1,assetId:'still',sha256,width:200,height:200,
    pixelWidth:200,pixelHeight:200,crop:{x:0,y:0,width:200,height:200}};
  const path={kind:'path',version:1,shape:'rect',width:300,height:90,
    fill:'#1558a3',stroke:'#123763',strokeWidth:4};
  const text=layoutText({...initial,width:360,height:70,text:caseName==='normal'?'新品发布':'新品发布会'},font);
  group.matrix=[1,0,0,1,0,0];
  Object.assign(leaf,{locked:true,payloadRef:objectRef(bitmap),matrix:[1,0,0,1,30,60]});
  const base={...leaf,assetIds:[],businessRefs:[],locked:false};
  p.layers.push({...base,id:'shape',kind:'path',order:2,payloadRef:objectRef(path),matrix:[1,0,0,1,270,150]},
    {...base,id:'title',kind:'text',order:3,payloadRef:textRef(text),matrix:[1,0,0,1,270,35]});
  p.unresolved=['event.date'];
  Object.assign(p.boards[0],{width:640,height:320,layerIds:p.layers.map(l=>l.id)});
  return {doc:{project:p,ruleDomain:'graphic',bindings:[{id:'event.date',objectId:'event',euId:leaf.euId}]},
    extension:{version:1,notes:['修改日期','保留标志']},image:image.toString('base64'),
    payloads:[[objectRef(bitmap),bitmap],[objectRef(path),path],[textRef(text),text]]};
}
function negatives(bytes) {
  const input=openGraphic(bytes,access);
  const hint=inspectGraphic(bytes);
  assert.deepEqual(hint.fontHashes,[hash]);
  assert.deepEqual(Buffer.from(packGraphic(input,access)),bytes);
  const bad=Buffer.from(bytes);
  bad[bad.length-9]^=1;
  assert.throws(()=>openGraphic(bad,access),/RECHECK_REQUIRED/);
  const files=readZip(Buffer.from(bytes));
  const removed=new Map(files);
  removed.delete('assets/'+input.doc.project.assets[0].sha256);
  assert.throws(()=>openGraphic(storeZip(removed),access),/请补齐.*assets/);
  const duplicate=Buffer.from(bytes);
  const first=duplicate.indexOf('payloads/');
  const second=duplicate.indexOf('payloads/',first+1);
  duplicate.copy(duplicate,second,first,first+9+64);
  assert.throws(()=>openGraphic(duplicate,access),/DUPLICATE_PATH/);
  files.get('business/extension.json')[2]^=1;
  assert.throws(()=>openGraphic(storeZip(files),access),/RECHECK_REQUIRED/);
  const other=packGraphic({...input,extension:{}},access);
  assert.throws(()=>openGraphic(other,{...access,expectedSha256:hint.sha256}),/RECHECK_REQUIRED/);
  for(const path of ['../','C:/','CON','ASs']) {
    const tamper=Buffer.from(bytes);
    tamper.write(path,tamper.indexOf('assets/'));
    assert.throws(()=>openGraphic(tamper,access),/INVALID_ARCHIVE_PATH/);
  }
  assert.throws(()=>openGraphic(bytes,{...access,scope:{...access.scope,authorize:()=>false}}),/DENIED/);
  assert.throws(()=>openGraphic(bytes,{...access,scope:{...access.scope,authorize:(k,id)=>id!==license}}),/DENIED/);
  assert.throws(()=>openGraphic(bytes,{...access,scope:{...access.scope,revision:8}}),/STALE_BASE/);
  assert.throws(()=>openGraphic(bytes,{...access,fonts:[]}),/字体/);
  assert.throws(()=>packGraphic({...input,assets:new Map(),payloads:new Map()},access),/素材.*图层/);
  assert.throws(()=>packGraphic({...input,extension:{bad:NaN}},access),/INVALID_JSON/);
}
const errors=[];
const moved=join(out,'moved','source.zip');
async function launch() {
  return chromium.launch({channel:'chrome',args:['--disable-background-networking']});
}
async function mount(browser,initial) {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>{errors.push(String(e));console.error(e)});
  await page.context().setOffline(true);
  await page.setContent('<!DOCTYPE html><meta charset="UTF-8"><div id="root"></div>');
  await page.addStyleTag({path:join(out,'app.css')});
  await page.addScriptTag({path:join(out,'app.js')});
  await page.evaluate(data=>window.mount(data),{scope,eu,file,seed:initial});
  return page;
}
async function save(page,name,path) {
  const event=page.waitForEvent('download');
  await page.getByRole('button',{name,exact:true}).click();
  try { await (await event).saveAs(join(out,path)); }
  catch(e) {console.error(await page.locator('span[role=status]').first().textContent()); throw e;}
}
let browser=await launch();
try {
  const page=await mount(browser,seed('normal'));
  await page.evaluate(()=>window.deny=true);
  await page.getByText('工程另存为').click();
  await page.getByText(/DENIED/).waitFor();
  await page.evaluate(()=>window.deny=false);
  await save(page,'工程另存为','first.zip');
} finally {await browser.close();}
mkdirSync(join(out,'moved'));
renameSync(join(out,'first.zip'),moved);
negatives(readFileSync(moved));
browser=await launch();
try {
  for (const name of ['normal','blur','wrong']) {
    const page=await mount(browser,name==='normal'?undefined:seed(name));
    if(name==='normal') {
      await page.locator('input[type=file]').setInputFiles(moved);
      await page.locator('[data-row=title]').click();
      const input=page.getByLabel('文字内容');
      assert.equal(await input.inputValue(),'新品发布');
      await input.fill('新品发布会');
      await page.getByText('导出 PNG').click();
      await page.getByText(/STALE_CANVAS/).waitFor();
      await page.getByRole('button',{name:'保存文字'}).click();
      await page.getByText('修订 8',{exact:false}).waitFor();
      await save(page,'工程另存为','edited.zip');
      const edited=openGraphic(readFileSync(join(out,'edited.zip')),{...access,scope:{...access.scope,revision:8}});
      assert.deepEqual(edited.doc.project.layers[1],seed('normal').doc.project.layers[1]);
    }
    for(const ext of ['svg','png','jpg']) await save(page,'导出 '+ext.toUpperCase(),name+'-out.'+ext);
    if(name==='normal') {
      await page.locator('svg image').first().evaluate(el=>el.setAttribute('href','https://example.invalid/leak'));
      await page.getByText('导出 SVG').click();
      await page.getByText(/ASSET_MISMATCH/).waitFor();
    }
    await page.close();
    const viewer=await browser.newPage({viewport:{width:640,height:320}});
    await viewer.context().setOffline(true);
    await viewer.goto(pathToFileURL(join(out,name+'-out.svg')).href);
    await viewer.screenshot({path:join(out,name+'-render.png')});
    await viewer.close();
  }
  assert.deepEqual(errors,[]);
  const results={browser:browser.version(),...JSON.parse(check())};
  writeFileSync(join(out,'result.json'),JSON.stringify(results,null,2));
  console.log('PASS: offline reopen, edit, archive guards, 9 independent file checks');
} finally { await browser.close(); }
