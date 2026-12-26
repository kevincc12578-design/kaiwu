import { createScenePngCodec, encodeScenePng } from '@kaiwu/graphic-engine/editorial';
import { assertSceneImage, assertSceneMotionProject, computeMaskCoverageRatios, type CppExportBundle,
  type ParticlePresetId, type SceneMotionProjectV1, type WallpaperEngineWebPackage } from './scene-motion-schema.js';
import { sceneMotionShaders } from './scene-motion-shaders.js';
import { createSceneStage } from './scene-motion-stage.js';
import { createSpringRuntime } from './physics-spring.js';

export function exportProjectForCppEngine(project: SceneMotionProjectV1): CppExportBundle {
  assertSceneMotionProject(project);
  const {assets,baseImageKey,depthMapKey,maskMapKey,microExpression, ...disk} = project;
  const {blinkAssetKey,mouthAssetKey,...expression} = microExpression;
  const files: Record<string,string> = {};
  function add(key: string, path: string | undefined, name: string) {
    const uri = assets[key]!;
    // Disk bundles always contain genuine PNGs. A freshly imported JPEG/WebP
    // must finish browser decoding before it can be synchronously serialized.
    if (!uri.startsWith('data:image/png;')) throw Error('PNG_CONVERSION_REQUIRED');
    const preferred = path && /^[\w-][\w.-]*\.png$/i.test(path) &&
      !/^(con|prn|aux|nul|com\d|lpt\d)\./i.test(path) ? path : name+'.png';
    let file = preferred;
    for (let n = 1; Object.keys(files).some(k => k.toLowerCase() === file.toLowerCase()); n++)
      file = name+'-'+n+'.png';
    files[file] = uri;
    return file;
  }
  disk.baseImagePath = add(baseImageKey,disk.baseImagePath,'base');
  disk.depthMapPath = add(depthMapKey,disk.depthMapPath,'depth');
  disk.maskMapPath = add(maskMapKey,disk.maskMapPath,'mask');
  if (blinkAssetKey) expression.blinkImagePath = add(blinkAssetKey,expression.blinkImagePath,'blink');
  if (mouthAssetKey) expression.mouthImagePath = add(mouthAssetKey,expression.mouthImagePath,'mouth');
  if (disk.eyeKit) {
    const kit = disk.eyeKit = {...disk.eyeKit};
    for (const [part,name] of [['sclera','eye-sclera'],['iris','eye-iris'],
      ['upperLash','eye-upper-lash'],['lowerLash','eye-lower-lash']] as const) {
      const key = kit[`${part}AssetKey`];
      if (key) kit[`${part}ImagePath`] = add(key,kit[`${part}ImagePath`],name);
      delete kit[`${part}AssetKey`];
    }
  }
  const projectJson = JSON.stringify({...disk,microExpression:expression},null,2);
  if (/data:image\//i.test(projectJson)) throw Error('INVALID_SCENE_MOTION');
  return {projectJson,files};
}

export async function exportProjectForCppEngineAsync(project: SceneMotionProjectV1): Promise<CppExportBundle> {
  assertSceneMotionProject(project);
  const assets = { ...project.assets };
  for (const [key,uri] of Object.entries(assets)) {
    if (uri.startsWith('data:image/png;')) continue;
    try {
      const img = new Image();
      img.src = uri;
      await img.decode();
      const width = img.naturalWidth, height = img.naturalHeight;
      const c = new OffscreenCanvas(width,height).getContext('2d')!;
      c.drawImage(img,0,0);
      assets[key] = encodeScenePng(c.getImageData(0,0,width,height).data,width,height);
    } catch { throw Error(key === project.depthMapKey ? 'INVALID_DEPTH_MAP' : 'INVALID_SCENE_MOTION'); }
  }
  return exportProjectForCppEngine({...project,assets});
}

const presets: ParticlePresetId[] = ['none','amber-dust','jelly-bokeh','petal-drift','spark-ember'];
function play(project: SceneMotionProjectV1, shaders: typeof sceneMotionShaders, mount: typeof createSceneStage,
  codec: typeof createScenePngCodec, coverage: typeof computeMaskCoverageRatios, options: ParticlePresetId[],
  springs: typeof createSpringRuntime) {
  const host = window as Window & {
    __KAIWU_SCENE_MOTION__?: unknown;
    wallpaperPropertyListener?: unknown;
  };
  const stage = mount(document.querySelector('canvas')!,project,{},shaders,codec(),coverage,
    springs().createPhysicsSpringSolver);
  let pointer = {x:0,y:0}, playing = true, settling = false, time = 0, last = performance.now();
  function draw(t: number, cursor = pointer) {
    time = t;
    return stage.renderFrame(t,cursor);
  }
  function seek(t: number, cursor = pointer) {
    playing = false;
    settling = false;
    return draw(t,cursor);
  }
  function resume() { last = performance.now(); playing = true; }
  function tick(now: number) {
    if (playing || settling) {
      const dt = Math.max(0,now-last)/1000;
      if (playing) time += dt;
      stage.renderFrame(time,pointer,stage.stepPhysics(dt,pointer));
      settling = !stage.physicsSettled();
    }
    last = now;
    requestAnimationFrame(tick);
  }
  host.__KAIWU_SCENE_MOTION__ = {
    ready:stage.ready, seek, renderFrame:seek, seekFrame:(index: number) => seek(index/project.fps),
    pause:() => { playing = false; }, play:resume, getTelemetry:stage.getTelemetry,
    get telemetry() { return stage.getTelemetry(); },
    get canvas() { return stage.canvas; },
    capturePngDataUri:stage.capturePngDataUri,
    renderAuditSheetDataUri:stage.renderAuditSheetDataUri,
  };
  host.wallpaperPropertyListener = {
    applyUserProperties(properties: Record<string,{value: unknown}>) {
      for (const [key,entry] of Object.entries(properties)) {
        const name = key.toLowerCase(), n = Number(entry.value);
        if (name === 'particlepreset') {
          const id = (options[n] ?? entry.value) as ParticlePresetId;
          if (options.includes(id)) project.atmosphere.particlePreset = id;
        }
        if (!Number.isFinite(n) || n < 0) continue;
        if (name === 'parallaxstrength') project.depthParallax.strength = Math.min(1,n);
        if (name === 'windamplitude') project.localDynamics.windAmplitude = Math.min(1,n);
        if (name === 'glowintensity') project.localDynamics.glowIntensity = Math.min(100,n);
      }
      draw(time);
    },
    setPaused(paused: boolean) { if (paused) playing = false; else resume(); },
  };
  function aim(x = 0, y = 0) {
    pointer = {x,y};
    settling = true;
    if (!playing && project.physics?.enabled === false) draw(time);
  }
  window.addEventListener('pointermove',e => {
    const r = stage.canvas.getBoundingClientRect();
    if (r.width && r.height) aim(2*(e.clientX-r.left)/r.width-1,2*(e.clientY-r.top)/r.height-1);
  });
  document.addEventListener('pointerleave',() => aim());
  window.addEventListener('pointercancel',() => aim());
  window.addEventListener('blur',() => aim());
  stage.ready.then(() => { last = performance.now(); requestAnimationFrame(tick); });
}

export function buildStandaloneSceneMotionHtml(project: SceneMotionProjectV1): string {
  assertSceneMotionProject(project);
  const literal = (value: unknown) => JSON.stringify(value).replace(/</g,'\\u003c')
    .replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  const title = project.title.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const args = [literal(project),literal(sceneMotionShaders),createSceneStage.toString(),
    createScenePngCodec.toString(),computeMaskCoverageRatios.toString(),literal(presets),createSpringRuntime.toString()];
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'+
    '<title>'+title+'</title><style>body{margin:0;overflow:hidden;background:#111}canvas{display:block;'+
    'width:100vw;height:100vh;object-fit:cover}</style><body><canvas></canvas><script>'+
    '(function(){var __name=function(f){return f};('+play.toString()+')('+args.join(',')+');})();'+
    '</script></body></html>';
}

export function buildWallpaperEngineWebPackage(project: SceneMotionProjectV1,
  previewPngDataUri: string): WallpaperEngineWebPackage {
  assertSceneImage(previewPngDataUri);
  if (!previewPngDataUri.startsWith('data:image/png;')) throw Error('INVALID_SCENE_MOTION');
  const indexHtml = buildStandaloneSceneMotionHtml(project);
  const slider = (text: string,order: number,value: number,max: number,step: number) =>
    ({ type:'slider',text,order,value,min:0,max:Math.max(max,value),step,precision:3,fraction:true });
  const properties = {
    parallaxStrength:slider('鼠标视差',0,project.depthParallax.strength,.06,.001),
    windAmplitude:slider('风吹幅度',1,project.localDynamics.windAmplitude,.05,.001),
    glowIntensity:slider('柔光强度',2,project.localDynamics.glowIntensity,3,.01),
    particlePreset:{ type:'combo',text:'空气粒子',order:3,value:project.atmosphere.particlePreset,
      options:presets.map((value,i) => ({value,label:['关闭','琥珀微尘','果冻光斑','花瓣','星火'][i]})) },
  };
  const projectJson = JSON.stringify({title:project.title,type:'web',file:'index.html',preview:'preview.png',
    general:{properties}},null,2);
  return {projectJson,indexHtml,previewPngDataUri};
}
