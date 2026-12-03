import { getSharedWebGLManager, type CustomStageBinding, type ProjectedRect } from '../../shared/webgl-singleton.js';
import { clamp } from '../../shared/hooks.js';
import type { KevinFormingInput } from './kevin-data.js';

const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// The original engineering plate's eight optical inks and two signed-distance solids share one pass.
const FRAGMENT = `#version 300 es
precision highp float;
out vec4 fragColor;
uniform vec2 uRes, uView, uPointer;
uniform vec4 uPorts[3], uOrbit;
uniform vec3 uInk[8], uSim;
uniform float uTime, uDissolve, uViscosity, uDotPitch, uSpectrum, uSkill, uLight, uPointerVel;
#define uMidnight uInk[0]
#define uCobalt uInk[1]
#define uCyan uInk[2]
#define uIce uInk[3]
#define uGold uInk[4]
#define uGoldLight uInk[5]
#define uCorona uInk[6]
#define uTwilight uInk[7]
const vec3 BLACK = vec3(0.0);

float hash21(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031, .11369, .13787));
  q += dot(q, q.yzx + 19.19);
  return fract((q.x + q.y) * q.z);
}

float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 b = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), b.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0)), b.x), b.y);
}

float fbm(vec2 p) {
  mat2 octave = mat2(1.65, 1.32, -1.32, 1.65);
  float value = .53 * noise2(p);
  p = octave * p + 7.3;
  value += .26 * noise2(p);
  p = octave * p + 7.3;
  value += .13 * noise2(p);
  return value + .065 * noise2(octave * p + 7.3);
}

float bell(float d) { return exp(-d * d); }

float bubble(vec2 uv, vec2 center, vec2 radius) {
  vec2 d = (uv - center) / radius;
  return exp(-dot(d, d));
}

vec2 turn(vec2 p, float a) {
  float s = sin(a), c = cos(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

vec2 magneticWarp(vec2 uv, vec2 pointer, float aspect) {
  vec2 stretch = vec2(aspect, 1.0);
  vec2 delta = (uv - pointer) * stretch;
  float d2 = dot(delta, delta);
  float force = min(uPointerVel, 1.6) * exp(-d2 * 18.0);
  float ripple = sin(37.0 * sqrt(d2) - 9.0 * uTime);
  return pointer + turn(delta, force * (.88 + .37 * ripple)) / stretch;
}

vec3 magneticBead(vec3 oil, vec2 uv, vec2 center, float radius, float aspect, float warmth) {
  vec2 p = (uv - center) * vec2(aspect, 1.0) / radius;
  float r = length(p);
  if (r > 1.23) return oil;
  float depth = sqrt(max(0.0, 1.0 - dot(p, p)));
  float arc = clamp(-p.x * .62 - p.y * .75 + .16, 0.0, 1.0);
  float rim = pow(1.0 - depth, 2.8);
  float glint = bell(length((p - vec2(-.34, -.40)) * vec2(3.2, 5.0)));
  float band = bell((p.y + .10 + .25 * p.x * p.x) * 5.7);
  float specular = pow(max(0.0, dot(vec3(p, depth), normalize(vec3(-.43, -.54, .72)))), 17.0);
  vec3 bead = mix(vec3(.003, .006, .013), uMidnight, .31) + oil * (.045 + .27 * rim * arc);
  bead += uCobalt * .12 * (max(depth - .26, 0.0) * band + .85 * specular);
  bead += mix(uIce, uGoldLight, warmth) * (.54 * glint + .38 * rim * arc);
  oil *= 1.0 - bell((r - 1.06) * 10.0) * (.46 - arc * .22);
  oil += bell((r - 1.10) * 22.0) * arc * .065 * uIce;
  return mix(bead, oil, smoothstep(.978, 1.028, r));
}

vec3 oilField(vec2 uv, vec2 pointer, float aspect, float detail) {
  float viscosity = clamp((uViscosity - .3) / 1.5, 0.0, 1.0);
  float t = uTime * mix(.41, .095, viscosity);
  vec2 flow = magneticWarp(uv, pointer, aspect);
  vec2 lowerBead = vec2(.169, .536) + vec2(sin(t * .65), sin(t * .55)) * .014;
  vec2 upperBead = vec2(.324, .327) + vec2(sin(t), -sin(t * .68)) * .011;
  flow += vec2(.048, .033) * vec2(sin(flow.y * 8.4 + t * .45), sin(flow.x * 9.0 - 1.6 + t * .35));
  flow.x += .017 * sin(flow.y * 22.0 + flow.x * 10.0 + t);
  vec2 p = flow * vec2(4.15, 3.65) + vec2(-.46, .37) + vec2(t * .17, -t * .24);
  float q = fbm(p);
  float r = fbm(p + vec2(2.4 * q, -1.85 * q + sin(flow.y * 4.0 - t) * .33));
  float f = fbm(p + mix(3.05, 2.45, viscosity) * vec2(r, q));
  vec2 w = flow + vec2(r - .48, q - .48) * vec2(.21, .18);
  float fold = f * 5.9 + r * 1.41 + 2.54 * w.y - .91 * w.x;
  float sheet = .5 + .5 * sin(fold * 7.1);
  float pleat = .5 + .5 * sin(fold * 15.4 + q * 2.1);
  float filament = .5 + .5 * sin(fold * 49.0 + r * 2.0);

  vec3 oil = mix(uMidnight * .35, uCobalt * .90, .11 + .81 * smoothstep(.24, .83, sheet));
  float river = bell((w.y - (.44 - .34 * w.x + .085 * sin(10.0 * w.x + .6))) / .083);
  float farRiver = bubble(w, vec2(.90, .44), vec2(.27, .22)) * (.24 + .63 * sheet);
  float cyan = clamp(max(river * (.58 + .42 * sheet), farRiver), 0.0, 1.0);
  oil = mix(oil, mix(uCyan * .73, uIce, pow(pleat, 4.0) * .64), cyan);

  float basin = bubble(w, vec2(.126, .81), vec2(.337, .392));
  float goldFlow = .10 * sin(w.x * 17.0 + f * 5.0) + .047 * cos(w.y * 11.0);
  float seam = smoothstep(.20, .68, basin + .34 * goldFlow);
  float warm = smoothstep(.28, .77, basin + goldFlow + .055 * uSpectrum);
  oil = mix(oil, mix(uMidnight, uTwilight, .27 + .44 * sheet), seam * (1.0 - warm) * .73);
  vec3 burnished = mix(uMidnight * .23, uGold * .68, .37 + .51 * sheet);
  vec3 molten = mix(burnished, uGoldLight, smoothstep(.29, .96, .62 * pleat + .39 * sheet));
  oil = mix(oil, molten, warm * .98);
  float goldThread = bell((w.y - .72 + .135 * sin(w.x * 14.0 + q * 3.9)) * 17.0);
  oil = mix(oil, uGoldLight, goldThread * warm * sheet * .49);

  float violet = max(bubble(w, vec2(.21, .14), vec2(.13, .16)), bubble(w, vec2(.43, -.028), vec2(.18, .14)));
  float glow = smoothstep(.16, .77, violet + (f - .43) * .28);
  vec3 twilight = mix(uMidnight, uTwilight, .26 + .67 * sheet);
  float flare = bubble(w, vec2(.285, .155), vec2(.061, .069)) * smoothstep(.21, .87, pleat);
  vec3 red = mix(uCorona, uGoldLight, pow(pleat, 8.0) * .48);
  oil = mix(oil, mix(twilight, red, flare * .91), glow);

  vec2 arcCenter = vec2(.697, .132 + .075 * sin(w.x * 9.6));
  float abyss = 1.0 - smoothstep(.61, 1.18, length((w - arcCenter) / vec2(.282, .225)) + (r - .49) * .48);
  float gulf = 1.0 - smoothstep(.67, 1.13, length((w - vec2(.068, .15)) / vec2(.084, .11)) + f * .19);
  float creases = .62 + .31 * sheet + .18 * pleat + .12 * filament;
  oil = mix(oil * creases, uMidnight * .115, max(abyss, gulf * .73) * (1.0 - .55 * cyan - .41 * glow));
  oil += .083 * pow(pleat, 9.0) * (1.0 - abyss) * mix(uIce, uGoldLight, warm);

  if (detail > .5) {
    vec2 crystalUV = (flow + vec2(.0008 * f, .0009 * r)) * uView * 1.47;
    vec2 grain = floor(crystalUV);
    float speck = hash21(grain);
    float crystal = smoothstep(.85, .995, speck) * (.83 + .17 * sin(speck * 141.3 + uTime * 1.6));
    float facet = smoothstep(.12, .91, max(oil.r, oil.g)) * (.17 + .83 * warm);
    oil *= .86 + .21 * speck;
    oil += crystal * (.071 * cyan + facet * .52) * mix(uIce, uGoldLight, warm);
    oil = magneticBead(oil, uv, lowerBead, .062, aspect, .78);
    oil = magneticBead(oil, uv, upperBead, .046, aspect, .16);
  }
  return clamp(oil, 0.0, 1.0);
}

float sdOmegaSheet(vec3 p, float spring) {
  float ax = abs(p.x);
  float cx = clamp(ax, 0.0, .88);
  float u = cx / .43;
  float u3 = u * u * u;
  float bell4 = exp(-u3 * u);
  float lift = spring * .18 * smoothstep(.42, .88, cx);
  float py = .68 * bell4 - .34 + lift;
  float slope = -.68 * bell4 * 4.0 * u3 / .43;
  float invGrad = inversesqrt(1.0 + slope * slope);
  float dx = max(ax - .88, 0.0);
  float dy = (p.y - py) * invGrad;
  float secDist = sqrt(dx * dx + dy * dy) - .038;
  float dz = abs(p.z) - .54;
  return max(secDist, dz);
}

vec3 stampingSurface(vec2 pos) {
  vec2 uv = vec2(pos.x * 2.0 - 1.0, 1.0 - pos.y * 2.0);
  if (length(uv) > 1.15) return BLACK;

  float yaw = uOrbit.x * .82 - .38;
  float pitch = .38 + uOrbit.y * .40;
  vec3 ro = vec3(0.0, .14, 2.52);
  vec3 rd = normalize(vec3(uv * .92, -1.65));

  float spring = uSim.x;
  float bhfLoad = uSim.y;
  float t = 0.0;
  bool hit = false;
  vec3 hp = vec3(0.0);
  for (int i = 0; i < 56; i++) {
    vec3 lp = ro + rd * t;
    lp.yz = turn(lp.yz, pitch);
    lp.xz = turn(lp.xz, yaw);
    float d = sdOmegaSheet(lp, spring);
    if (d < .004) {
      hit = true;
      hp = lp;
      break;
    }
    t += clamp(d * .52, .009, .14);
    if (t > 4.8) break;
  }

  vec3 bg = BLACK;
  vec3 roR = ro; roR.yz = turn(roR.yz, pitch); roR.xz = turn(roR.xz, yaw);
  vec3 rdR = rd; rdR.yz = turn(rdR.yz, pitch); rdR.xz = turn(rdR.xz, yaw);
  if (abs(rdR.y) > .01) {
    float ft = (-.56 - roR.y) / rdR.y;
    if (ft > 0.0 && ft < 6.0) {
      vec3 fp = roR + rdR * ft;
      float fr = length(fp.xz);
      if (fr < 1.06) {
        float ring = bell((fr - .98) * 44.0) + bell((fr - .64) * 48.0) * .45;
        float axis = (bell(fp.x * 56.0) + bell(fp.z * 56.0)) * .30;
        float ticks = bell(sin(atan(fp.z, fp.x) * 16.0) * 18.0) * bell((fr - .91) * 34.0) * .40;
        bg += mix(uCobalt, uCyan, .55) * (ring + axis + ticks) * .34;
      }
    }
  }
  if (!hit) return bg;

  float eps = .006;
  vec3 n = normalize(vec3(
    sdOmegaSheet(hp + vec3(eps, 0.0, 0.0), spring) - sdOmegaSheet(hp - vec3(eps, 0.0, 0.0), spring),
    sdOmegaSheet(hp + vec3(0.0, eps, 0.0), spring) - sdOmegaSheet(hp - vec3(0.0, eps, 0.0), spring),
    sdOmegaSheet(hp + vec3(0.0, 0.0, eps), spring) - sdOmegaSheet(hp - vec3(0.0, 0.0, eps), spring)
  ));

  float bendZone = bell((abs(hp.x) - .42) * 5.6);
  float crownZone = bell(hp.x * 3.4) * .38;
  float flangeEdge = smoothstep(.64, .88, abs(hp.x)) * abs(spring) * .52;
  float strain = clamp(.12 + bendZone * (.48 + .34 * bhfLoad) + crownZone * (.22 + .25 * uSim.z) + flangeEdge, 0.0, 1.0);

  vec3 baseMetal = mix(uMidnight * 1.15, uCobalt * .86, .35 + .65 * smoothstep(.05, .45, strain));
  vec3 fld = mix(baseMetal, uCyan * .85, smoothstep(.18, .48, strain) * .68);
  fld = mix(fld, uGold * .92, smoothstep(.46, .78, strain));
  fld = mix(fld, uGoldLight, smoothstep(.74, .98, strain) * .85);

  float gx = 1.0 - smoothstep(.016, .055, abs(fract(hp.x * 12.0 + .5) - .5));
  float gz = 1.0 - smoothstep(.016, .055, abs(fract(hp.z * 10.0 + .5) - .5));
  float mesh = max(gx, gz);
  float diff = .38 + .62 * max(0.0, dot(n, normalize(vec3(-.36, .74, .56))));
  float spec = pow(max(0.0, dot(reflect(rdR, n), normalize(vec3(-.36, .74, .56)))), 18.0);
  float rimL = pow(1.0 - max(0.0, dot(n, -rdR)), 2.6);
  vec3 col = fld * diff * (.86 + .24 * mesh) + mix(uIce, uGoldLight, strain) * (spec * .34 + rimL * .42 + gx * gz * .24);
  return mix(bg, col, .97);
}

float sdOctagon(vec2 p, float r) {
  const vec3 k = vec3(-0.9238795325, 0.3826834323, 0.4142135623);
  p = abs(p);
  p -= 2.0 * min(dot(vec2(k.x, k.y), p), 0.0) * vec2(k.x, k.y);
  p -= 2.0 * min(dot(vec2(-k.x, k.y), p), 0.0) * vec2(-k.x, k.y);
  p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
  return length(p) * sign(p.y);
}

float sdOctRing3D(vec3 p) {
  float outer = sdOctagon(p.xy, .62);
  float inner = sdOctagon(p.xy, .44);
  float ring2d = max(outer, -inner);
  float dz = abs(p.z) - .11;
  vec2 w = vec2(max(ring2d, 0.0), max(dz, 0.0));
  return min(max(ring2d, dz), 0.0) + length(w) - .018;
}

vec3 octagonalGauge(vec2 pos) {
  vec2 uv = vec2(pos.x * 2.0 - 1.0, 1.0 - pos.y * 2.0);
  if (length(uv) > 1.15) return BLACK;

  float tiltX = .36 + uOrbit.w * .72;
  float spinZ = uOrbit.z * .50;
  float yawY = .24 * sin(uOrbit.z * .9);
  vec3 ro = vec3(0.0, 0.0, 2.58);
  vec3 rd = normalize(vec3(uv * .94, -1.65));

  vec3 bg = BLACK;
  vec3 roP = ro; roP.yz = turn(roP.yz, tiltX); roP.xz = turn(roP.xz, yawY);
  vec3 rdP = rd; rdP.yz = turn(rdP.yz, tiltX); rdP.xz = turn(rdP.xz, yawY);
  if (abs(rdP.z) > .01) {
    float pt = -roP.z / rdP.z;
    if (pt > 0.0 && pt < 6.0) {
      vec2 q = turn((roP + rdP * pt).xy, spinZ);
      float r = length(q);
      float a = atan(q.y, q.x);
      float dialO = bell((r - .96) * 110.0);
      float dialI = bell((r - .86) * 120.0) * .55;
      float major = bell(sin(a * 8.0) * 26.0) * smoothstep(.80, .82, r) * (1.0 - smoothstep(.94, .96, r));
      float minor = bell(sin(a * 32.0) * 18.0) * smoothstep(.88, .89, r) * (1.0 - smoothstep(.94, .95, r)) * .45;
      float tolOct = bell(sdOctagon(turn(q, .06 * sin(uTime * .6)), .73) * 95.0) * smoothstep(.1, .5, sin(a * 24.0));
      vec3 dialCol = mix(uCobalt, uCyan, .55 + .45 * cos(a - spinZ));
      bg += dialCol * (dialO * .72 + dialI * .50 + major * .78 + minor);
      bg += uGoldLight * tolOct * .55;
    }
  }

  float t = 0.0;
  bool hit = false;
  vec3 hp = vec3(0.0);
  for (int i = 0; i < 60; i++) {
    vec3 lp = ro + rd * t;
    lp.yz = turn(lp.yz, tiltX);
    lp.xz = turn(lp.xz, yawY);
    lp.xy = turn(lp.xy, spinZ);
    float d = sdOctRing3D(lp);
    if (d < .0018) {
      hit = true;
      hp = lp;
      break;
    }
    t += clamp(d * .52, .005, .14);
    if (t > 4.6) break;
  }
  if (!hit) return clamp(bg, 0.0, 1.0);

  float eps = .004;
  vec3 n = normalize(vec3(
    sdOctRing3D(hp + vec3(eps, 0.0, 0.0)) - sdOctRing3D(hp - vec3(eps, 0.0, 0.0)),
    sdOctRing3D(hp + vec3(0.0, eps, 0.0)) - sdOctRing3D(hp - vec3(0.0, eps, 0.0)),
    sdOctRing3D(hp + vec3(0.0, 0.0, eps)) - sdOctRing3D(hp - vec3(0.0, 0.0, eps))
  ));

  float a = atan(hp.y, hp.x);
  float sweep = .5 + .5 * sin(2.0 * a - spinZ * 1.4 + .6);
  vec3 themeA = uCyan * .90;
  vec3 themeB = uGoldLight;
  if (uSkill > .5 && uSkill < 1.5) { themeA = uIce * .88; themeB = uTwilight; }
  if (uSkill > 1.5) { themeA = uGold * .92; themeB = uGoldLight; }

  vec3 metal = mix(uMidnight * 1.7 + uCobalt * .38, uCobalt * .95, .38 + .62 * sweep);
  metal = mix(metal, themeA, smoothstep(.20, .62, sweep) * .62);
  metal = mix(metal, themeB, smoothstep(.60, .96, sweep) * .76);

  float gx = 1.0 - smoothstep(.018, .062, abs(fract((hp.x + hp.y) * 9.0) - .5));
  float gy = 1.0 - smoothstep(.018, .062, abs(fract((hp.x - hp.y) * 9.0) - .5));
  float mesh = max(gx, gy);
  vec3 lightDir = normalize(vec3(-.30, .48, .82));
  float diff = .50 + .50 * max(0.0, dot(n, lightDir));
  float spec = pow(max(0.0, dot(reflect(rdP, n), lightDir)), 18.0);
  float bevelEdge = smoothstep(.095, .128, abs(hp.z)) * (1.0 - smoothstep(.02, .08, abs(sdOctagon(hp.xy, .62)))) +
                    smoothstep(.095, .128, abs(hp.z)) * (1.0 - smoothstep(.02, .08, abs(sdOctagon(hp.xy, .44))));
  vec3 col = metal * diff * (.88 + .24 * mesh) + mix(uIce, themeB, sweep) * (spec * .34 + clamp(bevelEdge, 0.0, 1.0) * .36);
  return clamp(mix(bg, col, .98), 0.0, 1.0);
}

bool inside(vec2 xy, vec4 port) {
  return all(greaterThanEqual(xy, port.xy)) && all(lessThan(xy, port.xy + port.zw));
}
vec2 instrumentUV(vec2 xy, vec4 port) {
  return (xy - port.xy - .5 * port.zw) / min(port.z, port.w) + .5;
}
void main() {
  vec2 xy = vec2(gl_FragCoord.x / uRes.x, 1.0 - gl_FragCoord.y / uRes.y) * uView;
  vec3 ink;
  if (inside(xy, uPorts[0])) {
    vec2 local = xy - uPorts[0].xy, size = uPorts[0].zw;
    vec2 uv = local / size;
    ink = oilField(uv, uPointer, size.x / size.y, 1.0);
    float energy = dot(ink, vec3(.34, .46, .20));
    float pitch = 4.8 * uDotPitch;
    float dotMask = 1.0 - smoothstep(.34, .48, length(fract(local / pitch) - .5));
    float isoline = 1.0 - smoothstep(.03, .1, abs(fract(energy * 11.0) - .5));
    float dissolve = smoothstep(.44, .98, uv.x * .30 + uv.y * .13 + uDissolve * 2.6);
    ink = mix(ink, ink * dotMask * .8 + uIce * isoline * .22, dissolve);
  } else if (inside(xy, uPorts[1])) {
    ink = stampingSurface(instrumentUV(xy, uPorts[1]));
  } else if (inside(xy, uPorts[2])) {
    ink = octagonalGauge(instrumentUV(xy, uPorts[2]));
  } else {
    fragColor = vec4(0.0);
    return;
  }
  vec3 paper = vec3(.82, .88, .93);
  vec3 blueprint = mix(paper, uMidnight + ink * .58, smoothstep(.012, .32, max(ink.r, max(ink.g, ink.b))));
  fragColor = vec4(mix(max(ink, uMidnight * .50), blueprint, uLight), 1.0);
}`;

const UNIFORMS = ['uRes', 'uView', 'uPointer', 'uPorts[0]', 'uOrbit', 'uInk[0]', 'uSim', 'uTime',
  'uDissolve', 'uViscosity', 'uDotPitch', 'uSpectrum', 'uSkill', 'uLight', 'uPointerVel'] as const;

export function createKevinRenderer(gl: WebGL2RenderingContext) {
  const vertex = gl.createShader(gl.VERTEX_SHADER);
  const fragment = gl.createShader(gl.FRAGMENT_SHADER);
  const program = gl.createProgram();
  const vao = gl.createVertexArray();
  function dispose() {
    gl.deleteVertexArray(vao);
    gl.deleteProgram(program);
    gl.deleteShader(fragment);
    gl.deleteShader(vertex);
  }
  if (!vertex || !fragment || !program || !vao) { dispose(); return null; }
  gl.shaderSource(vertex, VERTEX);
  gl.shaderSource(fragment, FRAGMENT);
  gl.compileShader(vertex);
  gl.compileShader(fragment);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Kevin engineering field', gl.getShaderInfoLog(fragment) || gl.getProgramInfoLog(program));
    dispose();
    return null;
  }
  const u = Object.fromEntries(UNIFORMS.map((key) => [key, gl.getUniformLocation(program, key)])) as
    Record<typeof UNIFORMS[number], WebGLUniformLocation | null>;
  const ports = new Float32Array(12);
  return {
    dispose,
    draw(canvas: HTMLCanvasElement, host: DOMRect, rects: ProjectedRect[], state: KevinFrameState) {
      rects.forEach((r, i) => {
        ports[i * 4] = r.x - host.x; ports[i * 4 + 1] = r.y - host.y;
        ports[i * 4 + 2] = r.width; ports[i * 4 + 3] = r.height;
      });
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST);
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform2f(u.uRes, canvas.width, canvas.height);
      gl.uniform2f(u.uView, host.width, host.height);
      gl.uniform4fv(u['uPorts[0]'], ports);
      gl.uniform3fv(u['uInk[0]'], state.spectrum);
      gl.uniform2f(u.uPointer, state.pointer[0], state.pointer[1]);
      gl.uniform1f(u.uPointerVel, state.pointer[2]);
      gl.uniform1f(u.uTime, state.time);
      gl.uniform4f(u.uOrbit, .95 + .45 * Math.sin(state.time * .23), .48, .42 + state.time * .18, .36);
      gl.uniform1f(u.uDissolve, state.scroll);
      gl.uniform1f(u.uViscosity, state.viscosity);
      gl.uniform1f(u.uDotPitch, state.pitch);
      gl.uniform1f(u.uSpectrum, state.warmth);
      gl.uniform1f(u.uSkill, state.dimension);
      gl.uniform1f(u.uLight, state.light ? 1 : 0);
      gl.uniform3f(u.uSim, clamp(state.residual / 2.2, -1, 1), (state.input.pressure - 40) / 140,
        (state.input.strength - 235) / 315);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    },
  };
}

export interface KevinFrameState {
  input: KevinFormingInput;
  residual: number;
  spectrum: Float32Array;
  light: boolean;
  dimension: number;
  viscosity: number;
  pitch: number;
  warmth: number;
  time: number;
  scroll: number;
  pointer: [number, number, number];
}

export type KevinGpuMode = 'webgl' | 'manual' | 'low-gpu' | 'lost' | 'unavailable';
export interface KevinFieldSettings extends Omit<KevinFrameState, 'scroll' | 'time' | 'pointer'> {
  reduced: boolean;
  paused: boolean;
  lowGpu: boolean;
  manual: boolean;
}

export function mountKevinField(root: HTMLElement, host: HTMLElement, id: string,
  settings: () => KevinFieldSettings, onMode: (mode: KevinGpuMode) => void) {
  const manager = getSharedWebGLManager();
  const windows = Array.from(root.querySelectorAll<HTMLElement>('[data-kf-port]'));
  const chapters = Array.from(root.querySelectorAll<HTMLElement>('[data-scroll-chapter]'));
  const rects: ProjectedRect[] = [];
  const pointer: [number, number, number] = [.5, .5, 0];
  let renderer: ReturnType<typeof createKevinRenderer> = null;
  let ownedContext: WebGL2RenderingContext | null = null;
  let mode: KevinGpuMode | undefined;
  let acquired = false;
  let progress = 0;
  const seedTime = .24;
  let seconds = seedTime;
  let visible = false;
  let software = false;
  let lastDraw = -Infinity;
  let lastTick = performance.now();
  let drawFrame: number | null = null;
  let dirty = true;

  const still = () => settings().reduced || settings().paused || !visible;

  function publish(next: KevinGpuMode) {
    const fallback = String(next !== 'webgl');
    // A real loss is a native event. Already-mounted SVG plates become visible in this callback.
    root.dataset.gpuFallback = fallback;
    host.dataset.gpuFallback = fallback;
    for (const port of windows) port.dataset.gpuFallback = fallback;
    document.documentElement.dataset.webglActiveContexts = String(manager.getActiveContextCount());
    if (next !== mode) { mode = next; onMode(next); }
  }
  function project() {
    const { clientWidth, clientHeight } = document.documentElement;
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    windows.forEach((port, index) => {
      const { x, y, width, height } = port.getBoundingClientRect();
      if (width && height && x < clientWidth && y < clientHeight && x + width > 0 && y + height > 0) {
        left = Math.min(left, Math.max(0,x)); top = Math.min(top, Math.max(0,y));
        right = Math.max(right, Math.min(clientWidth,x+width)); bottom = Math.max(bottom, Math.min(clientHeight,y+height));
      }
      const prev = rects[index];
      if (prev && prev.x === x && prev.y === y && prev.width === width && prev.height === height) return;
      rects[index] = { x, y, width, height };
      port.dataset['3dProjectedRect'] = JSON.stringify(rects[index]);
      dirty = true;
    });
    visible = right > left && bottom > top;
    host.hidden = !visible;
    if (!visible) return;
    // Restrict the shared drawing buffer to the actual inspection windows. It still receives one fullscreen triangle.
    const box = { left, top, width: right - left, height: bottom - top };
    for (const key of ['left', 'top', 'width', 'height'] as const) {
      const value = box[key] + 'px';
      if (host.style[key] !== value) host.style[key] = value;
    }
  }
  function geometryChanged() {
    const previouslyVisible = visible;
    project();
    const doc = document.scrollingElement ?? document.documentElement;
    progress = clamp(window.scrollY / Math.max(1, doc.scrollHeight - doc.clientHeight), 0, 1);
    for (const chapter of chapters) {
      const start = Number(chapter.dataset.scrollStart), end = Number(chapter.dataset.scrollEnd);
      const value = clamp((progress - start) / (end - start), 0, 1).toFixed(3);
      if (chapter.dataset.scrollProgress !== value) chapter.dataset.scrollProgress = value;
    }
    if (acquired && (visible !== previouslyVisible || (still() && dirty))) manager.requestSingleFrame(id);
  }
  function pointerMoved(event: PointerEvent) {
    if (!rects[0] || settings().reduced) return;
    const r = rects[0];
    pointer[0] = clamp((event.clientX - r.x) / Math.max(1, r.width), 0, 1);
    pointer[1] = clamp((event.clientY - r.y) / Math.max(1, r.height), 0, 1);
    pointer[2] = 1;
  }
  function cancelDraw() {
    if (drawFrame !== null) cancelAnimationFrame(drawFrame);
    drawFrame = null;
  }
  function queueDraw(canvas: HTMLCanvasElement) {
    if (drawFrame !== null) return;
    // Acquisition, React and resize observers can invalidate the same presentation frame.
    drawFrame = requestAnimationFrame((now) => {
      drawFrame = null;
      if (!renderer || mode !== 'webgl' || document.hidden || !canvas.isConnected ||
          canvas.offsetWidth === 0 || getComputedStyle(canvas).visibility === 'hidden') return;
      project();
      if (!visible) return;
      const dt = clamp((now - lastTick) / 1000, 0, .05);
      lastTick = now;
      if (!still()) { seconds += dt; pointer[2] *= Math.exp(-3 * dt); }
      if (software && !dirty && now - lastDraw < 80) return;
      dirty = false;
      lastDraw = now;
      const state = settings();
      renderer.draw(canvas, host.getBoundingClientRect(), rects, {
        ...state, scroll: progress, time: state.reduced ? seedTime : seconds,
        pointer: state.reduced ? [.5, .5, 0] : pointer,
      });
    });
  }
  const binding: CustomStageBinding = {
    id, container: host, proxyEl: null, requireWebGL2: true,
    getReducedMotion: still,
    onInit(context) {
      if (!(context instanceof WebGL2RenderingContext)) return false;
      renderer?.dispose();
      ownedContext = context;
      const debug = context.getExtension('WEBGL_debug_renderer_info');
      software = /swiftshader|llvmpipe|software rasterizer/i.test(String(context.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? context.RENDERER)));
      dirty = true;
      renderer = createKevinRenderer(context);
      if (renderer) publish('webgl');
      return Boolean(renderer);
    },
    onRender(_gl, canvas) { queueDraw(canvas); },
    onDispose() { cancelDraw(); renderer?.dispose(); renderer = null; },
    onContextLost() {
      cancelDraw();
      publish('lost');
      // Context restoration creates a new generation of GL objects.
      renderer?.dispose();
      renderer = null;
    },
  };
  function release() {
    const canvas = manager.getCanvas();
    manager.release(id);
    // Explicitly retire our detached context, after the singleton has released its last binding.
    if (ownedContext && canvas && manager.getCanvas() !== canvas && !ownedContext.isContextLost()) {
      ownedContext.getExtension('WEBGL_lose_context')?.loseContext();
    }
    ownedContext = null;
    acquired = false;
    document.documentElement.dataset.webglActiveContexts = String(manager.getActiveContextCount());
  }
  let previouslyStill = still();
  function update(retry = false) {
    const p = settings();
    dirty = true;
    const low = p.lowGpu || document.documentElement.dataset.lowGpu === 'true';
    if (low || p.manual) {
      if (acquired) release();
      publish(low ? 'low-gpu' : 'manual');
    } else if (retry || (!acquired && mode !== 'unavailable')) {
      if (acquired) release();
      acquired = manager.acquireCustomStage(binding);
      if (!acquired) { release(); publish('unavailable'); }
    } else if (acquired && (previouslyStill !== still() || still())) {
      manager.requestSingleFrame(id);
    }
    previouslyStill = still();
  }
  geometryChanged();
  update();
  const resize = new ResizeObserver(geometryChanged);
  [root, ...windows, ...chapters].forEach((el) => resize.observe(el));
  const flags = new MutationObserver(() => update());
  flags.observe(document.documentElement, { attributes: true, attributeFilter: ['data-low-gpu'] });
  window.addEventListener('scroll', geometryChanged, { passive: true });
  window.addEventListener('resize', geometryChanged);
  windows[0]?.addEventListener('pointermove', pointerMoved, { passive: true });
  return { update, geometryChanged, dispose() {
    resize.disconnect(); flags.disconnect();
    window.removeEventListener('scroll', geometryChanged); window.removeEventListener('resize', geometryChanged);
    windows[0]?.removeEventListener('pointermove', pointerMoved);
    if (acquired) release();
  } };
}
