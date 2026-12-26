import {chromium} from 'playwright-core';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {samples} from '../C03/samples.mjs';
import {packGraphic} from '../../../packages/graphic-engine/src/archive.ts';
import {input,access,permissions} from './fixture.mjs';

const out=mkdtempSync(join(tmpdir(),'D05-'));
console.log(out);
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:join(out,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  esbuild:{jsx:'automatic'},
  resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},
  build:{outDir:out,lib:{entry:resolve('tests/v37/D05/mount.tsx'),formats:['iife'],name:'Replay',fileName:()=> 'app.js',cssFileName:'app'}}});
const files=samples.map(({label,license,hash,bytes})=>({label,license,hash,bytes:bytes.toString('base64')}));
const errors=[];
async function mount(zip) {
  const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
  try {
    const page=await browser.newPage({viewport:{width:360,height:1040}});
    page.setDefaultTimeout(5000);
    page.on('pageerror',e=>errors.push(String(e)));
    await page.context().setOffline(true);
    await page.setContent('<!doctype html><meta charset="UTF-8"><main style="max-width:320px;margin:auto"></main>');
    await page.addStyleTag({path:join(out,'app.css')});
    await page.addScriptTag({path:join(out,'app.js')});
    await page.evaluate(data=>window.mount(data),{zip:Buffer.from(zip).toString('base64'),scope:permissions,files});
    await page.locator('canvas').waitFor();
    return {browser,page};
  } catch(e) { await browser.close(); throw e; }
}
const {browser,page}=await mount(packGraphic(input,access));
const moved=join(out,'moved','title.zip');
try {
  const reject=await page.evaluate(()=>window.reject());
  assert.match(reject[0],/title：MISSING_GLYPH/);
  assert.match(reject[1],/title：CLIPPED/);
  assert.match(reject[2],/title：WORD_SPLIT/);
  writeFileSync(join(out,'blocked.json'),JSON.stringify(reject));
  for (const mode of ['horizontal','strict','vertical','path']) {
    for (const [name,patch] of Object.entries({base:{},gradient:{gradient:mode==='vertical'?'radial':'linear'},
      blend:{blend:'multiply'},adjust:{brightness:150,contrast:90}})) {
      const result=await page.evaluate(([m,p])=>window.run(m,p),[mode,patch]);
      const stem=join(out,mode+'-'+name+'.');
      for (const ext of ['png','jpg','svg','preview','zip']) {
        writeFileSync(stem+(ext==='preview'?'preview.png':ext),Buffer.from(result[ext],'base64'));
        delete result[ext];
      }
      assert.ok(result.losses.some(l=>l.layerId==='title' && l.format==='svg'));
      writeFileSync(stem+'json',JSON.stringify(result,null,2));
    }
  }
  execFileSync('python',['tests/v37/D05/compare.py',out],{stdio:'inherit'});
  await page.getByLabel('字体').selectOption(samples[1].hash);
  await page.getByText(/title .*缺字/).first().waitFor();
  await page.getByRole('button',{name:'撤销'}).click();
  await page.getByRole('combobox',{name:'排版'}).selectOption('path');
  await page.getByLabel('填色').selectOption('linear');
  await page.getByLabel('混合').selectOption('multiply');
  await page.getByLabel('亮度 %').fill('125');
  await page.getByRole('button',{name:'撤销'}).click();
  assert.equal(await page.getByLabel('亮度 %').inputValue(),'100');
  await page.getByRole('button',{name:'重做'}).click();
  await page.getByLabel('导出预检').selectOption('svg');
  await page.getByText(/混合模式与下层合成/).waitFor();
  await page.locator('canvas').waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=360));
  await page.screenshot({path:join(out,'inspector.png'),fullPage:true});
  await page.getByRole('button',{name:'提交提案'}).click();
  await page.waitForFunction(()=>window.zip);
  writeFileSync(join(out,'title.zip'),Buffer.from(await page.evaluate(()=>window.zip),'base64'));
  mkdirSync(join(out,'moved'));
  renameSync(join(out,'title.zip'),moved);
} finally { await browser.close(); }
const reopened=await mount(readFileSync(moved));
try {
  const p=reopened.page;
  assert.equal(await p.getByRole('combobox',{name:'排版'}).inputValue(),'path');
  assert.equal(await p.getByLabel('亮度 %').inputValue(),'125');
  assert.equal(await p.getByLabel('混合').inputValue(),'multiply');
  const downloads=[];
  p.on('download',file=>downloads.push(file));
  const button=p.getByRole('button',{name:'请求导出副本'});
  await button.click();
  await p.getByText(/未获得导出授权/).waitFor();
  assert.equal(downloads.length,0);
  await p.evaluate(()=>{ window.allowDownload=true; });
  const download=p.waitForEvent('download');
  await button.click();
  const path=join(out,'download.png');
  await (await download).saveAs(path);
  assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'),await p.evaluate(()=>window.requestedHash));
  assert.equal(downloads.length,1);
  const before=await p.locator('canvas').evaluate(c=>c.toDataURL());
  await p.locator('textarea').fill('重新改字');
  assert.ok(await button.isDisabled());
  await p.waitForFunction(v=>document.querySelector('canvas')?.toDataURL() && document.querySelector('canvas').toDataURL()!==v,before);
  await p.screenshot({path:join(out,'reopened.png'),fullPage:true});
  assert.deepEqual(errors,[]);
  console.log('Offline Chrome inspector, undo/redo, 3 rejection paths, moved ZIP cold reopen and edit passed');
} finally { await reopened.browser.close(); }
