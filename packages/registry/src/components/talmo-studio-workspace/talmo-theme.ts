import {
  applyDocumentThemeState,
  buildThemeCss,
  isThemeMode,
  type ThemeConfig,
  type ThemeMode,
  type ThemePaletteDefinition,
} from '@kaiwu/theme-engine';

export type TalmoPaletteId =
  | 'studio-sage'
  | 'blueprint-cobalt'
  | 'terracotta-clay'
  | 'graphite-mono';

export type TalmoThemeMode = ThemeMode;

export interface TalmoPaletteMeta {
  readonly id: TalmoPaletteId;
  readonly label: string;
  readonly lightAccent: string;
  readonly darkAccent: string;
  readonly swatch: string;
}

export const TALMO_PALETTE_ORDER: readonly TalmoPaletteId[] = [
  'studio-sage',
  'blueprint-cobalt',
  'terracotta-clay',
  'graphite-mono',
] as const;

export const TALMO_PALETTES: Readonly<Record<TalmoPaletteId, TalmoPaletteMeta>> = {
  'studio-sage': {
    id: 'studio-sage',
    label: 'Studio Sage',
    lightAccent: '#18704A',
    darkAccent: '#34D399',
    swatch: '#18704A',
  },
  'blueprint-cobalt': {
    id: 'blueprint-cobalt',
    label: 'Blueprint Cobalt',
    lightAccent: '#1D4ED8',
    darkAccent: '#60A5FA',
    swatch: '#1D4ED8',
  },
  'terracotta-clay': {
    id: 'terracotta-clay',
    label: 'Terracotta Clay',
    lightAccent: '#B4411E',
    darkAccent: '#FB923C',
    swatch: '#B4411E',
  },
  'graphite-mono': {
    id: 'graphite-mono',
    label: 'Graphite Mono',
    lightAccent: '#374151',
    darkAccent: '#D1D5DB',
    swatch: '#374151',
  },
};

function toPaletteDef(meta: TalmoPaletteMeta): ThemePaletteDefinition<TalmoPaletteId> {
  return {
    id: meta.id,
    label: meta.label,
    swatches: [meta.lightAccent, meta.darkAccent],
    tokens: {
      '--tm-accent': meta.lightAccent,
    },
  };
}

export const TALMO_THEME_CONFIG: ThemeConfig<TalmoPaletteId> = {
  defaultMode: 'light',
  defaultPalette: 'studio-sage',
  colorProperties: [
    { name: '--tm-bg', initialValue: '#F4F3EF' },
    { name: '--tm-surface', initialValue: '#FFFFFF' },
    { name: '--tm-surface-subtle', initialValue: '#ECEBE6' },
    { name: '--tm-ink', initialValue: '#121212' },
    { name: '--tm-muted', initialValue: '#52565E' },
    { name: '--tm-border', initialValue: '#DDDAD2' },
    { name: '--tm-invert-bg', initialValue: '#131416' },
    { name: '--tm-invert-ink', initialValue: '#FFFFFF' },
    { name: '--tm-accent', initialValue: '#18704A' },
  ],
  staticTokens: {
    '--tm-font-sans': '"Inter", "Noto Sans SC", system-ui, sans-serif',
    '--tm-font-display': '"Space Grotesk", "Inter", "Noto Sans SC", system-ui, sans-serif',
    '--tm-font-mono': '"JetBrains Mono", "Noto Sans SC", ui-monospace, monospace',
    '--tm-radius-card': '20px',
    '--tm-radius-pill': '999px',
    '--tm-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
  },
  modes: {
    light: {
      '--tm-bg': '#F4F3EF',
      '--tm-surface': '#FFFFFF',
      '--tm-surface-subtle': '#ECEBE6',
      '--tm-ink': '#121212',
      '--tm-muted': '#52565E',
      '--tm-border': '#DDDAD2',
      '--tm-invert-bg': '#131416',
      '--tm-invert-ink': '#FFFFFF',
    },
    dark: {
      '--tm-bg': '#0E0F11',
      '--tm-surface': '#16181C',
      '--tm-surface-subtle': '#1F2228',
      '--tm-ink': '#F4F4EF',
      '--tm-muted': '#9EA4B0',
      '--tm-border': '#272A31',
      '--tm-invert-bg': '#F2F1EC',
      '--tm-invert-ink': '#111214',
      '--tm-accent': '#34D399',
    },
  },
  palettes: {
    'studio-sage': toPaletteDef(TALMO_PALETTES['studio-sage']),
    'blueprint-cobalt': toPaletteDef(TALMO_PALETTES['blueprint-cobalt']),
    'terracotta-clay': toPaletteDef(TALMO_PALETTES['terracotta-clay']),
    'graphite-mono': toPaletteDef(TALMO_PALETTES['graphite-mono']),
  },
  paletteOrder: TALMO_PALETTE_ORDER,
  compoundOverrides: TALMO_PALETTE_ORDER.map((id) => ({
    selector: `html[data-theme="dark"][data-palette="${id}"]`,
    tokens: {
      '--tm-accent': TALMO_PALETTES[id].darkAccent,
    },
  })),
  transitionDurationMs: 360,
  transitionEasing: 'var(--tm-ease)',
  wrapInTokensLayer: true,
  includeReducedMotionGuard: true,
};

export function isTalmoPaletteId(value: unknown): value is TalmoPaletteId {
  return typeof value === 'string' && Object.hasOwn(TALMO_PALETTES, value);
}

export function isTalmoThemeMode(value: unknown): value is TalmoThemeMode {
  return isThemeMode(value);
}

export function buildTalmoThemeCss(): string {
  return buildThemeCss(TALMO_THEME_CONFIG);
}

export function applyTalmoDocumentTheme(
  doc: Document | null | undefined,
  options: {
    theme?: TalmoThemeMode;
    palette?: TalmoPaletteId;
    view?: string;
    boardMode?: string;
  },
): void {
  applyDocumentThemeState(doc, {
    theme: options.theme,
    palette: options.palette,
    attrs: {
      'data-view': options.view,
      'data-board-mode': options.boardMode,
    },
  });
}
