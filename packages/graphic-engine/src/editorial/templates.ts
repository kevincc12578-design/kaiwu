import {
  EDITORIAL_DIMENSIONS, assertValid, polarities, primitivesFor, semanticTree, templateIds,
  type EditorialAspect, type EditorialCopy, type EditorialDualityState, type EditorialGlassCard,
  type EditorialKnobs, type EditorialPalette, type EditorialPolarity, type EditorialPosterSpecV1,
  type EditorialTemplateId, type EditorialTemplateMeta,
} from './schema.js';

function palette(backdrop: string, backdropAlt: string, accent: string, accentSecondary: string,
  ink: string, inkMuted: string, stroke: string): EditorialPalette {
  return { backdrop, backdropAlt, accent, accentSecondary, ink, inkMuted, stroke };
}

const themes = {
  'ark-chronos': {
    dark: palette('#07090F','#0D1324','#1B3BFF','#46D6FF','#F2F5FA','#3A4B6E','#EDF4FF'),
    vivid: palette('#060B42','#1442D6','#FB4920','#FFC467','#FFF7DE','#889EE4','#FFFEF5'),
    inverted: palette('#F5F4EE','#DBE3FB','#1B3BFF','#B44613','#151D37','#7383A5','#FFFFFF'),
  },
  'kinetic-collage': {
    vivid: palette('#0A0B0D','#23242A','#FFD400','#FFE64D','#FFFFFF','#757783','#FFFFFF'),
    dark: palette('#060617','#191553','#3857FF','#BA5FFF','#F5F7FB','#7772B3','#C4EFFF'),
    inverted: palette('#F5F7FB','#DADFFF','#1E3CFF','#7B2EFF','#0E1118','#8089AA','#FFFFFF'),
  },
  'anime-duality': {
    vivid: palette('#1E0905','#9C3B14','#FF4F8B','#FFB347','#FFFDF9','#FF99C2','#FFF5EA'),
    dark: palette('#10091F','#55254A','#FC589E','#A39AFF','#FFFAFF','#FCB6DC','#F7E9FF'),
    inverted: palette('#FFF3EA','#FFB4BD','#FF2867','#FFAA52','#431820','#FF89A7','#FFFAFC'),
  },
} satisfies Record<EditorialTemplateId, Record<EditorialPolarity, EditorialPalette>>;

interface Master {
  name: string;
  styleFamily: string;
  referenceNote: string;
  defaultAspect: EditorialAspect;
  defaultPrimaryAsset: string;
  defaultSecondaryAsset?: string;
  polarity: EditorialPolarity;
  copy: EditorialCopy;
  knobs: EditorialKnobs;
}

const masters: Record<EditorialTemplateId, Master> = {
  'ark-chronos': {
    name: '时序 · 流转', styleFamily: '舟式美学 · 秩序构成', referenceNote: '章章晴子《时序·流转》',
    defaultAspect: '3:4', defaultPrimaryAsset: 'chronos-wings.png', polarity: 'dark',
    copy: {
      primaryTitle: '时序', secondaryTitle: '流转', backdropDisplay: 'CHRONOS',
      tagline: 'TIME HAS ITS ORDER', stampCode: 'ARK-01 // 05.30',
      microNote: 'THE CELESTIAL ARCHIVE\n01   /   MERIDIAN PASSAGE\n\nAcross the silent axis of the sky,\neven a falling feather keeps time.',
    },
    knobs: { halftoneDensity: .14, glitchIntensity: 0, dialOpacity: .9, stickerCount: 17,
      backdropTypeScale: 1, subjectScale: 1, seed: 530 },
  },
  'kinetic-collage': {
    name: '失真重构', styleFamily: '故障拼贴 · 双极反相', referenceNote: '《构成与概念拼贴》',
    defaultAspect: '3:4', defaultPrimaryAsset: 'fracture-bust.png', polarity: 'vivid',
    copy: {
      primaryTitle: 'SOLAR FRACTURE', secondaryTitle: '失真重构', backdropDisplay: 'FRACTURE',
      tagline: 'CONCEPT COLLAGE 05', stampCode: 'KINETIC-05',
      microNote: 'Every fracture lets another sun slip through.',
    },
    knobs: { halftoneDensity: .84, glitchIntensity: .68, dialOpacity: .72, stickerCount: 18,
      backdropTypeScale: 1, subjectScale: 1, seed: 815 },
  },
  'anime-duality': {
    name: '甜蜜的偏执', styleFamily: '二次元角色 · 双态主视觉', referenceNote: '道晨光《CHERRY KISS》',
    defaultAspect: '16:9', defaultPrimaryAsset: 'duality-sweet.png', defaultSecondaryAsset: 'duality-obsess.png',
    polarity: 'vivid',
    copy: {
      primaryTitle: 'CHERRY KISS', secondaryTitle: 'Sweet Obsession', backdropDisplay: 'チュッ',
      tagline: 'SWEET OBSESSION', stampCode: 'NO.03 // DUALITY', microNote: 'A LOVE LETTER IN TWO ACTS',
    },
    knobs: { halftoneDensity: .08, glitchIntensity: 0, dialOpacity: .45, stickerCount: 15,
      backdropTypeScale: 1, subjectScale: 1, seed: 214 },
  },
};

export function listEditorialTemplates(): EditorialTemplateMeta[] {
  return templateIds.map(id => {
    const { polarity, knobs, copy, ...meta } = masters[id];
    return { id, ...meta, supportsDuality: !!meta.defaultSecondaryAsset,
      supportedAspects: Object.keys(EDITORIAL_DIMENSIONS) as EditorialAspect[],
      supportsPolarity: [...polarities], primitives: primitivesFor(id), euNodes: semanticTree(id) };
  });
}

export function InvertedPolarityTheme(id: EditorialTemplateId, polarity: EditorialPolarity): EditorialPalette {
  if (!templateIds.includes(id) || !polarities.includes(polarity)) throw new RangeError('Invalid template or polarity');
  return { ...themes[id][polarity] };
}

export function createEditorialSpec(
  templateId: EditorialTemplateId,
  overrides: {
    aspect?: EditorialAspect;
    polarity?: EditorialPolarity;
    dualityState?: EditorialDualityState;
    palette?: Partial<EditorialPalette>;
    copy?: Partial<EditorialCopy>;
    knobs?: Partial<EditorialKnobs>;
    glassCard?: Partial<EditorialGlassCard>;
    layerOrder?: EditorialPosterSpecV1['layerOrder'];
    hiddenLayers?: EditorialPosterSpecV1['hiddenLayers'];
  } = {},
): EditorialPosterSpecV1 {
  if (!templateIds.includes(templateId)) throw new RangeError('Invalid template');
  const master = masters[templateId];
  const polarity = overrides.polarity ?? master.polarity;
  const spec: EditorialPosterSpecV1 = {
    schemaVersion: '3.7.0', templateId, polarity, aspect: overrides.aspect ?? master.defaultAspect,
    dualityState: overrides.dualityState ?? 'sweet',
    palette: { ...InvertedPolarityTheme(templateId, polarity), ...overrides.palette },
    knobs: { ...master.knobs, ...overrides.knobs }, copy: { ...master.copy, ...overrides.copy },
    glassCard: { enabled: templateId === 'kinetic-collage', label: 'NOW PLAYING', title: 'Love Me · Soft Spot',
      subtitle: '01:42 / 03:28', ...overrides.glassCard },
    subjectPrimaryRef: master.defaultPrimaryAsset,
    ...(master.defaultSecondaryAsset && { subjectSecondaryRef: master.defaultSecondaryAsset }),
    primitives: primitivesFor(templateId), euNodes: semanticTree(templateId),
    ...(overrides.layerOrder !== undefined && { layerOrder: structuredClone(overrides.layerOrder) }),
    ...(overrides.hiddenLayers !== undefined && { hiddenLayers: structuredClone(overrides.hiddenLayers) }),
  };
  assertValid(spec);
  return spec;
}

export function applyPolarityPreset(
  spec: EditorialPosterSpecV1,
  polarity: EditorialPolarity,
): EditorialPosterSpecV1 {
  const next = { ...structuredClone(spec), polarity, palette: InvertedPolarityTheme(spec.templateId, polarity) };
  assertValid(next);
  return next;
}
