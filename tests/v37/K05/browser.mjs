import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { join,resolve } from 'node:path';
import assert from 'node:assert/strict';
const out=process.env.TEMP;
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:join(out,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},
  build:{outDir:join(out,'dist'),emptyOutDir:false,lib:{entry:resolve('tests/v37/K05/mount.tsx'),formats:['iife'],name:'Replay',fileName:()=> 'app.js',cssFileName:'app'}}});
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
try {
  const page=await browser.newPage({viewport:{width:390,height:800},recordVideo:{dir:out,size:{width:390,height:800}}});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.setDefaultTimeout(3200);
  await page.goto(process.argv[2]);
  const keys=JSON.parse(process.argv[3]);
  for (const [index,kind] of ['frame','ui','reject'].entries()) {
    await page.evaluate(data=>window.mount(data),{kind,payloadRef:keys[index],mode:index===2?'history':'normal'});
    await page.getByText(['失败帧','界面检查失败','人工驳回'][index],{exact:false}).first().waitFor();
    for (const name of ['打开原修订','邻近证据','来源 obs','登记错题']) {
      await page.getByRole('button',{name}).first().click({delay:120});
    }
    await page.getByText('已登记 · '+kind).waitFor().catch(async e=>{console.log(await page.locator('body').innerText());throw e;});
    assert(await page.getByText('登记错题',{exact:true}).isDisabled());
    if (!index) {
      const result=await page.evaluate(()=>window.check());
      console.log(result);
      assert.deepEqual(result.codes,['OK','DENIED','STALE_BASE','ID_REUSE','INVALID_WIRE']);
      assert.deepEqual(result.close,[false,true,false,false,false]);
    }
  }
  assert.equal(await page.getByText('申请结案').count(),0);
  await page.getByText('发起复测').click();
  await page.getByText('查找').click();
  await page.getByText('待核　字体').waitFor();
  const trace=await page.evaluate(()=>window.events);
  console.log(JSON.stringify(trace));
  assert.deepEqual(trace.slice(-5),[[6,'revision'],[6,'evidence'],[6,{sourceId:'obs'}],'reject','replay']);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(await page.video().path());
} finally { await browser.close(); }
