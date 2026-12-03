import { clamp } from '../../shared/hooks.js';
import { getSharedWebGLManager, type CustomStageBinding } from '../../shared/webgl-singleton.js';
import { AETHER_MATERIALS, type AetherPalette } from './aether-theme.js';
import type { AetherTuning } from './aether-data.js';

export type AetherPoint = [number, number, number];
export type AetherOrbit = { yaw: number; pitch: number };
export const AETHER_INITIAL_ORBIT: AetherOrbit = { yaw: 0.55, pitch: 0.18 };
const radians = Math.PI / 180;

interface Facet {
  points: [AetherPoint, AetherPoint, AetherPoint];
  normal: AetherPoint;
  finish: number;
}

function unit([x, y, z]: AetherPoint): AetherPoint {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}
function midpoint(a: AetherPoint, b: AetherPoint): AetherPoint {
  return unit([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
}

function buildPrism(): Facet[] {
  const phi = (1 + Math.sqrt(5)) / 2;
  const corners: AetherPoint[] = [
    [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
    [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
    [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
  ];
  const axes = corners.map(unit);
  const faces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ] as const;
  const shell = ([x, y, z]: AetherPoint): AetherPoint => [x * .87, y * 1.24, z * .85];
  const core = ([x, y, z]: AetherPoint): AetherPoint => [x * .41 + y * .13, y * .84, z * .43 - y * .08];
  const facets: Facet[] = [];
  function triangle(a: AetherPoint, b: AetherPoint, c: AetherPoint, finish: number) {
    const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [cx, cy, cz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const normal = unit([by * cz - bz * cy, bz * cx - bx * cz, bx * cy - by * cx]);
    facets.push({ points: [a, b, c], normal, finish });
  }
  function panel(a: AetherPoint, b: AetherPoint, c: AetherPoint, shape: typeof shell, finish: number) {
    const ab = shape(midpoint(a, b)), bc = shape(midpoint(b, c)), ca = shape(midpoint(c, a));
    triangle(shape(a), ab, ca, finish);
    triangle(ab, shape(b), bc, finish);
    triangle(ca, bc, shape(c), finish);
    triangle(ab, bc, ca, finish);
  }
  // Sixteen shell panels have four facets each. The other four have nine facets around an open centre.
  faces.forEach(([ia, ib, ic], i) => {
    const corners = [axes[ia]!, axes[ib]!, axes[ic]!] as const;
    if (i % 5 !== 0) { panel(...corners, shell, 0); return; }
    const rim = corners.map(shell);
    const center = [0, 1, 2].map((k) => (rim[0]![k]! + rim[1]![k]! + rim[2]![k]!) / 3);
    const inset = rim.map((p): AetherPoint => [
      p[0] * .72 + center[0]! * .25, p[1] * .72 + center[1]! * .25, p[2] * .72 + center[2]! * .25,
    ]);
    rim.forEach((p, j) => {
      const k = (j + 1) % 3, crest = shell(midpoint(corners[j]!, corners[k]!));
      triangle(p, crest, inset[j]!, .35);
      triangle(crest, inset[k]!, inset[j]!, .35);
      triangle(crest, rim[k]!, inset[k]!, .35);
    });
  });
  const equator: AetherPoint[] = [[1, 0, 0], [0, 0, -1], [-1, 0, 0], [0, 0, 1]];
  equator.forEach((p, i) => {
    const q = equator[(i + 1) % 4]!;
    panel([0, 1, 0], p, q, core, 1);
    panel([0, -1, 0], q, p, core, 1);
  });
  return facets;
}

export const AETHER_FACETS = buildPrism();
const barycentric = [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const;
const vertexData = Float32Array.from(AETHER_FACETS.flatMap(({ points, normal, finish }) =>
  points.flatMap((p, i) => [...p, ...normal, ...barycentric[i]!, finish])));
const vertexCount = vertexData.length / 10;

const vertexShader = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 bary;
layout(location=3) in float finish;
uniform vec2 angles;
uniform float aspect;
out vec3 world, faceNormal, edge;
flat out float layer;
vec3 orient(vec3 p) {
  float cy = cos(angles.x), sy = sin(angles.x), cx = cos(angles.y), sx = sin(angles.y);
  vec3 q = vec3(cy*p.x + sy*p.z, p.y, -sy*p.x + cy*p.z);
  return vec3(q.x, cx*q.y - sx*q.z, sx*q.y + cx*q.z);
}
void main() {
  world = orient(position); faceNormal = orient(normal); edge = bary; layer = finish;
  float depth = 4.4 - world.z;
  gl_Position = vec4(world.x * 2.82 / aspect, world.y * 2.82, depth * 1.008 - .201, depth);
}`;

const fragmentShader = `#version 300 es
precision highp float;
in vec3 world, faceNormal, edge;
flat in float layer;
uniform vec3 tone, lightDir;
uniform float metal, roughness, temperature, wire;
out vec4 pixel;
void main() {
  vec3 n = normalize(faceNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 eye = normalize(vec3(0.,0.,4.4) - world);
  vec3 lamp = mix(vec3(1.,.59,.32), vec3(.67,.84,1.), temperature);
  float incidence = max(dot(n, lightDir), 0.);
  float rim = pow(1. - max(dot(n, eye), 0.), 2.7);
  vec3 pigment = mix(tone, vec3(.80,.46,.17), layer * .89);
  vec3 specular = mix(vec3(.58), pigment * 1.5, metal);
  float gloss = pow(max(dot(n, normalize(eye + lightDir)), 0.), mix(96., 5., roughness));
  float strip = 1. - smoothstep(.03, .10 + .34 * roughness, abs(reflect(-eye,n).y - .42));
  vec3 fill = vec3(.30,.50,.76) * (.25 + .8 * max(dot(n, normalize(vec3(-.8,.19,.5))), 0.));
  vec3 lit = pigment * ((.22 + incidence * (.85 - .35 * metal)) * lamp + fill)
    + specular * lamp * (gloss * (1.8 - roughness) + strip * mix(.12,.72,metal))
    + rim * vec3(.30,.53,.85) + vec3(.14,.08,.04) * max(-n.y, 0.);
  vec3 distanceToEdge = edge / max(fwidth(edge), vec3(.00001));
  float line = 1. - smoothstep(.25, 1.25, min(distanceToEdge.x, min(distanceToEdge.y, distanceToEdge.z)));
  if (wire > .5) {
    if (line < .07) discard;
    pixel = vec4(mix(vec3(.26,.56,.91), vec3(.85,.94,1.), incidence), line);
  } else {
    lit += line * (.07 + .1 * layer) * vec3(.55,.75,1.);
    pixel = vec4(pow(lit / (lit + 1.), vec3(.52)), 1.);
  }
}`;

function createRenderer(gl: WebGL2RenderingContext) {
  const vert = gl.createShader(gl.VERTEX_SHADER), frag = gl.createShader(gl.FRAGMENT_SHADER);
  const program = gl.createProgram(), vao = gl.createVertexArray(), buffer = gl.createBuffer();
  function dispose() {
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.useProgram(null);
    gl.deleteVertexArray(vao); gl.deleteBuffer(buffer); gl.deleteProgram(program);
    gl.deleteShader(vert); gl.deleteShader(frag);
  }
  if (!vert || !frag || !program || !vao || !buffer) { dispose(); return null; }
  gl.shaderSource(vert, vertexShader); gl.compileShader(vert);
  gl.shaderSource(frag, fragmentShader); gl.compileShader(frag);
  gl.attachShader(program, vert); gl.attachShader(program, frag); gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Aether prism', gl.getShaderInfoLog(vert) || gl.getShaderInfoLog(frag) || gl.getProgramInfoLog(program));
    dispose(); return null;
  }
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, vertexData, gl.STATIC_DRAW);
  [3, 3, 3, 1].forEach((size, index) => {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, size, gl.FLOAT, false, 40, index * 12);
  });
  gl.bindVertexArray(null);
  const names = ['angles', 'aspect', 'tone', 'lightDir', 'metal', 'roughness', 'temperature', 'wire'] as const;
  const u = Object.fromEntries(names.map(k => [k, gl.getUniformLocation(program, k)])) as Record<typeof names[number], WebGLUniformLocation | null>;
  return { dispose, draw(canvas: HTMLCanvasElement, state: AetherFrame, yaw: number) {
    const p = state.tuning, light = p.lightAngle * radians;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program); gl.bindVertexArray(vao);
    gl.uniform2f(u.angles, yaw, state.orbit.pitch);
    gl.uniform1f(u.aspect, canvas.width / canvas.height);
    gl.uniform3f(u.tone, ...AETHER_MATERIALS[state.palette].tone as AetherPoint);
    gl.uniform3f(u.lightDir, .64 * Math.cos(light), Math.sin(light), .768 * Math.cos(light));
    gl.uniform1f(u.metal, p.metal / 100); gl.uniform1f(u.roughness, p.roughness / 100);
    gl.uniform1f(u.temperature, (p.temperature - 2400) / 6100);
    gl.uniform1f(u.wire, state.palette === 'blueprint-grid' ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, vertexCount);
    gl.bindVertexArray(null);
  } };
}

interface AetherFrame {
  palette: AetherPalette; tuning: AetherTuning; orbit: AetherOrbit;
  reduced: boolean; lowGpu: boolean; dragging: boolean;
}
export type AetherGpuMode = 'webgl' | 'manual' | 'lost' | 'unavailable' | 'low-gpu';

export function syncAetherProjection(host: HTMLElement) {
  const { x, y, width, height } = host.getBoundingClientRect();
  const value = JSON.stringify({ x, y, width, height });
  if (host.getAttribute('data-3d-projected-rect') !== value) host.setAttribute('data-3d-projected-rect', value);
  return width > 0 && height > 0 && y < innerHeight && x < innerWidth && y + height > 0 && x + width > 0;
}

export function mountAetherPrism(host: HTMLElement, id: string, state: () => AetherFrame,
  onMode: (mode: AetherGpuMode, spin: number) => void) {
  const manager = getSharedWebGLManager();
  let renderer: ReturnType<typeof createRenderer> = null;
  let ownedContext: WebGL2RenderingContext | null = null;
  let acquired = false, manual = false;
  let mode: AetherGpuMode | undefined;
  let visible = syncAetherProjection(host), spin = 0, lastTime = 0;
  let pending: number | undefined;
  const still = () => state().reduced || state().dragging || state().tuning.speed === 0 || !visible;
  const low = () => state().lowGpu || document.documentElement.dataset.lowGpu === 'true';
  function publish(next: AetherGpuMode) {
    // The loss event can arrive between React commits. Expose the already-mounted plate in this event.
    host.dataset.gpuFallback = String(next !== 'webgl');
    if (mode !== next) { mode = next; onMode(next, spin); }
  }
  function cancelFrame() {
    if (pending !== undefined) cancelAnimationFrame(pending);
    pending = undefined;
  }
  function drawFrame(canvas: HTMLCanvasElement, time: number) {
    if (!renderer || mode !== 'webgl' || document.hidden || !canvas.isConnected || !canvas.offsetWidth ||
        getComputedStyle(canvas).visibility === 'hidden' || !syncAetherProjection(host)) return;
    const frame = state();
    if (!still() && lastTime) spin += clamp((time - lastTime) / 1000, 0, .05) * frame.tuning.speed * radians;
    lastTime = frame.reduced ? 0 : time;
    renderer.draw(canvas, frame, spin + frame.orbit.yaw);
  }
  function queueFrame(canvas: HTMLCanvasElement) {
    if (state().reduced) {
      cancelFrame();
      drawFrame(canvas, performance.now());
    } else if (pending === undefined) {
      pending = requestAnimationFrame((time) => {
        pending = undefined;
        drawFrame(canvas, time);
      });
    }
  }
  const binding: CustomStageBinding = {
    id, container: host, proxyEl: host, requireWebGL2: true, getReducedMotion: still,
    onInit(context) {
      if (!(context instanceof WebGL2RenderingContext)) return false;
      ownedContext = context;
      renderer?.dispose();
      renderer = createRenderer(context);
      publish(renderer ? 'webgl' : 'unavailable');
      return renderer !== null;
    },
    onRender(_gl, canvas) { queueFrame(canvas); },
    onDispose() { cancelFrame(); renderer?.dispose(); renderer = null; },
    onContextLost() {
      publish('lost'); cancelFrame(); renderer?.dispose(); renderer = null;
    },
  };
  function release() {
    cancelFrame();
    const canvas = manager.getCanvas();
    // The shared manager can create a WebGL1 context before it rejects a WebGL2-only binding.
    const retiring = ownedContext ?? (canvas && manager.getActiveContextCount() && !manager.isWebGL2()
      ? canvas.getContext('webgl') ?? canvas.getContext('experimental-webgl') as WebGLRenderingContext | null
      : null);
    manager.release(id);
    if (retiring && canvas !== manager.getCanvas() && !retiring.isContextLost()) {
      retiring.getExtension('WEBGL_lose_context')?.loseContext();
    }
    acquired = false; ownedContext = null;
  }
  function update(retry = false) {
    if (manual || low()) {
      publish(low() ? 'low-gpu' : 'manual');
      if (acquired) release();
    } else if (!acquired || retry) {
      if (mode === 'unavailable' && !retry) return;
      if (acquired) release();
      acquired = manager.acquireCustomStage(binding);
      if (!acquired) { release(); publish('unavailable'); }
      else manager.getCanvas()?.setAttribute('data-eu-role', '3d_stage');
    } else {
      manager.requestSingleFrame(id);
    }
  }
  function geometryChanged() {
    const wasVisible = visible;
    visible = syncAetherProjection(host);
    if (!visible) lastTime = 0;
    if (acquired && (visible !== wasVisible || (visible && still()))) manager.requestSingleFrame(id);
  }
  function toggle() {
    if (mode === 'webgl') manual = true;
    else manual = false;
    update(true);
  }
  function documentVisibilityChanged() {
    if (document.hidden) { cancelFrame(); lastTime = 0; }
    else if (acquired && visible) manager.requestSingleFrame(id);
  }
  const resize = new ResizeObserver(geometryChanged);
  resize.observe(host);
  // An edited manifesto or an opened receipt can move this viewport without resizing it.
  const site = host.closest('.ae-site');
  if (site) {
    resize.observe(site);
    for (const section of site.querySelectorAll('.ae-nav,[data-scroll-chapter]')) resize.observe(section);
  }
  const flags = new MutationObserver(() => update());
  flags.observe(document.documentElement, { attributes: true, attributeFilter: ['data-low-gpu'] });
  window.addEventListener('scroll', geometryChanged, { passive: true });
  window.addEventListener('resize', geometryChanged);
  document.addEventListener('visibilitychange', documentVisibilityChanged);
  update();
  return { update, toggle, geometryChanged, dispose() {
    resize.disconnect(); flags.disconnect(); cancelFrame();
    window.removeEventListener('scroll', geometryChanged); window.removeEventListener('resize', geometryChanged);
    document.removeEventListener('visibilitychange', documentVisibilityChanged);
    if (acquired) release();
  } };
}
