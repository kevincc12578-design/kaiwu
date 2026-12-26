import type {
  EditorialLayerDocV2 as Doc, EditorialLayerNodeV2 as Layer, EditorialPackEntry, EditorialPackTemplateId,
} from '../doc-schema.js';

type ArkId = Extract<EditorialPackTemplateId, `ark-${string}`>;
type Palette = Doc['palette'];
type Box = [cx: number, cy: number, width: number, height: number, rotation?: number];
type Effects = Partial<Pick<Layer, 'blendMode' | 'opacity' | 'outline'>>;

const white = '#FFFFFF';
const klein = '#0B28FF';
const song = 'Songti SC, STSong, SimSun, serif';
const page: Box = [450, 600, 900, 1200];

// Design coordinates are centres in the 900 × 1200 proof. Keep the document
// normalized so a canvas resize never changes an individual layer's anchor.
function layer(id: string, name: string, kind: Layer['kind'], euRole: Layer['euRole'],
  [cx, cy, w, h, rotation = 0]: Box, props: Layer['props'], effects: Effects = {}): Layer {
  return {
    id, name, kind, euRole, visible: true, locked: kind === 'subject-image',
    opacity: 1, blendMode: 'normal', ...effects,
    transform: { x: cx / 900, y: cy / 1200, width: w / 900, height: h / 1200, scaleX: 1, scaleY: 1, rotation },
    props,
  };
}

function paper(id: string, name: string, p: Palette) {
  return layer(id, name, 'backdrop-gradient', 'backdrop', page, { color: p.backdrop, color2: p.backdropAlt });
}

function chronos(p: Palette, assetKey: string): Layer[] {
  // Both halves share the same tilted ellipse. Only the near arc crosses the bust.
  const orbit: Box = [450, 574, 630, 168, -14];
  return [
    paper('layer_bg_grad', '午夜渐层', p),
    layer('layer_split_plane', '斜切冷灰面', 'split-plane', 'backdrop', page,
      { color: p.inkMuted, variant: 'diagonal', split: .54, slope: .3 }),
    // A pure white difference stroke on the mid-grey plane would almost disappear.
    // Use silver so the lower ticks resolve to #474747 and the upper ticks stay light.
    layer('layer_pocket_watch', '差值罗马怀表', 'astrolabe-dial', 'bgTypography', [450, 570, 1000, 1000, -12],
      { variant: 'pocket-watch', color: p.accentSecondary, crown: true, roman: true }, { blendMode: 'difference' }),
    layer('layer_snow_mountains', '雪山双峰', 'mountain-silhouette', 'backdrop', [450, 1038, 900, 324],
      { variant: 'snow', color: p.backdrop, snowColor: p.ink, seed: 530 }),
    layer('layer_star_chain_back', '肩后星链', 'orbit-stars', 'bgTypography', orbit,
      { arc: 'back', color: p.accent, count: 15, size: 32, seed: 18 }),
    layer('layer_subject_angel', '羽翼雕像', 'subject-image', 'midSubject', [450, 758, 704, 942],
      { assetKey }, { outline: { enabled: true, color: p.accent, offsetX: -6, offsetY: 5, strokeWidth: 5, glowBlur: 0 } }),
    layer('layer_star_chain_front', '胸前星链', 'orbit-stars', 'fgAccent', orbit,
      { arc: 'front', color: p.accent, count: 13, size: 44, seed: 23 }),
    layer('layer_text_bird_clip', '诗句飞鸟剪影', 'clipped-text-silhouette', 'fgAccent', [714, 157, 314, 238, -12],
      { shape: 'bird', text: '群山把夜色托起，星辰沿着羽尖滑落。钟声掠过雪线，余音在飞鸟的翅下回旋。', color: p.accent, fontSize: 10 }),
    layer('layer_flock_birds', '掠过雪岭的飞鸟', 'particle-flock', 'fgAccent', [167, 775, 289, 366, 12],
      { shape: 'bird', color: p.backdrop, color2: p.accent, colors: [p.backdrop, p.ink, p.accent], count: 16, size: 35, seed: 530 }),
    layer('layer_title_left', '时序与英文题记', 'vertical-calligraphy', 'fgTypography', [102, 166, 146, 272],
      { text: '时序', subtitle: 'TIME HAS ITS ORDER', fontFamily: song, fontSize: 114, color: p.ink }),
    layer('layer_title_right', '流转与黑底短签', 'vertical-calligraphy', 'fgTypography', [787, 902, 166, 330],
      { text: '流转', caption: '星移，雪落无声', captionColor: white, captionBackground: p.backdrop,
        fontFamily: song, fontSize: 124, color: p.ink }),
  ];
}

function crowSpire(p: Palette, assetKey: string): Layer[] {
  return [
    paper('layer_paper_white', '冷白纸面', p),
    layer('layer_spire_watermark', '哥特双塔水印', 'palace-wave-motif', 'backdrop', [450, 447, 930, 810],
      { variant: 'spire', color: p.accentSecondary, color2: white, seed: 78 }, { opacity: .28 }),
    layer('layer_cobalt_bottom', '钴蓝城墙暗纹', 'split-plane', 'backdrop', [450, 972, 900, 456],
      { variant: 'horizontal', split: 0, color: p.accent, texture: 'spire' }),
    layer('layer_star_frame', '月夜星图画框', 'accent-plate', 'backdrop', [450, 538, 526, 704],
      { variant: 'star-map', color: p.accentSecondary, color2: white, grid: true, moon: true, seed: 317 }),
    layer('layer_cross_back', '淡蓝十字星轨', 'orbit-stars', 'bgTypography', [442, 541, 812, 578, -23],
      { variant: 'cross', color: p.inkMuted, count: 9, seed: 46 }),
    layer('layer_subject_crow', '白边展翼鸦', 'subject-image', 'midSubject', [438, 555, 738, 800],
      { assetKey }, { outline: { enabled: true, color: p.stroke, offsetX: 0, offsetY: 0, strokeWidth: 7, glowBlur: 0 } }),
    layer('layer_orbit_beads', '黑白星珠轨道', 'orbit-stars', 'fgAccent', [454, 522, 850, 328, 24],
      { variant: 'beads', color: p.ink, color2: white, count: 19, seed: 19 }),
    layer('layer_blue_flowers', '三朵蓝野花', 'particle-flock', 'fgAccent', [442, 510, 720, 650],
      { shape: 'flower', color: p.accent, count: 3, size: 102, seed: 8990 }),
    layer('layer_titles_top', '孤堡题字与暮色边款', 'text-block', 'fgTypography', [450, 99, 810, 138],
      { text: '鸦守孤\n堡静静而立', subtitle: 'CROW CIRCLES\nTHE SPIRE', caption: '暮色\n渐浓渐深',
        variant: 'spire', color: p.accent, captionColor: white, fontFamily: song, fontSize: 55 }),
    layer('layer_script_bottom', 'High Wall 与城下小诗', 'stroked-display-type', 'fgTypography', [450, 1052, 840, 226],
      { text: 'High Wall', subtitle: 'The last wing folds the daylight into stone.', color: white,
        variant: 'script', fontFamily: 'Edwardian Script ITC, Segoe Script, cursive', fontWeight: 400,
        fontSize: 191, subtitleSize: 15, strokeWidth: 1 }),
  ];
}

function seashell(p: Palette, assetKey: string): Layer[] {
  return [
    paper('layer_white_canvas', '贝瓷白底', p),
    layer('layer_blue_block', '深海蓝竖幅', 'accent-plate', 'backdrop', [382, 488, 362, 770],
      { color: p.accent, shape: 'rect' }),
    layer('layer_ring_text', '听潮双环诗', 'path-ring-text', 'bgTypography', [449, 501, 760, 760],
      { color: p.ink, fontSize: 20, rings: 2, innerText: '风从海上来，潮向月边生。每一道细纹，都藏着一次涨落。',
        text: '潮水退去的时候，沙滩留下海的指纹。把一枚贝壳贴近耳朵，听远处的浪花一层一层，漫过脚背。' }),
    // The engraved shell sits left of centre in its transparent source.
    layer('layer_subject_shell', '蓝白线雕海螺', 'subject-image', 'midSubject', [531, 536, 563, 798, 12],
      { assetKey }, { outline: { enabled: true, color: white, offsetX: 0, offsetY: 0, strokeWidth: 2, glowBlur: 5 } }),
    layer('layer_hollow_stars', '空心四芒星', 'orbit-stars', 'fgAccent', [444, 489, 804, 535, -28],
      { variant: 'hollow', color: p.accent, color2: white, hollow: true, showOrbit: false, count: 9, seed: 83 }),
    layer('layer_inset_crop', '贝纹局部切片', 'accent-plate', 'fgAccent', [161, 846, 170, 170],
      { variant: 'crop', assetKey, color: p.accent, cropX: .47, cropY: .36, zoom: 3.5 }),
    layer('layer_title_cn', '拾贝与海风题记', 'vertical-calligraphy', 'fgTypography', [768, 682, 140, 294],
      { text: '拾贝', subtitle: '海 贝\n小 壳', caption: '海风轻轻吹了过来', color: p.ink, fontSize: 120,
        fontFamily: song, stroke: p.accent, strokeWidth: 4 }),
    layer('layer_footer_serif', 'SEASHELL 空心衬线', 'stroked-display-type', 'fgTypography', [450, 1081, 870, 194],
      { text: 'SEASHELL', color: p.accent, stroke: p.accent, hollow: true, fontSize: 189, fontWeight: 500,
        fontFamily: 'Bodoni MT, Times New Roman, serif', strokeWidth: 2 }),
  ];
}

function branchBird(p: Palette, assetKey: string): Layer[] {
  return [
    paper('layer_mist_paper', '雾色宣纸', p),
    layer('layer_mist_mountains', '山石淡墨', 'mountain-silhouette', 'backdrop', [450, 1018, 900, 364],
      { variant: 'ink', color: p.inkMuted, snowColor: p.backdropAlt, seed: 905 }, { opacity: .56 }),
    layer('layer_cobalt_square', '群青方印与界线', 'accent-plate', 'backdrop', [411, 448, 502, 502],
      { shape: 'rect', color: p.accent, frame: true }),
    layer('layer_subject_branch', '斜入画面的枯枝', 'subject-image', 'midSubject', [539, 646, 802, 1065, -6],
      { assetKey, clearInteriorHoles: true }, { blendMode: 'multiply' }),
    layer('layer_white_birds', '向左下飞散的白鸟', 'particle-flock', 'fgAccent', [328, 568, 624, 212, -36],
      { shape: 'bird', color: white, color2: white, size: 35, count: 21, seed: 127 }),
    layer('layer_diagonal_poem', '斜线上的诗', 'text-block', 'fgTypography', [492, 774, 834, 40, -32],
      { text: '风吹过树梢，枝头轻了一下。再抬头，鸟鸣已在山的另一边。', color: p.accentSecondary, fontSize: 16, rule: true }),
    layer('layer_title_cn', '枝头鸟竖题', 'vertical-calligraphy', 'fgTypography', [95, 184, 106, 300],
      { text: '枝头鸟', subtitle: 'BIRD ON THE TREE', color: p.ink, fontFamily: song, fontSize: 81 }),
    layer('layer_micro_stamp', '飞鸟恋树边印', 'text-block', 'fgTypography', [795, 91, 110, 92],
      { variant: 'stamp', text: '飞鸟\n恋树', caption: '枝头飞鸟 自在鸣唱', fontSize: 24, color: p.accent }),
  ];
}

// Standalone documents can be opened without the studio's PNG table. Each
// silhouette is passive vector artwork, in the same registration as the PNG.
function silhouette(viewBox: string, drawing: string) {
  return 'data:image/svg+xml;base64,' + btoa(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${drawing}</svg>`,
  );
}

function wingedFigure() {
  const feathers = Array.from({ length: 13 }, (_, i) =>
    `<path transform="rotate(${-5 * i} 0 0)" d="M0 0 Q-115 -19 -152 -122 Q-135 -79 -42 -58 Q-5 -45 0 0Z"/>`,
  ).join('');
  return silhouette('-180 0 360 482', `
    <g transform="translate(0 147) scale(.86 1)" fill="#EEF1F8" stroke="#394158" stroke-width="1.4">
      ${feathers}<g transform="scale(-1 1)">${feathers}</g>
    </g>
    <path fill="#D2D6E2" d="M-8 126C-42 138 -46 145 -43 163L-26 207Q-29 290 -67 408L-45 398L-53 437Q-8 456 58 429L36 337L25 234L30 189Q61 134 11 126L12 118Q17 118 18 108L22 107L17 98Q21 81 0 80Q-23 83 -15 108Z"/>
    <path fill="#49536A" d="M-28 146Q-7 180 28 153Q-4 190 -28 146M-23 206Q-6 209 29 174L-19 242L-6 214ZM-33 389L5 224L-19 409ZM17 257L37 410L15 390Z"/>
    <g fill="none" stroke="#F7F8FF" stroke-width="3"><ellipse cy="77" rx="30" ry="6"/>
      <path d="M-25 135Q1 149 19 132M-24 196Q8 188 26 163M13 221L-6 422M-11 235L-30 342"/>
    </g>`);
}

function raven() {
  const wing = Array.from({ length: 12 }, (_, i) =>
    `<path transform="rotate(${4.6 * i})" d="M-14 0 Q25 -41 ${101 - i * 4} -121 Q83 -8 20 20Z"/>`,
  ).join('');
  return silhouette('0 0 256 277', `
    <g fill="#090E1A" stroke="#535B70" stroke-width=".8" transform="translate(130 135) scale(.84 1)">
      ${wing}<g transform="rotate(180)">${wing}</g>
    </g>
    <path fill="#090E1A" d="M26 124Q39 113 48 113Q62 95 104 112Q152 105 178 152L230 164Q228 204 196 219L154 175Q89 170 73 143Q63 125 26 124Z"/>
    <circle cx="62" cy="115" r="2" fill="#FAFDFF"/>
    <path stroke="#677498" fill="none" d="M34 120L53 119M77 113Q119 117 150 136M168 162L214 202M173 158L222 193M173 166L202 204"/>`);
}

function conch() {
  const ridges = Array.from({ length: 17 }, (_, i) =>
    `<path transform="translate(0 ${78 + 8 * i}) scale(${1 - i * .038} 1)" d="M-80 -25 Q-76 -1 -44 -9 Q-4 -33 41 -5 L81 -29 Q61 -6 42 4 Q10 -3 -40 -1Z"/>`,
  ).join('');
  return silhouette('0 0 229 325', `
    <g transform="translate(94 0)" fill="#F7F9FC" stroke="#122B92" stroke-width="1.6">
      <path d="M0 10L-17 44L-39 91L-46 116L-15 200L0 279L12 212L51 110L26 61Z"/>
      ${ridges}
      <path d="M50 78Q88 127 33 165Q8 183 0 243Q-20 129 50 78Z"/>
      <path fill="#172F95" d="M46 91Q65 123 31 152L5 189Q0 109 46 91Z"/>
      <path fill="none" stroke-width="2" d="M-7 26L6 21M-12 36L11 29M-17 44L15 36M-23 56L20 43M-30 68L25 52"/>
    </g>`);
}

function winterBranch() {
  const twig = '<path d="M0 0L-27 -18L-42 -44L-67 -60M-27 -18L-62 -15L-81 -33M-42 -44L-39 -69L-46 -80M-61 -15L-71 -6"/>';
  return silhouette('0 0 263 349', `
    <g fill="#171922" stroke="#171922" stroke-linecap="round">
      <path d="M217 338L197 281L174 251L123 230L95 206L100 169L85 133L52 99L58 67L66 101L99 125L119 158L114 198L137 219L180 231L217 260L253 333L241 324L232 341Z"/>
      <g fill="none" stroke-width="3">
        <path d="M104 176L77 153L49 153L11 132M92 129L135 122L164 147L221 164M60 92L81 65L126 41M135 226L164 198L190 201"/>
        <g transform="translate(62 92) rotate(12)">${twig}</g>
        <g transform="translate(85 63) scale(-.67 .65)">${twig}</g>
        <g transform="translate(81 154) rotate(-42) scale(.83)">${twig}</g>
        <g transform="translate(181 151) scale(-.9 .74)">${twig}</g>
        <g transform="translate(199 267) rotate(32) scale(.73)">${twig}</g>
      </g>
      <path stroke="#D9DFEA" stroke-width="2" fill="none" d="M232 332L214 279L180 243L148 231M114 213L104 190L111 156L80 119"/>
    </g>`);
}

interface Master {
  title: string;
  polarity: Doc['polarity'];
  palette: Palette;
  key: string;
  fallback: () => string;
  compose: (palette: Palette, assetKey: string) => Layer[];
}

const masters: Record<ArkId, Master> = {
  'ark-chronos': {
    title: '时序流转', polarity: 'dark', key: 'chronos-wings', fallback: wingedFigure, compose: chronos,
    palette: { backdrop: '#07090F', backdropAlt: '#111623', accent: klein, accentSecondary: '#C2C6CE',
      ink: white, inkMuted: '#7B7F87', stroke: klein },
  },
  'ark-crow-spire': {
    title: '鸦守孤堡 · High Wall', polarity: 'inverted', key: 'crow-wings', fallback: raven, compose: crowSpire,
    palette: { backdrop: '#F6F8FC', backdropAlt: '#F6F8FC', accent: klein, accentSecondary: '#1D6BFF',
      ink: '#090E1A', inkMuted: '#92BCFF', stroke: white },
  },
  'ark-seashell': {
    title: '拾贝 · SEASHELL', polarity: 'inverted', key: 'seashell-line', fallback: conch, compose: seashell,
    palette: { backdrop: '#F7F9FC', backdropAlt: '#F7F9FC', accent: '#1E4BFF', accentSecondary: '#91AAFF',
      ink: '#1233C8', inkMuted: '#5F7AFF', stroke: white },
  },
  'ark-branch-bird': {
    title: '枝头鸟 · BIRD ON THE TREE', polarity: 'inverted', key: 'ink-branch', fallback: winterBranch, compose: branchBird,
    palette: { backdrop: '#F2F4F7', backdropAlt: '#E5E9F0', accent: '#1638FF', accentSecondary: '#4635BD',
      ink: '#141620', inkMuted: '#898F9D', stroke: white },
  },
};

const sizes: Record<Doc['aspect'], [number, number]> = {
  '3:4': [900, 1200], '16:9': [1280, 720], '1:1': [1080, 1080], '9:16': [900, 1600], '21:9': [1680, 720],
};

export function createArkPackDoc(id: EditorialPackTemplateId, overrides: Partial<Doc> = {}): Doc {
  if (!Object.hasOwn(masters, id)) throw new RangeError(`Unknown Ark template: ${id}`);
  const master = masters[id as ArkId];
  const { assets: images, layers, palette: colors, ...options } = overrides;
  const aspect = options.aspect ?? '3:4';
  const [width, height] = sizes[aspect];
  const palette = { ...master.palette, ...colors };
  const assets = { ...images };
  if (!assets[master.key]) assets[master.key] = master.fallback();
  return {
    docId: id, title: master.title, polarity: master.polarity, width, height, ...structuredClone(options),
    schemaVersion: '3.7.2', family: 'ark', templateId: id, aspect, palette, assets,
    layers: layers ? structuredClone(layers) : master.compose(palette, master.key),
  };
}

export const ARK_PACK_ENTRIES: EditorialPackEntry[] = (Object.keys(masters) as ArkId[]).map(id => ({
  meta: { id, family: 'ark', title: masters[id].title, defaultAspect: '3:4', assetKeys: [masters[id].key] },
  create: overrides => createArkPackDoc(id, overrides),
}));
