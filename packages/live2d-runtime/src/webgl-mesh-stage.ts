import { cherryKissParts, createCherryKissRig, evaluateLive2DState, renderLive2DLayerSvg,
  type Live2DParamState, type RigDocument } from '@kaiwu/graphic-engine/editorial-motion';
import { buildGridMesh, deformMeshVertices, type Live2DTexturedMeshLayer as Layer,
  type Live2DPartRole, type Live2DWebGLStageTelemetry } from './mesh-deform.js';
import { rigMeshPart } from './psd-importer.js';

type StageDocument = Pick<RigDocument,'width'|'height'|'assets'|'live2d'> & Partial<Pick<RigDocument,'layers'>>;
export interface WebGLStageOptions {
  forceCanvas2D?: boolean;
  onBackendChange?: (backend: Live2DWebGLStageTelemetry['backend'], canvas: HTMLCanvasElement, reason?: string) => void;
}

/** Expand the editable group transforms into the manifest's registered crops.
 * The two expression patches sample the same face UVs as the skin underneath. */
export function buildCherryKissMeshLayers(doc: StageDocument): Layer[] {
  const layers: Layer[] = [];
  const byPart = (part: string) => cherryKissParts.find(p => p.id === part)!;
  const face = byPart('face_base').bounds;
  const full = { x: 0, y: 0, width: 1, height: 1 };
  const mask = (x: number, y: number, w: number, h: number) => ({
    cx: (x/960-face.x)/face.width, cy: (y/536-face.y)/face.height,
    rx: w/960/face.width, ry: h/536/face.height, feather: .16,
  });
  for (const node of doc.layers ?? []) {
    const part = String(node.props.live2dPart), t = node.transform;
    const width = t.width*t.scaleX, height = t.height*t.scaleY;
    const place = (b: Layer['bounds']) => ({ x: t.x+(b.x-.5)*width, y: t.y+(b.y-.5)*height,
      width: b.width*width, height: b.height*height });
    function add(role: Live2DPartRole, asset: string, box = full) {
      const layer = rigMeshPart(role, asset, place(box), layers.length);
      layer.id = node.id + '-' + role;
      layer.name = cherryKissParts.find(p => p.role === role)?.name ?? node.id;
      layer.visible = node.visible;
      layer.opacity = node.opacity;
      layer.canvasAspect = doc.width/doc.height;
      if (node.blendMode === 'multiply' || node.blendMode === 'screen') layer.blendMode = node.blendMode;
      if (node.parallaxDepth !== undefined) layer.parallaxDepth = node.parallaxDepth;
      if (['hair-pendulum','eye-morph','mouth-morph','head-25d'].includes(layer.deformPreset))
        layer.headBounds = place(face);
      layers.push(layer);
      return layer;
    }
    const key = node.props.assetKey;
    if (typeof key === 'string' && key !== 'ck_'+part) add('accessory', key);
    else if (part === 'portrait') {
      add('hair_back','hair_back',byPart('hair_back').bounds);
      add('body_torso','body_torso',byPart('body_torso').bounds);
      add('face_base','face_base',face);
    } else if (part === 'eyes' || part === 'smile') {
      const eyes = part === 'eyes';
      const l = add(eyes ? 'eyes_state_a' : 'mouth_closed','duality-sweet',face);
      l.secondaryAssetKey = eyes ? 'duality-obsess' : 'duality-fang';
      l.sourceBounds = face;
      l.softMasks = eyes ? [mask(431,204,35,24),mask(525,200,35,24)] : [mask(483,260,30,17)];
    } else if (part === 'locks') add('hair_front','hair_front',byPart('hair_front').bounds);
    else if (part === 'gesture') add('hands_gesture','hands_gesture',byPart('hands_gesture').bounds);
    else if (part === 'jelly') add('fx_hearts_front','ck_jelly',{ x: .451, y: .637, width: .104, height: .186 });
    else if (['amber','kana','title','confetti'].includes(part))
      add(part === 'amber' ? 'bg_backdrop' : part === 'confetti' ? 'fx_hearts_back' : 'accessory', 'ck_'+part);
  }
  return layers;
}

function prepare(doc: StageDocument, layers: Layer[]) {
  const rig = doc.live2d ?? createCherryKissRig();
  if (rig.mode !== 'procedural-layered') throw Error('USE_AUTHORIZED_CUBISM_PREVIEW');
  const assets: Record<string,string> = Object.create(null);
  const keys = new Set(layers.flatMap(l => [l.assetKey, l.secondaryAssetKey]));
  for (const key of keys) {
    if (!key) continue;
    const node = doc.layers?.find(n => 'ck_' + n.props.live2dPart === key);
    if (node && ['ck_amber','ck_kana','ck_title','ck_confetti','ck_jelly'].includes(key)) {
      const w = Math.ceil(doc.width*node.transform.width), h = Math.ceil(doc.height*node.transform.height);
      const body = renderLive2DLayerSvg(node,w,h);
      assets[key] = 'data:image/svg+xml,' + encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`);
    } else {
      const uri = doc.assets?.[key];
      if (!uri || !/^data:image\/(?:png|webp|jpe?g|gif);base64,[a-z0-9+/]+=*$/i.test(uri))
        throw Error('INVALID_LIVE2D_ASSET ' + key);
      assets[key] = uri;
    }
  }
  return { width: doc.width, height: doc.height, rig, assets };
}

// These functions are passed explicitly to the offline player so bundlers may rename them.
function createStage(canvas: HTMLCanvasElement, model: ReturnType<typeof prepare>, initial: Layer[],
  opts: WebGLStageOptions, grid: typeof buildGridMesh, deform: typeof deformMeshVertices,
  evaluate: typeof evaluateLive2DState, refresh?: (layers: Layer[]) => Record<string,string>) {
  const vertex = `#version 300 es
  layout(location=0) in vec2 position;
  layout(location=1) in vec2 uv;
  out vec2 vUV;
  void main(){vUV=uv; gl_Position=vec4(position*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);}`;
  const fragment = `#version 300 es
  precision highp float;
  in vec2 vUV;
  out vec4 pixel;
  uniform sampler2D uTex, uTexSecondary;
  uniform vec4 uMasks[2], uCrop;
  uniform vec2 uFeather, uMorph, uLight;
  uniform int uMaskCount, uFx, uBlend;
  uniform float uOpacity;
  float ellipse(vec2 p, vec2 r) { return exp(-dot(p/r,p/r)); }
  vec4 jelly(vec2 uv) {
    vec2 p = (uv-.5)*vec2(3.25,-3.25)/(1.+.17*uLight.x);
    p.y += .1;
    float a = dot(p,p)-.68;
    float f = a*a*a-p.x*p.x*p.y*p.y*p.y;
    float d = f/(.22+3.*a*a+dot(p,p));
    float edge = 1.-smoothstep(-.008,.008,d);
    float rim = exp(-abs(d)*35.);
    float gloss = ellipse(p-vec2(-.37,.56),vec2(.25,.135)) +
      ellipse(p-vec2(.42,.59),vec2(.11,.09)) + .5*ellipse(p+vec2(0.,.42),vec2(.4,.29));
    vec3 col = mix(vec3(.88,.025,.19),vec3(1.,.48,.53),clamp(.6+p.y*.6,0.,1.));
    col += vec3(1.,.88,.7)*(gloss+.7*rim);
    float halo = exp(-max(0.,d)*9.)*(.32+.47*uLight.x);
    return vec4(mix(vec3(1.,.27,.14),col,edge),max(.96*edge,halo));
  }
  void main(){
    vec2 uv=uCrop.xy+vUV*uCrop.zw;
    vec4 col=texture(uTex,uv);
    if(uFx==1) col=jelly(vUV);
    if(uMaskCount>0){
      float m=0., fade=0.;
      vec2 alt=uv;
      for(int i=0;i<2;i++){
        if(i>=uMaskCount) break;
        vec4 mask=uMasks[i];
        vec2 p=(vUV-mask.xy)/mask.zw;
        float dist=length(p), feather=uFeather[i];
        float w=1.-smoothstep(1.-feather,1.+feather,dist);
        float amount=uMorph[i];
        if(uFx==2 && w>0.) {
          // Crisp eyelid sweep without squashing the eyeball/iris vertically.
          float openAmt=smoothstep(.06,.94,amount);
          amount=smoothstep(p.y-.14,p.y+.14,mix(-1.18,1.18,openAmt));
        } else if(uFx==3 && w>0.) {
          // Clean expression blend without pulling chin/lip skin pixels.
          amount=smoothstep(.18,.82,amount);
        }
        m=max(m,w); fade=max(fade,w*amount);
      }
      if(fade>0.) col=mix(col,texture(uTexSecondary,alt),fade);
      if(uFx>=2) col.a*=m;
      if(uFx==2){
        vec2 p=(vUV-vec2(.26,.745))*vec2(1.,1.14);
        float shine=ellipse(p,vec2(.012,.018))*uLight.y;
        col=mix(col,vec4(1.,.98,.92,1.),shine);
      }
    }
    col.a*=uOpacity;
    if(uBlend==1) col.rgb*=col.a;
    pixel=col;
  }`;
  type Source = HTMLImageElement | HTMLCanvasElement;
  const sources = new Map<string,Source>();
  const textures = new Map<string,WebGLTexture>();
  const buffers = new Set<WebGLBuffer>();
  let gl: WebGL2RenderingContext | null = null;
  let program: WebGLProgram | null = null;
  let active = canvas, reason: string | undefined;
  let ctx: CanvasRenderingContext2D | null = null;
  let disposed = false;
  const uniforms = new Map<string,WebGLUniformLocation | null>();
  function uniform(key: string) {
    if (!uniforms.has(key)) uniforms.set(key,gl!.getUniformLocation(program!,key));
    return uniforms.get(key)!;
  }
  function initGPU(g: WebGL2RenderingContext) {
    program = g.createProgram()!;
    for (const [kind, code] of [[g.VERTEX_SHADER,vertex],[g.FRAGMENT_SHADER,fragment]] as const) {
      const shader = g.createShader(kind)!;
      g.shaderSource(shader,code);
      g.compileShader(shader);
      if (!g.getShaderParameter(shader,g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(shader) || 'shader');
      g.attachShader(program,shader);
      g.deleteShader(shader);
    }
    g.linkProgram(program);
    if (!g.getProgramParameter(program,g.LINK_STATUS)) throw Error(g.getProgramInfoLog(program) || 'link');
    g.useProgram(program);
    g.disable(g.DEPTH_TEST);
    g.enable(g.BLEND);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    g.uniform1i(uniform('uTex'),0);
    g.uniform1i(uniform('uTexSecondary'),1);
  }
  function release() {
    if (gl) {
      for (const t of textures.values()) gl.deleteTexture(t);
      for (const b of buffers) gl.deleteBuffer(b);
      if (program) gl.deleteProgram(program);
    }
    textures.clear(); buffers.clear(); uniforms.clear(); program = null;
  }
  function texture(g: WebGL2RenderingContext, key: string, unit: number) {
    g.activeTexture(g.TEXTURE0+unit);
    const existing = textures.get(key);
    if (existing) { g.bindTexture(g.TEXTURE_2D,existing); return; }
    const t = g.createTexture()!;
    g.bindTexture(g.TEXTURE_2D,t);
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
    g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,sources.get(key)!);
    textures.set(key,t);
  }
  function batch(l: Layer) {
    const mesh = grid(gl ? l.gridCols : 8,gl ? l.gridRows : 8);
    const buffer = () => {
      if (!gl) return null;
      const b = gl.createBuffer()!;
      buffers.add(b);
      return b;
    };
    const pos = buffer(), uv = buffer(), index = buffer();
    if (gl) {
      gl.bindBuffer(gl.ARRAY_BUFFER,uv);
      gl.bufferData(gl.ARRAY_BUFFER,mesh.baseUv,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
    }
    return { l, mesh, pos, uv, index, xy: new Float32Array(mesh.baseUv.length) };
  }
  type Batch = ReturnType<typeof batch>;
  let batches: Batch[] = [], current = initial;
  function rebuild() {
    if (gl) for (const b of buffers) gl.deleteBuffer(b);
    buffers.clear();
    batches = [...current].sort((a,b) => a.zIndex-b.zIndex).map(batch);
  }
  const morph = (l: Layer, s: Live2DParamState) => l.deformPreset === 'mouth-morph'
    ? [s.ParamMouthOpenY,s.ParamMouthOpenY] as const : [s.ParamEyeLOpen,s.ParamEyeROpen] as const;
  const full = { x: 0, y: 0, width: 1, height: 1 };
  function drawGPU(g: WebGL2RenderingContext, b: Batch, state: Live2DParamState) {
    const { l, xy, mesh } = b, crop = l.sourceBounds || full;
    const masks = l.secondaryAssetKey ? l.softMasks?.slice(0,2) ?? [] : [];
    texture(g,l.assetKey,0);
    texture(g,l.secondaryAssetKey || l.assetKey,1);
    g.uniform4f(uniform('uCrop'),crop.x,crop.y,crop.width,crop.height);
    g.uniform1f(uniform('uOpacity'),l.opacity);
    g.uniform1i(uniform('uMaskCount'),masks.length);
    for (const [i,m] of masks.entries()) g.uniform4f(uniform('uMasks['+i+']'),m.cx,m.cy,m.rx,m.ry);
    g.uniform2f(uniform('uFeather'),masks[0]?.feather ?? .2,masks[1]?.feather ?? .2);
    g.uniform2f(uniform('uMorph'),...morph(l,state));
    g.uniform2f(uniform('uLight'),state.ParamHeartGlow,state.ParamTearShimmer);
    g.uniform1i(uniform('uFx'),l.role === 'fx_hearts_front' && l.assetKey === 'ck_jelly' ? 1
      : l.sourceBounds ? l.deformPreset === 'eye-morph' ? 2 : 3 : 0);
    g.uniform1i(uniform('uBlend'),l.blendMode === 'screen' || l.blendMode === 'multiply' ? 1 : 0);
    const dst = g.ONE_MINUS_SRC_ALPHA;
    if (l.blendMode === 'multiply') g.blendFuncSeparate(g.DST_COLOR,dst,g.ONE,dst);
    else if (l.blendMode === 'screen') g.blendFuncSeparate(g.ONE,g.ONE_MINUS_SRC_COLOR,g.ONE,dst);
    else if (l.blendMode === 'add') g.blendFuncSeparate(g.SRC_ALPHA,g.ONE,g.ONE,dst);
    else g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA);
    g.bindBuffer(g.ARRAY_BUFFER,b.pos);
    g.bufferData(g.ARRAY_BUFFER,xy,g.DYNAMIC_DRAW);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);
    g.bindBuffer(g.ARRAY_BUFFER,b.uv);
    g.enableVertexAttribArray(1);
    g.vertexAttribPointer(1,2,g.FLOAT,false,0,0);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,b.index);
    g.drawElements(g.TRIANGLES,mesh.indices.length,g.UNSIGNED_SHORT,0);
  }
  function scratch(w: number, h: number) {
    const surface = canvas.ownerDocument.createElement('canvas');
    surface.width = w; surface.height = h;
    return surface.getContext('2d')!;
  }
  // Flood only border-connected pixels near the median corner colour. Preserve
  // existing transparency and avoid punching holes in detailed backgrounds.
  function matte(image: HTMLImageElement): Source {
    const w = image.naturalWidth, h = image.naturalHeight;
    if (!w || !h || w*h > 24000000) throw Error('INVALID_IMAGE_SIZE');
    const c = scratch(w,h);
    c.drawImage(image,0,0);
    const pixels = c.getImageData(0,0,w,h), data = pixels.data;
    const corners = [0,w-1,w*(h-1),w*h-1];
    if (corners.filter(i => data[4*i+3]! < 16).length >= 2) return image;
    const [r,g,b] = [0,1,2].map(k => corners.map(i => data[4*i+k]!).sort((a,b)=>a-b)[1]!) as [number,number,number];
    const queue = new Uint32Array(w*h), visited = new Uint8Array(w*h);
    let end = 0;
    function visit(i: number) {
      if (visited[i]) return;
      visited[i] = 1;
      const p = i*4;
      const dist = Math.max(Math.abs(data[p]!-r),Math.abs(data[p+1]!-g),Math.abs(data[p+2]!-b));
      if (dist > 42) return;
      data[p+3] = data[p+3]! * Math.max(0,(dist-23)/19);
      queue[end++] = i;
    }
    for (let x=0; x<w; x++) { visit(x); visit(w*(h-1)+x); }
    for (let y=0; y<h; y++) { visit(w*y); visit(w*y+w-1); }
    for (let i=0; i<end; i++) {
      const p = queue[i]!;
      if (p%w) visit(p-1);
      if (p%w<w-1) visit(p+1);
      if (p>=w) visit(p-w);
      if (p<w*(h-1)) visit(p+w);
    }
    if (end > .95*w*h || end < .005*w*h) return image;
    c.putImageData(pixels,0,0);
    return c.canvas;
  }
  let patch: CanvasRenderingContext2D | undefined, mask: CanvasRenderingContext2D | undefined;
  function expression(l: Layer, image: Source, state: Live2DParamState) {
    if (!l.softMasks?.length || !l.secondaryAssetKey) return image;
    const crop = l.sourceBounds || full;
    const w = Math.round(crop.width*image.width), h = Math.round(crop.height*image.height);
    if (!patch || patch.canvas.width !== w || patch.canvas.height !== h) {
      patch = scratch(w,h); mask = scratch(w,h);
    }
    const a = patch, m = mask!, amounts = morph(l,state);
    const paint = (target: CanvasRenderingContext2D, src: Source) =>
      target.drawImage(src,crop.x*src.width,crop.y*src.height,crop.width*src.width,crop.height*src.height,0,0,w,h);
    function field(weighted: boolean) {
      m.clearRect(0,0,w,h);
      for (const [i,region] of l.softMasks!.slice(0,2).entries()) {
        m.save(); m.translate(w*region.cx,h*region.cy); m.scale(w*region.rx,h*region.ry);
        const gradient = m.createRadialGradient(0,0,1-region.feather,0,0,1+region.feather);
        gradient.addColorStop(0,'white'); gradient.addColorStop(1,'rgba(255,255,255,0)');
        m.fillStyle = gradient;
        const level = l.sourceBounds ? Math.min(1, Math.max(0,(amounts[i]!-.06)/.16)) : amounts[i]!;
        m.globalAlpha = weighted ? level : 1;
        m.fillRect(-2,-2,4,4); m.restore();
      }
    }
    field(true);
    a.clearRect(0,0,w,h);
    if (l.sourceBounds) {
      a.save();
      const open = amounts[0], y = h*l.softMasks[0]!.cy;
      a.translate(0,y);
      a.scale(1,.13+.87*open);
      a.translate(0,-y);
      paint(a,sources.get(l.secondaryAssetKey)!);
      a.restore();
    } else paint(a,sources.get(l.secondaryAssetKey)!);
    a.globalCompositeOperation = 'destination-in'; a.drawImage(m.canvas,0,0);
    a.globalCompositeOperation = 'destination-over'; paint(a,image);
    if (l.sourceBounds) {
      field(false);
      a.globalCompositeOperation = 'destination-in'; a.drawImage(m.canvas,0,0);
    }
    a.globalCompositeOperation = 'source-over';
    return a.canvas;
  }
  function drawCPU(c: CanvasRenderingContext2D, b: Batch, state: Live2DParamState) {
    const { l, mesh: { indices, baseUv }, xy } = b;
    const img = expression(l,sources.get(l.assetKey)!,state);
    const w = active.width, h = active.height;
    c.save();
    c.globalAlpha = l.opacity;
    c.globalCompositeOperation = l.blendMode === 'normal' ? 'source-over' : l.blendMode === 'add' ? 'lighter' : l.blendMode;
    if (l.deformPreset === 'static' && !l.singleImageZone) {
      if (l.assetKey === 'ck_jelly') {
        const k = .88+.24*state.ParamHeartGlow;
        c.translate(w*(xy[0]!+.5*l.bounds.width),h*(xy[1]!+.5*l.bounds.height));
        c.scale(k,k);
        c.drawImage(img,-w*.504,-h*.731,w,h);
      } else c.drawImage(img,xy[0]!*w,xy[1]!*h,w*l.bounds.width,h*l.bounds.height);
    } else for (let i=0; i<indices.length; i+=3) {
      // Both grid triangles are right angled in texture space. Choose the
      // right-angle vertex as origin, then solve the two affine basis vectors.
      const first = i%6 === 0;
      const a = 2*indices[i+(first?0:2)]!, u = 2*indices[i+(first?1:0)]!, v = 2*indices[i+(first?2:1)]!;
      const x = xy[a]!*w, y = xy[a+1]!*h;
      const xx = xy[u]!*w, yx = xy[u+1]!*h, xv = xy[v]!*w, yv = xy[v+1]!*h;
      const du = baseUv[u]!-baseUv[a]!, dv = baseUv[v+1]!-baseUv[a+1]!;
      const cx = (x+xx+xv)/3, cy = (y+yx+yv)/3;
      c.save(); c.beginPath();
      for (const [px,py] of [[x,y],[xx,yx],[xv,yv]] as const) {
        const scale = 1+.9/Math.max(1,Math.hypot(px-cx,py-cy));
        c.lineTo(cx+(px-cx)*scale,cy+(py-cy)*scale);
      }
      c.closePath(); c.clip();
      c.transform((xx-x)/du,(yx-y)/du,(xv-x)/dv,(yv-y)/dv,x,y);
      c.drawImage(img,-baseUv[a]!,-baseUv[a+1]!,1,1);
      c.restore();
    }
    c.restore();
  }
  function combineZones(zones: Batch[]) {
    const base = zones[0]!;
    const uv = base.mesh.baseUv;
    for (let i=0; i<uv.length; i+=2) {
      const u = uv[i]!, v = uv[i+1]!;
      const clamp = (x: number) => Math.min(1,Math.max(0,x));
      const body = clamp((v-.48)*4);
      const hair = clamp((Math.abs(u-.5)-.105)*7)*clamp((v-.1)*4)*(1-body);
      let x=0, y=0, weight=0;
      for (const b of zones) {
        const k = b.l.singleImageZone === 'body' ? body : b.l.singleImageZone === 'hair' ? hair : 1-body-hair;
        x += b.xy[i]!*k; y += b.xy[i+1]!*k; weight += k;
      }
      if (weight) { base.xy[i] = x/weight; base.xy[i+1] = y/weight; }
    }
  }
  let last: [number,{x:number;y:number},Partial<Live2DParamState>] = [0,{x:0,y:0},{}];
  function renderFrame(timeSec: number, pointer = { x: 0, y: 0 },
    overrides: Partial<Live2DParamState> = {}): Live2DWebGLStageTelemetry {
    if (disposed) throw Error('STAGE_DISPOSED');
    last = [timeSec,pointer,overrides];
    const start = performance.now(), state = evaluate(model.rig,timeSec,pointer,overrides);
    if (gl?.isContextLost()) fallback('webglcontextlost');
    if (gl) {
      gl.viewport(0,0,active.width,active.height);
      gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT);
    } else ctx!.clearRect(0,0,active.width,active.height);
    const visible = batches.filter(({l}) => l.visible && l.opacity>0 && sources.has(l.assetKey)
      && (!l.secondaryAssetKey || sources.has(l.secondaryAssetKey)));
    for (const b of visible) deform(b.mesh,b.l,state,timeSec,b.xy);
    const zones = visible.filter(b=>b.l.singleImageZone);
    if (zones.length) combineZones(zones);
    let meshTriangleCount = 0, activeLayerCount = 0;
    for (const b of visible) {
      if (b.l.singleImageZone && b !== zones[0]) continue;
      if (gl) drawGPU(gl,b,state);
      else drawCPU(ctx!,b,state);
      meshTriangleCount += !gl && b.l.deformPreset === 'static' && !b.l.singleImageZone ? 0 : b.mesh.indices.length/3;
      activeLayerCount++;
    }
    return { backend: gl ? 'webgl2' : 'canvas2d-fallback', meshTriangleCount, activeLayerCount,
      lastFrameMs: performance.now()-start, ...(reason ? { fallbackReason: reason } : {}) };
  }
  const originalDisplay = canvas.style?.display;
  function fallback(why: string) {
    if (ctx || disposed) return;
    reason = why;
    if (gl) {
      // Browsers permanently bind a context type to a canvas. Keep the original
      // node for its owner and expose the replacement for captureStream().
      active = canvas.cloneNode(false) as HTMLCanvasElement;
      active.removeAttribute('id');
      canvas.after(active);
      canvas.style.display = 'none';
      release(); gl = null;
    }
    ctx = active.getContext('2d');
    if (!ctx) throw Error('CANVAS2D_UNAVAILABLE');
    rebuild();
    opts.onBackendChange?.('canvas2d-fallback',active,why);
  }
  function lost(e: Event) {
    e.preventDefault();
    if (!disposed && !ctx) { fallback('webglcontextlost'); renderFrame(...last); }
  }
  function resize(w: number, h: number) {
    if (!Number.isFinite(w+h) || w<1 || h<1) throw Error('INVALID_STAGE_SIZE');
    canvas.width = w;
    canvas.height = h;
    if (active !== canvas) { active.width = w; active.height = h; }
  }
  resize(model.width, model.height);
  try {
    if (!opts.forceCanvas2D)
      gl = canvas.getContext('webgl2',{ alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (gl) { initGPU(gl); rebuild(); }
  } catch (err) { fallback(String(err)); }
  if (!gl && !ctx) fallback(opts.forceCanvas2D ? 'forced-canvas2d' : 'webgl2-unavailable');
  if (gl) opts.onBackendChange?.('webgl2',canvas);
  canvas.addEventListener('webglcontextlost',lost);
  const pending = new Map<string,Promise<void>>();
  function load(assets: Record<string,string>) {
    const jobs = Object.entries(assets).map(([key,src]) => {
      if (pending.has(key) && src === model.assets[key]) return pending.get(key)!;
      model.assets[key] = src;
      const img = new Image();
      img.src = src;
      const job = img.decode().then(() => {
        if (disposed || pending.get(key) !== job) return;
        const t = textures.get(key);
        if (t) { gl?.deleteTexture(t); textures.delete(key); }
        sources.set(key,current.some(l => l.assetKey === key && l.singleImageZone) ? matte(img) : img);
      });
      pending.set(key,job);
      return job;
    });
    return Promise.all(jobs).then(() => { if (!disposed) renderFrame(...last); });
  }
  let ready = load(model.assets);
  return {
    get ready() { return ready; }, renderFrame, resize, get canvas() { return active; },
    setLayers(layers: Layer[]) {
      if (disposed) throw Error('STAGE_DISPOSED');
      const assets = refresh?.(layers);
      current = layers;
      rebuild();
      if (assets) ready = load(assets);
      return ready;
    },
    capturePngDataUri() { return active.toDataURL('image/png'); },
    dispose() {
      disposed = true;
      canvas.removeEventListener('webglcontextlost',lost);
      release(); sources.clear(); pending.clear(); batches = [];
      if (active !== canvas) { active.remove(); canvas.style.display = originalDisplay; }
    },
  };
}

export function mountWebGLLive2DStage(canvas: HTMLCanvasElement, doc: StageDocument,
  layers = buildCherryKissMeshLayers(doc), opts: WebGLStageOptions = {}) {
  return createStage(canvas,prepare(doc,layers),layers,opts,buildGridMesh,deformMeshVertices,evaluateLive2DState,
    next => prepare(doc,next).assets);
}

function play(model: ReturnType<typeof prepare>, layers: Layer[], mount: typeof createStage, grid: typeof buildGridMesh,
  deform: typeof deformMeshVertices, evaluate: typeof evaluateLive2DState) {
  const anchor = document.querySelector('[data-live2d-mount]') || document.body;
  const canvas = anchor.querySelector('canvas') || anchor.appendChild(document.createElement('canvas'));
  canvas.style.cssText = 'display:block;max-width:100%;max-height:100vh;margin:auto';
  const stage = mount(canvas,model,layers,{},grid,deform,evaluate);
  const pointer = { x: 0, y: 0 };
  function move(e: PointerEvent) {
    const r = stage.canvas.getBoundingClientRect();
    pointer.x = 2*(e.clientX-r.left)/r.width-1;
    pointer.y = 2*(e.clientY-r.top)/r.height-1;
  }
  anchor.addEventListener('pointermove',move as EventListener);
  anchor.addEventListener('pointerleave',() => { pointer.x = pointer.y = 0; });
  stage.ready.then(() => {
    const start = performance.now();
    function tick(now: number) {
      if (!stage.canvas.isConnected) {
        anchor.removeEventListener('pointermove',move as EventListener);
        stage.dispose(); return;
      }
      const info = stage.renderFrame((now-start)/1000,pointer);
      stage.canvas.dataset.backend = info.backend;
      stage.canvas.dataset.triangles = String(info.meshTriangleCount);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
}

export function buildWebGLLive2DRuntimeScript(doc: StageDocument, layers = buildCherryKissMeshLayers(doc)) {
  const literal = (value: unknown) => JSON.stringify(value).replace(/</g,'\\u003c')
    .replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  const functions = [createStage,buildGridMesh,deformMeshVertices,evaluateLive2DState].map(f=>f.toString()).join(',');
  return '<script>(function(){var __name=function(f){return f};function boot(){(' + play.toString() + ')(' +
    literal(prepare(doc,layers)) + ',' + literal(layers) + ',' + functions + ')}' +
    'if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot()})();</script>';
}
