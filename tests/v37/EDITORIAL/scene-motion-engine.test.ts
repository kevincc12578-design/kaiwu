import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  assertSceneMotionProject, clearMaskChannel, computeMaskCoverageRatios, createDefaultSceneMotionProject,
  createEmptyMaskMapPng, decodeMaskMapPng, encodeMaskMapPng, generateHeuristicDepthMapPng,
  paintMaskChannel, validateDepthMapRgba, type SceneMotionProjectV1,
} from '../../../packages/live2d-runtime/src/index.js';
import {
  createEditorialDocV2, editorialDocToSceneMotionProject, listEditorialPacks,
} from '../../../packages/graphic-engine/src/editorial.js';

describe('Scene motion 3.7.4', () => {
  it('writes 8-bit grayscale PNG and reproduces the native replicated-edge prior and two box passes', () => {
    const uri = generateHeuristicDepthMapPng(new Uint8Array(80),5,4);
    const png = Buffer.from(uri.split(',')[1]!,'base64');
    expect(png.subarray(24,26)).toEqual(Buffer.from([8,0]));
    const raw = inflateSync(png.subarray(41,41+png.readUInt32BE(33)));
    expect([...raw]).toEqual([
      0,81,96,106,96,81, 0,90,106,116,106,90,
      0,100,115,124,115,100, 0,104,118,127,118,104,
    ]);
    const edged = new Uint8Array(80);
    edged.fill(255,40);
    expect(generateHeuristicDepthMapPng(edged,5,4)).not.toBe(uri);
    const depth = decodeMaskMapPng(uri);
    validateDepthMapRgba(depth.data,5,4);
  });

  it('matches the decoded RGBA of Phase 1 gen-depth on the shipped 1280×720 master', () => {
    const master = readFileSync('assets/v37/editorial/scene-motion/cherry-kiss-master.png','base64');
    const {data,width,height} = decodeMaskMapPng('data:image/png;base64,'+master);
    const depth = decodeMaskMapPng(generateHeuristicDepthMapPng(data,width,height));
    expect(createHash('sha256').update(depth.data).digest('hex'))
      .toBe('c17207772c4a0b823395ec88ab4817bfa178c907df2c32a82f8310d822147bf3');
  });

  it('rejects flat, empty and corrupted maps and every fractional or zero loop', () => {
    const p = createDefaultSceneMotionProject();
    assertSceneMotionProject(p);
    expect(() => validateDepthMapRgba(new Uint8Array(80),5,4)).toThrow('INVALID_DEPTH_MAP');
    for (const bad of ['',createEmptyMaskMapPng(5,4),'data:image/png;base64,YWJj',p.assets.depth!.slice(0,-4)])
      expect(() => assertSceneMotionProject({...p,assets:{...p.assets,depth:bad}})).toThrow('INVALID_DEPTH_MAP');
    expect(() => assertSceneMotionProject({...p,assets:{...p.assets,extra:'https://example.test/a.png'}}))
      .toThrow('EXTERNAL_URL');
    for (const k of ['windCyclesPerLoop','breathCyclesPerLoop','rippleCyclesPerLoop'])
      for (const n of [0,1.5,NaN]) expect(() => assertSceneMotionProject({...p,
        localDynamics:{...p.localDynamics,[k]:n}})).toThrow('INVALID_SCENE_MOTION');
    const pin = {kind:'fixed',id:'one',label:'one',x:.5,y:.4,radius:.1,ampX:0,ampY:0,phaseRad:0,cyclesPerLoop:.5};
    expect(() => assertSceneMotionProject({...p,puppetPins:[pin]})).toThrow('INVALID_SCENE_MOTION');
  });

  it('preserves straight RGB with zero alpha, soft edges, independent erasure and nonzero ratios', () => {
    const channels = ['wind','ripple','breath','glow'] as const;
    for (const [index,channel] of channels.entries()) {
      const {data} = decodeMaskMapPng(createEmptyMaskMapPng(9,9));
      const s = {x:.5,y:.5,radiusPx:2,hardness:0,channel};
      paintMaskChannel(data,9,9,s);
      expect(data[40*4+index]).toBe(255);
      expect(data[39*4+index]).toBe(128);
      expect(computeMaskCoverageRatios(data)).toEqual({wind:0,ripple:0,breath:0,glow:0,[channel]:9/81});
      expect(decodeMaskMapPng(encodeMaskMapPng(data,9,9)).data).toEqual(data);
      paintMaskChannel(data,9,9,{...s,erase:true});
      expect(data[40*4+index]).toBe(0);
      const other = channels[(index+1)%4]!;
      paintMaskChannel(data,9,9,{...s,channel:other});
      clearMaskChannel(data,channel);
      expect(computeMaskCoverageRatios(data)).toEqual({wind:0,ripple:0,breath:0,glow:0,[other]:9/81});
    }
  });

  it('converts all 16 registered templates and seeds blue highlights with or without pixels', () => {
    const pixels = new Uint8Array(32*18*4);
    pixels.set([0,47,200,255,64,64,64,255]);
    const png = encodeMaskMapPng(pixels,32,18);
    const packs = listEditorialPacks();
    expect(packs).toHaveLength(16);
    for (const {id} of packs) {
      const doc = createEditorialDocV2(id);
      const p: SceneMotionProjectV1 = editorialDocToSceneMotionProject(doc,png,
        doc.family === 'ark' ? {width:32,height:18,data:pixels} : undefined);
      assertSceneMotionProject(p);
      const mask = decodeMaskMapPng(p.assets[p.maskMapKey]!);
      expect(mask.data[3]).toBeGreaterThan(0);
      expect(mask.data[7]).toBe(0);
      expect([p.atmosphere.particlePreset,p.atmosphere.particleColor]).toEqual({
        ark:['spark-ember','#7CB6FF'],collage:['amber-dust','#FFE380'],live2d:['jelly-bokeh','#FFB6D0'],
      }[doc.family]);
    }
  });
});
