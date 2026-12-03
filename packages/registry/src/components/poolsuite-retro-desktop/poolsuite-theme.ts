import { buildThemeCss } from '@kaiwu/theme-engine';

export const POOLSUITE_LAYOUTS = ['desktop', 'deck', 'compact'] as const;
export const POOLSUITE_PALETTE_ORDER = ['malibu-peach', 'tokyo-mint', 'platinum-nine'] as const;
export const POOLSUITE_TRANSITION_MS = 192;
export const POOLSUITE_PALETTES = {
  'malibu-peach': {
    label: 'Malibu Peach',
    light: {
      '--ps-canvas': '#f4ece1',
      '--ps-panel': '#fbf7f0',
      '--ps-raised': '#f4ece1',
      '--ps-line': '#1c1917',
      '--ps-ink': '#1c1917',
      '--ps-muted': '#5c5349',
      '--ps-accent': '#3b6ef6',
      '--ps-accent-ink': '#050508',
      '--ps-tint': '#ffb7a5',
      '--ps-signal': '#3b6ef6',
      '--ps-good': '#336153',
      '--ps-warn': '#774432',
    },
    dark: {
      '--ps-canvas': '#1b181d',
      '--ps-panel': '#2a2427',
      '--ps-raised': '#392d30',
      '--ps-line': '#ad998c',
      '--ps-ink': '#fff4e8',
      '--ps-muted': '#ddc8b6',
      '--ps-accent': '#2553d6',
      '--ps-accent-ink': '#ffffff',
      '--ps-tint': '#a36b65',
      '--ps-signal': '#b3c7ff',
      '--ps-good': '#9ce1c2',
      '--ps-warn': '#f3b69a',
    },
  },
  'tokyo-mint': {
    label: 'Tokyo Mint',
    light: {
      '--ps-canvas': '#e3f3eb',
      '--ps-panel': '#f7fcf9',
      '--ps-raised': '#d7e7d8',
      '--ps-line': '#293c38',
      '--ps-ink': '#172e2b',
      '--ps-muted': '#405a4f',
      '--ps-accent': '#234f50',
      '--ps-accent-ink': '#ffffff',
      '--ps-tint': '#9ce6c8',
      '--ps-signal': '#29564f',
      '--ps-good': '#275a74',
      '--ps-warn': '#68532e',
    },
    dark: {
      '--ps-canvas': '#14211d',
      '--ps-panel': '#1d2d28',
      '--ps-raised': '#283b33',
      '--ps-line': '#8cae99',
      '--ps-ink': '#effdf0',
      '--ps-muted': '#bed9c6',
      '--ps-accent': '#345e53',
      '--ps-accent-ink': '#ffffff',
      '--ps-tint': '#668f78',
      '--ps-signal': '#9ee5c3',
      '--ps-good': '#a7dce9',
      '--ps-warn': '#ebcd9b',
    },
  },
  'platinum-nine': {
    label: 'Platinum 9',
    light: {
      '--ps-canvas': '#e5e7ec',
      '--ps-panel': '#f5f6f9',
      '--ps-raised': '#d9dce4',
      '--ps-line': '#383c4d',
      '--ps-ink': '#202332',
      '--ps-muted': '#4d5062',
      '--ps-accent': '#39428a',
      '--ps-accent-ink': '#ffffff',
      '--ps-tint': '#bfc8de',
      '--ps-signal': '#38418a',
      '--ps-good': '#305a61',
      '--ps-warn': '#774954',
    },
    dark: {
      '--ps-canvas': '#191b23',
      '--ps-panel': '#262a33',
      '--ps-raised': '#343944',
      '--ps-line': '#969cab',
      '--ps-ink': '#f4f4fc',
      '--ps-muted': '#c7c9d8',
      '--ps-accent': '#39428a',
      '--ps-accent-ink': '#ffffff',
      '--ps-tint': '#8188aa',
      '--ps-signal': '#bec8ff',
      '--ps-good': '#a4dccc',
      '--ps-warn': '#edb9cb',
    },
  },
} as const;

const staticTokens = {
  '--ps-font-body': '"Chicago", "Geneva", ui-monospace, Menlo, monospace',
  '--ps-font-mono': 'var(--ps-font-body)',
  '--ps-font-display': 'var(--ps-font-body)',
  '--ps-maxw': '1380px',
  '--ps-gap': '14px',
  '--ps-radius': '4px',
  '--ps-gutter': '18px',
  '--ps-duration': POOLSUITE_TRANSITION_MS + 'ms',
  '--ps-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
} as const;
const defaultPalette = POOLSUITE_PALETTES['malibu-peach'];
export const POOLSUITE_TOKENS_REQUIRED = [...Object.keys(defaultPalette.light), ...Object.keys(staticTokens)];

export const POOLSUITE_THEME_CSS = buildThemeCss({
  defaultMode: 'light', defaultPalette: 'malibu-peach', staticTokens,
  modes: { light: defaultPalette.light, dark: defaultPalette.dark }, colorProperties: [], transitionDurationMs: 0,
  paletteOrder: POOLSUITE_PALETTE_ORDER,
  palettes: {
    'malibu-peach': { id: 'malibu-peach', label: 'Malibu Peach', tokens: POOLSUITE_PALETTES['malibu-peach'].light },
    'tokyo-mint': { id: 'tokyo-mint', label: 'Tokyo Mint', tokens: POOLSUITE_PALETTES['tokyo-mint'].light },
    'platinum-nine': { id: 'platinum-nine', label: 'Platinum 9', tokens: POOLSUITE_PALETTES['platinum-nine'].light },
  },
  compoundOverrides: POOLSUITE_PALETTE_ORDER.map((id) => ({
    selector: `html[data-theme="dark"][data-palette="${id}"]`, tokens: POOLSUITE_PALETTES[id].dark,
  })),
});
