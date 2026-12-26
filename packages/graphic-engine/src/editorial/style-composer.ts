import { sha256Hex } from '@kaiwu/core-contracts';
import type { EditorialLayerDocV2, EditorialLayerNodeV2, LayerKind } from './doc-schema.js';
import { auditEditorialAssetAlpha, autoMattePngDataUri } from './matting.js';
import { EDITORIAL_DIMENSIONS } from './schema.js';
import { styleBlueprint, type StyleDnaProfileV1 } from './style-dna.js';

export interface StyleCreationInput {
  title: string;
  subtitle?: string;
  backdropWord?: string;
  subjectDataUri?: string;
  autoMatte?: boolean;
  seed?: number;
  aspect?: keyof typeof sizes;
}

const sizes = { ...EDITORIAL_DIMENSIONS, '21:9': { width: 1680, height: 720 } };
type Layer = EditorialLayerNodeV2;

export async function composeFromStyleDna(dna: StyleDnaProfileV1, input: StyleCreationInput): Promise<EditorialLayerDocV2> {
  const { title, subtitle, backdropWord, seed = 1, aspect = dna.sourceDimensions.aspectHint } = input;
  if (!title.trim() || !Number.isSafeInteger(seed) || seed < 0 || !Object.hasOwn(sizes, aspect))
    throw Error('INVALID_ARGUMENT');
  const unsafe = /(?:\b(?:https?|ftp|file|wss?|blob|javascript|vbscript):|<\s*(?:script|iframe|foreignobject)\b|@import|url\s*\((?!#)|[^\x09\x0a\x0d\x20-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}])/iu;
  const unsafeText = (s: string) => unsafe.test(s) || /(?:^|[\s("'=])\/\/(?=[\w.-]+\.[a-z])/i.test(s);
  if ([title, subtitle, backdropWord].some(s => s && unsafeText(s))) throw Error('UNSAFE_CONTENT');
  JSON.stringify(dna, (key, value) => {
    if (unsafeText(key) || (typeof value === 'string' && unsafeText(value)) ||
      (typeof value === 'number' && !Number.isFinite(value))) throw Error('INVALID_STYLE_DNA');
    return value;
  });
  const match = dna.synthesis.topMatches[0];
  if (!match || dna.schemaVersion !== '3.7.2') throw Error('INVALID_STYLE_DNA');
  const { skeleton, motif } = styleBlueprint(match.templateId);
  const assets: Record<string, string> = {};
  let opaque = false;
  if (input.subjectDataUri !== undefined) {
    if (input.autoMatte === false) {
      opaque = !(await auditEditorialAssetAlpha(input.subjectDataUri)).ok;
      assets.subject = input.subjectDataUri;
    } else {
      const matte = await autoMattePngDataUri(input.subjectDataUri);
      if (matte.after.likelyOpaqueBox || matte.after.overallTransparencyRatio === 1)
        throw Error(matte.after.likelyOpaqueBox ? 'OPAQUE_SUBJECT_BOX' : 'EMPTY_SUBJECT');
      assets.subject = matte.dataUri;
    }
  }
  const { width, height } = sizes[aspect];
  const { dominantBackdrop: backdrop, secondaryBackdrop: backdropAlt, primaryAccent: accent,
    secondaryAccent: accentSecondary, ink, polarity } = dna.palette;
  const palette = { backdrop, backdropAlt, accent, accentSecondary, ink, inkMuted: ink, stroke: accentSecondary };
  if (Object.values(palette).some(c => !/^#[0-9a-f]{6}$/i.test(c))) throw Error('INVALID_STYLE_DNA');
  const layers: Layer[] = [];
  const add = (id: string, name: string, kind: LayerKind, euRole: Layer['euRole'], x: number, y: number,
    w: number, h: number, props: Layer['props'], opacity = 1, rotation = 0, blendMode: Layer['blendMode'] = 'normal') =>
    layers.push({
      id, name, kind, euRole, visible: true, locked: euRole === 'midSubject', opacity, blendMode,
      transform: { x, y, width: w, height: h, rotation, scaleX: 1, scaleY: 1 }, props
    });
  const variant = seed % 3, side = variant === 2 ? -1 : 1;
  const blend = dna.synthesis.recommendedBlendMode;
  const focal = dna.composition.focalPoint;
  const shift = [0, .055, -.055][variant]! + (focal.x - .5) * .14;
  const [x, y, w, h, angle] = ({
    'central-symmetrical': [.5, .5, .8, .74, 0],
    'framed-editorial': [.5, .46, .68, .56, 0],
    'diagonal-split': [.5 + .08 * side, .51, 1.24, .63, -22 * side],
    'band-collage': [.5, .5, 1, .32, 0],
    'radial-burst': [.5, .5, 1.42, 1.42, seed % 30],
    'depth-character-kv': [.5 + .09 * side, .55, .88, .94, 0],
  } as const)[skeleton];
  const center = x + shift, mid = y + (focal.y - .5) * .1;
  const text = backdropWord ?? title, feature = accent === backdrop ? ink : accent;
  add('paper', '底色', 'backdrop-gradient', 'backdrop', .5, .5, 1, 1, { color: backdrop, color2: backdrop });
  if (skeleton === 'band-collage') for (const k of [1, 2])
    add('panel_' + k, '分栏色面 ' + k, 'accent-plate', 'backdrop', .5, k / 3 - .16, 1, .31, { color: k === 1 ? backdropAlt : feature }, .35);
  for (const kind of new Set(dna.synthesis.recommendedPrimitives)) {
    if (kind === motif || !['grid-mesh', 'halftone-field', 'glitch-bands'].includes(kind)) continue;
    add('texture_' + kind, '底纹 · ' + kind, kind, 'backdrop', .5, .5, 1, 1, { seed, color: feature, density: .32 }, .23, 0, blend);
  }
  const font = (s: string, ratio: number, max: number) => Math.max(8, Math.floor(Math.min(height * max, width * ratio / Math.max(1, [...s].length))));
  add('display', '后景字', 'stroked-display-type', 'bgTypography', .5, [.62, .26, .42][variant]!, 1, .28,
    { text, color: ink, fontSize: font(text, .96, .23) }, .26, variant === 0 ? 0 : side * -6);
  add('plate', '撞色色块', 'accent-plate', 'bgTypography', variant === 0 ? .2 : .5 + .27 * side, variant === 0 ? .69 : .31,
    .35, .19, { color: feature }, .85, angle - 12 * side);
  add('motif', '构图主纹', motif, 'bgTypography', center, mid, w, h, {
    text, seed, color: blend === 'difference' ? '#FFFFFF' : feature,
    fontSize: font(text, .7, .08)
  }, .81, angle, blend);
  add('hero', assets.subject ? '主体' : '中心图形', assets.subject ? 'subject-image' : 'mobius-ribbon', 'midSubject',
    center, mid, skeleton === 'framed-editorial' ? .46 : .61, skeleton === 'band-collage' ? .42 : .62,
    assets.subject ? { assetKey: 'subject', ...(opaque ? { likelyOpaqueBox: true, warning: 'OPAQUE_SUBJECT_BOX' } : {}) } : { color: ink, seed }, 1);
  const decoration = variant === 0 ? 'orbit-stars' : variant === 1 ? 'particle-flock' : 'path-ring-text';
  add('ornament', '环绕装饰', decoration, 'fgAccent', center, mid, .83, .73,
    { seed, color: accentSecondary, text, fontSize: font(text, .55, .037), count: 9 + variant * 7 }, .84, side * 9, blend);
  add('particles', '星尘', 'particle-flock', 'fgAccent', .5, .5, .94, .93,
    { color: ink, count: 8 + variant * 11, seed: seed % 2147483647 + 37 }, .66);
  const titleX = [.5, .32, .68][variant]!, titleY = variant === 2 ? .13 : .84, span = variant === 0 ? .9 : .55;
  add('title', '主标题', 'text-block', 'fgTypography', titleX, titleY, span, .14,
    { text: title, color: ink, fontSize: font(title, span, .12) });
  if (subtitle) add('subtitle', '副标题', 'text-block', 'fgTypography', titleX, titleY + .094, span, .06,
    { text: subtitle, color: ink, fontSize: font(subtitle, span, .036) });
  const docId = 'style_' + sha256Hex(JSON.stringify([dna.dnaId, seed, title, subtitle, backdropWord, aspect, assets])).slice(0, 24);
  return {
    schemaVersion: '3.7.2', docId, templateId: 'custom-style-created', family: match.family, title, aspect, width, height,
    polarity, palette, layers, sourceStyleDna: structuredClone(dna), assets
  };
}
