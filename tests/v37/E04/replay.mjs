import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {bytes,sample} from './sample.ts';

const out=mkdtempSync(join(tmpdir(),'e04-'));
console.log(out);
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:join(out,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  esbuild:{jsx:'automatic'},
  resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},
  build:{outDir:out,lib:{entry:resolve('tests/v37/E04/mount.tsx'),formats:['iife'],name:'Replay',fileName:()=> 'app.js',cssFileName:'app'}}});
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
try {
  const size={width:1152,height:740};
  const context=await browser.newContext({viewport:size,recordVideo:{dir:out,size}});
  const page=await context.newPage();
  page.setDefaultTimeout(4500);
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.log(e)});
  await page.route('**/*',r=>{
    if(r.request().url()==='https://e04.invalid/') return r.fulfill({contentType:'text/html',body:
      '<!doctype html><meta charset="utf-8"><body style="margin:28px;background:#f6f7f9;color:#172338;font:16px Microsoft YaHei"><h3>E04　联动画板 · 本地组件复验</h3><div id="root"></div>'});
    errors.push(r.request().url());
    return r.abort();
  });
  const art=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=720;c.height=480;
    const g=c.getContext('2d');
    g.fillStyle='#144e56';g.fillRect(0,0,720,480);
    for (const [x,y,r,color] of [[200,150,130,'#38918b'],[340,112,85,'#ffd68d'],[470,340,200,'#286b7b']]){
      g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
    }
    return c.toDataURL();
  });
  const {fonts,...data}=sample(Buffer.from(art.split(',')[1],'base64'));
  const mount=async()=>{
    await page.goto('https://e04.invalid/');
    await page.addStyleTag({path:join(out,'app.css')});
    await page.addScriptTag({path:join(out,'app.js')});
    await page.evaluate(args=>window.mount(...args),[{...data,art},bytes.toString('base64')]);
    await page.locator('[data-variant=wide]').waitFor();
  };
  const square=page.locator('[data-variant=square]');
  const click=async(name,scope=page)=>scope.getByRole('button',{name,exact:true}).click();
  const sync=async text=>{
    await page.getByLabel('横版 内容').fill(text);
    await click('同步到已绑定画板');
  };
  const check=async(expected)=>{
    await page.locator('section[aria-busy=false]').waitFor();
    assert.deepEqual(await page.locator('g[data-text-font]').evaluateAll(gs=>gs.map(g=>g.textContent)),expected);
    await page.waitForTimeout(540);
  };
  await mount();
  await check(['12.18','12.18','12.18']);
  const crops=()=>page.locator('svg svg').evaluateAll(gs=>gs.map(g=>g.getAttribute('viewBox')));
  const before=await crops();
  assert.equal(new Set(before).size,3);
  await sync('12.25');
  await check(Array(3).fill('12.25'));
  await click('取消绑定',square);
  await page.getByLabel('方版 内容').fill('02.16');
  assert.ok(await square.getByRole('button',{name:'恢复绑定'}).isDisabled());
  assert.ok(await page.getByRole('button',{name:'同步到已绑定画板'}).isDisabled());
  await click('放弃输入');
  assert.equal(await page.getByLabel('方版 内容').inputValue(),'12.25');
  await page.getByLabel('方版 内容').fill('01.01');
  await click('保存本版');
  await check(['12.25','01.01','12.25']);
  await sync('12.31');
  await check(['12.31','01.01','12.31']);
  await click('恢复绑定',square);
  assert.equal(await square.locator('del').textContent(),'01.01');
  assert.equal(await square.locator('ins').textContent(),'12.31');
  await page.waitForTimeout(950);
  await click('取消',square);
  await check(['12.31','01.01','12.31']);
  await click('恢复绑定',square);
  await click('确认覆盖并绑定');
  await check(Array(3).fill('12.31'));
  await click('撤销上一步');
  await check(['12.31','01.01','12.31']);
  assert.equal(await page.evaluate(()=>window.calls),6);
  await mount();
  await check(['12.31','01.01','12.31']);
  assert.deepEqual(await crops(),before);
  for(const [flag,code] of [['readonly','DENIED'],['denied','DENIED'],['reject','STALE_BASE']]){
    await page.evaluate(k=>window[k]=true,flag);
    await sync('02.02');
    await page.getByRole('alert').filter({hasText:code}).waitFor();
    await check(['12.31','01.01','12.31']);
    await page.evaluate(k=>window[k]=false,flag);
  }
  assert.equal(await page.evaluate(()=>window.calls),1);
  await page.locator('form button').first().evaluate(b=>{b.click();b.click()});
  await check(['02.02','01.01','02.02']);
  assert.equal(await page.evaluate(()=>window.calls),2);
  await page.setViewportSize({width:360,height:740});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  const video=page.video();
  await context.close();
  console.log('PASS',await video.path());
} finally {await browser.close()}
