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
uniform float uTime, uLight, uDissolve, uCustomSpectrum;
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
float fbm(vec2 p) {
  mat2 octave = mat2(1.65,1.32,-1.32,1.65);
  float value = .53*noise2(p);
  p = octave*p+7.3;
  value += .26*noise2(p);
  p = octave*p+7.3;
  value += .13*noise2(p);
  return value+.065*noise2(octave*p+7.3);
}
float bell(float x) { return exp(-x*x); }
float bubble(vec2 p, vec2 center, vec2 radii) {
  vec2 d = (p-center)/radii;
  return exp(-dot(d,d));
}
vec3 chroma(vec3 rgb) {
  vec3 axis = vec3(.57735027);
  float c = cos(uTune.z), s = sin(uTune.z);
  return clamp(rgb*c+cross(axis,rgb)*s+axis*dot(axis,rgb)*(1.-c),0.,1.);
}
vec3 bead(vec3 field, vec2 p, float radius) {
  p /= radius;
  float r = length(p);
  if (r > 1.23) return field;
  float depth = sqrt(max(0.,1.-dot(p,p)));
  float arc = clamp(-p.x*.62-p.y*.75+.16,0.,1.);
  float rim = pow(1.-depth,2.8);
  float glint = bell(length((p-vec2(-.34,-.4))*vec2(3.2,5.)));
  float band = bell((p.y+.1+.25*p.x*p.x)*5.7);
  float light = pow(max(0.,dot(vec3(p,depth),normalize(vec3(-.43,-.54,.72)))),17.);
  vec3 fluid = vec3(.003,.013,.049)+field*(.085+.37*rim*arc);
  fluid += vec3(.008,.08,.19)*(max(depth-.26,0.)*band+.85*light);
  fluid += vec3(.48,.67,.24)*glint*.67+uInks[2]*rim*arc*.32;
  field *= 1.-bell((r-1.06)*10.)*(.44-arc*.22);
  field += bell((r-1.10)*22.)*arc*.075*uInks[2];
  return mix(fluid,field,smoothstep(.978,1.028,r));
}
vec3 oil(vec2 uv, float aspect) {
  float t = uTime*mix(.36,.11,clamp(uTune.x/1.8,0.,1.));
  vec2 stretch = vec2(aspect,1.);
  vec2 pointer = (uPointer-uHero.xy)/max(uHero.zw,vec2(1.));
  vec2 delta = (uv-pointer)*stretch;
  float force = uTune.w*exp(-dot(delta,delta)*17.);
  float twist = force*(.85+.36*sin(35.*length(delta)-9.*uTime));
  vec2 flow = pointer+turn(delta,twist)/stretch;
  flow.x += .044*sin(flow.y*8.4+.4+t*.45)+.016*sin(flow.y*22.+flow.x*10.+t);
  flow.y += .038*sin(flow.x*9.-1.6+t*.35);
  vec2 p = flow*vec2(4.15,3.55)+vec2(-.46,.37)+vec2(t*.17,-t*.24);
  float q = fbm(p);
  float r = fbm(p+vec2(2.4*q,-1.85*q+sin(flow.y*4.-t)*.33));
  float f = fbm(p+2.8*vec2(r,q));
  vec2 w = flow+vec2(r-.48,q-.48)*vec2(.21,.18);
  float fold = 5.7*f+1.45*r+2.7*w.y-.97*w.x;
  float sheet = .5+.5*sin(fold*7.1);
  float pleat = .5+.5*sin(fold*15.4+q*2.1);
  float filament = .5+.5*sin(fold*49.+r*2.);

  vec3 midnight = mix(vec3(.0015,.003,.028),uInks[0]*.18,uCustomSpectrum);
  vec3 cobalt = mix(vec3(.01,.24,.91),uInks[1],uCustomSpectrum);
  vec3 cyanInk = mix(vec3(.012,.83,.97),uInks[2],uCustomSpectrum);
  vec3 goldInk = mix(vec3(1.,.77,.095),uInks[3],uCustomSpectrum);
  vec3 orchidInk = mix(vec3(1.,.065,.67),uInks[4],uCustomSpectrum);
  vec3 col = mix(midnight,cobalt,.16+.71*smoothstep(.19,.78,sheet));
  float river = bell((w.y-(.41-.32*w.x+.085*sin(10.*w.x+.6)))/.086);
  float cyan = max(river*(.63+.37*sheet),bubble(w,vec2(.90,.43),vec2(.27,.22))*(.34+.56*sheet));
  col = mix(col,cyanInk,clamp(cyan,0.,1.));

  float basin = bubble(w,vec2(.155,.76),vec2(.287,.385));
  float green = smoothstep(.26,.74,basin+.18*(q-.5));
  vec3 mineral = mix(vec3(.26,.69,.16),mix(cyanInk,goldInk,.4),uCustomSpectrum);
  col = mix(col,mix(mineral*.19,mineral,.22+.57*sheet),green*.94);
  float goldFlow = .11*sin(w.x*17.+f*5.)+.055*cos(w.y*11.);
  float gold = smoothstep(.32,.85,basin+goldFlow)*smoothstep(.27,.78,.50*sheet+.35*f+.28);
  col = mix(col,mix(goldInk*vec3(.76,.4,.18),goldInk,.39+.59*pleat),gold*.96);
  float amberThread = bell((w.y-.68+.13*sin(w.x*14.+q*3.9))*19.);
  col = mix(col,goldInk*vec3(1.,.7,.45),amberThread*green*sheet*.62);

  float bloom = max(bubble(w,vec2(.24,.128),vec2(.105,.139)),
                    max(bubble(w,vec2(.48,-.055),vec2(.143,.13)),bubble(w,vec2(.057,.074),vec2(.064,.12))));
  float orchid = smoothstep(.18,.72,bloom+(f-.40)*.24);
  vec3 pink = mix(orchidInk*vec3(.24,.11,.97),orchidInk,.36+.56*sheet);
  pink = mix(pink,mix(orchidInk,vec3(1.),.54),pow(pleat,6.)*bloom*.73);
  pink = mix(pink,goldInk*vec3(1.,.3,.27),bubble(w,vec2(.319,.154),vec2(.053,.096))*sheet);
  col = mix(col,pink,orchid);

  vec2 abyssCenter = vec2(.64,.14+.06*sin(w.x*11.4));
  float abyss = 1.-smoothstep(.58,1.18,length((w-abyssCenter)/vec2(.32,.24))+(r-.49)*.54);
  float gulf = 1.-smoothstep(.7,1.15,length((w-vec2(.077,.14))/vec2(.101,.10))+f*.18);
  float creases = .68+.28*sheet+.17*pleat+.12*filament;
  col = mix(col*creases,midnight,max(abyss,gulf*.83)*(1.-.68*cyan-.44*orchid));
  col += .077*pow(pleat,11.)*(1.-abyss)*mix(cyanInk,goldInk,green);
  float speck = hash21(floor((flow+vec2(.0008*f,.0009*r))*uHero.zw*1.43));
  float crystal = smoothstep(.82,.995,speck)*(.8+.2*sin(speck*141.3+uTime*1.7));
  float luster = smoothstep(.08,.88,max(col.r,col.g))*(.28+.72*gold);
  col = col*(.79+.26*speck)+crystal*(.095*cyan+luster*.57)*mix(cyanInk*.57+.3,goldInk,green);
  col = bead(col,(uv-vec2(.171+.012*sin(t),.551))*stretch,.066);
  col = bead(col,(uv-vec2(.322,.328+.01*cos(t)))*stretch,.052);
  col = bead(col,(uv-vec2(.413,.327))*stretch,.015);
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
  'uInks[0]', 'uTime', 'uPointer', 'uTune', 'uLight', 'uDissolve', 'uCustomSpectrum'] as const;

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
  let drawKey = '';
  let lastDraw = -Infinity;
  let scissor: Rect = [0,0,0,0];
  const seedTime = .24;
  let time = seedTime;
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
    let left = viewWidth, top = viewHeight, right = 0, bottom = 0;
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
      if (visible) {
        left = Math.min(left,Math.max(0,r.left));
        top = Math.min(top,Math.max(0,r.top));
        right = Math.max(right,Math.min(viewWidth,r.right));
        bottom = Math.max(bottom,Math.min(viewHeight,r.bottom));
      }
    });
    const hide = right <= left || bottom <= top;
    scissor = hide ? [0,0,0,0] : [left,top,right,bottom];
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
      drawKey = '';
      reflect(!pipeline);
      return Boolean(pipeline);
    },
    onRender(raw, canvas, dt) {
      if (!pipeline || suspended) return;
      measure();
      const s = getSettings();
      const key = [geometryVersion, canvas.width, canvas.height, s.palette, s.light, s.viscosity, s.dotPitch, s.spectrum, dissolve, reflowing].join(',');
      if (s.reducedMotion && key === staticKey) return;
      staticKey = s.reducedMotion ? key : '';
      if (!s.reducedMotion) time += dt;
      force = s.reducedMotion ? 0 : Math.max(0,force-dt*1.6);
      if (host.hidden) return;
      const now = performance.now();
      if (software && !s.reducedMotion && key === drawKey && now-lastDraw < 42) return;
      drawKey = key;
      lastDraw = now;
      const gl = raw as WebGL2RenderingContext;
      const { program, loc, vao } = pipeline;
      if (lastPalette !== s.palette) {
        inks = new Float32Array(spectrumFor(s.palette).inks.flatMap(hex => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)/255)));
        lastPalette = s.palette;
      }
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
      // Clear the shared canvas before clipping work to the visible optical plates.
      gl.clearColor(0,0,0,0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const xScale = width / viewport[2], yScale = height / viewport[3];
      const [left,top,right,bottom] = scissor;
      const x = Math.floor(left*xScale), y = height-Math.ceil(bottom*yScale);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x,y,Math.ceil(right*xScale)-x,height-Math.floor(top*yScale)-y);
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
      gl.uniform1f(loc.uTime,s.reducedMotion ? seedTime : time);
      gl.uniform1f(loc.uDissolve,dissolve);
      gl.uniform1f(loc.uCustomSpectrum,Number(s.palette !== 'magnetic-aurora'));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
      gl.disable(gl.SCISSOR_TEST);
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
