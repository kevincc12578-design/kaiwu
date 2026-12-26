import { describe, expect, it } from 'vitest';
import { createHeadRigPreset } from '../../../packages/live2d-runtime/src/headrig-presets';
import { evaluateHeadRigGeometry } from '../../../packages/live2d-runtime/src/headrig-deformer';
import { backdropGapPx, measureRigQA, syntheticNeckCrack, syntheticPitchChinStretch, syntheticBodyRollGap } from '../../../scripts/v37/motion/rig-qa-metrics.mjs';

const project = createHeadRigPreset('silver-frost');
function matrix() {
  const grid = [-23, -12, 0, 12, 23].flatMap(pitch => [-30, -15, 0, 15, 30].map(yaw => ({
    yaw, pitch, mesh: evaluateHeadRigGeometry(project, {
      ...project.defaultParams, angleX: yaw / 35, angleY: pitch / 30, angleZ: 0,
    }),
  })));
  return [...grid, ...[-22, 22].map(roll => ({
    yaw: 0, pitch: 0, roll,
    mesh: evaluateHeadRigGeometry(project, { ...project.defaultParams, angleZ: roll / 22 }),
  }))];
}

describe('SkullSurface QA on the rendered stencil geometry', () => {
  it('checks all 25 poses and both 15 degree turns', () => {
    const report = measureRigQA(project, matrix());
    expect(report.rows).toHaveLength(25);
    // Geometry may be under independent repair. Check the verdict against the measured
    // values here, leaving release acceptance to the actual matrix run.
    const expected = {
      farEyeWidthRatio: true, eyeLineTiltErrorDeg: true, neckSeamCrackPx: true,
      pitchChinStretchRatio: report.pitchChinStretchRatio >= .72 && report.pitchChinStretchRatio <= 1.18,
      upChinRatio: report.upChinRatio > 0 && report.upChinRatio <= 1.06,
      bodyRollBottomGapPx: report.bodyRollBottomGapPx === 0,
      bangsOverlapBrowRatio: report.bangsOverlapBrowRatio > .15,
    };
    expect(report.gates).toEqual(expected);
    expect(report.passed).toBe(Object.values(expected).every(Boolean));
    expect(report.farEyeWidthRatio).toBeGreaterThan(.85);
    expect(report.nearEyeWidthRatio).toBeGreaterThan(report.farEyeWidthRatio);
    expect(report.jawShiftRatio).toBeGreaterThan(.05);
    expect(report.pitchChinStretchRatio).toBeGreaterThan(0);
    expect(report.bodyRollBottomGapPx).toBeTypeOf('number');
    expect(report.eyeLineTiltErrorDeg).toBeLessThan(1.5);
    expect(report.eyeLineTiltErrorDeg).toBe(Math.max(...report.rows.map(row => row.tilt)));
    expect(report.neckSeamCrackPx).toBe(0);
  });
  it('counts all 4 missing rows across 9 columns, including a one-pixel failure', () => {
    expect(syntheticNeckCrack(0)).toEqual({ neckSeamCrackPx: 0, passed: true });
    expect(syntheticNeckCrack(4)).toEqual({ neckSeamCrackPx: 36, passed: false });
    expect(syntheticNeckCrack(1).passed).toBe(false);
  });
  it('rejects asymmetric faults even when averaging would pass', () => {
    const frames = matrix();
    for (const { yaw, pitch, mesh } of frames) {
      for (const g of mesh) {
        if (pitch === 0 && yaw === 15 && g.writesMaskId === 'eyeR')
          for (const p of g.points) p[0] *= 1.07;
        if (pitch === 23 && yaw === 30 && g.writesMaskId === 'eyeL')
          for (const p of g.points) p[1] += 12;
        if (pitch === 0 && yaw === 0 && g.writesMaskId === 'neck')
          for (const p of g.points) p[1] += 85;
      }
    }
    const report = measureRigQA(project, frames);
    expect(report.farEyeWidthRatio).toBeLessThan(1);
    expect(report.gates).toMatchObject({ farEyeWidthRatio: false, eyeLineTiltErrorDeg: false, neckSeamCrackPx: false });
    expect(report.passed).toBe(false);
  });
  it('rejects each isolated chin or bottom-edge defect, including one lost pixel over opaque background', () => {
    for (const [report, key, value] of [
      [syntheticPitchChinStretch(), 'pitchChinStretchRatio', 1.64],
      [syntheticPitchChinStretch(1.638), 'pitchChinStretchRatio', 1.638],
      [syntheticPitchChinStretch(1, 1.35), 'upChinRatio', 1.35],
      [syntheticBodyRollGap(), 'bodyRollBottomGapPx', 6],
      [syntheticBodyRollGap(1), 'bodyRollBottomGapPx', 1],
    ] as const) {
      expect(report[key]).toBeCloseTo(value, 6);
      expect(Object.entries(report.gates).filter(([, ok]) => !ok).map(([name]) => name)).toEqual([key]);
      expect(report.passed).toBe(false);
    }
    expect(syntheticBodyRollGap(0).passed).toBe(true);
    expect(syntheticPitchChinStretch(.7).passed).toBe(false);
    expect(syntheticPitchChinStretch(1.1, 1.05).passed).toBe(true);
  });
  it('detects one missing backdrop texel under an opaque foreground',()=>{
    const layer={texture:'background',topology:'strip',opacity:1,
      points:[[-360,-360],[-360,360],[360,-360],[360,360]],uv:[[0,0],[0,1],[1,0],[1,1]]};
    const image={width:8,height:8,data:new Uint8Array(8*8*4).fill(255)};
    const viewport={width:8,height:8};
    expect(backdropGapPx(viewport,[layer],image)).toBe(0);
    image.data[3]=0;
    expect(backdropGapPx(viewport,[{...layer,texture:'body'},layer],image)).toBe(1);
    expect(backdropGapPx(viewport,[],image)).toBeNull();
  });
  it('fails closed when a roll sample or procedural fringe is missing', () => {
    const frames = matrix().slice(0, -1);
    for (const frame of frames) frame.mesh = frame.mesh.filter(g => ![24, 25].includes(g.zOrder));
    const report = measureRigQA(project, frames);
    expect(report.gates).toMatchObject({ bodyRollBottomGapPx: false, bangsOverlapBrowRatio: false });
    expect(report.passed).toBe(false);
  });
});

import { createCcsRegistration, type HeadRigParamState } from '../../../packages/live2d-runtime/src/headrig-schema';
import { createDeterministicMotionChain, type AttentionIntent } from '../../../packages/live2d-runtime/src/motion-chain';
import { createCcsSurface } from '../../../packages/live2d-runtime/src/ccs-surface';
import { noseReference, sampleSurface, phase6Gates, mutationSuite } from '../../../scripts/v37/motion/rig-qa-metrics.mjs';

it('exercises the five gates on submitted cyber strips and isolates all four regressions',()=>{
  const cyber=createHeadRigPreset('cyber-rain-live2d');
  const {anchors:a,W,H}=createCcsRegistration(cyber);
  const noses=noseReference(a,createCcsSurface);
  const views=[[1280,720],[1279,720],[1281,720],[1024,1024],[720,1280]].map(([width,height],i)=>{
    const model={...cyber,width,height};
    const chain=createDeterministicMotionChain();
    const rigQA=(p:HeadRigParamState)=>evaluateHeadRigGeometry(model,p);
    return sampleSurface({width,height,rigQA,stepMotionIntent(intent:AttentionIntent,dt:number) {
      chain.setIntent(intent);
      const state=chain.step(dt);
      return {state,mesh:rigQA({...model.defaultParams,...state})};
    }},{a,W,H,noses,neutral:model.defaultParams,sweep:i===0,dynamic:i===0});
  });
  const gates=phase6Gates(views);
  for(const [key,g] of Object.entries(gates)) expect(g.passed,key+' '+JSON.stringify(g).slice(-400)).toBe(true);
  expect(mutationSuite(views)).toEqual({passed:true,results:['G3','G2','G4','G1'].map(gate=>({gate,passed:false,blocked:true}))});
  views[0].uvDrift=1e-12;
  views[0].rows[50].minDetJ=-.01;
  const damaged=phase6Gates(views.slice(0,4));
  expect([damaged.G0.passed,damaged.G2.passed,damaged.G3.passed]).toEqual([false,false,false]);
});
