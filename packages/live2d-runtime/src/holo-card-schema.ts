import { encodeScenePng } from '@kaiwu/graphic-engine/editorial';

export const HOLO_CARD_SCHEMA_VERSION = '3.7.6-holocard' as const;
export type HoloCardSchemaVersion = typeof HOLO_CARD_SCHEMA_VERSION;

export const HOLO_FOIL_PRESETS = [
  'prism-rainbow',
  'gold-etch',
  'cyber-scan',
  'matte-museum',
] as const;
export type HoloFoilPreset = (typeof HOLO_FOIL_PRESETS)[number];

export const HOLO_CARD_SOURCE_KINDS = [
  'live2d-headrig',
  'scene-motion',
  'layered-png',
  'procedural',
] as const;
export type HoloCardRoleSourceKind = (typeof HOLO_CARD_SOURCE_KINDS)[number];

export const HOLO_CARD_LAYER_ROLES = [
  'background',
  'midground',
  'subject',
  'foil-mask',
  'foreground',
  'frame',
] as const;
export type HoloCardLayerRole = (typeof HOLO_CARD_LAYER_ROLES)[number];

export const HOLO_CARD_RARITIES = ['SAR', 'UR', 'SR', 'MUSEUM'] as const;
export type HoloCardRarity = (typeof HOLO_CARD_RARITIES)[number];

export interface HoloCardLayerAssetV1 {
  readonly id: string;
  readonly label: string;
  readonly role: HoloCardLayerRole;
  /** Depth parallax factor: -1 (deep background) .. 0 (card plane) .. +1 (floating foreground). */
  readonly depth: number;
  /** Layer opacity in [0, 1]. */
  readonly opacity: number;
  /** Offline embedded data:image/(png|jpeg|webp|svg+xml);base64,... URI. External URLs are forbidden. */
  readonly dataUri: string;
  /** Optional relative source path reference (no traversal or protocol). */
  readonly path?: string;
}

export interface HoloCardRoleLayerSourceV1 {
  readonly kind: HoloCardRoleSourceKind;
  /** Optional relative reference to an associated Live2D / HeadRig / SceneMotion project. */
  readonly projectRef?: string;
  readonly layers: readonly HoloCardLayerAssetV1[];
}

export interface HoloCardMetadataV1 {
  readonly cardNumber: string;
  readonly rarity: HoloCardRarity;
  readonly series: string;
  readonly subtitle?: string;
  readonly accentHex: string;
  readonly frameHex: string;
}

export interface HoloCardProjectV1 {
  readonly schemaVersion: HoloCardSchemaVersion;
  readonly projectId: string;
  readonly title: string;
  readonly width: number;
  readonly height: number;
  readonly foilPreset: HoloFoilPreset;
  readonly foilIntensity: number;
  readonly tiltMaxDeg: number;
  readonly depthParallax: number;
  readonly specularPower: number;
  readonly roleLayerSource: HoloCardRoleLayerSourceV1;
  readonly metadata: HoloCardMetadataV1;
}

const EXTERNAL_URL_PATTERN = /(?:^|[\s"'(=])(?:https?:|ftp:|file:|\/\/|javascript:|vbscript:)/i;
const SAFE_DATA_IMAGE_URI = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/]+=*$/i;
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
const SAFE_REL_PATH_PATTERN = /^(?![/\\])(?!.*(?:^|[/\\])\.\.(?:[/\\]|$))(?!.*[\0:<>|?*"]).+$/;

function failCard(field: string): never {
  throw new Error('INVALID_HOLO_CARD: ' + field);
}

function failExternal(field: string): never {
  throw new Error('EXTERNAL_URL_FORBIDDEN: ' + field);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function nonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0 && !v.includes('\0');
}

function finiteInRange(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
}

function intInRange(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
}

function decodeBase64Utf8(base64: string): string {
  const buf = (globalThis as { Buffer?: { from(input: string, enc: string): { toString(enc: string): string } } }).Buffer;
  if (buf) return buf.from(base64, 'base64').toString('utf8');
  return atob(base64);
}

export function assertSafeHoloDataUri(uri: unknown, field: string): asserts uri is string {
  if (typeof uri !== 'string' || !uri.trim()) failCard(field);
  if (EXTERNAL_URL_PATTERN.test(uri)) failExternal(field);
  const match = SAFE_DATA_IMAGE_URI.exec(uri);
  if (!match) failCard(field);
  if (match[1]!.toLowerCase() === 'svg+xml') {
    const payload = uri.slice(uri.indexOf(',') + 1);
    let decoded = '';
    try {
      decoded = decodeBase64Utf8(payload);
    } catch {
      failCard(field + ' (invalid base64)');
    }
    if (EXTERNAL_URL_PATTERN.test(decoded)) failExternal(field + ' (svg external ref)');
    if (/<(?:script|iframe|object|embed|foreignObject)\b|\bon[a-z]+\s*=/i.test(decoded)) {
      failCard(field + ' (unsafe svg content)');
    }
  }
}

export function assertSafeRelativeRef(ref: unknown, field: string): void {
  if (ref === undefined) return;
  if (!nonEmptyString(ref)) failCard(field);
  if (EXTERNAL_URL_PATTERN.test(ref)) failExternal(field);
  if (!SAFE_REL_PATH_PATTERN.test(ref)) failCard(field);
}

export function assertHoloCardProject(value: unknown): asserts value is HoloCardProjectV1 {
  if (!isRecord(value)) failCard('root');
  if (value.schemaVersion !== HOLO_CARD_SCHEMA_VERSION) failCard('schemaVersion');
  if (!nonEmptyString(value.projectId)) failCard('projectId');
  if (!nonEmptyString(value.title)) failCard('title');
  if (!intInRange(value.width, 128, 4096)) failCard('width');
  if (!intInRange(value.height, 128, 4096)) failCard('height');
  if (typeof value.foilPreset !== 'string' || !(HOLO_FOIL_PRESETS as readonly string[]).includes(value.foilPreset)) {
    failCard('foilPreset');
  }
  if (!finiteInRange(value.foilIntensity, 0, 1)) failCard('foilIntensity');
  if (!finiteInRange(value.tiltMaxDeg, 0, 45)) failCard('tiltMaxDeg');
  if (!finiteInRange(value.depthParallax, 0, 1)) failCard('depthParallax');
  if (!finiteInRange(value.specularPower, 4, 96)) failCard('specularPower');

  const src = value.roleLayerSource;
  if (!isRecord(src)) failCard('roleLayerSource');
  if (typeof src.kind !== 'string' || !(HOLO_CARD_SOURCE_KINDS as readonly string[]).includes(src.kind)) {
    failCard('roleLayerSource.kind');
  }
  assertSafeRelativeRef(src.projectRef, 'roleLayerSource.projectRef');
  if (!Array.isArray(src.layers) || src.layers.length < 1 || src.layers.length > 12) {
    failCard('roleLayerSource.layers');
  }

  const ids = new Set<string>();
  for (let i = 0; i < src.layers.length; i++) {
    const layer = src.layers[i];
    const prefix = `roleLayerSource.layers[${i}]`;
    if (!isRecord(layer)) failCard(prefix);
    if (!nonEmptyString(layer.id) || ids.has(layer.id)) failCard(prefix + '.id');
    ids.add(layer.id);
    if (!nonEmptyString(layer.label)) failCard(prefix + '.label');
    if (typeof layer.role !== 'string' || !(HOLO_CARD_LAYER_ROLES as readonly string[]).includes(layer.role)) {
      failCard(prefix + '.role');
    }
    if (!finiteInRange(layer.depth, -1, 1)) failCard(prefix + '.depth');
    if (!finiteInRange(layer.opacity, 0, 1)) failCard(prefix + '.opacity');
    assertSafeHoloDataUri(layer.dataUri, prefix + '.dataUri');
    assertSafeRelativeRef(layer.path, prefix + '.path');
  }

  const meta = value.metadata;
  if (!isRecord(meta)) failCard('metadata');
  if (!nonEmptyString(meta.cardNumber)) failCard('metadata.cardNumber');
  if (typeof meta.rarity !== 'string' || !(HOLO_CARD_RARITIES as readonly string[]).includes(meta.rarity)) {
    failCard('metadata.rarity');
  }
  if (!nonEmptyString(meta.series)) failCard('metadata.series');
  if (meta.subtitle !== undefined && !nonEmptyString(meta.subtitle)) failCard('metadata.subtitle');
  if (typeof meta.accentHex !== 'string' || !HEX_COLOR_PATTERN.test(meta.accentHex)) {
    failCard('metadata.accentHex');
  }
  if (typeof meta.frameHex !== 'string' || !HEX_COLOR_PATTERN.test(meta.frameHex)) {
    failCard('metadata.frameHex');
  }
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function paintProceduralLayer(
  width: number,
  height: number,
  shader: (u: number, v: number, px: number, py: number) => readonly [number, number, number, number],
): string {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const [r, g, b, a] = shader(u, v, x, y);
      const o = (y * width + x) * 4;
      rgba[o] = clampByte(r);
      rgba[o + 1] = clampByte(g);
      rgba[o + 2] = clampByte(b);
      rgba[o + 3] = clampByte(a);
    }
  }
  return encodeScenePng(rgba, width, height, 4);
}

/**
 * Generates a 100% original procedural multi-depth geometric prism card fixture
 * using genuine PNG layers (zero third-party copyrighted assets).
 */
export function createProceduralHoloCardProject(
  overrides: Partial<HoloCardProjectV1> = {},
): HoloCardProjectV1 {
  const texW = 180;
  const texH = 252;

  const backgroundPng = paintProceduralLayer(texW, texH, (u, v) => {
    const dx = u - 0.5;
    const dy = (v - 0.44) * (texH / texW);
    const dist = Math.hypot(dx, dy);
    const glow = Math.exp(-dist * dist * 4.5);
    const gridX = Math.abs(((u * 12) % 1) - 0.5) > 0.465 ? 1 : 0;
    const gridY = Math.abs(((v * 16) % 1) - 0.5) > 0.465 ? 1 : 0;
    const grid = Math.max(gridX, gridY) * 14;
    const diag = Math.sin((u * 14 + v * 10) * Math.PI) * 0.5 + 0.5;
    const r = 13 + glow * 34 + diag * 10 + grid;
    const g = 18 + glow * 54 + (1 - v) * 16 + grid;
    const b = 34 + glow * 92 + v * 28 + grid * 1.3;
    return [r, g, b, 255];
  });

  const midgroundPng = paintProceduralLayer(texW, texH, (u, v) => {
    const dx = u - 0.5;
    const dy = (v - 0.45) * (texH / texW);
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const ring1 = Math.exp(-Math.pow((r - 0.34) * 34, 2));
    const ring2 = Math.exp(-Math.pow((r - 0.45) * 44, 2)) * 0.7;
    const ticks = Math.abs(Math.sin(angle * 12)) > 0.94 && r > 0.30 && r < 0.48 ? 0.85 : 0;
    const axis = (Math.abs(dx) < 0.005 || Math.abs(dy) < 0.005) && r < 0.50 && r > 0.14 ? 0.5 : 0;
    const intensity = Math.min(1, ring1 + ring2 + ticks + axis);
    if (intensity < 0.03) return [0, 0, 0, 0];
    return [120 + intensity * 115, 200 + intensity * 55, 255, intensity * 220];
  });

  const subjectPng = paintProceduralLayer(texW, texH, (u, v) => {
    const dx = (u - 0.5) * 1.0;
    const dy = (v - 0.45) * (texH / texW);
    // Procedural faceted diamond / octahedron emblem
    const diamond = Math.abs(dx) / 0.27 + Math.abs(dy) / 0.39;
    if (diamond <= 1.0) {
      const topFacet = dy < 0 ? 1 : 0;
      const rightFacet = dx >= 0 ? 1 : 0;
      const inner = Math.abs(dx) / 0.14 + Math.abs(dy) / 0.21;
      const coreBoost = inner < 1 ? (1 - inner) * 75 : 0;
      const edgeRim = Math.pow(Math.max(0, diamond - 0.78) / 0.22, 1.5) * 120;
      const r = 72 + topFacet * 46 + rightFacet * 52 + coreBoost + edgeRim;
      const g = 148 + topFacet * 56 + (1 - rightFacet) * 24 + coreBoost + edgeRim;
      const b = 228 + (1 - topFacet) * 20 + coreBoost * 0.6 + edgeRim;
      const aa = diamond > 0.96 ? (1.0 - diamond) / 0.04 : 1.0;
      return [r, g, b, aa * 255];
    }
    // Floating geometric satellite shards
    const s1 = Math.hypot(dx + 0.30, dy + 0.24);
    const s2 = Math.hypot(dx - 0.31, dy - 0.18);
    const shard = Math.max(
      s1 < 0.048 ? 1 - s1 / 0.048 : 0,
      s2 < 0.042 ? 1 - s2 / 0.042 : 0,
    );
    if (shard > 0.05) {
      return [245, 212, 145, shard * 235];
    }
    return [0, 0, 0, 0];
  });

  const framePng = paintProceduralLayer(texW, texH, (u, v, px, py) => {
    const borderX = Math.min(px, texW - 1 - px);
    const borderY = Math.min(py, texH - 1 - py);
    const edge = Math.min(borderX, borderY);
    const outerFrame = edge >= 7 && edge <= 9;
    const innerCorner =
      ((px >= 14 && px <= 34 && (py === 14 || py === texH - 15)) ||
        (px >= texW - 35 && px <= texW - 15 && (py === 14 || py === texH - 15)) ||
        (py >= 14 && py <= 34 && (px === 14 || px === texW - 15)) ||
        (py >= texH - 35 && py <= texH - 15 && (px === 14 || px === texW - 15)));
    const footerRule = py >= texH - 54 && py <= texH - 52 && px >= 16 && px <= texW - 17;
    if (outerFrame || innerCorner || footerRule) {
      const shimmer = 0.75 + 0.25 * Math.sin((u + v) * Math.PI * 6);
      return [230 * shimmer, 210 * shimmer, 162 * shimmer, outerFrame ? 215 : 235];
    }
    return [0, 0, 0, 0];
  });

  const base: HoloCardProjectV1 = {
    schemaVersion: HOLO_CARD_SCHEMA_VERSION,
    projectId: 'kaiwu-sar-prism-001',
    title: '开物棱镜 · SAR 立体全息闪卡',
    width: 630,
    height: 880,
    foilPreset: 'prism-rainbow',
    foilIntensity: 0.78,
    tiltMaxDeg: 18,
    depthParallax: 0.65,
    specularPower: 24,
    roleLayerSource: {
      kind: 'procedural',
      projectRef: 'procedural/kaiwu-sar-prism-001',
      layers: [
        {
          id: 'bg-cosmos',
          label: '午夜光学网格底',
          role: 'background',
          depth: -0.65,
          opacity: 1,
          dataUri: backgroundPng,
        },
        {
          id: 'mid-orbital',
          label: '瑞士精密刻度环',
          role: 'midground',
          depth: -0.15,
          opacity: 0.92,
          dataUri: midgroundPng,
        },
        {
          id: 'subject-prism',
          label: '八面体光学棱镜主体',
          role: 'subject',
          depth: 0.38,
          opacity: 1,
          dataUri: subjectPng,
        },
        {
          id: 'frame-foil',
          label: '悬浮烫金收藏框',
          role: 'frame',
          depth: 0.75,
          opacity: 0.95,
          dataUri: framePng,
        },
      ],
    },
    metadata: {
      cardNumber: 'KW-SAR-001',
      rarity: 'SAR',
      series: 'KAIWU v3.7 PRISM ARCHIVE',
      subtitle: 'PROCEDURAL OPTICAL EDITION',
      accentHex: '#6FE7FF',
      frameHex: '#E6D2A2',
    },
  };

  const merged: HoloCardProjectV1 = {
    ...base,
    ...overrides,
    roleLayerSource: overrides.roleLayerSource ?? base.roleLayerSource,
    metadata: overrides.metadata ? { ...base.metadata, ...overrides.metadata } : base.metadata,
  };
  assertHoloCardProject(merged);
  return merged;
}
