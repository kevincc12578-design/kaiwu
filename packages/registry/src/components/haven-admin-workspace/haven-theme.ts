import { applyDocumentThemeState, buildThemeCss, isThemeMode, type ThemeConfig, type ThemeMode } from '@kaiwu/theme-engine';

export type HavenThemeMode = ThemeMode;
export type HavenPaletteId = 'glacier-glass' | 'obsidian-mint' | 'alabaster-ice';
export type HavenLayoutId = 'bento' | 'focus' | 'ops';

export const HAVEN_PALETTE_ORDER = ['glacier-glass', 'obsidian-mint', 'alabaster-ice'] as const;
export const HAVEN_LAYOUTS = [
  { id: 'bento', label: 'Bento' },
  { id: 'focus', label: 'Focus' },
  { id: 'ops', label: 'Ops' },
] as const;

type PaletteToken =
  | '--hv-room-from' | '--hv-room-to' | '--hv-glass-window' | '--hv-glass-card'
  | '--hv-border' | '--hv-ink' | '--hv-muted' | '--hv-accent' | '--hv-accent-ink'
  | '--hv-dock-bg' | '--hv-dock-border' | '--hv-dock-active-bg';

interface HavenPalette {
  readonly label: string;
  readonly dark: Readonly<Record<PaletteToken, string>>;
  readonly light: Readonly<Record<PaletteToken, string>>;
}

export const HAVEN_PALETTES: Readonly<Record<HavenPaletteId, HavenPalette>> = {
  'glacier-glass': {
    label: 'Glacier Glass',
    dark: {
      '--hv-room-from': '#64615C', '--hv-room-to': '#595651',
      '--hv-glass-window': 'rgba(42,40,38,0.79)', '--hv-glass-card': 'rgba(53,51,49,0.63)',
      '--hv-border': '#FFFFFF38', '--hv-ink': '#F7F8FC', '--hv-muted': '#E7E5E3',
      '--hv-accent': '#3B82F6', '--hv-accent-ink': '#081326',
      '--hv-dock-bg': 'rgba(255,255,255,0.08)', '--hv-dock-border': '#FFFFFF33',
      '--hv-dock-active-bg': '#C1DCFF25',
    },
    light: {
      '--hv-room-from': '#B4BFCB', '--hv-room-to': '#D8D6CE',
      '--hv-glass-window': '#EEF2F6', '--hv-glass-card': '#FFFFFF',
      '--hv-border': '#A2B1C3', '--hv-ink': '#111827', '--hv-muted': '#43536A',
      '--hv-accent': '#21559A', '--hv-accent-ink': '#FFFFFF',
      '--hv-dock-bg': '#E8EEF5', '--hv-dock-border': '#AABBD0', '--hv-dock-active-bg': '#D3E4F7',
    },
  },
  'obsidian-mint': {
    label: 'Obsidian Mint',
    dark: {
      '--hv-room-from': '#233C37', '--hv-room-to': '#53645B',
      '--hv-glass-window': 'rgba(17,31,29,0.90)', '--hv-glass-card': 'rgba(30,48,44,0.90)',
      '--hv-border': '#BCEBD74D', '--hv-ink': '#F0FAF6', '--hv-muted': '#C1D7D0',
      '--hv-accent': '#75DCBA', '--hv-accent-ink': '#06231B',
      '--hv-dock-bg': '#263D36', '--hv-dock-border': '#BCEBD75C', '--hv-dock-active-bg': '#39574C',
    },
    light: {
      '--hv-room-from': '#A4C2B7', '--hv-room-to': '#D4DFD8',
      '--hv-glass-window': '#E9F3EF', '--hv-glass-card': '#FCFFFD',
      '--hv-border': '#A0B9AE', '--hv-ink': '#132722', '--hv-muted': '#435C55',
      '--hv-accent': '#11644C', '--hv-accent-ink': '#FFFFFF',
      '--hv-dock-bg': '#E0EFE8', '--hv-dock-border': '#9ABCAF', '--hv-dock-active-bg': '#C7E4D8',
    },
  },
  'alabaster-ice': {
    label: 'Alabaster Ice',
    dark: {
      '--hv-room-from': '#42475E', '--hv-room-to': '#71768A',
      '--hv-glass-window': 'rgba(27,30,44,0.90)', '--hv-glass-card': 'rgba(38,43,62,0.90)',
      '--hv-border': '#DAE4FF4D', '--hv-ink': '#F5F6FF', '--hv-muted': '#CDD5ED',
      '--hv-accent': '#C0CFFF', '--hv-accent-ink': '#141D39',
      '--hv-dock-bg': '#333951', '--hv-dock-border': '#DAE4FF5C', '--hv-dock-active-bg': '#454F75',
    },
    light: {
      '--hv-room-from': '#C0C5DD', '--hv-room-to': '#E6E7EE',
      '--hv-glass-window': '#F1F2FA', '--hv-glass-card': '#FEFEFF',
      '--hv-border': '#A4AFCC', '--hv-ink': '#19223B', '--hv-muted': '#475471',
      '--hv-accent': '#394B97', '--hv-accent-ink': '#FFFFFF',
      '--hv-dock-bg': '#E7EAF7', '--hv-dock-border': '#A7B3D1', '--hv-dock-active-bg': '#D6DFF6',
    },
  },
};

const defaultPalette = HAVEN_PALETTES['glacier-glass'];
const dark = { ...defaultPalette.dark, '--hv-positive': '#7AF1AC', '--hv-danger': '#FFB4BA' } as const;
const light = { ...defaultPalette.light, '--hv-positive': '#196349', '--hv-danger': '#9A2342' } as const;

export const HAVEN_STATIC_TOKENS = {
  '--hv-dock-backplate-bg': 'radial-gradient(ellipse at 50% 0%, #DCEEFF72, #72B7FF26 65%, transparent)',
  '--hv-dock-w': '68px',
  '--hv-font-sans': '"Segoe UI Variable", Inter, system-ui, sans-serif',
  '--hv-radius': '22px',
  '--hv-gap': '14px',
  '--hv-ease': 'cubic-bezier(0.18, 0.82, 0.24, 1)',
} as const;

function paletteDefinition(id: HavenPaletteId) {
  const { label, dark, light } = HAVEN_PALETTES[id];
  return { id, label, tokens: dark, swatches: [dark['--hv-accent'], light['--hv-accent']] };
}

const themeConfig: ThemeConfig<HavenPaletteId> = {
  defaultMode: 'dark',
  defaultPalette: 'glacier-glass',
  modes: { dark, light },
  staticTokens: HAVEN_STATIC_TOKENS,
  palettes: {
    'glacier-glass': paletteDefinition('glacier-glass'),
    'obsidian-mint': paletteDefinition('obsidian-mint'),
    'alabaster-ice': paletteDefinition('alabaster-ice'),
  },
  paletteOrder: HAVEN_PALETTE_ORDER,
  colorProperties: (Object.keys(dark) as Array<keyof typeof dark>).map((name) => ({ name, initialValue: dark[name] })),
  compoundOverrides: HAVEN_PALETTE_ORDER.map((id) => ({
    selector: `html[data-theme="light"][data-palette="${id}"]`,
    tokens: HAVEN_PALETTES[id].light,
  })),
  transitionDurationMs: 200,
  transitionEasing: 'var(--hv-ease)',
};

export function isHavenThemeMode(value: unknown): value is HavenThemeMode {
  return isThemeMode(value);
}

export function isHavenPaletteId(value: unknown): value is HavenPaletteId {
  return typeof value === 'string' && Object.hasOwn(HAVEN_PALETTES, value);
}

export function isHavenLayoutId(value: unknown): value is HavenLayoutId {
  return HAVEN_LAYOUTS.some(({ id }) => id === value);
}

export function buildHavenThemeCss(): string {
  return buildThemeCss(themeConfig);
}

export function applyHavenDocumentTheme(
  doc: Document | null | undefined,
  options: { theme?: HavenThemeMode; palette?: HavenPaletteId; layout?: HavenLayoutId },
): void {
  applyDocumentThemeState(doc, options);
}
