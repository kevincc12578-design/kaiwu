import {
  applyDocumentThemeState,
  buildThemeCss,
  isThemeMode,
  type ThemeConfig,
  type ThemeMode,
  type ThemePaletteDefinition,
} from '@kaiwu/theme-engine';

export type EdithPaletteId =
  | 'obsidian-emerald'
  | 'telemetry-amber'
  | 'ice-cobalt'
  | 'paper-ink';

export type EdithThemeMode = ThemeMode;

export interface EdithPaletteMeta {
  readonly id: EdithPaletteId;
  readonly label: string;
  readonly shortLabel: string;
  readonly darkBg: string;
  readonly darkSurface: string;
  readonly darkSurfaceElev: string;
  readonly darkBorder: string;
  readonly darkAccent: string;
  readonly darkAccentText: string;
  readonly darkAccentInk: string;
  readonly lightBg: string;
  readonly lightSurface: string;
  readonly lightSurfaceElev: string;
  readonly lightBorder: string;
  readonly lightAccent: string;
  readonly lightAccentText: string;
  readonly lightAccentInk: string;
  readonly swatch: string;
}

export const EDITH_PALETTE_ORDER: readonly EdithPaletteId[] = [
  'obsidian-emerald',
  'telemetry-amber',
  'ice-cobalt',
  'paper-ink',
] as const;

export const EDITH_PALETTES: Readonly<Record<EdithPaletteId, EdithPaletteMeta>> = {
  'obsidian-emerald': {
    id: 'obsidian-emerald',
    label: 'Obsidian Emerald',
    shortLabel: 'Emerald',
    darkBg: '#070809',
    darkSurface: '#0D1015',
    darkSurfaceElev: '#141821',
    darkBorder: '#202634',
    darkAccent: '#10B981',
    darkAccentText: '#34D399',
    darkAccentInk: '#04130D',
    lightBg: '#F4F6F5',
    lightSurface: '#FFFFFF',
    lightSurfaceElev: '#E8ECEA',
    lightBorder: '#CFD8D4',
    lightAccent: '#046C4E',
    lightAccentText: '#046C4E',
    lightAccentInk: '#FFFFFF',
    swatch: '#10B981',
  },
  'telemetry-amber': {
    id: 'telemetry-amber',
    label: 'Telemetry Amber',
    shortLabel: 'Amber',
    darkBg: '#0C0A07',
    darkSurface: '#15120D',
    darkSurfaceElev: '#1E1A13',
    darkBorder: '#332C20',
    darkAccent: '#F59E0B',
    darkAccentText: '#FBBF24',
    darkAccentInk: '#140E04',
    lightBg: '#F7F4EE',
    lightSurface: '#FFFFFF',
    lightSurfaceElev: '#EFE9DD',
    lightBorder: '#DCD2BF',
    lightAccent: '#9A4A06',
    lightAccentText: '#9A4A06',
    lightAccentInk: '#FFFFFF',
    swatch: '#F59E0B',
  },
  'ice-cobalt': {
    id: 'ice-cobalt',
    label: 'Ice Cobalt',
    shortLabel: 'Cobalt',
    darkBg: '#080C12',
    darkSurface: '#101723',
    darkSurfaceElev: '#162030',
    darkBorder: '#24344D',
    darkAccent: '#38BDF8',
    darkAccentText: '#7DD3FC',
    darkAccentInk: '#06131F',
    lightBg: '#F2F5FA',
    lightSurface: '#FFFFFF',
    lightSurfaceElev: '#E5ECF6',
    lightBorder: '#C9D6E8',
    lightAccent: '#1D4ED8',
    lightAccentText: '#1D4ED8',
    lightAccentInk: '#FFFFFF',
    swatch: '#38BDF8',
  },
  'paper-ink': {
    id: 'paper-ink',
    label: 'Paper Ink',
    shortLabel: 'Paper',
    darkBg: '#0C0D10',
    darkSurface: '#14161B',
    darkSurfaceElev: '#1C1F26',
    darkBorder: '#2B303B',
    darkAccent: '#CBD5E1',
    darkAccentText: '#E2E8F0',
    darkAccentInk: '#0F172A',
    lightBg: '#F5F4F0',
    lightSurface: '#FFFFFF',
    lightSurfaceElev: '#EAE8E0',
    lightBorder: '#D5D2C8',
    lightAccent: '#181C22',
    lightAccentText: '#181C22',
    lightAccentInk: '#FFFFFF',
    swatch: '#64748B',
  },
};

function toPaletteDef(meta: EdithPaletteMeta): ThemePaletteDefinition<EdithPaletteId> {
  return {
    id: meta.id,
    label: meta.label,
    swatches: [meta.darkAccent, meta.lightAccent],
    tokens: {
      '--ed-bg': meta.darkBg,
      '--ed-surface': meta.darkSurface,
      '--ed-surface-elev': meta.darkSurfaceElev,
      '--ed-border': meta.darkBorder,
      '--ed-accent': meta.darkAccent,
      '--ed-accent-text': meta.darkAccentText,
      '--ed-accent-ink': meta.darkAccentInk,
    },
  };
}

export const EDITH_THEME_CONFIG: ThemeConfig<EdithPaletteId> = {
  defaultMode: 'dark',
  defaultPalette: 'obsidian-emerald',
  colorProperties: [
    { name: '--ed-bg', initialValue: '#070809' },
    { name: '--ed-surface', initialValue: '#0D1015' },
    { name: '--ed-surface-elev', initialValue: '#141821' },
    { name: '--ed-border', initialValue: '#202634' },
    { name: '--ed-ink', initialValue: '#F4F6FA' },
    { name: '--ed-muted', initialValue: '#98A2B6' },
    { name: '--ed-accent', initialValue: '#10B981' },
    { name: '--ed-accent-text', initialValue: '#34D399' },
    { name: '--ed-accent-ink', initialValue: '#04130D' },
    { name: '--ed-clean', initialValue: '#2EE58D' },
    { name: '--ed-warn', initialValue: '#F5A918' },
    { name: '--ed-alert', initialValue: '#FF5869' },
    { name: '--ed-cyan', initialValue: '#38BDF8' },
    { name: '--ed-violet', initialValue: '#B47AFF' },
  ],
  staticTokens: {
    '--ed-font-sans': '"Inter", "Noto Sans SC", system-ui, sans-serif',
    '--ed-font-display': '"Space Grotesk", "Inter", "Noto Sans SC", system-ui, sans-serif',
    '--ed-font-mono': '"JetBrains Mono", "Noto Sans SC", ui-monospace, monospace',
    '--ed-radius-panel': '12px',
    '--ed-radius-pill': '999px',
    '--ed-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
  },
  modes: {
    dark: {
      '--ed-bg': '#070809',
      '--ed-surface': '#0D1015',
      '--ed-surface-elev': '#141821',
      '--ed-border': '#202634',
      '--ed-ink': '#F4F6FA',
      '--ed-muted': '#98A2B6',
      '--ed-clean': '#2EE58D',
      '--ed-warn': '#F5A918',
      '--ed-alert': '#FF5869',
      '--ed-cyan': '#38BDF8',
      '--ed-violet': '#B47AFF',
      '--ed-eval': '#A78BFA',
      '--ed-reward': '#C084FC',
      '--ed-env': '#60A5FA',
      '--ed-custom': '#22D3EE',
    },
    light: {
      '--ed-bg': '#F5F4F0',
      '--ed-surface': '#FFFFFF',
      '--ed-surface-elev': '#EAE8E0',
      '--ed-border': '#D5D2C8',
      '--ed-ink': '#121417',
      '--ed-muted': '#4E5561',
      '--ed-clean': '#046C4E',
      '--ed-warn': '#9A4A06',
      '--ed-alert': '#BE123C',
      '--ed-cyan': '#0369A1',
      '--ed-violet': '#6D28D9',
      '--ed-eval': '#5B40AB',
      '--ed-reward': '#712DA8',
      '--ed-env': '#2257A5',
      '--ed-custom': '#007780',
    },
  },
  palettes: {
    'obsidian-emerald': toPaletteDef(EDITH_PALETTES['obsidian-emerald']),
    'telemetry-amber': toPaletteDef(EDITH_PALETTES['telemetry-amber']),
    'ice-cobalt': toPaletteDef(EDITH_PALETTES['ice-cobalt']),
    'paper-ink': toPaletteDef(EDITH_PALETTES['paper-ink']),
  },
  paletteOrder: EDITH_PALETTE_ORDER,
  compoundOverrides: [
    ...EDITH_PALETTE_ORDER.map((id) => {
      const meta = EDITH_PALETTES[id];
      return {
        selector: `html[data-theme="light"][data-palette="${id}"]`,
        tokens: {
          '--ed-bg': meta.lightBg,
          '--ed-surface': meta.lightSurface,
          '--ed-surface-elev': meta.lightSurfaceElev,
          '--ed-border': meta.lightBorder,
          '--ed-accent': meta.lightAccent,
          '--ed-accent-text': meta.lightAccentText,
          '--ed-accent-ink': meta.lightAccentInk,
        },
      };
    }),
    ...EDITH_PALETTE_ORDER.map((id) => {
      const meta = EDITH_PALETTES[id];
      return {
        selector: `html[data-theme="dark"][data-palette="${id}"]`,
        tokens: {
          '--ed-bg': meta.darkBg,
          '--ed-surface': meta.darkSurface,
          '--ed-surface-elev': meta.darkSurfaceElev,
          '--ed-border': meta.darkBorder,
          '--ed-accent': meta.darkAccent,
          '--ed-accent-text': meta.darkAccentText,
          '--ed-accent-ink': meta.darkAccentInk,
        },
      };
    }),
  ],
  transitionDurationMs: 320,
  transitionEasing: 'var(--ed-ease)',
  wrapInTokensLayer: true,
  includeReducedMotionGuard: true,
};

export function isEdithPaletteId(value: unknown): value is EdithPaletteId {
  return typeof value === 'string' && Object.hasOwn(EDITH_PALETTES, value);
}

export function isEdithThemeMode(value: unknown): value is EdithThemeMode {
  return isThemeMode(value);
}

export function buildEdithThemeCss(): string {
  return buildThemeCss(EDITH_THEME_CONFIG);
}

export function applyEdithDocumentTheme(
  doc: Document | null | undefined,
  options: {
    theme?: EdithThemeMode;
    palette?: EdithPaletteId;
    view?: string;
  },
): void {
  applyDocumentThemeState(doc, {
    theme: options.theme,
    palette: options.palette,
    attrs: {
      'data-view': options.view,
    },
  });
}
