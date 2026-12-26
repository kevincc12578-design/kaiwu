import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { createCherryKissSceneMotionPreset } from '../../../packages/graphic-engine/src/editorial.js';
import {
  buildStandaloneSceneMotionHtml, buildWallpaperEngineWebPackage, createDefaultSceneMotionProject,
  exportProjectForCppEngine, type SceneMotionProjectV1,
} from '../../../packages/live2d-runtime/src/index.js';

describe('Offline wallpaper exports', () => {
  it.each([false, true])('round trips the reference PNGs and native project with eye kit %s', withEyes => {
    const dir = 'assets/v37/editorial/scene-motion/';
    const expected = JSON.parse(readFileSync(dir+'cherry-kiss-project.json','utf8'));
    const names = ['master','depth','masks','blink','mouth'].map(key => 'cherry-kiss-'+key+'.png');
    if (withEyes) names.push('eye-sclera.png','eye-iris.png','eye-upper-lash.png','eye-lower-lash.png');
    else delete expected.eyeKit;
    const assets = Object.fromEntries(names.map(file => {
      return [file,'data:image/png;base64,'+readFileSync(dir+file,'base64')];
    }));
    const p: SceneMotionProjectV1 = createCherryKissSceneMotionPreset(assets);
    const {projectJson,files} = exportProjectForCppEngine(p);
    expect(JSON.parse(projectJson)).toEqual(expected);
    expect(projectJson).not.toMatch(/data:image|AssetKey|assets/);
    expect(files).toEqual(assets);
    expect(p.assets).toEqual(assets);
  });
  it('keeps paths relative and unique on Windows and omits unused expression paths', () => {
    const p = createDefaultSceneMotionProject({depthMapPath:'BASE.PNG',maskMapPath:'folder/source.png'});
    const {projectJson,files} = exportProjectForCppEngine(p);
    const json = JSON.parse(projectJson);
    expect(Object.keys(files)).toHaveLength(3);
    expect(files[json.depthMapPath]).toBe(p.assets.depth);
    expect(files[json.baseImagePath]).toBe(p.assets.base);
    expect(json.maskMapPath).not.toContain('/');
    expect(json.microExpression).toEqual({enabled:false});
    expect(() => exportProjectForCppEngine({...p,baseImagePath:'../input.png'})).toThrow('INVALID_SCENE_MOTION');
  });
  it('packages a self-contained WebGL2 player with properties and frame controls', () => {
    const p = createDefaultSceneMotionProject({title:'<\/script><script>alert(1)'});
    const {projectJson,indexHtml,previewPngDataUri} = buildWallpaperEngineWebPackage(p,p.assets.base!);
    const manifest = JSON.parse(projectJson);
    expect(manifest).toMatchObject({type:'web',file:'index.html',preview:'preview.png'});
    expect(Object.keys(manifest.general.properties)).toEqual(['parallaxStrength','windAmplitude','glowIntensity','particlePreset']);
    expect(previewPngDataUri).toBe(p.assets.base);
    expect(indexHtml).toBe(buildStandaloneSceneMotionHtml(p));
    expect(indexHtml).not.toMatch(/https?:\/\/|<script src|<\/script><script>/);
    for (const name of ['wallpaperPropertyListener','applyUserProperties','__KAIWU_SCENE_MOTION__',
      'requestAnimationFrame','webgl2','blinkCurve','faceClear','fwidth','drawArraysInstanced']) expect(indexHtml).toContain(name);
    const script = indexHtml.match(/<script>([\s\S]*?)<\/script>/)![1]!;
    expect(() => new Script(script)).not.toThrow();
  });
});
