import { buildThemeCss } from '@kaiwu/theme-engine';

export const NOTHING_LAYOUTS = { matrix: 'Matrix', telemetry: 'Telemetry', compact: 'Compact' } as const;
export type NothingLayout = keyof typeof NOTHING_LAYOUTS;

export const NOTHING_PALETTES = {
  'nothing-red': {
    id: 'nothing-red', label: 'Nothing red',
    tokens: {
      '--nd-bg': '#000000', '--nd-panel': '#111111', '--nd-raised': '#1b1b1d',
      '--nd-line': '#262626', '--nd-ink': '#ffffff', '--nd-muted': '#8a8a8f',
      '--nd-accent': '#d71921', '--nd-accent-ink': '#ffffff', '--nd-signal': '#ff9394',
      '--nd-trace': '#ffffff', '--nd-grid': '#151515', '--nd-shadow': '#080809',
    },
    light: {
      '--nd-bg': '#f3f3f1', '--nd-panel': '#ffffff', '--nd-raised': '#e9e9e6',
      '--nd-line': '#bcbcb9', '--nd-ink': '#181819', '--nd-muted': '#4e4e50',
      '--nd-accent': '#c31820', '--nd-accent-ink': '#ffffff', '--nd-signal': '#a21924',
      '--nd-trace': '#444449', '--nd-grid': '#d2d2cf', '--nd-shadow': '#d5d5d1',
    },
  },
  'mono-phosphor': {
    id: 'mono-phosphor', label: 'Mono phosphor',
    tokens: {
      '--nd-bg': '#080e09', '--nd-panel': '#101a12', '--nd-raised': '#1b291e',
      '--nd-line': '#3b4c3d', '--nd-ink': '#eff8e8', '--nd-muted': '#bed1bb',
      '--nd-accent': '#b7eb93', '--nd-accent-ink': '#102009', '--nd-signal': '#b7eb93',
      '--nd-trace': '#d2ddba', '--nd-grid': '#293a2c', '--nd-shadow': '#070b08',
    },
    light: {
      '--nd-bg': '#eef3e7', '--nd-panel': '#fafff4', '--nd-raised': '#e3eddd',
      '--nd-line': '#aebea8', '--nd-ink': '#182517', '--nd-muted': '#42503d',
      '--nd-accent': '#37652c', '--nd-accent-ink': '#ffffff', '--nd-signal': '#356129',
      '--nd-trace': '#485e3f', '--nd-grid': '#c8d5c1', '--nd-shadow': '#c5cebf',
    },
  },
  'eink-slate': {
    id: 'eink-slate', label: 'E-ink slate',
    tokens: {
      '--nd-bg': '#101216', '--nd-panel': '#191d21', '--nd-raised': '#282d32',
      '--nd-line': '#46515a', '--nd-ink': '#edf1ef', '--nd-muted': '#c3c9ca',
      '--nd-accent': '#c2d0d8', '--nd-accent-ink': '#121b21', '--nd-signal': '#b4cee1',
      '--nd-trace': '#dedfe0', '--nd-grid': '#343b41', '--nd-shadow': '#0c1012',
    },
    light: {
      '--nd-bg': '#ebeeec', '--nd-panel': '#f9faf7', '--nd-raised': '#e0e5e1',
      '--nd-line': '#a8b2ac', '--nd-ink': '#1c2421', '--nd-muted': '#47534c',
      '--nd-accent': '#425c6c', '--nd-accent-ink': '#ffffff', '--nd-signal': '#365867',
      '--nd-trace': '#465850', '--nd-grid': '#c8d0ca', '--nd-shadow': '#c1c8c4',
    },
  },
} as const;
export type NothingPalette = keyof typeof NOTHING_PALETTES;
const palettes = Object.values(NOTHING_PALETTES);

export const NOTHING_THEME_CSS = buildThemeCss({
  defaultMode: 'dark', defaultPalette: 'nothing-red', colorProperties: [], transitionDurationMs: 0,
  modes: { dark: {}, light: NOTHING_PALETTES['nothing-red'].light },
  palettes: NOTHING_PALETTES,
  compoundOverrides: palettes.map((p) => ({
    selector: `html[data-theme="light"][data-palette="${p.id}"]`, tokens: p.light,
  })),
  staticTokens: {
    '--nd-font-body': 'ui-monospace, "Cascadia Mono", "SFMono-Regular", Menlo, Consolas, monospace',
    '--nd-font-mono': 'ui-monospace, "Cascadia Mono", "SFMono-Regular", Menlo, Consolas, monospace',
    '--nd-gap': '14px',
    '--nd-gutter': 'clamp(10px, 1.25vw, 18px)',
    '--nd-radius': '16px',
    '--nd-measure': '1380px',
    '--nd-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
    '--nd-tempo': '180ms',
  },
});
