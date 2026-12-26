import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

const root=process.argv[2], dest=process.argv[3]??join(root,'moved');
const receipt=readFileSync(join(root,'trusted.sha256'),'utf8');
execFileSync('python',['-B','-X','utf8','tests/v37/MX09/damage.py',root,dest,receipt],{stdio:'inherit'});
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
const failures=[];
try {
  const page=await browser.newPage({offline:true,viewport:{width:390,height:844},reducedMotion:'no-preference'});
  page.on('pageerror',e=>failures.push(String(e)));
  page.on('request',r=>{if(!r.url().startsWith('file:'))failures.push(r.url())});
  const url=pathToFileURL(join(dest,'web/index.html')).href;
  await page.goto(url);
  const play=async tag=>{
    const media=page.locator(tag);
    await media.waitFor({state:'visible',timeout:4000});
    await media.evaluate(e=>e.play());
    await page.waitForFunction(t=>document.querySelector(t).currentTime>.2,tag,{timeout:4000});
  };
  await play('video');
  await page.waitForFunction(()=>document.querySelector('video').ended,null,{timeout:5000});
  const quality=await page.locator('video').evaluate(v=>{
    const {totalVideoFrames,droppedVideoFrames}=v.getVideoPlaybackQuality();
    return {totalVideoFrames,droppedVideoFrames,duration:v.duration,width:v.videoWidth,height:v.videoHeight};
  });
  assert.equal(quality.totalVideoFrames,60);
  assert.equal(quality.height,1200);
  await page.getByRole('button').click();
  await play('audio');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.reload();
  await play('audio');
  await page.locator('img').evaluate(img=>img.decode());
  assert.equal(await page.locator('img').evaluate(img=>img.naturalWidth),1920);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=390));
  await page.screenshot({path:join(root,'reduced.png')});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('video').waitFor({state:'visible'});
  await page.locator('video').evaluate(v=>{v.src='missing.webm'});
  await play('audio');
  assert.deepEqual(failures,[]);
  const info={chrome:browser.version(),quality,failures,offline:true,manual:true,reduced:true,missingVideo:true};
  writeFileSync(join(root,'browser.json'),JSON.stringify(info,null,2));
  console.log(info);
} finally {await browser.close()}
