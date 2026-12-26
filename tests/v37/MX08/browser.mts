import {source,bytes,anchors,links,open} from './fixture.mts';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolveLocalChromiumPath} from '../../../packages/verifier/src/chromium.ts';
import {mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {spawn,execFileSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';

import {decodePng,encodePng} from '../../../packages/graphic-engine/src/composite/png.ts';
import {input,rig,payloads,trusted} from '../MX06/fixture.mjs';
import {bindSpatial} from '../../../apps/workbench/src/v37/motion/spatial/bind.ts';
import {reopen} from '../../../apps/workbench/src/v37/motion/edit.ts';

const out=mkdtempSync(join(tmpdir(),'mx08-'));
console.log(out);
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:join(out,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  esbuild:{jsx:'automatic'},
  resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},
  build:{outDir:out,lib:{entry:resolve('tests/v37/MX08/mount.tsx'),formats:['iife'],name:'Spatial',fileName:()=> 'app.js',cssFileName:'app'}}});
input.doc.project.timelines[0].durationUs=8000000;
const sourceHash=bindSpatial(reopen(JSON.stringify(input),{...trusted,
  authorize:(p,id)=>trusted.grants[p]?.includes(id) ?? false}),rig,payloads).sourceHash;
// Original static test card, with a separate Node-side pin and no external assets.
const data=new Uint8Array(960*480*4);
for(let y=0;y<480;y++) for(let x=0;x<960;x++) {
  const dx=Math.abs(x-480),dy=Math.abs(y-160);
  const sun=dx<84 && dy<84 && dx+dy<124 && Math.max(dx,dy)>18;
  const ridge=y<390 && y>Math.min(150+Math.abs(x-380)*1.24,190+Math.abs(x-590)*1.4);
  data.set(sun?[255,150,61,255]:ridge?[24,70,140,255]:[244,248,253,255],(y*960+x)*4);
}
const png=new Uint8Array(await (await encodePng({width:960,height:480,data})).arrayBuffer());
const hash=b=>createHash('sha256').update(b).digest('hex');
const still={sourceHash,sha256:hash(png),png:[...png]};

const executablePath=resolveLocalChromiumPath().replace('chromium_headless_shell-','chromium-')
  .replace('chrome-headless-shell-win64','chrome-win64').replace('chrome-headless-shell.exe','chrome.exe');
// Default Playwright focus emulation suppresses the native hidden transition.
const profile=join(out,'profile');
const child=spawn(executablePath,['--headless','--no-first-run','--disable-background-networking',
  '--disable-sync','--disable-extensions','--disable-default-apps','--remote-debugging-port=0',
  '--user-data-dir='+profile,'--window-size=1100,1200','about:blank'],{windowsHide:true,stdio:'ignore'});
let browser;
try {
  let port;
  for(let i=0;i<100&&!port;i++) {
    await delay(100);
    try {port=Number(readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0])} catch {}
  }
  assert.ok(port);
  browser=await chromium.connectOverCDP('http://127.0.0.1:'+port,{noDefaults:true});
  const context=browser.contexts()[0];
  const page=context.pages()[0];
  const cdp=await context.newCDPSession(page);
  const captures=[];
  cdp.on('Page.screencastFrame',({data,metadata,sessionId})=>{
    const file='shot-'+captures.length+'.jpg';
    writeFileSync(join(out,file),Buffer.from(data,'base64'));
    captures.push({file,time:metadata.timestamp});
    cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
  });
  await cdp.send('Page.startScreencast',{format:'jpeg',quality:90});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e)); console.error(e)});
  await page.route('**/*',r=>{
    if (r.request().url()==='https://mx08.invalid/font') return r.fulfill({body:bytes});
    if (r.request().url()==='https://mx08.invalid/') return r.fulfill({contentType:'text/html',
      body:'<!DOCTYPE html><meta charset="utf-8"><div id="root"></div>'});
    return r.abort();
  });
  await page.addInitScript(()=>{
    window.trace={draws:0,visibility:[],callbacks:0};
    const draw=WebGL2RenderingContext.prototype.drawArrays;
    WebGL2RenderingContext.prototype.drawArrays=function(...args){
      window.gl=this;
      trace.draws++;
      return draw.apply(this,args);
    };
    const request=window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame=cb=>request(t=>{trace.callbacks++; cb(t)});
    document.addEventListener('visibilitychange',()=>trace.visibility.push(document.visibilityState));
  });
  const mode=m=>page.locator('[data-mode='+m+']').waitFor({state:'attached'});
  const frame=n=>page.locator('canvas[data-frame="'+n+'"]').waitFor();
  const trace=()=>page.evaluate(()=>window.trace);
  const capture=async name=>{
    const screenshot=await page.locator('main').screenshot();
    writeFileSync(join(out,name+'.png'),screenshot);
    return decodePng(new Blob([screenshot],{type:'image/png'}));
  };
  const args={source,trusted,links,anchors,hash:hash(bytes),input,rig,payloads,still};
  writeFileSync(join(out,'source.json'),JSON.stringify(args));
  async function mount() {
    await page.goto('https://mx08.invalid/');
    await page.addScriptTag({path:join(out,'app.js')});
    await page.evaluate(args=>window.mount(args),JSON.parse(readFileSync(join(out,'source.json'),'utf8')));
    await mode('live');
  }
  await mount();
  const measures=[];
  const slider=page.getByLabel('帧位置');
  let mark,original;
  for (const v of open()) {
    const {id,width,height}=v.board;
    await page.getByRole('button',{name:id}).click();
    for (const [key,n] of [['Home',0],['ArrowRight',1],['End',239]]) {
      await slider.press(key);
      await frame(n);
      const png=await capture(id+'-'+n);
      original??=png.data;
      assert.deepEqual([png.width,png.height],[width,height]);
      const patch=Buffer.concat(Array.from({length:44},(_,i)=>
        png.data.slice(((25+i)*width+48)*4,((25+i)*width+419)*4)));
      mark??=hash(patch);
      assert.equal(hash(patch),mark);
      const rects=await page.locator('[data-field]').evaluateAll(nodes=>nodes.map(node=>{
        const r=node.getBoundingClientRect(),root=node.closest('svg').getBoundingClientRect();
        return [node.dataset.field,r.x-root.x,r.y-root.y,r.width,r.height];
      }));
      for (const [field,x,y,w,h] of rects) {
        const box=v.frame(n).boxes[field];
        assert.ok([x-box.x,y-box.y,w-box.width,h-box.height].every(d=>Math.abs(d)<.1),
          JSON.stringify({field,box,x,y,w,h}));
      }
      measures.push({id,n,hash:hash(png.data),rects});
    }
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await mode('reduced');
  const reduced=await capture('reduced');
  const before=await trace();
  await slider.press('Home');
  await page.waitForTimeout(120);
  assert.equal((await trace()).draws,before.draws);
  assert.equal(hash((await capture('still')).data),hash(reduced.data));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await frame(0);
  await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false});
  const {targetInfo:{browserContextId}}=await cdp.send('Target.getTargetInfo');
  const session=await browser.newBrowserCDPSession();
  await session.send('Target.createTarget',{browserContextId,url:'about:blank',newWindow:false,background:false});
  const other=context.pages()[1] ?? await context.waitForEvent('page');
  await other.bringToFront();
  await mode('paused');
  const hidden=await trace();
  await page.evaluate(()=>seek(42));
  await page.waitForTimeout(150);
  assert.equal((await trace()).draws,hidden.draws);
  await page.bringToFront();
  await other.close();
  await frame(42);
  const resumed=await trace();
  assert.deepEqual(resumed.visibility,['hidden','visible']);
  await page.evaluate(()=>gl.getExtension('WEBGL_lose_context').loseContext());
  await mode('lost');
  await page.locator('main img').waitFor();
  assert.equal(await page.locator('main img').evaluate(async el=>{
    const buf=await (await fetch(el.src)).arrayBuffer();
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256',buf))].map(x=>x.toString(16).padStart(2,'0')).join('');
  }),still.sha256);
  await capture('fallback');
  const lost=await trace();
  await mount();
  await page.getByRole('button',{name:'main'}).click();
  await slider.press('Home');
  await frame(0);
  const reopened=(await capture('reopened')).data;
  // Chromium may round the translucent WebGL backing layer by one level.
  // Require exact equality outside it, including every text and lock pixel.
  const p=open()[0].frame(0).boxes.product;
  let changedChannels=0,maxDelta=0;
  assert.equal(reopened.length,original.length);
  for(let i=0;i<reopened.length;i++) {
    const delta=Math.abs(original[i]-reopened[i]);
    if(!delta) continue;
    const x=Math.floor(i/4)%960,y=Math.floor(i/(960*4));
    assert.ok(x>=Math.floor(p.x)&&x<p.x+p.width&&y>=Math.floor(p.y)&&y<p.y+p.height);
    changedChannels++;
    maxDelta=Math.max(maxDelta,delta);
  }
  assert.ok(maxDelta<=1);
  assert.deepEqual(errors,[]);
  const record={browser:browser.version(),measures,mark,before,hidden,resumed,lost,still:still.sha256,
    reopen:{hash:hash(reopened),changedChannels,maxDelta}};
  writeFileSync(join(out,'record.json'),JSON.stringify(record,null,2));
  await cdp.send('Page.stopScreencast');
  assert.ok(captures.length>2);
  writeFileSync(join(out,'shots.txt'),captures.map(({file,time},i)=>
    'file '+file+'\nduration '+Math.max(.04,(captures[i+1]?.time??time+.3)-time)).join('\n'));
  execFileSync('ffmpeg',['-loglevel','error','-f','concat','-i','shots.txt','-vf',
    'pad=ceil(iw/2)*2:ceil(ih/2)*2','-pix_fmt','yuv420p','replay.mp4'],{cwd:out});
  console.log('PASS',measures.length,mark,before,hidden,resumed,lost);
} finally {
  if(browser?.isConnected()){
    const session=await browser.newBrowserCDPSession();
    await session.send('Browser.close').catch(()=>{});
    await browser.close();
    await delay(300);
  }
  if(child.exitCode===null) child.kill();
}
