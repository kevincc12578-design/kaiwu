import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolveLocalChromiumPath} from '../../../packages/verifier/src/chromium.ts';
import {existsSync,mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';

import {decodePng,encodePng} from '../../../packages/graphic-engine/src/composite/png.ts';
import {input,rig,payloads,trusted} from './fixture.mjs';
import {bindSpatial} from '../../../apps/workbench/src/v37/motion/spatial/bind.ts';
import {reopen} from '../../../apps/workbench/src/v37/motion/edit.ts';

const out=mkdtempSync(join(tmpdir(),'mx06-'));
console.log(out);
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:join(out,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  esbuild:{jsx:'automatic'},
  resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},
  build:{outDir:out,lib:{entry:resolve('tests/v37/MX06/mount.tsx'),formats:['iife'],name:'Spatial',fileName:()=> 'app.js',cssFileName:'app'}}});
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
writeFileSync(join(out,'still.png'),png);
writeFileSync(join(out,'source.json'),JSON.stringify({input,rig,payloads,trusted,still}));
// Playwright's default focus emulation suppresses visibilitychange on tab switches.
const profile=join(out,'profile');
const local=resolveLocalChromiumPath();
assert.ok(local,'Set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH to full Chrome for tab visibility tests');
const executable=local.replace('chromium_headless_shell-','chromium-')
  .replace('chrome-headless-shell-win64','chrome-win64').replace('chrome-headless-shell.exe','chrome.exe');
assert.ok(existsSync(executable),executable);
const child=spawn(executable,
  ['--headless','--no-first-run','--disable-background-networking','--disable-sync','--disable-extensions',
    '--disable-default-apps','--remote-debugging-port=0','--user-data-dir='+profile,'--window-size=1200,1000','about:blank'],
  {windowsHide:true,stdio:'ignore'});
let browser;
try {
  let port;
  for(let i=0;i<100 && !port;i++) {
    await delay(100);
    try { port=Number(readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]); } catch {}
  }
  assert.ok(port);
  browser=await chromium.connectOverCDP('http://127.0.0.1:'+port,{noDefaults:true});
  const context=browser.contexts()[0];
  const page=context.pages()[0];
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(e)});
  page.setDefaultTimeout(4500);
  await page.route('**/*',r=>r.request().url()==='https://mx06.invalid/' ? r.fulfill({contentType:'text/html',
    body:'<!doctype html><meta charset="utf-8"><style>main,aside{width:960px;background:#f4f8fd}aside{position:absolute;top:0;left:0}</style><div id="root"></div>'}) : r.abort());
  await page.addInitScript(()=>{
    window.trace={contexts:0,draws:0,visibility:[]};
    const acquired=new Set();
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args){
      const gl=get.apply(this,args);
      if(gl && args[0].startsWith('webgl')) {
        acquired.add(gl);
        trace.contexts=acquired.size;
        window.gl=gl;
      }
      return gl;
    };
    const draw=WebGL2RenderingContext.prototype.drawArrays;
    WebGL2RenderingContext.prototype.drawArrays=function(...args){trace.draws++;return draw.apply(this,args)};
    document.addEventListener('visibilitychange',()=>trace.visibility.push(document.visibilityState));
  });
  const mode=m=>page.locator('main [data-mode='+m+']').waitFor({state:'attached'});
  const frame=n=>page.locator('main canvas[data-frame="'+n+'"]').waitFor();
  const trace=()=>page.evaluate(()=>window.trace);
  async function open(tamper=false,offline=false){
    await page.goto('https://mx06.invalid/');
    await page.addStyleTag({path:join(out,'app.css')});
    await page.addScriptTag({path:join(out,'app.js')});
    const args=JSON.parse(readFileSync(join(out,'source.json'),'utf8'));
    if(tamper) args.still.png[120]^=1;
    if (offline) await page.evaluate(()=>{HTMLCanvasElement.prototype.getContext=()=>null});
    await page.evaluate(args=>window.mount(args),args);
    await mode(tamper?'unverified':offline?'unavailable':'live');
  }
  async function capture(name) {
    const bytes=await page.getByTestId('kw37-spatial').first().screenshot();
    writeFileSync(join(out,name+'.png'),bytes);
    return (await decodePng(new Blob([bytes],{type:'image/png'}))).data;
  }
  await open();
  const first=await capture('frame0');
  const pixel=(x,y)=>[...first.slice((y*960+x)*4,(y*960+x)*4+3)];
  assert.deepEqual(pixel(250,240),[255,150,61]);
  assert.notDeepEqual(pixel(290,240),pixel(250,240)); // subtracted hole
  assert.notDeepEqual(pixel(350,240),pixel(250,240)); // half mask
  await page.evaluate(()=>toggle(true));
  await page.locator('aside [data-mode=busy]').waitFor();
  await page.evaluate(()=>toggle(false));
  assert.equal((await trace()).contexts,1);
  const slider=page.getByLabel('帧位置');

  await slider.press('ArrowRight');
  await frame(1);
  await page.evaluate(()=>seek(30));
  await frame(30);
  const middle=await capture('frame30');
  assert.notEqual(hash(middle),hash(first));
  await page.locator('main').evaluate(el=>el.style.transform='translateY(2000px)');
  await mode('paused');
  const paused=await trace();
  await page.evaluate(()=>seek(45));
  await page.waitForTimeout(100);
  assert.equal((await trace()).draws,paused.draws);
  await page.locator('main').evaluate(el=>el.style.transform='');
  await frame(45);
  assert.equal((await trace()).draws,paused.draws+2);
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false});
  const {targetInfo:{browserContextId}}=await cdp.send('Target.getTargetInfo');
  const browserSession=await browser.newBrowserCDPSession();
  await browserSession.send('Target.createTarget',{browserContextId,url:'about:blank',newWindow:false,background:false});
  const other=context.pages()[1] ?? await context.waitForEvent('page',{timeout:2000});
  await other.bringToFront();
  await mode('paused');
  assert.equal(await page.evaluate(()=>document.visibilityState),'hidden');
  const hidden=await trace();
  await page.evaluate(()=>seek(56));
  await page.waitForTimeout(150);
  assert.equal((await trace()).draws,hidden.draws);
  await page.bringToFront();
  await other.close();
  await frame(56);
  assert.equal((await trace()).draws,hidden.draws+2);
  assert.deepEqual((await trace()).visibility,['hidden','visible']);
  await page.emulateMedia({reducedMotion:'reduce'});
  await mode('reduced');
  const reduced=await trace();
  await page.evaluate(()=>seek(60));
  assert.equal(hash(await capture('reduced')),hash(data));
  assert.equal((await trace()).draws,reduced.draws);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await frame(60);
  await capture('frame60');
  const before=await trace();
  const loss=await page.evaluate(()=>new Promise(resolve=>{
    const ext=gl.getExtension('WEBGL_lose_context');
    const renderer=gl.getExtension('WEBGL_debug_renderer_info');
    const device=renderer && gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL);
    const start=performance.now();
    gl.canvas.addEventListener('webglcontextlost',()=>requestAnimationFrame(()=>{
      const image=document.querySelector('main img');
      resolve({device,ms:performance.now()-start,visible:image.complete && image.getBoundingClientRect().width===960});
    }),{once:true});
    ext.loseContext();
  }));
  await mode('lost');
  assert.ok(loss.visible && loss.ms<=300);
  await page.evaluate(()=>seek(90));
  assert.equal(hash(await capture('lost')),hash(data));
  const after=await trace();
  assert.equal(after.draws,before.draws);
  assert.equal(after.contexts,1);
  await open();
  await page.evaluate(()=>seek(30));
  await frame(30);
  assert.equal(hash(await capture('reopened')),hash(middle));
  await open(false,true);
  assert.equal(hash(await capture('unavailable')),hash(data));
  await open(true);
  assert.equal((await trace()).contexts,0);
  assert.deepEqual(errors,[]);
  const record={browser:browser.version(),loss,paused,hidden,reduced,before,after,sourceHash,still:still.sha256,
    frame30:hash(middle),fallbackPixels:hash(data)};
  writeFileSync(join(out,'record.json'),JSON.stringify(record,null,2));
  console.log('PASS',record);
} finally {
  if (browser?.isConnected()) {
    const session=await browser.newBrowserCDPSession();
    await session.send('Browser.close').catch(()=>{});
    await browser.close();
    await delay(300);
  }
  if(child.exitCode===null) child.kill();
}
