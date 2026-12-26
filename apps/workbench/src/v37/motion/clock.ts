import type { v37 } from '@kaiwu/core-contracts';

type Grid = Pick<v37.Timeline, 'durationUs' | 'fps'>;

function nat(n: number) {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('INVALID_TIME');
  return n;
}

export function frameCount({ durationUs, fps: { num, den } }: Grid) {
  if (!nat(num) || !nat(den)) throw new RangeError('INVALID_FPS');
  const scale = 1000000n * BigInt(den);
  const count = Number((BigInt(nat(durationUs)) * BigInt(num) + scale - 1n) / scale);
  if (!Number.isSafeInteger(count)) throw new RangeError('FRAME_COUNT_OVERFLOW');
  return count;
}

export function frameUs(grid: Grid, n: number) {
  if (!Number.isSafeInteger(n) || n < 0 || n >= frameCount(grid)) throw new RangeError('INVALID_FRAME');
  return Number(BigInt(n) * 1000000n * BigInt(grid.fps.den) / BigInt(grid.fps.num));
}

// Irregular media uses decoded presentation timestamps, never project fps.
export function sourceIndex(ptsUs: readonly number[]) {
  const pts = ptsUs.map(nat);
  if (pts.some((t, i) => i > 0 && t <= pts[i - 1]!)) throw new RangeError('INVALID_TIME');
  return (us: number) => {
    nat(us);
    let lo = 0, hi = pts.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (pts[mid]! <= us) lo = mid + 1;
      else hi = mid;
    }
    return lo - 1;
  };
}

type Media = Pick<HTMLMediaElement, 'currentTime' | 'play' | 'pause' | 'seeking' | 'ended'>;
type Source = { audio: Media } | { nowMs: () => number };

/**
 * One instance per forward traversal. Render on tick. Seek and resume are
 * silent random access. Only tick returns newly crossed cues, once per id.
 * A null sample is the exclusive end, never an extra frame.
 */
export function playback<T>(timeline: v37.Timeline, source: Source, sample: (us: number) => T) {
  const audio = 'audio' in source ? source.audio : undefined;
  if (timeline.clock !== (audio ? 'audio' : 'monotonic')) throw new Error('CLOCK_MISMATCH');
  const now = () => !audio && 'nowMs' in source ? nat(Math.round(source.nowMs() * 1000)) : 0;
  const end = timeline.durationUs;
  const markers = [...timeline.markers].sort((a, b) => a.atUs - b.atUs);
  const sent = new Set<string>();
  let running = false, cursor = 0, anchor = 0, start = 0, generation = 0;
  // Keep the event boundary separate from the rendered sample. play() may
  // resolve just past a marker, and seeking must not consume the skipped range.
  let boundary = audio ? Math.min(end, nat(Math.round(audio.currentTime * 1e6))) : 0;
  if (boundary === 0) boundary = -1;
  function position() {
    if (audio) return Math.min(end, nat(Math.round(audio.currentTime * 1e6)));
    return Math.min(end, nat(start + (now() - anchor)));
  }
  function render(us: number, events: v37.Marker[] = []) {
    const state = us === end ? null : sample(us);
    cursor = us;
    return { us, state, events };
  }
  return {
    async resume() {
      if (running || cursor === end || !end) return render(cursor);
      const token = ++generation;
      if (audio && !audio.seeking && position() !== cursor) boundary = position();
      try {
        if (audio) await audio.play();
      } catch (error) {
        if (generation === token) throw error;
      }
      if (generation !== token) return render(cursor);
      start = cursor;
      anchor = now();
      running = true;
      return render(audio?.seeking ? cursor : position());
    },
    pause() {
      generation++;
      audio?.pause();
      const us = running && !audio?.seeking ? position() : cursor;
      if (running) boundary = us;
      running = false;
      return render(us);
    },
    seek(us: number) {
      if (nat(us) > end) throw new RangeError('INVALID_TIME');
      if (us === end) {
        generation++;
        running = false;
        audio?.pause();
      }
      if (audio) audio.currentTime = us / 1e6;
      start = us;
      anchor = now();
      boundary = us;
      return render(us);
    },
    tick() {
      if (!running || audio?.seeking) return render(cursor);
      const us = position();
      const events = markers.filter(m => m.atUs < end && m.atUs <= us &&
        m.atUs > boundary && !sent.has(m.id));
      const result = render(us, events);
      boundary = us;
      for (const m of events) sent.add(m.id);
      if (us === end || audio?.ended) {
        running = false;
        audio?.pause();
      }
      return result;
    },
  };
}
