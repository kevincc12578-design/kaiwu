import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createCherryKissSceneMotionPreset } from '../../../packages/graphic-engine/src/editorial.js';
import {
  PHYSICS_PRESETS, assertSceneMotionProject, buildWallpaperEngineWebPackage,
  createPhysicsSpringSolver, exportProjectForCppEngine,
} from '../../../packages/live2d-runtime/src/index.js';

describe('P3 spring', () => {
  it.each(Object.values(PHYSICS_PRESETS))('rings through zero and settles after a 60 Hz flick ($preset)', cfg => {
    const s = createPhysicsSpringSolver(cfg);
    s.step(1/60,-.8,0);
    s.step(1/60,.8,0);
    const frames = Array.from({length:120},() => s.step(1/60,.8,0));
    const offsets = frames.map(f => f.impulseX);
    for (const i of [2,8,17]) expect(Math.abs(offsets[i]!)).toBeGreaterThan(.001);
    expect(Math.max(...offsets.map(Math.abs))).toBeLessThanOrEqual(Math.fround(cfg.maxDisplacement));
    expect(Math.min(...offsets)).toBeLessThan(0);
    expect(Math.abs(offsets[17]!)).toBeLessThan(offsets[8]!);
    expect(Math.abs(offsets[119]!)).toBeLessThan(.001);
    expect(frames[119]!.gazeX).toBeCloseTo(.8,5);
    expect(frames.every(f => !f.impulseY && !f.pointerY && !f.gazeY)).toBe(true);
    if (cfg.preset === 'standard') {
      // Exact damped transition with a half-frame kick, then tanh limiting.
      expect(offsets[2]).toBeCloseTo(.015510943718,9);
      expect(offsets[8]).toBeCloseTo(.018825069070,9);
      expect(offsets[17]).toBeCloseTo(-.003224620596,9);
      expect(frames[17]!.pendantX).toBeCloseTo(.00644358154,9);
    }
  });

  it.each([30,60,90,120,144])('separates the three modes at %i Hz without camera overshoot', fps => {
    for (const cfg of Object.values(PHYSICS_PRESETS)) {
      const solver = createPhysicsSpringSolver(cfg);
      // A half-second accelerating stroke has aligned stop times at all rates.
      const frames = Array.from({length:fps*2},(_,i) =>
        solver.step(1/fps,.92*Math.min(1,2*(i+1)/fps)**2,0));
      const after = frames.slice(fps/2-1);
      const px = after.map(f => f.impulseX*1280);
      expect(frames.every((f,i) => f.pointerX >= (frames[i-1]?.pointerX ?? 0) &&
        f.pointerX <= Math.fround(.92) && Math.abs(f.pendantX!) <= Math.fround(cfg.maxDisplacement))).toBe(true);
      expect(Math.abs(px[0]! - {soft:8.5,standard:15.65,bouncy:15.3}[cfg.preset])).toBeLessThan(.15);
      const turns = px.filter((x,i) => i > 0 && i < px.length-1 &&
        Math.abs(x) > .95 && Math.abs(x) > Math.abs(px[i-1]!) && Math.abs(x) > Math.abs(px[i+1]!));
      if (turns[0]! > 0) turns.shift(); // residual motion into the stop
      expect(turns.length).toBe({soft:1,standard:2,bouncy:4}[cfg.preset]);
      turns.forEach((v,i) => {
        expect(i%2 ? v : -v).toBeGreaterThan(.95);
        if (i) expect(Math.abs(v)).toBeLessThan(Math.abs(turns[i-1]!));
      });
      expect(after.findIndex(f => f.pendantX! < 0)).toBeGreaterThan(after.findIndex(f => f.impulseX < 0));
    }
  });

  it('survives cadence changes, near-zero dt, custom damping and repeated reversals', () => {
    for (const stiffness of [20,220]) for (const damping of [2,28]) {
      const s = createPhysicsSpringSolver({stiffness,damping,pointerInertiaGain:2,maxDisplacement:.005});
      for (let i=0; i<500; ++i) {
        const f = s.step([1/144,1/30,1/60,Number.MIN_VALUE][i%4]!,Math.sin(i*.28),Math.cos(i*.28));
        expect(Object.values(f).every(Number.isFinite)).toBe(true);
        expect(Math.max(...[f.impulseX,f.impulseY,f.pendantX!,f.pendantY!].map(Math.abs))).toBeLessThanOrEqual(.005);
      }
      expect(s.isSettled()).toBe(false);
      for (let i=0; i<1800; ++i) s.step(1/30,0,0);
      expect(s.isSettled()).toBe(true);
    }
  });

  it('caps elapsed time and pointer, isolates snapshots, resets history and supports bypass', () => {
    const s = createPhysicsSpringSolver();
    const initial = s.getState();
    const state = s.step(5,2,-3);
    expect(state).toEqual(createPhysicsSpringSolver().step(1/30,1,-1));
    expect(state.gazeX).toBeCloseTo(1-Math.exp(-1/30/.075));
    expect(state.impulseY).toBe(-state.impulseX);
    state.gazeX = 123;
    expect(s.getState().gazeX).toBeLessThan(1);
    s.reset();
    expect(s.step(0,1,1)).toEqual(initial);
    expect(s.step(1/60,NaN,1)).toEqual(initial);
    expect(s.step(1/60,0,0)).toEqual(initial);
    s.setConfig({...PHYSICS_PRESETS.soft,enabled:false});
    expect(s.step(.01,.5,-1)).toEqual({...initial,pointerX:.5,pointerY:-1,gazeX:.5,gazeY:-1});
  });
});

describe('P3 scene interchange', () => {
  const dir = 'assets/v37/editorial/scene-motion/';
  const png = (file: string) => 'data:image/png;base64,'+readFileSync(dir+file,'base64');
  const legacy = Object.fromEntries(['master','depth','masks','blink','mouth']
    .map(name => [name,png('cherry-kiss-'+name+'.png')]));
  const eyes = {sclera:png('eye-sclera.png'),iris:png('eye-iris.png'),
    upperLash:png('eye-upper-lash.png'),lowerLash:png('eye-lower-lash.png')};

  it('round trips all nine PNGs and the exact disk schema without modifying browser keys', () => {
    const p = createCherryKissSceneMotionPreset({...legacy,...eyes});
    const {files,projectJson} = exportProjectForCppEngine(p);
    expect(JSON.parse(projectJson)).toEqual(JSON.parse(readFileSync(dir+'cherry-kiss-project.json','utf8')));
    expect(Object.keys(files)).toHaveLength(9);
    for (const [name,uri] of Object.entries(files)) expect(uri === png(name)).toBe(true);
    expect(p.eyeKit?.irisAssetKey).toBe('iris');
    const {indexHtml} = buildWallpaperEngineWebPackage(p,legacy.master!);
    expect(indexHtml).not.toMatch(/https?:\/\/|<script src/);
    for (const term of ['tSclera','tIris','tUpperLash','tLowerLash','stepPhysics','renderAuditSheetDataUri'])
      expect(indexHtml.includes(term)).toBe(true);
  });

  it('keeps incomplete kits inactive and rejects invalid active kits and spring limits', () => {
    expect(createCherryKissSceneMotionPreset(legacy).eyeKit).toBeUndefined();
    expect(createCherryKissSceneMotionPreset({...legacy,iris:eyes.iris}).eyeKit).toBeUndefined();
    const p = createCherryKissSceneMotionPreset({...legacy,...eyes});
    const kit = p.eyeKit!;
    for (const change of [{irisAssetKey:'missing'},{gazeRangeX:.16},{bounds:{...kit.bounds,x:.95}}])
      expect(() => assertSceneMotionProject({...p,eyeKit:{...kit,...change}})).toThrow('INVALID_SCENE_MOTION');
    expect(() => assertSceneMotionProject({...p,eyeKit:{...kit,irisImagePath:'https://invalid.test/i.png'}}))
      .toThrow('EXTERNAL_URL');
    expect(() => assertSceneMotionProject({...p,physics:{...p.physics,damping:0}})).toThrow('INVALID_SCENE_MOTION');
  });
});
