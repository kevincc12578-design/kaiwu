export type VeltrixPaletteId = 'ember' | 'glacier' | 'mint' | 'lilac' | 'graphite';

export type VeltrixThemeMode = 'dark' | 'light';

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
    muted: '#666970',
    border: '#DFDDD5',
    pillBg: '#141517',
    pillInk: '#FFFFFF',
    danger: '#C84C63',
  },
};

export const VELTRIX_LIGHT_EMBER_OVERRIDES = {
  accent: '#D87D43',
  accentSoft: '#E8B892',
  accentTier2: '#9F9288',
  accentTier3: '#746C66',
  accentTier4: '#524D49',
} as const;

export function isVeltrixPaletteId(value: unknown): value is VeltrixPaletteId {
  return typeof value === 'string' && Object.hasOwn(VELTRIX_PALETTES, value);
}

export function isVeltrixThemeMode(value: unknown): value is VeltrixThemeMode {
  return value === 'dark' || value === 'light';
}

function formatPaletteBlock(palette: VeltrixPaletteTokens): string {
  return [
    `  html[data-palette="${palette.id}"] {`,
    `    --vx-hero-from: ${palette.heroFrom};`,
    `    --vx-hero-mid: ${palette.heroMid};`,
    `    --vx-hero-to: ${palette.heroTo};`,
    `    --vx-accent: ${palette.accent};`,
    `    --vx-accent-soft: ${palette.accentSoft};`,
    `    --vx-accent-tier2: ${palette.accentTier2};`,
    `    --vx-accent-tier3: ${palette.accentTier3};`,
    `    --vx-accent-tier4: ${palette.accentTier4};`,
    `    --retention-glow: ${palette.retentionGlow};`,
    '  }',
  ].join('\n');
}

export function buildVeltrixThemeCss(): string {
  const ember = VELTRIX_PALETTES.ember;
  const dark = VELTRIX_THEME_MODES.dark;
  const light = VELTRIX_THEME_MODES.light;

  const propertyInitialValues: Record<(typeof VELTRIX_COLOR_PROPERTIES)[number], string> = {
    '--vx-hero-from': ember.heroFrom,
    '--vx-hero-mid': ember.heroMid,
    '--vx-hero-to': ember.heroTo,
    '--vx-accent': ember.accent,
    '--vx-accent-soft': ember.accentSoft,
    '--vx-accent-tier2': ember.accentTier2,
    '--vx-accent-tier3': ember.accentTier3,
    '--vx-accent-tier4': ember.accentTier4,
    '--retention-glow': ember.retentionGlow,
  };

  const propertyRules = VELTRIX_COLOR_PROPERTIES.map(
    (prop) =>
      `  @property ${prop} { syntax: "<color>"; inherits: true; initial-value: ${propertyInitialValues[prop]}; }`,
  ).join('\n');

  const paletteRules = (['ember', 'glacier', 'mint', 'lilac', 'graphite'] as const)
    .map((id) => formatPaletteBlock(VELTRIX_PALETTES[id]))
    .join('\n\n');

  return [
    '@layer tokens {',
    propertyRules,
    '',
    '  :root {',
    `    color-scheme: ${dark.colorScheme};`,
    `    --vx-bg: ${dark.bg};`,
    `    --vx-surface: ${dark.surface};`,
    `    --vx-surface-elev: ${dark.surfaceElev};`,
    `    --vx-surface-progress: ${dark.surfaceProgress};`,
    `    --vx-ink: ${dark.ink};`,
    `    --vx-ink-dark: ${dark.inkDark};`,
    `    --vx-muted: ${dark.muted};`,
    `    --vx-border: ${dark.border};`,
    `    --vx-pill-bg: ${dark.pillBg};`,
    `    --vx-pill-ink: ${dark.pillInk};`,
    `    --vx-hero-from: ${ember.heroFrom};`,
    `    --vx-hero-mid: ${ember.heroMid};`,
    `    --vx-hero-to: ${ember.heroTo};`,
    `    --vx-accent: ${ember.accent};`,
    `    --vx-accent-soft: ${ember.accentSoft};`,
    `    --vx-accent-tier2: ${ember.accentTier2};`,
    `    --vx-accent-tier3: ${ember.accentTier3};`,
    `    --vx-accent-tier4: ${ember.accentTier4};`,
    `    --vx-danger: ${dark.danger};`,
    '    --vx-font-sans: "Inter", "Noto Sans SC", system-ui, sans-serif;',
    '    --vx-font-display: "Space Grotesk", "Inter", "Noto Sans SC", system-ui, sans-serif;',
    '    --vx-font-mono: "JetBrains Mono", "Noto Sans SC", ui-monospace, monospace;',
    '    --vx-radius-card: 20px;',
    '    --vx-radius-pill: 999px;',
    '    --vx-ease: cubic-bezier(0.22, 1, 0.36, 1);',
    `    --retention-glow: ${ember.retentionGlow};`,
    '    --grid-gap: 12px;',
    `    transition-property: ${VELTRIX_COLOR_PROPERTIES.join(', ')};`,
    '    transition-duration: 460ms;',
    '    transition-timing-function: var(--vx-ease);',
    '  }',
    '',
    paletteRules,
    '',
    '  html[data-theme="light"] {',
    `    color-scheme: ${light.colorScheme};`,
    `    --vx-bg: ${light.bg};`,
    `    --vx-surface: ${light.surface};`,
    `    --vx-surface-elev: ${light.surfaceElev};`,
    `    --vx-surface-progress: ${light.surfaceProgress};`,
    `    --vx-ink: ${light.ink};`,
    `    --vx-muted: ${light.muted};`,
    `    --vx-border: ${light.border};`,
    `    --vx-pill-bg: ${light.pillBg};`,
    `    --vx-pill-ink: ${light.pillInk};`,
    `    --vx-danger: ${light.danger};`,
    '  }',
    '',
    '  html[data-theme="light"][data-palette="ember"] {',
    `    --vx-accent: ${VELTRIX_LIGHT_EMBER_OVERRIDES.accent};`,
    `    --vx-accent-soft: ${VELTRIX_LIGHT_EMBER_OVERRIDES.accentSoft};`,
    `    --vx-accent-tier2: ${VELTRIX_LIGHT_EMBER_OVERRIDES.accentTier2};`,
    `    --vx-accent-tier3: ${VELTRIX_LIGHT_EMBER_OVERRIDES.accentTier3};`,
    `    --vx-accent-tier4: ${VELTRIX_LIGHT_EMBER_OVERRIDES.accentTier4};`,
    '  }',
    '}',
  ].join('\n');
}

export function applyDocumentTheme(
  doc: Document | null | undefined,
  options: {
    palette?: VeltrixPaletteId;
    theme?: VeltrixThemeMode;
    layout?: string;
  },
): void {
  const root = doc?.documentElement;
  if (!root) return;
  if (options.palette) {
    root.dataset.palette = options.palette;
  }
  if (options.theme) {
    root.dataset.theme = options.theme;
  }
  if (options.layout) {
    root.dataset.layout = options.layout;
  }
}
