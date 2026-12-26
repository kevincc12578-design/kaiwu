import { sceneDefaults, sceneDepthPng, encodeScenePng, decodeScenePng } from '@kaiwu/graphic-engine/editorial';
import { validSpringConfig, type PhysicsSpringConfig } from './physics-spring.js';

export type SceneMotionSchemaVersion = '3.7.4';
export type MaskPaintChannel = 'wind' | 'ripple' | 'breath' | 'glow';
export type DepthSourceKind = 'gflow-nano-pro' | 'colab-depth-anything' | 'external-upload' | 'heuristic-auto';
export type ParticlePresetId = 'none' | 'amber-dust' | 'jelly-bokeh' | 'petal-drift' | 'spark-ember';

export interface DepthParallaxConfig {
  enabled: boolean;
  strength: number;           // 默认 0.015（与 C++ 引擎精修终版严格一致）
  mouseFollow: boolean;
  cameraBreatheAmp: number;   // 默认 0.018
  cameraSwayAmp: number;      // 默认 0.008
  dofEnabled: boolean;
  focusDepth: number;         // 0..1
  aperture: number;           // 默认 0.30
}

export interface LocalDynamicsConfig {
  windAmplitude: number;      // 默认 0.010
  windFrequency: number;      // 默认 3.0
  windCyclesPerLoop: number;  // 正整数 >= 1，默认 2
  windAngleDeg: number;       // 默认 -16
  rippleAmplitude: number;    // 默认 0.0012（与 C++ 引擎精修终版严格一致）
  rippleCyclesPerLoop: number;// 默认 3
  breathAmplitude: number;    // 默认 0.015
  breathAnchorX: number;      // 默认 0.5
  breathAnchorY: number;      // 默认 0.78
  breathCyclesPerLoop: number;// 默认 2
  glowIntensity: number;      // 默认 0.85
  godRaysIntensity: number;   // 默认 0.36
  godRaysOriginX: number;     // 默认 0.5
  godRaysOriginY: number;     // 默认 0.77
}

export interface PuppetPinNode {
  id: string;
  label: string;
  kind: 'fixed' | 'sway';
  x: number;                  // 0..1
  y: number;                  // 0..1
  radius: number;             // 0.04..0.45
  ampX: number;               // -0.05..0.05
  ampY: number;               // -0.05..0.05
  phaseRad: number;
  cyclesPerLoop: number;      // 正整数 >= 1
}

export interface MicroExpressionOverlay {
  enabled: boolean;
  blinkImagePath?: string;
  blinkAssetKey?: string;
  blinkBounds?: { x: number; y: number; width: number; height: number };
  blinkDepth?: number;
  mouthImagePath?: string;
  mouthAssetKey?: string;
  mouthBounds?: { x: number; y: number; width: number; height: number };
  mouthDepth?: number;
}

export interface AtmospherePostFxConfig {
  particlePreset: ParticlePresetId;
  particleCount: number;      // 0..120，默认 48
  particleSpeed: number;      // 默认 1.0
  particleColor: string;      // 默认 '#FFD2A6'
  vignette: number;           // 默认 0.26
  filmGrain: number;          // 默认 0.022
  chromaticAberration: number;// 默认 0.0011
  exposure: number;           // 默认 1.03
}

export interface EyeKitSpecV1 {
  enabled: boolean;
  bounds: { x: number; y: number; width: number; height: number };
  depth: number;
  scleraImagePath?: string;
  scleraAssetKey?: string;
  irisImagePath?: string;
  irisAssetKey?: string;
  upperLashImagePath?: string;
  upperLashAssetKey?: string;
  lowerLashImagePath?: string;
  lowerLashAssetKey?: string;
  gazeRangeX: number;
  gazeRangeY: number;
  followPointer: boolean;
}

export interface SceneMotionProjectV1 {
  schemaVersion: SceneMotionSchemaVersion;
  projectId: string;
  title: string;
  width: number;
  height: number;
  durationSec: number;        // 默认 6.0
  fps: number;                // 默认 60
  baseImagePath: string;
  depthMapPath: string;
  depthSource: DepthSourceKind;
  maskMapPath: string;
  baseImageKey: string;
  depthMapKey: string;
  maskMapKey: string;
  depthParallax: DepthParallaxConfig;
  localDynamics: LocalDynamicsConfig;
  puppetPins: PuppetPinNode[];
  microExpression: MicroExpressionOverlay;
  physics?: PhysicsSpringConfig;
  eyeKit?: EyeKitSpecV1;
  atmosphere: AtmospherePostFxConfig;
  assets: Record<string, string>; // 全部 data:image/(png|jpeg|webp);base64,...
}

export interface SceneMotionTelemetry {
  backend: 'webgl2' | 'canvas2d-fallback';
  meshTriangleCount: number;
  activePinCount: number;
  particleCount: number;
  maskNonZeroRatios: { wind: number; ripple: number; breath: number; glow: number };
  lastFrameMs: number;
  fallbackReason?: string;
}

export interface WallpaperEngineWebPackage {
  projectJson: string;
  indexHtml: string;
  previewPngDataUri: string;
}

export interface CppExportBundle {
  projectJson: string;        // 100% 符合 Phase 1 kaiwu_motion.exe 解析契约（无 data URI，纯相对文件名！）
  files: Record<string, string>; // 相对文件名 -> data:image/png;base64,...
}

export type SceneRgba = Uint8Array | Uint8ClampedArray;
export interface MaskStroke {
  channel: MaskPaintChannel;
  x: number;
  y: number;
  radiusPx: number;
  hardness?: number;
  strength?: number;
  erase?: boolean;
}

const channels = ['wind','ripple','breath','glow'] as const;
const valid = (n: number, lo = 0, hi = 1) => Number.isFinite(n) && n >= lo && n <= hi;
const integer = (n: number, hi = 16384, lo = 1) => Number.isInteger(n) && valid(n,lo,hi);
const sized = (data: SceneRgba, w: number, h: number) =>
  integer(w) && integer(h) && data?.length === w*h*4;
function check(ok: unknown): asserts ok {
  if (!ok) throw Error('INVALID_SCENE_MOTION');
}

export function generateHeuristicDepthMapPng(rgba: SceneRgba, width: number, height: number) {
  return sceneDepthPng(rgba,width,height);
}

export function validateDepthMapRgba(rgba: SceneRgba, width: number, height: number) {
  if (!sized(rgba,width,height)) throw Error('INVALID_DEPTH_MAP');
  let sum = 0, squares = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const luma = (54*rgba[i]!+183*rgba[i+1]!+19*rgba[i+2]!+128) >> 8;
    sum += luma;
    squares += luma*luma;
  }
  const n = width*height;
  if (squares/n - (sum/n)**2 < 1) throw Error('INVALID_DEPTH_MAP');
}

export function createEmptyMaskMapPng(width: number, height: number) {
  check(integer(width) && integer(height));
  return encodeScenePng(new Uint8Array(width*height*4),width,height);
}
export { encodeScenePng as encodeMaskMapPng, decodeScenePng as decodeMaskMapPng };

export function paintMaskChannel(rgba: SceneRgba, width: number, height: number, stroke: MaskStroke) {
  const { x,y,radiusPx:r,hardness=.5,strength=1,erase=false } = stroke;
  const channel = channels.indexOf(stroke.channel);
  check(sized(rgba,width,height) && channel >= 0 && valid(x) && valid(y) && valid(r,1,512) &&
    valid(hardness) && valid(strength) && typeof erase === 'boolean');
  const cx = x*(width-1), cy = y*(height-1);
  for (let j = Math.max(0,Math.floor(cy-r)); j <= Math.min(height-1,cy+r); j++) {
    for (let i = Math.max(0,Math.floor(cx-r)); i <= Math.min(width-1,cx+r); i++) {
      const d = Math.sqrt((i-cx)**2+(j-cy)**2)/r;
      if (d >= 1) continue;
      const t = d <= hardness ? 1 : (1-d)/(1-hardness);
      const k = (j*width+i)*4+channel, c = rgba[k]!;
      rgba[k] = Math.round(c + ((erase ? 0 : 255)-c)*strength*t*t*(3-2*t));
    }
  }
  return rgba;
}

export function clearMaskChannel(rgba: SceneRgba, channel: MaskPaintChannel) {
  const start = channels.indexOf(channel);
  check(start >= 0 && !(rgba.length % 4));
  for (let i = start; i < rgba.length; i += 4) rgba[i] = 0;
  return rgba;
}

// Also serialized in the offline player.
export function computeMaskCoverageRatios(rgba: SceneRgba) {
  if (!rgba.length || rgba.length % 4) throw Error('INVALID_SCENE_MOTION');
  let r = 0, g = 0, b = 0, a = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    r += +(rgba[i] !== 0); g += +(rgba[i+1] !== 0);
    b += +(rgba[i+2] !== 0); a += +(rgba[i+3] !== 0);
  }
  const n = rgba.length/4;
  return { wind:r/n, ripple:g/n, breath:b/n, glow:a/n };
}

type SceneOverrides = Partial<Omit<SceneMotionProjectV1,'depthParallax'|'localDynamics'|'atmosphere'>> & {
  depthParallax?: Partial<DepthParallaxConfig>;
  localDynamics?: Partial<LocalDynamicsConfig>;
  atmosphere?: Partial<AtmospherePostFxConfig>;
};
export function createDefaultSceneMotionProject(overrides: SceneOverrides = {}): SceneMotionProjectV1 {
  const d = sceneDefaults();
  const p: SceneMotionProjectV1 = {
    ...d, ...overrides, assets: { ...overrides.assets },
    depthParallax: { ...d.depthParallax,...overrides.depthParallax },
    localDynamics: { ...d.localDynamics,...overrides.localDynamics },
    atmosphere: { ...d.atmosphere,...overrides.atmosphere },
  };
  // Supply a small neutral canvas for the empty editor. Derive missing maps
  // from the source raster, independently of output viewport resolution.
  if (!overrides.assets) {
    const neutral = new Uint8Array(32*18*4).fill(255);
    p.assets[p.baseImageKey] = encodeScenePng(neutral,32,18);
  }
  const base = p.assets[p.baseImageKey];
  if (base?.startsWith('data:image/png;base64,') &&
      (!(p.depthMapKey in p.assets) || !(p.maskMapKey in p.assets))) {
    const {data,width,height} = decodeScenePng(base);
    if (!(p.depthMapKey in p.assets)) p.assets[p.depthMapKey] = sceneDepthPng(data,width,height);
    if (!(p.maskMapKey in p.assets)) p.assets[p.maskMapKey] = createEmptyMaskMapPng(width,height);
  }
  return p;
}

const external = /^\s*(?:[a-z][\w+.-]*:|[/\\]{2})/i;
const text = (s: unknown): s is string => typeof s === 'string' && !!s.trim() && !s.includes('\0');
function relative(s: string) {
  if (external.test(s)) throw Error('EXTERNAL_URL');
  check(text(s) && !s.startsWith('/') && !s.includes('\\') && !s.split('/').includes('..'));
}

// A small bounded cache avoids reinflating unchanged multi-megabyte artwork on
// every export. No decoded buffers escape to callers.
const inspected = new Map<string,boolean>();
export function assertSceneImage(uri: string, depth = false) {
  if (typeof uri === 'string' && external.test(uri) && !uri.startsWith('data:')) throw Error('EXTERNAL_URL');
  try {
    if (inspected.get(uri) === true || (!depth && inspected.has(uri))) return;
    check(typeof uri === 'string' && uri.length <= 180_000_000 && /^data:image\/(png|jpeg|webp);base64,/.test(uri));
    const payload = uri.slice(uri.indexOf(',')+1);
    check(payload.length % 4 === 0 && /^[a-zA-Z0-9+/]+={0,2}$/.test(payload));
    if (uri.startsWith('data:image/png;')) {
      const raster = decodeScenePng(uri);
      if (depth) validateDepthMapRgba(raster.data,raster.width,raster.height);
    } else {
      const data = atob(payload);
      if (uri.startsWith('data:image/jpeg;')) check(data.length > 32 && data.startsWith('\xff\xd8\xff') &&
        data.includes('\xff\xda') && data.endsWith('\xff\xd9'));
      else check(data.length >= 30 && /^RIFF[\s\S]{4}WEBPVP8[ LX]/.test(data) &&
        data.length === 8+data.charCodeAt(4)+256*data.charCodeAt(5)+65536*data.charCodeAt(6)+16777216*data.charCodeAt(7));
    }
    if (inspected.size >= 12) inspected.delete(inspected.keys().next().value!);
    inspected.set(uri,depth);
  } catch { throw Error(depth ? 'INVALID_DEPTH_MAP' : 'INVALID_SCENE_MOTION'); }
}

export function assertSceneMotionProject(input: unknown): asserts input is SceneMotionProjectV1 {
  const p = input as SceneMotionProjectV1;
  check(p?.schemaVersion === '3.7.4' && text(p.projectId) && text(p.title) &&
    integer(p.width) && integer(p.height) && integer(p.fps,1000) && valid(p.durationSec,.001,86400) &&
    ['heuristic-auto','external-upload','gflow-nano-pro','colab-depth-anything'].includes(p.depthSource));
  const d = p.depthParallax, l = p.localDynamics, e = p.microExpression, a = p.atmosphere;
  const unit = (...v: number[]) => v.every(n => valid(n));
  const cycles = (n: number) => integer(n,16777216);
  check(d && l && e && a && [d.enabled,d.mouseFollow,d.dofEnabled,e.enabled].every(v => typeof v === 'boolean'));
  check(unit(d.strength,d.cameraBreatheAmp,d.cameraSwayAmp,d.focusDepth) && valid(d.aperture,0,16));
  check(unit(l.windAmplitude,l.rippleAmplitude,l.breathAmplitude,l.breathAnchorX,l.breathAnchorY,
    l.godRaysOriginX,l.godRaysOriginY) && valid(l.windFrequency,0,10000) && valid(l.windAngleDeg,-36000,36000) &&
    valid(l.glowIntensity,0,100) && valid(l.godRaysIntensity,0,100) &&
    [l.windCyclesPerLoop,l.rippleCyclesPerLoop,l.breathCyclesPerLoop].every(cycles));
  check(['none','amber-dust','jelly-bokeh','petal-drift','spark-ember'].includes(a.particlePreset) &&
    integer(a.particleCount,120,0) && valid(a.particleSpeed,0,100) && text(a.particleColor) &&
    /^#[\da-f]{6}$/i.test(a.particleColor) && unit(a.vignette,a.filmGrain,a.chromaticAberration) && valid(a.exposure,0,100));
  check(Array.isArray(p.puppetPins) && p.puppetPins.length <= 16);
  const ids = new Set<string>();
  for (const pin of p.puppetPins) {
    check(pin && text(pin.id) && !ids.has(pin.id) && text(pin.label) && ['fixed','sway'].includes(pin.kind) &&
      unit(pin.x,pin.y) && valid(pin.radius,.04,.45) && valid(pin.ampX,-.05,.05) && valid(pin.ampY,-.05,.05) &&
      valid(pin.phaseRad,-1e6,1e6) && cycles(pin.cyclesPerLoop));
    ids.add(pin.id);
  }
  check(p.assets && typeof p.assets === 'object' && !Array.isArray(p.assets));
  for (const path of [p.baseImagePath,p.depthMapPath,p.maskMapPath]) relative(path);
  check(text(p.baseImageKey) && text(p.maskMapKey) && text(p.depthMapKey));
  assertSceneImage(p.assets[p.depthMapKey]!,true);
  for (const key of [p.baseImageKey,p.maskMapKey]) check(Object.hasOwn(p.assets,key));
  for (const [key,uri] of Object.entries(p.assets)) {
    check(text(key));
    assertSceneImage(uri,key === p.depthMapKey);
  }
  const physics = p.physics, kit = p.eyeKit;
  if (physics !== undefined) check(validSpringConfig(physics));
  if (kit !== undefined) {
    check(kit && typeof kit.enabled === 'boolean' && typeof kit.followPointer === 'boolean' &&
      valid(kit.depth) && valid(kit.gazeRangeX,0,.15) && valid(kit.gazeRangeY,0,.12));
    const b = kit.bounds;
    check(b && unit(b.x,b.y,b.width,b.height) && b.width > 0 && b.height > 0 &&
      b.x+b.width <= 1.000001 && b.y+b.height <= 1.000001);
    for (const kind of ['sclera','iris','upperLash','lowerLash'] as const) {
      const path = kit[`${kind}ImagePath`], key = kit[`${kind}AssetKey`];
      if (path !== undefined) relative(path);
      if (kit.enabled || path !== undefined || key !== undefined) check(text(key) && Object.hasOwn(p.assets,key));
    }
  }
  for (const kind of ['blink','mouth'] as const) {
    const bounds = e[`${kind}Bounds`], depth = e[`${kind}Depth`];
    const key = e[`${kind}AssetKey`], path = e[`${kind}ImagePath`];
    if (path !== undefined) relative(path);
    if (path !== undefined || key !== undefined) check(text(key) && Object.hasOwn(p.assets,key));
    if (depth !== undefined) check(valid(depth));
    if (bounds !== undefined) check(bounds && unit(bounds.x,bounds.y,bounds.width,bounds.height) &&
      bounds.width > 0 && bounds.height > 0 && bounds.x+bounds.width <= 1.000001 && bounds.y+bounds.height <= 1.000001);
  }
}
