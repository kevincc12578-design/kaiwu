import { buildThemeCss } from '@kaiwu/theme-engine';

export const WEEKSYNC_LAYOUTS = ['weeks', 'days', 'compact'] as const;
export const WEEKSYNC_PALETTE_ORDER = ['oat-cream', 'sage-linen', 'charcoal-vellum'] as const;
export type WeeksyncLayout = typeof WEEKSYNC_LAYOUTS[number];
export type WeeksyncPalette = typeof WEEKSYNC_PALETTE_ORDER[number];

export const WEEKSYNC_PALETTES = {
  'oat-cream': {
    label: 'Oat cream',
    light: {
      '--ws-bg': '#d7d4cb',
      '--ws-surface': '#f8f7f3',
      '--ws-inset': '#f4f1e9',
      '--ws-tint': '#ece8dd',
      '--ws-line': '#dcd9cf',
      '--ws-ink': '#2b2a27',
      '--ws-muted': '#5a574f',
      '--ws-primary': '#2b2a27',
      '--ws-on-primary': '#f8f7f3',
      '--ws-accent': '#2e4d38',
      '--ws-positive': '#7c9a82',
      '--ws-warning': '#8e2528',
    },
    dark: {
      '--ws-bg': '#20241d',
      '--ws-surface': '#2c3027',
      '--ws-inset': '#33382e',
      '--ws-tint': '#3d4637',
      '--ws-line': '#535d4a',
      '--ws-ink': '#faf7e9',
      '--ws-muted': '#d8d8c5',
      '--ws-primary': '#c8d9b7',
      '--ws-on-primary': '#1d2a1e',
      '--ws-accent': '#c6ddaF',
      '--ws-positive': '#c5e6ac',
      '--ws-warning': '#ffc2ae',
    },
  },
  'sage-linen': {
    label: 'Sage linen',
    light: {
      '--ws-bg': '#e9f0e3',
      '--ws-surface': '#f8fcf2',
      '--ws-inset': '#eff5e9',
      '--ws-tint': '#dfe8d7',
      '--ws-line': '#bdcdbc',
      '--ws-ink': '#1c3029',
      '--ws-muted': '#40574b',
      '--ws-primary': '#295147',
      '--ws-on-primary': '#ffffff',
      '--ws-accent': '#245343',
      '--ws-positive': '#2d5332',
      '--ws-warning': '#872a26',
    },
    dark: {
      '--ws-bg': '#19251f',
      '--ws-surface': '#24332b',
      '--ws-inset': '#2a3a31',
      '--ws-tint': '#354a3e',
      '--ws-line': '#4f6756',
      '--ws-ink': '#f4f9ed',
      '--ws-muted': '#ccdfcf',
      '--ws-primary': '#b9dbc9',
      '--ws-on-primary': '#1d3027',
      '--ws-accent': '#bcebcf',
      '--ws-positive': '#c3e5b1',
      '--ws-warning': '#ffc4b2',
    },
  },
  'charcoal-vellum': {
    label: 'Charcoal vellum',
    light: {
      '--ws-bg': '#efeee9',
      '--ws-surface': '#fdfcf6',
      '--ws-inset': '#f4f3eb',
      '--ws-tint': '#dedfd6',
      '--ws-line': '#c6c7bc',
      '--ws-ink': '#292b28',
      '--ws-muted': '#4d514c',
      '--ws-primary': '#384139',
      '--ws-on-primary': '#ffffff',
      '--ws-accent': '#39483a',
      '--ws-positive': '#385443',
      '--ws-warning': '#882a38',
    },
    dark: {
      '--ws-bg': '#1e2021',
      '--ws-surface': '#272a2a',
      '--ws-inset': '#303332',
      '--ws-tint': '#393d39',
      '--ws-line': '#535650',
      '--ws-ink': '#faf7eb',
      '--ws-muted': '#d9d8cd',
      '--ws-primary': '#dcdfcf',
      '--ws-on-primary': '#262a27',
      '--ws-accent': '#d5ddc6',
      '--ws-positive': '#bbdfb6',
      '--ws-warning': '#ffb8c1',
    },
  },
} as const;

const staticTokens = {
  '--ws-font-sans': '"Inter", "Segoe UI", system-ui, sans-serif',
  '--ws-font-display': 'Georgia, "Newsreader", serif',
  '--ws-font-mono': 'ui-monospace, "IBM Plex Mono", Consolas, monospace',
  '--ws-radius': '12px',
  '--ws-gap': '14px',
  '--ws-rail': '74px',
  '--ws-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
  '--ws-duration': '180ms',
} as const;
const defaultPalette = WEEKSYNC_PALETTES['oat-cream'];
export const WEEKSYNC_TOKENS_REQUIRED = [...Object.keys(defaultPalette.light), ...Object.keys(staticTokens)];

export const WEEKSYNC_THEME_CSS = buildThemeCss({
  defaultMode: 'light',
  defaultPalette: 'oat-cream',
  staticTokens,
  modes: { light: defaultPalette.light, dark: defaultPalette.dark },
  colorProperties: [],
  transitionDurationMs: 0,
  paletteOrder: WEEKSYNC_PALETTE_ORDER,
  palettes: {
    'oat-cream': { id: 'oat-cream', label: WEEKSYNC_PALETTES['oat-cream'].label, tokens: WEEKSYNC_PALETTES['oat-cream'].light },
    'sage-linen': { id: 'sage-linen', label: WEEKSYNC_PALETTES['sage-linen'].label, tokens: WEEKSYNC_PALETTES['sage-linen'].light },
    'charcoal-vellum': { id: 'charcoal-vellum', label: WEEKSYNC_PALETTES['charcoal-vellum'].label, tokens: WEEKSYNC_PALETTES['charcoal-vellum'].light },
  },
  compoundOverrides: WEEKSYNC_PALETTE_ORDER.map((id) => ({
    selector: `html[data-theme="dark"][data-palette="${id}"]`,
    tokens: WEEKSYNC_PALETTES[id].dark,
  })),
});
