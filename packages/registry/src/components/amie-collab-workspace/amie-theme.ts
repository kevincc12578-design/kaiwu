import { buildThemeCss } from '@kaiwu/theme-engine';

export const AMIE_LAYOUTS = ['split', 'planner', 'compact'] as const;
export const AMIE_PALETTE_ORDER = ['coral-paper', 'indigo-calm', 'meadow-night'] as const;
export type AmieLayout = typeof AMIE_LAYOUTS[number];
export type AmiePalette = typeof AMIE_PALETTE_ORDER[number];

export const AMIE_PALETTES = {
  'coral-paper': {
    label: 'Coral paper',
    light: {
      '--am-bg': '#fff5ee',
      '--am-surface': '#fffdf9',
      '--am-inset': '#fff9f3',
      '--am-tint': '#ffe4dc',
      '--am-line': '#e6ccc3',
      '--am-ink': '#33212a',
      '--am-muted': '#674b51',
      '--am-primary': '#be123c',
      '--am-on-primary': '#ffffff',
      '--am-accent': '#99233c',
      '--am-positive': '#285944',
      '--am-secondary': '#4a4788',
    },
    dark: {
      '--am-bg': '#21191e',
      '--am-surface': '#2b2027',
      '--am-inset': '#32262d',
      '--am-tint': '#492c38',
      '--am-line': '#674652',
      '--am-ink': '#fff8f0',
      '--am-muted': '#e7cbd0',
      '--am-primary': '#be123c',
      '--am-on-primary': '#ffffff',
      '--am-accent': '#ffadc0',
      '--am-positive': '#abe7c8',
      '--am-secondary': '#cdc2fc',
    },
  },
  'indigo-calm': {
    label: 'Indigo calm',
    light: {
      '--am-bg': '#f0f2fb',
      '--am-surface': '#fefeff',
      '--am-inset': '#f4f4fc',
      '--am-tint': '#e1e4fc',
      '--am-line': '#c5c9df',
      '--am-ink': '#202039',
      '--am-muted': '#4f506b',
      '--am-primary': '#3f408c',
      '--am-on-primary': '#ffffff',
      '--am-accent': '#353975',
      '--am-positive': '#225c51',
      '--am-secondary': '#684785',
    },
    dark: {
      '--am-bg': '#171927',
      '--am-surface': '#222438',
      '--am-inset': '#292c40',
      '--am-tint': '#323653',
      '--am-line': '#515678',
      '--am-ink': '#f7f6ff',
      '--am-muted': '#cbcbe7',
      '--am-primary': '#49458e',
      '--am-on-primary': '#ffffff',
      '--am-accent': '#c1c6ff',
      '--am-positive': '#ade6d3',
      '--am-secondary': '#e3c5f3',
    },
  },
  'meadow-night': {
    label: 'Meadow night',
    light: {
      '--am-bg': '#eff5e9',
      '--am-surface': '#fdfff8',
      '--am-inset': '#f1f7ed',
      '--am-tint': '#dcecd7',
      '--am-line': '#c3d2bd',
      '--am-ink': '#202f25',
      '--am-muted': '#445845',
      '--am-primary': '#255740',
      '--am-on-primary': '#ffffff',
      '--am-accent': '#244d36',
      '--am-positive': '#39552d',
      '--am-secondary': '#585185',
    },
    dark: {
      '--am-bg': '#14241c',
      '--am-surface': '#203027',
      '--am-inset': '#243b2f',
      '--am-tint': '#2b4434',
      '--am-line': '#48634d',
      '--am-ink': '#f5faf0',
      '--am-muted': '#cadaC6',
      '--am-primary': '#285940',
      '--am-on-primary': '#ffffff',
      '--am-accent': '#b7e5bd',
      '--am-positive': '#d0e9a5',
      '--am-secondary': '#d5c5ef',
    },
  },
} as const;

const staticTokens = {
  '--am-font-sans': '"Inter", "Segoe UI", system-ui, sans-serif',
  '--am-font-display': '"Bricolage Grotesque", "Trebuchet MS", sans-serif',
  '--am-font-mono': '"IBM Plex Mono", Consolas, monospace',
  '--am-radius': '18px',
  '--am-gap': '16px',
  '--am-rail': '62px',
  '--am-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
  '--am-duration': '180ms',
} as const;
const defaultPalette = AMIE_PALETTES['coral-paper'];
export const AMIE_TOKENS_REQUIRED = [...Object.keys(defaultPalette.light), ...Object.keys(staticTokens)];

export const AMIE_THEME_CSS = buildThemeCss({
  defaultMode: 'light',
  defaultPalette: 'coral-paper',
  staticTokens,
  modes: { light: defaultPalette.light, dark: defaultPalette.dark },
  colorProperties: [],
  transitionDurationMs: 0,
  paletteOrder: AMIE_PALETTE_ORDER,
  palettes: {
    'coral-paper': { id: 'coral-paper', label: AMIE_PALETTES['coral-paper'].label, tokens: AMIE_PALETTES['coral-paper'].light },
    'indigo-calm': { id: 'indigo-calm', label: AMIE_PALETTES['indigo-calm'].label, tokens: AMIE_PALETTES['indigo-calm'].light },
    'meadow-night': { id: 'meadow-night', label: AMIE_PALETTES['meadow-night'].label, tokens: AMIE_PALETTES['meadow-night'].light },
  },
  compoundOverrides: AMIE_PALETTE_ORDER.map((id) => ({
    selector: `html[data-theme="dark"][data-palette="${id}"]`,
    tokens: AMIE_PALETTES[id].dark,
  })),
});
