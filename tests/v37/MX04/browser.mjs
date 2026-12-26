import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdtempSync,readFileSync,writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join,resolve } from 'node:path';
import assert from 'node:assert/strict';
import { initial,trusted } from '../MX03/fixture.mjs';
import { resolveLocalChromiumPath } from '../../../packages/verifier/src/chromium.ts';

const out=mkdtempSync(join(process.env.ORCA_CHAT_SCRATCH_DIR,'MX04-'));
process.env.TEMP=process.env.TMP=out;
console.log(out);
const file=name=>join(out,name);
const save=(name,data)=>writeFileSync(file(name),JSON.stringify(data,null,2)+'\n');
const hash=b=>createHash('sha256').update(b).digest('hex');
execFileSync('powershell',['-NoProfile','-File','tests/v37/MX04/voice.ps1',out]);
const ff=(...args)=>execFileSync('ffmpeg',['-v','error',...args]);
const decode=path=>new Int16Array(Uint8Array.from(ff('-i',path,'-ar','24000','-ac','1','-f','s16le','-')).buffer);
const mix=new Int16Array(8*24000);
const starts=[400,3200,5600];
const first=a=>a.findIndex(x=>Math.abs(x)>150);
for(const [i,start] of starts.entries()){
  const pcm=decode(file(i+'.wav'));
  const onset=first(pcm);
  assert(onset>=0 && pcm.length-onset<((starts[i+1]??8000)-start)*24);
  mix.set(pcm.subarray(onset),start*24);
}
writeFileSync(file('mix.raw'),Buffer.from(mix.buffer));
ff('-f','s16le','-ar','24000','-ac','1','-i',file('mix.raw'),file('voice.wav'));
const decoded=decode(file('voice.wav'));
assert.deepEqual(decoded,mix);
const onsets=starts.map(s=>s-200+first(decoded.subarray((s-200)*24))/24);
assert.deepEqual(onsets,starts);
const voice=readFileSync(file('voice.wav'));
const asset={sha256:hash(voice),bytes:voice.length};
const font=readFileSync(join(process.env.WINDIR,'Fonts','simhei.ttf'));
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:file('cache'),define:{'process.env.NODE_ENV':'"production"'},
  esbuild:{jsx:'automatic'},
  resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},
  build:{outDir:file('dist'),lib:{entry:resolve('tests/v37/MX04/mount.tsx'),formats:['iife'],name:'Replay',fileName:()=> 'app.js',cssFileName:'app'}}});
const browser=await chromium.launch({executablePath:resolveLocalChromiumPath(),args:['--disable-background-networking']});
try {
  const size={width:1080,height:910};
  const context=await browser.newContext({viewport:size,recordVideo:{dir:out,size}});
  const page=await context.newPage();
  page.setDefaultTimeout(5500);
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(e)});
  await page.route('**/*',r=>{
    const url=r.request().url();
    if(url==='https://mx04.invalid/font') return r.fulfill({body:font});
    if(url==='https://mx04.invalid/voice') return r.fulfill({body:voice,contentType:'audio/wav'});
    if(url==='https://mx04.invalid/') return r.fulfill({contentType:'text/html',
      body:'<!DOCTYPE html><meta charset="UTF-8"><div id="root"></div>'});
    return r.abort();
  });
  const poster=page.locator('[data-poster]');
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  async function open(doc,delay=false) {
    await page.goto('https://mx04.invalid/');
    await page.addStyleTag({path:file('dist/app.css')});
    await page.addScriptTag({path:file('dist/app.js')});
    await page.evaluate(args=>window.mount(...args),[doc,trusted,hash(font),asset,delay]);
    await poster.waitFor();
    await page.waitForFunction(()=>document.querySelector('audio')?.readyState>=2);
  }
  const measures=[];
  async function run(name,rate,start,resize=false) {
    await page.evaluate(async([rate,start])=>{
      const a=document.querySelector('audio');
      a.playbackRate=rate;
      a.currentTime=start;
      await new Promise(r=>a.addEventListener('seeked',r,{once:true}));
      window.rows=[];
      const svg=document.querySelector('[data-poster]');
      const record=()=>{
        const texts=[...svg.querySelectorAll('[data-field]')].map(g=>{
          const box=[...g.querySelectorAll('text')].map(t=>t.getBoundingClientRect());
          return [Math.min(...box.map(b=>b.left)),Math.min(...box.map(b=>b.top)),
            Math.max(...box.map(b=>b.right)),Math.max(...box.map(b=>b.bottom))];
        });
        const b=svg.getBoundingClientRect();
        const lamp=svg.querySelector('[data-product] path').parentNode.parentNode;
        const body=lamp.querySelector('rect').getBoundingClientRect();
        const shade=lamp.querySelector('path').getBoundingClientRect();
        const inside=texts.length===5 && texts.every(([l,t,r,d])=>l>=b.left && t>=b.top && r<=b.right && d<=b.bottom &&
          (r<=shade.left || l>=shade.right || d<=shade.top || t>=body.bottom));
        const separate=texts.every(([l,t,r,d],i)=>texts.slice(i+1).every(([x,y,z,w])=>l>=z||r<=x||d<=y||t>=w));
        window.rows.push({ms:a.currentTime*1000,frame:+svg.dataset.poster,
          accent:+svg.dataset.accent,caption:svg.querySelector('[data-caption]')?.dataset.caption,
          width:b.width,inside,separate});
      };
      window.observer=new MutationObserver(record);
      window.observer.observe(svg,{attributes:true,attributeFilter:['data-poster']});
      await a.play();
    },[rate,start]);
    if(resize){
      await page.waitForFunction(()=>document.querySelector('audio').currentTime>1);
      await click('切换尺寸');
      await page.waitForFunction(()=>document.querySelector('audio').currentTime>1.8);
      await page.evaluate(()=>document.querySelector('audio').pause());
      await page.waitForTimeout(100);
      const paused=await poster.getAttribute('data-poster');
      await page.waitForTimeout(180);
      assert.equal(await poster.getAttribute('data-poster'),paused);
      await page.evaluate(()=>document.querySelector('audio').play());
    }
    await page.waitForFunction(ms=>document.querySelector('audio').currentTime*1000>ms,start===0?6400:3950,{timeout:11000});
    const rows=await page.evaluate(()=>{
      document.querySelector('audio').pause();
      window.observer.disconnect();
      return window.rows;
    });
    save(name+'.json',rows);
    const offset=rows.find(r=>r.accent)?.ms-onsets[1];
    const captions=['环照，桌面灯。','六月十八日。','展位，B 十二。'].map((s,i)=>
      rows.find(r=>r.caption===s)?.ms-onsets[i]);
    const widths=[...new Set(rows.map(r=>r.width))];
    console.log(name,rows.length,offset,captions,widths);
    measures.push({name,rate,start,frames:rows.length,offset,captions,widths});
    assert(rows.length>10 && rows.every(r=>r.inside && r.separate));
    if(resize) assert.equal(widths.length,2);
    assert(Number.isFinite(offset));
    if(name==='late') assert(offset>80);
    else assert(Math.abs(offset)<=80);
    for(const delta of start===0?captions:[captions[1]]) assert(Math.abs(delta)<=80);
  }

  await open(initial,true);
  save('late-source.json',await page.evaluate(()=>window.saved));
  await run('late',1,2.75);
  await page.locator('summary').click();
  await click('accent · date');
  await page.locator('input[name=time]').fill('3200000');
  await page.locator('input[name=value]').fill('1');
  await click('写入关键帧');
  await click('保存动画');
  await page.waitForFunction(()=>window.saved.motion.revision===8);
  save('source.json',await page.evaluate(()=>window.saved));
  await open(JSON.parse(readFileSync(file('source.json'))));
  await run('live',1,0,true);
  await run('seek',1.25,2.5);
  await poster.screenshot({path:file('portrait.png')});
  await click('切换尺寸');
  await run('replay',1,0);
  await page.locator('summary').click();
  await page.getByLabel('帧位置').press('End');
  await page.waitForFunction(()=>document.querySelector('[data-poster]').dataset.poster==='239');
  await page.getByLabel('帧位置').press('Home');
  await page.waitForFunction(()=>document.querySelector('[data-poster]').dataset.poster==='0');
  await poster.screenshot({path:file('landscape.png')});
  await click('静态稿');
  await page.locator('[data-poster=still]').waitFor();
  const still=await poster.screenshot({path:file('still.png')});
  await click('静态稿');
  await click('切换配音源');
  await page.locator('[data-poster=still]').waitFor();
  assert.equal(hash(await poster.screenshot()),hash(still));
  await click('切换配音源');
  await page.waitForFunction(()=>document.querySelector('audio')?.readyState>=2);
  await page.evaluate(()=>document.querySelector('audio').play());
  await page.waitForFunction(()=>document.querySelector('audio').currentTime>.45);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('[data-poster=still]').waitFor();
  assert.equal(await page.locator('audio').count(),0);
  assert.equal(hash(await poster.screenshot()),hash(still));
  await click('切换尺寸');
  const reduced=await poster.screenshot({path:file('reduced.png')});
  await page.evaluate(()=>{
    window.changes=0;
    new MutationObserver(()=>window.changes++).observe(document.querySelector('[data-poster]'),
      {attributes:true,childList:true,subtree:true});
  });
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(()=>window.changes),0);
  assert.equal(hash(await poster.screenshot()),hash(reduced));
  // Independently decode the locked lettering regions, excluding the animated underline.
  const pixels=path=>execFileSync('ffmpeg',['-v','error','-i',file(path+'.png'),'-f','rawvideo','-pix_fmt','rgb24','-'],
    {maxBuffer:3000000});
  for(const [dynamic,fallback,width,scale,dateY] of [
    ['landscape','still',960,1,295],['portrait','reduced',432,.8,700]]){
    const a=pixels(dynamic),b=pixels(fallback);
    assert.equal(a.length,width*(width===960?540:768)*3);
    for(const [top,h] of [[25,44],[dateY,80],[dateY+101,56]]){
      let ink=0;
      for(let y=Math.ceil(top*scale);y<Math.floor((top+h)*scale);y++){
        for(let x=Math.ceil(40*scale);x<Math.floor(350*scale);x++){
          const i=(y*width+x)*3;
          assert(a[i]===b[i] && a[i+1]===b[i+1] && a[i+2]===b[i+2]);
          if(a[i]>190) ink++;
        }
      }
      assert(ink>300);
    }
  }
  assert.deepEqual(errors,[]);
  const video=page.video();
  await context.close();
  await video.saveAs(file('preview.webm'));
  save('results.json',{browser:browser.version(),asset,onsets,measures,still:hash(still),reduced:hash(reduced)});
  console.log('PASS');
} finally {await browser.close()}
