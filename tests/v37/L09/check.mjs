import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { bindCoreMouth, bindMouth, openLipSync } from '../../../packages/live2d-runtime/src/lip-sync.ts';
import { openPerformance } from '../../../packages/live2d-runtime/src/performance.ts';

const work = process.env.B03_TMP;
const wav = readFileSync(join(work, 'quote1.wav'));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const ref = { projectId: 'B03', revision: 1, sourceId: 'a', spanUs: [3823537, 7376916],
  assetSha256: '86f0d4ba20997ef39325b53babbd6feffe35efa9ececc03ec1c23feaaf08ff12' };
const grant = { ...ref, approvalRef: 'A06-local-synthetic', expiresAt: Date.now() + 60000,
  replaySha256: 'fa01bca797fbbbdd687092e72d11287b010b535d75a21012c005bfb0cbc0d352' };
const authorized = () => ({ ...grant, revoked: new AbortController().signal });
const open = () => openLipSync(ref, authorized(), wav);

test('missing LipSync mapping requires manual calibration', () => {
  assert.throws(() => bindMouth([], []), /手工校准/);
  const core = { ids: ['x', 'y', 'eye'], minimumValues: Float32Array.of(-3, 1, 0),
    maximumValues: Float32Array.of(2, 5, 1), defaultValues: Float32Array.of(-1, 2, 0),
    values: Float32Array.of(0, 1, .5) };
  const group = ids => [{ name: 'LipSync', target: 'Parameter', ids }];
  for (const ids of [[], ['x','x'], ['x','missing']]) {
    assert.throws(() => bindCoreMouth(group(ids), core), /手工校准/);
  }
  const control = bindCoreMouth(group(['y', 'x']), core);
  for (const level of [0, .5, 1]) {
    control.apply(level);
    assert.deepEqual([...core.values], [-1 + 3 * level, 2 + 3 * level, .5]);
  }
  const manual = bindCoreMouth([], core, [{ id: 'x', closed: 2, open: -3 }]);
  manual.apply(1);
  assert.deepEqual([...core.values], [-3, 5, .5]);
  assert.throws(() => bindCoreMouth([], core, [{ id: 'x', closed: -4, open: 1 }]), /手工校准/);
  assert.throws(() => manual.apply(NaN));
  core.ids[0] = 'other';
  assert.throws(() => control.apply(0), /STALE_MODEL/);
  assert.deepEqual([...core.values], [-3, 5, .5]);
});

test('B03 digest, span, stale project, denial, revoke and immutable replay', async () => {
  await assert.rejects(openLipSync(ref, null, wav), /DENIED/);
  for (const bad of [{ approvalRef: '' }, { expiresAt: Date.now() }, { revoked: AbortSignal.abort() }]) {
    await assert.rejects(openLipSync(ref, {...authorized(), ...bad}, wav), /DENIED/);
  }
  for (const bad of [{ revision: 2 }, { sourceId: 'b' }, { spanUs: [0, 1] }, { projectId: 'elsewhere' }]) {
    await assert.rejects(openLipSync({...ref, ...bad}, authorized(), wav), /STALE_BASE/);
  }
  await assert.rejects(openLipSync(ref, authorized(), wav.subarray(0, -1)), /NEED_EVIDENCE/);
  await assert.rejects(openLipSync(ref, authorized(), null), /NEED_EVIDENCE/);
  const corrupt = Buffer.from(wav);
  corrupt.writeUInt16LE(3, 20);
  await assert.rejects(openLipSync(ref, {...authorized(), replaySha256:digest(corrupt)}, corrupt), /INVALID_REPLAY/);
  const wrong = { ...ref, spanUs: [0, 100] };
  await assert.rejects(openLipSync(wrong, {...authorized(), ...wrong}, wav), /INVALID_SPAN/);
  const ac = new AbortController();
  const copy = Buffer.from(wav);
  const pending = openLipSync(ref, {...grant, revoked: ac.signal}, copy);
  copy.fill(0);
  const voice = await pending;
  assert.equal(digest(new Uint8Array(await voice.audioBlob().arrayBuffer())), grant.replaySha256);
  assert.ok(voice.sample(4900000, true) > 0);
  ac.abort();
  assert.equal(voice.sample(4900000, true), 0);
  assert.throws(() => voice.audioBlob(), /DENIED/);
});

test('L08 Xiaohe original-time seeks, stop, silence, reopen and non-destructive override', async () => {
  const read = file => readFileSync('assets/v37/character/xiaohe/' + file, 'utf8');
  const rig = read('rig.json');
  const [min, baseline, max] = JSON.parse(rig).ranges.ParamMouthOpenY;
  const run = await openPerformance(JSON.parse(read('performance.json')), rig,
    [{ startUs: 0, endUs: 7500000, motion: 'explain', expression: 'emphasis' }]);
  const a = await open(), b = await open();
  const trace = [];
  for (let t = a.startUs; t < a.endUs; t += 10000) {
    const value = a.frame(run, t, true).values.ParamMouthOpenY;
    assert.ok(value >= min && value <= max);
    trace.push({ t, value });
  }
  assert.ok(trace.some(row => row.value === max));
  for (const {t, value} of trace.toReversed()) {
    assert.deepEqual(b.frame(run, t, true), run.sample(t, value));
    assert.equal(a.frame(run, t, false).values.ParamMouthOpenY, baseline);
  }
  for (const t of [a.startUs - 1, 4600000, a.endUs, a.endUs + 1]) assert.equal(a.sample(t, true), 0);
  for (const t of [NaN, -1, .1]) assert.throws(() => a.sample(t, true));
  assert.equal(run.sample(4900000).values.ParamMouthOpenY, .88);
  const first = Math.ceil(a.startUs * 22050 / 1e6);
  const lines = ['sourceUs,minPCM16,maxPCM16,ParamMouthOpenY'];
  for (const {t, value} of trace) {
    const stop = Math.ceil(Math.min(t+10000, a.endUs)*22050/1e6);
    let lo = Infinity, hi = -Infinity;
    for (let j = Math.ceil(t*22050/1e6); j < stop; j++) {
      const x = wav.readInt16LE(44 + (j-first)*2);
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    lines.push([t,lo,hi,value.toFixed(6)].join(','));
  }
  const path = 'docs/v37/evidence/L09/voice-01.csv';
  const csv = lines.join('\n') + '\n';
  if (process.env.L09_RECORD === '1') writeFileSync(path, csv, { flag: 'wx' });
  assert.equal(readFileSync(path,'utf8').replaceAll('\r\n','\n'), csv);
});

test('10 min stereo, rapid bursts, no cancellation, no missed or extra openings', async () => {
  const duration = 600000000, rate = 8000;
  const bytes = Buffer.alloc(44 + 600 * rate * 4);
  wav.copy(bytes, 0, 0, 44);
  bytes.writeUInt32LE(bytes.length-8, 4);
  bytes.writeUInt16LE(2, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate*4, 28);
  bytes.writeUInt16LE(4, 32);
  bytes.writeUInt32LE(bytes.length-44, 40);
  const marks = [];
  for (let t = 123125; t < duration - 500000; t += 1001125) {
    for (const at of [t, t+200000, t+400000]) {
      marks.push(at);
      for (let i = at/125; i < at/125 + 640; i++) {
        const x = Math.round(14000*Math.sin(i*Math.PI/8));
        bytes.writeInt16LE(x, 44 + 4*i);
        bytes.writeInt16LE(-x, 46 + 4*i);
      }
    }
  }
  const synthetic = { ...ref, sourceId: 'pulses', assetSha256: digest(bytes), spanUs: [0, duration] };
  const voice = await openLipSync(synthetic, {...authorized(), ...synthetic,
    approvalRef:'local-generated', replaySha256: synthetic.assetSha256}, bytes);
  for (const speed of [.5, 1, 2]) {
    const openings = [];
    let previous = 0;
    for (let i = 0; i < (600*30)/speed; i++) {
      const t = Math.round(i*speed*1e6/30);
      const value = voice.sample(t, true);
      if (value > .1 && previous <= .1) openings.push(t);
      previous = value;
    }
    assert.equal(openings.length, marks.length);
    const errors = openings.map((t, i) => Math.abs(t - marks[i])).sort((a,b) => a-b);
    assert.ok(errors.at(-1) <= 100000);
    console.log({ speed, count: marks.length, p95Us: errors[Math.ceil(.95*marks.length)-1], maxUs: errors.at(-1) });
  }
});

test('Chrome audio playback, seek, pause, conflict, release and revoke', async () => {
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  try {
    const page = await browser.newPage({offline:true});
    const moduleURL = name => 'data:text/javascript;base64,' + readFileSync(join(work,name)).toString('base64');
    await page.goto(pathToFileURL(join(work,'apps/workbench/src/v37/character/LipSync.js')).href);
    const record = await page.evaluate(async ({ui, runtime, grant, ref, base64}) => {
      const {mountLipSync} = await import(ui);
      const {openLipSync} = await import(runtime);
      const ac = new AbortController();
      const reopen = (revoked = ac.signal) => openLipSync(ref, {...grant, revoked},
        Uint8Array.from(atob(base64), c => c.charCodeAt(0)));
      const voice = await reopen();
      const audio = document.createElement('audio');
      audio.controls = true;
      document.body.append(audio);
      let last, conflict = '', frames = 0;
      const failures = [];
      const mount = () => mountLipSync(audio, voice, (t, v) => { last = {t,v}; frames++; },
        reason => failures.push(reason));
      const once = event => new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error('timeout ' + event)), 5000);
        audio.addEventListener(event, () => {clearTimeout(timeout); resolve();}, {once:true});
      });
      const seek = async seconds => {
        const done = once('seeked');
        audio.currentTime = seconds;
        await done;
      };
      const loaded = once('loadedmetadata');
      const close = mount();
      try { mount(); } catch (e) { conflict = e.message; }
      let duplicate;
      try { mountLipSync(new Audio(), await reopen(), () => {}, () => {}); }
      catch (e) { duplicate = e.message; }
      await loaded;
      await seek(.65);
      const silent = last;
      audio.playbackRate = 1.5;
      await audio.play();
      const moving = performance.now() + 2000;
      while (last.t < ref.spanUs[0] + 725000 && performance.now() < moving)
        await new Promise(resolve => requestAnimationFrame(resolve));
      const advanced = last;
      await seek(1.04);
      const deadline = performance.now() + 2000;
      while (last.v < .1 && performance.now() < deadline)
        await new Promise(resolve => requestAnimationFrame(resolve));
      const opened = last;
      const pause = once('pause'), start = performance.now();
      audio.pause();
      await pause;
      const paused = last, elapsed = performance.now() - start;
      await seek(.25);
      const rewound = last;
      await audio.play();
      ac.abort();
      const ended = last, before = frames;
      close(); close();
      audio.dispatchEvent(new Event('playing'));
      const released = !audio.hasAttribute('src') && audio.paused && before === frames;
      const retry = await reopen(new AbortController().signal);
      const messages = [];
      const release = mountLipSync(audio, retry, () => { throw Error('请手工校准'); },
        reason => messages.push(reason));
      release();
      return {conflict,duplicate,advanced,silent,opened,elapsed,paused,rewound,ended,failures,
        released, messages, empty: !audio.hasAttribute('src')};
    }, { ui:moduleURL('apps/workbench/src/v37/character/LipSync.js'),
      runtime:moduleURL('packages/live2d-runtime/src/lip-sync.js'), ref,grant,base64:wav.toString('base64') });
    console.log(browser.version(), record);
    assert.equal(record.conflict, 'AUDIO_CONFLICT');
    assert.equal(record.duplicate, 'AUDIO_CONFLICT');
    assert.ok(record.advanced.t >= ref.spanUs[0] + 725000);
    assert.equal(record.silent.v, 0);
    assert.ok(record.opened.v > .1 && record.opened.t >= ref.spanUs[0]+1040000);
    assert.ok(record.elapsed <= 150);
    assert.equal(record.rewound.t, ref.spanUs[0] + 250000);
    for (const row of [record.paused,record.rewound,record.ended]) assert.equal(row.v, 0);
    assert.equal(record.failures.length, 1);
    assert.match(record.failures[0], /授权/);
    assert.equal(record.released,true);
    assert.deepEqual(record.messages,['请手工校准']);
    assert.equal(record.empty,true);
  } finally { await browser.close(); }
});
