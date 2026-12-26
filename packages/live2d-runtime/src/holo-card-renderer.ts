import {
  assertHoloCardProject,
  HOLO_FOIL_PRESETS,
  type HoloCardProjectV1,
  type HoloFoilPreset,
} from './holo-card-schema.js';

export type HoloCardBackend = 'webgl2' | 'canvas2d';

export interface HoloCardTiltState {
  readonly pointerX: number;
  readonly pointerY: number;
  /** Pitch rotation in degrees around X axis. */
  readonly tiltX: number;
  /** Yaw rotation in degrees around Y axis. */
  readonly tiltY: number;
  /** Specular glare center X in [0, 1]. */
  readonly glareX: number;
  /** Specular glare center Y in [0, 1]. */
  readonly glareY: number;
  /** Diffraction phase shift for foil grating. */
  readonly foilPhase: number;
}

export interface HoloLayerParallaxOffset {
  readonly dx: number;
  readonly dy: number;
  readonly scale: number;
}

export interface HoloFoilShaderParams {
  readonly preset: HoloFoilPreset;
  readonly modeIndex: 0 | 1 | 2 | 3;
  readonly label: string;
  readonly rainbowSpread: number;
  readonly metalTint: readonly [number, number, number];
  readonly scanlineFreq: number;
  readonly glareSharpness: number;
  readonly glareIntensity: number;
  readonly grainAmount: number;
}

export interface HoloCardStageOptions {
  readonly preferCanvas2d?: boolean;
  readonly onBackendChange?: (backend: HoloCardBackend) => void;
  readonly loadImage?: (dataUri: string) => Promise<CanvasImageSource>;
}

export interface HoloCardStage {
  readonly canvas: HTMLCanvasElement;
  readonly backend: HoloCardBackend;
  readonly ready: Promise<void>;
  setTilt(pointerX: number, pointerY: number): HoloCardTiltState;
  setFoilPreset(preset: HoloFoilPreset): void;
  setDepthParallax(depthParallax: number): void;
  renderFrame(timeSec?: number): HoloCardTiltState;
  getTiltState(): HoloCardTiltState;
  getProject(): HoloCardProjectV1;
  destroy(): void;
}

const FOIL_PRESET_TABLE: Record<HoloFoilPreset, HoloFoilShaderParams> = {
  'prism-rainbow': {
    preset: 'prism-rainbow',
    modeIndex: 0,
    label: '全息棱镜虹彩',
    rainbowSpread: 1.35,
    metalTint: [0.95, 0.98, 1.0],
    scanlineFreq: 56,
    glareSharpness: 1.0,
    glareIntensity: 0.92,
    grainAmount: 0.03,
  },
  'gold-etch': {
    preset: 'gold-etch',
    modeIndex: 1,
    label: '烫金精雕蚀刻',
    rainbowSpread: 0.28,
    metalTint: [1.0, 0.84, 0.44],
    scanlineFreq: 92,
    glareSharpness: 1.35,
    glareIntensity: 0.88,
    grainAmount: 0.04,
  },
  'cyber-scan': {
    preset: 'cyber-scan',
    modeIndex: 2,
    label: '赛博激光扫频',
    rainbowSpread: 0.72,
    metalTint: [0.22, 0.94, 1.0],
    scanlineFreq: 120,
    glareSharpness: 1.5,
    glareIntensity: 0.95,
    grainAmount: 0.05,
  },
  'matte-museum': {
    preset: 'matte-museum',
    modeIndex: 3,
    label: '美术馆哑光典藏',
    rainbowSpread: 0.08,
    metalTint: [0.92, 0.90, 0.86],
    scanlineFreq: 24,
    glareSharpness: 0.45,
    glareIntensity: 0.34,
    grainAmount: 0.075,
  },
};

export function getHoloFoilPresetParams(preset: HoloFoilPreset): HoloFoilShaderParams {
  if (!(HOLO_FOIL_PRESETS as readonly string[]).includes(preset)) {
    throw new Error('INVALID_HOLO_CARD: unsupported foilPreset ' + String(preset));
  }
  return FOIL_PRESET_TABLE[preset];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function computeHoloTiltState(
  pointerX: number,
  pointerY: number,
  project: Pick<HoloCardProjectV1, 'tiltMaxDeg'>,
  foilPhase = 0,
): HoloCardTiltState {
  const px = Number.isFinite(pointerX) ? clamp(pointerX, -1, 1) : 0;
  const py = Number.isFinite(pointerY) ? clamp(pointerY, -1, 1) : 0;
  const maxDeg = Number.isFinite(project.tiltMaxDeg) ? clamp(project.tiltMaxDeg, 0, 45) : 18;
  const phase = Number.isFinite(foilPhase) ? foilPhase : 0;
  return {
    pointerX: px,
    pointerY: py,
    tiltX: -py * maxDeg,
    tiltY: px * maxDeg,
    glareX: clamp(0.5 + px * 0.42, 0, 1),
    glareY: clamp(0.5 + py * 0.42, 0, 1),
    foilPhase: phase + px * 0.85 - py * 0.55,
  };
}

export function computeLayerParallaxOffset(
  depth: number,
  tilt: Pick<HoloCardTiltState, 'pointerX' | 'pointerY'>,
  depthParallax: number,
): HoloLayerParallaxOffset {
  const d = Number.isFinite(depth) ? clamp(depth, -1, 1) : 0;
  const strength = Number.isFinite(depthParallax) ? clamp(depthParallax, 0, 1) : 0;
  // Maximum planar travel is 6.5% of card dimension at depth=±1, depthParallax=1.
  const travel = d * strength * 0.065;
  const dx = tilt.pointerX * travel || 0;
  const dy = tilt.pointerY * travel || 0;
  // Overscan deeper background layers slightly so card edges never reveal blank seams.
  const scale = 1 + Math.abs(d) * strength * 0.08;
  return { dx, dy, scale };
}

export const HOLO_CARD_VERTEX_SHADER = `#version 300 es
precision highp float;
const vec2 kQuad[4] = vec2[4](
  vec2(-1.0, -1.0),
  vec2( 1.0, -1.0),
  vec2(-1.0,  1.0),
  vec2( 1.0,  1.0)
);
uniform vec2 uOffset;
uniform float uScale;
out vec2 vUv;
out vec2 vCardUv;
void main() {
  vec2 pos = kQuad[gl_VertexID];
  vCardUv = pos * 0.5 + 0.5;
  vec2 uv = vec2(vCardUv.x, 1.0 - vCardUv.y);
  vUv = (uv - 0.5) / max(uScale, 0.001) + 0.5 - uOffset;
  gl_Position = vec4(pos, 0.0, 1.0);
}`;

export const HOLO_CARD_FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform float uOpacity;
uniform int uFoilMode;
uniform float uFoilIntensity;
uniform float uSpecularPower;
uniform vec2 uTiltNorm;
uniform vec2 uGlare;
uniform float uTime;
uniform float uApplyFoil;
uniform vec3 uMetalTint;
uniform float uRainbowSpread;
uniform float uScanlineFreq;
uniform float uGlareIntensity;
uniform float uGrainAmount;
in vec2 vUv;
in vec2 vCardUv;
out vec4 fragColor;

vec3 spectrum(float t) {
  vec3 c = 0.5 + 0.5 * cos(6.2831853 * (t + vec3(0.0, 0.33, 0.67)));
  return c;
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  if (vUv.x < 0.0 || vUv.x > 1.0 || vUv.y < 0.0 || vUv.y > 1.0) discard;
  vec4 base = texture(uTex, vUv);
  float alpha = base.a * uOpacity;
  if (alpha < 0.004) discard;
  vec3 col = base.rgb;

  if (uApplyFoil > 0.5) {
    vec2 uv = vec2(vCardUv.x, 1.0 - vCardUv.y);
    float tiltMag = clamp(length(uTiltNorm), 0.0, 1.4);
    float angleBand = dot(uv - 0.5, normalize(vec2(0.76, 0.65) + uTiltNorm * 0.45));
    float grating = sin((uv.x * 1.4 + uv.y * 0.9) * uScanlineFreq + uTiltNorm.x * 4.5) * 0.5 + 0.5;
    vec2 glareDelta = uv - uGlare;
    float spot = pow(clamp(1.0 - length(glareDelta) * 1.35, 0.0, 1.0), max(2.0, uSpecularPower * 0.16));
    vec2 edgeDist = min(uv, 1.0 - uv);
    float fresnel = pow(clamp(1.0 - min(edgeDist.x, edgeDist.y) * 5.2, 0.0, 1.0), 2.2);
    float microGrain = (hash21(floor(uv * 320.0)) - 0.5) * uGrainAmount;

    vec3 foil = vec3(0.0);
    if (uFoilMode == 0) {
      // prism-rainbow: holographic diffraction grating
      vec3 rainbow = spectrum(angleBand * uRainbowSpread + uTiltNorm.x * 0.55 - uTiltNorm.y * 0.35 + uTime * 0.08);
      foil = rainbow * (0.28 + 0.72 * grating) * (0.35 + 0.65 * tiltMag + 0.45 * spot);
      foil += vec3(1.0) * spot * 0.55;
    } else if (uFoilMode == 1) {
      // gold-etch: brushed metallic gold micro-engraving
      float crossEtch = (sin(uv.x * uScanlineFreq * 1.6) * sin(uv.y * uScanlineFreq * 1.6)) * 0.5 + 0.5;
      float sheen = smoothstep(0.0, 0.9, 1.0 - abs(angleBand - uTiltNorm.x * 0.45) * 2.6);
      foil = uMetalTint * (0.30 + 0.70 * crossEtch) * (0.25 + 0.75 * sheen + 0.6 * spot);
    } else if (uFoilMode == 2) {
      // cyber-scan: neon cyan/violet sweep + scanlines
      float scanBeam = exp(-pow(fract(uv.y - uTime * 0.22 - uTiltNorm.y * 0.25) - 0.5, 2.0) * 90.0);
      float lines = 0.55 + 0.45 * sin(uv.y * uScanlineFreq * 3.14159);
      vec3 neon = mix(uMetalTint, vec3(0.74, 0.30, 1.0), clamp(uv.x + uTiltNorm.x * 0.4, 0.0, 1.0));
      foil = neon * lines * (0.22 + 0.85 * scanBeam + 0.55 * spot + 0.45 * tiltMag);
    } else {
      // matte-museum: restrained archival paper micro-sheen
      float paper = 0.5 + 0.5 * sin((uv.x * 38.0 - uv.y * 22.0) + uTiltNorm.x * 2.0);
      foil = uMetalTint * (0.08 + 0.14 * paper) * (0.35 + 0.65 * spot);
    }

    float foilMask = clamp(uFoilIntensity * uGlareIntensity, 0.0, 1.25);
    col = clamp(col + foil * foilMask * 0.62 + uMetalTint * fresnel * foilMask * 0.22 + microGrain, 0.0, 1.0);
  }

  fragColor = vec4(col, alpha);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('HOLO_WEBGL2_SHADER_ALLOC_FAILED');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || 'compile failed';
    gl.deleteShader(shader);
    throw new Error('HOLO_WEBGL2_SHADER_COMPILE_FAILED: ' + log);
  }
  return shader;
}

function decodeImage(dataUri: string): Promise<CanvasImageSource> {
  return new Promise((resolve, reject) => {
    if (typeof Image !== 'function') {
      reject(new Error('HOLO_IMAGE_LOADER_UNAVAILABLE'));
      return;
    }
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('HOLO_LAYER_DECODE_FAILED'));
    img.src = dataUri;
  });
}

export function createHoloCardStage(
  canvas: HTMLCanvasElement,
  initialProject: HoloCardProjectV1,
  options: HoloCardStageOptions = {},
): HoloCardStage {
  assertHoloCardProject(initialProject);
  let project: HoloCardProjectV1 = structuredClone(initialProject);
  canvas.width = project.width;
  canvas.height = project.height;

  const gl = options.preferCanvas2d
    ? null
    : canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true });
  const ctx2d = gl ? null : canvas.getContext('2d');
  if (!gl && !ctx2d) {
    throw new Error('HOLO_STAGE_CONTEXT_UNAVAILABLE');
  }
  const backend: HoloCardBackend = gl ? 'webgl2' : 'canvas2d';
  options.onBackendChange?.(backend);

  let tiltState = computeHoloTiltState(0, 0, project, 0);
  let destroyed = false;

  const sortedLayers = [...project.roleLayerSource.layers].sort((a, b) => a.depth - b.depth);
  const images = new Map<string, CanvasImageSource>();
  const textures = new Map<string, WebGLTexture>();
  const imageLoader = options.loadImage ?? decodeImage;

  let program: WebGLProgram | null = null;
  let vao: WebGLVertexArrayObject | null = null;
  const uniforms: Record<string, WebGLUniformLocation | null> = {};

  if (gl) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, HOLO_CARD_VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, HOLO_CARD_FRAGMENT_SHADER);
    program = gl.createProgram()!;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) || 'link failed';
      gl.deleteProgram(program);
      throw new Error('HOLO_WEBGL2_LINK_FAILED: ' + log);
    }
    vao = gl.createVertexArray();
    for (const name of [
      'uTex', 'uOffset', 'uScale', 'uOpacity', 'uFoilMode', 'uFoilIntensity',
      'uSpecularPower', 'uTiltNorm', 'uGlare', 'uTime', 'uApplyFoil',
      'uMetalTint', 'uRainbowSpread', 'uScanlineFreq', 'uGlareIntensity', 'uGrainAmount',
    ]) {
      uniforms[name] = gl.getUniformLocation(program, name);
    }
  }

  const ready = Promise.all(
    sortedLayers.map(async (layer) => {
      const img = await imageLoader(layer.dataUri);
      if (destroyed) return;
      images.set(layer.id, img);
      if (gl) {
        const tex = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img as TexImageSource);
        textures.set(layer.id, tex);
      }
    }),
  ).then(() => {
    if (!destroyed) renderFrame(0);
  });

  function renderWebGL(timeSec: number) {
    if (!gl || !program || !vao) return;
    const foil = getHoloFoilPresetParams(project.foilPreset);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(uniforms.uTex!, 0);
    gl.uniform1i(uniforms.uFoilMode!, foil.modeIndex);
    gl.uniform1f(uniforms.uFoilIntensity!, project.foilIntensity);
    gl.uniform1f(uniforms.uSpecularPower!, project.specularPower);
    gl.uniform2f(uniforms.uTiltNorm!, tiltState.pointerX, tiltState.pointerY);
    gl.uniform2f(uniforms.uGlare!, tiltState.glareX, tiltState.glareY);
    gl.uniform1f(uniforms.uTime!, timeSec);
    gl.uniform3f(uniforms.uMetalTint!, foil.metalTint[0], foil.metalTint[1], foil.metalTint[2]);
    gl.uniform1f(uniforms.uRainbowSpread!, foil.rainbowSpread);
    gl.uniform1f(uniforms.uScanlineFreq!, foil.scanlineFreq);
    gl.uniform1f(uniforms.uGlareIntensity!, foil.glareIntensity);
    gl.uniform1f(uniforms.uGrainAmount!, foil.grainAmount);

    for (let i = 0; i < sortedLayers.length; i++) {
      const layer = sortedLayers[i]!;
      const tex = textures.get(layer.id);
      if (!tex) continue;
      const offset = computeLayerParallaxOffset(layer.depth, tiltState, project.depthParallax);
      const applyFoil = layer.role === 'subject' || layer.role === 'foil-mask' || layer.role === 'frame' || i === sortedLayers.length - 1 ? 1.0 : 0.35;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform2f(uniforms.uOffset!, offset.dx, offset.dy);
      gl.uniform1f(uniforms.uScale!, offset.scale);
      gl.uniform1f(uniforms.uOpacity!, layer.opacity);
      gl.uniform1f(uniforms.uApplyFoil!, applyFoil);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.bindVertexArray(null);
  }

  function renderCanvas2d(timeSec: number) {
    if (!ctx2d) return;
    const w = canvas.width;
    const h = canvas.height;
    const foil = getHoloFoilPresetParams(project.foilPreset);
    ctx2d.clearRect(0, 0, w, h);

    for (const layer of sortedLayers) {
      const img = images.get(layer.id);
      if (!img) continue;
      const offset = computeLayerParallaxOffset(layer.depth, tiltState, project.depthParallax);
      const dw = w * offset.scale;
      const dh = h * offset.scale;
      const dx = (w - dw) * 0.5 + offset.dx * w;
      const dy = (h - dh) * 0.5 + offset.dy * h;
      ctx2d.save();
      ctx2d.globalAlpha = layer.opacity;
      ctx2d.drawImage(img, dx, dy, dw, dh);
      ctx2d.restore();
    }

    // 2D fallback foil & specular glare overlay
    ctx2d.save();
    ctx2d.globalCompositeOperation = project.foilPreset === 'matte-museum' ? 'soft-light' : 'screen';
    const angle = (tiltState.pointerX * 0.65 + 0.7) * Math.PI * 0.5;
    const gx = tiltState.glareX * w;
    const gy = tiltState.glareY * h;
    const lin = ctx2d.createLinearGradient(
      w * 0.5 - Math.cos(angle) * w * 0.7,
      h * 0.5 - Math.sin(angle) * h * 0.7,
      w * 0.5 + Math.cos(angle) * w * 0.7,
      h * 0.5 + Math.sin(angle) * h * 0.7,
    );
    const alpha = clamp(project.foilIntensity * foil.glareIntensity * 0.45, 0, 0.75);
    if (project.foilPreset === 'prism-rainbow') {
      const shift = Math.round(((timeSec * 36 + tiltState.pointerX * 120) % 360 + 360) % 360);
      lin.addColorStop(0, `hsla(${shift},95%,65%,${alpha * 0.5})`);
      lin.addColorStop(0.35, `hsla(${(shift + 90) % 360},95%,68%,${alpha})`);
      lin.addColorStop(0.7, `hsla(${(shift + 200) % 360},95%,66%,${alpha})`);
      lin.addColorStop(1, `hsla(${(shift + 300) % 360},95%,64%,${alpha * 0.5})`);
    } else if (project.foilPreset === 'gold-etch') {
      lin.addColorStop(0, `rgba(180,126,38,${alpha * 0.25})`);
      lin.addColorStop(0.5, `rgba(255,222,132,${alpha * 1.15})`);
      lin.addColorStop(1, `rgba(164,112,30,${alpha * 0.25})`);
    } else if (project.foilPreset === 'cyber-scan') {
      lin.addColorStop(0, `rgba(36,240,255,${alpha * 0.9})`);
      lin.addColorStop(0.5, `rgba(184,77,255,${alpha * 0.95})`);
      lin.addColorStop(1, `rgba(36,240,255,${alpha * 0.7})`);
    } else {
      lin.addColorStop(0, `rgba(235,230,220,${alpha * 0.25})`);
      lin.addColorStop(0.5, `rgba(248,244,236,${alpha * 0.55})`);
      lin.addColorStop(1, `rgba(220,216,208,${alpha * 0.2})`);
    }
    ctx2d.fillStyle = lin;
    ctx2d.fillRect(0, 0, w, h);

    const rad = ctx2d.createRadialGradient(gx, gy, 0, gx, gy, Math.max(w, h) * 0.55);
    rad.addColorStop(0, `rgba(255,255,255,${clamp(alpha * 0.9, 0, 0.65)})`);
    rad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx2d.fillStyle = rad;
    ctx2d.fillRect(0, 0, w, h);
    ctx2d.restore();
  }

  function renderFrame(timeSec = 0): HoloCardTiltState {
    if (destroyed) return tiltState;
    tiltState = computeHoloTiltState(tiltState.pointerX, tiltState.pointerY, project, timeSec * 0.3);
    if (backend === 'webgl2') renderWebGL(timeSec);
    else renderCanvas2d(timeSec);
    return tiltState;
  }

  return {
    canvas,
    backend,
    ready,
    setTilt(pointerX: number, pointerY: number) {
      tiltState = computeHoloTiltState(pointerX, pointerY, project, tiltState.foilPhase);
      return tiltState;
    },
    setFoilPreset(preset: HoloFoilPreset) {
      getHoloFoilPresetParams(preset);
      project = { ...project, foilPreset: preset };
    },
    setDepthParallax(depthParallax: number) {
      if (!Number.isFinite(depthParallax) || depthParallax < 0 || depthParallax > 1) {
        throw new Error('INVALID_HOLO_CARD: depthParallax');
      }
      project = { ...project, depthParallax };
    },
    renderFrame,
    getTiltState() {
      return tiltState;
    },
    getProject() {
      return structuredClone(project);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (gl) {
        for (const tex of textures.values()) gl.deleteTexture(tex);
        textures.clear();
        if (vao) gl.deleteVertexArray(vao);
        if (program) gl.deleteProgram(program);
      }
      images.clear();
    },
  };
}
