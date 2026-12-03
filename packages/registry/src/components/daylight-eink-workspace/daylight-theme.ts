import { buildThemeCss } from '@kaiwu/theme-engine';

export const DAYLIGHT_LAYOUTS = ['reader', 'analytics', 'compact'] as const;
export const DAYLIGHT_PALETTE_ORDER = ['amber-paper', 'snow-ink', 'inverted-obsidian'] as const;
export type DaylightLayout = typeof DAYLIGHT_LAYOUTS[number];
export type DaylightPalette = typeof DAYLIGHT_PALETTE_ORDER[number];

export const DAYLIGHT_PALETTES = {
  'amber-paper': {
    label: 'Amber paper',
    light: {
      '--dl-bg': '#efe9dc',
      '--dl-surface': '#fffcf4',
      '--dl-inset': '#efe9dc',
      '--dl-tint': '#e9dec1',
      '--dl-line': '#c5bcab',
      '--dl-ink': '#1a1714',
      '--dl-muted': '#5e574c',
      '--dl-primary': '#1a1714',
      '--dl-on-primary': '#efe9dc',
      '--dl-accent': '#4d4128',
      '--dl-amber': '#e5bc75',
      '--dl-shade': '#8e7953',
    },
    dark: {
      '--dl-bg': '#191916',
      '--dl-surface': '#25251e',
      '--dl-inset': '#2d2c24',
      '--dl-tint': '#353224',
      '--dl-line': '#9a917a',
      '--dl-ink': '#fbf0d7',
      '--dl-muted': '#dfd3b4',
      '--dl-primary': '#ead6ac',
      '--dl-on-primary': '#29251b',
      '--dl-accent': '#f0d095',
      '--dl-amber': '#4a3923',
      '--dl-shade': '#c1a569',
    },
  },
  'snow-ink': {
    label: 'Snow ink',
    light: {
      '--dl-bg': '#e5e8e5',
      '--dl-surface': '#fbfcf6',
      '--dl-inset': '#f1f3ed',
      '--dl-tint': '#e1e7e0',
      '--dl-line': '#778078',
      '--dl-ink': '#1e2825',
      '--dl-muted': '#424f4a',
      '--dl-primary': '#273b34',
      '--dl-on-primary': '#ffffff',
      '--dl-accent': '#364e43',
      '--dl-amber': '#e9cc92',
      '--dl-shade': '#768a7e',
    },
    dark: {
      '--dl-bg': '#1b2220',
      '--dl-surface': '#252e2a',
      '--dl-inset': '#2e3732',
      '--dl-tint': '#334037',
      '--dl-line': '#8b9e93',
      '--dl-ink': '#f6f8ee',
      '--dl-muted': '#d0ded0',
      '--dl-primary': '#dde8d7',
      '--dl-on-primary': '#223027',
      '--dl-accent': '#d1e1be',
      '--dl-amber': '#3d3827',
      '--dl-shade': '#95aa96',
    },
  },
  'inverted-obsidian': {
    label: 'Inverted obsidian',
    light: {
      '--dl-bg': '#dcded9',
      '--dl-surface': '#f4f4ed',
      '--dl-inset': '#e9ebe5',
      '--dl-tint': '#d9dace',
      '--dl-line': '#72786d',
      '--dl-ink': '#20261e',
      '--dl-muted': '#44493f',
      '--dl-primary': '#293128',
      '--dl-on-primary': '#ffffff',
      '--dl-accent': '#354532',
      '--dl-amber': '#dfbf86',
      '--dl-shade': '#818774',
    },
    dark: {
      '--dl-bg': '#121311',
      '--dl-surface': '#1e201b',
      '--dl-inset': '#272822',
      '--dl-tint': '#303227',
      '--dl-line': '#8c907b',
      '--dl-ink': '#faf5df',
      '--dl-muted': '#d7d5c0',
      '--dl-primary': '#e7e5ce',
      '--dl-on-primary': '#22241d',
      '--dl-accent': '#e5ddb7',
      '--dl-amber': '#43351e',
      '--dl-shade': '#a5a783',
    },
  },
} as const;

const staticTokens = {
  '--dl-font-sans': '"Inter", "Segoe UI", system-ui, sans-serif',
  '--dl-font-display': 'Georgia, "Times New Roman", serif',
  '--dl-font-mono': 'ui-monospace, Menlo, monospace',
  '--dl-radius': '12px',
  '--dl-gap': '14px',
  '--dl-rail': '76px',
  '--dl-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
  '--dl-duration': '180ms',
} as const;
const defaultPalette = DAYLIGHT_PALETTES['amber-paper'];
export const DAYLIGHT_TOKENS_REQUIRED = [...Object.keys(defaultPalette.light), ...Object.keys(staticTokens)];

export const DAYLIGHT_THEME_CSS = buildThemeCss({
  defaultMode: 'light',
  defaultPalette: 'amber-paper',
  staticTokens,
  modes: { light: defaultPalette.light, dark: defaultPalette.dark },
  colorProperties: [],
  transitionDurationMs: 0,
  paletteOrder: DAYLIGHT_PALETTE_ORDER,
  palettes: {
    'amber-paper': { id: 'amber-paper', label: DAYLIGHT_PALETTES['amber-paper'].label, tokens: DAYLIGHT_PALETTES['amber-paper'].light },
    'snow-ink': { id: 'snow-ink', label: DAYLIGHT_PALETTES['snow-ink'].label, tokens: DAYLIGHT_PALETTES['snow-ink'].light },
    'inverted-obsidian': { id: 'inverted-obsidian', label: DAYLIGHT_PALETTES['inverted-obsidian'].label, tokens: DAYLIGHT_PALETTES['inverted-obsidian'].light },
  },
  compoundOverrides: DAYLIGHT_PALETTE_ORDER.map((id) => ({
    selector: `html[data-theme="dark"][data-palette="${id}"]`,
    tokens: DAYLIGHT_PALETTES[id].dark,
  })),
});
