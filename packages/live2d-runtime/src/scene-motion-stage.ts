import { createScenePngCodec } from '@kaiwu/graphic-engine/editorial';
import { assertSceneMotionProject, computeMaskCoverageRatios, paintMaskChannel, clearMaskChannel,
  type MaskPaintChannel, type MaskStroke, type SceneMotionProjectV1, type SceneMotionTelemetry,
  type SceneRgba } from './scene-motion-schema.js';
import { sceneMotionShaders } from './scene-motion-shaders.js';
import { createPhysicsSpringSolver, type PhysicsSpringState } from './physics-spring.js';

export interface SceneMotionStageOptions {
  forceCanvas2D?: boolean;
  onBackendChange?: (backend: SceneMotionTelemetry['backend'], canvas: HTMLCanvasElement, reason?: string) => void;
}
type Pointer = { x: number; y: number };
type Raster = { data: Uint8Array; width: number; height: number };

// This function is also the offline player. Keep every dependency explicit.
export function createSceneStage(canvas: HTMLCanvasElement, initial: SceneMotionProjectV1,
  opts: SceneMotionStageOptions, shaders: typeof sceneMotionShaders, png: ReturnType<typeof createScenePngCodec>,
  coverage: typeof computeMaskCoverageRatios, makeSolver: typeof createPhysicsSpringSolver,
  validate?: (p: SceneMotionProjectV1) => void) {
  let active = canvas, project = initial, disposed = false, revision = 0;
  const solver = makeSolver(project.physics);
  let lastPhysics: PhysicsSpringState | undefined;
  let images: Raster[] = [], debug = 0, dirty = false;
  let sources: (string | undefined)[] = [];
  const keys = (p: SceneMotionProjectV1) => [p.baseImageKey,p.depthMapKey,p.maskMapKey,
    p.microExpression.blinkAssetKey,p.microExpression.mouthAssetKey,
    p.eyeKit?.scleraAssetKey,p.eyeKit?.irisAssetKey,p.eyeKit?.upperLashAssetKey,p.eyeKit?.lowerLashAssetKey];
  const urls = (p: SceneMotionProjectV1) => keys(p).map(key => key ? p.assets[key] : undefined);
  let seconds = 0, pointer: Pointer = { x: 0,y: 0 };
  let ctx: CanvasRenderingContext2D | null = null;
  let base: ImageBitmap | undefined, heat: OffscreenCanvas | undefined;
  const originalDisplay = canvas.style.display;
  const presets = ['none','amber-dust','jelly-bokeh','petal-drift','spark-ember'];
  const info: SceneMotionTelemetry = {
    backend:'canvas2d-fallback', meshTriangleCount:0, particleCount:0, activePinCount:0, lastFrameMs:0,
    maskNonZeroRatios:{ wind:0,ripple:0,breath:0,glow:0 },
  };
  const getTelemetry = () => ({ ...info,maskNonZeroRatios:{ ...info.maskNonZeroRatios } });
  const resources: (() => void)[] = [];
  function release() {
    for (const free of resources.splice(0).reverse()) free();
  }
  function init(gl: WebGL2RenderingContext) {
    function program(v: string, f: string) {
      const handle = gl.createProgram()!;
      resources.push(() => gl.deleteProgram(handle));
      for (const [type,source] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader,source);
        gl.compileShader(shader);
        const log = gl.getShaderInfoLog(shader);
        if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {
          gl.deleteShader(shader);
          throw Error('GLSL: '+log);
        }
        gl.attachShader(handle,shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(handle);
      if (!gl.getProgramParameter(handle,gl.LINK_STATUS)) throw Error('GLSL: '+gl.getProgramInfoLog(handle));
      gl.uniformBlockBinding(handle,gl.getUniformBlockIndex(handle,'Frame'),0);
      return handle;
    }
    const scene = program(shaders.sceneVertex,shaders.sceneFragment);
    const particles = program(shaders.particleVertex,shaders.particleFragment);
    const frame = new Float32Array(48*4);
    const params = gl.createBuffer(), mesh = gl.createBuffer();
    resources.push(() => { gl.deleteBuffer(params); gl.deleteBuffer(mesh); });
    gl.bindBufferBase(gl.UNIFORM_BUFFER,0,params);
    gl.bufferData(gl.UNIFORM_BUFFER,frame.byteLength,gl.DYNAMIC_DRAW);
    const indices = new Uint16Array(32*32*6);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const a = y*33+x,b = a+33;
      indices.set([a,a+1,b,b,a+1,b+1],(y*32+x)*6);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    gl.useProgram(scene);
    gl.disable(gl.DITHER);
    const textures = ['tBase','tDepth','tMask','tBlink','tMouth',
      'tSclera','tIris','tUpperLash','tLowerLash'].map((name,i) => {
      const tex = gl.createTexture()!;
      resources.push(() => gl.deleteTexture(tex));
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.uniform1i(gl.getUniformLocation(scene,name),i);
      for (const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE);
      for (const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(gl.TEXTURE_2D,param,gl.LINEAR);
      return tex;
    });
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    function upload({width,height,data}: Raster, i: number) {
      if (width > max || height > max) throw Error('TEXTURE_TOO_LARGE');
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,textures[i]!);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
      if (i === 1 || i === 2) {
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      if (gl.getError() !== gl.NO_ERROR) throw Error('TEXTURE_UPLOAD_FAILED');
    }
    function draw(t: number, x: number, y: number, gazeX: number, gazeY: number,
      impulseX: number, impulseY: number, blinkOverride = -1, pendantX = impulseX, pendantY = impulseY) {
      const {depthParallax:d,localDynamics:l,atmosphere:a,microExpression:e,puppetPins:pins} = project;
      const rgb = parseInt(a.particleColor.slice(1),16), preset = presets.indexOf(a.particlePreset);
      const b = e.blinkBounds ?? {x:.36,y:.24,width:.28,height:.16};
      const m = e.mouthBounds ?? {x:.44,y:.40,width:.12,height:.10};
      const kit = project.eyeKit, eyes = kit?.bounds ?? b;
      frame.set([
        t,project.durationSec,x,y, 1/canvas.width,1/canvas.height,pins.length,debug,
        d.enabled ? d.strength : 0,d.cameraBreatheAmp,d.cameraSwayAmp,d.focusDepth,
        d.dofEnabled ? d.aperture : 0,l.windAmplitude,l.windFrequency,l.windAngleDeg*Math.PI/180,
        l.windCyclesPerLoop,l.rippleAmplitude,l.rippleCyclesPerLoop,l.breathAmplitude,
        l.breathAnchorX,l.breathAnchorY,l.breathCyclesPerLoop,l.glowIntensity,
        l.godRaysOriginX,l.godRaysOriginY,l.godRaysIntensity,preset,
        b.x,b.y,b.width,b.height, m.x,m.y,m.width,m.height,
        e.blinkDepth ?? .68,e.mouthDepth ?? .68,+(e.enabled && !!e.blinkAssetKey),+(e.enabled && !!e.mouthAssetKey),
        (rgb>>16)/255,((rgb>>8)&255)/255,(rgb&255)/255,a.particleSpeed,
        a.vignette,a.filmGrain,a.chromaticAberration,a.exposure,
        impulseX,impulseY,kit?.followPointer ? gazeX : 0,kit?.followPointer ? gazeY : 0,
        eyes.x,eyes.y,eyes.width,eyes.height,
        kit?.gazeRangeX ?? 0,kit?.gazeRangeY ?? 0,kit?.depth ?? 0,Number(!!kit?.enabled),
        blinkOverride,0,pendantX,pendantY,
      ]);
      pins.forEach((pin,i) => {
        frame.set([pin.x,pin.y,pin.radius,+(pin.kind === 'sway')],64+i*4);
        frame.set([pin.ampX,pin.ampY,pin.phaseRad,pin.cyclesPerLoop],128+i*4);
      });
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.bindBuffer(gl.UNIFORM_BUFFER,params);
      gl.bufferSubData(gl.UNIFORM_BUFFER,0,frame);
      gl.useProgram(scene);
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
      info.meshTriangleCount = indices.length/3;
      info.activePinCount = pins.length;
      info.particleCount = !debug && preset > 0 ? a.particleCount : 0;
      if (info.particleCount) {
        gl.useProgram(particles);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE,gl.ZERO,gl.ONE);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,info.particleCount);
        gl.disable(gl.BLEND);
      }
    }
    function updateMask({width,height,data}: Raster) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D,textures[2]!);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    return { draw,upload,updateMask };
  }

  let gpu: ReturnType<typeof init> | undefined;
  function fallback(reason: string, locked: boolean) {
    if (disposed || ctx) return;
    gpu = undefined;
    release();
    if (locked) {
      // Browsers never allow a WebGL canvas to change context type. Preserve
      // the host's original node and expose exactly one visible replacement.
      active = canvas.cloneNode(false) as HTMLCanvasElement;
      active.removeAttribute('id');
      canvas.style.display = 'none';
      canvas.after(active);
    }
    ctx = active.getContext('2d',{alpha:false});
    if (!ctx) throw Error('CANVAS2D_UNAVAILABLE');
    Object.assign(info,{backend:'canvas2d-fallback',fallbackReason:reason,meshTriangleCount:0,
      activePinCount:0,particleCount:0});
    active.dataset.backend = info.backend;
    opts.onBackendChange?.(info.backend,active,reason);
  }
  function lost(event: Event) {
    event.preventDefault();
    fallback('webglcontextlost',true);
    renderFrame(seconds,pointer);
  }
  canvas.width = project.width;
  canvas.height = project.height;
  let gl: WebGL2RenderingContext | null = null;
  try {
    if (!opts.forceCanvas2D) gl = canvas.getContext('webgl2',{alpha:false,antialias:false,
      depth:false,stencil:false,preserveDrawingBuffer:true});
    if (gl) {
      gpu = init(gl);
      info.backend = 'webgl2';
      canvas.dataset.backend = info.backend;
      opts.onBackendChange?.(info.backend,canvas);
      canvas.addEventListener('webglcontextlost',lost);
    }
  } catch (err) { fallback(String(err),!!gl); }
  if (!gpu && !ctx) fallback(opts.forceCanvas2D ? 'forced-canvas2d' : 'webgl2-unavailable',false);

  function draw2d(t: number,x: number,y: number) {
    if (!base || !ctx) return;
    const d = project.depthParallax, phase = 2*Math.PI*t;
    const zoom = Math.max(1.001,1.045+d.cameraBreatheAmp*Math.sin(phase));
    const dx = d.cameraSwayAmp*(.7*Math.sin(phase)+.3*Math.sin(2*phase+.9))+x*d.strength*.5;
    const dy = d.cameraSwayAmp*(.54*Math.cos(phase+.4)+.22*Math.sin(2*phase))+y*d.strength*.5;
    const pos = (offset: number) => Math.max(1-zoom,Math.min(0,(1-zoom)*.5-zoom*offset));
    const box: [number,number,number,number] = [pos(dx)*active.width,pos(dy)*active.height,
      zoom*active.width,zoom*active.height];
    ctx.drawImage(base,...box);
    if (!debug) return;
    if (!heat) {
      const {data,width,height} = images[debug === 5 ? 1 : 2]!;
      heat = new OffscreenCanvas(width,height);
      const h = heat.getContext('2d')!, pixels = h.createImageData(width,height);
      for (let i = 0; i < data.length; i += 4) {
        const v = data[i+(debug-1)%4]!, lo = Math.min(v*2,255), hi = Math.max(0,v*2-255);
        pixels.data[i] = 10-.03*lo+.99*hi;
        pixels.data[i+1] = 28+.75*lo-.67*hi;
        pixels.data[i+2] = 97+.5*lo-.85*hi;
        pixels.data[i+3] = 173;
      }
      h.putImageData(pixels,0,0);
    }
    ctx.drawImage(heat,...box);
  }

  function stepPhysics(dtSec: number, cursor: Pointer) {
    if (disposed) throw Error('STAGE_DISPOSED');
    return solver.step(dtSec,cursor.x,cursor.y);
  }

  // Seeking never consumes the live solver. Only an explicit snapshot supplies inertia.
  function renderFrame(timeSec: number, cursor: Pointer = {x:0,y:0}, physicsState?: PhysicsSpringState) {
    if (disposed) throw Error('STAGE_DISPOSED');
    if (![timeSec,cursor.x,cursor.y].every(Number.isFinite)) throw Error('INVALID_SCENE_MOTION');
    if (physicsState && ![physicsState.pointerX,physicsState.pointerY,physicsState.impulseX,physicsState.impulseY,
      physicsState.gazeX,physicsState.gazeY,physicsState.pendantX ?? 0,physicsState.pendantY ?? 0]
      .every(Number.isFinite)) throw Error('INVALID_SCENE_MOTION');
    seconds = timeSec;
    pointer = cursor;
    lastPhysics = physicsState;
    if (!images.length) return getTelemetry();
    const start = performance.now(), d = project.depthParallax;
    const t = (seconds % project.durationSec)/project.durationSec;
    const clamp = (v: number) => Math.max(-1,Math.min(1,v));
    const x = d.enabled && d.mouseFollow ? clamp(physicsState?.pointerX ?? cursor.x) : 0;
    const y = d.enabled && d.mouseFollow ? clamp(physicsState?.pointerY ?? cursor.y) : 0;
    (gpu?.draw ?? draw2d)(t < 0 ? t+1 : t,x,y,
      clamp(physicsState?.gazeX ?? cursor.x),clamp(physicsState?.gazeY ?? cursor.y),
      physicsState?.impulseX ?? 0,physicsState?.impulseY ?? 0,-1,physicsState?.pendantX,physicsState?.pendantY);
    info.lastFrameMs = performance.now()-start;
    return getTelemetry();
  }

  function renderAuditSheetDataUri(mode: 'all' | 'face' | 'gaze' = 'all') {
    if (disposed || !images.length) throw Error('STAGE_NOT_READY');
    if (!gpu) throw Error('AUDIT_REQUIRES_WEBGL2');
    const sheet = document.createElement('canvas');
    sheet.width = 1600;
    sheet.height = 900;
    const out = sheet.getContext('2d',{alpha:false});
    if (!out) throw Error('CANVAS2D_UNAVAILABLE');
    out.font = 'bold 15px sans-serif';
    const bounds = project.eyeKit?.enabled ? project.eyeKit.bounds : project.microExpression.blinkBounds;
    const w = active.width, h = active.height;
    const fit = Math.min(w/400,h/276);
    const faceScale = bounds ? Math.min(fit,Math.max(w*bounds.width*1.12/400,h*bounds.height*1.45/276)) : fit;
    const sx = Math.min(w-400*faceScale,Math.max(0,w*(bounds ? bounds.x+bounds.width/2 : .5)-200*faceScale));
    const sy = Math.min(h-276*faceScale,Math.max(0,h*(bounds ? bounds.y+bounds.height/2 : .5)-138*faceScale));
    let index = 0;
    const draw = gpu.draw;
    const panel = (label: string, {blink = 0, gx = 0, gy = 0, px = 0, impulse = 0, pendant = 0, wide = false} = {}) => {
      const x = index%4*400, y = Math.floor(index/4)*300;
      index++;
      draw(0,project.depthParallax.mouseFollow ? px : 0,0,gx,gy,impulse,0,blink,pendant);
      if (wide) {
        const scale = Math.max(w/400,h/276);
        out.drawImage(active,x+200-w/scale/2,y+162-h/scale/2,w/scale,h/scale);
      } else out.drawImage(active,sx,sy,400*faceScale,276*faceScale,x,y+24,400,276);
      out.fillStyle = '#090909';
      out.fillRect(x,y,400,24);
      out.fillStyle = '#fff';
      out.fillText(String(index).padStart(2,'0')+'   0.00s   '+label,x+10,y+17);
    };
    const savedDebug = debug;
    debug = 0;
    try {
      if (mode !== 'gaze') {
        const steps = mode === 'face' ? 11 : 2;
        for (let i = 0; i <= steps; i++) panel('Blink   '+(i/steps).toFixed(2),{blink:i/steps});
      }
      if (mode !== 'face') {
        const views: [number,number][] = [[-.9,0],[0,0],[.9,0],[0,-.9],[0,.9]];
        if (mode === 'gaze') views.push([-.9,-.9],[.9,-.9],[-.9,.9],[.9,.9],[-.45,0],[.45,0],[0,.45]);
        for (const [gx,gy] of views) panel('Gaze   '+gx+' / '+gy,{gx,gy});
      }
      if (mode === 'all') {
        for (const px of [-1,1]) panel('Parallax   '+px,{px,wide:true});
        // Replay a fixed 60 Hz stop with a separate solver at constant scene time.
        const probe = makeSolver(project.physics);
        probe.step(1/60,-.8,0);
        probe.step(1/60,.8,0);
        for (let i = 1; i <= 18; i++) {
          const state = probe.step(1/60,.8,0);
          if (i === 3 || i === 18) panel('Stop +'+(i/60).toFixed(2)+'s   Δx '+state.impulseX.toFixed(4),
            {px:.8,impulse:state.impulseX,pendant:state.pendantX ?? 0,wide:true});
        }
      }
      return sheet.toDataURL('image/png');
    } finally {
      debug = savedDebug;
      renderFrame(seconds,pointer,lastPhysics);
    }
  }

  async function raster(uri?: string): Promise<Raster> {
    if (!uri) return {data:new Uint8Array(4),width:1,height:1};
    if (uri.startsWith('data:image/png;')) return png.decodeScenePng(uri);
    const img = new Image();
    img.src = uri;
    await img.decode();
    const width = img.naturalWidth, height = img.naturalHeight;
    const c = new OffscreenCanvas(width,height).getContext('2d')!;
    c.drawImage(img,0,0);
    return {width,height,data:new Uint8Array(c.getImageData(0,0,width,height).data.buffer)};
  }
  async function load(next: SceneMotionProjectV1) {
    const token = ++revision;
    const nextUrls = urls(next);
    const incoming = await Promise.all(nextUrls.map(async (uri,i) => {
      if (images[i] && sources[i] === uri) return images[i]!;
      try { return await raster(uri); }
      catch { throw Error(i === 1 ? 'INVALID_DEPTH_MAP' : 'INVALID_SCENE_MOTION'); }
    }));
    if (disposed || token !== revision) return;
    const depth = incoming[1]!.data;
    let sum = 0, squares = 0;
    for (let i = 0; i < depth.length; i += 4) {
      const v = (54*depth[i]!+183*depth[i+1]!+19*depth[i+2]!+128) >> 8;
      depth[i] = depth[i+1] = depth[i+2] = v;
      sum += v; squares += v*v;
    }
    const n = depth.length/4;
    if (squares/n - (sum/n)**2 < 1) throw Error('INVALID_DEPTH_MAP');
    const {data,width,height} = incoming[0]!;
    const bitmap = await createImageBitmap(new ImageData(new Uint8ClampedArray(data),width,height));
    if (disposed || token !== revision) { bitmap.close(); return; }
    base?.close();
    base = bitmap;
    heat = undefined;
    dirty = dirty && sources[2] === nextUrls[2];
    sources = nextUrls;
    images = incoming;
    solver.reset();
    solver.setConfig(next.physics ?? {});
    project = next;
    if (active.width !== project.width) active.width = project.width;
    if (active.height !== project.height) active.height = project.height;
    info.maskNonZeroRatios = coverage(images[2]!.data);
    try { if (gpu) images.forEach(gpu.upload); }
    catch (err) { fallback(String(err),true); }
    renderFrame(seconds,pointer);
  }
  let ready = load(project);
  function setProject(next: SceneMotionProjectV1) {
    if (disposed) throw Error('STAGE_DISPOSED');
    validate?.(next);
    if (images.length && urls(next).every((uri,i) => uri === sources[i])) {
      if (next.width !== project.width) active.width = next.width;
      if (next.height !== project.height) active.height = next.height;
      revision++;
      solver.setConfig(next.physics ?? {});
      project = next;
      renderFrame(seconds,pointer);
      ready = Promise.resolve();
    } else ready = load(next);
    return ready;
  }
  function mask() {
    if (disposed || !images[2]) throw Error('STAGE_NOT_READY');
    return images[2];
  }
  function updateMaskRgba(rgba: SceneRgba) {
    const image = mask();
    if (rgba.length !== image.data.length) throw Error('INVALID_SCENE_MOTION');
    if (rgba !== image.data) image.data.set(rgba);
    dirty = true; heat = undefined;
    info.maskNonZeroRatios = coverage(image.data);
    gpu?.updateMask(image);
    return renderFrame(seconds,pointer);
  }
  return {
    get canvas() { return active; }, get ready() { return ready; },
    renderFrame, stepPhysics, resetPhysics:solver.reset, physicsSettled:solver.isSettled,
    renderAuditSheetDataUri, getTelemetry, setProject, updateMaskRgba,
    getMaskRgba() { return mask().data.slice(); },
    editMask(edit: (data: Uint8Array,width: number,height: number) => void) {
      const {data,width,height} = mask();
      edit(data,width,height);
      return updateMaskRgba(data);
    },
    getMaskSize() { const {width,height} = mask(); return {width,height}; },
    getProject(): SceneMotionProjectV1 {
      const snapshot = structuredClone(project);
      // Make edited masks and browser-decoded JPEG/WebP ready for the
      // synchronous, PNG-only native bundle without mutating the host project.
      keys(snapshot).forEach((key,i) => {
        if (!key || !images[i] || (!(i === 2 && dirty) && sources[i]?.startsWith('data:image/png;'))) return;
        const {data,width,height} = images[i]!;
        snapshot.assets[key] = png.encodeScenePng(data,width,height);
      });
      return snapshot;
    },
    setMaskOverlayChannel(channel: MaskPaintChannel | 'depth' | null) {
      debug = ['wind','ripple','breath','glow','depth'].indexOf(channel ?? '')+1;
      heat = undefined;
      return renderFrame(seconds,pointer);
    },
    resize(width: number,height: number) {
      active.width = width; active.height = height;
      return renderFrame(seconds,pointer);
    },
    capturePngDataUri() { return active.toDataURL('image/png'); },
    dispose() {
      disposed = true;
      canvas.removeEventListener('webglcontextlost',lost);
      release(); images = []; base?.close(); heat = undefined;
      if (active !== canvas) { active.remove(); canvas.style.display = originalDisplay; }
    },
  };
}

export function mountSceneMotionStage(canvas: HTMLCanvasElement, project: SceneMotionProjectV1,
  opts: SceneMotionStageOptions = {}) {
  assertSceneMotionProject(project);
  const stage = createSceneStage(canvas,project,opts,sceneMotionShaders,createScenePngCodec(),
    computeMaskCoverageRatios,createPhysicsSpringSolver,assertSceneMotionProject);
  return Object.assign(stage,{
    paintMask(stroke: MaskStroke) {
      return stage.editMask((rgba,w,h) => paintMaskChannel(rgba,w,h,stroke));
    },
    clearMask(channel: MaskPaintChannel) {
      return stage.editMask(rgba => clearMaskChannel(rgba,channel));
    },
  });
}
export const mountWebGLSceneMotionStage = mountSceneMotionStage;
export type SceneMotionStage = ReturnType<typeof mountSceneMotionStage>;
