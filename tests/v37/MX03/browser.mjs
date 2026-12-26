import {chromium} from 'playwright-core';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {initial,trusted} from './fixture.mjs';
import {resolveLocalChromiumPath} from '../../../packages/verifier/src/chromium.ts';

const out=mkdtempSync(join(process.env.ORCA_CHAT_SCRATCH_DIR,'MX03-'));
process.env.TEMP=process.env.TMP=out;
console.log(out);
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:join(out,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  esbuild:{jsx:'automatic'},
  resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},
  build:{outDir:out,lib:{entry:resolve('tests/v37/MX03/mount.tsx'),formats:['iife'],name:'Replay',fileName:()=> 'app.js',cssFileName:'app'}}});
const browser=await chromium.launch({executablePath:resolveLocalChromiumPath(),args:['--disable-background-networking']});
try {
  const size={width:1320,height:1000};
  const context=await browser.newContext({viewport:size,recordVideo:{dir:out,size}});
  const page=await context.newPage();
  page.setDefaultTimeout(3500);
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(e)});
  await page.route('**/*',route=>route.request().url()==='https://mx03.invalid/' ?
    route.fulfill({contentType:'text/html',body:'<!DOCTYPE html><meta charset="UTF-8"><div id="root"></div>'}) : route.abort());
  async function open(doc) {
    await page.goto('https://mx03.invalid/');
    await page.addStyleTag({path:join(out,'app.css')});
    await page.addScriptTag({path:join(out,'app.js')});
    await page.evaluate(([d,s])=>window.mount(d,s),[doc,trusted]);
    await page.locator('summary').click();
  }
  const btn=name=>page.getByRole('button',{name,exact:true});
  const click=async name=>{await btn(name).click();await page.waitForTimeout(240)};
  const fill=(name,value)=>page.locator('input[name='+name+']').fill(String(value));
  const mode=m=>page.getByLabel('整轨插值').selectOption(m);
  const snap=()=>page.evaluate(()=>window.snapshot);
  const rows=()=>page.evaluate(()=>Array.from({length:180},(_,i)=>window.sample(i)));
  await open(initial);
  await page.locator('[data-row=title]').click();
  await page.locator('[data-row=date]').click({modifiers:['Shift']});
  await click('分组');
  const group=(await snap()).doc.project.layers.find(l=>l.kind==='group');
  assert.ok(group);
  await click('添加轨道');
  await mode('cubic');
  await fill('value',0.2);await fill('outX',400000);await fill('outY',0.6);
  await click('写入关键帧');
  await fill('time',1600311);await fill('value',1);await fill('outX',0);await fill('outY',0);
  await fill('inX',-200000);await fill('inY',-0.2);
  await click('写入关键帧');
  await btn('opacity 键 1600000').waitFor();
  await page.getByLabel('新轨属性').selectOption('x');
  await click('添加轨道');
  await mode('spring');await fill('value',0);await fill('damping',12);
  await click('写入关键帧');
  await fill('time',800000);await fill('value',220);
  await click('写入关键帧');
  await fill('start',400000);await fill('end',5000000);await click('裁切');
  await click('删除轨道');
  assert.equal(await page.locator('.mx-track').count(),1);
  await click('撤销编辑');
  assert.equal(await page.locator('.mx-track').count(),2);
  await click('锁定轨道');
  assert.ok(await btn('写入关键帧').isDisabled());
  await page.evaluate(()=>window.deny=true);
  await click('保存动画');
  assert.match(await page.getByRole('alert').innerText(),/DENIED/);
  assert.equal((await snap()).motion.revision,8);
  await page.evaluate(()=>window.deny=false);
  await click('保存动画');
  const saved=await snap();
  assert.equal(saved.motion.revision,9);
  const [fade,x]=saved.doc.project.timelines[0].tracks;
  assert.equal(fade.target,group.id);
  assert.equal(fade.keys[1].t,1600000);
  assert.equal(saved.motion.springs[x.id].damping,12);
  assert.deepEqual(saved.motion.clips[x.id],[400000,5000000]);
  assert.deepEqual(saved.motion.locked,[x.id]);
  const before=await rows();
  assert.equal(before[150][1],null);
  assert.ok(before[30][1].value>100);
  writeFileSync(join(out,'source.json'),JSON.stringify(saved,null,2));
  await open(JSON.parse(readFileSync(join(out,'source.json'),'utf8')));
  assert.deepEqual(await rows(),before);
  await fill('value',0.45);
  await click('写入关键帧');
  await click('保存动画');
  assert.equal((await snap()).motion.revision,10);
  assert.equal((await rows())[0][0].value,0.45);
  await click('撤销上次保存');
  assert.equal((await snap()).motion.revision,11);
  assert.deepEqual(await rows(),before);
  await click('已锁 · x · '+group.id);
  assert.ok(await btn('裁切').isDisabled());
  await click('播放预览');
  await page.waitForFunction(()=>window.frame===179,undefined,{timeout:10000});
  const played=await page.evaluate(()=>window.played);
  for(const [i,state] of Object.entries(played)) assert.deepEqual(state,before[Number(i)]);
  assert.ok(Object.keys(played).length>1);
  console.log('unique preview indices',Object.keys(played).length);
  async function scrub() {
    const slider=page.getByLabel('帧位置');
    await slider.scrollIntoViewIfNeeded();
    const box=await slider.boundingBox();
    for(let i=0;i<20;i++) {
      const y=box.y+box.height/2;
      await page.mouse.move(box.x+box.width-15,y);await page.mouse.down();
      await page.mouse.move(box.x+9,y,{steps:6});await page.waitForFunction(()=>window.frame===0);
      await page.mouse.move(box.x+box.width-9,y,{steps:6});await page.mouse.up();
      await page.waitForFunction(()=>window.frame===179);
    }
  }
  await scrub();
  assert.deepEqual(await rows(),before);
  const fractional=structuredClone(saved);
  fractional.doc.project.timelines[0].fps={num:30000,den:1001};
  await open(fractional);
  const fractionalRows=await rows();
  await scrub();
  assert.deepEqual(await rows(),fractionalRows);
  assert.deepEqual(errors,[]);
  const video=page.video();
  await context.close();
  await video.saveAs(join(out,'edit.webm'));
  console.log(browser.version(),'PASS',before.length,'frames per rate, 2 × 20 scrubs');
} finally {await browser.close()}
