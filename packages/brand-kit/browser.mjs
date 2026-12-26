// Run from repo root with TEMP and TMP pointing at an isolated evidence directory.
import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const root = resolve('apps/workbench');
const { build } = createRequire(join(root,'package.json'))('vite');
const out = await mkdtemp(join(tmpdir(),'brand-'));
console.log(out);
const entry = join(root,'brand-test.tsx').replaceAll('\\','/');
await build({
  root, configFile:false, publicDir:false, cacheDir:join(out,'cache'),
  esbuild:{jsx:'automatic'},
  plugins:[{
    name:'test-fixture',
    resolveId(id) { if (id.replaceAll('\\','/')===entry) return entry; },
    load(id) {
      if (id!==entry) return;
      return `
        import {createRoot} from 'react-dom/client';
        import {BrandPanel} from './src/v37/studio/brand/BrandPanel';
        import {loadBrand} from './src/v37/studio/brand/library';
        import {sha256Hex} from '../../packages/core-contracts/src/hash';
        const projectId = location.search.slice(1) || 'alpha';
        const images = new Map();
        for (const id of ['pine','rain']) {
          const canvas = document.createElement('canvas');
          canvas.width=144;
          canvas.height=72;
          const ctx=canvas.getContext('2d');
          ctx.fillStyle=id==='pine'?'#226655':'#ab3100';
          for (let i=0;i<3;i++) {
            ctx.beginPath();
            if (id==='pine') ctx.rect(i*40+8,32-i*12,32,32+i*12);
            else ctx.arc(i*40+24,36,10+i*4,0,Math.PI*2);
            ctx.fill();
          }
          images.set(id,Uint8Array.from(atob(canvas.toDataURL().split(',')[1]),c=>c.charCodeAt(0)));
        }
        const context = {projectId,revision:3,canWrite:true,authorize:()=>true,permits:()=>true,
          logos:['pine','rain'].map(id=>({projectId,baseRev:2,width:144,height:72,
            asset:{id,bytes:images.get(id).length,sha256:sha256Hex(images.get(id)),mime:'image/png',
            sourceRef:'origin',licenseRef:'mark-use',scope:['design']}}))};
        window.lookup=(id,v)=>loadBrand('fixture',context,id,v);
        const readLogo = async (_,id)=>images.get(location.hash==='#wrong'?'rain':id);
        createRoot(document.getElementById('root')).render(<BrandPanel workspace="fixture" context={context} readLogo={readLogo}/>);
      `;
    }
  }],
  build:{outDir:out,emptyOutDir:false,rollupOptions:{input:entry,output:{
    entryFileNames:'main.js',assetFileNames:'main[extname]'
  }}}
});
const server = createServer(async (req,res)=>{
  const path = req.url.split('?')[0];
  if (path==='/') return res.end('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/main.css"><main id="root" style="width:390px;font:14px sans-serif"></main><script type="module" src="/main.js"></script>');
  if (!['/main.js','/main.css'].includes(path)) return res.writeHead(404).end();
  res.setHeader('Content-Type',path.endsWith('js')?'text/javascript':'text/css');
  res.end(await readFile(join(out,path)));
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const url = 'http://127.0.0.1:'+server.address().port;
const launch = () => chromium.launchPersistentContext(join(out,'profile'),{
  channel:'chrome',headless:true,viewport:{width:440,height:1060}
});
let browser;
try {
  browser = await launch();
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  page.on('pageerror',console.error);
  await page.goto(url);
  const input = (p,key) => p.locator('[name="'+key+'"]');
  async function add(id,name,index,primary) {
    for (const [k,v] of Object.entries({id,name,width:'72',space:'16',primary,font:'虚构圆体',
      license:'design-license',usage:'内部排版',expiry:'2040-01-01T00:00:00Z'})) await input(page,k).fill(v);
    await input(page,'logo').selectOption({index});
    await page.getByText('保存草稿').click();
    await page.getByText(name+' · v1').waitFor();
  }
  await add('mist','雾屿工坊',1,'#226655');
  await add('tide','潮汐织造',2,'#ab3100');
  const other = await browser.newPage();
  other.setDefaultTimeout(4000);
  await other.goto(url);
  for (const p of [other,page]) await p.getByText('雾屿工坊 · v1').click();
  await input(page,'width').fill('88');
  await page.getByText('保存草稿').click();
  await page.getByText('雾屿工坊 · v2').waitFor();
  await other.getByText('保存草稿').click();
  await other.getByText(/版本冲突/).waitFor();
  await browser.close();
  browser = await launch();
  const reopened = await browser.newPage();
  reopened.setDefaultTimeout(4000);
  await reopened.goto(url);
  await reopened.getByText('雾屿工坊 · v2').waitFor();
  assert.equal(await reopened.evaluate(async()=> (await window.lookup('mist',2)).minWidthPx),88);
  assert.equal(await reopened.evaluate(async()=> (await window.lookup('mist',1)).minWidthPx),72);
  assert.equal(await reopened.evaluate(async()=> (await window.lookup('tide',1)).logoId),'rain');
  await reopened.locator('img').nth(1).waitFor();
  assert.deepEqual(await reopened.locator('img').evaluateAll(imgs=>imgs.map(i=>i.naturalWidth)),[144,144]);
  await reopened.screenshot({path:join(out,'reopen.png'),fullPage:true});
  await reopened.goto(url+'#wrong');
  await reopened.reload();
  await reopened.getByText(/标志读取或校验失败/).waitFor();
  await reopened.goto(url+'?beta');
  await reopened.locator('fieldset:enabled').waitFor();
  assert.equal(await reopened.locator('article').count(),0);
  await assert.rejects(reopened.evaluate(()=>window.lookup('mist',1)),/MISSING_BRAND/);
  await reopened.clock.setFixedTime(new Date('2040-01-01T00:00:00Z'));
  await reopened.goto(url);
  await reopened.getByText(/品牌许可已过期/).first().waitFor();
  assert.equal(await reopened.locator('img').count(),0);
  await assert.rejects(reopened.evaluate(()=>window.lookup('mist',2)),/LICENSE_EXPIRED/);
  await reopened.screenshot({path:join(out,'expired.png'),fullPage:true});
  await writeFile(join(out,'result.txt'),'PASS: two brands, conflict, restart, pinned history, project isolation, expiry');
  console.log('PASS');
} finally {
  await browser?.close();
  server.close();
}
