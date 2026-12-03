import {
  applyDocumentThemeState,
  buildThemeCss,
  isThemeMode,
  type ThemeConfig,
  type ThemeMode,
} from '@kaiwu/theme-engine';

export const CODE_XR_PALETTE_ORDER = ['terracotta-glass', 'cobalt-frost', 'jade-linen'] as const;
export type CodeXrPaletteId = (typeof CODE_XR_PALETTE_ORDER)[number];
export type CodeXrThemeMode = ThemeMode;

export const CODE_XR_LAYOUTS = {
  studio: '工作室',
  focus: '专注',
  compact: '紧凑',
} as const;
export type CodeXrLayoutId = keyof typeof CODE_XR_LAYOUTS;

export const CODE_XR_PALETTES = {
  'terracotta-glass': {
    label: '暖陶玻璃', swatch: '#B83B29',
    light: {
      '--cx-bg': '#916650',
      '--cx-bg-glow': '#B49378',
      '--cx-surface': '#FFF8F2',
      '--cx-surface-elev': '#F2E4DA',
      '--cx-border': '#CFB7A8',
      '--cx-ink': '#221611',
      '--cx-muted': '#5D433A',
      '--cx-accent': '#B83B29',
      '--cx-accent-ink': '#FFFFFF',
      '--cx-dock-bg': '#8F4B39',
      '--cx-dock-ink': '#FFF8F2',
      '--cx-dock-muted': '#FFF0E6',
      '--cx-chart-cost': '#635398',
      '--cx-channel-social': '#AD7229',
      '--cx-channel-partners': '#347865',
    },
    dark: {
      '--cx-bg': '#171210',
      '--cx-bg-glow': '#433025',
      '--cx-surface': '#261D19',
      '--cx-surface-elev': '#312521',
      '--cx-border': '#705346',
      '--cx-ink': '#FAF2EB',
      '--cx-muted': '#D3BEB4',
      '--cx-accent': '#F5B29E',
      '--cx-accent-ink': '#2C140E',
      '--cx-dock-bg': '#462B24',
      '--cx-dock-ink': '#FFF8F2',
      '--cx-dock-muted': '#EBD6CB',
      '--cx-chart-cost': '#B9A8E8',
      '--cx-channel-social': '#EDB65E',
      '--cx-channel-partners': '#76C5AE',
    },
  },
  'cobalt-frost': {
    label: '钴蓝雾玻璃', swatch: '#254D94',
    light: {
      '--cx-bg': '#647C9A',
      '--cx-bg-glow': '#ACC8E5',
      '--cx-surface': '#F7FBFF',
      '--cx-surface-elev': '#E6EFFA',
      '--cx-border': '#AFBED0',
      '--cx-ink': '#142238',
      '--cx-muted': '#3C526A',
      '--cx-accent': '#254D94',
      '--cx-accent-ink': '#FFFFFF',
      '--cx-dock-bg': '#294875',
      '--cx-dock-ink': '#F5FAFF',
      '--cx-dock-muted': '#E1EFFF',
      '--cx-chart-cost': '#6550A0',
      '--cx-channel-social': '#B17535',
      '--cx-channel-partners': '#27796F',
    },
    dark: {
      '--cx-bg': '#101620',
      '--cx-bg-glow': '#263D5A',
      '--cx-surface': '#1B2738',
      '--cx-surface-elev': '#253449',
      '--cx-border': '#4D6590',
      '--cx-ink': '#F3F7FF',
      '--cx-muted': '#C3D2E7',
      '--cx-accent': '#A9C8FF',
      '--cx-accent-ink': '#122648',
      '--cx-dock-bg': '#223758',
      '--cx-dock-ink': '#F5FAFF',
      '--cx-dock-muted': '#D4E5FF',
      '--cx-chart-cost': '#C3ACF5',
      '--cx-channel-social': '#F4C288',
      '--cx-channel-partners': '#73D6C6',
    },
  },
  'jade-linen': {
    label: '青玉亚麻玻璃', swatch: '#356344',
    light: {
      '--cx-bg': '#6D8268',
      '--cx-bg-glow': '#ABB299',
      '--cx-surface': '#F8FBF1',
      '--cx-surface-elev': '#E7EEDD',
      '--cx-border': '#B5C7AF',
      '--cx-ink': '#17291F',
      '--cx-muted': '#435946',
      '--cx-accent': '#356344',
      '--cx-accent-ink': '#FFFFFF',
      '--cx-dock-bg': '#34563D',
      '--cx-dock-ink': '#F4F9EE',
      '--cx-dock-muted': '#E5F1DE',
      '--cx-chart-cost': '#66558F',
      '--cx-channel-social': '#A47231',
      '--cx-channel-partners': '#427989',
    },
    dark: {
      '--cx-bg': '#111A16',
      '--cx-bg-glow': '#324738',
      '--cx-surface': '#202E26',
      '--cx-surface-elev': '#293A30',
      '--cx-border': '#52725E',
      '--cx-ink': '#F0F7EF',
      '--cx-muted': '#C1D6C3',
      '--cx-accent': '#A5D9B3',
      '--cx-accent-ink': '#183924',
      '--cx-dock-bg': '#294232',
      '--cx-dock-ink': '#F4F9EE',
      '--cx-dock-muted': '#D9ECDD',
      '--cx-chart-cost': '#C4AEEC',
      '--cx-channel-social': '#ECC083',
      '--cx-channel-partners': '#83CCDE',
    },
  },
} as const;

const themeConfig: ThemeConfig<CodeXrPaletteId> = {
  defaultMode: 'light',
  defaultPalette: 'terracotta-glass',
  colorProperties: [],
  staticTokens: {
    '--cx-font-sans': '"Segoe UI", "PingFang SC", "Microsoft YaHei UI", system-ui, sans-serif',
    '--cx-font-mono': '"Cascadia Mono", "SFMono-Regular", Consolas, monospace',
    '--cx-radius-panel': '22px',
    '--cx-dock-width': '220px',
    '--cx-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
  },
  modes: { light: {}, dark: {} },
  palettes: {
    'terracotta-glass': {
      id: 'terracotta-glass', label: CODE_XR_PALETTES['terracotta-glass'].label,
      tokens: CODE_XR_PALETTES['terracotta-glass'].light,
    },
    'cobalt-frost': {
      id: 'cobalt-frost', label: CODE_XR_PALETTES['cobalt-frost'].label,
      tokens: CODE_XR_PALETTES['cobalt-frost'].light,
    },
    'jade-linen': {
      id: 'jade-linen', label: CODE_XR_PALETTES['jade-linen'].label,
      tokens: CODE_XR_PALETTES['jade-linen'].light,
    },
  },
  paletteOrder: CODE_XR_PALETTE_ORDER,
  compoundOverrides: [
    { selector: 'html[data-theme="dark"]', tokens: CODE_XR_PALETTES['terracotta-glass'].dark },
    ...CODE_XR_PALETTE_ORDER.map((id) => ({
      selector: `html[data-theme="dark"][data-palette="${id}"]`,
      tokens: CODE_XR_PALETTES[id].dark,
    })),
    {
      selector: 'html:not([data-theme="dark"]):is(:not([data-palette]), [data-palette="terracotta-glass"])',
      tokens: {
        '--cx-room-shadow': '#211710',
        '--cx-room-window': '#fae9cf',
        '--cx-room-wood': '#79472d',
        '--cx-stage-tint': 'linear-gradient(138deg, #e4b99f80, #c38c7070 54%, #d6ad92a0)',
        '--cx-sprint-start': '#c03d2d',
        '--cx-sprint-end': '#aa2d20',
        '--cx-sprint-light': '#ea735c',
        '--cx-kpi-start': '#be3625',
        '--cx-kpi-end': '#a92d21',
      },
    },
    {
      selector: 'html[data-theme="dark"]:is(:not([data-palette]), [data-palette="terracotta-glass"])',
      tokens: {
        '--cx-room-shadow': '#100b09',
        '--cx-room-window': '#83604b',
        '--cx-room-wood': '#472c1f',
        '--cx-sprint-start': '#b53c2b',
        '--cx-sprint-end': '#842418',
        '--cx-sprint-light': '#c65a46',
        '--cx-kpi-start': '#b43b29',
        '--cx-kpi-end': '#8e291d',
      },
    },
  ],
  transitionDurationMs: 0,
};

export const isCodeXrThemeMode = isThemeMode;

export function isCodeXrPaletteId(value: unknown): value is CodeXrPaletteId {
  return typeof value === 'string' && Object.hasOwn(CODE_XR_PALETTES, value);
}

export function isCodeXrLayoutId(value: unknown): value is CodeXrLayoutId {
  return typeof value === 'string' && Object.hasOwn(CODE_XR_LAYOUTS, value);
}

export function buildCodeXrThemeCss(): string {
  return buildThemeCss(themeConfig);
}

export function applyCodeXrDocumentTheme(
  doc: Document | null | undefined,
  state: { theme?: CodeXrThemeMode; palette?: CodeXrPaletteId; layout?: CodeXrLayoutId },
): void {
  applyDocumentThemeState(doc, state);
  if (doc && state.theme) doc.documentElement.style.colorScheme = state.theme;
}
