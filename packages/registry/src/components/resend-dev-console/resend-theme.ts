import { buildThemeCss } from '@kaiwu/theme-engine';

export const RESEND_LAYOUTS = ['console', 'preview', 'compact'] as const;
export const RESEND_PALETTE_ORDER = ['oled-emerald', 'cobalt-relay', 'porcelain-mail'] as const;
export const RESEND_PALETTES = {
  'oled-emerald': {
    label: 'OLED Emerald',
    light: {
      '--rs-canvas': '#f1f5f2',
      '--rs-panel': '#ffffff',
      '--rs-raised': '#e6ede8',
      '--rs-line': '#bfccc3',
      '--rs-ink': '#14251c',
      '--rs-muted': '#465b4e',
      '--rs-accent': '#176345',
      '--rs-accent-ink': '#ffffff',
      '--rs-tint': '#cfe4d8',
      '--rs-signal': '#175f43',
      '--rs-good': '#255848',
      '--rs-warn': '#86412b',
    },
    dark: {
      '--rs-canvas': '#08090a',
      '--rs-panel': '#101214',
      '--rs-raised': '#191c1f',
      '--rs-line': '#34383a',
      '--rs-ink': '#f4f4f6',
      '--rs-muted': '#b0b7b4',
      '--rs-accent': '#91efbb',
      '--rs-accent-ink': '#0a2217',
      '--rs-tint': '#1c322a',
      '--rs-signal': '#9eeabd',
      '--rs-good': '#a2d7ef',
      '--rs-warn': '#f5b497',
    },
  },
  'cobalt-relay': {
    label: 'Cobalt Relay',
    light: {
      '--rs-canvas': '#eef2fa',
      '--rs-panel': '#ffffff',
      '--rs-raised': '#e4eaf6',
      '--rs-line': '#bdc8da',
      '--rs-ink': '#172440',
      '--rs-muted': '#44556f',
      '--rs-accent': '#284fac',
      '--rs-accent-ink': '#ffffff',
      '--rs-tint': '#d5dff4',
      '--rs-signal': '#2b4d94',
      '--rs-good': '#175c65',
      '--rs-warn': '#7c3a4e',
    },
    dark: {
      '--rs-canvas': '#090d16',
      '--rs-panel': '#101725',
      '--rs-raised': '#192336',
      '--rs-line': '#38465c',
      '--rs-ink': '#f0f4ff',
      '--rs-muted': '#b0c0d6',
      '--rs-accent': '#a3bfff',
      '--rs-accent-ink': '#0d1830',
      '--rs-tint': '#273855',
      '--rs-signal': '#aecbff',
      '--rs-good': '#8adfce',
      '--rs-warn': '#f1b6c0',
    },
  },
  'porcelain-mail': {
    label: 'Porcelain Mail',
    light: {
      '--rs-canvas': '#f4efe8',
      '--rs-panel': '#fffcf6',
      '--rs-raised': '#eee4d9',
      '--rs-line': '#cdbfab',
      '--rs-ink': '#322a24',
      '--rs-muted': '#5c5043',
      '--rs-accent': '#694333',
      '--rs-accent-ink': '#ffffff',
      '--rs-tint': '#ecdbce',
      '--rs-signal': '#654331',
      '--rs-good': '#2c594d',
      '--rs-warn': '#853d36',
    },
    dark: {
      '--rs-canvas': '#1c1918',
      '--rs-panel': '#292321',
      '--rs-raised': '#352c28',
      '--rs-line': '#54483e',
      '--rs-ink': '#fdf5ee',
      '--rs-muted': '#d7c7b8',
      '--rs-accent': '#e6bfa6',
      '--rs-accent-ink': '#302018',
      '--rs-tint': '#44352e',
      '--rs-signal': '#edc3a5',
      '--rs-good': '#b4d7ba',
      '--rs-warn': '#f4b09f',
    },
  },
} as const;

const staticTokens = {
  '--rs-font-body': 'Inter, "Segoe UI", system-ui, sans-serif',
  '--rs-font-mono': '"Geist Mono", Consolas, ui-monospace, monospace',
  '--rs-font-display': 'Georgia, "Times New Roman", serif',
  '--rs-maxw': '1296px',
  '--rs-gap': '16px',
  '--rs-radius': '12px',
  '--rs-gutter': 'clamp(14px, 3.5vw, 52px)',
  '--rs-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
} as const;
const defaultPalette = RESEND_PALETTES['oled-emerald'];
export const RESEND_TOKENS_REQUIRED = [...Object.keys(defaultPalette.dark), ...Object.keys(staticTokens)];

export const RESEND_THEME_CSS = buildThemeCss({
  defaultMode: 'dark', defaultPalette: 'oled-emerald', staticTokens,
  modes: { light: defaultPalette.light, dark: defaultPalette.dark }, colorProperties: [], transitionDurationMs: 0,
  paletteOrder: RESEND_PALETTE_ORDER,
  palettes: {
    'oled-emerald': { id: 'oled-emerald', label: 'OLED Emerald', tokens: RESEND_PALETTES['oled-emerald'].dark },
    'cobalt-relay': { id: 'cobalt-relay', label: 'Cobalt Relay', tokens: RESEND_PALETTES['cobalt-relay'].dark },
    'porcelain-mail': { id: 'porcelain-mail', label: 'Porcelain Mail', tokens: RESEND_PALETTES['porcelain-mail'].dark },
  },
  compoundOverrides: RESEND_PALETTE_ORDER.map((id) => ({
    selector: `html[data-theme="light"][data-palette="${id}"]`, tokens: RESEND_PALETTES[id].light,
  })),
});
