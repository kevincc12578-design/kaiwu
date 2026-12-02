import {
  applyDocumentThemeState,
  buildThemeCss,
  isThemeMode,
  type ThemeConfig,
  type ThemeMode,
  type ThemePaletteDefinition,
} from '@kaiwu/theme-engine';

export type VeltrixPaletteId = 'ember' | 'glacier' | 'mint' | 'lilac' | 'graphite';

export type VeltrixThemeMode = ThemeMode;

export interface VeltrixPaletteTokens {
  readonly id: VeltrixPaletteId;
  readonly label: string;
  readonly heroFrom: string;
  readonly heroMid: string;
  readonly heroTo: string;
  readonly accent: string;
  readonly accentSoft: string;
  readonly accentTier2: string;
  readonly accentTier3: string;
  readonly accentTier4: string;
  readonly retentionGlow: string;
  readonly swatchLight: string;
  readonly swatchColor: string;
}

export interface VeltrixThemeTokens {
  readonly colorScheme: VeltrixThemeMode;
  readonly bg: string;
  readonly surface: string;
  readonly surfaceElev: string;
  readonly surfaceProgress: string;
  readonly ink: string;
  readonly inkDark: string;
  readonly muted: string;
  readonly border: string;
  readonly pillBg: string;
  readonly pillInk: string;
  readonly danger: string;
}

export const VELTRIX_COLOR_PROPERTIES = [
  '--vx-hero-from',
  '--vx-hero-mid',
  '--vx-hero-to',
  '--vx-accent',
  '--vx-accent-soft',
  '--vx-accent-tier2',
  '--vx-accent-tier3',
  '--vx-accent-tier4',
  '--retention-glow',
] as const;

export const VELTRIX_PALETTE_ORDER: readonly VeltrixPaletteId[] = [
  'glacier',
  'ember',
  'mint',
  'lilac',
  'graphite',
] as const;

export const VELTRIX_PALETTES: Readonly<Record<VeltrixPaletteId, VeltrixPaletteTokens>> = {
  ember: {
    id: 'ember',
    label: 'Ember',
    heroFrom: '#EAB089',
    heroMid: '#F7E1CD',
    heroTo: '#FFFDF9',
    accent: '#F0A36C',
    accentSoft: '#F7DAC0',
    accentTier2: '#8E837A',
    accentTier3: '#605954',
    accentTier4: '#413E3B',
    retentionGlow: 'rgba(212, 134, 86, 0.44)',
    swatchLight: '#F7E1CD',
    swatchColor: '#F0A36C',
  },
  glacier: {
    id: 'glacier',
    label: 'Glacier',
    heroFrom: '#8BC0F5',
    heroMid: '#D7EBFC',
    heroTo: '#FAFDFF',
    accent: '#6EB3F7',
    accentSoft: '#CBE4FC',
    accentTier2: '#798897',
    accentTier3: '#535E6B',
    accentTier4: '#3A424C',
    retentionGlow: 'rgba(104, 170, 240, 0.42)',
    swatchLight: '#D7EBFC',
    swatchColor: '#6EB3F7',
  },
  mint: {
    id: 'mint',
    label: 'Mint',
    heroFrom: '#7EE2BA',
    heroMid: '#D5F6E8',
    heroTo: '#F9FFFC',
    accent: '#5ADAA6',
    accentSoft: '#CAF4E1',
    accentTier2: '#7C8F87',
    accentTier3: '#55645E',
    accentTier4: '#3B4541',
    retentionGlow: 'rgba(68, 198, 146, 0.42)',
    swatchLight: '#D5F6E8',
    swatchColor: '#5ADAA6',
  },
  lilac: {
    id: 'lilac',
    label: 'Lilac',
    heroFrom: '#C9A4F5',
    heroMid: '#EADBFB',
    heroTo: '#FDFBFF',
    accent: '#BC92F2',
    accentSoft: '#E2CEFA',
    accentTier2: '#887E95',
    accentTier3: '#5E5769',
    accentTier4: '#423D4B',
    retentionGlow: 'rgba(182, 138, 240, 0.42)',
    swatchLight: '#EADBFB',
    swatchColor: '#BC92F2',
  },
  graphite: {
    id: 'graphite',
    label: 'Graphite',
    heroFrom: '#B8CE8A',
    heroMid: '#E2E9D6',
    heroTo: '#FAFBF7',
    accent: '#B8E36E',
    accentSoft: '#D8E7BC',
    accentTier2: '#84897F',
    accentTier3: '#5B5F57',
    accentTier4: '#40433D',
    retentionGlow: 'rgba(168, 212, 104, 0.36)',
    swatchLight: '#E2E9D6',
    swatchColor: '#B8E36E',
  },
};

export const VELTRIX_THEME_MODES: Readonly<Record<VeltrixThemeMode, VeltrixThemeTokens>> = {
  dark: {
    colorScheme: 'dark',
    bg: '#07080A',
    surface: '#111215',
    surfaceElev: '#1A1B1F',
    surfaceProgress: '#1F2126',
    ink: '#F3F4F6',
    inkDark: '#14110F',
    muted: '#848790',
    border: '#1E2025',
    pillBg: '#F5F5F4',
    pillInk: '#101113',
    danger: '#DF7888',
  },
  light: {
    colorScheme: 'light',
    bg: '#F3F2EE',
    surface: '#FFFFFF',
    surfaceElev: '#EAE8E1',
    surfaceProgress: '#E2DFD7',
    ink: '#141517',
    inkDark: '#14110F',
    muted: '#5D6068',
    border: '#DFDDD5',
    pillBg: '#141517',
    pillInk: '#FFFFFF',
    danger: '#B4344D',
  },
};

export const VELTRIX_LIGHT_EMBER_OVERRIDES = {
  accent: '#D87D43',
  accentSoft: '#E8B892',
  accentTier2: '#9F9288',
  accentTier3: '#746C66',
  accentTier4: '#524D49',
} as const;

function toPaletteDefinition(
  palette: VeltrixPaletteTokens,
): ThemePaletteDefinition<VeltrixPaletteId> {
  return {
    id: palette.id,
    label: palette.label,
    swatches: [palette.swatchLight, palette.swatchColor],
    tokens: {
      '--vx-hero-from': palette.heroFrom,
      '--vx-hero-mid': palette.heroMid,
      '--vx-hero-to': palette.heroTo,
      '--vx-accent': palette.accent,
      '--vx-accent-soft': palette.accentSoft,
      '--vx-accent-tier2': palette.accentTier2,
      '--vx-accent-tier3': palette.accentTier3,
      '--vx-accent-tier4': palette.accentTier4,
      '--retention-glow': palette.retentionGlow,
    },
  };
}

export const VELTRIX_THEME_CONFIG: ThemeConfig<VeltrixPaletteId> = {
  defaultMode: 'dark',
  defaultPalette: 'ember',
  colorProperties: [
    { name: '--vx-hero-from', initialValue: VELTRIX_PALETTES.ember.heroFrom },
    { name: '--vx-hero-mid', initialValue: VELTRIX_PALETTES.ember.heroMid },
    { name: '--vx-hero-to', initialValue: VELTRIX_PALETTES.ember.heroTo },
    { name: '--vx-accent', initialValue: VELTRIX_PALETTES.ember.accent },
    { name: '--vx-accent-soft', initialValue: VELTRIX_PALETTES.ember.accentSoft },
    { name: '--vx-accent-tier2', initialValue: VELTRIX_PALETTES.ember.accentTier2 },
    { name: '--vx-accent-tier3', initialValue: VELTRIX_PALETTES.ember.accentTier3 },
    { name: '--vx-accent-tier4', initialValue: VELTRIX_PALETTES.ember.accentTier4 },
    { name: '--retention-glow', initialValue: VELTRIX_PALETTES.ember.retentionGlow },
  ],
  staticTokens: {
    '--vx-font-sans': '"Inter", "Noto Sans SC", system-ui, sans-serif',
    '--vx-font-display': '"Space Grotesk", "Inter", "Noto Sans SC", system-ui, sans-serif',
    '--vx-font-mono': '"JetBrains Mono", "Noto Sans SC", ui-monospace, monospace',
    '--vx-radius-card': '20px',
    '--vx-radius-pill': '999px',
    '--vx-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
    '--grid-gap': '12px',
  },
  modes: {
    dark: {
      '--vx-bg': VELTRIX_THEME_MODES.dark.bg,
      '--vx-surface': VELTRIX_THEME_MODES.dark.surface,
      '--vx-surface-elev': VELTRIX_THEME_MODES.dark.surfaceElev,
      '--vx-surface-progress': VELTRIX_THEME_MODES.dark.surfaceProgress,
      '--vx-ink': VELTRIX_THEME_MODES.dark.ink,
      '--vx-ink-dark': VELTRIX_THEME_MODES.dark.inkDark,
      '--vx-muted': VELTRIX_THEME_MODES.dark.muted,
      '--vx-border': VELTRIX_THEME_MODES.dark.border,
      '--vx-pill-bg': VELTRIX_THEME_MODES.dark.pillBg,
      '--vx-pill-ink': VELTRIX_THEME_MODES.dark.pillInk,
      '--vx-danger': VELTRIX_THEME_MODES.dark.danger,
    },
    light: {
      '--vx-bg': VELTRIX_THEME_MODES.light.bg,
      '--vx-surface': VELTRIX_THEME_MODES.light.surface,
      '--vx-surface-elev': VELTRIX_THEME_MODES.light.surfaceElev,
      '--vx-surface-progress': VELTRIX_THEME_MODES.light.surfaceProgress,
      '--vx-ink': VELTRIX_THEME_MODES.light.ink,
      '--vx-muted': VELTRIX_THEME_MODES.light.muted,
      '--vx-border': VELTRIX_THEME_MODES.light.border,
      '--vx-pill-bg': VELTRIX_THEME_MODES.light.pillBg,
      '--vx-pill-ink': VELTRIX_THEME_MODES.light.pillInk,
      '--vx-danger': VELTRIX_THEME_MODES.light.danger,
    },
  },
  palettes: {
    ember: toPaletteDefinition(VELTRIX_PALETTES.ember),
    glacier: toPaletteDefinition(VELTRIX_PALETTES.glacier),
    mint: toPaletteDefinition(VELTRIX_PALETTES.mint),
    lilac: toPaletteDefinition(VELTRIX_PALETTES.lilac),
    graphite: toPaletteDefinition(VELTRIX_PALETTES.graphite),
  },
  paletteOrder: ['ember', 'glacier', 'mint', 'lilac', 'graphite'],
  compoundOverrides: [
    {
      selector: 'html[data-theme="light"][data-palette="ember"]',
      tokens: {
        '--vx-accent': VELTRIX_LIGHT_EMBER_OVERRIDES.accent,
        '--vx-accent-soft': VELTRIX_LIGHT_EMBER_OVERRIDES.accentSoft,
        '--vx-accent-tier2': VELTRIX_LIGHT_EMBER_OVERRIDES.accentTier2,
        '--vx-accent-tier3': VELTRIX_LIGHT_EMBER_OVERRIDES.accentTier3,
        '--vx-accent-tier4': VELTRIX_LIGHT_EMBER_OVERRIDES.accentTier4,
      },
    },
  ],
  transitionDurationMs: 460,
  transitionEasing: 'var(--vx-ease)',
  wrapInTokensLayer: true,
  includeReducedMotionGuard: true,
};

export function isVeltrixPaletteId(value: unknown): value is VeltrixPaletteId {
  return typeof value === 'string' && Object.hasOwn(VELTRIX_PALETTES, value);
}

export function isVeltrixThemeMode(value: unknown): value is VeltrixThemeMode {
  return isThemeMode(value);
}

export function buildVeltrixThemeCss(): string {
  return buildThemeCss(VELTRIX_THEME_CONFIG);
}

export function applyDocumentTheme(
  doc: Document | null | undefined,
  options: {
    palette?: VeltrixPaletteId;
    theme?: VeltrixThemeMode;
    layout?: string;
  },
): void {
  applyDocumentThemeState(doc, options);
}
