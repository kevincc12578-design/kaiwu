import type { Live2DKeyframeTrack, Live2DParamState, Live2DRigSpecV1 } from './doc-schema.js';
export type { Live2DKeyframeTrack, Live2DParamState, Live2DRigSpecV1 } from './doc-schema.js';

// The generic frame operation preserves the caller's full EditorialLayerDocV2 type.
export interface RigLayer {
  id: string;
  parallaxDepth?: number;
  transform: { x: number; y: number; width: number; height: number; rotation: number; scaleX: number; scaleY: number };
  props: Record<string, string | number | boolean | string[]>;
  opacity: number;
  visible: boolean;
  blendMode: string;
}
export interface RigDocument {
  width: number;
  height: number;
  layers: RigLayer[];
  assets?: Record<string, string>;
  live2d?: Live2DRigSpecV1;
}

/** Pure, closed over no module variables. The offline player embeds this very solver. */
export function evaluateLive2DState(rig: Live2DRigSpecV1, timeSec: number,
  pointer = { x: 0, y: 0 }, overrides: Partial<Live2DParamState> = {}): Live2DParamState {
  const duration = rig.durationSec;
  const k = rig.springStiffness, c = rig.springDamping;
  const mass = rig.springMass === undefined ? 1 : rig.springMass;
  if (![duration, timeSec, pointer.x, pointer.y, k, c, mass, rig.fps].every(Number.isFinite)
    || duration <= 0 || mass <= 0 || k <= 0 || c < 0 || rig.fps <= 0) throw new RangeError('INVALID_RIG');
  const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
  const clock = (s: number) => rig.loop ? ((s % duration) + duration) % duration : clamp(s, 0, duration);
  const t = Math.round(clock(timeSec) * 1e9) / 1e9;
  const omega = 2 * Math.PI / duration, phase = t * omega;
  const { sin, cos } = Math;
  const state: Live2DParamState = {
    ParamBreath: .5 + .5 * sin(phase * 2),
    ParamAngleX: 3.5 * sin(phase), ParamAngleY: 1.6 * cos(phase * 2),
    ParamAngleZ: 2.8 * sin(phase + .6),
    ParamEyeLOpen: .8, ParamEyeROpen: .8, ParamMouthOpenY: .3,
    ParamHairSway: 0, ParamTearShimmer: .5 + .5 * sin(phase * 7 + .8),
    ParamHeartGlow: 0, ParamHandPulse: .5 + .5 * sin(phase * 2 - 1),
    ParamParallaxX: rig.mouseTracking ? clamp(pointer.x, -1) : 0,
    ParamParallaxY: rig.mouseTracking ? clamp(pointer.y, -1) : 0,
  };
  const sample = (track: Live2DKeyframeTrack, at: number) => {
    const keys = track.keyframes;
    for (let i = 1; i < keys.length; i++) {
      const a = keys[i-1]!, b = keys[i]!;
      if (at > b.timeSec) continue;
      const u = clamp((at - a.timeSec) / (b.timeSec - a.timeSec));
      let f = u;
      if (a.easing === 'easeInOutSine') f = .5 - .5 * cos(u * Math.PI);
      if (a.easing === 'spring') {
        const response = (v: number) => 1 - Math.exp(-c * v / (2 * mass)) * cos(Math.sqrt(k / mass) * v);
        f = response(u) + u * (1 - response(1));
      }
      return a.value + (b.value - a.value) * f;
    }
    return keys[keys.length-1]!.value;
  };
  const tracks = new Map<keyof Live2DParamState, Live2DKeyframeTrack>();
  for (const track of rig.tracks) {
    let previous = -1;
    if (!Object.prototype.hasOwnProperty.call(state, track.param) || !track.keyframes.length
      || tracks.has(track.param)) throw new RangeError('INVALID_TRACK');
    for (const key of track.keyframes) {
      if (!Number.isFinite(key.value) || !Number.isFinite(key.timeSec)
        || key.timeSec < 0 || key.timeSec <= previous) throw new RangeError('INVALID_KEYFRAME');
      previous = key.timeSec;
    }
    tracks.set(track.param, track);
    state[track.param] = sample(track, t);
  }
  if (rig.expressionPreset === 'sweet-close') state.ParamEyeLOpen = state.ParamEyeROpen = 0;
  if (rig.expressionPreset === 'intense-stare') state.ParamEyeLOpen = state.ParamEyeROpen = 1;
  if (rig.expressionPreset === 'gentle-breathe') {
    state.ParamEyeLOpen = state.ParamEyeROpen = .45 + .1 * sin(2 * phase);
    state.ParamMouthOpenY = .08 + .2 * state.ParamBreath;
  }
  const px = state.ParamParallaxX, py = state.ParamParallaxY;
  state.ParamAngleX += 6 * px;
  state.ParamAngleY += 4 * py;

  // Replay a constant 1.5 s window from the equilibrium checkpoint on a 240 Hz grid.
  // Implicit Euler for m*x'' + c*x' + k*(x-target)=0 remains stable under stiff edits.
  // Fractional ticks interpolate two fixed states so random seeks never depend on playback.
  const dt = 1 / 240, tick = t / dt, end = Math.floor(tick);
  const tilt = tracks.get('ParamAngleZ');
  const spring = (drive: (s: number) => number) => {
    let position = drive(clock((end - 360) * dt)), speed = 0, before = position;
    for (let i = end - 359; i <= end + 1; i++) {
      const target = drive(clock(i * dt));
      speed = (mass * speed + dt * k * (target - position)) / (mass + dt * c + dt * dt * k);
      before = position;
      position += speed * dt;
    }
    return before + (position - before) * (tick - end);
  };
  if (!tracks.has('ParamHairSway')) state.ParamHairSway = spring(s => {
    const z = tilt ? sample(tilt, s) : 2.8 * sin(omega * s + .6);
    return -.17 * z + .16 * cos(4 * omega * s) + px * (.24 + .08 * sin(omega * s)) - .09 * py;
  });
  if (!tracks.has('ParamHeartGlow')) state.ParamHeartGlow = spring(s =>
    .52 + .31 * sin(omega * s * 6) + .12 * sin(omega * s * 12 - .5));
  for (const name of Object.keys(state) as (keyof Live2DParamState)[]) {
    const n = overrides[name] === undefined ? state[name] : overrides[name]!;
    if (!Number.isFinite(n)) throw new RangeError('INVALID_PARAMETER');
    state[name] = name.indexOf('ParamAngle') === 0 ? clamp(n, -30, 30)
      : name === 'ParamHairSway' || name.indexOf('ParamParallax') === 0 ? clamp(n, -1) : clamp(n);
  }
  return state;
}

/** Always sample the editable master. Frame transforms never mutate it. */
export function poseRigLayers<T extends RigDocument>(doc: T, state: Live2DParamState): T {
  if (!doc.live2d) return doc;
  const bindings = doc.live2d.partBindings;
  const layers = doc.layers.map(layer => {
    const depth = layer.parallaxDepth || 0;
    const transform = Object.assign({}, layer.transform);
    transform.x += depth * .06 * state.ParamParallaxX;
    transform.y += depth * .075 * state.ParamParallaxY;
    const id = layer.id;
    if ([bindings.headLayerId, bindings.eyesOverlayLayerId, bindings.mouthOverlayLayerId,
      bindings.hairLeftLayerId, bindings.hairRightLayerId].indexOf(id) !== -1) {
      transform.x += state.ParamAngleX * .00055;
      transform.y += (.5 - state.ParamBreath) * .013 + state.ParamAngleY * .0012;
      transform.rotation += state.ParamAngleZ;
      transform.scaleY *= 1 + .009 * (state.ParamBreath - .5);
      if (id === bindings.hairLeftLayerId || id === bindings.hairRightLayerId) {
        transform.rotation += .65 * state.ParamHairSway;
      }
    } else if (id === bindings.handsLayerId || id === bindings.frontHeartsLayerId) {
      transform.y += (.5 - state.ParamHandPulse) * .016;
    } else if (id === bindings.backHeartsLayerId) {
      transform.y += .012 * (state.ParamBreath - .5);
    }
    return Object.assign({}, layer, { transform, props: Object.assign({}, layer.props, state) });
  });
  return Object.assign({}, doc, { layers });
}
