// Local Xiaohe rig only. No document handles, SDK calls or playback events.
export interface PerformanceCue {
  startUs: number;
  endUs: number;
  motion: 'idle' | 'greet' | 'explain';
  expression: 'natural' | 'smile' | 'emphasis';
}

interface Shape {
  browY: number;
  smile: number;
  mouthWidth: number;
  mouthHeight: number;
}

export interface PerformanceFrame {
  values: {
    ParamAngleX: number;
    ParamBodyAngleZ: number;
    ParamEyeBallX: number;
    ParamEyeBallY: number;
    ParamEyeLOpen: number;
    ParamEyeROpen: number;
    ParamMouthOpenY: number;
  };
  shape: Shape;
  dropDeg: number;
}

interface Expression extends Shape {
  mouthOpen: number;
  eyeOpen: number;
}

// [timeUs, turn degrees, lean degrees, gaze x, gaze y, bilateral eye aperture]
type Key = [number, number, number, number, number, number];
interface Score {
  format: string;
  characterId: string;
  rigSha256LF: string;
  review: string;
  releaseAuthorized: boolean;
  blendUs: number;
  motions: Record<PerformanceCue['motion'], Key[]>;
  expressions: Record<PerformanceCue['expression'], Expression>;
  physics: {
    target: string;
    stepUs: number;
    mass: number;
    stiffness: number;
    damping: number;
    drive: number;
    limitDeg: number;
  };
}

const rigHash = 'bb4eef6aacccfa837f4cd46ba431aae3bf6fa9adafade556fb1bce80ee5bbaa6';
const rest: Key = [0, 0, 0, 0, 0, 1];
const neutral: Expression = { eyeOpen: 1, browY: 0, mouthWidth: 1, mouthHeight: 1, smile: 0, mouthOpen: 0 };

function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new Error('Xiaohe: ' + reason);
}

function fields(obj: unknown, keys: string) {
  check(obj && typeof obj === 'object' && !Array.isArray(obj)
    && Object.keys(obj).sort().join(' ') === keys.split(' ').sort().join(' ')
    && keys.split(' ').every(k => Object.hasOwn(obj, k)), 'fields ' + keys);
}

function range(n: number, low: number, high: number) {
  check(Number.isFinite(n) && n >= low && n <= high, 'range ' + low + '..' + high);
}

function time(n: number) {
  check(Number.isSafeInteger(n) && n >= 0, 'integer microseconds');
}

function validate(s: Score, cues: readonly PerformanceCue[]) {
  fields(s, 'format characterId rigSha256LF review releaseAuthorized blendUs motions expressions physics');
  check(s.format === 'kaiwu.xiaohe.performance/1' && s.characterId === 'guide-01'
    && s.rigSha256LF === rigHash && s.review === 'required' && s.releaseAuthorized === false, 'binding');
  time(s.blendUs);
  range(s.blendUs, 100000, 500000);
  fields(s.motions, 'idle greet explain');
  for (const keys of Object.values(s.motions)) {
    check(Array.isArray(keys) && keys.length >= 3 && keys.length <= 512, 'motion keys');
    let last = -1;
    for (const key of keys) {
      check(Array.isArray(key) && key.length === 6, 'key layout');
      const [t, turn, lean, x, y, eye] = key;
      time(t);
      check(t > last && t <= 60000000, 'key order');
      range(turn, -25, 25);
      range(lean, -5, 5);
      range(x, -1, 1);
      range(y, -1, 1);
      range(eye, 0, 1);
      last = t;
    }
    check(keys[0]![0] === 0 && rest.slice(1).every((v, i) =>
      keys[0]![i + 1] === v && keys.at(-1)![i + 1] === v), 'rest seam');
  }
  fields(s.expressions, 'natural smile emphasis');
  for (const e of Object.values(s.expressions)) {
    fields(e, 'eyeOpen browY mouthWidth mouthHeight smile mouthOpen');
    range(e.eyeOpen, 0, 1);
    range(e.browY, -8, 3);
    range(e.mouthWidth, 0.62, 1.3);
    range(e.mouthHeight, 0.8, 1.2);
    range(e.smile, 0, 1);
    range(e.mouthOpen, 0, 1);
  }
  const p = s.physics;
  fields(p, 'target stepUs mass stiffness damping drive limitDeg');
  check(p.target === 'drop' && p.stepUs === 5000, 'drop binding');
  range(p.mass, 0.5, 2);
  range(p.stiffness, 50, 300);
  range(p.damping, 2, 18);
  range(p.drive, 0.01, 1);
  range(p.limitDeg, 1, 10);
  check(Array.isArray(cues), 'cue list');
  let end = 0;
  for (const c of cues) {
    fields(c, 'startUs endUs motion expression');
    time(c.startUs);
    time(c.endUs);
    check(c.startUs >= end && c.endUs > c.startUs && c.endUs <= 600000000, 'cue interval');
    check(typeof c.motion === 'string' && Object.hasOwn(s.motions, c.motion)
      && typeof c.expression === 'string' && Object.hasOwn(s.expressions, c.expression), 'cue binding');
    end = c.endUs;
  }
}

const smooth = (u: number) => u * u * (3 - 2 * u);
const mix = (a: number, b: number, u: number) => (1 - u) * a + u * b;

function keyAt(keys: Key[], elapsed: number, loop: boolean): Key {
  const duration = keys.at(-1)![0];
  const t = loop ? elapsed % duration : Math.min(duration, elapsed);
  const i = keys.findIndex(k => k[0] >= t);
  if (!i) return keys[0]!;
  const a = keys[i - 1]!, b = keys[i]!;
  const u = smooth((t - a[0]) / (b[0] - a[0]));
  return [t, mix(a[1], b[1], u), mix(a[2], b[2], u), mix(a[3], b[3], u),
    mix(a[4], b[4], u), mix(a[5], b[5], u)];
}

function pose(k = rest, e = neutral) {
  return { turn: k[1], lean: k[2], x: k[3], y: k[4], ...e, eyeOpen: k[5] * e.eyeOpen };
}
type Pose = ReturnType<typeof pose>;

// Capture the outgoing pose even when a new cue interrupts a blend.
function choreography(s: Score, cues: readonly PerformanceCue[]) {
  const spans: { start: number; from: Pose; cue?: PerformanceCue }[] = [];
  function at(t: number) {
    let lo = 0, hi = spans.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (spans[mid]!.start <= t) lo = mid + 1;
      else hi = mid;
    }
    if (!lo) return pose();
    const { start, from, cue } = spans[lo - 1]!;
    const dt = t - start;
    const to = cue ? pose(keyAt(s.motions[cue.motion], dt, cue.motion !== 'greet'),
      s.expressions[cue.expression]) : pose();
    if (dt >= s.blendUs) return to;
    const u = smooth(dt / s.blendUs);
    for (const k of Object.keys(to) as (keyof Pose)[]) to[k] = mix(from[k], to[k], u);
    return to;
  }
  for (const cue of cues) {
    spans.push({ start: cue.startUs, from: at(cue.startUs), cue });
    spans.push({ start: cue.endUs, from: at(cue.endUs) });
  }
  return at;
}

// L06 drop has no local yaw delta. Its head inherits 144 board units of body shear.
function anchor(p: Pose) {
  return (5.408 + 144 * 0.018) * p.turn / 25 + 144 * Math.tan(p.lean * Math.PI / 180);
}

function pendulum(s: Score, at: (t: number) => Pose, endUs: number) {
  const p = s.physics;
  const dt = p.stepUs / 1e6;
  // Cache each fixed-step position. The integration cursor only advances, including on seeks.
  const angles = new Float64Array(Math.ceil((endUs + s.blendUs) / p.stepUs) + 1);
  let cursor = 0, velocity = 0, x = 0, dx = 0;
  return (t: number) => {
    const tick = t / p.stepUs;
    if (tick >= angles.length - 1) return 0;
    while (cursor < Math.ceil(tick)) {
      const next = anchor(at((cursor + 1) * p.stepUs));
      const acceleration = (next - x - dx) / (dt * dt);
      dx = next - x;
      x = next;
      const a = angles[cursor]!;
      velocity += dt * ((-p.stiffness * a - p.damping * velocity) / p.mass + p.drive * acceleration);
      const proposed = a + dt * velocity;
      const bounded = Math.max(-p.limitDeg, Math.min(p.limitDeg, proposed));
      if (bounded !== proposed) velocity = 0;
      angles[++cursor] = bounded;
    }
    const i = Math.floor(tick);
    return mix(angles[i]!, angles[i + 1]!, tick - i);
  };
}

function frame(p: Pose, angle: number, mouth = p.mouthOpen): PerformanceFrame {
  range(mouth, 0, 1);
  return {
    values: {
      ParamAngleX: p.turn, ParamBodyAngleZ: p.lean, ParamEyeBallX: p.x, ParamEyeBallY: p.y,
      ParamEyeLOpen: p.eyeOpen, ParamEyeROpen: p.eyeOpen, ParamMouthOpenY: mouth,
    },
    shape: { browY: p.browY, smile: p.smile, mouthWidth: p.mouthWidth, mouthHeight: p.mouthHeight },
    dropDeg: angle,
  };
}

/** Inputs are local decoded JSON and L06 rig text. Keep the unmodified underlying layer on stop. */
export async function openPerformance(config: unknown, rigText: string, segments: readonly PerformanceCue[]) {
  const s = structuredClone(config) as Score;
  const cues = structuredClone(segments);
  validate(s, cues);
  const bytes = new TextEncoder().encode(rigText.replace(/\r\n/g, '\n'));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  check(Array.from(digest, v => v.toString(16).padStart(2, '0')).join('') === rigHash, 'rig digest');
  const at = choreography(s, cues);
  const endUs = cues.at(-1)?.endUs ?? 0;
  const angle = pendulum(s, at, endUs);
  return {
    endUs,
    exportConfig: () => JSON.stringify(s, null, 2) + '\n',
    sample(tUs: number, mouth?: number): PerformanceFrame {
      time(tUs);
      const weight = 1 - smooth(Math.min(1, Math.max(0, (tUs - endUs) / s.blendUs)));
      return frame(at(tUs), angle(tUs) * weight, mouth);
    },
  };
}
