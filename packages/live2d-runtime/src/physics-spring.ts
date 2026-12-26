export interface PhysicsSpringConfig {
  enabled: boolean;
  preset: 'soft' | 'standard' | 'bouncy';
  stiffness: number;
  damping: number;
  pointerInertiaGain: number;
  gazeLagSec: number;
  maxDisplacement: number;
}

export interface PhysicsSpringState {
  pointerX: number;
  pointerY: number;
  impulseX: number;
  impulseY: number;
  velX: number;
  velY: number;
  gazeX: number;
  gazeY: number;
  pendantX?: number;
  pendantY?: number;
}

// Self-contained for the standalone HTML player. Mirror physics_spring.hpp.
// Inputs and snapshots use the float ABI. Keep modal history in double precision.
export function createSpringRuntime() {
  const preset = (preset: PhysicsSpringConfig['preset'], stiffness: number, damping: number) =>
    Object.freeze({enabled:true,preset,stiffness,damping,pointerInertiaGain:.85,gazeLagSec:.075,maxDisplacement:.028});
  const PHYSICS_PRESETS = Object.freeze({
    soft:preset('soft',60,11), standard:preset('standard',95,9.5), bouncy:preset('bouncy',145,6.2),
  });
  const f = Math.fround;
  const mode = () => ({position:0, velocity:0});
  const axis = () => ({previous:0, camera:mode(), hair:mode(), pendant:mode(), gaze:0});
  // Exact homogeneous transition for x'' + 2*d*x' + k*x = 0, including
  // critically damped and overdamped custom projects. Never divide by dt.
  function transition(k: number, d: number, h: number) {
    const q = k-d*d, w = Math.sqrt(Math.abs(q)), a = w*h;
    const decay = Math.exp(-d*h);
    const c = decay*(q < 0 ? Math.cosh(a) : Math.cos(a));
    const s = decay*(w === 0 ? h : (q < 0 ? Math.sinh(a) : Math.sin(a))/w);
    return (m: ReturnType<typeof mode>, rest = 0) => {
      const x = m.position-rest, v = m.velocity;
      m.position = rest+(c+d*s)*x+s*v;
      m.velocity = (c-d*s)*v-k*s*x;
    };
  }
  const range = (v: number, min: number, max: number) => Number.isFinite(v) && v >= min && v <= max;
  function validSpringConfig(c: PhysicsSpringConfig) {
    return !!c && typeof c.enabled === 'boolean' && Object.hasOwn(PHYSICS_PRESETS,c.preset) &&
      range(c.stiffness,20,220) && range(c.damping,2,28) && range(c.pointerInertiaGain,0,2) &&
      range(c.gazeLagSec,.02,.25) && range(c.maxDisplacement,.005,.06);
  }

  function createPhysicsSpringSolver(config: Partial<PhysicsSpringConfig> = {}) {
    let cfg: PhysicsSpringConfig;
    let x = axis(), y = axis();
    function setConfig(next: Partial<PhysicsSpringConfig>) {
      const defaults = PHYSICS_PRESETS[next.preset ?? 'standard'];
      const c = {...defaults,...next};
      if (!validSpringConfig(c)) throw Error('INVALID_PHYSICS_CONFIG');
      cfg = {...c, stiffness:f(c.stiffness), damping:f(c.damping), pointerInertiaGain:f(c.pointerInertiaGain),
        gazeLagSec:f(c.gazeLagSec), maxDisplacement:f(c.maxDisplacement)};
    }
    setConfig(config);
    function reset() { x = axis(); y = axis(); }
    function getState(): PhysicsSpringState {
      const limit = cfg.maxDisplacement;
      const offset = (m: ReturnType<typeof mode>) => f(limit*Math.tanh(m.position/limit));
      return {pointerX:f(x.camera.position),pointerY:f(y.camera.position),
        impulseX:offset(x.hair),impulseY:offset(y.hair),pendantX:offset(x.pendant),pendantY:offset(y.pendant),
        velX:f(x.hair.velocity),velY:f(y.hair.velocity),gazeX:f(x.gaze),gazeY:f(y.gaze)};
    }
    function step(dtSec: number, targetPtrX: number, targetPtrY: number): PhysicsSpringState {
      if (dtSec > 0 && [dtSec,targetPtrX,targetPtrY].every(Number.isFinite)) {
        const dt = Math.min(dtSec,1/30), h = dt/2;
        const soft = cfg.preset === 'soft', bounce = cfg.preset === 'bouncy';
        const k = cfg.stiffness*(soft ? 2.10 : bounce ? 1.96 : 1.62);
        const d = cfg.damping*(soft ? .58 : bounce ? .57 : .46);
        const gain = cfg.pointerInertiaGain*(soft ? .34 : bounce ? 1.24 : .71);
        const camera = transition(36*36,36,h), hair = transition(k,d,h);
        const pendant = transition(k*.80*.80,bounce ? d : d*.90,h);
        function advance(a: ReturnType<typeof axis>, input: number) {
          const target = f(Math.max(-1,Math.min(1,input)));
          if (!cfg.enabled) {
            Object.assign(a,axis());
            a.camera.position = a.gaze = a.previous = target;
            return;
          }
          // Oppose the camera pan. A midpoint impulse integrates pointer speed
          // over one sample; limiting only the output preserves recoil energy.
          const kick = (target-a.previous)*gain;
          camera(a.camera,a.previous); hair(a.hair); pendant(a.pendant);
          a.hair.velocity += kick;
          a.pendant.velocity += kick*.86;
          camera(a.camera,target); hair(a.hair); pendant(a.pendant);
          a.gaze += (target-a.gaze)*(1-Math.exp(-dt/cfg.gazeLagSec));
          a.previous = target;
        }
        advance(x,targetPtrX);
        advance(y,targetPtrY);
      }
      return getState();
    }
    function isSettled() {
      const quiet = (m: ReturnType<typeof mode>, rest = 0) =>
        Math.abs(m.position-rest) < 1e-6 && Math.abs(m.velocity) < 1e-5;
      return [x,y].every(a => quiet(a.camera,a.previous) && quiet(a.hair) && quiet(a.pendant) &&
        Math.abs(a.gaze-a.previous) < 1e-6);
    }
    return {step,reset,getState,setConfig,isSettled};
  }
  return {PHYSICS_PRESETS,createPhysicsSpringSolver,validSpringConfig};
}

export const {PHYSICS_PRESETS,createPhysicsSpringSolver,validSpringConfig} = createSpringRuntime();
