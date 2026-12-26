// Standalone offline kernel. Mirror motion_chain.hpp, including PRNG draw order.
export interface AttentionIntent {
  targetX: number;
  targetY: number;
  pointerInside: boolean;
  cameraActive?: boolean;
}

export interface MotionChainConfigV1 {
  fixedDtSec: number;
  dwellSec: number;
  returnSec: number;
  eyeOmega: number;
  eyeZeta: number;
  headDeadzoneNorm: number;
  headOmegaIn: number;
  headOmegaOut: number;
  bodyOmega: number;
  bodyYawShare: number;
  bodyPitchShare: number;
  bodyRollShare: number;
  idleEnabled: boolean;
  idleSeed: number;
  breathHz: number;
}

export const DEFAULT_MOTION_CHAIN_CONFIG: Readonly<MotionChainConfigV1> = Object.freeze({
  fixedDtSec: 1/120, dwellSec: .25, returnSec: .50,
  eyeOmega: 24, eyeZeta: .95, headDeadzoneNorm: .16,
  headOmegaIn: 9.5, headOmegaOut: 6, bodyOmega: 4.2,
  bodyYawShare: .18, bodyPitchShare: .12, bodyRollShare: .10,
  idleEnabled: true, idleSeed: 0x37c0ffee, breathHz: .23,
});

export interface MotionChainOutput {
  eyeBallX: number; eyeBallY: number;
  eyeLOpen: number; eyeROpen: number;
  angleX: number; angleY: number; angleZ: number;
  bodyAngleX: number; bodyAngleY: number; bodyAngleZ: number;
  posX: number; posY: number; posZ: number;
  headAccelX: number; headAccelY: number; headAccelZ: number;
  tick: number;
}

// Normalized angles, seconds. Keep the world-space modes observable for G4:
// the local eye angle changes even after the world gaze has locked.
export interface MotionChainState extends MotionChainOutput {
  worldAimX: number; worldAimY: number;
  eyeWorldX: number; eyeWorldY: number;
  eyeVelX: number; eyeVelY: number;
  headVelX: number; headVelY: number; headVelZ: number;
  bodyVelX: number; bodyVelY: number; bodyVelZ: number;
  hairAngleX: number; hairAngleY: number; hairAngleZ: number;
  hairVelX: number; hairVelY: number; hairVelZ: number;
  earringAngleRad: number; earringVelRad: number;
}

export interface DeterministicMotionChain {
  setIntent(intent: AttentionIntent): void;
  step(dtSec: number): MotionChainState;
  snapshot(): MotionChainState;
  reset(seed?: number): void;
}

const mode = () => ({x: 0, v: 0});
type Mode = ReturnType<typeof mode>;
const clamp = (x: number) => Math.max(-1, Math.min(1, x));
const smooth = (q: number) => q*q*q*(10 + q*(-15 + 6*q));

function stepCriticallyDamped(m: Mode, xt: number, omega: number, dt: number) {
  const e = m.x - xt, b = m.v + omega*e, decay = Math.exp(-omega*dt);
  m.x = xt + (e + b*dt)*decay;
  m.v = (m.v - omega*b*dt)*decay;
}

function stepUnderDamped(m: Mode, xt: number, omega: number, zeta: number, dt: number) {
  if (zeta === 1) return stepCriticallyDamped(m, xt, omega, dt);
  const e = m.x - xt, d = zeta*omega, wd = omega*Math.sqrt(1 - zeta*zeta);
  const decay = Math.exp(-d*dt), c = Math.cos(wd*dt), s = Math.sin(wd*dt)/wd;
  m.x = xt + decay*(e*c + (m.v + d*e)*s);
  m.v = decay*(m.v*c - (d*m.v + omega*omega*e)*s);
}

const axis = () => ({
  head: mode(), body: mode(), hair: mode(), accel: 0, goal: 0, persistence: 0,
});
type Axis = ReturnType<typeof axis>;

export function createDeterministicMotionChain(
  options: Partial<MotionChainConfigV1> = {},
): DeterministicMotionChain {
  const cfg = {...DEFAULT_MOTION_CHAIN_CONFIG, ...options};
  const dt = cfg.fixedDtSec;
  if (dt !== 1/120 || cfg.dwellSec < 0 || cfg.returnSec <= 0 ||
      cfg.eyeZeta < 0 || cfg.eyeZeta > 1 || cfg.headDeadzoneNorm < 0 ||
      Math.min(cfg.eyeOmega, cfg.headOmegaIn, cfg.headOmegaOut, cfg.bodyOmega) <= 0 ||
      Object.values(cfg).some(v => typeof v === 'number' && !Number.isFinite(v))) {
    throw new RangeError('Invalid 120 Hz motion chain configuration');
  }

  let tick = 0, fraction = 0, tracking = false, exitTick = 0;
  let rawTargetX = 0, rawTargetY = 0, exitTargetX = 0, exitTargetY = 0;
  let worldAimX = 0, worldAimY = 0;
  let eyeX = mode(), eyeY = mode(), yaw = axis(), pitch = axis(), roll = axis(), ear = mode();
  let rng = 0, nextBlink = 0, nextGlance = 0, glanceX = 0, glanceY = 0;
  let open = 1, breath = 0, breathVel = 0;

  function uniform() {
    rng ^= rng << 13;
    rng ^= rng >>> 17;
    rng ^= rng << 5;
    return (rng >>> 0) / 4294967296;
  }
  function blinkInterval() {
    // Truncate by rejection to avoid a pile-up at either endpoint.
    for (;;) {
      const normal = Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());
      const seconds = 3.9*Math.exp(.21*normal);
      if (seconds >= 2.6 && seconds <= 5.8) return Math.round(seconds/dt);
    }
  }
  function reset(seed = cfg.idleSeed) {
    tick = fraction = exitTick = 0;
    tracking = false;
    rawTargetX = rawTargetY = exitTargetX = exitTargetY = worldAimX = worldAimY = 0;
    eyeX = mode(); eyeY = mode(); yaw = axis(); pitch = axis(); roll = axis(); ear = mode();
    rng = (seed >>> 0) || 1;
    open = 1;
    breath = glanceX = glanceY = 0;
    breathVel = cfg.idleEnabled ? .025*2*Math.PI*cfg.breathHz*1.2 : 0;
    nextBlink = cfg.idleEnabled ? blinkInterval() : 0;
    nextGlance = Math.round((.55 + uniform())/dt);
  }
  function idle() {
    const phase = 2*Math.PI*cfg.breathHz*(tick*dt);
    breath = .025*(.8*Math.sin(phase) + .2*Math.sin(2*phase));
    breathVel = .025*2*Math.PI*cfg.breathHz*(.8*Math.cos(phase) + .4*Math.cos(2*phase));
    const t = (tick - nextBlink)*dt;
    if (t >= .210) {
      open = 1;
      nextBlink += blinkInterval();
    } else if (t >= 0) {
      open = t < .065 ? 1 - smooth(t/.065) : smooth((t - .065)/.145);
    }
    if (tick === nextGlance) {
      const a = 2*Math.PI*uniform(), r = .02 + .03*uniform();
      glanceX = r*Math.cos(a);
      glanceY = r*Math.sin(a);
      nextGlance += Math.round((.55 + uniform())/dt);
    }
  }

  function setIntent(intent: AttentionIntent) {
    const active = intent.pointerInside || !!intent.cameraActive;
    if (tracking && !active) {
      exitTargetX = rawTargetX;
      exitTargetY = rawTargetY;
      exitTick = tick;
    }
    tracking = active;
    if (active) {
      rawTargetX = Number.isFinite(intent.targetX) ? clamp(intent.targetX) : 0;
      rawTargetY = Number.isFinite(intent.targetY) ? clamp(intent.targetY) : 0;
    }
  }

  function headGoal(a: Axis, aim: number) {
    const dead = cfg.headDeadzoneNorm;
    const goal = Math.sign(aim)*Math.max(0, Math.abs(aim) - .35*dead);
    // Retain a latched goal as the head catches up. Require 150 ms of
    // same-direction intent for small changes, never delay a return to rest.
    const change = goal - a.goal;
    const sign = Math.sign(change);
    a.persistence = sign*a.persistence > 0 ? a.persistence + sign : sign;
    const returning = !tracking && (tick - exitTick)*dt > cfg.dwellSec;
    if (returning || goal === 0 || Math.abs(aim - a.head.x) > dead ||
        Math.abs(a.persistence)*dt >= .15) {
      a.goal = goal;
      a.persistence = 0;
    }
    return a.goal;
  }
  function follow(a: Axis, target: number, share: number) {
    const h = a.head, prevV = h.v;
    const outward = h.x*target >= 0 && Math.abs(target) > Math.abs(h.x);
    stepCriticallyDamped(h, target, outward ? cfg.headOmegaIn : cfg.headOmegaOut, dt);
    // Average angular acceleration over the actual integrated step, in units/s².
    a.accel = 80*Math.tanh((h.v - prevV)/(dt*80));
    stepCriticallyDamped(a.body, share*h.x, cfg.bodyOmega, dt);
    // World hair mode: x'' + 2w x' + w²(x - head) = -0.16 a_anchor.
    const w = 3.4;
    stepCriticallyDamped(a.hair, h.x - .16*a.accel/(w*w), w, dt);
  }
  function advance() {
    tick++;
    if (cfg.idleEnabled) idle();
    const q = Math.max(0, Math.min(1, ((tick - exitTick)*dt - cfg.dwellSec)/cfg.returnSec));
    const weight = 1 - smooth(q);
    worldAimX = tracking ? rawTargetX : exitTargetX*weight;
    worldAimY = tracking ? rawTargetY : exitTargetY*weight;
    stepUnderDamped(eyeX, clamp(worldAimX + glanceX), cfg.eyeOmega, cfg.eyeZeta, dt);
    stepUnderDamped(eyeY, clamp(worldAimY + glanceY), cfg.eyeOmega, cfg.eyeZeta, dt);
    const x = headGoal(yaw, worldAimX), y = headGoal(pitch, worldAimY);
    follow(yaw, x, cfg.bodyYawShare);
    follow(pitch, y, cfg.bodyPitchShare);
    follow(roll, -.18*x, cfg.bodyRollShare);
    const force = -.7*yaw.accel + .25*pitch.accel - .5*roll.accel;
    stepUnderDamped(ear, -roll.head.x*22*Math.PI/180 + force/(12*12), 12, .38, dt);
  }

  function snapshot(): MotionChainState {
    const angleX = yaw.head.x, angleY = pitch.head.x, angleZ = roll.head.x;
    return {
      tick, worldAimX, worldAimY,
      eyeWorldX: eyeX.x, eyeWorldY: eyeY.x, eyeVelX: eyeX.v, eyeVelY: eyeY.v,
      eyeBallX: clamp(eyeX.x - .68*angleX), eyeBallY: clamp(eyeY.x - .62*angleY),
      eyeLOpen: open, eyeROpen: open,
      angleX, angleY, angleZ,
      headVelX: yaw.head.v, headVelY: pitch.head.v, headVelZ: roll.head.v,
      headAccelX: yaw.accel, headAccelY: pitch.accel, headAccelZ: roll.accel,
      bodyAngleX: yaw.body.x, bodyAngleY: pitch.body.x + breath, bodyAngleZ: roll.body.x,
      bodyVelX: yaw.body.v, bodyVelY: pitch.body.v + breathVel, bodyVelZ: roll.body.v,
      posX: .35*yaw.body.x, posY: .3*pitch.body.x + breath, posZ: .2*pitch.body.x,
      hairAngleX: yaw.hair.x, hairAngleY: pitch.hair.x, hairAngleZ: roll.hair.x,
      hairVelX: yaw.hair.v, hairVelY: pitch.hair.v, hairVelZ: roll.hair.v,
      earringAngleRad: ear.x, earringVelRad: ear.v,
    };
  }
  function step(dtSec: number) {
    if (dtSec > 0 && dtSec/dt <= Number.MAX_SAFE_INTEGER - tick) {
      // Fractional ticks survive render frames. Only integral ticks run physics.
      fraction += dtSec/dt;
      const count = Math.floor(fraction + 1e-10);
      fraction -= count;
      for (let i = 0; i < count; i++) advance();
    }
    return snapshot();
  }
  reset();
  return {setIntent, step, snapshot, reset};
}
