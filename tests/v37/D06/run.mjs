import {chromium} from 'playwright-core';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {samples} from '../C03/samples.mjs';

const out=mkdtempSync(join(tmpdir(),'D06-'));
console.log(out);
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:join(out,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  esbuild:{jsx:'automatic'},resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},
  build:{outDir:out,lib:{entry:resolve('tests/v37/D06/mount.tsx'),formats:['iife'],name:'Replay',fileName:()=> 'app.js'}}});
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const data=p=>readFileSync(p).toString('base64');
const base='docs/v37/evidence/D01/comparison/';
const {hash,label,license,bytes}=samples[0];
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
try {
  const page=await browser.newPage({viewport:{width:1350,height:690}});
  page.setDefaultTimeout(5000);
  const errors=[],requests=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(e)});
  await page.route('**/*',r=>{requests.push(r.request().url());return r.abort()});
  await page.setContent('<style>body{font:16px Microsoft Yahei;color:#172338;margin:24px}button,select,input,textarea{font:inherit}button{padding:5px}</style><div id="root"></div>');
  await page.addScriptTag({path:join(out,'app.js')});
  await page.evaluate(x=>window.mount(x),{p:read('tests/v37/R01/cases.json').docs.Project,
    eu:read('apps/workbench/templates/v34/v34-defined-aurora/contract.json'),pin:read('tests/v37/K02/cases.json').docs.p,
    file:{hash,label,license,data:bytes.toString('base64')},manifest:data(base+'layers.json'),
    planes:['000.png','001.png'].map(n=>data(base+n)),
    voice:read('tests/fixtures/media/manifest.json').cases.find(c=>c.id==='voice-01'&&c.split==='development'),
    audio:data('tests/fixtures/media/cohort/voice-01.wav')});
  const codes=await page.evaluate(()=>window.probe());
  assert.deepEqual(codes,['DENIED','DENIED','DENIED','ASSET_MISMATCH','CONFLICT','STALE_BASE','DENIED','RECHECK_REQUIRED','INVALID_MAPPING','NEED_REASON','STALE_BASE','NEED_EVIDENCE','RECHECK_REQUIRED']);
  await page.getByLabel('主标题').fill('精密轴承');
  await page.getByText('生成三版草图').click();
  await page.getByText('参数优先',{exact:true}).click();
  assert.equal(await page.locator('button[aria-pressed]').count(),3);
  await page.getByText('查看来源 correction').click();
  assert.deepEqual(await page.evaluate(()=>window.located.d.source.spanUs),[3823537,7376916]);
  await page.getByLabel('选版理由').fill('采购观众需远距离先看展位，再辨认轴承。');
  await page.screenshot({path:join(out,'choices.png'),fullPage:true});
  await page.getByText('提交重构提案').dblclick();
  await page.getByText('提案已提交',{exact:false}).waitFor();
  const {rec,layers,boards,text,originals,keep}=await page.evaluate(()=>window.result);
  assert.equal(await page.evaluate(()=>window.calls),1);
  assert.equal(boards.length,2);
  assert.equal(rec.index,1);
  assert.equal(keep,'original');
  assert(originals);
  assert.equal(text.source.text,'B-26');
  for(const role of ['logo','product']){
    assert(layers.some(l=>l.id===rec[role].from && l.boardId===rec.splitBoard));
    assert(layers.some(l=>l.id===rec[role].to && l.locked && l.assetIds[0]===rec[role].asset));
  }
  assert(layers.some(l=>l.id===rec.parameter.to && l.locked && l.businessRefs[0]==='decision'));
  assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
  writeFileSync(join(out,'selection.json'),JSON.stringify({codes,rec},null,2));
  console.log('PASS: 13 refusals, portrait and rollback, Chrome selection + C06 locate + one proposal + ZIP reopen');
}finally{await browser.close()}
