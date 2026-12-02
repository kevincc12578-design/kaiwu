import {
  QUADRUPOLE_INSTANCE_COUNT,
  QUADRUPOLE_TRIS_PER_DIPOLE,
  type QuadrupoleBudgetTier,
} from './quadrupole-data.js';
import type { QuadrupoleGpuPalette } from './quadrupole-theme.js';

export interface QuadrupoleRenderFrameState {
  readonly budgetTier: QuadrupoleBudgetTier;
  readonly viewWidth: number;
  readonly viewHeight: number;
  readonly heroRect: readonly [number, number, number, number];
  readonly tuningRect: readonly [number, number, number, number];
  readonly proxyRect: readonly [number, number, number, number];
  readonly activeRect: readonly [number, number, number, number];
  readonly poles: Float32Array;
  readonly fluxGain: number;
  readonly harmonics: number;
  readonly damping: number;
  readonly phase: number;
  readonly polarity: 1 | -1;
  readonly scrollProgress: number;
  readonly pointerX: number;
  readonly pointerY: number;
  readonly pointerStrength: number;
  readonly palette: QuadrupoleGpuPalette;
}

interface Stage0ProgramState {
  readonly kind: 'shader_single_pass';
  readonly program: WebGLProgram;
  readonly vs: WebGLShader;
  readonly fs: WebGLShader;
  readonly vao: WebGLVertexArrayObject;
  readonly uniforms: {
    readonly resolution: WebGLUniformLocation | null;
    readonly view: WebGLUniformLocation | null;
    readonly heroRect: WebGLUniformLocation | null;
    readonly tuningRect: WebGLUniformLocation | null;
    readonly proxyRect: WebGLUniformLocation | null;
    readonly poles: WebGLUniformLocation | null;
    readonly params: WebGLUniformLocation | null;
    readonly pointer: WebGLUniformLocation | null;
    readonly bg: WebGLUniformLocation | null;
    readonly ink: WebGLUniformLocation | null;
    readonly grid: WebGLUniformLocation | null;
    readonly spectrum: WebGLUniformLocation | null;
    readonly mode: WebGLUniformLocation | null;
  };
}

interface Stage1ProgramState {
  readonly kind: 'instanced_mesh';
  readonly backdropProgram: WebGLProgram;
  readonly backdropVs: WebGLShader;
  readonly backdropFs: WebGLShader;
  readonly backdropVao: WebGLVertexArrayObject;
  readonly backdropUniforms: {
    readonly resolution: WebGLUniformLocation | null;
    readonly view: WebGLUniformLocation | null;
    readonly activeRect: WebGLUniformLocation | null;
    readonly poles: WebGLUniformLocation | null;
    readonly params: WebGLUniformLocation | null;
    readonly bg: WebGLUniformLocation | null;
    readonly ink: WebGLUniformLocation | null;
    readonly grid: WebGLUniformLocation | null;
    readonly spectrum: WebGLUniformLocation | null;
    readonly mode: WebGLUniformLocation | null;
  };
  readonly meshProgram: WebGLProgram;
  readonly meshVs: WebGLShader;
  readonly meshFs: WebGLShader;
  readonly meshVao: WebGLVertexArrayObject;
  readonly geoBuffer: WebGLBuffer;
  readonly instanceBuffer: WebGLBuffer;
  readonly vertexCount: number;
  readonly instanceCount: number;
  readonly meshUniforms: {
    readonly view: WebGLUniformLocation | null;
    readonly activeRect: WebGLUniformLocation | null;
    readonly poles: WebGLUniformLocation | null;
    readonly params: WebGLUniformLocation | null;
    readonly pointer: WebGLUniformLocation | null;
    readonly ink: WebGLUniformLocation | null;
    readonly spectrum: WebGLUniformLocation | null;
    readonly mode: WebGLUniformLocation | null;
  };
}

export type QuadrupoleGpuResources = Stage0ProgramState | Stage1ProgramState;

const FULLSCREEN_VS = `#version 300 es
precision highp float;
void main() {
  vec2 vertex = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(vertex * 2.0 - 1.0, 0.0, 1.0);
}`;

const STAGE0_FS = `#version 300 es
precision highp float;

uniform vec2 u_resolution;
uniform vec2 u_view;
uniform vec4 u_heroRect;
uniform vec4 u_tuningRect;
uniform vec4 u_proxyRect;
uniform vec2 u_poles[4];
uniform vec4 u_params;   // x: fluxGain, y: harmonics, z: damping, w: phase
uniform vec4 u_pointer;  // x: screenX, y: screenY, z: strength, w: polarity
uniform vec3 u_bg;
uniform vec3 u_ink;
uniform vec3 u_grid;
uniform vec3 u_spectrum[5];
uniform vec2 u_mode;     // x: isLight (0/1), y: scrollProgress

out vec4 fragColor;

const float TAU = 6.28318530718;

vec2 perp(vec2 v) { return vec2(-v.y, v.x); }

bool inRect(vec4 r, vec2 pt) {
  vec2 d = pt - r.xy;
  return r.z > 2.0 && r.w > 2.0 && all(greaterThanEqual(d, vec2(0.0))) && all(lessThan(d, r.zw));
}

float pdist(float v) {
  return abs(fract(v + 0.5) - 0.5);
}

float stripe(float v, float w, float feather) {
  return 1.0 - smoothstep(w, w + feather, pdist(v));
}

float ringMask(float r, float at, float w, float px) {
  return 1.0 - smoothstep(w * px, (w + 0.9) * px, abs(r - at));
}

float crossTicks(vec2 screen) {
  vec2 cell = abs(mod(screen + 18.0, 36.0) - 18.0);
  float arm = min(max(cell.x, cell.y * 4.0), max(cell.x * 4.0, cell.y));
  return 1.0 - smoothstep(1.2, 2.3, arm);
}

float hash21(vec2 c) {
  vec3 p = fract(vec3(c.xyx) * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

vec3 sampleSpectrum(float idx) {
  float s = mod(idx, 5.0);
  int i = int(floor(s));
  return mix(u_spectrum[i], u_spectrum[(i + 1) % 5], smoothstep(0.18, 0.84, fract(s)));
}

void main() {
  vec2 screen = vec2(gl_FragCoord.x / max(1.0, u_resolution.x), 1.0 - gl_FragCoord.y / max(1.0, u_resolution.y)) * u_view;
  float crossG = crossTicks(screen);
  float lightFlag = u_mode.x;

  vec4 rect = vec4(0.0);
  int portKind = 0;
  if (inRect(u_heroRect, screen)) {
    rect = u_heroRect;
    portKind = 1;
  } else if (inRect(u_tuningRect, screen)) {
    rect = u_tuningRect;
    portKind = 2;
  } else if (inRect(u_proxyRect, screen)) {
    rect = u_proxyRect;
    portKind = 3;
  }

  if (portKind == 0) {
    float alpha = mix(0.28, 0.18, lightFlag) * crossG;
    fragColor = vec4(u_grid * alpha, alpha);
    return;
  }

  vec2 uv = (screen - rect.xy) / max(rect.zw, vec2(1.0));
  vec2 p = (uv * 2.0 - 1.0) * vec2(1.0, -1.0);
  float radius = length(p);
  float px = 2.0 * u_view.x / max(1.0, rect.z * max(1.0, u_resolution.x));

  if (radius > 0.985) {
    float alpha = mix(0.32, 0.20, lightFlag) * crossG;
    fragColor = vec4(u_grid * alpha, alpha);
    return;
  }

  float fluxGain = u_params.x;
  float harmonics = u_params.y;
  float damping = u_params.z;
  float phase = u_params.w;
  float polarity = u_pointer.w;

  // Pointer-coupled subtle dipole distortion inside the active viewport.
  vec2 ptrLocal = ((u_pointer.xy - rect.xy) / max(rect.zw, vec2(1.0)) * 2.0 - 1.0) * vec2(1.0, -1.0);
  vec2 ptrDelta = p - ptrLocal;
  float ptrDist2 = dot(ptrDelta, ptrDelta) + 0.045;
  float ptrWeight = u_pointer.z * exp(-ptrDist2 * 3.8);
  vec2 warpedP = p + perp(ptrDelta) * (ptrWeight * 0.085) + ptrDelta * (ptrWeight * 0.035);

  // Optical instrumentation rings and polar ticks.
  float angle = atan(p.y, p.x);
  float angleTurn = angle / TAU;
  float guides = ringMask(radius, 0.972, 0.45, px) * 0.72;
  guides += ringMask(radius, 0.940, 0.55, px) * stripe(angleTurn * 96.0, 0.16, 0.12) * 0.78;
  guides += ringMask(radius, 0.810, 0.40, px) * stripe(angleTurn * 48.0, 0.15, 0.16) * 0.52;
  guides += ringMask(radius, 0.520, 0.38, px) * stripe(angleTurn * 32.0, 0.17, 0.14) * 0.34;
  float axisLine = 1.0 - smoothstep(px * 0.25, px * 1.15, min(abs(p.x), abs(p.y)));
  guides += axisLine * stripe(max(abs(p.x), abs(p.y)) * 28.0, 0.12, 0.12) * 0.30;

  vec3 color = mix(u_bg, u_grid, crossG * mix(0.28, 0.24, lightFlag));
  color = mix(color, mix(u_grid, u_ink, mix(0.26, 0.34, lightFlag)), clamp(guides, 0.0, 0.9));

  // Complex logarithmic quadrupole potential + multipole harmonic perturbation.
  vec2 d0 = warpedP - u_poles[0];
  vec2 d1 = warpedP - u_poles[1];
  vec2 d2 = warpedP - u_poles[2];
  vec2 d3 = warpedP - u_poles[3];
  vec4 r2 = max(vec4(dot(d0, d0), dot(d1, d1), dot(d2, d2), dot(d3, d3)), vec4(0.000035));
  vec4 charges = vec4(1.0, -1.0, 1.0, -1.0) * polarity;

  float harmonicWave = 0.075 * fluxGain * pow(clamp(radius, 0.0, 1.0), 1.6) * cos(harmonics * angle - phase * 1.5);
  float potential = (0.5 * dot(charges, log(r2)) + harmonicWave) * fluxGain;
  float stream = dot(charges, vec4(atan(d0.y, d0.x), atan(d1.y, d1.x), atan(d2.y, d2.x), atan(d3.y, d3.x)));
  vec2 grad = ((d0 / r2.x - d1 / r2.y + d2 / r2.z - d3 / r2.w) * polarity) * fluxGain;
  float gradMag = length(grad);

  // Ambient magnetic halo around the saddle and poles.
  float saddleGlow = exp(-radius * 2.2) * (0.14 + 0.12 * fluxGain);
  vec3 haloTint = sampleSpectrum(1.2 + u_mode.y * 2.0 + phase * 0.45);
  color = mix(color, haloTint, saddleGlow * mix(0.42, 0.14, lightFlag));

  // Layer 1: Equipotential contours with harmonic shimmer (taper cleanly into the central saddle null).
  float saddleTaper = smoothstep(0.14, 0.72, gradMag);
  float contourFreq = 3.6 + harmonics * 0.45;
  float contour = potential * contourFreq;
  float contourSlope = gradMag * contourFreq * px;
  float cLine = stripe(contour, clamp(contourSlope * 0.44, 0.016, 0.115), 0.048);
  float cDash = stripe((stream / TAU) * (24.0 + harmonics * 4.0) + potential * 0.35 - phase / TAU, 0.15, 0.14);
  float cWeight = cLine * saddleTaper * mix(0.32, 1.0, cDash) * (1.0 - smoothstep(0.30, 0.72, contourSlope)) * mix(0.64, 0.56, lightFlag);
  vec3 cCol = sampleSpectrum(floor(contour + 0.5) * 0.72 + phase * 0.8);
  color = mix(color, cCol, cWeight);

  // Layer 2: Helical phase-sheared streamlines (22 closed bands).
  float bands = 22.0;
  float shear = (0.56 - damping * 0.36) * polarity;
  float flow = (stream + shear * potential) * (bands / TAU);
  float flowSlope = length(perp(grad) + shear * grad) * (bands / TAU) * px;
  float bandIdx = mod(floor(flow + 0.5), bands);
  float arcCoord = potential * (12.0 + fluxGain * 7.0) + bandIdx * 0.381 - phase / TAU;
  float dash = stripe(arcCoord, 0.24, 0.075);
  float streamLine = stripe(flow, clamp(flowSlope * 0.62, 0.024, 0.128), clamp(flowSlope * 0.60, 0.016, 0.078));
  float sWeight = streamLine * saddleTaper * mix(0.10, 1.0, dash) * (1.0 - smoothstep(0.35, 0.80, flowSlope));
  vec3 flowCol = sampleSpectrum(bandIdx * 0.55 + phase * 0.82 + 0.18 * cos(potential * 1.4));
  color = mix(color, flowCol, clamp(sWeight * mix(0.95, 0.88, lightFlag), 0.0, 1.0));

  // Crisp optical saddle-null reticle right at z = 0.
  float nullRing = ringMask(radius, 0.042, 0.65, px) * 0.85 + ringMask(radius, 0.084, 0.42, px) * 0.42;
  color = mix(color, mix(u_spectrum[0], u_ink, 0.35), clamp(nullRing, 0.0, 0.9));

  // Layer 3: Harmonic interference wave ripples (modulated by pointer & harmonics).
  float ripple = sin(radius * (16.0 + harmonics * 3.5) - phase * 2.0 + harmonics * angle * 0.5);
  float rippleMask = smoothstep(0.84, 0.985, abs(ripple)) * exp(-abs(radius - 0.62) * 3.6);
  vec3 rippleCol = sampleSpectrum(harmonics * 0.65 + radius * 3.0);
  color = mix(color, rippleCol, rippleMask * mix(0.28, 0.16, lightFlag));

  // Layer 4: Spark terminals near outer aperture + tangent magnetic shards around nearest pole.
  float terminal = step(0.86, radius) * stripe(arcCoord, 0.055, 0.06) * step(0.80, hash21(vec2(bandIdx, floor(arcCoord + 0.5))));
  color = mix(color, u_ink, streamLine * terminal * 0.85);

  // Nearest pole crisp optical reticle (+ / - polarity sign).
  int nearest = r2.x < r2.y ? 0 : 1;
  if (r2.z < r2[nearest]) nearest = 2;
  if (r2.w < r2[nearest]) nearest = 3;
  vec2 pole = u_poles[nearest];
  vec2 offset = p - pole;
  float charge = charges[nearest];
  float pDist = length(offset);

  // Subtle calibration reticle extra emphasis in Proxy port (portKind == 3).
  if (portKind == 3) {
    float focusRing = ringMask(radius, 0.34, 0.55, px) * 0.72 + ringMask(radius, 0.68, 0.45, px) * 0.46;
    color = mix(color, u_spectrum[0], clamp(focusRing, 0.0, 0.75));
  }

  float poleMarker = ringMask(pDist, 0.028, 0.80, px);
  poleMarker += ringMask(pDist, 0.054, 0.48, px) * stripe(atan(offset.y, offset.x) * (8.0 / TAU), 0.15, 0.12) * 0.65;
  float hBar = step(abs(offset.x), 0.011) * (1.0 - smoothstep(px * 0.35, px * 1.05, abs(offset.y)));
  float vBar = step(abs(offset.y), 0.011) * (1.0 - smoothstep(px * 0.35, px * 1.05, abs(offset.x)));
  poleMarker += max(hBar, vBar * step(0.0, charge));

  color = mix(color, u_bg, 1.0 - smoothstep(0.018, 0.023, pDist));
  vec3 poleTint = mix(charge > 0.0 ? u_spectrum[0] : u_spectrum[3], u_ink, mix(0.45, 0.15, lightFlag));
  color = mix(color, poleTint, clamp(poleMarker, 0.0, 1.0));

  // Pointer optical ring when active.
  if (u_pointer.z > 0.05 && length(ptrLocal) < 0.96) {
    float ptrRing = ringMask(length(ptrDelta), 0.085, 0.55, px) * u_pointer.z * 0.65;
    color = mix(color, u_spectrum[1], ptrRing);
  }

  fragColor = vec4(color, 1.0);
}`;

const STAGE1_BACKDROP_FS = `#version 300 es
precision highp float;

uniform vec2 u_resolution;
uniform vec2 u_view;
uniform vec4 u_activeRect;
uniform vec2 u_poles[4];
uniform vec4 u_params;   // x: fluxGain, y: harmonics, z: damping, w: phase
uniform vec3 u_bg;
uniform vec3 u_ink;
uniform vec3 u_grid;
uniform vec3 u_spectrum[5];
uniform vec2 u_mode;     // x: isLight, y: scrollProgress

out vec4 fragColor;

const float TAU = 6.28318530718;

float pdist(float v) { return abs(fract(v + 0.5) - 0.5); }
float stripe(float v, float w, float feather) { return 1.0 - smoothstep(w, w + feather, pdist(v)); }
float ringMask(float r, float at, float w, float px) { return 1.0 - smoothstep(w * px, (w + 0.9) * px, abs(r - at)); }
float crossTicks(vec2 screen) {
  vec2 cell = abs(mod(screen + 18.0, 36.0) - 18.0);
  float arm = min(max(cell.x, cell.y * 4.0), max(cell.x * 4.0, cell.y));
  return 1.0 - smoothstep(1.2, 2.3, arm);
}

void main() {
  vec2 screen = vec2(gl_FragCoord.x / max(1.0, u_resolution.x), 1.0 - gl_FragCoord.y / max(1.0, u_resolution.y)) * u_view;
  float crossG = crossTicks(screen);
  float lightFlag = u_mode.x;

  vec2 d = screen - u_activeRect.xy;
  bool inside = u_activeRect.z > 2.0 && u_activeRect.w > 2.0 &&
    all(greaterThanEqual(d, vec2(0.0))) && all(lessThan(d, u_activeRect.zw));

  if (!inside) {
    float alpha = mix(0.24, 0.16, lightFlag) * crossG;
    fragColor = vec4(u_grid * alpha, alpha);
    return;
  }

  vec2 uv = d / max(u_activeRect.zw, vec2(1.0));
  vec2 p = (uv * 2.0 - 1.0) * vec2(1.0, -1.0);
  float radius = length(p);
  float px = 2.0 * u_view.x / max(1.0, u_activeRect.z * max(1.0, u_resolution.x));

  if (radius > 0.985) {
    float alpha = mix(0.26, 0.18, lightFlag) * crossG;
    fragColor = vec4(u_grid * alpha, alpha);
    return;
  }

  float angleTurn = atan(p.y, p.x) / TAU;
  float guides = ringMask(radius, 0.972, 0.5, px) * 0.78;
  guides += ringMask(radius, 0.935, 0.5, px) * stripe(angleTurn * 72.0, 0.16, 0.12) * 0.65;
  guides += ringMask(radius, 0.640, 0.4, px) * stripe(angleTurn * 36.0, 0.16, 0.14) * 0.36;
  guides += ringMask(radius, 0.320, 0.4, px) * 0.32;
  float axisLine = 1.0 - smoothstep(px * 0.25, px * 1.1, min(abs(p.x), abs(p.y)));
  guides += axisLine * stripe(max(abs(p.x), abs(p.y)) * 24.0, 0.12, 0.12) * 0.26;

  vec3 color = mix(u_bg, u_grid, crossG * mix(0.26, 0.22, lightFlag));
  color = mix(color, mix(u_grid, u_ink, 0.28), clamp(guides, 0.0, 0.85));

  // Soft quadrupole field ambient glow behind instanced 3D dipole array.
  vec2 d0 = p - u_poles[0];
  vec2 d1 = p - u_poles[1];
  vec2 d2 = p - u_poles[2];
  vec2 d3 = p - u_poles[3];
  vec4 r2 = max(vec4(dot(d0, d0), dot(d1, d1), dot(d2, d2), dot(d3, d3)), vec4(0.002));
  float poleGlow = exp(-min(r2.x, r2.z) * 14.0) * 0.45;
  float negGlow = exp(-min(r2.y, r2.w) * 14.0) * 0.45;
  color = mix(color, u_spectrum[0], poleGlow * mix(0.45, 0.22, lightFlag));
  color = mix(color, u_spectrum[3], negGlow * mix(0.45, 0.22, lightFlag));

  fragColor = vec4(color, 1.0);
}`;

const STAGE1_MESH_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec4 aInstance; // x, y (in unit disc), ringNorm, seed

uniform vec2 u_view;
uniform vec4 u_activeRect;
uniform vec2 u_poles[4];
uniform vec4 u_params;   // x: fluxGain, y: harmonics, z: damping, w: phase
uniform vec4 u_pointer;  // x: screenX, y: screenY, z: strength, w: polarity

out vec3 vNormal;
out float vTone;
out float vEnergy;

void main() {
  if (u_activeRect.z <= 2.0 || u_activeRect.w <= 2.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vNormal = vec3(0.0, 0.0, 1.0);
    vTone = 0.0;
    vEnergy = 0.0;
    return;
  }

  float fluxGain = u_params.x;
  float harmonics = u_params.y;
  float damping = u_params.z;
  float phase = u_params.w;
  float polarity = u_pointer.w;

  vec2 instP = aInstance.xy;
  vec2 d0 = instP - u_poles[0];
  vec2 d1 = instP - u_poles[1];
  vec2 d2 = instP - u_poles[2];
  vec2 d3 = instP - u_poles[3];
  vec4 r2 = max(vec4(dot(d0, d0), dot(d1, d1), dot(d2, d2), dot(d3, d3)), vec4(0.012));

  // Analytical magnetic field vector B = grad W(z) + harmonic multipole swirl.
  vec2 grad = (d0 / r2.x - d1 / r2.y + d2 / r2.z - d3 / r2.w) * polarity;
  float instAngle = atan(instP.y, instP.x);
  float harmKick = 0.35 * sin(harmonics * instAngle - phase * 1.5);
  vec2 fieldVec = grad + vec2(-grad.y, grad.x) * (0.42 - damping * 0.25 + harmKick * 0.3);

  // Pointer local deflection.
  vec2 ptrLocal = ((u_pointer.xy - u_activeRect.xy) / max(u_activeRect.zw, vec2(1.0)) * 2.0 - 1.0) * vec2(1.0, -1.0);
  vec2 toPtr = instP - ptrLocal;
  float ptrInfluence = u_pointer.z * exp(-dot(toPtr, toPtr) * 4.5);
  fieldVec += normalize(toPtr + vec2(0.0001)) * ptrInfluence * 3.5;

  float fieldMag = length(fieldVec);
  float yaw = atan(fieldVec.y, fieldVec.x);
  float energy = clamp(log(1.0 + fieldMag * 0.45) * fluxGain * 0.55, 0.15, 1.35);
  float pitch = 0.28 + 0.38 * sin(phase * 1.4 + aInstance.w * 6.2831 + harmonics * instAngle * 0.5) * (1.15 - damping * 0.4);

  // Scale needle length & thickness by local magnetic field strength.
  float baseScale = mix(0.036, 0.056, clamp(energy, 0.0, 1.0));
  vec3 local = vec3(aPos.x * baseScale * (0.95 + 0.35 * fluxGain), aPos.y * baseScale * 0.65, aPos.z * baseScale * 0.65);

  // Rotate by pitch (around Y) then yaw (around Z) in magnetic plane.
  float cp = cos(pitch), sp = sin(pitch);
  vec3 p1 = vec3(local.x * cp + local.z * sp, local.y, -local.x * sp + local.z * cp);
  vec3 n1 = vec3(aNorm.x * cp + aNorm.z * sp, aNorm.y, -aNorm.x * sp + aNorm.z * cp);

  float cy = cos(yaw), sy = sin(yaw);
  vec3 p2 = vec3(p1.x * cy - p1.y * sy, p1.x * sy + p1.y * cy, p1.z);
  vNormal = normalize(vec3(n1.x * cy - n1.y * sy, n1.x * sy + n1.y * cy, n1.z));

  vec2 discPos = instP + p2.xy;
  // Map disc [-1, 1] into u_activeRect CSS pixels, then to WebGL NDC [-1, 1].
  vec2 rectUv = vec2(discPos.x * 0.5 + 0.5, 0.5 - discPos.y * 0.5);
  vec2 screenPos = u_activeRect.xy + rectUv * u_activeRect.zw;
  vec2 ndc = vec2(
    (screenPos.x / max(1.0, u_view.x)) * 2.0 - 1.0,
    1.0 - (screenPos.y / max(1.0, u_view.y)) * 2.0
  );

  // Keep Z cleanly inside [-0.9, 0.9] depth clip range.
  float depth = clamp(0.1 - p2.z * 2.4 - energy * 0.12, -0.85, 0.85);
  gl_Position = vec4(ndc, depth, 1.0);
  vTone = fract((yaw / 6.2831853) + 1.0 + phase * 0.12 + aInstance.z * 0.35);
  vEnergy = energy;
}`;

const STAGE1_MESH_FS = `#version 300 es
precision highp float;

in vec3 vNormal;
in float vTone;
in float vEnergy;

uniform vec3 u_ink;
uniform vec3 u_spectrum[5];
uniform vec2 u_mode; // x: isLight, y: scrollProgress

out vec4 fragColor;

vec3 sampleSpectrum(float idx) {
  float s = mod(idx, 5.0);
  int i = int(floor(s));
  return mix(u_spectrum[i], u_spectrum[(i + 1) % 5], smoothstep(0.18, 0.84, fract(s)));
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 L1 = normalize(vec3(0.58, 0.72, 0.82));
  vec3 L2 = normalize(vec3(-0.65, -0.45, 0.65));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L1 + V);

  float diff = max(dot(N, L1), 0.0) * 0.82 + max(dot(N, L2), 0.0) * 0.28;
  float spec = pow(max(dot(N, H), 0.0), 34.0) * (0.45 + 0.35 * vEnergy);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.4) * 0.34;

  vec3 baseCol = sampleSpectrum(vTone * 5.0);
  float lightFlag = u_mode.x;
  vec3 ambient = mix(vec3(0.14, 0.19, 0.28), baseCol * 0.58, lightFlag);
  vec3 col = mix(ambient, baseCol, 0.48 + 0.42 * diff) + mix(u_ink, vec3(1.0), 0.5) * (spec + rim * (1.0 - lightFlag * 0.55));
  fragColor = vec4(col, 0.98);
}`;

function buildDipoleNeedleGeometry(): Float32Array {
  // Elongated 3D magnetic dipole needle oriented along +X: 12 triangles (36 vertices), interleaved [px,py,pz, nx,ny,nz].
  const tip: [number, number, number] = [1.05, 0.0, 0.0];
  const tail: [number, number, number] = [-0.72, 0.0, 0.0];
  const shoulder: Array<[number, number, number]> = [];
  const sides = 6;
  for (let i = 0; i < sides; i += 1) {
    const a = (i / sides) * Math.PI * 2;
    shoulder.push([0.14, Math.cos(a) * 0.26, Math.sin(a) * 0.26]);
  }
  const out: number[] = [];
  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
  ) => {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    out.push(...a, nx, ny, nz, ...b, nx, ny, nz, ...c, nx, ny, nz);
  };
  for (let i = 0; i < sides; i += 1) {
    const curr = shoulder[i]!;
    const next = shoulder[(i + 1) % sides]!;
    pushTri(tip, curr, next);
    pushTri(tail, next, curr);
  }
  return new Float32Array(out);
}

function buildDipoleInstanceBuffer(count: number): Float32Array {
  // Golden-angle Vogel spiral packing inside unit magnetic aperture (r <= 0.88).
  const data = new Float32Array(count * 4);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i += 1) {
    const t = (i + 0.5) / count;
    const r = Math.sqrt(t) * 0.875;
    const theta = i * goldenAngle;
    data[i * 4 + 0] = Math.cos(theta) * r;
    data[i * 4 + 1] = Math.sin(theta) * r;
    data[i * 4 + 2] = r;
    data[i * 4 + 3] = (i * 0.6180339887) % 1;
  }
  return data;
}

function compileProgram(
  gl: WebGL2RenderingContext,
  vsSrc: string,
  fsSrc: string,
): { program: WebGLProgram; vs: WebGLShader; fs: WebGLShader } | null {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!vs || !fs || !program) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    if (program) gl.deleteProgram(program);
    return null;
  }
  gl.shaderSource(vs, vsSrc);
  gl.compileShader(vs);
  gl.shaderSource(fs, fsSrc);
  gl.compileShader(fs);
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS) || !gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  return { program, vs, fs };
}

export function disposeQuadrupoleGpuResources(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  res: QuadrupoleGpuResources | null,
): void {
  if (!res) return;
  const gl2 =
    typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext
      ? gl
      : null;

  if (res.kind === 'shader_single_pass') {
    if (gl2) {
      gl2.bindVertexArray(null);
      gl2.deleteVertexArray(res.vao);
    }
    gl.deleteProgram(res.program);
    gl.deleteShader(res.vs);
    gl.deleteShader(res.fs);
    return;
  }

  if (gl2) {
    gl2.bindVertexArray(null);
    gl2.deleteVertexArray(res.backdropVao);
    gl2.deleteVertexArray(res.meshVao);
  }
  gl.deleteBuffer(res.geoBuffer);
  gl.deleteBuffer(res.instanceBuffer);
  gl.deleteProgram(res.backdropProgram);
  gl.deleteShader(res.backdropVs);
  gl.deleteShader(res.backdropFs);
  gl.deleteProgram(res.meshProgram);
  gl.deleteShader(res.meshVs);
  gl.deleteShader(res.meshFs);
}

export function createQuadrupoleGpuResources(
  gl: WebGL2RenderingContext,
  tier: QuadrupoleBudgetTier,
): QuadrupoleGpuResources | null {
  if (tier === 'shader_single_pass') {
    const compiled = compileProgram(gl, FULLSCREEN_VS, STAGE0_FS);
    const vao = gl.createVertexArray();
    if (!compiled || !vao) {
      if (compiled) {
        gl.deleteProgram(compiled.program);
        gl.deleteShader(compiled.vs);
        gl.deleteShader(compiled.fs);
      }
      if (vao) gl.deleteVertexArray(vao);
      return null;
    }
    const { program } = compiled;
    return {
      kind: 'shader_single_pass',
      program,
      vs: compiled.vs,
      fs: compiled.fs,
      vao,
      uniforms: {
        resolution: gl.getUniformLocation(program, 'u_resolution'),
        view: gl.getUniformLocation(program, 'u_view'),
        heroRect: gl.getUniformLocation(program, 'u_heroRect'),
        tuningRect: gl.getUniformLocation(program, 'u_tuningRect'),
        proxyRect: gl.getUniformLocation(program, 'u_proxyRect'),
        poles: gl.getUniformLocation(program, 'u_poles[0]'),
        params: gl.getUniformLocation(program, 'u_params'),
        pointer: gl.getUniformLocation(program, 'u_pointer'),
        bg: gl.getUniformLocation(program, 'u_bg'),
        ink: gl.getUniformLocation(program, 'u_ink'),
        grid: gl.getUniformLocation(program, 'u_grid'),
        spectrum: gl.getUniformLocation(program, 'u_spectrum[0]'),
        mode: gl.getUniformLocation(program, 'u_mode'),
      },
    };
  }

  const backdrop = compileProgram(gl, FULLSCREEN_VS, STAGE1_BACKDROP_FS);
  const mesh = compileProgram(gl, STAGE1_MESH_VS, STAGE1_MESH_FS);
  const backdropVao = gl.createVertexArray();
  const meshVao = gl.createVertexArray();
  const geoBuffer = gl.createBuffer();
  const instanceBuffer = gl.createBuffer();

  if (!backdrop || !mesh || !backdropVao || !meshVao || !geoBuffer || !instanceBuffer) {
    if (backdrop) {
      gl.deleteProgram(backdrop.program);
      gl.deleteShader(backdrop.vs);
      gl.deleteShader(backdrop.fs);
    }
    if (mesh) {
      gl.deleteProgram(mesh.program);
      gl.deleteShader(mesh.vs);
      gl.deleteShader(mesh.fs);
    }
    if (backdropVao) gl.deleteVertexArray(backdropVao);
    if (meshVao) gl.deleteVertexArray(meshVao);
    if (geoBuffer) gl.deleteBuffer(geoBuffer);
    if (instanceBuffer) gl.deleteBuffer(instanceBuffer);
    return null;
  }

  const geoData = buildDipoleNeedleGeometry();
  const instData = buildDipoleInstanceBuffer(QUADRUPOLE_INSTANCE_COUNT);

  gl.bindVertexArray(meshVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, geoBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, geoData, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);

  gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, instData, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 16, 0);
  gl.vertexAttribDivisor(2, 1);

  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);

  return {
    kind: 'instanced_mesh',
    backdropProgram: backdrop.program,
    backdropVs: backdrop.vs,
    backdropFs: backdrop.fs,
    backdropVao,
    backdropUniforms: {
      resolution: gl.getUniformLocation(backdrop.program, 'u_resolution'),
      view: gl.getUniformLocation(backdrop.program, 'u_view'),
      activeRect: gl.getUniformLocation(backdrop.program, 'u_activeRect'),
      poles: gl.getUniformLocation(backdrop.program, 'u_poles[0]'),
      params: gl.getUniformLocation(backdrop.program, 'u_params'),
      bg: gl.getUniformLocation(backdrop.program, 'u_bg'),
      ink: gl.getUniformLocation(backdrop.program, 'u_ink'),
      grid: gl.getUniformLocation(backdrop.program, 'u_grid'),
      spectrum: gl.getUniformLocation(backdrop.program, 'u_spectrum[0]'),
      mode: gl.getUniformLocation(backdrop.program, 'u_mode'),
    },
    meshProgram: mesh.program,
    meshVs: mesh.vs,
    meshFs: mesh.fs,
    meshVao,
    geoBuffer,
    instanceBuffer,
    vertexCount: QUADRUPOLE_TRIS_PER_DIPOLE * 3,
    instanceCount: QUADRUPOLE_INSTANCE_COUNT,
    meshUniforms: {
      view: gl.getUniformLocation(mesh.program, 'u_view'),
      activeRect: gl.getUniformLocation(mesh.program, 'u_activeRect'),
      poles: gl.getUniformLocation(mesh.program, 'u_poles[0]'),
      params: gl.getUniformLocation(mesh.program, 'u_params'),
      pointer: gl.getUniformLocation(mesh.program, 'u_pointer'),
      ink: gl.getUniformLocation(mesh.program, 'u_ink'),
      spectrum: gl.getUniformLocation(mesh.program, 'u_spectrum[0]'),
      mode: gl.getUniformLocation(mesh.program, 'u_mode'),
    },
  };
}

function computeVisiblePortsScissor(
  canvas: HTMLCanvasElement,
  viewWidth: number,
  viewHeight: number,
  rects: ReadonlyArray<readonly [number, number, number, number]>,
): [number, number, number, number] | null {
  const scaleX = canvas.width / Math.max(1, viewWidth);
  const scaleY = canvas.height / Math.max(1, viewHeight);
  let minX = canvas.width;
  let minY = canvas.height;
  let maxX = 0;
  let maxY = 0;
  for (const [rx, ry, rw, rh] of rects) {
    if (rw <= 2 || rh <= 2) continue;
    const x0 = Math.max(0, Math.floor(rx * scaleX) - 2);
    const x1 = Math.min(canvas.width, Math.ceil((rx + rw) * scaleX) + 2);
    const topY = Math.max(0, Math.floor(ry * scaleY) - 2);
    const botY = Math.min(canvas.height, Math.ceil((ry + rh) * scaleY) + 2);
    if (x1 <= x0 || botY <= topY) continue;
    // WebGL scissor Y origin is bottom-left.
    const y0 = canvas.height - botY;
    const y1 = canvas.height - topY;
    if (x0 < minX) minX = x0;
    if (x1 > maxX) maxX = x1;
    if (y0 < minY) minY = y0;
    if (y1 > maxY) maxY = y1;
  }
  const w = maxX - minX;
  const h = maxY - minY;
  return w > 0 && h > 0 ? [minX, minY, w, h] : null;
}

export function renderQuadrupoleGpuFrame(
  gl: WebGL2RenderingContext,
  canvas: HTMLCanvasElement,
  res: QuadrupoleGpuResources,
  state: QuadrupoleRenderFrameState,
): { drawCalls: number; triangles: number } {
  gl.disable(gl.SCISSOR_TEST);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  const isLightNum = state.palette.isLight ? 1.0 : 0.0;

  if (res.kind === 'shader_single_pass') {
    const scissor = computeVisiblePortsScissor(canvas, state.viewWidth, state.viewHeight, [
      state.heroRect,
      state.tuningRect,
      state.proxyRect,
    ]);
    if (scissor) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(scissor[0], scissor[1], scissor[2], scissor[3]);
    }
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(res.program);
    gl.bindVertexArray(res.vao);
    const u = res.uniforms;
    gl.uniform2f(u.resolution, canvas.width, canvas.height);
    gl.uniform2f(u.view, state.viewWidth, state.viewHeight);
    gl.uniform4fv(u.heroRect, state.heroRect);
    gl.uniform4fv(u.tuningRect, state.tuningRect);
    gl.uniform4fv(u.proxyRect, state.proxyRect);
    gl.uniform2fv(u.poles, state.poles);
    gl.uniform4f(u.params, state.fluxGain, state.harmonics, state.damping, state.phase);
    gl.uniform4f(u.pointer, state.pointerX, state.pointerY, state.pointerStrength, state.polarity);
    gl.uniform3fv(u.bg, state.palette.bg);
    gl.uniform3fv(u.ink, state.palette.ink);
    gl.uniform3fv(u.grid, state.palette.grid);
    gl.uniform3fv(u.spectrum, state.palette.spectrum);
    gl.uniform2f(u.mode, isLightNum, state.scrollProgress);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.disable(gl.SCISSOR_TEST);
    return { drawCalls: 1, triangles: 1 };
  }

  // Stage 1 Pass 1: optical backdrop & polar scale inside active viewport (1 draw / 1 tri).
  const stage1Scissor = computeVisiblePortsScissor(canvas, state.viewWidth, state.viewHeight, [
    state.activeRect,
  ]);
  if (stage1Scissor) {
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(stage1Scissor[0], stage1Scissor[1], stage1Scissor[2], stage1Scissor[3]);
  }
  gl.disable(gl.DEPTH_TEST);
  gl.useProgram(res.backdropProgram);
  gl.bindVertexArray(res.backdropVao);
  const bu = res.backdropUniforms;
  gl.uniform2f(bu.resolution, canvas.width, canvas.height);
  gl.uniform2f(bu.view, state.viewWidth, state.viewHeight);
  gl.uniform4fv(bu.activeRect, state.activeRect);
  gl.uniform2fv(bu.poles, state.poles);
  gl.uniform4f(bu.params, state.fluxGain, state.harmonics, state.damping, state.phase);
  gl.uniform3fv(bu.bg, state.palette.bg);
  gl.uniform3fv(bu.ink, state.palette.ink);
  gl.uniform3fv(bu.grid, state.palette.grid);
  gl.uniform3fv(bu.spectrum, state.palette.spectrum);
  gl.uniform2f(bu.mode, isLightNum, state.scrollProgress);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  // Stage 1 Pass 2: 360 instanced 3D magnetic dipole needles (1 draw / 4,320 tris).
  gl.enable(gl.DEPTH_TEST);
  gl.useProgram(res.meshProgram);
  gl.bindVertexArray(res.meshVao);
  const mu = res.meshUniforms;
  gl.uniform2f(mu.view, state.viewWidth, state.viewHeight);
  gl.uniform4fv(mu.activeRect, state.activeRect);
  gl.uniform2fv(mu.poles, state.poles);
  gl.uniform4f(mu.params, state.fluxGain, state.harmonics, state.damping, state.phase);
  gl.uniform4f(mu.pointer, state.pointerX, state.pointerY, state.pointerStrength, state.polarity);
  gl.uniform3fv(mu.ink, state.palette.ink);
  gl.uniform3fv(mu.spectrum, state.palette.spectrum);
  gl.uniform2f(mu.mode, isLightNum, state.scrollProgress);
  gl.drawArraysInstanced(gl.TRIANGLES, 0, res.vertexCount, res.instanceCount);
  gl.bindVertexArray(null);
  gl.disable(gl.SCISSOR_TEST);

  return {
    drawCalls: 2,
    triangles: 1 + res.instanceCount * QUADRUPOLE_TRIS_PER_DIPOLE,
  };
}
