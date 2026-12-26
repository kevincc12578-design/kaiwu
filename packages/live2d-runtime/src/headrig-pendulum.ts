import type { HeadRigParamState, HeadRigPendulumConfig, HeadRigPendulumState } from './headrig-schema.js';

// Self-contained for the offline player. Mirror headrig_pendulum.hpp.
// The ABI rounds config, previous inputs, modal history and all eight outputs
// once at frame boundaries. Both half steps, kicks, dt and constants are double.
// The three unclipped positions are retained so tanh never bleeds energy per Hz.
export function createHeadRigPendulumSolver(config: Partial<HeadRigPendulumConfig> = {}) {
  const f = Math.fround;
  const cfg = {enabled:true, gravityGain:1, stiffness:38, damping:4.6, headAccelGain:1.15,
    maxAngleRad:.68, irisJellyStiffness:150, irisJellyDamping:9.5, irisJellyGain:.12, ...config};
  const mode = () => ({x:0, v:0});
  let ear = mode(), irisX = mode(), irisY = mode();
  let lastX = 0, lastZ = 0, lastL = f(.85), lastR = f(.85);
  let left = 0, right = 0;
  const soft = (x: number, limit: number) => f(limit*Math.tanh(x/limit));
  function getState(): HeadRigPendulumState {
    const rest = -(lastZ*22*Math.PI/180)*f(cfg.gravityGain);
    const limit = f(cfg.maxAngleRad);
    return {
      earringAngleRad:f(rest+limit*Math.tanh(ear.x/limit)), earringVelRad:ear.v,
      irisJellyX:soft(irisX.x,.15), irisJellyY:soft(irisY.x,.15),
      irisVelX:irisX.v, irisVelY:irisY.v, lashLagL:soft(left,.25), lashLagR:soft(right,.25),
    };
  }
  function reset(at?: HeadRigParamState) {
    ear = mode(); irisX = mode(); irisY = mode();
    left = right = 0;
    lastX = f(at?.angleX ?? 0); lastZ = f(at?.angleZ ?? 0);
    lastL = f(at?.eyeLOpen ?? .85); lastR = f(at?.eyeROpen ?? .85);
  }
  // Exact transition of x'' + 2d x' + k x = 0, including k <= d².
  function advance(m: ReturnType<typeof mode>, k: number, d: number, h: number, kick: number) {
    const q = k-d*d, w = Math.sqrt(Math.abs(q)), a = w*h, decay = Math.exp(-d*h);
    const c = decay*(q < 0 ? Math.cosh(a) : Math.cos(a));
    const s = decay*(w === 0 ? h : (q < 0 ? Math.sinh(a) : Math.sin(a))/w);
    const x = (c+d*s)*m.x+s*m.v;
    const v = (c-d*s)*m.v-k*s*m.x+kick;
    m.x = f((c+d*s)*x+s*v);
    m.v = f((c-d*s)*v-k*s*x);
  }
  function step(dtSec: number, p: HeadRigParamState) {
    if (!(dtSec > 0) || ![dtSec,p.angleX,p.angleZ,p.eyeLOpen,p.eyeROpen].every(Number.isFinite))
      return getState();
    const dt = Math.min(dtSec,1/30), h = dt/2;
    const x = f(p.angleX), z = f(p.angleZ), l = f(p.eyeLOpen), r = f(p.eyeROpen);
    const dx = x-lastX, dz = z-lastZ, dl = l-lastL, dr = r-lastR;
    lastX = x; lastZ = z; lastL = l; lastR = r;
    if (cfg.enabled) {
      // Integrated velocity over this sample. Gravity is a moving origin,
      // not a force that would saturate under the angular soft stop.
      advance(ear,f(cfg.stiffness)*4.6,f(cfg.damping),h,(dx*6-dz*3)*f(cfg.headAccelGain));
      const k = f(cfg.irisJellyStiffness)*4, d = f(cfg.irisJellyDamping)*1.35;
      const gain = f(cfg.irisJellyGain);
      // Only common-mode blinks excite both eyes. Winks affect one lash only.
      const blink = dl*dr > 0 ? (dl > 0 ? 1 : -1)*Math.min(Math.abs(dl),Math.abs(dr)) : 0;
      advance(irisX,k,d,h,-dx*gain*16);
      advance(irisY,k,d,h,blink*gain*22);
      const decay = Math.exp(-24*h);
      left = f((left*decay-dl*.18)*decay);
      right = f((right*decay-dr*.18)*decay);
    }
    return getState();
  }
  return {step,reset,getState};
}
export const createGravityPendulumSolver = createHeadRigPendulumSolver;
