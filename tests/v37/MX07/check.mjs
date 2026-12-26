// From repo root, TEMP on an isolated drive. Uses only local speech and file URLs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cpus } from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';
import { mouthMixer, offset } from '../../../apps/workbench/src/v37/motion/sync.ts';
const {build} = createRequire(new URL('../../../apps/workbench/package.json',import.meta.url))('vite');

test('same boundaries as kaiwu_motion::sync, explicit zero wins', () => {
  const patch = { startUs: 100, endUs: 200, level: 0 };
  const mix = mouthMixer(300, [patch]);
  for (const t of [100,199,200,99,100]) {
    assert.deepEqual(mix(t,true,.6), t >= 100 && t < 200
      ? { writer:'manual',level:0 } : { writer:'audio',level:.6 });
    assert.deepEqual(mix(t,false,.6), { writer:'rest',level:0 });
  }
  assert.equal(mix(300,true,.6).level,0);
  assert.throws(() => mix(301,true,.6));
  assert.throws(() => mouthMixer(300,[patch,patch]),/WRITER_CONFLICT/);
  assert.throws(() => mouthMixer(300,[{...patch,level:NaN}]));
  for (const [us,result] of [[3440000,'FAIL'],[3200000,'PASS'],[3120000,'PASS'],
    [3280001,'FAIL'],[undefined,'UNKNOWN']]) assert.equal(offset('date',3200000,us).status,result);
  assert.equal(offset('intro',3200000,3440000).status,'RECORDED');
});

function speech(dir) {
  execFileSync('powershell',['-NoProfile','-File','tests/v37/MX04/voice.ps1',dir]);
  const ff = (...args) => execFileSync('ffmpeg',['-v','error',...args]);
  const pcm = file => new Int16Array(Uint8Array.from(ff('-i',file,'-ar','24000','-ac','1','-f','s16le','-')).buffer);
  const mix = new Int16Array(8 * 24000);
  const starts = [400,3200,5600];
  const onset = a => a.findIndex(x => Math.abs(x) > 150);
  for (const [i,ms] of starts.entries()) {
    const data = pcm(join(dir,i+'.wav'));
    const start = onset(data);
    assert.ok(start >= 0 && data.length - start < ((starts[i+1] ?? 8000) - ms)*24);
    mix.set(data.subarray(start),ms*24);
  }
  const raw = join(dir,'voice.raw'), wav = join(dir,'voice.wav');
  writeFileSync(raw,Buffer.from(mix.buffer));
  ff('-f','s16le','-ar','24000','-ac','1','-i',raw,'-bitexact',wav);
  const decoded = pcm(wav);
  assert.deepEqual(decoded,mix);
  const onsets = starts.map(ms => ms-200+onset(decoded.subarray((ms-200)*24))/24);
  assert.deepEqual(onsets,starts);
  writeFileSync(join(dir,'decoded.json'),JSON.stringify({ sampleRate:24000, onsetsMs:onsets }));
  return readFileSync(wav).toString('base64');
}

test('MX04 voice → L10 → product, offline reopen, interruption and fallback', async t => {
  const dir = mkdtempSync(join(process.env.TEMP,'MX07-'));
  console.log(dir);
  const wav = speech(dir);
  const result = await build({ configFile:false,logLevel:'error',cacheDir:join(dir,'vite'),
    esbuild:{jsx:'automatic'},define:{'process.env.NODE_ENV':'"production"'},
    build:{write:false,lib:{entry:fileURLToPath(new URL('../../../apps/workbench/src/v37/motion/mx07/fixture.jsx',import.meta.url)),
      name:'demo',formats:['iife']}} });
  const html = join(dir,'fallback.html');
  writeFileSync(html,'<!doctype html><meta charset="utf-8"><title>MX07 本地配音演示</title>'+
    '<main style="max-width:500px;margin:auto" id="root"></main><script>window.wav="'+wav+'";'+
    result[0].output[0].code.replaceAll('</script','<\\/script')+'</script>');
  const browser = await chromium.launch({channel:'chrome',headless:true});
  t.after(() => browser.close());
  const context = await browser.newContext({offline:true,viewport:{width:390,height:890},
    recordVideo:{dir,size:{width:390,height:890}}});
  t.after(() => context.close());
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.focusLog = [];
    for (const type of ['blur','focus','visibilitychange']) addEventListener(type, () =>
      window.focusLog.push({ type, hidden:document.hidden, seconds:document.querySelector('audio')?.currentTime }));
    // Independent DOM readback, without relying on onMix/onSync for caption timing.
    new MutationObserver(() => {
      const audio = document.querySelector('audio');
      if (!window.run || !audio || audio.paused || audio.seeking) return;
      const dom = window.run.dom ??= [];
      const caption = document.querySelector('p[aria-live]')?.textContent;
      const marker = document.querySelector('[aria-current=step]')?.dataset.marker;
      if (dom.at(-1)?.caption !== caption || dom.at(-1)?.marker !== marker)
        dom.push({ caption, marker, us:Math.round(audio.currentTime * 1e6) });
    }).observe(document,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-current']});
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e); });
  const device = cpus()[0].model+' / '+browser.version();
  const button = name => page.getByRole('button',{name,exact:true}).click();
  const wait = fn => page.waitForFunction(fn);
  const save = async name => writeFileSync(join(dir,name+'.json'),JSON.stringify(await page.evaluate(() =>
    ({ ...window.run, focus:window.focusLog, browser:navigator.userAgent, scale:devicePixelRatio,
      gpu:document.createElement('canvas').getContext('webgl')?.getParameter(0x1f01) })),null,2));
  const mount = async kind => {
    await page.evaluate(([k,d]) => window.mount(k,d),[kind,device]);
    await wait(() => window.run.tables.length);
  };
  await page.goto(pathToFileURL(html).href);
  await wait(() => window.run?.tables.length);
  await mount('late');
  await page.getByText('小禾 · 本地矢量演示').waitFor();
  await button('播报');
  await wait(() => window.run.tables.at(-1)[1].observed.status !== 'UNKNOWN');
  await save('late');
  assert.equal(await page.evaluate(() => window.run.tables.at(-1)[1].observed.status),'FAIL');
  const late = await page.evaluate(() => window.run.dom);
  assert.ok(late.find(d => d.marker === 'date').us - late.find(d => d.caption === '六月十八日。').us > 80000);
  await mount('fixed');
  await page.getByText('小禾 · 本地矢量演示').waitFor();
  await button('播报');
  await wait(() => window.run.tables.at(-1)[0].observed.status === 'RECORDED');
  await button('暂停');
  await wait(() => window.run.frames.at(-1).writer === 'rest');
  await page.getByLabel('倍速').selectOption('1.5');
  await button('继续');
  await wait(() => window.run.frames.some(f => f.writer === 'manual' && f.envelope > 0));
  // Emphasis after its blend sets width .62 and height 1.2. Only the manual
  // level .25 should reach the SVG cavity, despite the expression's .88.
  await page.locator('#base-cavity[transform$="scale(0.62 0.3)"]').waitFor({state:'attached',timeout:1800});
  assert.equal(await page.locator('[aria-current=step]').textContent(),'06 / 18');
  await page.locator('p[aria-live]').filter({hasText:'六月十八日'}).waitFor();
  await wait(() => window.run.tables.at(-1)[2].observed.status === 'RECORDED');
  await save('fixed');
  const { frames,tables,dom } = await page.evaluate(() => window.run);
  assert.ok(Math.abs(dom.find(d => d.marker === 'date').us - 3200000) <= 80000);
  assert.ok(Math.abs(dom.find(d => d.caption === '六月十八日。').us - 3200000) <= 80000);
  assert.deepEqual(tables.at(-1).map(r => r.observed.status),['RECORDED','PASS','RECORDED']);
  assert.equal(tables.at(-1)[1].rate,1.5);
  assert.ok(frames.every(f => f.us === f.sourceUs - 9000000));
  assert.ok(frames.filter(f => f.writer === 'manual').every(f => f.level === .25 && f.expression === 'emphasis'));
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false});
  await page.bringToFront();
  const other = await context.newPage();
  await other.bringToFront();
  console.log(await page.evaluate(() => window.focusLog));
  await page.bringToFront();
  await page.getByText('继续',{exact:true}).waitFor();
  await other.close();
  assert.ok(await page.evaluate(() => window.focusLog.some(e => e.type === 'blur')));
  await page.getByLabel('进度').press('Home');
  await wait(() => window.run.frames.at(-1).us === 0);
  await button('继续');
  await wait(() => window.run.frames.at(-1).us > 550000);
  assert.equal(await page.evaluate(() => window.run.tables.length),tables.length);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.getByText('减少动效 · 静态展示').waitFor();
  await wait(() => window.run.frames.at(-1).us > 1000000 && !document.querySelector('audio').paused);
  await save('interruption');
  await page.evaluate(() => window.run.mute());
  await wait(() => !document.querySelector('audio').hasAttribute('src'));
  assert.equal(await page.getByRole('region',{name:'完整字幕'}).locator('p').count(),3);
  await mount('conflict');
  await page.getByText(/WRITER_CONFLICT/).waitFor();
  await button('播报');
  await wait(() => !document.querySelector('audio').paused);
  await mount('stale');
  await wait(() => !document.querySelector('audio').hasAttribute('src'));
  assert.equal(await page.getByRole('region',{name:'完整字幕'}).locator('p').count(),0);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.reload();
  await page.getByRole('img',{name:'环照桌面灯静态稿'}).waitFor();
  await button('播报');
  await wait(() => window.run.frames.at(-1).envelope > 0);
  assert.equal(await page.locator('audio').count(),1);
  await page.screenshot({path:join(dir,'still.png'),fullPage:true});
  // Land inside the date paragraph. The indicator is reconstructed, but no
  // crossing was observed and the old marker must not be reported as a pass.
  await page.locator('audio').evaluate(a => { a.currentTime = 3.6; });
  await page.locator('[data-marker=date][aria-current=step]').waitFor();
  await wait(() => window.run.frames.at(-1).us > 3700000);
  assert.equal(await page.evaluate(() => window.run.tables.at(-1)[1].observed.status),'UNKNOWN');
  await save('fallback');
  await page.evaluate(() => window.run.revoke());
  await wait(() => !document.querySelector('audio').hasAttribute('src'));
  assert.equal(await page.getByRole('region',{name:'完整字幕'}).locator('p').count(),0);
  assert.equal(await page.locator('[data-marker]').count(),0);
  assert.deepEqual(errors,[]);
  await page.close();
  await context.close();
  console.log(await page.video().path());
});
