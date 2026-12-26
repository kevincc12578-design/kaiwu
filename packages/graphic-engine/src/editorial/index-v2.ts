import {
  DOC_TEMPLATE_IDS, DOC_V2_DIMENSIONS, assertEditorialDocV2, type EditorialLayerDocV2,
  type EditorialLayerNodeV2, type EditorialPackEntry, type EditorialPackMeta, type EditorialPackTemplateId,
} from './doc-schema.js';
import { assertValid, roles, type EditorialAssetMap, type EditorialPosterSpecV1, type Role } from './schema.js';
import { createEditorialSpec } from './templates.js';
import { ARK_PACK_ENTRIES } from './packs/ark-pack.js';
import { COLLAGE_PACK_ENTRIES } from './packs/collage-pack.js';
import { LIVE2D_PACK_ENTRIES } from './packs/live2d-pack.js';

export * from './doc-schema.js';
export * from './doc-renderer.js';
export * from './scene-motion-presets.js';

const registry = new Map<EditorialPackTemplateId, EditorialPackEntry>();
registerEditorialPack(ARK_PACK_ENTRIES);
registerEditorialPack(COLLAGE_PACK_ENTRIES);
registerEditorialPack(LIVE2D_PACK_ENTRIES);

export function registerEditorialPack(entries: EditorialPackEntry[]) {
  const next = new Map(registry);
  for (const { meta, create } of entries) {
    if (!DOC_TEMPLATE_IDS.includes(meta.id) || !meta.id.startsWith(meta.family + '-') ||
        !meta.title.trim() || typeof create !== 'function') throw new TypeError('INVALID_PACK');
    if (next.has(meta.id)) throw new RangeError('DUPLICATE_PACK ' + meta.id);
    next.set(meta.id, { meta: structuredClone(meta), create });
  }
  for (const [id, entry] of next) registry.set(id, entry);
}

export function getRegisteredPacks(): EditorialPackEntry[] {
  return DOC_TEMPLATE_IDS.filter(id => registry.has(id)).map(id => {
    const { meta, create } = registry.get(id)!;
    return { meta: structuredClone(meta), create };
  });
}

export function listEditorialPacks(): EditorialPackMeta[] {
  return getRegisteredPacks().map(({ meta }) => meta);
}

export function createEditorialDocV2(templateId: EditorialPackTemplateId,
  overrides?: Partial<EditorialLayerDocV2>): EditorialLayerDocV2 {
  const entry = registry.get(templateId);
  if (!entry) throw new RangeError('UNREGISTERED_PACK ' + templateId);
  const doc = structuredClone(entry.create(overrides && structuredClone(overrides)));
  if (doc.templateId !== templateId || doc.family !== entry.meta.family) throw new RangeError('PACK_ID_MISMATCH');
  assertEditorialDocV2(doc);
  return doc;
}

type Migrated = EditorialLayerDocV2 & { sourceV1?: EditorialPosterSpecV1 };

// Preserve the original five-slot settings alongside the editable projection.
export function fromEditorialSpecV1(spec: EditorialPosterSpecV1, images: EditorialAssetMap = {}): Migrated {
  assertValid(spec);
  const family = spec.templateId === 'ark-chronos' ? 'ark' : spec.templateId === 'anime-duality' ? 'live2d' : 'collage';
  const assets: Record<string,string> = {};
  if (images.primaryDataUri) assets.primary = images.primaryDataUri;
  if (images.secondaryDataUri) assets.secondary = images.secondaryDataUri;
  const layers: EditorialLayerNodeV2[] = [];
  function add(euRole: Role, kind: EditorialLayerNodeV2['kind'], props: EditorialLayerNodeV2['props'],
    y=.5, width=1, height=1) {
    layers.push({ id: euRole+'_'+kind, name: spec.euNodes.find(n => n.layerRole===euRole && n.level==='L1')!.displayName,
      kind, euRole, props, visible: !spec.hiddenLayers?.includes(euRole), locked: euRole==='midSubject',
      opacity: 1, blendMode: 'normal', transform: { x:.5,y,width,height,scaleX:1,scaleY:1,rotation:0 } });
  }
  for (const role of spec.layerOrder ?? roles) {
    switch (role) {
      case 'backdrop':
        add(role,'backdrop-gradient',{});
        add(role,'halftone-field',{ density: spec.knobs.halftoneDensity });
        if (family==='ark') add(role,'astrolabe-dial',{},.5,.94,.94);
        break;
      case 'bgTypography': add(role,'stroked-display-type',{ text:spec.copy.backdropDisplay },.3,.94,.25); break;
      case 'midSubject':
        add(role,'subject-image',{ assetKey:spec.dualityState==='intense' && assets.secondary?'secondary':'primary' },
          .5,.7*spec.knobs.subjectScale,.8*spec.knobs.subjectScale);
        break;
      case 'fgAccent':
        add(role,'particle-flock',{ count:spec.knobs.stickerCount,seed:spec.knobs.seed,shape:family==='live2d'?'heart':'bird' });
        if (spec.glassCard.enabled) add(role,'glass-player-card',{ ...spec.glassCard },.68,.36,.13);
        break;
      case 'fgTypography':
        add(role,'text-block',{ text:spec.copy.primaryTitle,subtitle:spec.copy.secondaryTitle },.88,.88,.18);
        break;
    }
  }
  const doc: Migrated = { schemaVersion:'3.7.2', docId:spec.templateId, family, templateId:'custom-style-created',
    title:spec.copy.primaryTitle, aspect:spec.aspect, ...DOC_V2_DIMENSIONS[spec.aspect], polarity:spec.polarity,
    palette:{ ...spec.palette }, layers, assets, sourceV1:structuredClone(spec) };
  assertEditorialDocV2(doc);
  return doc;
}

// V1 can represent only role-level order/visibility and its four original aspect ratios.
export function toEditorialSpecV1(doc: Migrated): EditorialPosterSpecV1 {
  assertEditorialDocV2(doc);
  if (doc.aspect === '21:9') throw new RangeError('UNSUPPORTED_V1_ASPECT');
  const spec = doc.sourceV1 ? structuredClone(doc.sourceV1) : createEditorialSpec(
    doc.family==='ark'?'ark-chronos':doc.family==='live2d'?'anime-duality':'kinetic-collage');
  spec.aspect = doc.aspect;
  spec.polarity = doc.polarity;
  spec.palette = { ...doc.palette };
  const front = doc.layers.find(l => l.euRole==='fgTypography')?.props;
  const back = doc.layers.find(l => l.euRole==='bgTypography')?.props;
  spec.copy.primaryTitle = typeof front?.text==='string' ? front.text : doc.title;
  if (typeof front?.subtitle==='string') spec.copy.secondaryTitle = front.subtitle;
  if (typeof back?.text==='string') spec.copy.backdropDisplay = back.text;
  const order = [...new Set([...doc.layers.map(l=>l.euRole), ...roles])];
  if (spec.layerOrder || order.some((role,i)=>role!==roles[i])) spec.layerOrder = order;
  const hidden = roles.filter(role=>doc.layers.some(l=>l.euRole===role) && !doc.layers.some(l=>l.euRole===role && l.visible));
  if (spec.hiddenLayers || hidden.length) spec.hiddenLayers = hidden;
  assertValid(spec);
  return spec;
}
