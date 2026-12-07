import { buildThemeCss } from '@kaiwu/theme-engine';

export const LAYOUTS = ['gallery', 'spotlight', 'compact'] as const;
export const CHART_TRANSITION_MS = 200;
export const CHART_SLOW_FACTOR = 4;
export type Layout = typeof LAYOUTS[number];

const colors = [
  '--dc-bg', '--dc-panel', '--dc-raised', '--dc-line', '--dc-ink', '--dc-muted', '--dc-accent', '--dc-accent-ink', '--dc-grid', '--dc-track',
] as const;

type Swatch<T extends readonly string[]> = { [Index in keyof T]: string };

function swatch(...values: Swatch<typeof colors>) {
  return Object.fromEntries(colors.map((name, index) => [name, values[index]!]));
}

export const PALETTES = {
  'midnight-spectrum': {
    id: 'midnight-spectrum', label: 'Midnight Spectrum',
    tokens: swatch('#050508', '#0b0b11', '#101019', '#1f202c', '#f6f7fb', '#888ba0', '#fbbc52', '#211632', '#1e2030', '#232432'),
    light: swatch('#f4f1f9', '#fffcff', '#eae5f4', '#c4bcd0', '#201d32', '#514b62', '#55378a', '#ffffff', '#d9d2e4', '#a9a0b9'),
  },
  'ocean-telemetry': {
    id: 'ocean-telemetry', label: 'Ocean Telemetry',
    tokens: swatch('#07151a', '#0e2027', '#18313a', '#344f59', '#ecfbfd', '#bad7db', '#88e2d8', '#092923', '#243f49', '#4e7076'),
    light: swatch('#eef6f5', '#fcfffe', '#ddedea', '#aac4c1', '#102f33', '#375858', '#185e58', '#ffffff', '#c5dcd7', '#9fb8b3'),
  },
  'editorial-print': {
    id: 'editorial-print', label: 'Editorial Print',
    tokens: swatch('#1a1718', '#252021', '#332b2d', '#504448', '#fff4ed', '#d8c5c3', '#ffbc8a', '#321a0e', '#44383c', '#6b5957'),
    light: swatch('#f3efe8', '#fffaf3', '#eee5db', '#c7bcb0', '#29201e', '#584e48', '#813c22', '#ffffff', '#d9cfc4', '#ae9e91'),
  },
} as const;
export type Palette = keyof typeof PALETTES;
export const PALETTE_IDS = Object.keys(PALETTES) as Palette[];
const staticTokens = {
  '--dc-font-body': '-apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", sans-serif',
  '--dc-font-mono': 'ui-monospace, SFMono-Regular, Menlo, monospace',
  '--dc-title-size': 'clamp(22px, 2.3vw, 31px)',
  '--dc-gutter': '22px',
  '--dc-gap': '12px',
  '--dc-radius': '16px',
  '--dc-plot-height': '412px',
  '--dc-tempo': CHART_TRANSITION_MS + 'ms',
  '--dc-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
  '--dc-slow-scale': '1',
} as const;

export const DATA_CHARTS_TOKENS = [...colors, ...Object.keys(staticTokens)];
export const DATA_CHARTS_THEME_CSS = buildThemeCss({
  defaultMode: 'dark', defaultPalette: 'midnight-spectrum',
  colorProperties: [], transitionDurationMs: 0, staticTokens,
  modes: { dark: PALETTES['midnight-spectrum'].tokens, light: PALETTES['midnight-spectrum'].light },
  palettes: PALETTES,
  compoundOverrides: PALETTE_IDS.map(id => ({
    selector: `html[data-theme="light"][data-palette="${id}"]`, tokens: PALETTES[id].light,
  })),
});

export function isLayout(value: unknown): value is Layout { return LAYOUTS.some(id => id === value); }
export function isPalette(value: unknown): value is Palette { return typeof value === 'string' && Object.hasOwn(PALETTES, value); }
