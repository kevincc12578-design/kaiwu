import type { openLipSync } from './lip-sync.js';

export type VisemeVowel = 'REST' | 'A' | 'I' | 'U' | 'E' | 'O';
export interface FormantLipSyncFrame {
  openY: number;
  form: number;
  funnel: number;
  pucker: number;
  sibilance: number;
  vowel: VisemeVowel;
  voiced: boolean;
}

export function formantToHeadRigMouth(frame: FormantLipSyncFrame) {
  return { mouthOpen: frame.openY, mouthForm: frame.form, mouthFunnel: frame.funnel, mouthPucker: frame.pucker };
}

const REST: FormantLipSyncFrame = Object.freeze({
  openY: 0, form: 0, funnel: 0, pucker: 0, sibilance: 0, vowel: 'REST', voiced: false,
});

const N = 2048, HALF = N / 2, HOP_US = 10_000, LOOKAHEAD_US = 42_000;
const bands = [[120, 320], [320, 780], [780, 1600], [1600, 3200], [4200, 8200]] as const;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const active = (rms: number, previous: boolean) => rms > (previous ? .008 : .016);

const hann = Float64Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / (N - 1)));
const cos = Float64Array.from({ length: HALF }, (_, i) => Math.cos(-2 * Math.PI * i / N));
const sin = Float64Array.from({ length: HALF }, (_, i) => Math.sin(-2 * Math.PI * i / N));
const reversal = Uint16Array.from({ length: N }, (_, i) => {
  let j = 0;
  for (let bit = 1; bit < N; bit <<= 1) {
    j = (j << 1) | (i & 1);
    i >>= 1;
  }
  return j;
});

function createSpectrum(rate: number) {
  if (!Number.isFinite(rate) || rate < 8000 || rate > 192000) throw new RangeError('INVALID_SAMPLE_RATE');
  const real = new Float64Array(N), imag = new Float64Array(N), power = new Float64Array(HALF + 1);
  const hz = rate / N;

  // Real input, radix-2 decimation in time. Accumulate channel powers separately
  // so an inverted stereo channel cannot cancel its partner.
  function transform(pcm: Float32Array) {
    imag.fill(0);
    const count = Math.min(N, pcm.length), pad = (N - count) >> 1;
    for (let i = 0; i < N; i++) {
      const x = i < pad || i >= pad + count ? 0 : pcm[pcm.length - count + i - pad]!;
      real[reversal[i]!] = x * hann[i]!;
    }
    for (let span = 2; span <= N; span <<= 1) {
      const half = span >> 1, stride = N / span;
      for (let start = 0; start < N; start += span) {
        for (let i = start, k = 0; i < start + half; i++, k += stride) {
          const j = i + half;
          const x = real[j]! * cos[k]! - imag[j]! * sin[k]!;
          const y = real[j]! * sin[k]! + imag[j]! * cos[k]!;
          real[j] = real[i]! - x;
          imag[j] = imag[i]! - y;
          real[i] = real[i]! + x;
          imag[i] = imag[i]! + y;
        }
      }
    }
    for (let i = 1; i <= HALF; i++) power[i] = power[i]! + real[i]! ** 2 + imag[i]! ** 2;
  }

  return (left: Float32Array, right: Float32Array | undefined, rms: number): FormantLipSyncFrame => {
    power.fill(0);
    transform(left);
    if (right) transform(right);
    const energy = bands.map(([low, high]) => {
      let sum = 0;
      for (let i = Math.ceil(low / hz); i <= HALF && i * hz < high; i++) sum += power[i]!;
      return sum / (N * N * (right ? 2 : 1));
    });
    const total = energy.reduce((sum, v) => sum + v, 0);
    if (!(total > 1e-12)) return REST;
    const [base, jaw, mid, spread, hiss] = energy.map(v => Math.log1p(1e4 * v)) as
      [number, number, number, number, number];
    const sibilance = clamp(Math.sqrt(energy[4]! / total) * 1.35);
    // B0/B1 straddle the closed-vowel F1 range. Resolve the peak within
    // those bands rather than confusing I with E, or U with O, at 320 Hz.
    let strongest = 0, first = 0;
    const start = Math.ceil(225 / hz);
    for (let i = start; i * hz < 860; i++) strongest = Math.max(strongest, power[i]!);
    // F2 may be as low as 800 Hz. Take the first substantial local peak,
    // not the louder of two nearly equal peaks on opposite sides of a bin.
    for (let i = start; i * hz < 860; i++) {
      if (power[i]! >= .15 * strongest && power[i]! >= power[i - 1]! && power[i]! > power[i + 1]!) {
        first = i * hz;
        break;
      }
    }
    const front = spread > .35 * Math.max(base, jaw, mid, hiss);
    const vowel = energy[4]! > .95 * total ? 'REST' : front ? (first < 400 ? 'I' : 'E')
      : first >= 610 ? 'A' : first >= 400 ? 'O' : 'U';
    const rounded = vowel === 'O' || vowel === 'U';
    const strength = clamp(rms * 7);
    const resonance = clamp((base + jaw + mid + spread) / (hiss + 1e-6));
    const aperture = vowel === 'A' ? 1 : vowel === 'E' || vowel === 'O' ? .68 : .36;
    const rawOpen = vowel === 'REST' ? 0 : strength * aperture * (.2 + .8 * resonance);
    const articulation = strength * resonance;
    return Object.freeze({
      openY: clamp(rawOpen * (1 - .42 * sibilance)),
      form: articulation * (front ? .85 : rounded ? -.7 : 0),
      funnel: vowel === 'O' ? articulation : 0,
      pucker: vowel === 'U' ? articulation : 0,
      sibilance, vowel, voiced: vowel !== 'REST',
    });
  };
}

/** Live PCM windows, oldest sample first. A buffered host may supply a window
 * 42 ms ahead of its audio clock. Short input is zero padded without waiting. */
export function createFormantAnalyzer(sampleRate: number) {
  const spectrum = createSpectrum(sampleRate);
  let voiced = false;
  return {
    reset() { voiced = false; },
    analyze(left: Float32Array, right?: Float32Array): FormantLipSyncFrame {
      let sum = 0, count = 0;
      for (const channel of [left, right]) {
        if (!channel) continue;
        for (let i = Math.max(0, channel.length - N); i < channel.length; i++) {
          sum += channel[i]! ** 2;
          count++;
        }
      }
      const rms = Math.sqrt(sum / Math.max(1, count));
      voiced = active(rms, voiced);
      return voiced ? spectrum(left, right, rms) : REST;
    },
  };
}

/** Only consume the immutable, SHA-256 checked PCM16 copy held by openLipSync. */
export async function createFormantTimeline(voice: Awaited<ReturnType<typeof openLipSync>>,
  now: number | (() => number)) {
  const { startUs, endUs, expiresAt } = voice;
  const allowed = () => (typeof now === 'function' ? now() : now) < expiresAt && voice.allowed();
  if (!allowed()) throw new Error('DENIED');
  const pcm = new DataView(await voice.audioBlob().arrayBuffer());
  if (!allowed()) throw new Error('DENIED');
  const channels = pcm.getUint16(22, true), rate = pcm.getUint32(24, true);
  const first = Math.ceil(startUs * rate / 1e6);
  const at = (timeUs: number) => Math.ceil(timeUs * rate / 1e6) - first;
  const count = at(endUs);
  const read = (i: number, c: number) => pcm.getInt16(44 + 2 * (i * channels + c), true) / 32768;

  // History-dependent VAD is computed once in source order. The FFT is lazy:
  // dragging to the end of a long clip costs only one spectrum per sampled hop.
  const levels = new Float32Array(Math.ceil((endUs - startUs) / HOP_US));
  let cursor = 0, voiced = false;
  for (let k = 0; k < levels.length; k++) {
    const stop = at(Math.min(endUs, startUs + (k + 1) * HOP_US));
    const length = stop - cursor;
    let sum = 0;
    for (; cursor < stop; cursor++) {
      for (let c = 0; c < channels; c++) sum += read(cursor, c) ** 2;
    }
    const rms = Math.sqrt(sum / Math.max(1, length * channels));
    voiced = active(rms, voiced);
    if (voiced) levels[k] = rms;
  }
  const spectrum = createSpectrum(rate);
  const left = new Float32Array(N), right = channels === 2 ? new Float32Array(N) : undefined;
  let last = -1, frame = REST;
  function sample(sourceUs: number, playing = true): FormantLipSyncFrame {
    if (!Number.isSafeInteger(sourceUs) || sourceUs < 0) throw new Error('INVALID_TIME');
    if (playing !== true || !allowed() || sourceUs < startUs || sourceUs >= endUs) return REST;
    const k = Math.min(levels.length - 1, Math.floor((sourceUs - startUs + LOOKAHEAD_US) / HOP_US));
    if (!levels[k]) return REST;
    if (last === k) return frame;
    const start = at(startUs + k * HOP_US) - HALF;
    for (let i = 0; i < N; i++) {
      const index = start + i;
      const valid = index >= 0 && index < count;
      left[i] = valid ? read(index, 0) : 0;
      if (right) right[i] = valid ? read(index, 1) : 0;
    }
    last = k;
    return frame = spectrum(left, right, levels[k]!);
  }
  if (!allowed()) throw new Error('DENIED');
  return Object.freeze({ startUs, endUs, allowed, sample });
}
