import { buildThemeCss, type ThemeConfig } from '@kaiwu/theme-engine';

export const ATELIER_LAYOUTS = { studio: '工作室', focus: '专注', compact: '紧凑' } as const;
export type AtelierLayout = keyof typeof ATELIER_LAYOUTS;
export const ATELIER_PALETTE_ORDER = ['warm-jade', 'cinnabar-porcelain', 'celadon-ink'] as const;
export type AtelierPalette = (typeof ATELIER_PALETTE_ORDER)[number];

export const ATELIER_PALETTES = {
  'warm-jade': {
    label: '暖玉宣纸', swatch: '#9C7751',
    light: {
      '--at-canvas': '#EACDB7',
      '--at-paper': '#FFF8EC',
      '--at-wash': '#F2E4D6',
      '--at-edge': '#E3C9B4',
      '--at-ink': '#32211B',
      '--at-muted': '#674E42',
      '--at-lacquer': '#512B2B',
      '--at-lacquer-ink': '#FFF2D9',
      '--at-cinnabar': '#743326',
      '--at-jade': '#335849',
      '--at-bronze': '#853D2C',
      '--at-gold': '#F0CE91',
      '--at-mist': '#9BA88B',
      '--at-rose': '#BD8C7A',
    },
    dark: {
      '--at-canvas': '#201915',
      '--at-paper': '#30261F',
      '--at-wash': '#3A3027',
      '--at-edge': '#695543',
      '--at-ink': '#FFF2DC',
      '--at-muted': '#D5C3AB',
      '--at-lacquer': '#412620',
      '--at-lacquer-ink': '#FFF0D5',
      '--at-cinnabar': '#F4AB8C',
      '--at-jade': '#A7CAAC',
      '--at-bronze': '#E9C49A',
      '--at-gold': '#F4D497',
      '--at-mist': '#819D86',
      '--at-rose': '#CF9C8C',
    },
  },
  'cinnabar-porcelain': {
    label: '朱砂白瓷', swatch: '#A94B3C',
    light: {
      '--at-canvas': '#EBD9D3',
      '--at-paper': '#FFFAF6',
      '--at-wash': '#F4E6DF',
      '--at-edge': '#CDB3A7',
      '--at-ink': '#371E1B',
      '--at-muted': '#69504A',
      '--at-lacquer': '#652A2B',
      '--at-lacquer-ink': '#FFF0DF',
      '--at-cinnabar': '#933731',
      '--at-jade': '#3C5B52',
      '--at-bronze': '#76503A',
      '--at-gold': '#F3C8A8',
      '--at-mist': '#A2A492',
      '--at-rose': '#AA787B',
    },
    dark: {
      '--at-canvas': '#241619',
      '--at-paper': '#342325',
      '--at-wash': '#412C2D',
      '--at-edge': '#705155',
      '--at-ink': '#FFEBE6',
      '--at-muted': '#DEBFB8',
      '--at-lacquer': '#48252B',
      '--at-lacquer-ink': '#FFF0E4',
      '--at-cinnabar': '#FFADA1',
      '--at-jade': '#A8D0BE',
      '--at-bronze': '#E9BB9F',
      '--at-gold': '#F7CCAB',
      '--at-mist': '#93A394',
      '--at-rose': '#D59A9F',
    },
  },
  'celadon-ink': {
    label: '青瓷水墨', swatch: '#5B7866',
    light: {
      '--at-canvas': '#DDE3D5',
      '--at-paper': '#F7F9ED',
      '--at-wash': '#E8EDDE',
      '--at-edge': '#BBC7B2',
      '--at-ink': '#23312B',
      '--at-muted': '#485B4F',
      '--at-lacquer': '#283F39',
      '--at-lacquer-ink': '#F3F6DD',
      '--at-cinnabar': '#794635',
      '--at-jade': '#315747',
      '--at-bronze': '#64583C',
      '--at-gold': '#E8D8A5',
      '--at-mist': '#90A999',
      '--at-rose': '#B89B86',
    },
    dark: {
      '--at-canvas': '#141D1A',
      '--at-paper': '#222E28',
      '--at-wash': '#2D3A32',
      '--at-edge': '#526657',
      '--at-ink': '#EFF6E8',
      '--at-muted': '#BFD2C0',
      '--at-lacquer': '#1E3731',
      '--at-lacquer-ink': '#EDF6E3',
      '--at-cinnabar': '#E7B19A',
      '--at-jade': '#9DD5B4',
      '--at-bronze': '#DACC9F',
      '--at-gold': '#E8D7A4',
      '--at-mist': '#87AA96',
      '--at-rose': '#D1AB97',
    },
  },
} as const;

const staticTokens = {
  '--at-font-body': '"Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif',
  '--at-font-display': '"Songti SC", "Noto Serif CJK SC", "STSong", "SimSun", Georgia, serif',
  '--at-font-number': '"Iowan Old Style", Baskerville, Georgia, "Microsoft YaHei UI", serif',
  '--at-panel-radius': '22px',
  '--at-dock-width': '224px',
  '--at-gap': '16px',
  '--at-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
};

function lightPalette(id: AtelierPalette) {
  return { id, label: ATELIER_PALETTES[id].label, tokens: ATELIER_PALETTES[id].light };
}

const config: ThemeConfig<AtelierPalette> = {
  defaultMode: 'light', defaultPalette: 'warm-jade',
  modes: { light: {}, dark: ATELIER_PALETTES['warm-jade'].dark },
  staticTokens, colorProperties: [], transitionDurationMs: 0,
  paletteOrder: ATELIER_PALETTE_ORDER,
  palettes: {
    'warm-jade': lightPalette('warm-jade'),
    'cinnabar-porcelain': lightPalette('cinnabar-porcelain'),
    'celadon-ink': lightPalette('celadon-ink'),
  },
  compoundOverrides: ATELIER_PALETTE_ORDER.map((id) => ({
    selector: `html[data-theme="dark"][data-palette="${id}"]`, tokens: ATELIER_PALETTES[id].dark,
  })),
};

export const ATELIER_THEME_CSS = buildThemeCss(config);

export function isAtelierPalette(value: unknown): value is AtelierPalette {
  return typeof value === 'string' && Object.hasOwn(ATELIER_PALETTES, value);
}

export function isAtelierLayout(value: unknown): value is AtelierLayout {
  return typeof value === 'string' && Object.hasOwn(ATELIER_LAYOUTS, value);
}
