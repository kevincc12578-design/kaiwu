import type { PreviewGrant } from './loader.js';
import type { openPerformance } from './performance.js';

type Groups = PreviewGrant['package']['groups'];
type Range = { id: string; min: number; max: number; baseline: number };
type Calibration = { id: string; closed: number; open: number };
const calibrate = '请手工校准口型参数、闭口基准和开口范围';

function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new Error(reason);
}

const time = (v: number) => Number.isSafeInteger(v) && v >= 0;
const hash = (s: string) => /^[a-f0-9]{64}$/.test(s);

/** For a single loaded model. Explicit calibration replaces an absent or unsuitable group. */
export function bindMouth(groups: Groups, ranges: readonly Range[], manual?: readonly Calibration[]) {
  const lip = groups.filter(g => g.target === 'Parameter' && g.name === 'LipSync');
  check(manual || lip.length === 1, calibrate);
  const ids = manual ? manual.map(p => p.id) : lip[0]!.ids;
  check(ids.length && new Set(ids).size === ids.length, calibrate);
  const parameters = ids.map((id, i) => {
    const found = ranges.filter(p => p.id === id);
    check(id && found.length === 1, calibrate);
    const { min, max, baseline } = found[0]!;
    const closed = manual ? manual[i]!.closed : baseline;
    const open = manual ? manual[i]!.open : max;
    check([min, max, baseline, closed, open].every(Number.isFinite) && min < max
      && [baseline, closed, open].every(v => min <= v && v <= max) && open !== closed, calibrate);
    return Object.freeze({ id, min, max, closed, open });
  });
  return {
    parameters: Object.freeze(parameters),
    sample(level: number) {
      check(Number.isFinite(level) && level >= 0 && level <= 1, 'INVALID_LEVEL');
      return parameters.map(({ id, min, max, closed, open }) =>
        ({ id, value: Math.max(min, Math.min(max, closed * (1 - level) + open * level)) }));
    },
  };
}

// Read the loaded Core model's parameter table, never guess a missing parameter by ID.
interface CoreParameters {
  ids: readonly string[];
  minimumValues: Float32Array;
  maximumValues: Float32Array;
  defaultValues: Float32Array;
  values: Float32Array;
}

export function bindCoreMouth(groups: Groups, core: CoreParameters, manual?: readonly Calibration[]) {
  const { ids, minimumValues, maximumValues, defaultValues, values } = core;
  check([minimumValues, maximumValues, defaultValues, values].every(a => a.length === ids.length), calibrate);
  const binding = bindMouth(groups, ids.map((id, i) => ({
    id, min: minimumValues[i]!, max: maximumValues[i]!, baseline: defaultValues[i]!,
  })), manual);
  const indices = binding.parameters.map(p => ids.indexOf(p.id));
  return {
    parameters: binding.parameters,
    // Host calls once after blending and before model.update(). Drop binding on unload.
    apply(level: number) {
      const updates = binding.sample(level);
      check(core.values === values && values.length === ids.length && indices.every((idx, i) =>
        core.ids[idx] === updates[i]!.id), 'STALE_MODEL');
      updates.forEach(({ value }, i) => { values[indices[i]!] = value; });
    },
  };
}

export interface VoiceRef {
  projectId: string;
  revision: number;
  sourceId: string;
  assetSha256: string;
  spanUs: readonly [number, number];
}

// From the trusted project service after voice approval and B03 Recording.replay(spanUs).
// The digest here covers the replay WAV, not the original asset.
export interface VoiceGrant extends VoiceRef {
  approvalRef: string;
  replaySha256: string;
  expiresAt: number;
  revoked: AbortSignal;
}

function envelope(wav: Uint8Array, start: number, end: number) {
  const d = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  const u16 = (i: number) => d.getUint16(i, true);
  const u32 = (i: number) => d.getUint32(i, true);
  const tag = (i: number, text: string) => [...text].every((c, j) => wav[i + j] === c.charCodeAt(0));
  check(wav.length > 44 && tag(0, 'RIFF') && u32(4) === wav.length - 8 && tag(8, 'WAVEfmt ')
    && u32(16) === 16 && u16(20) === 1 && u16(34) === 16 && tag(36, 'data')
    && u32(40) === wav.length - 44, 'INVALID_REPLAY');
  const channels = u16(22), rate = u32(24), stride = 2 * channels;
  check((channels === 1 || channels === 2) && rate >= 8000 && rate <= 192000
    && u16(32) === stride && u32(28) === rate * stride, 'INVALID_REPLAY');
  // Same sample boundaries as B03, including non-integral microseconds at EOF.
  const first = Math.ceil(start * rate / 1e6);
  const count = Math.ceil(end * rate / 1e6) - first;
  check(Number.isSafeInteger(end * rate) && count * stride === wav.length - 44, 'INVALID_SPAN');
  const stepUs = 10000;
  const levels = new Float32Array(Math.ceil((end - start) / stepUs));
  let frame = 0, previous = 0;
  for (let k = 0; k < levels.length; k++) {
    const stop = Math.ceil(Math.min(end, start + (k + 1) * stepUs) * rate / 1e6) - first;
    const samples = (stop - frame) * channels;
    let energy = 0;
    for (; frame < stop; frame++) {
      for (let c = 0; c < channels; c++) {
        const x = d.getInt16(44 + frame * stride + c * 2, true) / 32768;
        energy += x * x;
      }
    }
    const rms = samples ? Math.sqrt(energy / samples) : 0;
    // Leave a closed frame between rapid syllables even at 2x/30 fps.
    // Precompute the 40 ms release so seeks are history independent.
    previous = Math.max(0, previous - .25, Math.min(1, (rms - .008) * 6));
    levels[k] = previous;
  }
  return (offsetUs: number) => levels[Math.floor(offsetUs / stepUs)] ?? 0;
}

export async function openLipSync(ref: VoiceRef, grant: VoiceGrant | null, replay: Uint8Array) {
  check(grant && grant.approvalRef?.trim() && grant.revoked instanceof AbortSignal, 'DENIED');
  const { expiresAt, revoked, replaySha256 } = grant;
  const allowed = () => !revoked.aborted && Number.isSafeInteger(expiresAt) && Date.now() < expiresAt;
  check(allowed(), 'DENIED');
  const [start, end] = ref.spanUs;
  check(time(ref.revision) && ref.projectId.trim() && ref.sourceId.trim() && hash(ref.assetSha256)
    && grant.projectId === ref.projectId && grant.revision === ref.revision
    && grant.sourceId === ref.sourceId && grant.assetSha256 === ref.assetSha256
    && ref.spanUs.length === 2 && grant.spanUs.length === 2
    && time(start) && time(end) && start < end && grant.spanUs[0] === start
    && grant.spanUs[1] === end, 'STALE_BASE');
  check(replay?.byteLength && replay.byteLength <= (256 << 20) + 44 && hash(replaySha256), 'NEED_EVIDENCE');
  const { projectId, revision, sourceId, assetSha256 } = ref;
  const playbackKey = JSON.stringify([ref.projectId, ref.assetSha256, start, end]);
  const bytes = new Uint8Array(replay);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  check(Array.from(digest, b => b.toString(16).padStart(2, '0')).join('') === replaySha256, 'NEED_EVIDENCE');
  check(allowed(), 'DENIED');
  const levelAt = envelope(bytes, start, end);
  function sample(sourceUs: number, playing: boolean) {
    check(time(sourceUs), 'INVALID_TIME');
    return playing === true && allowed() && sourceUs >= start && sourceUs < end
      ? levelAt(sourceUs - start) : 0;
  }
  return Object.freeze({
    projectId, revision, sourceId, assetSha256, playbackKey,
    startUs: start, endUs: end, sample, allowed, expiresAt, revoked,
    audioBlob() {
      check(allowed(), 'DENIED');
      return new Blob([bytes], { type: 'audio/wav' });
    },
    // L08's hash-checked Xiaohe rig takes normalized mouth values.
    frame(run: Awaited<ReturnType<typeof openPerformance>>, sourceUs: number, playing: boolean) {
      return run.sample(sourceUs, sample(sourceUs, playing));
    },
  });
}

export async function openFormantLipSync(grant: VoiceGrant | null, wav: Uint8Array,
  now: number | (() => number) = Date.now) {
  check(grant, 'DENIED');
  const voice = await openLipSync(grant, grant, wav);
  // Keep the legacy standalone replay module independently loadable.
  const { createFormantTimeline } = await import('./lip-sync-formant.js');
  return createFormantTimeline(voice, now);
}
