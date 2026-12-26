import {build} from '../../../apps/workbench/node_modules/vite/dist/node/index.js';
import {chromium} from 'playwright-core';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {existsSync,writeFileSync,readFileSync,renameSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const [exe,tmp] = process.argv.slice(2);
const data=join(tmp,'d'), out=join(tmp,'evidence');
mkdirSync(data);
mkdirSync(out);
await build({configFile:false,logLevel:'error',esbuild:{jsx:'automatic'},
  resolve:{alias:{'react-dom':resolve('apps/workbench/node_modules/react-dom'),react:resolve('apps/workbench/node_modules/react')}},
  build:{write:true,outDir:join(tmp,'bundle'),lib:{entry:resolve('tests/v37/B06/fixture.jsx'),name:'Fixture',formats:['iife'],fileName:()=> 'ui.js'}},
  define:{'process.env.NODE_ENV':'"production"'}});
const html=join(tmp,'index.html');
writeFileSync(html,`<!doctype html><meta charset="utf-8"><style>
body {font:16px/1.5 "Microsoft YaHei";background:#edf2f3;color:#193748;margin:36px 64px}
header {color:#00695e;font-weight:bold;letter-spacing:1px}
section {background:white;padding:16px 28px;border-radius:16px}
h2 {margin:0 0 12px} button,select {font:inherit;background:#e7f3f0;border:none;border-radius:6px;padding:6px 12px;margin:0 6px 8px 0}
button:hover {background:#00695e;color:white} figcaption {font-size:13px}
</style><main id="app"></main><script src="bundle/ui.js"></script>`);

function start(){
  const child=spawn(exe,['--exact','b06_cases::bridge','--ignored','--nocapture','--test-threads=1'],
    {env:{...process.env,B06_ROOT:data},stdio:['pipe','pipe','inherit']});
  const pending=[];
  createInterface({input:child.stdout}).on('line',line=>{
    const i=line.indexOf('B06=');
    if(i>=0) pending.shift().resolve(JSON.parse(line.slice(i+4)));
  });
  child.on('exit',()=>pending.forEach(p=>p.reject(Error('bridge exited'))));
  return {
    call(q){return new Promise((resolve,reject)=>{
      if(child.exitCode!==null) return reject(Error('bridge unavailable'));
      pending.push({resolve,reject});
      child.stdin.write(JSON.stringify(q)+'\n');
    })},
    async stop(){
      if(child.exitCode===null){
        const done=once(child,'exit');
        child.stdin.end();
        assert.equal((await done)[0],0);
      }
    }
  };
}
const fallback=join(process.env.LOCALAPPDATA,'ms-playwright/chromium-1248/chrome-win64/chrome.exe');
const browser=await chromium.launch({executablePath:process.env.B06_CHROME || (existsSync(chromium.executablePath())?chromium.executablePath():fallback)});
let service=start();
try {
  const size={width:1000,height:800};
  const context=await browser.newContext({viewport:size,offline:true,recordVideo:{dir:tmp,size}});
  const page=await context.newPage();
  page.setDefaultTimeout(6000);
  const requests=[];
  page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
  page.on('pageerror',console.error);
  await page.exposeFunction('bridge',q=>service.call(q));
  const mount=async (project,reopened)=>{
    await page.evaluate(args=>window.mount(...args),[project,reopened]);
    await page.getByText('项目素材 · '+project).waitFor();
    await page.waitForFunction(()=>!document.querySelector('fieldset').disabled);
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
  };
  const pause=()=>page.waitForTimeout(950);
  const click=async name=>{await page.getByRole('button',{name,exact:true}).click()};
  const show=async n=>{
    await page.getByText('已入库 '+n+' 个版本').waitFor();
    await page.waitForFunction(n=>document.images.length===n && [...document.images].every(i=>i.naturalWidth===320 && i.naturalHeight===180),n);
    await pause();
  };
  await page.goto(pathToFileURL(html).href);
  await mount('A',false);
  await click('预览 a');
  await page.getByText('候选预览 · 尚未入库').waitFor();
  assert.deepEqual(await service.call({op:'list',project:'A'}),[]);
  await pause();
  await click('取消');
  await click('预览 a');
  await pause();
  await click('确认入库');
  await show(1);
  await page.getByRole('combobox').selectOption('a');
  await click('预览 b');
  await page.getByText('候选预览 · 尚未入库').waitFor();
  await pause();
  await click('确认替换');
  await show(2);
  const before=await service.call({op:'list',project:'A'});
  assert.equal(before[1].selection.replaces,'a');
  await page.goto('about:blank');
  await service.stop();
  renameSync(join(data,'jobs-v37'),join(data,'removed'));
  service=start();
  await page.goto(pathToFileURL(html).href);
  await mount('A',true);
  await show(2);
  assert.deepEqual(await service.call({op:'list',project:'A'}),before);
  await mount('B',true);
  await show(0);
  await mount('A',true);
  await show(2);
  assert.deepEqual(requests,[]);
  const manifest=JSON.parse(readFileSync(join(data,'adopted-v37/jobs-v37/ledger.json')));
  assert.deepEqual(manifest.versions,before);
  for(const {selection:{asset}} of before){
    const bytes=Buffer.from(await service.call({project:'A',op:'read',id:asset.id}));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),asset.sha256);
    assert.equal(bytes.length,asset.bytes);
  }
  writeFileSync(join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  await context.close();
  await page.video().saveAs(join(out,'offline.webm'));
  console.log('PASS offline UI, cancel, confirm, replace, restart without candidates, A/B/A, SHA-256, HTTP requests=0',out);
} finally {
  await browser.close();
  await service.stop();
}
