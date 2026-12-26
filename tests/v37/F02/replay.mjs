import {chromium} from 'playwright-core';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,writeFileSync,readFileSync,copyFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {samples} from '../C03/samples.mjs';
import {channels,templates} from '../../../apps/workbench/templates/graphic/catalog.ts';

const dir=mkdtempSync(join(tmpdir(),'F02-'));
const dest=mkdtempSync(join(tmpdir(),'F02-open-'));
console.log(dir,dest);
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},cacheDir:join(dir,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  esbuild:{jsx:'automatic'},build:{outDir:join(dir,'bundle'),lib:{entry:resolve('tests/v37/F02/mount.tsx'),
    formats:['iife'],name:'Gallery',fileName:()=> 'app.js'}}});
const {label,license,hash,bytes}=samples[0];
const {scope,docs:{Project:project}}=require(resolve('tests/v37/R01/cases.json'));
scope.grants.License.push(license);
scope.eu=require(resolve('apps/workbench/templates/v34/v34-defined-aurora/contract.json'));
import {createHash} from 'node:crypto';
const digest=data=>createHash('sha256').update(data).digest('hex');
const args={scope,project,f:{label,license,hash,bytes:bytes.toString('base64')}};
const launch=()=>chromium.launch({channel:'chrome',args:['--disable-background-networking']});
const browser=await launch();
const expected={},files=[];
try {
  const page=await browser.newPage({offline:true});
  page.on('pageerror',console.error);
  await page.addScriptTag({path:join(dir,'bundle/app.js')});
  await page.evaluate(d=>window.start(d),args);
  await page.getByRole('button',{name:new RegExp(templates.industrial.label)}).click();
  await page.waitForFunction(()=>window.zip);
  const result=await page.evaluate(d=>window.prepare(d),args);
  console.log(result);
  assert.equal(result.unchanged,true);
  assert.deepEqual(result.errors.map(e=>e.split(' ')[1]),['DENIED','STALE_BASE','VARIANT_CONFLICT','LOCKED_TARGET','DENIED','STALE_BASE','INVALID_FRAME','RECHECK_REQUIRED']);
  const buttons=page.getByRole('group',{name:'动效与网页交付'}).getByRole('button');
  for (let i=0;i<4;i++) {
    const download=page.waitForEvent('download');
    await buttons.nth(i).evaluate(b=>{b.click();b.click()});
    const d=await download;
    const calls=await page.evaluate(()=>window.calls);
    assert.equal(calls.length,i+1);
    const [format,board,source,sha]=calls[i];
    assert.equal(source,result.initial);
    const file=format+(i?'.html':'.png');
    await d.saveAs(join(dir,file));
    copyFileSync(join(dir,file),join(dest,file));
    assert.equal(digest(readFileSync(join(dest,file))),sha);
    files.push({file,format,board,sha});
    for (const n of [null,0,15,119]) expected[board+n]=digest(await page.evaluate(([b,n])=>window.expected(b,n),[board,n]));
    assert.notEqual(expected[board+0],expected[board+15]);
    assert.equal(expected[board+119],expected[board+null]);
  }
} finally {await browser.close()}
const fresh=await launch();
try {
  let page;
  const failures=[];
  for (const item of files) {
    page=await fresh.newPage({offline:true});
    page.on('pageerror',e=>failures.push(String(e)));
    page.on('request',r=>{if(/^https?:/.test(r.url()))failures.push(r.url())});
    const mode=m=>page.waitForSelector('main[data-mode="'+m+'"]',{timeout:5000});
    const {file,format,board}=item;
    const url=pathToFileURL(join(dest,file)).href;
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto(url);
    if(format!=='poster')await mode('reduced');
    const png=await page.evaluate(async()=>{
      const img=document.querySelector('img');
      await img.decode();
      const c=document.createElement('canvas');
      c.width=img.naturalWidth;c.height=img.naturalHeight;
      c.getContext('2d').drawImage(img,0,0);
      return c.toDataURL();
    });
    assert.ok(digest(png)===expected[board+null],file+' still');
    await page.screenshot({path:join(dest,format+'-still.png')});
    if(format!=='poster'){
      await page.setViewportSize({width:375,height:812});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=375));
      await page.setViewportSize({width:1280,height:720});
      await page.clock.install();
      await page.clock.pauseAt(new Date(Date.now()+1000));
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.waitForFunction(()=>document.querySelector('main').dataset.mode==='still',null,{polling:20,timeout:3000});
      await page.clock.runFor(32);
      await mode('playing');
      for (const [ms,n] of [[0,0],[480,15],[3472,119]]) {
        await page.clock.runFor(ms);
        const [index,frame]=await page.evaluate(()=>[document.querySelector('main').dataset.frame,document.querySelector('canvas').toDataURL()]);
        assert.equal(Number(index),n);
        assert.ok(digest(frame)===expected[board+n],file+' frame '+n);
      }
      await page.clock.runFor(64);
      await mode(format==='screen'?'playing':'end');
      await page.emulateMedia({reducedMotion:'reduce'});
      await mode('reduced');
    }
    console.log(item);
  }
  await page.addInitScript(()=>Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>2}));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(pathToFileURL(join(dest,'motion.html')).href);
  await page.waitForSelector('main[data-mode=low]');
  assert.ok(await page.locator('canvas').isHidden());
  assert.deepEqual(failures,[]);
  writeFileSync(join(dest,'results.json'),JSON.stringify({browser:fresh.version(),files,expected},null,2));
  console.log('PASS',fresh.version(),dest);
} finally {await fresh.close()}
