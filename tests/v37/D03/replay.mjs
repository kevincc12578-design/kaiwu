import {chromium} from 'playwright-core';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

const out=mkdtempSync(join(tmpdir(),'D03-'));
console.log(out);
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:join(out,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  esbuild:{jsx:'automatic'},
  resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},
  build:{outDir:out,lib:{entry:resolve('tests/v37/D03/mount.tsx'),formats:['iife'],name:'Replay',fileName:()=> 'app.js',cssFileName:'app'}}});
const pillow=mode=>execFileSync('python',['tests/v37/D03/pixels.py',out,mode],{stdio:'inherit'});
pillow('setup');
const bytes=file=>[...readFileSync(join(out,file))];
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const data={docs:read('tests/v37/R01/cases.json').docs,eu:read('apps/workbench/templates/v34/v34-defined-aurora/contract.json'),
  source:bytes('original.png'),candidate:bytes('candidate.png')};
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
try {
  const errors=[],requests=[];
  async function open() {
    const page=await browser.newPage({viewport:{width:390,height:920}});
    page.setDefaultTimeout(5000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
    await page.context().setOffline(true);
    await page.setContent('<!doctype html><meta charset="UTF-8"><div id="root"></div>');
    await page.addStyleTag({path:join(out,'app.css')});
    await page.addScriptTag({path:join(out,'app.js')});
    return page;
  }
  const page=await open();
  assert.deepEqual(await page.evaluate(()=>window.checkHole()),[199,199,199,199,0,0,0,0,199,199,199,199]);
  const {rect,hole,rejected}=await page.evaluate(d=>window.mount(d),data);
  const report={rejected};
  for(const [name,r] of Object.entries({rect,hole})) {
    for(const file of ['crop','mask','diff','final']) {
      writeFileSync(join(out,name+'-'+file+'.png'),Buffer.from(r[file]));
    }
    const hash=key=>createHash('sha256').update(Buffer.from(r[key])).digest('hex');
    assert.equal(hash('final'),r.change.sha256);
    assert.equal(hash('crop'),r.evidence.sourceHash);
    report[name]={change:r.change,evidence:r.evidence};
  }
  assert.equal(rejected.length,19);
  writeFileSync(join(out,'checks.json'),JSON.stringify(report,null,2));
  pillow('verify');
  for(const [key,value] of Object.entries({'左':16,'上':12,'宽':16,'高':12,'向外羽化':2}))
    await page.getByLabel(key,{exact:true}).fill(String(value));
  await page.getByText('裁切授权区域').click();
  await page.locator('input[type=file]').setInputFiles(join(out,'candidate.png'));
  const compose=page.getByText('合成预览',{exact:true});
  assert.equal(await compose.isDisabled(),true);
  await page.getByRole('checkbox').check();
  await compose.click();
  await page.getByText('交给工程审阅').click();
  await page.waitForFunction(()=>!!window.review);
  assert.deepEqual(await page.evaluate(()=>window.review),rect.evidence);
  await page.screenshot({path:join(out,'review.png'),fullPage:true});
  await page.getByText('放弃预览').click();
  assert.equal(await page.getByRole('status').count(),0);
  await page.close();
  const reopened=await open();
  const proof=read(join(out,'checks.json')).rect;
  const result=await reopened.evaluate(d=>window.mount(d),{...data,reopen:{...proof.change,bytes:bytes('rect-final.png')}});
  assert.deepEqual(result,{inspect:proof.evidence.lockedHash,decoded:64});
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests,[]);
  console.log('PASS: offline panel, reopened object and PNG, two pixel comparisons, 19 rejection checks, zero HTTP');
} finally { await browser.close(); }
