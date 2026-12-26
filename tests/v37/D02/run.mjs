import {chromium} from 'playwright-core';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,writeFileSync,readFileSync,mkdirSync,renameSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {sha256Hex} from '../../../packages/core-contracts/src/index.ts';
import {samples} from '../C03/samples.mjs';
import {openGraphic} from '../../../packages/graphic-engine/src/archive.ts';
import {reopenText} from '../../../packages/graphic-engine/src/scene.ts';

const out=mkdtempSync(join(tmpdir(),'D02-'));
console.log(out);
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:join(out,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  esbuild:{jsx:'automatic'},
  resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},
  build:{outDir:out,lib:{entry:resolve('tests/v37/D02/mount.tsx'),formats:['iife'],name:'Replay',fileName:()=> 'app.js',cssFileName:'app'}}});
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const {docs:{Project:p},scope}=read('tests/v37/R01/cases.json');
const eu=read('apps/workbench/templates/v34/v34-defined-aurora/contract.json');

const {hash,label,license,bytes,font}=samples[0];
scope.grants.License.push(license);
scope.grants.Permission.push('fixture');
const file={hash,label,license,data:bytes.toString('base64')};
const base='docs/v37/evidence/D01/comparison/';
const original=readFileSync(base+'original.png');
const raw=readFileSync(base+'layers.json');
const manifest=Buffer.from(raw.toString().replace('"projectId": "p"','"projectId": "'+scope.projectId+'"'));
writeFileSync(join(out,'layers.json'),manifest);
const planes=['000.png','001.png'].map(name=>readFileSync(base+name).toString('base64'));
Object.assign(p.assets[0],{id:'source',bytes:original.length,sha256:sha256Hex(original),scope:['fixture']});
Object.assign(p,{sources:[],findings:[],boards:[],layers:[],timelines:[],unresolved:[]});
const doc={project:p,ruleDomain:'graphic',bindings:[]};
const svg='tests/v37/D02/sample.svg';
const sample=readFileSync(svg,'utf8');
const pins={svg:sha256Hex(readFileSync(svg)),d01:sha256Hex(manifest)};
const access=revision=>({scope:{...scope,revision,eu,authorize:(k,id)=>scope.grants[k]?.includes(id) ?? false},fonts:[font]});
const errors=[];
async function session(action){
  const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('request',r=>{if(/^https?:/.test(r.url())) errors.push(r.url());});
    await page.context().setOffline(true);
    await page.setContent('<!DOCTYPE html><meta charset="UTF-8"><div id="root"></div>');
    await page.addStyleTag({path:join(out,'app.css')});
    await page.addScriptTag({path:join(out,'app.js')});
    await page.evaluate(data=>window.mount(data),{scope,eu,file,doc,pins,source:original.toString('base64'),
      planes,manifest:manifest.toString('base64'),originalManifest:raw.toString('base64')});
    try {await action(page);} catch(e){console.error(await page.locator('body').innerText(),errors); throw e;}
  }finally{await browser.close();}
}
async function save(page,name,button='工程另存为'){
  const event=page.waitForEvent('download');
  await page.getByText(button,{exact:true}).click();
  await (await event).saveAs(join(out,name));
}
const path=join(out,'moved','source.zip');
let id;
await session(async page=>{
  const cases=[sample,readFileSync('tests/v37/D02/remote.svg','utf8'),
    ...['<script/>','<g onload="1"/>','<defs><use href="//example.invalid"/></defs>',
      '<rect fill="u&#114;l(http://example.invalid)"/>','<image href="data:image/svg+xml;base64,AAA="/>',
      '<foreignObject/>','<style>@import "x";</style>'].map(s=>sample.replace('</svg>',s+'</svg>')),
    '<!DOCTYPE svg>'+sample,sample.replace('scale(1.25)','scale(0)'),
    sample.replace('iVBOR','AVBOR'),sample.replace('</svg>','')];
  assert.deepEqual(await page.evaluate(c=>window.probe(c),cases),['accepted',...Array(9).fill('UNSAFE_SVG'),
    'INVALID_TRANSFORM','INVALID_IMAGE','INVALID_SVG','DENIED','DENIED','STALE_BASE','DENIED','DENIED',
    'MISSING_FONT','ASSET_MISMATCH','RECONCILE','STALE_BASE','ASSET_MISMATCH','DENIED']);
  console.log('24 probes including original immutability');
  const input=page.locator('input[multiple]');
  await input.setInputFiles([join(out,'layers.json'),base+'001.png',base+'000.png']);
  await page.getByText('提交导入提案').click();
  await page.getByText('工程另存为').waitFor();
  const layers=await page.evaluate(()=>window.summary);
  assert.deepEqual(layers.map(l=>l.assets),[[],['base'],['top']]);
  await save(page,'D01.zip');
  console.log('D01 local files in manifest order');
});
await session(async page=>{
  const input=page.locator('input[multiple]');
  await input.setInputFiles(svg);
  await page.getByText(/缺少字体 D02-Missing/).waitFor();
  await page.getByText(/只读.*自由路径/).waitFor();
  await page.getByText('放弃候选').click();
  assert.equal(await page.getByText('工程另存为').count(),0);
  await input.setInputFiles(svg);
  await page.getByText('提交导入提案').click();
  await page.getByText('工程另存为').waitFor();
  const layers=await page.evaluate(()=>window.summary);
  assert.deepEqual(layers.map(l=>l.kind),['group','group','bitmap','group','text','path','bitmap']);
  assert.deepEqual(layers[2].world,[2.5,0,0,2.5,20,21]);
  assert.ok(Math.abs(layers[4].world[1]-2.5*Math.sin(Math.PI/60))<1e-8);
  assert.equal(layers.at(-1).locked,true);
  id=layers[4].id;
  await page.screenshot({path:join(out,'import.png')});
  await save(page,'first.zip');
});
mkdirSync(join(out,'moved'));
renameSync(join(out,'first.zip'),path);
const first=readFileSync(path);
const opened=openGraphic(first,access(7));
assert.equal(opened.extension.keep,'原工程');
assert.equal(opened.extension['kw37.import.'+opened.doc.project.boards[0].id].notes.length>=2,true);
assert.throws(()=>openGraphic(first,access(8)),/STALE_BASE/);
assert.throws(()=>openGraphic(first,{...access(7),fonts:[]}),/请补齐/);
const altered=Buffer.from(first);
altered[100]^=1;
assert.throws(()=>openGraphic(altered,access(7)));
await session(async page=>{
  await page.locator('input[accept=".zip"]').setInputFiles(path);
  await page.getByText('导入时的字体与图层提示').click();
  await page.getByText(/只读.*自由路径/).waitFor();
  await page.getByText('导入时的字体与图层提示').click();
  await page.locator('[data-row="'+id+'"]').click();
  const text=page.getByLabel('文字内容');
  assert.equal(await text.inputValue(),'新品发布');
  await text.fill('新品发布会');
  await page.getByRole('button',{name:'保存文字'}).click();
  await page.getByText(/修订 8/).waitFor();
  await page.screenshot({path:join(out,'edited.png')});
  await save(page,'edited.zip');
  await save(page,'output.png','导出 PNG');
});
const edited=openGraphic(readFileSync(join(out,'edited.zip')),access(8));
const ref=edited.doc.project.layers.find(l=>l.id===id).payloadRef;
assert.equal(reopenText(edited.payloads.get(ref),ref,[font]).source.text,'新品发布会');
assert.deepEqual(edited.assets,opened.assets);
assert.deepEqual(errors,[]);
console.log('SVG cancel/import, archive checks, offline cold reopen, edit, save + reopen OK');
execFileSync('python',['-B','tests/v37/D02/check.py',out],{stdio:'inherit'});
