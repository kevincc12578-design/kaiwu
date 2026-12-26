import {chromium} from 'playwright-core';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,writeFileSync,readFileSync,copyFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {samples} from '../C03/samples.mjs';
import {channels,templates} from '../../../apps/workbench/templates/graphic/catalog.ts';

const dir=mkdtempSync(join(tmpdir(),'E07-'));
const dest=mkdtempSync(join(tmpdir(),'E07-open-'));
console.log(dir,dest);
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},cacheDir:join(dir,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  esbuild:{jsx:'automatic'},build:{outDir:join(dir,'bundle'),lib:{entry:resolve('tests/v37/E07/mount.tsx'),
    formats:['iife'],name:'Gallery',fileName:()=> 'app.js'}}});
const {label,license,hash,bytes}=samples[0];
const {scope,docs:{Project:project}}=require(resolve('tests/v37/R01/cases.json'));
scope.grants.License.push(license);
scope.eu=require(resolve('apps/workbench/templates/v34/v34-defined-aurora/contract.json'));
async function session(run) {
  const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
  try {
    const page=await browser.newPage();
    page.on('pageerror',console.error);
    await page.context().setOffline(true);
    await page.addScriptTag({path:join(dir,'bundle/app.js')});
    await page.evaluate(d=>window.start(d),{scope,project,f:{label,license,hash,bytes:bytes.toString('base64')}});
    await run(page);
  } finally {await browser.close()}
}
await session(async page=>{
  for (const [id,{label}] of Object.entries(templates)) {
    await page.getByRole('button',{name:new RegExp(label)}).click();
    await page.waitForFunction(()=>!document.querySelector('button').disabled);
    const status=await page.getByRole('status').innerText();
    assert.ok(status.startsWith(label),status);
    const zip=Buffer.from(await page.evaluate(()=>window.zip),'base64');
    writeFileSync(join(dir,id+'.zip'),zip);
    copyFileSync(join(dir,id+'.zip'),join(dest,id+'.zip'));
    if(id==='industrial') assert.deepEqual(await page.evaluate(()=>window.negative()),
      [['Error: OUTSIDE_SAFE_AREA wide-title','Error: OVERLAP wide-title','Error: DENIED','Error: DENIED','Error: FRESH_PROJECT_REQUIRED','Error: square MIN_SIZE_VS_PROTECTED_SPACE','Error: STALE_BASE'],'brand1',true]);
    console.log(id,zip.length);
  }
});
await session(async page=>{
  for (const id of Object.keys(templates)) {
    const result=await page.evaluate(data=>window.open(data),readFileSync(join(dest,id+'.zip')).toString('base64'));
    assert.deepEqual(result,[Array(7).fill('2027.03.19'),Array(7).fill('2027.03.18')]);
    for (const [key] of channels) {
      const png=await page.evaluate(k=>window.render(k),key);
      writeFileSync(join(dest,id+'-'+key+'.png'),Buffer.from(png,'base64'));
    }
    console.log(id,'7 rendered');
  }
});