import {chromium} from 'playwright-core';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {samples} from '../C03/samples.mjs';
import {permissions} from '../D05/fixture.mjs';
import {packGraphic} from '../../../packages/graphic-engine/src/archive.ts';
import {proposeChannel} from '../../../packages/graphic-engine/src/constraints.ts';
import {master,access,guard,roles,channels} from '../E03/fixture.mjs';

const dir=mkdtempSync(join(tmpdir(),'F01-'));
console.log(dir);
const print=resolve('apps/workbench/src/v37/studio/print');
const local=execFileSync(process.execPath,[resolve('apps/workbench/scripts/build-print-review.mjs')],{encoding:'utf8'}).trim();
console.log(local);
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:join(dir,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  esbuild:{jsx:'automatic'},resolve:{alias:Object.fromEntries(['react','react-dom']
    .map(name=>[name,resolve('apps/workbench/node_modules',name)]))},
  build:{outDir:join(dir,'bundle'),lib:{entry:resolve('tests/v37/F01/mount.tsx'),formats:['iife'],name:'Mount',fileName:()=> 'app.js'}}});
execFileSync('python',['-c',`
from PIL import ImageCms,Image,ImageFilter
import cv2
from pathlib import Path
Path('source.icc').write_bytes(ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes())
for name,target in [('normal','KW37-F01'),('blur','KW37-F01'),('wrong','KW37-F02')]:
    page=Image.new('RGB',(1100,680),'#193454')
    code=Image.fromarray(cv2.QRCodeEncoder_create().encode(target)).resize((250,250),Image.Resampling.NEAREST)
    page.paste('white',(385,175,715,505))
    page.paste(code,(425,215))
    if name=='blur': page=page.filter(ImageFilter.GaussianBlur(14))
    page.save(name+'.png')
`],{cwd:dir});
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
try {
  const page=await browser.newPage();
  await page.context().setOffline(true);
  page.on('pageerror',e=>console.error(e));
  await page.addScriptTag({path:join(dir,'bundle/app.js')});
  const {label,license,hash,bytes}=samples[0];
  const {input,status}=proposeChannel(master,roles,channels.paper,access,guard);
  assert.equal(status,'PROPOSED');
  writeFileSync(join(dir,'master.zip'),packGraphic(input,access));
  const failures=await page.evaluate(d=>window.mount(d),{scope:permissions,
    f:{label,license,hash,bytes:bytes.toString('base64')},
    zip:readFileSync(join(dir,'master.zip')).toString('base64'),icc:readFileSync(join(dir,'source.icc')).toString('base64')});
  console.log(failures);
  assert.deepEqual(failures,['STALE_BASE','DENIED','DENIED','ICC_MISMATCH','DENIED','DENIED','STALE_BASE']);
  async function save(locator,file) {
    const pending=page.waitForEvent('download',{timeout:10000});
    await locator.click();
    const download=await pending.catch(async e=>{console.error(await page.locator('body').innerText());throw e});
    await download.saveAs(join(dir,file+'.pdf'));
  }
  await save(page.getByRole('button',{name:'下载审阅 PDF'}),'paper');
  const digest=createHash('sha256').update(readFileSync(join(dir,'paper.pdf'))).digest('hex');
  assert.deepEqual(await page.evaluate(()=>window.calls),[digest]);
  console.log(await page.getByRole('status').innerText());
  await page.goto(pathToFileURL(local).href);
  const file=page.locator('[name=art]');
  await file.setInputFiles(join(dir,'normal.png'));
  await page.getByRole('button',{name:'生成审阅 PDF'}).click();
  assert.equal(await page.locator('a').isVisible(),false);
  await page.getByRole('checkbox').check();
  await page.getByRole('button',{name:'生成审阅 PDF'}).click();
  await page.locator('output').filter({hasText:'原图应为'}).waitFor();
  for(const [key,value] of Object.entries({width:100,height:60,dpi:254,top:3,right:4,bottom:5,left:6}))
    await page.locator('[name='+key+']').fill(String(value));
  for(const name of ['normal','blur','wrong']) {
    await file.setInputFiles(join(dir,name+'.png'));
    assert.equal(await page.locator('a').isVisible(),false);
    await page.getByRole('button',{name:'生成审阅 PDF'}).click();
    await save(page.getByRole('link'),name);
  }
} finally { await browser.close(); }
execFileSync('python',['-B','-X','utf8',resolve('tests/v37/F01/check.py')],{cwd:dir,stdio:'inherit'});
