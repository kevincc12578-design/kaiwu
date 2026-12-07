import {
  applyDocumentThemeState,
  buildThemeCss,
  isThemeMode,
  type ThemeConfig,
  type ThemeMode,
  type ThemePaletteDefinition,
} from '@kaiwu/theme-engine';

export const REFRACT_PALETTE_ORDER = ['prism-amber', 'cyan-quartz', 'linen-coral'] as const;
export const REFRACT_LAYOUTS = ['pipeline', 'focus', 'compact'] as const;
export const REFRACT_MOTION_MS = 190;

export type RefractPaletteId = (typeof REFRACT_PALETTE_ORDER)[number];
export type RefractLayoutId = (typeof REFRACT_LAYOUTS)[number];
export type RefractThemeMode = ThemeMode;

const colorTokens = [
  '--rf-bg', '--rf-bg-slat', '--rf-surface', '--rf-surface-elevated', '--rf-border',
  '--rf-ink', '--rf-muted', '--rf-accent', '--rf-accent-ink', '--rf-cyan', '--rf-coral',
  '--rf-success', '--rf-dock-bg', '--rf-dock-border',
] as const;

type RefractColors = Readonly<Record<(typeof colorTokens)[number], string>>;
type RefractPalette = Readonly<Record<ThemeMode, RefractColors> & { label: string }>;

export const REFRACT_PALETTES = {
  'prism-amber': {
    label: 'Prism Amber',
    dark: {
      '--rf-bg': '#271B16',
      '--rf-bg-slat': '#5B4334',
      '--rf-surface': 'rgba(44, 36, 32, 0.70)',
      '--rf-surface-elevated': '#3B2D27',
      '--rf-border': 'rgba(255, 232, 211, 0.35)',
      '--rf-ink': '#F7F3EF',
      '--rf-muted': '#D7C6BA',
      '--rf-accent': '#FF6B3D',
      '--rf-accent-ink': '#26140C',
      '--rf-cyan': '#38BDF8',
      '--rf-coral': '#FF6B3D',
      '--rf-success': '#83E6AC',
      '--rf-dock-bg': 'rgba(38, 31, 27, 0.68)',
      '--rf-dock-border': 'rgba(255, 232, 211, 0.35)',
    },
    light: {
      '--rf-bg': '#F5EFE9',
      '--rf-bg-slat': '#EAD5C5',
      '--rf-surface': '#FFFDFB',
      '--rf-surface-elevated': '#F5E9DF',
      '--rf-border': '#CFB4A6',
      '--rf-ink': '#1F1714',
      '--rf-muted': '#60473E',
      '--rf-accent': '#983A23',
      '--rf-accent-ink': '#FFFFFF',
      '--rf-cyan': '#08647C',
      '--rf-coral': '#A53C25',
      '--rf-success': '#175C3A',
      '--rf-dock-bg': '#FFF6EE',
      '--rf-dock-border': '#CAAB9C',
    },
  },
  'cyan-quartz': {
    label: 'Cyan Quartz',
    dark: {
      '--rf-bg': '#101D25',
      '--rf-bg-slat': '#305668',
      '--rf-surface': 'rgba(17, 33, 43, 0.90)',
      '--rf-surface-elevated': '#223E4D',
      '--rf-border': '#527587',
      '--rf-ink': '#EEF8FC',
      '--rf-muted': '#C8DCE5',
      '--rf-accent': '#8BDEFA',
      '--rf-accent-ink': '#10242D',
      '--rf-cyan': '#6EDBFF',
      '--rf-coral': '#FF8D75',
      '--rf-success': '#85E5BE',
      '--rf-dock-bg': 'rgba(18, 36, 46, 0.95)',
      '--rf-dock-border': '#527D90',
    },
    light: {
      '--rf-bg': '#ECF5F7',
      '--rf-bg-slat': '#CAE4EB',
      '--rf-surface': '#F9FDFF',
      '--rf-surface-elevated': '#E0EFF4',
      '--rf-border': '#A5C1CF',
      '--rf-ink': '#152630',
      '--rf-muted': '#365464',
      '--rf-accent': '#075773',
      '--rf-accent-ink': '#FFFFFF',
      '--rf-cyan': '#086078',
      '--rf-coral': '#9C402F',
      '--rf-success': '#155B44',
      '--rf-dock-bg': '#F1F9FB',
      '--rf-dock-border': '#A6C5D1',
    },
  },
  'linen-coral': {
    label: 'Linen Coral',
    dark: {
      '--rf-bg': '#291E21',
      '--rf-bg-slat': '#59403E',
      '--rf-surface': 'rgba(42, 30, 33, 0.91)',
      '--rf-surface-elevated': '#462F34',
      '--rf-border': '#78585D',
      '--rf-ink': '#FCF2F0',
      '--rf-muted': '#E0C8C2',
      '--rf-accent': '#FFA48E',
      '--rf-accent-ink': '#2A1C20',
      '--rf-cyan': '#8AD6DF',
      '--rf-coral': '#FF8B75',
      '--rf-success': '#99E5B1',
      '--rf-dock-bg': 'rgba(47, 32, 36, 0.95)',
      '--rf-dock-border': '#886668',
    },
    light: {
      '--rf-bg': '#F9EEEA',
      '--rf-bg-slat': '#EED2CB',
      '--rf-surface': '#FFFDFB',
      '--rf-surface-elevated': '#F6E7E3',
      '--rf-border': '#D3B5B2',
      '--rf-ink': '#291B20',
      '--rf-muted': '#604248',
      '--rf-accent': '#873A46',
      '--rf-accent-ink': '#FFFFFF',
      '--rf-cyan': '#08617A',
      '--rf-coral': '#A0403E',
      '--rf-success': '#215C3C',
      '--rf-dock-bg': '#FFF5F1',
      '--rf-dock-border': '#CFB0AF',
    },
  },
} satisfies Readonly<Record<RefractPaletteId, RefractPalette>>;

const prism = REFRACT_PALETTES['prism-amber'];

function toPaletteDefinition(id: RefractPaletteId): ThemePaletteDefinition<RefractPaletteId> {
  const { label, dark, light } = REFRACT_PALETTES[id];
  return { id, label, tokens: dark, swatches: [dark['--rf-accent'], light['--rf-accent']] };
}

const REFRACT_THEME_CONFIG: ThemeConfig<RefractPaletteId> = {
  defaultMode: 'dark',
  defaultPalette: 'prism-amber',
  colorProperties: colorTokens.map((name) => ({ name, initialValue: prism.dark[name] })),
  staticTokens: {
    '--rf-font-sans': '"Segoe UI Variable", "Inter", system-ui, sans-serif',
    '--rf-font-mono': '"IBM Plex Mono", "Cascadia Code", ui-monospace, monospace',
    '--rf-radius-card': '24px',
    '--rf-radius-pill': '999px',
    '--rf-ease': 'cubic-bezier(0.18, 0.82, 0.24, 1)',
    '--rf-motion-ms': `${REFRACT_MOTION_MS}ms`,
  },
  modes: { dark: prism.dark, light: prism.light },
  palettes: {
    'prism-amber': toPaletteDefinition('prism-amber'),
    'cyan-quartz': toPaletteDefinition('cyan-quartz'),
    'linen-coral': toPaletteDefinition('linen-coral'),
  },
  paletteOrder: REFRACT_PALETTE_ORDER,
  compoundOverrides: REFRACT_PALETTE_ORDER.map((id) => ({
    selector: `html[data-theme="light"][data-palette="${id}"]`,
    tokens: REFRACT_PALETTES[id].light,
  })),
  transitionDurationMs: REFRACT_MOTION_MS,
  transitionEasing: 'var(--rf-ease)',
};

export function buildRefractThemeCss(): string {
  return buildThemeCss(REFRACT_THEME_CONFIG);
}

export function applyRefractDocumentTheme(
  doc: Document | null | undefined,
  options: { theme?: RefractThemeMode; palette?: RefractPaletteId; layout?: RefractLayoutId },
): void {
  applyDocumentThemeState(doc, options);
}

export function isRefractThemeMode(value: unknown): value is RefractThemeMode {
  return isThemeMode(value);
}

export function isRefractPaletteId(value: unknown): value is RefractPaletteId {
  return typeof value === 'string' && Object.hasOwn(REFRACT_PALETTES, value);
}

export function isRefractLayoutId(value: unknown): value is RefractLayoutId {
  return REFRACT_LAYOUTS.some((id) => id === value);
}
