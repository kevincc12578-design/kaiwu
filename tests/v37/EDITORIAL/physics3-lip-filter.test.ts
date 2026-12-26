import { describe, expect, it } from 'vitest';
import { createSeekablePhysics3Solver, DEFAULT_PHYSICS3_CHAINS,
  type Physics3Snapshot } from '../../../packages/live2d-runtime/src/physics3-chains.js';
import { createOneEuroFilter, createHeadTrackFilterBank } from '../../../packages/live2d-runtime/src/one-euro-filter.js';
import { openFormantLipSync, openLipSync, type VoiceGrant } from '../../../packages/live2d-runtime/src/lip-sync.js';
import { createFormantAnalyzer, formantToHeadRigMouth } from '../../../packages/live2d-runtime/src/lip-sync-formant.js';

function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

const curve = (t: number) => ({
  headX: .82 * Math.sin(t * 3.7), headY: .55 * Math.cos(t * 5.8), headZ: .7 * Math.sin(t * 6),
  blinkL: t % 1.35 < .08 ? 1 : 0, blinkR: t % 1.35 < .08 ? 1 : 0,
});
const angles = (s: Physics3Snapshot) => Object.values(s.chains).flat();

describe('Physics3', () => {
  it('matches an independent continuous 240 Hz run at shuffled ticks before and after warmup', () => {
    const live = createSeekablePhysics3Solver(), seek = createSeekablePhysics3Solver();
    const rand = random(37);
    const order = [840, 288, 840, 481, 2177, 2400, ...Array.from({length: 42}, () => Math.floor(rand() * 2400))];
    const history = new Map<number, number[]>();
    for (let i = 1; i <= 2400; i++) {
      const frame = live.stepRealtime(1 / 240, curve(i / 240));
      if (order.includes(i)) history.set(i, angles(frame));
    }
    const first = seek.evaluateAt(3.5, curve);
    expect(Object.keys(first.chains)).toHaveLength(14);
    expect(DEFAULT_PHYSICS3_CHAINS).toHaveLength(14);
    for (const { id, segments } of DEFAULT_PHYSICS3_CHAINS) {
      expect(first.chains[id]).toHaveLength(segments.length);
      expect(first.chains[id].some(a => a !== 0)).toBe(true);
    }
    let worst = 0;
    for (const i of order) {
      let samples = 0;
      const actual = seek.evaluateAt(i / 240, t => { samples++; return curve(t); });
      expect(samples).toBeLessThanOrEqual(481);
      const expected = history.get(i)!;
      worst = Math.max(worst, ...angles(actual).map((x, j) => Math.abs(x - expected[j]!)));
    }
    expect(worst).toBeLessThan(1e-6);
    const between = seek.evaluateAt(3.501, t => {
      expect(t).toBeGreaterThanOrEqual(3.501 - 2);
      expect(t).toBeLessThanOrEqual(3.501);
      return curve(t);
    });
    angles(between).forEach((x, j) => expect(x).toBeCloseTo(history.get(840)![j]!, 6));
    expect(seek.evaluateAt(3.5, curve)).toEqual(first);
    expect(angles(seek.stepRealtime(0, curve(0))).every(v => v === 0)).toBe(true);
    console.info('Physics3 maximum seek error', worst);
  });

  it('preserves substeps at 30–144 Hz, resets, and transmits parent acceleration to an undriven link', () => {
    const input = (t: number) => ({headX:t, headY:0, headZ:0, blinkL:0, blinkR:0});
    const solver = createSeekablePhysics3Solver();
    const expected = solver.evaluateAt(1/6, input);
    for (const hz of [30, 60, 90, 120, 144]) {
      solver.reset();
      for (let i = 1; i <= hz / 6; i++) solver.stepRealtime(1/hz, input(i/hz));
      const result = solver.stepRealtime(0, input(0));
      expect(result.timeSec).toBeCloseTo(1/6, 12);
      angles(result).forEach((x, j) => expect(x).toBeCloseTo(angles(expected)[j]!, 10));
    }
    const link = { length:1, stiffness:200, damping:24, reaction:1, scale:1 };
    const coupled = createSeekablePhysics3Solver([{id:'hairFront', maxAngle:.1,
      segments:[link, {...link, scale:0}]}]);
    const [parent, child] = coupled.stepRealtime(1/240, input(.2)).chains.hairFront;
    expect(parent).toBe(-.1);
    expect(child).toBeCloseTo(-.04, 12);
    expect(() => solver.stepRealtime(-1, input(0))).toThrow('INVALID_TIME');
    expect(() => solver.stepRealtime(1/60, input(NaN))).toThrow('INVALID_PHYSICS3_INPUT');
  });
});

function deviation(values: number[]) {
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  return Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length);
}

describe('One-Euro tracking', () => {
  it('uses the RC low-pass at zero beta and resets channels independently', () => {
    const filter = createOneEuroFilter({ minCutoff:1, beta:0, dCutoff:1 });
    filter.reset(0);
    expect(filter.filter(1, 1/(2*Math.PI))).toBeCloseTo(.5, 12);
    const bank = createHeadTrackFilterBank();
    bank.reset(0);
    expect(bank.eyeX.filter(1, 1/60)).toBeGreaterThan(bank.headX.filter(1, 1/60));
    expect(bank.headY.filter(0, 1/60)).toBe(0);
    bank.reset(0);
    expect(bank.headX.filter(0, 1/60)).toBe(0);
  });

  it.each([30, 60, 144])('attenuates stationary noise and crosses half a turn within 45 ms at %i Hz', hz => {
    const rand = random(93), bank = createHeadTrackFilterBank();
    for (const highFrequency of [false, true]) {
      bank.reset();
      const raw: number[] = [], output: number[] = [], gaze: number[] = [];
      for (let i = 0; i < 3000; i++) {
        const x = highFrequency ? .01 * (-1) ** i : .01 * Math.sqrt(-2 * Math.log(rand())) * Math.cos(2*Math.PI*rand());
        const y = bank.headX.filter(x, 1/hz);
        const eye = bank.eyeX.filter(x, 1/hz);
        if (i > 120) { raw.push(x); output.push(y); gaze.push(eye); }
      }
      const reduction = 1 - deviation(output) / deviation(raw);
      expect(reduction).toBeGreaterThan(.85);
      expect(1 - deviation(gaze) / deviation(raw)).toBeGreaterThan(.85);
      expect(bank.eyeX.filter(1, 1/hz)).toBeGreaterThan(.5);
      let frames = 1;
      while (bank.headX.filter(1, 1/hz) < .5 && frames < hz) frames++;
      expect(frames * 1000 / hz).toBeLessThan(45);
      if (!highFrequency) console.info('head Hz, Gaussian suppression, latency ms', hz, reduction, frames * 1000 / hz);
    }
  });
});

const startUs = 3_823_537, durationUs = 200_000;
const tone = (freqs: number[], t: number) => freqs.reduce((sum, f) => sum + .25 * Math.sin(2 * Math.PI * f * t), 0);

async function replay(signal: (t: number) => number, rate = 48000, channels = 1) {
  const size = rate * durationUs / 1e6;
  const wav = new Uint8Array(44 + size * channels * 2);
  const d = new DataView(wav.buffer);
  const u32 = (i: number, v: number) => d.setUint32(i, v, true);
  const u16 = (i: number, v: number) => d.setUint16(i, v, true);
  const tag = (i: number, s: string) => wav.set(new TextEncoder().encode(s), i);
  tag(0,'RIFF'); u32(4,wav.length-8); tag(8,'WAVEfmt '); u32(16,16); u16(20,1); u16(22,channels);
  u32(24,rate); u32(28,rate*channels*2); u16(32,channels*2); u16(34,16); tag(36,'data'); u32(40,wav.length-44);
  for (let i = 0; i < size; i++) {
    const x = Math.round(signal(i / rate) * 32767);
    d.setInt16(44 + i * channels * 2, x, true);
    if (channels === 2) d.setInt16(46 + i * channels * 2, -x, true);
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', wav));
  const controller = new AbortController();
  const grant: VoiceGrant = { projectId:'local', sourceId:'test', revision:1, assetSha256:'a'.repeat(64),
    spanUs:[startUs, startUs + durationUs], approvalRef:'synthetic', expiresAt:Date.now() + 60000,
    revoked:controller.signal, replaySha256:Array.from(digest, b => b.toString(16).padStart(2,'0')).join('') };
  return { grant, wav, controller };
}

describe('authorized FFT lip sync', () => {
  it.each([
    ['A', 740, 1200], ['I', 275, 2300], ['U', 320, 900], ['E', 490, 1990], ['O', 480, 860],
  ] as const)('recognizes %s including inverted stereo', async (vowel, f1, f2) => {
    for (const rate of [16000, 44100, 48000]) {
      const {grant, wav} = await replay(t => tone([180, f1, f2], t), rate, rate === 44100 ? 2 : 1);
      const track = await openFormantLipSync(grant, wav);
      const frame = track.sample(startUs + 50000);
      expect(frame).toMatchObject({vowel, voiced:true});
      expect(frame.openY).toBeGreaterThan(0);
      const mouth = formantToHeadRigMouth(frame);
      expect(mouth.mouthOpen).toBe(frame.openY);
      expect(mouth.mouthFunnel > 0).toBe(vowel === 'O');
      expect(mouth.mouthPucker > 0).toBe(vowel === 'U');
      expect(mouth.mouthForm > 0).toBe(vowel === 'I' || vowel === 'E');
    }
  });

  it('suppresses 5500 Hz hiss alone and superimposed on A', async () => {
    const frames = await Promise.all([[740,1200], [740,1200,5500], [5500]].map(async frequencies => {
      const {grant, wav} = await replay(t => tone(frequencies, t));
      return (await openFormantLipSync(grant, wav)).sample(startUs + 50000);
    }));
    const clean = frames[0]!, mixed = frames[1]!, hiss = frames[2]!;
    expect(mixed.sibilance).toBeGreaterThan(.5);
    expect(hiss.sibilance).toBeGreaterThan(.95);
    expect(hiss.openY).toBeLessThan(clean.openY * .2);
    expect(mixed.openY).toBeLessThan(clean.openY * .8);
    // The saturated A has unit raw aperture. Even the clean PCM16 tone
    // contains small quantization components in the sibilant band.
    expect(mixed.openY).toBeCloseTo(1 - .42 * mixed.sibilance, 12);
  });

  it('uses exactly 42 ms lookahead with history-independent VAD, pause and fractional source boundaries', async () => {
    const {grant, wav} = await replay(t => tone([700], t) * (t < .1 || t >= .16 ? .06 : t < .14 ? 1 : 0), 22050);
    const track = await openFormantLipSync(grant, wav);
    expect(track.sample(startUs + 57999).voiced).toBe(false);
    expect(track.sample(startUs + 58000).voiced).toBe(true);
    expect(track.sample(startUs + 98000).voiced).toBe(false);
    expect(track.sample(startUs + 138000).voiced).toBe(false);
    expect(track.sample(startUs + 58000, false).vowel).toBe('REST');
    expect(track.sample(startUs + 58000).voiced).toBe(true);
    expect(track.sample(startUs - 1).voiced).toBe(false);
    expect(track.sample(startUs + durationUs).voiced).toBe(false);
    expect(() => track.sample(.5)).toThrow('INVALID_TIME');
    const live = createFormantAnalyzer(48000);
    const pcm = Float32Array.from({length:2048}, (_, i) => tone([700], i / 48000));
    const low = pcm.map(x => x * .06);
    expect(live.analyze(low).voiced).toBe(false);
    expect(live.analyze(pcm).voiced).toBe(true);
    expect(live.analyze(low).voiced).toBe(true);
    expect(live.analyze(new Float32Array(0)).vowel).toBe('REST');
    expect(Number.isFinite(live.analyze(pcm.subarray(0, 128)).openY)).toBe(true);
  });

  it('shares digest, expiration, denial and revocation with the old microsecond timeline', async () => {
    const {grant, wav, controller} = await replay(t => tone([740, 1200], t));
    for (const bad of [null, {...grant, approvalRef:''}, {...grant, expiresAt:Date.now()}, {...grant, revoked:AbortSignal.abort()}]) {
      await expect(openFormantLipSync(bad, wav)).rejects.toThrow('DENIED');
    }
    await expect(openFormantLipSync({...grant, replaySha256:'0'.repeat(64)}, wav)).rejects.toThrow('NEED_EVIDENCE');
    await expect(openFormantLipSync({...grant, spanUs:[0,100]}, wav)).rejects.toThrow('INVALID_SPAN');
    const original = await openLipSync(grant, grant, wav);
    let now = Date.now();
    const timed = await openFormantLipSync(grant, wav, () => now);
    const pending = openFormantLipSync(grant, wav);
    wav.fill(0);
    const track = await pending;
    expect(original.sample(startUs, true)).toBeGreaterThan(0);
    expect(track.sample(startUs).vowel).toBe('A');
    expect(timed.sample(startUs).vowel).toBe('A');
    now = grant.expiresAt;
    expect(timed.sample(startUs).vowel).toBe('REST');
    controller.abort();
    expect(track.sample(startUs).vowel).toBe('REST');
    expect(original.sample(startUs, true)).toBe(0);
  });
});
