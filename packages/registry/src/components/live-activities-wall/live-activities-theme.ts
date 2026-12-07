import { buildThemeCss } from '@kaiwu/theme-engine';

export const LAYOUTS = ['wall', 'focus', 'compact'] as const;
export type Layout = typeof LAYOUTS[number];

const colors = [
  '--la-bg', '--la-panel', '--la-raised', '--la-line', '--la-ink', '--la-muted', '--la-accent', '--la-accent-ink', '--la-green', '--la-amber', '--la-pink', '--la-blue', '--la-purple', '--la-red',
] as const;

type Swatch<T extends readonly string[]> = { [Index in keyof T]: string };

function swatch(...values: Swatch<typeof colors>) {
  return Object.fromEntries(colors.map((name, index) => [name, values[index]!]));
}

export const PALETTES = {
  'oled-signal': {
    id: 'oled-signal', label: 'OLED Signal',
    tokens: swatch('#070709', '#020204', '#191920', '#2b2b35', '#f5f6fa', '#a5a6b4', '#aaf66d', '#111a0c', '#aaf66d', '#ffd16c', '#ff80bf', '#7dbaff', '#bc9dff', '#ff737e'),
    light: swatch('#f1f5ef', '#fdfffa', '#e6ede3', '#afc1b1', '#152719', '#435646', '#29632d', '#ffffff', '#1b6438', '#774708', '#85305b', '#1a5482', '#654486', '#913e35'),
  },
  'amber-carbon': {
    id: 'amber-carbon', label: 'Amber Carbon',
    tokens: swatch('#15120c', '#211d16', '#322a1f', '#514533', '#fff7e7', '#d6c9b4', '#ffd48b', '#2b1d09', '#afd595', '#ffd48b', '#eeb3ae', '#adcfe4', '#d1b6df', '#ffb18d'),
    light: swatch('#f7f1e5', '#fffaf0', '#ede3d0', '#c2b399', '#302719', '#5c503c', '#795009', '#ffffff', '#416039', '#795009', '#854838', '#365e74', '#654877', '#873e23'),
  },
  'ceramic-light': {
    id: 'ceramic-light', label: 'Ceramic Light',
    tokens: swatch('#121419', '#1b1e25', '#292e37', '#434c5b', '#f3f6fd', '#c4cbd8', '#b5caff', '#172340', '#a2d8ba', '#e5ca9c', '#e9bad0', '#adcef5', '#c8bbeb', '#efb6ae'),
    light: swatch('#edefef', '#ffffff', '#e3e7eb', '#b9c0c8', '#202731', '#4a5262', '#374f83', '#ffffff', '#2e6045', '#754f21', '#7d4764', '#31597e', '#634f82', '#8a443b'),
  },
} as const;
export type Palette = keyof typeof PALETTES;
export const PALETTE_IDS = Object.keys(PALETTES) as Palette[];
const staticTokens = {
  '--la-font-body': '"Geist", "Segoe UI", system-ui, sans-serif',
  '--la-font-mono': '"IBM Plex Mono", Consolas, monospace',
  '--la-gap': '12px',
  '--la-radius': '22px',
  '--la-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
  '--la-tempo': '240ms',
} as const;

export const LIVE_ACTIVITIES_TOKENS = [...colors, ...Object.keys(staticTokens)];
export const LIVE_ACTIVITIES_THEME_CSS = buildThemeCss({
  defaultMode: 'dark', defaultPalette: 'oled-signal',
  colorProperties: [], transitionDurationMs: 0, staticTokens,
  modes: { dark: PALETTES['oled-signal'].tokens, light: PALETTES['oled-signal'].light },
  palettes: PALETTES,
  compoundOverrides: PALETTE_IDS.map(id => ({
    selector: `html[data-theme="light"][data-palette="${id}"]`, tokens: PALETTES[id].light,
  })),
});

export function isLayout(value: unknown): value is Layout { return LAYOUTS.some(id => id === value); }
export function isPalette(value: unknown): value is Palette { return typeof value === 'string' && Object.hasOwn(PALETTES, value); }
