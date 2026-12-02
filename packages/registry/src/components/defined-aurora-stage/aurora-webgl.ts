import { getSharedWebGLManager, type CustomStageBinding } from '../../shared/webgl-singleton.js';
import { clamp } from '../../shared/hooks.js';
import { spectrumFor, type AuroraPalette } from './aurora-theme.js';

export interface AuroraFieldSettings {
  palette: AuroraPalette;
  light: boolean;
  reducedMotion: boolean;
  lowGpu: boolean;
  viscosity: number;
  dotPitch: number;
  spectrum: number;
}


const VERTEX = `#version 300 es
layout(location = 0) in vec2 position;
void main() { gl_Position = vec4(position, 0., 1.); }`;

const FRAGMENT = `#version 300 es
precision highp float;
out vec4 pixel;
uniform vec2 uResolution, uPointer;
uniform vec4 uView, uHero, uDots, uSphere, uCompass;
uniform vec4 uTune; // viscosity, dot pitch, hue in radians, pointer force
uniform float uTime, uLight, uDissolve;
uniform vec3 uInks[5];
const float PI = 3.14159265;

vec2 turn(vec2 p, float angle) {
  float c = cos(angle), s = sin(angle);
  return mat2(c,s,-s,c)*p;
}
float hash21(vec2 p) {
  vec3 h = fract(p.xyx * vec3(.1031,.11369,.13787));
  h += dot(h,h.yzx + 19.19);
  return fract((h.x+h.y)*h.z);
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
             mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);
}
float bell(float x) { return exp(-x*x); }
vec3 chroma(vec3 rgb) {
  vec3 axis = vec3(.57735027);
  float c = cos(uTune.z), s = sin(uTune.z);
  return clamp(rgb*c+cross(axis,rgb)*s+axis*dot(axis,rgb)*(1.-c),0.,1.);
}
vec3 bead(vec3 field, vec2 p, float radius) {
  p /= radius;
  float d = dot(p,p);
  if (d > 1.22) return field;
  float z = sqrt(max(0.,1.-d));
  vec3 normal = vec3(p,z);
  float light = max(0.,dot(normal,normalize(vec3(-.46,-.62,.77))));
  float rim = pow(1.-z,2.8);
  vec3 glass = mix(uInks[0]*.12,uInks[1],.28*light) + rim*(field*.6+uInks[2]*.21);
  glass += vec3(.86,.95,.92)*pow(light,38.)*.91;
  return mix(glass,field,smoothstep(.97,1.04,d));
}
vec3 oil(vec2 uv, float aspect) {
  float t = uTime * mix(.21,.075,uTune.x/1.8);
  vec2 stretch = vec2(aspect,1.);
  vec2 pointer = (uPointer-uHero.xy)/max(uHero.zw,vec2(1.));
  vec2 delta = (uv-pointer)*stretch;
  vec2 flow = pointer+turn(delta,uTune.w*.9*exp(-dot(delta,delta)*8.))/stretch;
  vec2 p = flow*vec2(3.85,3.10)+vec2(-.46,.37);
  p += .12*vec2(sin(t*.6+flow.y*7.),cos(flow.x*9.+t*.43));
  float q = .68*noise2(p)+.32*noise2(turn(p,1.2)*2.3);
  float r = noise2(p+vec2(2.7*q,-2.0*q+t*.07));
  float f = noise2(p+vec2(r,q)*2.8);
  float fold = 4.1*f+1.52*r+2.5*flow.y-.95*flow.x;
  float sheet = .5+.5*sin(fold*7.0);
  float pleat = .5+.5*sin(fold*15.4+q*2.);
  vec3 col = mix(uInks[0]*.52,uInks[1],.12+.88*sheet);
  float stream = bell((flow.y-.43+.33*flow.x+.13*sin(flow.x*8.+2.4*q))/.095);
  col = mix(col,uInks[2],stream*(.6+.4*sheet));
  float basin = 1.-smoothstep(.32,1.12,length((flow-vec2(.21,.77))/vec2(.34,.43))+.65*(r-.5));
  col = mix(col,mix(uInks[2]*.35,uInks[3],.36+.64*pleat),basin*(.47+.53*sheet));
  float bloom = 1.-smoothstep(.12,1.,length((flow-vec2(.33,.075))/vec2(.30,.33))+.6*(q-.5));
  col = mix(col,mix(uInks[4]*.48,uInks[4],pleat),bloom);
  col *= .6+.36*sheet+.14*pleat;
  col += pow(pleat,12.)*(.05+.28*sheet)*mix(uInks[2],uInks[3],basin);
  col += .036*pow(.5+.5*sin(fold*64.+r*3.),7.);
  col += (hash21(floor(gl_FragCoord.xy))-.5)*.038;
  col = bead(col,(uv-vec2(.171+.009*sin(t),.551))*stretch,.067);
  col = bead(col,(uv-vec2(.322,.328+.008*cos(t)))*stretch,.044);
  col = bead(col,(uv-vec2(.413,.323))*stretch,.015);
  return chroma(col);
}
float stipple(vec2 grid, float r) {
  float d = length(fract(grid)-.5);
  return (1.-smoothstep(r-.041,r+.041,d))*smoothstep(.015,.09,r);
}
vec4 halftone(vec2 uv) {
  vec2 size = uDots.zw;
  float pitch = clamp(size.x*.013,6.,12.)*uTune.y;
  vec2 grid = uv*size/pitch;
  vec2 cell = (floor(grid)+.5)*pitch/size;
  float wave = .5+.5*sin(7.*cell.x+3.*sin(5.*cell.y+.1*uTime)+3.*noise2(cell*4.));
  float erosion = smoothstep(.03,.49,abs(cell.x-.60)+.21*wave+.06*hash21(floor(grid))-.12*uDissolve);
  vec3 ink = mix(mix(uInks[1],uInks[4],cell.y),mix(uInks[2],uInks[3],cell.x),wave);
  return vec4(chroma(ink),stipple(grid,(.10+.37*wave)*erosion));
}
vec4 network(vec2 uv, bool compass) {
  vec2 grid = uv*66., cell = floor(grid);
  vec2 p = ((cell+.5)/66.-.5)*2.10;
  float r = length(p);
  if(r>1.) return vec4(0.);
  float amplitude, hue;
  if(compass) {
    vec2 ray = turn(p,uTime*.085+.12);
    float angle = atan(ray.y,ray.x);
    float sector = mod(angle+PI/8.,PI/4.)-PI/8.;
    float rim = max(bell((r-.943)*48.),.72*bell((r-.845)*56.));
    float tip = .68+.07*cos(4.*angle);
    float arms = (1.-smoothstep(.012,.075,abs(sin(sector))*r))* (1.-smoothstep(tip-.08,tip,r));
    amplitude = max(rim,arms*(.6+.35*cos(r*36.-8.*angle)));
    hue = .5+.5*sin(2.*angle+.6);
  } else {
    vec3 n = vec3(p,sqrt(max(0.,1.-r*r)));
    n.xz = turn(n.xz,uTime*.115+.45);
    n.yz = turn(n.yz,.24);
    float nerve = sin(n.x*13.+1.5*sin(n.y*6.+n.z*6.))*sin(n.y*13.4-n.z*4.+1.4*sin(n.x*8.))+.30*cos(n.z*14.2+n.y*6.)-.09;
    amplitude = max(1.-smoothstep(.075,.55,abs(nerve)),.54*smoothstep(.8,1.,r));
    hue = smoothstep(-.70,.65,p.y-.60*p.x);
  }
  vec3 ink = mix(mix(uInks[1],uInks[4],.8*hue+.12),mix(uInks[2],uInks[3],hue),hue);
  ink = mix(ink,ink*.66,uLight);
  float rad = (.10+.34*amplitude)*smoothstep(.05,.32,amplitude+.13*hash21(cell));
  return vec4(chroma(ink),stipple(grid,rad)*(.45+.55*amplitude));
}
bool covers(vec2 p, vec4 rect) {
  return all(greaterThanEqual(p,rect.xy)) && all(lessThan(p,rect.xy+rect.zw));
}
void main() {
  vec2 uv = gl_FragCoord.xy/uResolution;
  vec2 p = uView.xy+vec2(uv.x,1.-uv.y)*uView.zw;
  if(covers(p,uHero)) pixel = vec4(oil((p-uHero.xy)/uHero.zw,uHero.z/uHero.w),1.);
  else if(covers(p,uDots)) pixel = halftone((p-uDots.xy)/uDots.zw);
  else if(covers(p,uSphere)) pixel = network((p-uSphere.xy)/uSphere.zw,false);
  else if(covers(p,uCompass)) pixel = network((p-uCompass.xy)/uCompass.zw,true);
  else pixel = vec4(0.);
  pixel.rgb *= pixel.a;
}`;

const UNIFORMS = ['uView', 'uResolution', 'uHero', 'uDots', 'uSphere', 'uCompass',
  'uInks[0]', 'uTime', 'uPointer', 'uTune', 'uLight', 'uDissolve'] as const;

function makePipeline(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  const vert = gl.createShader(gl.VERTEX_SHADER);
  const frag = gl.createShader(gl.FRAGMENT_SHADER);
  const buffer = gl.createBuffer();
  const vao = gl.createVertexArray();
  function dispose() {
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.useProgram(null);
    gl.deleteVertexArray(vao);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    gl.deleteShader(vert);
    gl.deleteShader(frag);
  }
  if (!program || !vert || !frag || !buffer || !vao) { dispose(); return null; }
  gl.shaderSource(vert, VERTEX);
  gl.shaderSource(frag, FRAGMENT);
  gl.compileShader(vert);
  gl.compileShader(frag);
  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { dispose(); return null; }
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  const loc = Object.fromEntries(UNIFORMS.map(key => [key, gl.getUniformLocation(program, key)])) as
    Record<typeof UNIFORMS[number], WebGLUniformLocation | null>;
  return { program, vao, loc, dispose };
}

type Rect = [number, number, number, number];
const PORTS = ['hero', 'dots', 'sphere', 'compass'] as const;

export function mountAuroraField(id: string, root: HTMLElement, host: HTMLElement,
  getSettings: () => AuroraFieldSettings, reportFallback: (value: boolean) => void) {
  const manager = getSharedWebGLManager();
  const doc = root.ownerDocument.documentElement;
  const ports = PORTS.map(name => root.querySelector<HTMLElement>(`[data-field-window="${name}"]`)!);
  const chapters = Array.from(root.querySelectorAll<HTMLElement>('[data-scroll-chapter]'));
  const rects = ports.map((): Rect => [0,0,0,0]);
  let viewport: Rect = [0,0,1,1];
  let geometryVersion = 0;
  const visiblePorts = ports.map(() => false);
  let pipeline: ReturnType<typeof makePipeline> = null;
  let context: WebGL2RenderingContext | null = null;
  let bound = false;
  let suspended = false;
  let unavailable = false;
  let reduced = getSettings().reducedMotion;
  let fallback = true;
  let manual = false;
  let software = false;
  let cropScale = 1;
  let reflowing = false;
  let staticKey = '';
  let time = 1.35;
  let dissolve = 0;
  let pointer = [0,0] as [number,number];
  let force = 0;
  let lastPointer = 0;
  let lastPalette: AuroraPalette | undefined;
  let inks = new Float32Array(15);

  function reflect(vector: boolean) {
    if (root.dataset.gpuFallback !== String(vector) || doc.dataset.webglActiveContexts === undefined) {
      root.dataset.gpuFallback = String(vector);
      for (const port of ports) port.dataset.gpuFallback = String(vector);
      doc.dataset.webglActiveContexts = String(vector ? 0 : 1);
    }
    if (fallback !== vector) { fallback = vector; reportFallback(vector); }
  }

  function measure() {
    const viewWidth = doc.clientWidth, viewHeight = doc.clientHeight;
    viewport = [0,0,viewWidth,viewHeight];
    ports.forEach((port, i) => {
      const r = port.getBoundingClientRect();
      const prev = rects[i]!;
      const visible = r.bottom > 0 && r.top < viewHeight && r.right > 0 && r.left < viewWidth;
      if (prev[0] !== r.x || prev[1] !== r.y || prev[2] !== r.width || prev[3] !== r.height) {
        rects[i] = [r.x,r.y,r.width,r.height];
        port.setAttribute('data-3d-projected-rect', JSON.stringify({ x:r.x, y:r.y, width:r.width, height:r.height }));
        if (visible || visiblePorts[i]) geometryVersion++;
      }
      visiblePorts[i] = visible;
    });
    const hide = !visiblePorts.some(Boolean);
    if (host.hidden !== hide) host.hidden = hide;
  }

  function updateChapters() {
    const end = Math.max(1, doc.scrollHeight-innerHeight);
    const starts = chapters.map(section => clamp(section.getBoundingClientRect().top+scrollY,0,end-1));
    starts[0] = 0;
    chapters.forEach((section,i) => {
      const progress = clamp((scrollY-starts[i]!)/Math.max(1,(starts[i+1] ?? end)-starts[i]!),0,1);
      section.dataset.scrollProgress = progress.toFixed(4);
      if (section.dataset.scrollChapter === 'ch-intelligence') dissolve = progress;
    });
  }

  const binding: CustomStageBinding = {
    id, container: host, proxyEl: null, requireWebGL2: true,
    getReducedMotion: () => getSettings().reducedMotion || suspended,
    onInit(raw) {
      const gl = raw as WebGL2RenderingContext;
      pipeline?.dispose();
      context = gl;
      pipeline = makePipeline(gl);
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
      software = /swiftshader|llvmpipe|software rasterizer/i.test(String(renderer))
        && CSS.supports('object-view-box', 'inset(50% 50% 0 0)');
      cropScale = 0;
      lastPalette = undefined;
      staticKey = '';
      reflect(!pipeline);
      return Boolean(pipeline);
    },
    onRender(raw, canvas, dt) {
      if (!pipeline || suspended) return;
      measure();
      const s = getSettings();
      const key = [geometryVersion, canvas.width, canvas.height, s.palette, s.light, s.viscosity, s.dotPitch, s.spectrum, dissolve].join(',');
      if (s.reducedMotion && key === staticKey) return;
      staticKey = s.reducedMotion ? key : '';
      const gl = raw as WebGL2RenderingContext;
      const { program, loc, vao } = pipeline;
      if (lastPalette !== s.palette) {
        inks = new Float32Array(spectrumFor(s.palette).inks.flatMap(hex => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)/255)));
        lastPalette = s.palette;
      }
      if (!s.reducedMotion) time += dt;
      force = s.reducedMotion ? 0 : Math.max(0,force-dt*1.6);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.SCISSOR_TEST);
      // A software rasterizer shades a smaller optical plate; the compositor enlarges it
      // in the same canvas. Typography and the fine point exhibits retain their full resolution.
      const scale = software && visiblePorts[0] ? (reflowing ? .25 : .5) : 1;
      if (scale !== cropScale) {
        const inset = (1-scale)*100 + '%';
        canvas.style.setProperty('object-view-box', scale === 1 ? 'none' : `inset(${inset} ${inset} 0 0)`);
        cropScale = scale;
      }
      const width = Math.max(1,Math.round(canvas.width*scale));
      const height = Math.max(1,Math.round(canvas.height*scale));
      gl.viewport(0,0,width,height);
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform4fv(loc.uView,viewport);
      gl.uniform2f(loc.uResolution,width,height);
      gl.uniform4fv(loc.uHero,rects[0]!);
      gl.uniform4fv(loc.uDots,rects[1]!);
      gl.uniform4fv(loc.uSphere,rects[2]!);
      gl.uniform4fv(loc.uCompass,rects[3]!);
      gl.uniform3fv(loc['uInks[0]'],inks);
      gl.uniform4f(loc.uTune,s.viscosity,s.dotPitch,s.spectrum*Math.PI/180,force);
      gl.uniform2fv(loc.uPointer,pointer);
      gl.uniform1f(loc.uLight,Number(s.light));
      gl.uniform1f(loc.uTime,s.reducedMotion ? 1.35 : time);
      gl.uniform1f(loc.uDissolve,dissolve);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    },
    onContextLost() {
      reflect(true);
      if (context?.isContextLost()) pipeline = null; // The driver invalidated all of its handles.
    },
    onDispose() {
      pipeline?.dispose();
      pipeline = null;
      reflect(true);
    },
  };

  function release() {
    const old = context;
    manager.release(id);
    // The singleton drops its last canvas. Relinquish that context immediately on repeated loss / restore.
    if (old && !manager.getActiveContextCount() && !old.isContextLost()) old.getExtension('WEBGL_lose_context')?.loseContext();
    context = null;
    bound = false;
  }

  function update() {
    const settings = getSettings();
    const shouldSuspend = manual || settings.lowGpu || doc.dataset.lowGpu === 'true';
    const motionChanged = reduced !== settings.reducedMotion;
    reduced = settings.reducedMotion;
    suspended = shouldSuspend;
    if (shouldSuspend) {
      unavailable = false;
      reflect(true);
      // Publish the ready vector surfaces in the event handler before driver teardown.
      if (bound) queueMicrotask(() => { if (suspended && bound) release(); });
    } else if (!bound && !unavailable) {
      measure();
      bound = manager.acquireCustomStage(binding);
      if (!bound) { unavailable = true; reflect(true); release(); }
    } else if (bound && (reduced || motionChanged)) {
      manager.requestSingleFrame(id);
    }
  }

  function viewportChanged() {
    measure();
    updateChapters();
    if (bound && getSettings().reducedMotion) manager.requestSingleFrame(id);
  }
  function move(event: PointerEvent) {
    if (getSettings().reducedMotion) return;
    const elapsed = Math.max(12,event.timeStamp-lastPointer);
    force = Math.min(1.35,Math.hypot(event.clientX-pointer[0],event.clientY-pointer[1])/elapsed);
    pointer = [event.clientX,event.clientY];
    lastPointer = event.timeStamp;
  }

  const size = new ResizeObserver(viewportChanged);
  ports.forEach(port => size.observe(port));
  size.observe(root);
  const policy = new MutationObserver(update);
  policy.observe(doc,{ attributes:true, attributeFilter:['data-low-gpu'] });
  window.addEventListener('scroll',viewportChanged,{ passive:true });
  window.addEventListener('resize',viewportChanged);
  window.addEventListener('pointermove',move,{ passive:true });
  viewportChanged();
  update();

  return {
    update, refresh: viewportChanged,
    setReflowing(value: boolean) { reflowing = value; },
    setVector(value: boolean) {
      manual = value;
      unavailable = false;
      if (!value && bound && manager.isContextLost()) release();
      update();
    },
    dispose() {
      size.disconnect();
      policy.disconnect();
      window.removeEventListener('scroll',viewportChanged);
      window.removeEventListener('resize',viewportChanged);
      window.removeEventListener('pointermove',move);
      if (bound) release();
    },
  };
}
