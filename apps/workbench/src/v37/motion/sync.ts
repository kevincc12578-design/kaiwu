import type { v37 } from '@kaiwu/core-contracts';
import type { stagePlan } from '../character/stage.js';

type Plan = ReturnType<typeof stagePlan>;
export type Manual = { startUs: number; endUs: number; level: number };
export type Binding = {
  markerId: string;
  findingId: string;
  label: string;
  /** Optional MX04 step accent. Otherwise point for the entire approved paragraph. */
  accentTarget?: string;
};
export type Mix = { sourceUs: number; us: number; writer: 'manual' | 'audio' | 'rest';
  level: number; envelope: number; findingId?: string; expression: string; active: string[] };

const time = (n: number) => Number.isSafeInteger(n) && n >= 0;

export function mouthMixer(durationUs: number, manual: readonly Manual[]) {
  if (!time(durationUs) || !durationUs) throw Error('INVALID_TIME');
  let end = 0;
  const patches = manual.map(({ startUs, endUs, level }) => {
    if (startUs < end) throw Error('WRITER_CONFLICT');
    if (!time(startUs) || !time(endUs) || startUs >= endUs || endUs > durationUs ||
      !Number.isFinite(level) || level < 0 || level > 1) throw Error('INVALID_PATCH');
    end = endUs;
    return { startUs, endUs, level };
  });
  return (us: number, playing: boolean, envelope: number): Pick<Mix, 'writer' | 'level'> => {
    if (!time(us) || us > durationUs) throw Error('INVALID_TIME');
    if (!Number.isFinite(envelope) || envelope < 0 || envelope > 1) throw Error('INVALID_LEVEL');
    if (!playing || us === durationUs) return { writer: 'rest', level: 0 };
    const patch = patches.find(p => p.startUs <= us && us < p.endUs);
    return patch ? { writer: 'manual', level: patch.level } : { writer: 'audio', level: envelope };
  };
}

function accentSpan(timeline: v37.Timeline, target: string) {
  const tracks = timeline.tracks.filter(t => t.target === target && t.property === 'accent');
  if (tracks.length > 1) throw Error('WRITER_CONFLICT');
  const track = tracks[0];
  if (!track || track.interpolation !== 'step' || track.keys[0]?.t !== 0) throw Error('INVALID_ACCENT');
  let previous = -1, start = -1, end = timeline.durationUs;
  for (const { t, v } of track.keys) {
    if (!time(t) || t <= previous || t > timeline.durationUs || (v !== 0 && v !== 1))
      throw Error('INVALID_ACCENT');
    previous = t;
    if (v && start < 0) start = t;
    if (!v && start >= 0 && end === timeline.durationUs) end = t;
    if (v && t >= end) throw Error('AMBIGUOUS_ACCENT');
  }
  if (start < 0 || start >= end) throw Error('INVALID_ACCENT');
  return [start, end] as const;
}

/** Timeline and bindings belong to the same reviewed revision as the stage.
 * The approved audio can start at a non-zero PTS. Only project times are relative. */
export function coordinate({ cues, voice }: Plan, timeline: v37.Timeline,
  bindings: readonly Binding[], manual: readonly Manual[] = []) {
  if (!voice || !voice.allowed()) throw Error('DENIED');
  if (timeline.clock !== 'audio' || timeline.durationUs !== voice.endUs - voice.startUs)
    throw Error('CLOCK_MISMATCH');
  const mix = mouthMixer(timeline.durationUs, manual);
  const ids = new Set<string>();
  const marks = timeline.markers.map(({ id, source, sourceRef, atUs }) => {
    if (ids.has(id) || !id || !time(atUs) || atUs >= timeline.durationUs ||
      source !== 'audio' || sourceRef !== voice.sourceId) throw Error('INVALID_MARKER');
    ids.add(id);
    const binding = bindings.find(b => b.markerId === id);
    const cue = cues.find(c => c.findingId === binding?.findingId);
    if (!binding?.label.trim() || !cue) throw Error('UNBOUND_MARKER');
    const captionUs = cue.startUs - voice.startUs;
    const [startUs, endUs] = binding.accentTarget === undefined
      ? [captionUs, cue.endUs - voice.startUs] : accentSpan(timeline, binding.accentTarget);
    return { ...binding, atUs, captionUs, startUs, endUs };
  });
  if (!marks.length || marks.length !== bindings.length) throw Error('UNBOUND_MARKER');
  return {
    marks,
    sample(sourceUs: number, live: boolean): Mix {
      if (!voice.allowed()) throw Error('DENIED');
      const us = sourceUs - voice.startUs;
      const envelope = voice.sample(sourceUs, live);
      const cue = cues.find(c => c.startUs <= sourceUs && sourceUs < c.endUs);
      const active = marks.filter(m => m.startUs <= us && us < m.endUs).map(m => m.markerId);
      return { sourceUs, us, envelope, ...mix(us, live, envelope), active,
        findingId: cue?.findingId, expression: cue?.expression ?? 'natural' };
    },
  };
}

export function offset(id: string, expected: number, observed?: number) {
  if (!time(expected) || (observed !== undefined && !time(observed))) throw Error('INVALID_TIME');
  if (observed === undefined) return { deltaUs: null, status: 'UNKNOWN' };
  const deltaUs = observed - expected;
  return { deltaUs, status: id !== 'date' ? 'RECORDED' : Math.abs(deltaUs) <= 80000 ? 'PASS' : 'FAIL' };
}
