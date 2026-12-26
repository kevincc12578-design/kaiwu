// Windows offline voice + local Chromium. No server, network or user assets.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { chromium } from 'playwright-core';
import { resolveLocalChromiumPath } from '../../../packages/verifier/src/chromium.ts';
import { decode } from '../../../packages/core-contracts/src/v37/index.ts';

const root = join(process.env.ORCA_CHAT_SCRATCH_DIR,'mx02');
const run = (program,args) => execFileSync(program,args,{cwd:root,windowsHide:true,timeout:30000});
run('powershell.exe',['-NoProfile','-Command',`
  $ErrorActionPreference='Stop'
  Add-Type -AssemblyName System.Speech
  $s=New-Object System.Speech.Synthesis.SpeechSynthesizer
  try {
    $s.SelectVoice('Microsoft Huihui Desktop')
    $s.SetOutputToWaveFile((Join-Path (Get-Location) 'voice.wav'))
    $s.Speak('日期，十二月十三日。')
  } finally { $s.Dispose() }`]);
run('ffmpeg',['-v','error','-y','-i','voice.wav','-af',
  'silenceremove=start_periods=1:start_threshold=-45dB,adelay=1600:all=1,apad',
  '-t','6','-ar','48000','-ac','1','clip.wav']);
const pcm = run('ffmpeg',['-v','error','-i','clip.wav','-f','s16le','-']);
const onset = [...new Int16Array(pcm.buffer,pcm.byteOffset,pcm.length/2)].findIndex(x=>Math.abs(x)>327);
assert.equal(pcm.length,576000);
assert.ok(onset >= 0 && Math.abs(onset-76800) <= 3840);
const clip = readFileSync(join(root,'clip.wav'));
const js = name => ts.transpileModule(readFileSync('apps/workbench/src/v37/motion/'+name+'.ts','utf8'),
  {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const url = code => 'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
const clock = url(js('clock'));
const sample = url(js('sample').replace('./clock.js',clock));
const browser = await chromium.launch({executablePath:resolveLocalChromiumPath(),headless:true,
  args:['--autoplay-policy=no-user-gesture-required']});
try {
  const page = await browser.newPage();
  await page.setContent('<span id="date">十二月十三日</span><output></output>');
  const report = {browser:browser.version(), sha256:createHash('sha256').update(clip).digest('hex'),
    ffmpegOnsetUs:Math.round(onset*1e6/48000),runs:[]};
  for (const offset of [240000,0]) {
    const f = JSON.parse(readFileSync(join(root,'revision-'+offset+'.json'),'utf8'));
    const t = decode('Timeline', JSON.stringify(f.timeline), {
      projectId:'mx02', revision:1, authorize:()=>false,
      eu:JSON.parse(readFileSync('apps/workbench/templates/v34/v34-defined-aurora/contract.json','utf8')),
    });
    const result = await page.evaluate(async ({clock,sample,t,springs,wav})=>{
      const { playback } = await import(clock);
      const { sampler } = await import(sample);
      const audio = new Audio(wav);
      const p = playback(t,{audio},sampler(t,springs));
      const decoded = await new OfflineAudioContext(1,1,48000).decodeAudioData(await (await fetch(wav)).arrayBuffer());
      const onsetUs = Math.round(decoded.getChannelData(0).findIndex(x=>Math.abs(x)>0.01)*1e6/48000);
      const date = document.querySelector('#date'), subtitle = document.querySelector('output');
      const events = [], seeks = [], crossings = [];
      async function until(limit) {
        const deadline = performance.now()+5000;
        const row = {rate:audio.playbackRate};
        while (performance.now()<deadline) {
          await new Promise(requestAnimationFrame);
          const {us,state,events:cues} = p.tick();
          if (!state) throw Error('early end');
          date.style.opacity = state[0].value;
          subtitle.textContent = ['', '日期', '十二月十三日'][state[1].value];
          events.push(...cues.map(m=>m.id));
          if (subtitle.textContent === '日期') row.captionUs ??= us;
          if (Number(getComputedStyle(date).opacity)>0) row.highlightUs ??= us;
          if (us>=limit) return row;
        }
        throw Error('playback timeout');
      }
      await p.resume();
      await until(200000);
      const paused = p.pause().us;
      await new Promise(done=>setTimeout(done,100));
      const frozen = p.tick().us;
      const roundTrips = [];
      for (let n=0;n<20;n++) roundTrips.push(5222334,100003);
      const reference = sampler(t,springs);
      for (const us of [...roundTrips,5999999,0,1599999,1600000,1600001,1300000]) {
        const done = new Promise((resolve,reject)=>{
          const timeout = setTimeout(()=>reject(Error('seek timeout')),3000);
          audio.addEventListener('seeked',()=>{clearTimeout(timeout);resolve()},{once:true});
        });
        const restored = p.seek(us);
        await done;
        if (JSON.stringify(restored.state)!==JSON.stringify(reference(us)) || p.tick().events.length)
          throw Error('seek changed state or replayed events');
        seeks.push({us,actual:Math.round(audio.currentTime*1e6),caption:restored.state[1].value,
          checkpoint:restored.state[2].checkpointUs});
      }
      for (const rate of [1.5,0.75]) {
        audio.playbackRate = rate;
        if (rate===0.75) p.seek(1300000);
        await p.resume();
        crossings.push(await until(2000000));
        p.pause();
      }
      return {onsetUs,paused,frozen,seeks,crossings,events};
    },{clock,sample,t,springs:f.springs,wav:'data:audio/wav;base64,'+clip.toString('base64')});
    report.runs.push({offset,...result});
    writeFileSync(join(root,'browser.json'),JSON.stringify(report,null,2)+'\n');
    assert.equal(result.frozen,result.paused);
    assert.ok(result.paused>=200000);
    assert.deepEqual(result.events,['date']);
    assert.equal(result.seeks.length,46);
    assert.deepEqual(result.seeks.slice(-6).map(s=>s.caption),[2,0,0,1,1,0]);
    assert.ok(result.seeks.every(s=>Math.abs(s.actual-s.us)<=1000));
    assert.ok(Math.abs(result.onsetUs-report.ffmpegOnsetUs)<1000);
    for (const c of result.crossings) {
      assert.ok(Math.abs(c.captionUs-result.onsetUs)<=80000);
      assert.ok(Number.isFinite(c.highlightUs));
      assert.equal(Math.abs(c.highlightUs-result.onsetUs)<=80000,offset===0);
    }
  }
  console.log(JSON.stringify(report));
} finally { await browser.close(); }
