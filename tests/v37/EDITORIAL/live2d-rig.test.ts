import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { Script } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import {
  applyLive2DStateToDoc, buildLive2DRuntimeScript, captureKeyframeDataUris, captureKeyframePngs,
  createCherryKissRig, evaluateLive2DState, openLive2DCubismPreview, openPreview,
  recordCanvasToWebm, renderLive2DSvg,
} from '../../../packages/live2d-runtime/src/index.js';
import { createLive2DCherryKissDoc, LIVE2D_PACK_ENTRIES } from '../../../packages/graphic-engine/src/editorial/packs/live2d-pack.js';

const times = [.14, 2.85, 5.70] as const;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const rig = createCherryKissRig();
const master = createLive2DCherryKissDoc();
const sample = (t: number) => evaluateLive2DState(rig, t);
const frames = times.map(t => applyLive2DStateToDoc(master, sample(t)));

describe('CHERRY KISS', () => {
  it('creates isolated editable layers with the source-wide preset', () => {
    expect(LIVE2D_PACK_ENTRIES[0]!.meta.id).toBe('live2d-cherry-kiss');
    expect(master).toMatchObject({ aspect: '16:9', width: 1280, height: 720, live2d: { durationSec: 7.125, fps: 60 } });
    const wide = LIVE2D_PACK_ENTRIES[0]!.create({ aspect: '21:9' });
    expect(wide).toMatchObject({ width: 1280, height: 568 });
    expect(new Set(wide.layers.map(l => l.id)).size).toBe(10);
    for (const binding of Object.values(rig.partBindings)) expect(wide.layers.some(l => l.id === binding)).toBe(true);
    const title = wide.layers.find(l => l.id === 'ck-title')!;
    title.props.text = '<my title>';
    expect(renderLive2DSvg(wide)).toContain('&lt;my');
    title.visible = false;
    expect(renderLive2DSvg(wide)).not.toContain('ck-title');
    expect(master).toEqual(createLive2DCherryKissDoc());
  });

  it('actually opens lids, purses the mouth, exposes a fang and changes SVG geometry', () => {
    const a = sample(.14), b = sample(2.85), c = sample(5.7);
    expect(a.ParamEyeLOpen).toBeLessThan(.25);
    expect(b.ParamEyeLOpen).toBeGreaterThan(.65);
    expect(c.ParamEyeROpen).toBeGreaterThan(.95);
    expect(a.ParamMouthOpenY).toBeGreaterThan(.45);
    expect(b.ParamMouthOpenY).toBeLessThan(.05);
    expect(c.ParamMouthOpenY).toBeGreaterThan(.7);
    const svgs = frames.map(renderLive2DSvg);
    expect(new Set(svgs.map(sha)).size).toBe(3);
    for (const joint of ['aperture1','smile','fang','jelly','curl-1','tip1','tear1','hands','float0','collar']) {
      const attrs = svgs.map(svg => svg.split('data-ck-joint="' + joint + '" ')[1]!.split('>')[0]);
      expect(new Set(attrs).size, joint).toBe(3);
    }
    expect(master).toEqual(createLive2DCherryKissDoc());
  });

  it('materializes moving transparent parts in the V2 asset table and respects replaced asset keys', () => {
    for (const part of ['eyes', 'smile', 'locks', 'gesture', 'jelly', 'confetti']) {
      const key = 'ck_' + part;
      const assets = frames.map(doc => doc.assets[key]!);
      expect(new Set(assets.map(sha)).size).toBe(3);
      for (const asset of assets) {
        expect(asset).toMatch(/^data:image\/svg\+xml,/);
        expect(decodeURIComponent(asset)).toContain('data-ck-joint');
      }
    }
    const changed = createLive2DCherryKissDoc();
    changed.layers.find(layer => layer.id === 'ck-eyes')!.props.assetKey = 'new_eyes';
    changed.assets.new_eyes = changed.assets.ck_eyes!;
    const edited = applyLive2DStateToDoc(changed, sample(3));
    expect(edited.assets.new_eyes).toEqual(changed.assets.new_eyes);
    expect(edited.layers.find(layer => layer.id === 'ck-eyes')!.props.assetKey).toBe('new_eyes');
    expect(renderLive2DSvg(edited)).toContain('href="' + changed.assets.new_eyes + '"');
    edited.assets.new_eyes = 'https://invalid.example/eyes';
    expect(() => buildLive2DRuntimeScript(rig, edited)).toThrow('INVALID_LIVE2D_ASSET');
  });

  it('replays seeks, clamps overrides, honors presets and has continuous loop boundaries', () => {
    for (const t of [5.7, .14, 3.61, 2.85, 0]) {
      expect(sample(t)).toEqual(sample(t + rig.durationSec));
      expect(sample(t)).toEqual(sample(t - rig.durationSec));
    }
    for (const n of Object.keys(sample(0)) as (keyof ReturnType<typeof sample>)[]) {
      expect(Math.abs(sample(0)[n] - sample(7.124999)[n])).toBeLessThan(.001);
    }
    expect(evaluateLive2DState({ ...rig, expressionPreset: 'sweet-close' }, 5)).toMatchObject({ ParamEyeLOpen: 0, ParamEyeROpen: 0 });
    expect(evaluateLive2DState({ ...rig, expressionPreset: 'intense-stare' }, 0)).toMatchObject({ ParamEyeLOpen: 1 });
    expect(evaluateLive2DState(rig, 2, undefined, { ParamEyeLOpen: 2, ParamMouthOpenY: .42 }))
      .toMatchObject({ ParamEyeLOpen: 1, ParamMouthOpenY: .42 });
    expect(() => sample(NaN)).toThrow('INVALID_RIG');
    expect(() => evaluateLive2DState(rig, 0, undefined, { ParamBreath: Infinity })).toThrow('INVALID_PARAMETER');
  });

  it('uses both spring coefficients and applies opposing depths to the actual transforms', () => {
    for (const change of [{ springStiffness: 55 }, { springDamping: 35 }]) {
      const soft = evaluateLive2DState({ ...rig, ...change }, 1);
      expect(soft.ParamHairSway).not.toBeCloseTo(sample(1).ParamHairSway, 3);
      expect(soft.ParamHeartGlow).not.toBeCloseTo(sample(1).ParamHeartGlow, 3);
    }
    const move = (x: number, y: number) => applyLive2DStateToDoc(master, evaluateLive2DState(rig, 1, { x, y }));
    const left = move(-.8,.5), right = move(.8,-.5);
    for (const id of ['ck-amber','ck-kana','ck-portrait','ck-jelly','ck-title']) {
      const a = left.layers.find(l => l.id === id)!, b = right.layers.find(l => l.id === id)!;
      expect((a.transform.x - b.transform.x)*a.parallaxDepth!).toBeLessThan(0);
      expect((a.transform.y - b.transform.y)*a.parallaxDepth!).toBeGreaterThan(0);
    }
    expect(sha(renderLive2DSvg(left))).not.toBe(sha(renderLive2DSvg(right)));
    expect(evaluateLive2DState({ ...rig, mouseTracking: false }, 1, { x: 1, y: 1 })).toEqual(sample(1));
  });

  it('serializes a closed player without allowing a rig string to escape the script', () => {
    const html = buildLive2DRuntimeScript({ ...rig, rigId: '</script><script>alert(1)</script>' });
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(html).not.toMatch(/<script src|fetch\(|XMLHttpRequest|\beval\(/);
    expect(() => new Script(html.slice(8,-9))).not.toThrow();
    expect(openPreview).toBeTypeOf('function');
    expect(() => openLive2DCubismPreview(rig, {} as never)).toThrow('CUBISM_MODE_REQUIRED');
    expect(() => buildLive2DRuntimeScript({ ...rig, mode: 'cubism-model3' })).toThrow('USE_AUTHORIZED_CUBISM_PREVIEW');
  });

  it('propagates missing WebM capabilities and invalid or empty PNG frames', async () => {
    const empty = { width: 0, height: 0 } as HTMLCanvasElement;
    await expect(recordCanvasToWebm(empty, 1)).rejects.toMatchObject({ code: 'MEDIA_RECORDER_UNSUPPORTED' });
    await expect(captureKeyframePngs(() => empty, [-1])).rejects.toMatchObject({ code: 'INVALID_FRAME_TIME' });
    await expect(captureKeyframeDataUris(() => empty, [0])).rejects.toMatchObject({ code: 'EMPTY_CANVAS' });
    const stop = vi.fn();
    const canvas = { width: 1, height: 1, captureStream: () => ({ getVideoTracks: () => [{}], getTracks: () => [{ stop }] }) };
    vi.stubGlobal('MediaRecorder', class {
      static isTypeSupported() { return true; }
      start() { throw new Error('codec'); }
    });
    try {
      await expect(recordCanvasToWebm(canvas as unknown as HTMLCanvasElement, 1)).rejects.toMatchObject({ code: 'WEBM_START_FAILED' });
      expect(stop).toHaveBeenCalledOnce();
    } finally { vi.unstubAllGlobals(); }
  });

  // Worker 01 owns these files. On merge this becomes a mandatory real kernel check.
  const kernel = '../../../packages/graphic-engine/src/editorial/index-v2.ts';
  it.runIf(existsSync(new URL(kernel, import.meta.url)))('audits and renders through the V2 kernel', async () => {
    const { auditEditorialDocV2, renderEditorialDocSvg } = await import(/* @vite-ignore */ kernel);
    for (const doc of [master, createLive2DCherryKissDoc({ aspect: '21:9' }), ...frames]) {
      const audit = auditEditorialDocV2(doc);
      expect(audit).toMatchObject({ ok: true, externalUrlCount: 0 });
      expect(audit.warnings).not.toContainEqual(expect.objectContaining({ code: 'MISSING_SUBJECT_ASSET' }));
    }
    expect(new Set(frames.map(doc => sha(renderEditorialDocSvg(doc)))).size).toBe(3);
  });
});
