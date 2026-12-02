import {
  applyDocumentThemeState,
  buildThemeCss,
  isThemeMode,
  type ThemeConfig,
  type ThemeMode,
  type ThemePaletteDefinition,
} from '@kaiwu/theme-engine';

export type KineticPaletteId =
  | 'swiss-paper'
  | 'anodized-dark'
  | 'oscilloscope'
  | 'blueprint';

export type KineticThemeMode = ThemeMode;

export interface KineticPaletteMeta {
  readonly id: KineticPaletteId;
  readonly label: string;
  readonly shortLabel: string;
  readonly lightBg: string;
  readonly lightSurface: string;
  readonly lightSurfaceElev: string;
  readonly lightBorder: string;
  readonly lightTrack: string;
  readonly lightAccent: string;
  readonly lightAccentText: string;
  readonly lightAccentInk: string;
  readonly darkBg: string;
  readonly darkSurface: string;
  readonly darkSurfaceElev: string;
  readonly darkBorder: string;
  readonly darkTrack: string;
  readonly darkAccent: string;
  readonly darkAccentText: string;
  readonly darkAccentInk: string;
}

export const KINETIC_PALETTE_ORDER: readonly KineticPaletteId[] = [
  'swiss-paper',
  'anodized-dark',
  'oscilloscope',
  'blueprint',
] as const;

export const KINETIC_PALETTES: Readonly<Record<KineticPaletteId, KineticPaletteMeta>> = {
  'swiss-paper': {
    id: 'swiss-paper',
    label: 'Swiss Paper',
    shortLabel: 'Swiss',
    lightBg: '#F5F4F0',
    lightSurface: '#FFFFFF',
    lightSurfaceElev: '#EAE8E0',
    lightBorder: '#D4D1C7',
    lightTrack: '#C5C2B7',
    lightAccent: '#C4341D',
    lightAccentText: '#B82E18',
    lightAccentInk: '#FFFFFF',
    darkBg: '#0C0D10',
    darkSurface: '#15171C',
    darkSurfaceElev: '#1E2128',
    darkBorder: '#2C303A',
    darkTrack: '#3B404C',
    darkAccent: '#FF6B4A',
    darkAccentText: '#FF866A',
    darkAccentInk: '#140805',
  },
  'anodized-dark': {
    id: 'anodized-dark',
    label: 'Anodized Dark',
    shortLabel: 'Anodized',
    lightBg: '#F3F2EE',
    lightSurface: '#FFFFFF',
    lightSurfaceElev: '#E6E4DD',
    lightBorder: '#CECCC2',
    lightTrack: '#BDBBAE',
    lightAccent: '#B45309',
    lightAccentText: '#9A4406',
    lightAccentInk: '#FFFFFF',
    darkBg: '#0A0B0E',
    darkSurface: '#13151A',
    darkSurfaceElev: '#1B1E26',
    darkBorder: '#2B303C',
    darkTrack: '#3D4352',
    darkAccent: '#F97316',
    darkAccentText: '#FB923C',
    darkAccentInk: '#140903',
  },
  oscilloscope: {
    id: 'oscilloscope',
    label: 'Oscilloscope',
    shortLabel: 'Phosphor',
    lightBg: '#F0F5F2',
    lightSurface: '#FFFFFF',
    lightSurfaceElev: '#E2ECE7',
    lightBorder: '#C4D6CE',
    lightTrack: '#AEC6BB',
    lightAccent: '#046C4E',
    lightAccentText: '#046C4E',
    lightAccentInk: '#FFFFFF',
    darkBg: '#070E0B',
    darkSurface: '#0F1B16',
    darkSurfaceElev: '#172721',
    darkBorder: '#243D34',
    darkTrack: '#335548',
    darkAccent: '#34D399',
    darkAccentText: '#6EE7B7',
    darkAccentInk: '#04150E',
  },
  blueprint: {
    id: 'blueprint',
    label: 'Blueprint',
    shortLabel: 'Blueprint',
    lightBg: '#EFF3FA',
    lightSurface: '#FFFFFF',
    lightSurfaceElev: '#E1E8F5',
    lightBorder: '#C3D0E8',
    lightTrack: '#ACBDD8',
    lightAccent: '#1D4ED8',
    lightAccentText: '#1D4ED8',
    lightAccentInk: '#FFFFFF',
    darkBg: '#080E1A',
    darkSurface: '#101A2E',
    darkSurfaceElev: '#172540',
    darkBorder: '#273C63',
    darkTrack: '#365285',
    darkAccent: '#60A5FA',
    darkAccentText: '#93C5FD',
    darkAccentInk: '#051024',
  },
};

function toPaletteDef(meta: KineticPaletteMeta): ThemePaletteDefinition<KineticPaletteId> {
  return {
    id: meta.id,
    label: meta.label,
    swatches: [meta.lightAccent, meta.darkAccent],
    tokens: {
      '--kl-bg': meta.lightBg,
      '--kl-surface': meta.lightSurface,
      '--kl-surface-elev': meta.lightSurfaceElev,
      '--kl-border': meta.lightBorder,
      '--kl-track': meta.lightTrack,
      '--kl-accent': meta.lightAccent,
      '--kl-accent-text': meta.lightAccentText,
      '--kl-accent-ink': meta.lightAccentInk,
    },
  };
}

export const KINETIC_THEME_CONFIG: ThemeConfig<KineticPaletteId> = {
  defaultMode: 'light',
  defaultPalette: 'swiss-paper',
  colorProperties: [
    { name: '--kl-bg', initialValue: '#F5F4F0' },
    { name: '--kl-surface', initialValue: '#FFFFFF' },
    { name: '--kl-surface-elev', initialValue: '#EAE8E0' },
    { name: '--kl-border', initialValue: '#D4D1C7' },
    { name: '--kl-track', initialValue: '#C5C2B7' },
    { name: '--kl-ink', initialValue: '#141517' },
    { name: '--kl-muted', initialValue: '#4E525A' },
    { name: '--kl-accent', initialValue: '#C4341D' },
    { name: '--kl-accent-text', initialValue: '#B82E18' },
    { name: '--kl-accent-ink', initialValue: '#FFFFFF' },
    { name: '--kl-invert-bg', initialValue: '#141517' },
    { name: '--kl-invert-ink', initialValue: '#FFFFFF' },
  ],
  staticTokens: {
    '--kl-font-sans': '"Inter", "Noto Sans SC", system-ui, sans-serif',
    '--kl-font-display': '"Space Grotesk", "Inter", "Noto Sans SC", system-ui, sans-serif',
    '--kl-font-mono': '"JetBrains Mono", "Noto Sans SC", ui-monospace, monospace',
    '--kl-radius-card': '14px',
    '--kl-radius-pill': '999px',
    '--kl-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
  },
  modes: {
    light: {
      '--kl-bg': '#F5F4F0',
      '--kl-surface': '#FFFFFF',
      '--kl-surface-elev': '#EAE8E0',
      '--kl-border': '#D4D1C7',
      '--kl-track': '#C5C2B7',
      '--kl-ink': '#141517',
      '--kl-muted': '#4E525A',
      '--kl-invert-bg': '#141517',
      '--kl-invert-ink': '#FFFFFF',
    },
    dark: {
      '--kl-bg': '#0C0D10',
      '--kl-surface': '#15171C',
      '--kl-surface-elev': '#1E2128',
      '--kl-border': '#2C303A',
      '--kl-track': '#3B404C',
      '--kl-ink': '#F3F4F6',
      '--kl-muted': '#9BA3B0',
      '--kl-invert-bg': '#F3F4F6',
      '--kl-invert-ink': '#101216',
    },
  },
  palettes: {
    'swiss-paper': toPaletteDef(KINETIC_PALETTES['swiss-paper']),
    'anodized-dark': toPaletteDef(KINETIC_PALETTES['anodized-dark']),
    oscilloscope: toPaletteDef(KINETIC_PALETTES.oscilloscope),
    blueprint: toPaletteDef(KINETIC_PALETTES.blueprint),
  },
  paletteOrder: KINETIC_PALETTE_ORDER,
  compoundOverrides: [
    ...KINETIC_PALETTE_ORDER.map((id) => {
      const meta = KINETIC_PALETTES[id];
      return {
        selector: `html[data-theme="dark"][data-palette="${id}"]`,
        tokens: {
          '--kl-bg': meta.darkBg,
          '--kl-surface': meta.darkSurface,
          '--kl-surface-elev': meta.darkSurfaceElev,
          '--kl-border': meta.darkBorder,
          '--kl-track': meta.darkTrack,
          '--kl-accent': meta.darkAccent,
          '--kl-accent-text': meta.darkAccentText,
          '--kl-accent-ink': meta.darkAccentInk,
        },
      };
    }),
    ...KINETIC_PALETTE_ORDER.map((id) => {
      const meta = KINETIC_PALETTES[id];
      return {
        selector: `html[data-theme="light"][data-palette="${id}"]`,
        tokens: {
          '--kl-bg': meta.lightBg,
          '--kl-surface': meta.lightSurface,
          '--kl-surface-elev': meta.lightSurfaceElev,
          '--kl-border': meta.lightBorder,
          '--kl-track': meta.lightTrack,
          '--kl-accent': meta.lightAccent,
          '--kl-accent-text': meta.lightAccentText,
          '--kl-accent-ink': meta.lightAccentInk,
        },
      };
    }),
  ],
  transitionDurationMs: 320,
  transitionEasing: 'var(--kl-ease)',
  wrapInTokensLayer: true,
  includeReducedMotionGuard: true,
};

export function isKineticPaletteId(value: unknown): value is KineticPaletteId {
  return typeof value === 'string' && Object.hasOwn(KINETIC_PALETTES, value);
}

export function isKineticThemeMode(value: unknown): value is KineticThemeMode {
  return isThemeMode(value);
}

export function buildKineticThemeCss(): string {
  return buildThemeCss(KINETIC_THEME_CONFIG);
}

export function applyKineticDocumentTheme(
  doc: Document | null | undefined,
  options: {
    theme?: KineticThemeMode;
    palette?: KineticPaletteId;
    layout?: string;
  },
): void {
  applyDocumentThemeState(doc, {
    theme: options.theme,
    palette: options.palette,
    layout: options.layout,
  });
}
