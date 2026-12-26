import type { v37 } from '@kaiwu/core-contracts';
import { frameCount } from './clock.js';

type Spring = Readonly<{ mass: number; stiffness: number; damping: number }>;
export type Springs = Readonly<Record<string, Spring>>;
type State = { x: number; v: number };
const step = 4000;
const checkpoint = step * 64;

function upper(keys: v37.Track['keys'], us: number) {
  let lo = 0, hi = keys.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (keys[mid]!.t <= us) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function springTrack({ keys }: v37.Track, config: Spring) {
  const { mass, stiffness, damping } = config;
  if (Object.keys(config).length !== 3 || ![mass, stiffness, damping].every(Number.isFinite) ||
    mass <= 0 || stiffness <= 0 || damping < 0 ||
    0.004 * 0.004 * stiffness + 0.008 * damping >= 4 * mass) throw new Error('INVALID_SPRING');

  function advance({ x, v }: State, t: number, end: number) {
    let i = upper(keys, t);
    while (t < end) {
      const next = Math.min(t - t % step + step, end, keys[i]?.t ?? end);
      const dt = (next - t) / 1e6;
      const target = keys[Math.max(0, i - 1)]!.v;
      v += (stiffness * (target - x) - damping * v) / mass * dt;
      x += v * dt;
      if (!Number.isFinite(x) || !Number.isFinite(v)) throw new Error('INVALID_VALUE');
      t = next;
      if (keys[i]?.t === t) i++;
    }
    return { x, v };
  }

  const cache = [{ x: keys[0]!.v, v: 0 }];
  return (us: number) => {
    const index = Math.floor(us / checkpoint);
    if (index > 100000) throw new Error('CHECKPOINT_LIMIT');
    while (cache.length <= index) {
      const end = cache.length * checkpoint;
      cache.push(advance(cache.at(-1)!, end - checkpoint, end));
    }
    const checkpointUs = index * checkpoint;
    const state = advance(cache[index]!, checkpointUs, us);
    return { value: state.x, velocity: state.v, checkpointUs };
  };
}

function handles(a: v37.Key, b: v37.Key) {
  const [x, y] = a.out ?? [0, 0];
  const [dx, dy] = b.in ?? [0, 0];
  const z = (b.t - a.t) + dx;
  if (x < 0 || dx > 0 || x > z) throw new Error('INVALID_HANDLE');
  return [x, a.v + y, z, b.v + dy] as const;
}

function bezier(a: number, b: number, c: number, d: number, t: number) {
  const u = 1 - t;
  return u*u*u*a + 3*u*u*t*b + 3*u*t*t*c + t*t*t*d;
}

function curve({ keys, interpolation }: v37.Track, us: number) {
  const i = upper(keys, us);
  const a = keys[Math.max(0, i - 1)]!, b = keys[i];
  if (!i || !b || us === a.t || interpolation === 'step') return a.v;
  const span = b.t - a.t, elapsed = us - a.t, t = elapsed / span;
  if (interpolation === 'linear') return a.v + (b.v - a.v) * t;
  if (interpolation === 'smoothstep') return a.v + (b.v - a.v) * (t*t*(3-2*t));
  const [x,y,z,w] = handles(a,b);
  let lo = 0, hi = 1;
  for (let j = 0; j < 52; j++) {
    const mid = (lo + hi) / 2;
    if (bezier(0,x,z,span,mid) < elapsed) lo = mid;
    else hi = mid;
  }
  return bezier(a.v,y,w,b.v,(lo+hi)/2);
}

/** Input is the frozen result of v37.decode('Timeline', raw, scope). */
export function sampler(timeline: v37.Timeline, springs: Springs) {
  frameCount(timeline);
  const writers = new Set<string>();
  let count = 0;
  const tracks = timeline.tracks.map(track => {
    if (!track.keys.length) throw new Error('EMPTY_TRACK');
    const writer = JSON.stringify([track.target, track.property]);
    if (writers.has(writer)) throw new Error('WRITER_CONFLICT');
    writers.add(writer);
    if (track.interpolation === 'spring') {
      count++;
      if (!Object.hasOwn(springs, track.id) || !springs[track.id]) throw new Error('MISSING_SPRING');
      return springTrack(track, springs[track.id]!);
    }
    if (track.interpolation === 'cubic') {
      track.keys.slice(1).forEach((b, i) => handles(track.keys[i]!, b));
    }
    return (us: number) => {
      const value = curve(track, us);
      if (!Number.isFinite(value)) throw new Error('INVALID_VALUE');
      return { value, velocity: null, checkpointUs: null };
    };
  });
  if (count !== Object.keys(springs).length) throw new Error('UNKNOWN_SPRING');
  return (us: number) => {
    if (!Number.isSafeInteger(us) || us < 0 || us >= timeline.durationUs) throw new Error('INVALID_TIME');
    return tracks.map(track => track(us));
  };
}
