import { buildThemeCss } from '@kaiwu/theme-engine';

export const AXIOM_LAYOUTS = ['console', 'stream', 'compact'] as const;
export const AXIOM_PALETTE_ORDER = ['void-ember', 'cobalt-trace', 'paper-console'] as const;
export const AXIOM_PALETTES = {
  'void-ember': {
    label: 'Void Ember',
    light: {
      '--ax-canvas': '#f5f2ed',
      '--ax-panel': '#fffdf9',
      '--ax-raised': '#eee9e3',
      '--ax-line': '#cac4bb',
      '--ax-ink': '#171a20',
      '--ax-muted': '#49505a',
      '--ax-accent': '#a33b12',
      '--ax-accent-ink': '#ffffff',
      '--ax-tint': '#ead6c8',
      '--ax-signal': '#923600',
      '--ax-good': '#005b49',
      '--ax-warn': '#783031',
    },
    dark: {
      '--ax-canvas': '#080a0d',
      '--ax-panel': '#101318',
      '--ax-raised': '#181c22',
      '--ax-line': '#343a44',
      '--ax-ink': '#f3f4f5',
      '--ax-muted': '#8b94a3',
      '--ax-accent': '#e8642c',
      '--ax-accent-ink': '#050608',
      '--ax-tint': '#402a20',
      '--ax-signal': '#ffac7b',
      '--ax-good': '#91d7ab',
      '--ax-warn': '#ffad9b',
    },
  },
  'cobalt-trace': {
    label: 'Cobalt Trace',
    light: {
      '--ax-canvas': '#edf2f9',
      '--ax-panel': '#fafdff',
      '--ax-raised': '#e4ebf6',
      '--ax-line': '#b5c3d9',
      '--ax-ink': '#14243a',
      '--ax-muted': '#42546d',
      '--ax-accent': '#244da8',
      '--ax-accent-ink': '#ffffff',
      '--ax-tint': '#ceddf5',
      '--ax-signal': '#204d9a',
      '--ax-good': '#1a5b56',
      '--ax-warn': '#6f3d4d',
    },
    dark: {
      '--ax-canvas': '#070d17',
      '--ax-panel': '#0e1827',
      '--ax-raised': '#172537',
      '--ax-line': '#33475f',
      '--ax-ink': '#edf4ff',
      '--ax-muted': '#afc3df',
      '--ax-accent': '#83aaff',
      '--ax-accent-ink': '#081322',
      '--ax-tint': '#273f65',
      '--ax-signal': '#a6c1ff',
      '--ax-good': '#8be4cf',
      '--ax-warn': '#ffb49c',
    },
  },
  'paper-console': {
    label: 'Paper Console',
    light: {
      '--ax-canvas': '#eeeae3',
      '--ax-panel': '#fffdf7',
      '--ax-raised': '#e8e1d5',
      '--ax-line': '#aea79c',
      '--ax-ink': '#29241e',
      '--ax-muted': '#534c41',
      '--ax-accent': '#46382b',
      '--ax-accent-ink': '#ffffff',
      '--ax-tint': '#d8c9b7',
      '--ax-signal': '#71421d',
      '--ax-good': '#31583d',
      '--ax-warn': '#8a3830',
    },
    dark: {
      '--ax-canvas': '#1e1c19',
      '--ax-panel': '#292620',
      '--ax-raised': '#332f28',
      '--ax-line': '#514c42',
      '--ax-ink': '#fbf6e9',
      '--ax-muted': '#d3c9b5',
      '--ax-accent': '#d9b68d',
      '--ax-accent-ink': '#1b1713',
      '--ax-tint': '#443a2c',
      '--ax-signal': '#edc79b',
      '--ax-good': '#b2d4aa',
      '--ax-warn': '#f3af97',
    },
  },
} as const;

const staticTokens = {
  '--ax-font-body': 'Inter, "Segoe UI", system-ui, sans-serif',
  '--ax-font-mono': '"IBM Plex Mono", Consolas, ui-monospace, monospace',
  '--ax-font-display': 'Inter, "Segoe UI", system-ui, sans-serif',
  '--ax-maxw': '1344px',
  '--ax-gap': '14px',
  '--ax-radius': '5px',
  '--ax-gutter': 'clamp(12px, 3vw, 46px)',
  '--ax-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
} as const;
const defaultPalette = AXIOM_PALETTES['void-ember'];
export const AXIOM_TOKENS_REQUIRED = [...Object.keys(defaultPalette.dark), ...Object.keys(staticTokens)];

export const AXIOM_THEME_CSS = buildThemeCss({
  defaultMode: 'dark', defaultPalette: 'void-ember', staticTokens,
  modes: { light: defaultPalette.light, dark: defaultPalette.dark }, colorProperties: [], transitionDurationMs: 0,
  paletteOrder: AXIOM_PALETTE_ORDER,
  palettes: {
    'void-ember': { id: 'void-ember', label: 'Void Ember', tokens: AXIOM_PALETTES['void-ember'].dark },
    'cobalt-trace': { id: 'cobalt-trace', label: 'Cobalt Trace', tokens: AXIOM_PALETTES['cobalt-trace'].dark },
    'paper-console': { id: 'paper-console', label: 'Paper Console', tokens: AXIOM_PALETTES['paper-console'].dark },
  },
  compoundOverrides: AXIOM_PALETTE_ORDER.map((id) => ({
    selector: `html[data-theme="light"][data-palette="${id}"]`, tokens: AXIOM_PALETTES[id].light,
  })),
});
