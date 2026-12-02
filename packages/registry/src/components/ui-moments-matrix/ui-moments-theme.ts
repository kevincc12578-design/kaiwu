import { buildThemeCss, type ThemeConfig, type ThemeMode } from '@kaiwu/theme-engine';

export const PALETTE_IDS = ['oled-mono', 'cobalt-craft', 'alabaster-studio'] as const;
export const LAYOUT_IDS = ['matrix', 'spotlight', 'compact'] as const;
export type MomentPalette = typeof PALETTE_IDS[number];
export type MomentLayout = typeof LAYOUT_IDS[number];

export const COLOR_TOKENS = [
  '--um-bg', '--um-card', '--um-elev', '--um-line', '--um-track',
  '--um-ink', '--um-muted', '--um-accent', '--um-accent-ink', '--um-sheen',
] as const;

export const STATIC_TOKENS = {
  '--um-font-body': 'Inter, "Segoe UI", system-ui, sans-serif',
  '--um-font-mono': '"IBM Plex Mono", Consolas, ui-monospace, monospace',
  '--um-title-size': 'clamp(2.5rem, 5vw, 4.5rem)',
  '--um-radius': '14px',
  '--um-gap': '12px',
  '--um-card-height': '170px',
  '--um-focus-width': '2px',
  '--um-dur-spring': '360ms',
  '--um-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
  '--um-slow-scale': '1',
} as const;

export const MOMENT_TOKENS = [...COLOR_TOKENS, ...Object.keys(STATIC_TOKENS)];

type ColorValues<T extends readonly string[]> = { [I in keyof T]: string };

function swatch(...values: ColorValues<typeof COLOR_TOKENS>) {
  return Object.fromEntries(COLOR_TOKENS.map((token, index) => [token, values[index]!]));
}

export const PALETTES = {
  'oled-mono': {
    label: 'OLED Mono',
    dark: swatch('#080809', '#121214', '#202023', '#333337', '#5e5e65', '#f5f4ef', '#b1afb3', '#efeee8', '#151517', '#c2c1c6'),
    light: swatch('#f3f2ee', '#fdfcf8', '#e9e8e4', '#c7c6c2', '#949399', '#19191b', '#57565c', '#232325', '#fcfbf6', '#67666c'),
  },
  'cobalt-craft': {
    label: 'Cobalt Craft',
    dark: swatch('#090f19', '#101a2a', '#19273e', '#30415e', '#506785', '#f0f5ff', '#b2c2db', '#a6c7ff', '#101c36', '#83a4cc'),
    light: swatch('#ecf2fb', '#fcfdff', '#e2eaf8', '#bdcce1', '#8098b6', '#142641', '#4a5d79', '#254f98', '#ffffff', '#4d6e97'),
  },
  'alabaster-studio': {
    label: 'Alabaster Studio',
    dark: swatch('#171410', '#211d18', '#312a23', '#4b4036', '#776658', '#faf0dd', '#c9bbab', '#edc79b', '#2b1e12', '#c1a78b'),
    light: swatch('#f3eee4', '#fffcf5', '#eae2d5', '#d0c3b3', '#a29380', '#302920', '#625548', '#755032', '#fffbef', '#836f58'),
  },
} as const;

export function isPalette(value: unknown): value is MomentPalette {
  return typeof value === 'string' && Object.hasOwn(PALETTES, value);
}

export function isLayout(value: unknown): value is MomentLayout {
  return LAYOUT_IDS.some(id => id === value);
}

const defaultPalette = PALETTES['oled-mono'];
const config: ThemeConfig<MomentPalette> = {
  defaultMode: 'dark',
  defaultPalette: 'oled-mono',
  colorProperties: COLOR_TOKENS.map(name => ({ name, initialValue: defaultPalette.dark[name]! })),
  staticTokens: STATIC_TOKENS,
  modes: { dark: defaultPalette.dark, light: defaultPalette.light },
  palettes: Object.fromEntries(PALETTE_IDS.map(id => [id, {
    id, label: PALETTES[id].label, tokens: PALETTES[id].dark,
  }])) as ThemeConfig<MomentPalette>['palettes'],
  paletteOrder: PALETTE_IDS,
  compoundOverrides: PALETTE_IDS.map(id => ({
    selector: `html[data-theme="light"][data-palette="${id}"]`, tokens: PALETTES[id].light,
  })),
  transitionDurationMs: 300,
};

export const MOMENT_THEME_CSS = buildThemeCss(config);

export function paletteTokens(palette: MomentPalette, theme: ThemeMode, slow: boolean) {
  return { ...PALETTES[palette][theme], ...STATIC_TOKENS, '--um-slow-scale': slow ? '4' : '1' };
}
