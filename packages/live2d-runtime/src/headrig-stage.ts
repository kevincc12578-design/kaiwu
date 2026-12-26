import { assertHeadRigProject, type Nb3Part, type HeadRigParamState, type HeadRigPendulumState, type HeadRigProjectV1 } from './headrig-schema.js';
import { evaluateHeadRigGeometry, type PackMeasurements, type HeadRigMask, type HeadRigPrimitive, type HeadRigTexture } from './headrig-deformer.js';
import { createHeadRigPendulumSolver } from './headrig-pendulum.js';
import { HEADRIG_EXPRESSION_PRESETS } from './headrig-presets.js';

export interface HeadRigTelemetry {
  backend: 'webgl2' | 'canvas2d-fallback';
  fallbackReason?: string;
  lastFrameMs: number;
  meshTriangleCount: number;
  stencilBits: number;
}
export interface HeadRigStageOptions {
  forceCanvas2D?: boolean;
  onBackendChange?: (backend: HeadRigTelemetry['backend'], canvas: HTMLCanvasElement, reason?: string) => void;
  /** Local package entries, never network URLs. */
  files?: Record<string,string>;
}

// Explicit dependencies let the standalone HTML use exactly the same renderer.
export function createHeadRigStage(canvas: HTMLCanvasElement, initial: HeadRigProjectV1, opts: HeadRigStageOptions,
  evaluate: typeof evaluateHeadRigGeometry, makeSolver: typeof createHeadRigPendulumSolver,
  expressions: typeof HEADRIG_EXPRESSION_PRESETS, validate: typeof assertHeadRigProject) {
  let project = initial, active = canvas, disposed = false, revision = 0, ready = Promise.resolve();
  let solver = makeSolver(project.pendulum);
  let pose = project.defaultParams, motion: HeadRigPendulumState | undefined;
  const info: HeadRigTelemetry = {backend:'canvas2d-fallback',lastFrameMs:0,meshTriangleCount:0,stencilBits:0};
  const getTelemetry = () => ({...info});
  const display = canvas.style.display;
  const refs = {eyeL:1,eyeR:2,mouth:3,face:4,neck:5,bangs:6};
  const keys = ['hairBack','faceSkin','irisLeft','irisRight','hairFront'] as const;
  let measurements: PackMeasurements | undefined;
  let images = new Map<HeadRigTexture,HTMLImageElement>();
  let ctx: CanvasRenderingContext2D | null = null;
  let gpu: ReturnType<typeof pipeline> | undefined;
  const release: (() => void)[] = [];
  const free = () => { for (const fn of release.splice(0).reverse()) fn(); };
  function bounds(g: HeadRigPrimitive, c: number, s: number) {
    let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity;
    for (const [a,b] of g.points) {
      const px = a*c+b*s, py = b*c-a*s;
      x = Math.min(x,px); y = Math.min(y,py);
      right = Math.max(right,px); bottom = Math.max(bottom,py);
    }
    // Front hair is a sheared quad. Invert the shear for UVs so the root
    // stays pinned to the crown while the same texels follow the tips.
    if (g.texture === 'hairFront' && !g.uv) {
      const localX = (i: number) => g.points[i]![0]*c+g.points[i]![1]*s;
      return {x:localX(0),y,w:localX(1)-localX(0),h:bottom-y,shift:localX(3)-localX(0)};
    }
    return {x,y,w:Math.max(.00001,right-x),h:Math.max(.00001,bottom-y),shift:0};
  }
  function pipeline(gl: WebGL2RenderingContext) {
    const program = gl.createProgram()!, buffer = gl.createBuffer()!;
    release.push(() => { gl.deleteBuffer(buffer); gl.deleteProgram(program); });
    const shader = (type: number, src: string) => {
      const handle = gl.createShader(type)!;
      gl.shaderSource(handle,src); gl.compileShader(handle);
      if (!gl.getShaderParameter(handle,gl.COMPILE_STATUS)) {
        const message = gl.getShaderInfoLog(handle);
        gl.deleteShader(handle); throw Error('HEADRIG_SHADER '+message);
      }
      gl.attachShader(program,handle); gl.deleteShader(handle);
    };
    shader(gl.VERTEX_SHADER,`#version 300 es
      layout(location=0) in vec2 xy;
      layout(location=1) in vec2 uv;
      layout(location=2) in vec4 rgba;
      out vec4 color;
      out vec2 coord;
      void main(){ gl_Position=vec4(xy,0.,1.); color=rgba; coord=uv; }`);
    shader(gl.FRAGMENT_SHADER,`#version 300 es
      precision highp float;
      in vec4 color;
      in vec2 coord;
      uniform sampler2D skin;
      uniform int mode;
      out vec4 outColor;
      void main(){
        outColor=color;
        if(mode==1 || mode==4 || mode==7) {
          vec4 texel=texture(skin,coord);
          if(mode==4) texel.a*=smoothstep(0.,max(fwidth(texel.a),.0001),texel.a);
          if(texel.a<.003) discard;
          outColor=mode==7?vec4(1.):color*texel;
        }
        if(mode==3) outColor.a*=smoothstep(0.,max(fwidth(coord.y),.0001),min(coord.y,1.-coord.y));
        if(mode==5) outColor.a*=1.-smoothstep(0.,1.,coord.y);
        if(mode==6) outColor.a*=smoothstep(0.,.42,min(coord.y,1.-coord.y));
        if(mode==2) outColor.a*=1.-smoothstep(.0,1.,length(2.*coord-1.));
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error('HEADRIG_LINK '+gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const mode = gl.getUniformLocation(program,'mode');
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    for (const i of [0,1,2]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,i===2?4:2,gl.FLOAT,false,32,i*8);
    }
    gl.enable(gl.STENCIL_TEST);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.DITHER); gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.activeTexture(gl.TEXTURE0);
    const textures = new Map<HeadRigTexture,WebGLTexture>();
    function allocate(key: HeadRigTexture) {
      const tex = gl.createTexture()!;
      textures.set(key,tex); release.push(() => gl.deleteTexture(tex));
      gl.bindTexture(gl.TEXTURE_2D,tex);
      for (const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE);
      for (const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,param,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    }
    function upload() {
      for (const [key,image] of images) {
        if (!textures.has(key)) allocate(key);
        gl.bindTexture(gl.TEXTURE_2D,textures.get(key)!);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
        if (gl.getError() !== gl.NO_ERROR) throw Error('HEADRIG_TEXTURE_UPLOAD');
      }
    }
    let data = new Float32Array(65536);
    function draw(mesh: HeadRigPrimitive[], angle: number, scale: number, aperture=false) {
      const c = Math.cos(angle), s = Math.sin(angle);
      const sx = 2*scale/active.width, sy = -2*scale/active.height;
      const bg = aperture?0:parseInt(project.backgroundHex.slice(1),16);
      gl.viewport(0,0,active.width,active.height);
      gl.clearColor((bg>>16)/255,((bg>>8)&255)/255,(bg&255)/255,1);
      gl.stencilMask(255); gl.clearStencil(0); gl.clear(gl.COLOR_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
      let n = 0;
      for (const g of mesh) {
        const fan = g.topology === 'fan', ca=g.world?1:c, sa=g.world?0:s;
        const box = bounds(g,ca,sa);
        if (n+(g.points.length+2)*8 > data.length) {
          const bigger = new Float32Array(data.length*2); bigger.set(data); data = bigger;
        }
        const rgb = parseInt(g.color.slice(1),16), end = g.gradient ? parseInt(g.gradient.slice(1),16) : rgb;
        const vertex = (a: number,b: number,i = 0) => {
          const source=i<0?g.centerUV:g.uv?.[i];
          const v = source?.[1] ?? (g.edgeAA || g.fade ? i%2 : (b*ca-a*sa-box.y)/box.h);
          const u = source?.[0] ?? (a*ca+b*sa-box.x-v*box.shift)/box.w;
          data[n++] = a*sx; data[n++] = b*sy; data[n++] = u; data[n++] = v;
          for (let shift=16;shift>=0;shift-=8)
            data[n++] = (((rgb>>shift)&255)*(1-v)+((end>>shift)&255)*v)/255;
          data[n++] = g.opacity*(g.weights?.[i]??1);
        };
        if (fan) {
          vertex(...g.center!,-1);
        }
        for (let i=0;i<g.points.length;i++) vertex(...g.points[i]!,i);
        if (fan) vertex(...g.points[0]!);
      }
      gl.bufferData(gl.ARRAY_BUFFER,data.subarray(0,n),gl.STREAM_DRAW);
      let first = 0;
      for (const g of mesh) {
        const fan = g.topology === 'fan', count = g.points.length+(fan ? 2 : 0);
        gl.stencilFunc(g.clipMaskId ? gl.EQUAL : gl.ALWAYS,
          g.writesMaskId ? refs[g.writesMaskId] : g.clipMaskId ? refs[g.clipMaskId] : 0,255);
        gl.stencilOp(gl.KEEP,gl.KEEP,g.writesMaskId ? gl.REPLACE : gl.KEEP);
        if (g.texture) gl.bindTexture(gl.TEXTURE_2D,textures.get(g.texture)!);
        gl.uniform1i(mode,aperture?(g.texture?7:0):g.texture ? (g.edgeAA?4:1) :
          g.fade==='inside'?5:g.fade==='stroke'?6:g.edgeAA ? 3 : g.feather ? 2 : 0);
        gl.drawArrays(fan ? gl.TRIANGLE_FAN : gl.TRIANGLE_STRIP,first,count);
        first += count;
      }
    }
    // Compare actual framebuffer contents with and without each stencil
    // consumer. Opaque white shows every covered sample, even translucent
    // texels that would round to zero against the black readback target.
    function inspect(mesh:HeadRigPrimitive[],angle:number,scale:number) {
      const read=()=>{
        const buf=new Uint8Array(active.width*active.height*4);
        gl.readPixels(0,0,active.width,active.height,gl.RGBA,gl.UNSIGNED_BYTE,buf);
        return buf;
      };
      draw(mesh,angle,scale);
      const full=read(), changed={eyeL:0,eyeR:0,mouth:0};
      let stencilOutsideMax8=0;
      for (const key of ['eyeL','eyeR','mouth'] as const) {
        draw(mesh.filter(g=>g.clipMaskId!==key),angle,scale);
        const empty=read();
        const writers=mesh.filter(g=>g.writesMaskId===key).map(g=>({...g,color:'#ffffff',gradient:undefined,opacity:1}));
        draw(writers,angle,scale,true);
        const mask=read();
        for (let i=0;i<full.length;i+=4) for (let c=i;c<i+3;c++) {
          const diff=Math.abs(full[c]!-empty[c]!);
          if (mask[i]) changed[key]+=Number(diff!==0);
          else stencilOutsideMax8=Math.max(stencilOutsideMax8,diff);
        }
      }
      draw(mesh,angle,scale);
      if (gl.getError()!==gl.NO_ERROR) throw Error('HEADRIG_READBACK_FAILED');
      return {stencilOutsideMax8,changed};
    }
    return {draw,upload,inspect};
  }
  function draw2d(out: CanvasRenderingContext2D, mesh: HeadRigPrimitive[], angle: number, scale: number) {
    const masks = new Map<HeadRigMask,Path2D>(), c = Math.cos(angle), s = Math.sin(angle);
    out.fillStyle = project.backgroundHex; out.fillRect(0,0,active.width,active.height);
    out.save(); out.translate(active.width/2,active.height/2); out.scale(scale,scale);
    for (const g of mesh) {
      const path = new Path2D(), pts = g.points, strip = g.topology === 'strip';
      for (let i=0;i<pts.length;i+=strip?2:1) path.lineTo(...pts[i]!);
      if (strip) for (let i=pts.length-1;i>=1;i-=2) path.lineTo(...pts[i]!);
      path.closePath();
      if (g.writesMaskId) {
        const mask = masks.get(g.writesMaskId) ?? new Path2D();
        mask.addPath(path); masks.set(g.writesMaskId,mask);
      }
      out.save();
      if (g.clipMaskId) out.clip(masks.get(g.clipMaskId) ?? new Path2D());
      out.globalAlpha = g.opacity;
      if (g.texture || g.feather || g.gradient) {
        const rotation=g.world?0:angle;
        const {x,y,w,h,shift} = bounds(g,g.world?1:c,g.world?0:s);
        out.clip(path);
        if (g.uv && g.texture && project.layeredPack) {
          const [u,v] = g.uv[0]!, [right,bottom] = g.uv[g.uv.length-1]!;
          out.rotate(rotation);
          out.drawImage(images.get(g.texture)!,u*project.layeredPack!.canvasWidth,v*project.layeredPack!.canvasHeight,
            (right-u)*project.layeredPack!.canvasWidth,Math.max(1,(bottom-v)*project.layeredPack!.canvasHeight),x,y,w,h);
          out.restore(); continue;
        }
        out.rotate(rotation); out.transform(w,0,shift,h,x,y);
        if (g.texture) out.drawImage(images.get(g.texture)!,0,0,1,1);
        else {
          const fill = g.feather ? out.createRadialGradient(.5,.5,0,.5,.5,.5) : out.createLinearGradient(0,0,0,1);
          fill.addColorStop(0,g.color); fill.addColorStop(1,g.feather?g.color+'00':g.gradient!);
          out.fillStyle = fill; out.fillRect(0,0,1,1);
        }
      } else { out.fillStyle = g.color; out.fill(path); }
      out.restore();
    }
    out.restore();
  }
  function fallback(reason: string, locked: boolean) {
    gpu = undefined; free();
    if (locked) {
      active = canvas.cloneNode(false) as HTMLCanvasElement;
      active.removeAttribute('id'); canvas.style.display = 'none'; canvas.after(active);
    }
    ctx = active.getContext('2d',{alpha:false});
    if (!ctx) throw Error('CANVAS2D_UNAVAILABLE');
    info.backend = 'canvas2d-fallback'; info.fallbackReason = reason; info.stencilBits = 0;
    active.dataset.backend = info.backend;
    opts.onBackendChange?.(info.backend,active,reason);
  }
  function lost(e: Event) {
    e.preventDefault();
    if (disposed || !gpu) return;
    fallback('webglcontextlost',true);
    if (loaded) renderFrame(pose,motion);
  }
  let gl: WebGL2RenderingContext | null = null, loaded = false;
  try {
    if (!opts.forceCanvas2D) gl = canvas.getContext('webgl2',{alpha:false,stencil:true,antialias:true,
      depth:false,preserveDrawingBuffer:true});
    if (gl && (info.stencilBits = gl.getParameter(gl.STENCIL_BITS)) >= 3) {
      gpu = pipeline(gl);
      info.backend = 'webgl2'; canvas.dataset.backend = info.backend;
      canvas.addEventListener('webglcontextlost',lost);
      opts.onBackendChange?.(info.backend,canvas);
    }
  } catch (err) { fallback(String(err),!!gl); }
  if (!gpu && !ctx) fallback(opts.forceCanvas2D?'forced-canvas2d':'webgl2-stencil-unavailable',!!gl);

  function check() { if (disposed) throw Error('STAGE_DISPOSED'); }
  function stepPhysics(dtSec: number, params: HeadRigParamState) {
    check(); return solver.step(dtSec,params);
  }
  let auditCrop=false;
  function renderFrame(params: HeadRigParamState = project.defaultParams, physics?: HeadRigPendulumState) {
    check();
    const optional = ['mouthFunnel','mouthPucker','bodyAngleX','bodyAngleY','bodyAngleZ','posX','posY','posZ'];
    for (const key of new Set([...Object.keys(project.defaultParams),...optional]) as Set<keyof HeadRigParamState>) {
      const v = params[key];
      if (v===undefined && optional.includes(key)) continue;
      if (v===undefined || !Number.isFinite(v) || v > 1 || v < (/Open$|Smile$|Funnel$|Pucker$/.test(key)?0:-1)) throw Error('INVALID_HEADRIG_PARAMS');
    }
    if (physics && !Object.keys(solver.getState()).every(k => Number.isFinite(physics[k as keyof HeadRigPendulumState])))
      throw Error('INVALID_HEADRIG_PHYSICS');
    pose = {...params}; motion = physics && {...physics};
    if (!loaded) return getTelemetry();
    // An audit tile crops the already framed scene. Resizing it must not
    // expose the cut edges of a full-bleed portrait above and below the asset.
    const start=performance.now(), view=auditCrop?project:{...project,width:active.width,height:active.height};
    const mesh=evaluate(view,params,physics,measurements);
    const zoom=auditCrop?Math.max(active.width/view.width,active.height/view.height):1;
    const angle=params.angleZ*22*Math.PI/180, scale=Math.min(view.width,view.height)*zoom/720;
    if (gpu) gpu.draw(mesh,angle,scale);
    else draw2d(ctx!,mesh,angle,scale);
    info.meshTriangleCount = mesh.reduce((n,g) => n+g.points.length-(g.topology==='strip'?2:0),0);
    info.lastFrameMs = performance.now()-start;
    return getTelemetry();
  }
  // Scan once at decode, never in the frame loop. Coordinates are original
  // canvas pixels so that bearings and transparent margins survive rigging.
  function measure(pack: NonNullable<HeadRigProjectV1['layeredPack']>,pending: typeof images) {
    const m: PackMeasurements = {bounds:{},edges:{}};
    const canvas = document.createElement('canvas'), w = canvas.width = pack.canvasWidth, h = canvas.height = pack.canvasHeight;
    const ctx = canvas.getContext('2d',{willReadFrequently:true})!;
    for (const key of Object.keys(pack.parts) as Nb3Part[]) {
      const img = pending.get(key)!;
      if (img.naturalWidth!==w || img.naturalHeight!==h) throw Error('NB3_CANVAS_MISMATCH '+key);
      ctx.clearRect(0,0,w,h); ctx.drawImage(img,0,0);
      const pixels = ctx.getImageData(0,0,w,h).data;
      let run=0;
      for (let y=0;y<Math.min(3,h)&&run<3;y++) {
        run=0;
        for (let x=0;x<w;x++) {
          run=pixels[4*(y*w+x)+3]!>=8?run+1:0;
          if (run>=3) break;
        }
      }
      (m.isTopBleed??={})[key]=run>=3;
      let l=w,r=0,t=h,b=0;
      const edges: number[][] = [];
      for (let y=0;y<h;y++) for (let x=0;x<w;x++) if (pixels[(y*w+x)*4+3]!>=8) {
        l=Math.min(l,x); r=Math.max(r,x+1); t=Math.min(t,y); b=Math.max(b,y+1);
        if (key==='eyeScleraL'||key==='eyeScleraR') (edges[x]??=[y,y+1])[1]=y+1;
      }
      if (r>l) m.bounds[key]=[l,t,r,b];
      if (edges.length) m.edges[key]=edges;
      // Find the ink seam once in registered source space. An embedded neck
      // is split only if there is a continuous U-shaped jaw below the lips.
      if (key==='mouth' || (key==='faceBase' && pack.parts.body && pack.parts.mouth)) {
        const mouth=key==='mouth', center=Math.floor(pack.mouthCenter[0]*w);
        const span=Math.round(Math.hypot((pack.eyeRCenter[0]-pack.eyeLCenter[0])*w,(pack.eyeRCenter[1]-pack.eyeLCenter[1])*h)*.5);
        const start=mouth?t:Math.floor(pack.mouthCenter[1]*h);
        const seam:number[]=[];
        for (let x=mouth?l:center-span;x<(mouth?r:center+span+1);x++) {
          let ink=mouth?256:60;
          if (x<0 || x>=w) continue;
          for (let y=start;y<b;y++) {
            const i=(y*w+x)*4, value=pixels[i+1]!;
            if (pixels[i+3]!>=128 && value<ink) { ink=value; seam[x]=y+(mouth?.5:2); }
          }
        }
        if (mouth) m.lipSeam=seam;
        else if (span>4 && center>=span && center+span<w && seam[center]!<b-span*.15 &&
            seam[center]!>Math.max(seam[center-span]!,seam[center+span]!)+span*.35 &&
            Array.from({length:span*2+1},(_,i)=>seam[center-span+i]).every(Number.isFinite)) {
          m.jawSeam=seam;
        }
      }
      if (key===(pack.parts.mouth?'mouth':'faceBase')) {
        const cx=Math.floor(pack.mouthCenter[0]*w),cy=Math.floor(pack.mouthCenter[1]*h);
        const radius=Math.max(1,Math.round(w*.012));
        let score=0;
        for (let y=Math.max(0,cy-radius);y<Math.min(h,cy+radius);y++)
          for (let x=Math.max(0,cx-radius);x<Math.min(w,cx+radius);x++) {
            const i=(y*w+x)*4, red=pixels[i]!, green=pixels[i+1]!, blue=pixels[i+2]!;
            const contrast=red-green+(255-green)*.25;
            if (pixels[i+3]!>180 && contrast>score && green<175) {
              score=contrast; m.lipHex='#'+((red<<16)|(green<<8)|blue).toString(16).padStart(6,'0');
            }
          }
      }
    }
    return m;
  }
  function setProject(next: HeadRigProjectV1) {
    check(); validate(next);
    const snapshot = structuredClone(next);
    const custom = snapshot.customTextures;
    if (custom) {
      for (const key of keys) {
        const path = custom[`${key}Path`];
        if (path && !custom[`${key}DataUri`]) {
          const uri = opts.files?.[path];
          if (!uri) throw Error('MISSING_HEADRIG_TEXTURE '+path);
          custom[`${key}DataUri`] = uri;
        }
      }
      validate(snapshot);
    }
    const serial = ++revision, pending = new Map<HeadRigTexture,HTMLImageElement>();
    const jobs: Promise<void>[] = [];
    for (const key of keys) {
      const src = custom?.[`${key}DataUri`];
      if (!src) continue;
      const image = new Image();
      image.src = src; pending.set(key,image);
      jobs.push(image.decode());
    }
    const pack = snapshot.layeredPack;
    if (pack) {
      for (const key of Object.keys(pack.parts) as Nb3Part[]) {
        const part = pack.parts[key]!;
        part.dataUri ??= opts.files?.[part.path!];
        if (!part.dataUri) throw Error('MISSING_HEADRIG_TEXTURE '+key);
      }
      validate(snapshot);
      for (const key of Object.keys(pack.parts) as Nb3Part[]) {
        const image = new Image();
        image.src = pack.parts[key]!.dataUri!; pending.set(key,image); jobs.push(image.decode());
      }
    }
    function install() {
      if (disposed || serial !== revision) return;
      measurements = pack && measure(pack,pending);
      images = pending; project = snapshot;
      if (active.width !== project.width) active.width = project.width;
      if (active.height !== project.height) active.height = project.height;
      solver = makeSolver(project.pendulum); gpu?.upload(); loaded = true;
      renderFrame(project.defaultParams);
    }
    if (jobs.length) ready = Promise.all(jobs).then(install);
    else { install(); ready = Promise.resolve(); }
    return ready;
  }
  function renderAuditSheetDataUri() {
    check();
    if (!loaded) throw Error('STAGE_NOT_READY');
    const sheet = document.createElement('canvas');
    sheet.width = 1600; sheet.height = 900;
    // Match audit::Sheet::Place directly for full-frame backgrounds.
    // Legacy transparent cutouts retain the square crop.
    const tile = document.createElement('canvas');
    tile.width = tile.height = 272;
    const tileCtx = tile.getContext('2d',{alpha:false,willReadFrequently:true})!;
    if (project.layeredPack) tileCtx.imageSmoothingQuality='high';
    const out = sheet.getContext('2d',{alpha:false})!;
    out.font = 'bold 15px sans-serif';
    // Mirror native Pose/Snapshot. An isolated wink must not change the mouth.
    const neutral = project.defaultParams ?? expressions.neutral;
    const poses: [string,HeadRigParamState][] = [
      ['正脸',neutral],['左转 35°',{...neutral,angleX:-1}],['右转 35°',{...neutral,angleX:1}],
      ['仰头 30°',{...neutral,angleY:1}],['低头 30°',{...neutral,angleY:-1}],
      ['左 Wink',{...neutral,eyeLOpen:0}],['右 Wink',{...neutral,eyeROpen:0}],
      ['弯月笑',{...neutral,eyeLSmile:1,eyeRSmile:1,eyeLOpen:.09,eyeROpen:.09,browLAngle:.35,browRAngle:.35,mouthForm:1,mouthOpen:.6,mouthSkew:0}],
      ['惊讶 O',{...neutral,mouthForm:-.78,mouthOpen:1,mouthSkew:0,eyeLOpen:1,eyeROpen:1,browLY:.8,browRY:.8}],
      ['虎牙笑',{...neutral,mouthForm:1,mouthOpen:1,mouthSkew:0,eyeLSmile:.4,eyeRSmile:.4}],
      ['歪嘴笑',{...neutral,mouthForm:.35,mouthOpen:.18,mouthSkew:1,browLY:.65,browRAngle:-.52,eyeROpen:.46}],
      ['歪头 22° · 急停回摆',{...neutral,angleZ:1}],
    ];
    const saved = pose, snapshot = motion, stop = makeSolver(project.pendulum);
    const width = active.width, height = active.height, size = Math.min(width,height);
    const direct = !project.layeredPack || !!project.layeredPack.parts.background;
    try {
      auditCrop=!!project.layeredPack?.parts.background;
      if (direct) { active.width=398; active.height=272; }
      poses.forEach(([title,p],i) => {
        stop.reset(i===11 ? {...p,angleX:-.5,angleZ:-.45} : p);
        let frame = stop.getState();
        if (i===11) for (let j=0;j<6;j++) frame = stop.step(1/60,p);
        renderFrame(p,frame);
        const x = i%4*400,y = Math.floor(i/4)*300;
        out.fillStyle = '#ffffff'; out.fillRect(x,y,400,300);
        if (direct) out.drawImage(active,x+1,y+27);
        else {
          out.fillStyle = project.backgroundHex; out.fillRect(x+1,y+27,398,272);
          tileCtx.drawImage(active,(width-size)/2,(height-size)/2,size,size,0,0,272,272);
          out.putImageData(tileCtx.getImageData(0,0,272,272),x+64,y+27);
        }
        out.fillStyle = '#192039'; out.fillRect(x+1,y+1,398,26);
        out.fillStyle = '#FFFFFF'; out.fillText(String(i+1).padStart(2,'0')+'     '+title,x+14,y+18);
        out.fillRect(x,y,1,300);
      });
    } finally {
      auditCrop=false;
      if (direct) { active.width=width; active.height=height; }
      renderFrame(saved,snapshot);
    }
    return sheet.toDataURL('image/png');
  }
  function dispose() {
    if (disposed) return;
    disposed = true; free(); images.clear(); canvas.removeEventListener('webglcontextlost',lost);
    if (active !== canvas) { active.remove(); canvas.style.display = display; }
  }
  try { setProject(initial); } catch (e) { dispose(); throw e; }
  return {
    get canvas() { return active; },get ready() { return ready; },get telemetry() { return getTelemetry(); },
    setProject, getProject:() => structuredClone(project), getTelemetry, stepPhysics, resetPhysics:() => solver.reset(),
    inspectApertures(params:HeadRigParamState) {
      check();
      if (!loaded || !gpu) throw Error('WEBGL_STAGE_NOT_READY');
      return gpu.inspect(evaluate({...project,width:active.width,height:active.height},params,undefined,measurements),params.angleZ*22*Math.PI/180,
        Math.min(active.width,active.height)/720);
    },
    renderFrame, renderAuditSheetDataUri, capturePngDataUri:() => active.toDataURL('image/png'), dispose,
  };
}

export function mountHeadRigStage(canvas: HTMLCanvasElement, project: HeadRigProjectV1, opts: HeadRigStageOptions = {}) {
  assertHeadRigProject(project);
  return createHeadRigStage(canvas,project,opts,evaluateHeadRigGeometry,createHeadRigPendulumSolver,
    HEADRIG_EXPRESSION_PRESETS,assertHeadRigProject);
}
export type HeadRigStage = ReturnType<typeof mountHeadRigStage>;
