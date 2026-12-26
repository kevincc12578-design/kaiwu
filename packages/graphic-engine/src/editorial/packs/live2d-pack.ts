import type { EditorialLayerDocV2, EditorialPackEntry } from '../doc-schema.js';
import { cherryKissFiles, cherryKissLayers, createCherryKissRig, withCherryKissAssets } from '../cherry-kiss-rig.js';

const title = '甜蜜的偏执 · CHERRY KISS';

export function createLive2DCherryKissDoc(overrides: Partial<EditorialLayerDocV2> = {}): EditorialLayerDocV2 {
  const aspect = overrides.aspect ?? '16:9';
  // This pack retains the source frame dimensions for the wide cinema preset.
  const [w, h] = ({
    '16:9': [1280, 720], '21:9': [1280, 568], '3:4': [900, 1200],
    '1:1': [1080, 1080], '9:16': [900, 1600],
  } as const)[aspect];
  const width = overrides.width ?? w, height = overrides.height ?? h;
  const doc: EditorialLayerDocV2 = {
    schemaVersion: '3.7.2', docId: 'cherry-kiss-01', templateId: 'live2d-cherry-kiss',
    family: 'live2d', title, aspect, width, height, polarity: 'vivid',
    palette: {
      backdrop: '#521424', backdropAlt: '#FFEBA1', accent: '#FF477F',
      accentSecondary: '#DB245B', ink: '#50182C', inkMuted: '#843D48', stroke: '#FFF4D3',
    },
    layers: cherryKissLayers(width, height), live2d: createCherryKissRig(), assets: {},
    ...overrides,
  };
  return withCherryKissAssets(doc);
}

export const LIVE2D_PACK_ENTRIES: EditorialPackEntry[] = [
  { meta: { id: 'live2d-cherry-kiss', family: 'live2d', title,
    assetKeys: cherryKissFiles.map(file => file.split('/').pop()!.slice(0,-4)) }, create: createLive2DCherryKissDoc },
];
