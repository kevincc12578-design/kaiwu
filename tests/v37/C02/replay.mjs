import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdtempSync,readFileSync,writeFileSync } from 'node:fs';
import { join,resolve } from 'node:path';
import { cpus,release,totalmem } from 'node:os';
import assert from 'node:assert/strict';
import { v37 } from '../../../packages/core-contracts/src/index.ts';

const out = mkdtempSync(join(process.env.ORCA_CHAT_SCRATCH_DIR,'C02-'));
process.env.TEMP=process.env.TMP=out;
console.log(out);
const require = createRequire(resolve('apps/workbench/package.json'));
const { build } = await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:join(out,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},
  build:{outDir:out,lib:{entry:resolve('tests/v37/C02/mount.tsx'),formats:['iife'],name:'Replay',fileName:()=> 'app.js',cssFileName:'app'}}});
const read = p=>JSON.parse(readFileSync(p,'utf8'));
const {docs:{Project:project},scope} = read('tests/v37/R01/cases.json');
const eu=read('apps/workbench/templates/v34/v34-defined-aurora/contract.json');
function decode(doc){
  return v37.decode('GraphicProject',JSON.stringify(doc),{...scope,eu,revision:doc.project.identity.revision,
    authorize:(purpose,id)=>scope.grants[purpose]?.includes(id) ?? false});
}
const leaf=project.layers[1];
project.layers=Array.from({length:201},(_,i)=>({...leaf,id:i?'item'+i:'leaf',parentId:null,
  boardId:i===200?'second':'main',kind:'text',order:i,matrix:[1,0,0,1,i===200?20:20+i%16*80,20+Math.floor(i/16)*50]}));
project.unresolved=['event.date'];
for (const b of project.boards) Object.assign(b,{width:b.id==='main'?1280:640,height:720,
  layerIds:project.layers.filter(l=>l.boardId===b.id).map(l=>l.id).reverse()});
const initial=decode({project,ruleDomain:'graphic',bindings:[{id:'event.date',objectId:'event',euId:leaf.euId}]});
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const requests=[],errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(e)});
  await page.route('**/*',route=>{
    const url=route.request().url();
    requests.push(url);
    if(url==='https://c02.invalid/') return route.fulfill({contentType:'text/html',body:'<!DOCTYPE html><meta charset="UTF-8"><div id="root"></div>'});
    return route.abort();
  });
  const board=page.getByTestId('kw37-board');
  const mount=async doc=>{
    await page.goto('https://c02.invalid/');
    await page.addStyleTag({path:join(out,'app.css')});
    await page.addScriptTag({path:join(out,'app.js')});
    await page.evaluate(d=>window.mount(d),doc);
    await board.waitFor({timeout:3000});
  };
  const btn=name=>page.getByRole('button',{name,exact:true}).click({timeout:2000});
  const state=()=>page.evaluate(()=>({calls:window.calls,selection:window.selection,doc:window.doc}));
  const point=(x,y)=>board.evaluate((el,[x,y])=>{
    const p=new DOMPoint(x,y).matrixTransform(el.getScreenCTM()); return [p.x,p.y];
  },[x,y]);
  const drag=async(a,b)=>{
    await page.mouse.move(...await point(...a)); await page.mouse.down();
    await page.mouse.move(...await point(...b),{steps:7});await page.mouse.up();
  };
  const shot=name=>page.screenshot({path:join(out,name+'.png')});
  await mount(initial);
  const widths=[];
  for (const width of [360,390,1024,1920,1440]) {
    await page.setViewportSize({width,height:900});
    if(width<900) {await btn('图层');await page.locator('[data-row="leaf"]').waitFor();await btn('图层')}
    if(width===1024) {await btn('属性');await btn('图层')}
    const size=await board.boundingBox();
    assert.ok(size.width>200 && size.height>200);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    widths.push([width,size.width,size.height]);
  }
  await shot('before');
  await btn('平移');
  await drag([100,100],[120,120]);
  assert.notEqual(await board.getAttribute('viewBox'),'0 0 1280 720');
  await btn('平移');
  await btn('重置视图');
  await drag([8,8],[166,59]);
  assert.deepEqual((await state()).selection,['main',['leaf','item1']]);
  await btn('分组');
  const group=(await state()).doc.project.layers.at(-1).id;
  assert.equal((await state()).doc.project.layers[0].parentId,group);
  await drag([30,32],[32,662]);
  assert.equal((await state()).calls.length,2);
  assert.equal((await state()).doc.project.layers.at(-1).matrix[5],632);
  await btn(group+' 锁定');
  await drag([30,674],[120,170]);
  assert.equal((await state()).calls.length,3);
  await btn('撤销');
  assert.equal((await state()).doc.project.layers.at(-1).locked,false);
  await btn('上移');
  assert.equal((await state()).doc.project.layers.at(-1).order,2);
  await btn('放大');
  const switchTo=id=>page.getByRole('combobox').selectOption(id);
  await switchTo('second');
  assert.deepEqual((await state()).selection,['second',[]]);
  await drag([28,630],[108,630]);
  assert.ok(Math.abs((await state()).doc.project.layers[200].matrix[4]-100)<0.001);
  await switchTo('main');
  assert.deepEqual((await state()).selection,['main',[group]]);
  assert.equal(await board.getAttribute('viewBox'),'320 180 640 360');
  await btn('重置视图');
  await shot('after');
  await btn('撤销');
  assert.deepEqual((await state()).selection,['second',['item200']]);
  await switchTo('main');
  for(let i=0;i<3;i++) await btn('撤销');
  assert.deepEqual((await state()).doc.project.layers,initial.project.layers);
  await page.evaluate(()=>window.deny=true);
  await drag([30,32],[60,70]);
  assert.equal(await page.getByRole('alert').textContent(),'DENIED');
  assert.deepEqual((await state()).doc.project.layers,initial.project.layers);
  await page.evaluate(()=>window.deny=false);
  await page.mouse.move(...await point(30,32));await page.mouse.down();
  await page.mouse.move(...await point(130,80));await page.keyboard.press('Escape');await page.mouse.up();
  const count=(await state()).calls.length;
  assert.equal(count,11);
  await page.mouse.move(...await point(30,32));await page.mouse.down();
  await page.evaluate(()=>{window.framesMs=[];window.paints=0;window.transform='';let last=performance.now();
    function tick(t){
      const transform=document.querySelector('[data-layer="leaf"]').getAttribute('transform');
      if(transform!==window.transform){window.paints++;window.transform=transform}
      if(t>last)window.framesMs.push(+(t-last).toFixed(2));last=t;window.frame=requestAnimationFrame(tick)}
    window.frame=requestAnimationFrame(tick)});
  const start=performance.now(), origin=await point(30,32);
  let moves=0;
  while(performance.now()-start<30000) {
    const t=(performance.now()-start)/1000;
    await page.mouse.move(origin[0]+235+180*Math.sin(t*3),origin[1]+140+90*Math.cos(t*4));
    moves++;
  }
  assert.equal((await state()).calls.length,count);
  await page.mouse.up();
  const frames=await page.evaluate(()=>{cancelAnimationFrame(window.frame);return window.framesMs});
  const transforms=await page.evaluate(()=>window.paints);
  assert.ok(transforms>100);
  const result=await state();
  assert.equal(result.calls.length,count+1);
  const snapshots=await page.evaluate(()=>window.snapshots);
  snapshots.forEach(decode);
  assert.deepEqual(result.doc.bindings,initial.bindings);
  writeFileSync(join(out,'snapshots.json'),JSON.stringify([initial,...snapshots]));
  const reopenMs=[];
  for(let i=0;i<10;i++) {
    const t=performance.now();
    const reopened=decode(read(join(out,'snapshots.json')).at(-1));
    await mount(reopened);
    reopenMs.push(+(performance.now()-t).toFixed(2));
    assert.deepEqual((await state()).doc,result.doc);
  }
  assert.deepEqual(errors,[]);
  const report={cpu:cpus()[0].model,cores:cpus().length,ram:totalmem(),os:release(),browser:browser.version(),
    widths,requests,moves,frames,reopenMs,transforms,p95:[...frames].sort((a,b)=>a-b)[Math.ceil(frames.length*.95)-1],
    calls:result.calls,accepted:snapshots.length};
  writeFileSync(join(out,'report.json'),JSON.stringify(report));
  console.log({moves,p95:report.p95,frames:frames.length,accepted:snapshots.length});
} finally {await browser.close()}
