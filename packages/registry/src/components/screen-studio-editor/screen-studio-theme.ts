import { buildThemeCss, type ThemeConfig } from '@kaiwu/theme-engine';

export const SCREEN_STUDIO_PALETTE_ORDER = ['violet-cinema', 'teal-broadcast', 'studio-daylight'] as const;
export const SCREEN_STUDIO_LAYOUTS = ['studio', 'timeline', 'compact'] as const;
export const SCREEN_STUDIO_TRANSITION_MS = 192;
export type ScreenStudioPalette = typeof SCREEN_STUDIO_PALETTE_ORDER[number];
export type ScreenStudioLayout = typeof SCREEN_STUDIO_LAYOUTS[number];

export const SCREEN_STUDIO_PALETTES = {
  'violet-cinema': {
    label: 'Violet cinema', swatch: '#b18bff',
    light: {
      '--ss-bg': '#f3f1f9',
      '--ss-surface': '#ffffff',
      '--ss-raised': '#f0eaf8',
      '--ss-inset': '#f7f5fc',
      '--ss-line': '#d6ccdf',
      '--ss-ink': '#262136',
      '--ss-muted': '#51475f',
      '--ss-primary': '#6d28d9',
      '--ss-on-primary': '#ffffff',
      '--ss-accent': '#61259d',
      '--ss-positive': '#116855',
      '--ss-warning': '#75411c',
      '--ss-secondary': '#224f87',
    },
    dark: {
      '--ss-bg': '#0e0b1a',
      '--ss-surface': '#19152b',
      '--ss-raised': '#201a33',
      '--ss-inset': '#120f21',
      '--ss-line': 'rgba(245, 243, 255, 0.12)',
      '--ss-ink': '#f5f3ff',
      '--ss-muted': '#a69ec8',
      '--ss-primary': '#8b5cf6',
      '--ss-on-primary': '#ffffff',
      '--ss-accent': '#ddd6fe',
      '--ss-positive': '#5eead4',
      '--ss-warning': '#f0c793',
      '--ss-secondary': '#a5caff',
    },
  },
  'teal-broadcast': {
    label: 'Teal broadcast', swatch: '#58cabb',
    light: {
      '--ss-bg': '#eef7f5',
      '--ss-surface': '#ffffff',
      '--ss-raised': '#e5f2ef',
      '--ss-inset': '#f4faf8',
      '--ss-line': '#bfdbd5',
      '--ss-ink': '#142c2b',
      '--ss-muted': '#3f5751',
      '--ss-primary': '#126157',
      '--ss-on-primary': '#ffffff',
      '--ss-accent': '#155d57',
      '--ss-positive': '#245f33',
      '--ss-warning': '#78481e',
      '--ss-secondary': '#36568c',
    },
    dark: {
      '--ss-bg': '#101a1c',
      '--ss-surface': '#19272a',
      '--ss-raised': '#213438',
      '--ss-inset': '#121f22',
      '--ss-line': '#385458',
      '--ss-ink': '#eefcf9',
      '--ss-muted': '#b4d6ce',
      '--ss-primary': '#155c55',
      '--ss-on-primary': '#ffffff',
      '--ss-accent': '#84e5cf',
      '--ss-positive': '#addeac',
      '--ss-warning': '#eed294',
      '--ss-secondary': '#a7c6fc',
    },
  },
  'studio-daylight': {
    label: 'Studio daylight', swatch: '#db9665',
    light: {
      '--ss-bg': '#faf4ed',
      '--ss-surface': '#fffdf9',
      '--ss-raised': '#f5e9dc',
      '--ss-inset': '#fcf7f0',
      '--ss-line': '#dccec2',
      '--ss-ink': '#302722',
      '--ss-muted': '#594b42',
      '--ss-primary': '#8a421d',
      '--ss-on-primary': '#ffffff',
      '--ss-accent': '#743819',
      '--ss-positive': '#286447',
      '--ss-warning': '#754819',
      '--ss-secondary': '#664783',
    },
    dark: {
      '--ss-bg': '#1a1614',
      '--ss-surface': '#28211f',
      '--ss-raised': '#352b26',
      '--ss-inset': '#1e1916',
      '--ss-line': '#55453a',
      '--ss-ink': '#fff7ee',
      '--ss-muted': '#dbccc0',
      '--ss-primary': '#783f27',
      '--ss-on-primary': '#ffffff',
      '--ss-accent': '#ffc69d',
      '--ss-positive': '#a3deb8',
      '--ss-warning': '#e9c694',
      '--ss-secondary': '#d0b9ed',
    },
  },
} as const;

const themeConfig: ThemeConfig<ScreenStudioPalette> = {
  defaultMode: 'dark',
  defaultPalette: 'violet-cinema',
  colorProperties: [],
  staticTokens: {
    '--ss-font-sans': '-apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", sans-serif',
    '--ss-font-mono': 'ui-monospace, monospace',
    '--ss-radius': '16px',
    '--ss-gap': '14px',
    '--ss-rail': '76px',
    '--ss-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
    '--ss-duration': SCREEN_STUDIO_TRANSITION_MS + 'ms',
  },
  modes: { light: {}, dark: {} },
  paletteOrder: SCREEN_STUDIO_PALETTE_ORDER,
  palettes: {
    'violet-cinema': { id: 'violet-cinema', label: SCREEN_STUDIO_PALETTES['violet-cinema'].label, tokens: SCREEN_STUDIO_PALETTES['violet-cinema'].dark },
    'teal-broadcast': { id: 'teal-broadcast', label: SCREEN_STUDIO_PALETTES['teal-broadcast'].label, tokens: SCREEN_STUDIO_PALETTES['teal-broadcast'].dark },
    'studio-daylight': { id: 'studio-daylight', label: SCREEN_STUDIO_PALETTES['studio-daylight'].label, tokens: SCREEN_STUDIO_PALETTES['studio-daylight'].dark },
  },
  compoundOverrides: [
    { selector: 'html[data-theme="light"]', tokens: SCREEN_STUDIO_PALETTES['violet-cinema'].light },
    ...SCREEN_STUDIO_PALETTE_ORDER.map((id) => ({
      selector: `html[data-palette="${id}"][data-theme="light"]`,
      tokens: SCREEN_STUDIO_PALETTES[id].light,
    })),
  ],
  transitionDurationMs: 0,
};

export function buildScreenStudioThemeCss(): string {
  return buildThemeCss(themeConfig);
}

export function isScreenStudioPalette(value: unknown): value is ScreenStudioPalette {
  return typeof value === 'string' && Object.hasOwn(SCREEN_STUDIO_PALETTES, value);
}

export function isScreenStudioLayout(value: unknown): value is ScreenStudioLayout {
  return SCREEN_STUDIO_LAYOUTS.some((layout) => layout === value);
}
