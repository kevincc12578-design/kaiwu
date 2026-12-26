import {chromium} from 'playwright-core';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

const out=mkdtempSync(join(tmpdir(),'D04-'));
console.log(out);
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:join(out,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  esbuild:{jsx:'automatic'},
  resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},
  build:{outDir:out,lib:{entry:resolve('tests/v37/D04/mount.tsx'),formats:['iife'],name:'Replay',fileName:()=> 'app.js',cssFileName:'app'}}});
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const {docs:{Project:project}}=read('tests/v37/R01/cases.json');
const errors=[],frames=[];
const ffmpeg=(...args)=>execFileSync('ffmpeg',['-v','error',...args],{windowsHide:true,maxBuffer:8e6});
async function session(data,test) {
  const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
  try {
    const page=await browser.newPage({viewport:{width:720,height:860},offline:true});
    page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
    page.setDefaultTimeout(3000);
    const file=join(out,'local.html');
    writeFileSync(file,'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="app.css"><style>body{background:#f2f5f9;margin:20px auto;width:494px;font:16px system-ui;color:#263c54}</style><h3>开物 · D04　离线路径样本 / '+(data.json?'重开':'编辑')+'</h3><main></main><script src="app.js"></script>');
    await page.goto(pathToFileURL(file).href);
    await page.evaluate(d=>window.mount(d),data);
    const svg=page.getByLabel('钢笔画布');
    await svg.waitFor();
    const cdp=await page.context().newCDPSession(page);
    cdp.on('Page.screencastFrame',({data,sessionId})=>{
      frames.push(Buffer.from(data,'base64'));
      void cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
    });
    await cdp.send('Page.startScreencast',{format:'jpeg',quality:90});
    const click=name=>page.getByRole('button',{name,exact:true}).click();
    const [a,b,c,d,e,f]=await svg.evaluate(s=>{const {a,b,c,d,e,f}=s.getScreenCTM();return [a,b,c,d,e,f]});
    const xy=(x,y)=>[a*x+c*y+e,b*x+d*y+f];
    const point=(x,y)=>page.mouse.click(...xy(x,y),{delay:45});
    async function drag(x,y,u,v) {
      await page.mouse.move(...xy(x,y));await page.mouse.down();
      await page.mouse.move(...xy(u,v),{steps:8});await page.mouse.up();
    }
    async function shot(name,expected) {
      const path=join(out,name+'.png');
      const png=await svg.screenshot({path});
      if(expected) {
        const rect=await svg.boundingBox();
        const pixels=ffmpeg('-i',path,'-pix_fmt','rgb24','-f','rawvideo','-');
        for(const [x,y,rgb] of expected) {
          const [sx,sy]=xy(x,y);
          const offset=(Math.round(sy-rect.y)*png.readUInt32BE(16)+Math.round(sx-rect.x))*3;
          assert.equal(pixels.subarray(offset,offset+3).toString('hex'),rgb,name+' '+x+','+y);
        }
      }
      // Editing overlays are antialiased differently after partial repaints.
      // Compare every control and segment exactly. Result mode compares pixels.
      if(await page.getByText('查看结果',{exact:true}).count()) {
        return Buffer.from(await svg.evaluate(s=>JSON.stringify(
          [...s.querySelectorAll('path,circle,polyline')].map(n=>n.outerHTML))));
      }
      return ffmpeg('-i',path,'-pix_fmt','rgb24','-f','rawvideo','-');
    }
    await test({page,svg,click,point,drag,shot});
    await cdp.send('Page.stopScreencast');
  } finally {await browser.close();}
}
const white='ffffff',teal='175265',amber='ef9c49';
let reference;
await session({doc:{project,bindings:[],ruleDomain:'graphic'}},async({page,click,point,drag,shot})=>{
  const undo=()=>click('撤销一步');
  const close=()=>click('闭合路径');
  const select=op=>page.getByLabel('路径 2 运算').selectOption(op);
  await drag(30,45,67,25);
  await point(195,45);await point(195,210);await point(30,210);
  const open=await shot('open');
  await close();await undo();assert.ok(open.equals(await shot('undo-close')));
  await close();
  const before=await shot('closed');
  await drag(67,25,99,7);
  assert.ok(!before.equals(await shot('changed-handle')));
  await undo();assert.ok(before.equals(await shot('undo-handle')));
  await drag(67,25,99,7);
  await page.getByLabel('下一条').selectOption('union');
  await point(115,70);await point(295,70);await point(295,180);await point(115,180);await close();
  await click('查看结果');
  const samples=(left,mid,right)=>[[70,100,left],[170,100,mid],[260,100,right],[310,100,white]];
  const union=await shot('union',samples(teal,amber,amber));
  await select('subtract');await shot('subtract',samples(teal,white,white));
  await undo();assert.ok(union.equals(await shot('undo-boolean')));
  await select('intersect');await shot('intersect',samples(white,amber,white));
  await select('xor');await shot('xor',samples(teal,white,amber));
  await select('union');await click('继续绘制');
  await page.getByLabel('下一条').selectOption('mask');
  await point(90,10);await point(310,10);await point(310,225);await point(90,225);await close();
  const mask1=await shot('mask-1');
  await point(15,85);await point(245,85);await point(245,230);await point(15,230);await close();
  for(let i=0;i<5;i++) await undo();
  assert.ok(mask1.equals(await shot('undo-mask')));
  await point(15,85);await point(245,85);await point(245,230);await point(15,230);await close();
  await click('查看结果');
  reference=await shot('nested',[...samples(white,amber,white),[102,102,teal],[130,65,white]]);
  await page.evaluate(()=>window.deny=true);await click('应用路径');
  assert.equal(await page.getByRole('alert').innerText(),'DENIED');
  assert.equal(await page.evaluate(()=>window.proposal),undefined);
  await page.evaluate(()=>window.deny=false);await click('应用路径');
  const proposal=await page.evaluate(()=>window.proposal);
  writeFileSync(join(out,'proposal.json'),JSON.stringify(proposal));
});
mkdirSync(join(out,'reopen'));
const moved=join(out,'reopen','proposal.json');
copyFileSync(join(out,'proposal.json'),moved);
await session(read(moved),async({click,shot,drag})=>{
  await click('查看结果');
  assert.ok(reference.equals(await shot('reopened')));
  await click('移除末条');await shot('unwrapped',[[260,100,amber]]);await click('撤销一步');
  await click('继续绘制');
  const old=await shot('anchors');
  await drag(90,10,125,15);assert.ok(!old.equals(await shot('edited')));
  await click('撤销一步');assert.ok(old.equals(await shot('restored')));
});
assert.deepEqual(errors,[]);
assert.ok(frames.length>15);
frames.forEach((frame,i)=>writeFileSync(join(out,'frame-'+i+'.jpg'),frame));
ffmpeg('-framerate','8','-i',join(out,'frame-%d.jpg'),'-pix_fmt','yuv420p','-c:v','libx264',join(out,'replay.mp4'));
ffmpeg('-i',join(out,'replay.mp4'),'-f','null','-');
console.log('D04 passed: pen, handles, closure, 4 boolean pixel checks, two masks, undo, denial, offline reopen + edit, video frames',frames.length);
