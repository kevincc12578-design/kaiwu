import {chromium} from 'playwright-core';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {v37} from '../../../packages/core-contracts/src/index.ts';

const out=mkdtempSync(join(tmpdir(),'C05-'));
console.log(out);
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:join(out,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  esbuild:{jsx:'automatic'},
  resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},
  build:{outDir:out,lib:{entry:resolve('tests/v37/C05/mount.tsx'),formats:['iife'],name:'Replay',fileName:()=> 'app.js',cssFileName:'app'}}});
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const {docs:{Project:project},scope}=read('tests/v37/R01/cases.json');
const eu=read('apps/workbench/templates/v34/v34-defined-aurora/contract.json');
const [group,image]=project.layers;
group.matrix=[1,0,0,1,0,0];
image.matrix=[1,0,0,1,32,80];
project.layers.push({...image,id:'shape',kind:'path',order:2,assetIds:[],businessRefs:[],matrix:[1,0,0,1,350,100]});
Object.assign(project.boards[0],{width:600,height:320,layerIds:['group','leaf','shape']});
project.unresolved=['event.date'];
const doc={project,ruleDomain:'graphic',bindings:[{id:'event.date',objectId:'event',euId:image.euId}]};
const digest=b=>createHash('sha256').update(b).digest('hex');
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
try {
  const errors=[];
  async function mount(data) {
    const page=await browser.newPage({viewport:{width:1440,height:800}});
    page.setDefaultTimeout(4000);
    page.on('pageerror',e=>{errors.push(String(e));console.error(e)});
    await page.context().setOffline(true);
    await page.setContent('<!doctype html><meta charset="UTF-8"><div id="root"></div>');
    await page.addStyleTag({path:join(out,'app.css')});
    await page.addScriptTag({path:join(out,'app.js')});
    await page.evaluate(data=>window.mount(data),data);
    await page.locator('[data-row=leaf]').click();
    await page.locator('[name=left]').waitFor();
    return page;
  }
  const page=await mount({doc,records:{}});
  const snapshot=async()=>page.evaluate(()=>window.snapshot());
  const shoot=async(name,tab=page)=>{
    await tab.evaluate(()=>document.fonts.ready.then(()=>true));
    const png=await tab.getByTestId('kw37-board').screenshot({path:join(out,name+'.png')});
    return digest(png);
  };
  const fill=(name,value)=>page.locator('[name='+name+']').fill(String(value));
  const apply=()=>page.getByText('应用修改').click();
  const undo=()=>page.getByText('撤销修改').click();
  const initial=await snapshot();
  const before=await shoot('before');
  assert.match(await page.locator('.gs-objects [role=status]').innerText(),/达到/);
  await fill('left',61); await fill('cw',60); await apply();
  assert.match(await page.getByRole('alert').innerText(),/INVALID_CROP/);
  await fill('left',60);
  await page.evaluate(()=>window.deny=true); await apply();
  assert.match(await page.getByRole('alert').innerText(),/DENIED/);
  assert.deepEqual(await snapshot(),initial);
  await page.evaluate(()=>window.deny=false); await apply();
  assert.match(await page.locator('.gs-objects [role=status]').innerText(),/低于/);
  const cropped=await shoot('crop');
  assert.notEqual(before,cropped);
  await page.locator('[data-row=shape]').click();
  await page.locator('[name=shape]').selectOption('ellipse');
  await fill('fill','#ce3d60'); await fill('stroke','#5a1a4a'); await fill('strokeWidth',10);
  await fill('width',184); await fill('rotation',22); await fill('opacity',0.65); await apply();
  const ellipse=page.locator('[data-layer=shape] ellipse');
  await ellipse.waitFor();
  assert.equal(await ellipse.evaluate(e=>getComputedStyle(e).fill),'rgb(206, 61, 96)');
  const edited=await snapshot();
  assert.equal(edited.doc.project.layers[2].opacity,0.65);
  assert.equal(edited.doc.project.layers[2].matrix[0],Math.cos(22*Math.PI/180));
  assert.equal(edited.source,initial.source);
  assert.equal(digest(Buffer.from(edited.source,'base64')),edited.doc.project.assets[0].sha256);
  for(const data of [initial,edited]) v37.decode('GraphicProject',JSON.stringify(data.doc),{...scope,eu,
    revision:data.doc.project.identity.revision,authorize:(purpose,id)=>scope.grants[purpose]?.includes(id)??false});
  await page.locator('[data-row=leaf]').click();
  const after=await shoot('edited');
  assert.notEqual(after,cropped);
  const file=join(out,'objects.json');
  writeFileSync(file,JSON.stringify(edited));
  const reopened=await mount(read(file));
  assert.equal(await shoot('reopened',reopened),after);
  await reopened.locator('[name=left]').fill('0');
  await reopened.getByText('应用修改').click();
  assert.notEqual(await shoot('continued',reopened),after);
  await page.locator('[data-row=shape]').click(); await undo();
  await page.locator('[data-row=leaf]').click(); await undo();
  const restored=await snapshot();
  assert.deepEqual(restored.doc.project.layers,initial.doc.project.layers);
  assert.equal(restored.source,initial.source);
  const undone=await shoot('undo');
  assert.equal(undone,before);
  assert.deepEqual(errors,[]);
  const rejected=await page.evaluate(()=>window.failures);
  assert.equal(rejected.length,10);
  console.log({before,cropped,after,undone,original:digest(Buffer.from(initial.source,'base64')),rejected});
  console.log('PASS: 1 offline UI replay, 12 rejection cases including crop and denial');
} finally { await browser.close(); }
