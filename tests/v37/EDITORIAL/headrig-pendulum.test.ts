import { describe,expect,it } from 'vitest';
import {
  HEADRIG_EXPRESSION_PRESETS,createHeadRigPendulumSolver,evaluateHeadRigGeometry,createHeadRigPreset,
} from '../../../packages/live2d-runtime/src/index.js';

const {neutral} = HEADRIG_EXPRESSION_PRESETS;
describe('HeadRig world gravity and float ABI',() => {
  it.each([30,60,90,120,144])('settles vertically for both signs of 22° at %i Hz',hz => {
    for (const sign of [-1,1]) {
      const solver = createHeadRigPendulumSolver(), p = {...neutral,angleZ:sign};
      for (let i=0;i<hz*1.5;i++) solver.step(1/hz,p);
      const state = solver.getState();
      expect(Math.abs(state.earringAngleRad*180/Math.PI+sign*22)).toBeLessThan(.5);
      const wire = evaluateHeadRigGeometry(createHeadRigPreset(),p,state).find(g => g.id==='earringRWire')!;
      const [a,b,c,d] = wire.points;
      const dx = c![0]+d![0]-a![0]-b![0], dy = c![1]+d![1]-a![1]-b![1];
      expect(Math.abs(Math.atan2(dx,dy)*180/Math.PI)).toBeLessThan(.5);
    }
  });
  it.each([30,60,90,120,144])('has 2–3 visible recoil peaks, then rests by 1.5 s at %i Hz',hz => {
    const solver = createHeadRigPendulumSolver();
    const frames = Array.from({length:2*hz},() => solver.step(1/hz,{...neutral,angleX:1}));
    const peaks = frames.filter((frame,i) => i && frames[i-1]!.earringVelRad*frame.earringVelRad<=0 &&
      Math.abs(frame.earringAngleRad)>Math.PI/180);
    expect(peaks.length).toBeGreaterThanOrEqual(2);
    expect(peaks.length).toBeLessThanOrEqual(3);
    expect(peaks[0]!.earringAngleRad).toBeGreaterThan(.25);
    expect(peaks[1]!.earringAngleRad).toBeLessThan(-.05);
    for (const v of frames.slice(Math.ceil(1.5*hz)-1)) {
      expect(Math.abs(v.earringAngleRad)).toBeLessThan(.002);
      expect(Math.abs(v.earringVelRad)).toBeLessThan(.012);
    }
  });
  it('rounds eight outputs and uses a midpoint impulse at 60 Hz',() => {
    const solver = createHeadRigPendulumSolver();
    const first = solver.step(1/60,{...neutral,angleX:1,eyeLOpen:0,eyeROpen:0});
    expect(first.earringAngleRad).toBeCloseTo(.05511800572,8);
    expect(first.earringVelRad).toBeCloseTo(6.351011276,7);
    expect(first.irisJellyY).toBeCloseTo(-.016651047,8);
    expect(Object.values(first)).toHaveLength(8);
    expect(Object.values(first).every(v => v===Math.fround(v))).toBe(true);
    expect(solver.step(NaN,neutral)).toEqual(first);
    solver.reset();
    expect(solver.getState()).toEqual(createHeadRigPendulumSolver().getState());
    const p = {...neutral,angleX:-.75};
    expect(solver.step(1,p)).toEqual(createHeadRigPendulumSolver().step(1/30,p));
  });
  it('keeps wink impulses unilateral and gives a shared blink a short jelly bounce',() => {
    const solver = createHeadRigPendulumSolver();
    const wink = solver.step(1/60,{...neutral,eyeLOpen:0});
    expect(wink.lashLagL).toBeGreaterThan(0);
    expect(wink.lashLagR).toBe(0);
    expect(wink.irisJellyY).toBe(0);
    solver.reset();
    const poses = Array.from({length:27},() => solver.step(1/60,{...neutral,eyeLOpen:0,eyeROpen:0}));
    expect(poses[2]!.irisJellyY).toBeLessThan(-.04);
    expect(poses[10]!.irisJellyY).toBeGreaterThan(.005);
    expect(Math.abs(poses[26]!.irisJellyY)).toBeLessThan(.001);
  });
  it('respects soft stops even with high gains and disabled dynamics retain static gravity',() => {
    const solver = createHeadRigPendulumSolver({headAccelGain:2.5,maxAngleRad:.15,irisJellyGain:.25});
    const v = solver.step(1/30,{...neutral,angleX:1});
    expect(v.earringAngleRad).toBeLessThan(.15);
    expect(v.earringAngleRad).toBeGreaterThan(.1);
    const off = createHeadRigPendulumSolver({enabled:false}).step(1/60,{...neutral,angleZ:1,angleX:1});
    expect(off.earringAngleRad).toBeCloseTo(-22*Math.PI/180,7);
    expect(off.earringVelRad).toBe(0);
  });
});
