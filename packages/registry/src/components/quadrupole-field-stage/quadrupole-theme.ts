import {
  applyDocumentThemeState,
  buildThemeCss,
  isThemeMode,
  type ThemeConfig,
  type ThemeMode,
  type ThemePaletteDefinition,
} from '@kaiwu/theme-engine';

export type QuadrupolePaletteId =
  | 'auroral-cyan'
  | 'plasma-amber'
  | 'cobalt-vacuum'
  | 'alabaster-lab';

export type QuadrupoleThemeMode = ThemeMode;

export interface QuadrupolePaletteMeta {
  readonly id: QuadrupolePaletteId;
  readonly label: string;
  readonly shortLabel: string;
  readonly darkAccent: string;
  readonly darkAccentInk: string;
  readonly darkSecondary: string;
  readonly darkTertiary: string;
  readonly lightAccent: string;
  readonly lightAccentInk: string;
  readonly lightSecondary: string;
  readonly lightTertiary: string;
  readonly darkSpectrum: readonly [string, string, string, string, string];
  readonly lightSpectrum: readonly [string, string, string, string, string];
}

export const QUADRUPOLE_PALETTE_ORDER: readonly QuadrupolePaletteId[] = [
  'auroral-cyan',
  'plasma-amber',
  'cobalt-vacuum',
  'alabaster-lab',
] as const;

export const QUADRUPOLE_PALETTES: Readonly<Record<QuadrupolePaletteId, QuadrupolePaletteMeta>> = {
  'auroral-cyan': {
    id: 'auroral-cyan',
    label: 'Auroral Cyan',
    shortLabel: 'Auroral',
    darkAccent: '#22E5FF',
    darkAccentInk: '#04101A',
    darkSecondary: '#FF4DA6',
    darkTertiary: '#2CF5A7',
    lightAccent: '#006B82',
    lightAccentInk: '#FFFFFF',
    lightSecondary: '#B51763',
    lightTertiary: '#047857',
    darkSpectrum: ['#22E5FF', '#2CF5A7', '#F9E438', '#FF4DA6', '#3B82F6'],
    lightSpectrum: ['#006B82', '#047857', '#B45309', '#B51763', '#1D4ED8'],
  },
  'plasma-amber': {
    id: 'plasma-amber',
    label: 'Plasma Amber',
    shortLabel: 'Plasma',
    darkAccent: '#FFB020',
    darkAccentInk: '#170E02',
    darkSecondary: '#FF5A5F',
    darkTertiary: '#38BDF8',
    lightAccent: '#A14A00',
    lightAccentInk: '#FFFFFF',
    lightSecondary: '#B42318',
    lightTertiary: '#0F5C9E',
    darkSpectrum: ['#FFB020', '#FF7849', '#FF5A5F', '#FDE047', '#38BDF8'],
    lightSpectrum: ['#A14A00', '#C2410C', '#B42318', '#92400E', '#0F5C9E'],
  },
  'cobalt-vacuum': {
    id: 'cobalt-vacuum',
    label: 'Cobalt Vacuum',
    shortLabel: 'Cobalt',
    darkAccent: '#60A5FA',
    darkAccentInk: '#051126',
    darkSecondary: '#C084FC',
    darkTertiary: '#34D399',
    lightAccent: '#1D4ED8',
    lightAccentInk: '#FFFFFF',
    lightSecondary: '#6D28D9',
    lightTertiary: '#047857',
    darkSpectrum: ['#60A5FA', '#34D399', '#38BDF8', '#C084FC', '#818CF8'],
    lightSpectrum: ['#1D4ED8', '#047857', '#0369A1', '#6D28D9', '#3730A3'],
  },
  'alabaster-lab': {
    id: 'alabaster-lab',
    label: 'Alabaster Lab',
    shortLabel: 'Alabaster',
    darkAccent: '#7DD3FC',
    darkAccentInk: '#07131F',
    darkSecondary: '#FDA4AF',
    darkTertiary: '#6EE7B7',
    lightAccent: '#0F4C81',
    lightAccentInk: '#FFFFFF',
    lightSecondary: '#9A3412',
    lightTertiary: '#115E59',
    darkSpectrum: ['#7DD3FC', '#6EE7B7', '#FCD34D', '#FDA4AF', '#93C5FD'],
    lightSpectrum: ['#0F4C81', '#115E59', '#B45309', '#9A3412', '#1E3A8A'],
  },
};

function toPaletteDef(meta: QuadrupolePaletteMeta): ThemePaletteDefinition<QuadrupolePaletteId> {
  return {
    id: meta.id,
    label: meta.label,
    swatches: [meta.darkAccent, meta.darkSecondary, meta.darkTertiary],
    tokens: {
      '--qp-accent': meta.darkAccent,
      '--qp-accent-ink': meta.darkAccentInk,
      '--qp-secondary': meta.darkSecondary,
      '--qp-tertiary': meta.darkTertiary,
    },
  };
}

export const QUADRUPOLE_THEME_CONFIG: ThemeConfig<QuadrupolePaletteId> = {
  defaultMode: 'dark',
  defaultPalette: 'auroral-cyan',
  colorProperties: [
    { name: '--qp-bg', initialValue: '#050811' },
    { name: '--qp-surface', initialValue: '#0B1120' },
    { name: '--qp-surface-elev', initialValue: '#121B2E' },
    { name: '--qp-ink', initialValue: '#F8FAFC' },
    { name: '--qp-muted', initialValue: '#A3B3C9' },
    { name: '--qp-line', initialValue: '#1F2D46' },
    { name: '--qp-accent', initialValue: '#22E5FF' },
    { name: '--qp-accent-ink', initialValue: '#04101A' },
    { name: '--qp-secondary', initialValue: '#FF4DA6' },
    { name: '--qp-tertiary', initialValue: '#2CF5A7' },
  ],
  staticTokens: {
    '--qp-font-display': '"Space Grotesk", "Inter", "Noto Sans SC", system-ui, sans-serif',
    '--qp-font-body': '"Inter", "Noto Sans SC", system-ui, sans-serif',
    '--qp-font-mono': '"JetBrains Mono", "Noto Sans SC", ui-monospace, monospace',
    '--qp-font-serif': '"Instrument Serif", "Noto Serif SC", Georgia, serif',
    '--qp-gutter': 'clamp(16px, 4vw, 64px)',
    '--qp-chapter-height': 'clamp(640px, 84svh, 820px)',
    '--qp-radius-sm': '4px',
    '--qp-radius-md': '10px',
    '--qp-radius-lg': '16px',
    '--qp-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
  },
  modes: {
    dark: {
      '--qp-bg': '#050811',
      '--qp-surface': '#0B1120',
      '--qp-surface-elev': '#121B2E',
      '--qp-ink': '#F8FAFC',
      '--qp-muted': '#A3B3C9',
      '--qp-line': '#1F2D46',
    },
    light: {
      '--qp-bg': '#F3F6FB',
      '--qp-surface': '#FFFFFF',
      '--qp-surface-elev': '#E8EEF7',
      '--qp-ink': '#0B1220',
      '--qp-muted': '#42526B',
      '--qp-line': '#CBD6E6',
      '--qp-accent': '#006B82',
      '--qp-accent-ink': '#FFFFFF',
      '--qp-secondary': '#B51763',
      '--qp-tertiary': '#047857',
    },
  },
  palettes: {
    'auroral-cyan': toPaletteDef(QUADRUPOLE_PALETTES['auroral-cyan']),
    'plasma-amber': toPaletteDef(QUADRUPOLE_PALETTES['plasma-amber']),
    'cobalt-vacuum': toPaletteDef(QUADRUPOLE_PALETTES['cobalt-vacuum']),
    'alabaster-lab': toPaletteDef(QUADRUPOLE_PALETTES['alabaster-lab']),
  },
  paletteOrder: QUADRUPOLE_PALETTE_ORDER,
  compoundOverrides: [
    ...QUADRUPOLE_PALETTE_ORDER.map((id) => ({
      selector: `html[data-theme="light"][data-palette="${id}"]`,
      tokens: {
        '--qp-accent': QUADRUPOLE_PALETTES[id].lightAccent,
        '--qp-accent-ink': QUADRUPOLE_PALETTES[id].lightAccentInk,
        '--qp-secondary': QUADRUPOLE_PALETTES[id].lightSecondary,
        '--qp-tertiary': QUADRUPOLE_PALETTES[id].lightTertiary,
      } as const,
    })),
    {
      selector: 'html[data-theme="light"][data-palette="alabaster-lab"]',
      tokens: {
        '--qp-bg': '#F7F6F2',
        '--qp-surface': '#FFFFFF',
        '--qp-surface-elev': '#EFECE5',
        '--qp-ink': '#111827',
        '--qp-muted': '#475569',
        '--qp-line': '#D4CFC3',
      },
    },
  ],
  transitionDurationMs: 320,
  transitionEasing: 'var(--qp-ease)',
  wrapInTokensLayer: true,
  includeReducedMotionGuard: true,
};

export function isQuadrupolePaletteId(value: unknown): value is QuadrupolePaletteId {
  return typeof value === 'string' && Object.hasOwn(QUADRUPOLE_PALETTES, value);
}

export function isQuadrupoleThemeMode(value: unknown): value is QuadrupoleThemeMode {
  return isThemeMode(value);
}

export function buildQuadrupoleThemeCss(): string {
  return buildThemeCss(QUADRUPOLE_THEME_CONFIG);
}

export function applyQuadrupoleDocumentTheme(
  doc: Document | null | undefined,
  options: {
    theme?: QuadrupoleThemeMode;
    palette?: QuadrupolePaletteId;
    budgetTier?: string;
    layout?: string;
  },
): void {
  applyDocumentThemeState(doc, {
    theme: options.theme,
    palette: options.palette,
    layout: options.layout,
    attrs: {
      'data-kw-mode': options.theme,
      'data-budget-tier': options.budgetTier,
    },
  });
}

export function hexToRgbNorm(hex: string): [number, number, number] {
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0]! + clean[0]!, 16) / 255,
      parseInt(clean[1]! + clean[1]!, 16) / 255,
      parseInt(clean[2]! + clean[2]!, 16) / 255,
    ];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return [r, g, b];
    }
  }
  return [0.13, 0.89, 1.0];
}

export interface QuadrupoleGpuPalette {
  readonly bg: [number, number, number];
  readonly ink: [number, number, number];
  readonly grid: [number, number, number];
  readonly spectrum: Float32Array;
  readonly isLight: boolean;
}

export function resolveQuadrupoleGpuPalette(
  theme: QuadrupoleThemeMode,
  paletteId: QuadrupolePaletteId,
): QuadrupoleGpuPalette {
  const meta = QUADRUPOLE_PALETTES[paletteId];
  const isLight = theme === 'light';
  const bgHex = isLight
    ? paletteId === 'alabaster-lab'
      ? '#F7F6F2'
      : '#F3F6FB'
    : '#050811';
  const inkHex = isLight ? '#0B1220' : '#F8FAFC';
  const gridHex = isLight
    ? paletteId === 'alabaster-lab'
      ? '#C7C1B5'
      : '#BDC8DB'
    : '#1F2D46';
  const stops = isLight ? meta.lightSpectrum : meta.darkSpectrum;
  const spectrum = new Float32Array(15);
  stops.forEach((hex, idx) => {
    const [r, g, b] = hexToRgbNorm(hex);
    spectrum[idx * 3 + 0] = r;
    spectrum[idx * 3 + 1] = g;
    spectrum[idx * 3 + 2] = b;
  });
  return {
    bg: hexToRgbNorm(bgHex),
    ink: hexToRgbNorm(inkHex),
    grid: hexToRgbNorm(gridHex),
    spectrum,
    isLight,
  };
}
