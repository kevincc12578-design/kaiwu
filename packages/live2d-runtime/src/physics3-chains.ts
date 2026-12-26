export type Physics3ChainId =
  | 'hairFront' | 'hairSideL' | 'hairSideR' | 'hairBackL' | 'hairBackR'
  | 'ahoge' | 'headgear' | 'eyeJellyX' | 'eyeJellyY' | 'lashWiggle'
  | 'earringL' | 'earringR' | 'ribbonL' | 'ribbonR';

export interface PendulumSegmentSpec {
  length: number;
  stiffness: number;
  damping: number;
  reaction: number;
  scale: number;
}

export interface Physics3ChainConfig {
  id: Physics3ChainId;
  segments: readonly PendulumSegmentSpec[];
  maxAngle: number;
}

export interface Physics3Snapshot {
  timeSec: number;
  chains: Record<Physics3ChainId, readonly number[]>;
}

export interface Physics3Input {
  headX: number;
  headY: number;
  headZ: number;
  blinkL: number;
  blinkR: number;
}

export interface SeekablePhysics3Solver {
  evaluateAt(targetTimeSec: number, sampleInput: (t: number) => Physics3Input): Physics3Snapshot;
  stepRealtime(dtSec: number, input: Physics3Input): Physics3Snapshot;
  reset(): void;
}

const HZ = 240, STEP_DT = 1 / HZ, WARMUP_SEC = 2;
const neutral: Physics3Input = { headX: 0, headY: 0, headZ: 0, blinkL: 0, blinkR: 0 };

function segment(length: number, stiffness: number, damping: number, reaction: number, scale: number) {
  return { length, stiffness, damping, reaction, scale };
}

function chain(id: Physics3ChainId, ...segments: PendulumSegmentSpec[]): Physics3ChainConfig {
  return { id, segments, maxAngle: 1.35 };
}

// Keep the default modes underdamped with a short decay time. Shorter
// segments respond at higher frequencies, even with comparable stiffness.
const side = [segment(.83, 188, 24, .85, .26), segment(.72, 167, 23, .42, .21)];
const back = [segment(1, 184, 25, .78, .2), segment(.9, 178, 24, .4, .16), segment(.8, 165, 24, .32, .12)];
const earring = [segment(.68, 156, 22, 1.1, .31), segment(.5, 129, 23, .45, .16)];
const ribbon = [segment(.85, 177, 24, .9, .3), segment(.73, 168, 24, .46, .22), segment(.61, 143, 23, .34, .18)];

export const DEFAULT_PHYSICS3_CHAINS: readonly Physics3ChainConfig[] = [
  chain('hairFront', segment(.65, 181, 23, .8, .16), segment(.53, 162, 22, .4, .13)),
  chain('hairSideL', ...side), chain('hairSideR', ...side),
  chain('hairBackL', ...back), chain('hairBackR', ...back),
  chain('ahoge', segment(.43, 207, 21, .95, .22)),
  chain('headgear', segment(.56, 212, 24, .72, .12)),
  chain('eyeJellyX', segment(.35, 220, 25, .5, .05)),
  chain('eyeJellyY', segment(.35, 218, 25, .52, .045)),
  chain('lashWiggle', segment(.38, 210, 24, .57, .065)),
  chain('earringL', ...earring), chain('earringR', ...earring),
  chain('ribbonL', ...ribbon), chain('ribbonR', ...ribbon),
];

function checked(chains: readonly Physics3ChainConfig[]) {
  const ids = new Set(DEFAULT_PHYSICS3_CHAINS.map(c => c.id));
  const inRange = (v: number, min: number, max = Number.MAX_VALUE) => v >= min && v <= max;
  return chains.map(({ id, segments, maxAngle = 1.35 }) => {
    if (!ids.delete(id) || !Number.isFinite(maxAngle) || maxAngle <= 0 || !inRange(segments.length, 1, 3))
      throw new RangeError('INVALID_PHYSICS3_CHAIN');
    for (const s of segments) {
      if (!inRange(s.length, .35) || !inRange(s.stiffness, 15, 220) || !inRange(s.damping, 1.5, 25)
        || !inRange(s.reaction, 0, 2.5) || !Number.isFinite(s.scale))
        throw new RangeError('INVALID_PHYSICS3_SEGMENT');
    }
    return { id, segments: segments.map(s => ({ ...s })), maxAngle };
  });
}

function validateInput(p: Physics3Input) {
  if (![p.headX, p.headY, p.headZ, p.blinkL, p.blinkR].every(Number.isFinite))
    throw new RangeError('INVALID_PHYSICS3_INPUT');
  return p;
}

// Project linear motion and head roll onto the local swing axis.
function drive(id: Physics3ChainId, p: Physics3Input) {
  const blink = (p.blinkL + p.blinkR) * .5;
  switch (id) {
    case 'eyeJellyX': return p.headX + .15 * p.headZ;
    case 'eyeJellyY': return p.headY + .65 * blink;
    case 'lashWiggle': return blink + .15 * p.headY;
    default: {
      const side = id.endsWith('L') ? -1 : id.endsWith('R') ? 1 : 0;
      return p.headX + (.18 + side * .36) * p.headY + (id === 'ahoge' ? -.55 : .55) * p.headZ;
    }
  }
}

function newState(config: readonly Physics3ChainConfig[], initial: Physics3Input) {
  return config.map(({ id, segments, maxAngle }) => ({
    id, maxAngle, position: drive(id, initial), velocity: 0,
    links: segments.map(spec => ({ spec, angle: 0, omega: 0 })),
  }));
}

type State = ReturnType<typeof newState>;

function advance(state: State, input: Physics3Input) {
  for (const c of state) {
    const position = drive(c.id, input);
    const velocity = (position - c.position) * HZ;
    const acceleration = (velocity - c.velocity) * HZ;
    c.position = position;
    c.velocity = velocity;
    let parent = 0;
    for (const link of c.links) {
      const { length, stiffness, damping, reaction, scale } = link.spec;
      const torque = -stiffness * Math.sin(link.angle) - reaction * (scale * acceleration + parent);
      const previous = link.omega;
      link.omega += STEP_DT * (torque / length - damping * link.omega);
      link.angle += STEP_DT * link.omega;
      if (Math.abs(link.angle) >= c.maxAngle) {
        link.angle = Math.sign(link.angle) * c.maxAngle;
        link.omega *= -.2;
      }
      // Include the soft-stop impulse in the next link's pivot acceleration.
      parent = length * (link.omega - previous) * HZ;
    }
  }
}

function snapshot(state: State, timeSec: number): Physics3Snapshot {
  const chains = {} as Physics3Snapshot['chains'];
  for (const c of DEFAULT_PHYSICS3_CHAINS) chains[c.id] = [];
  for (const c of state) chains[c.id] = c.links.map(l => l.angle);
  return { timeSec, chains };
}

function interpolate(a: Physics3Input, b: Physics3Input, f: number): Physics3Input {
  if (f >= 1) return b;
  const mix = (x: number, y: number) => x + (y - x) * f;
  return { headX: mix(a.headX, b.headX), headY: mix(a.headY, b.headY), headZ: mix(a.headZ, b.headZ),
    blinkL: mix(a.blinkL, b.blinkL), blinkR: mix(a.blinkR, b.blinkR) };
}

export function createSeekablePhysics3Solver(
  chains: readonly Physics3ChainConfig[] = DEFAULT_PHYSICS3_CHAINS,
): SeekablePhysics3Solver {
  const config = checked(chains);
  let live = newState(config, neutral), previous = neutral;
  let ticks = 0, remainder = 0;
  return {
    evaluateAt(targetTimeSec, sampleInput) {
      if (!Number.isFinite(targetTimeSec) || targetTimeSec < 0) throw new RangeError('INVALID_TIME');
      // Retain the global 240 Hz phase even when the playhead is between ticks.
      const end = Math.floor(targetTimeSec * HZ + 1e-9);
      if (!Number.isSafeInteger(end)) throw new RangeError('INVALID_TIME');
      const start = Math.max(0, targetTimeSec - WARMUP_SEC);
      const state = newState(config, start ? validateInput(sampleInput(start)) : neutral);
      const first = Math.max(1, end - WARMUP_SEC * HZ + 1);
      for (let tick = first; tick <= end; tick++) advance(state, validateInput(sampleInput(tick / HZ)));
      return snapshot(state, targetTimeSec);
    },
    stepRealtime(dtSec, input) {
      if (!Number.isFinite(dtSec) || dtSec < 0) throw new RangeError('INVALID_TIME');
      validateInput(input);
      const elapsed = dtSec * HZ;
      const count = Math.floor(remainder + elapsed + 1e-9);
      if (!Number.isSafeInteger(ticks + count)) throw new RangeError('INVALID_TIME');
      for (let i = 1; i <= count; i++) {
        advance(live, interpolate(previous, input, (i - remainder) / elapsed));
      }
      remainder += elapsed - count;
      ticks += count;
      if (dtSec > 0) previous = { ...input };
      return snapshot(live, (ticks + remainder) / HZ);
    },
    reset() {
      ticks = remainder = 0;
      previous = neutral;
      live = newState(config, neutral);
    },
  };
}
