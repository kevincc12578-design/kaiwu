import { buildThemeCss, type ThemeConfig } from '@kaiwu/theme-engine';

export const FAMILY_PALETTE_ORDER = ['sky-ceramic', 'mint-vault', 'midnight-ledger'] as const;
export const FAMILY_LAYOUTS = ['portfolio', 'tray', 'compact'] as const;
export type FamilyPalette = typeof FAMILY_PALETTE_ORDER[number];
export type FamilyLayout = typeof FAMILY_LAYOUTS[number];

export const FAMILY_PALETTES = {
  'sky-ceramic': {
    label: 'Sky ceramic', swatch: '#0ea5e9',
    light: {
      '--fm-bg': '#f2f4f7',
      '--fm-surface': '#ffffff',
      '--fm-raised': '#e0f2fe',
      '--fm-inset': '#f2f4f7',
      '--fm-line': '#e5e7eb',
      '--fm-ink': '#111827',
      '--fm-muted': '#626977',
      '--fm-primary': '#0ea5e9',
      '--fm-on-primary': '#111827',
      '--fm-accent': '#0369a1',
      '--fm-positive': '#065f46',
      '--fm-warning': '#7a4523',
      '--fm-secondary': '#604891',
    },
    dark: {
      '--fm-bg': '#101b27',
      '--fm-surface': '#172636',
      '--fm-raised': '#203448',
      '--fm-inset': '#13212e',
      '--fm-line': '#3b5164',
      '--fm-ink': '#f2f9ff',
      '--fm-muted': '#bdd1e0',
      '--fm-primary': '#243e52',
      '--fm-on-primary': '#a9dcff',
      '--fm-accent': '#a9dcff',
      '--fm-positive': '#8de1bd',
      '--fm-warning': '#f3c99b',
      '--fm-secondary': '#d4bafa',
    },
  },
  'mint-vault': {
    label: 'Mint vault', swatch: '#4ba481',
    light: {
      '--fm-bg': '#f1f7f3',
      '--fm-surface': '#ffffff',
      '--fm-raised': '#edf6f0',
      '--fm-inset': '#f9fcfa',
      '--fm-line': '#cde0d4',
      '--fm-ink': '#172b23',
      '--fm-muted': '#405747',
      '--fm-primary': '#e7f5ec',
      '--fm-on-primary': '#195937',
      '--fm-accent': '#235b42',
      '--fm-positive': '#15573e',
      '--fm-warning': '#75441f',
      '--fm-secondary': '#554b89',
    },
    dark: {
      '--fm-bg': '#101d18',
      '--fm-surface': '#192a21',
      '--fm-raised': '#23392c',
      '--fm-inset': '#15231b',
      '--fm-line': '#3c5647',
      '--fm-ink': '#f1f9ef',
      '--fm-muted': '#c2d8c7',
      '--fm-primary': '#254230',
      '--fm-on-primary': '#a9e5b7',
      '--fm-accent': '#a9e5b7',
      '--fm-positive': '#a2dfcb',
      '--fm-warning': '#f2cba2',
      '--fm-secondary': '#d4bdf3',
    },
  },
  'midnight-ledger': {
    label: 'Midnight ledger', swatch: '#7984b3',
    light: {
      '--fm-bg': '#f2f3f8',
      '--fm-surface': '#ffffff',
      '--fm-raised': '#eceff8',
      '--fm-inset': '#f7f8fd',
      '--fm-line': '#ced3e4',
      '--fm-ink': '#24253a',
      '--fm-muted': '#474e65',
      '--fm-primary': '#e8edfa',
      '--fm-on-primary': '#374576',
      '--fm-accent': '#374576',
      '--fm-positive': '#225a4d',
      '--fm-warning': '#75451f',
      '--fm-secondary': '#654a88',
    },
    dark: {
      '--fm-bg': '#151624',
      '--fm-surface': '#202135',
      '--fm-raised': '#2b2c43',
      '--fm-inset': '#191b2c',
      '--fm-line': '#414660',
      '--fm-ink': '#f5f3ff',
      '--fm-muted': '#c8c9e3',
      '--fm-primary': '#303451',
      '--fm-on-primary': '#c9caff',
      '--fm-accent': '#c9caff',
      '--fm-positive': '#9be0be',
      '--fm-warning': '#f3cf95',
      '--fm-secondary': '#d8aff8',
    },
  },
} as const;

const themeConfig: ThemeConfig<FamilyPalette> = {
  defaultMode: 'light',
  defaultPalette: 'sky-ceramic',
  colorProperties: [],
  staticTokens: {
    '--fm-font-sans': 'system-ui, -apple-system, "SF Pro Rounded", "Segoe UI", sans-serif',
    '--fm-font-mono': 'ui-monospace, Menlo, Consolas, monospace',
    '--fm-radius': '28px',
    '--fm-gap': '16px',
    '--fm-rail': '76px',
    '--fm-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
    '--fm-duration': '200ms',
  },
  modes: { light: {}, dark: {} },
  paletteOrder: FAMILY_PALETTE_ORDER,
  palettes: {
    'sky-ceramic': { id: 'sky-ceramic', label: FAMILY_PALETTES['sky-ceramic'].label, tokens: FAMILY_PALETTES['sky-ceramic'].light },
    'mint-vault': { id: 'mint-vault', label: FAMILY_PALETTES['mint-vault'].label, tokens: FAMILY_PALETTES['mint-vault'].light },
    'midnight-ledger': { id: 'midnight-ledger', label: FAMILY_PALETTES['midnight-ledger'].label, tokens: FAMILY_PALETTES['midnight-ledger'].light },
  },
  compoundOverrides: [
    { selector: 'html[data-theme="dark"]', tokens: FAMILY_PALETTES['sky-ceramic'].dark },
    ...FAMILY_PALETTE_ORDER.map((id) => ({
      selector: `html[data-palette="${id}"][data-theme="dark"]`,
      tokens: FAMILY_PALETTES[id].dark,
    })),
  ],
  transitionDurationMs: 0,
};

export function buildFamilyThemeCss(): string {
  return buildThemeCss(themeConfig);
}

export function isFamilyPalette(value: unknown): value is FamilyPalette {
  return typeof value === 'string' && Object.hasOwn(FAMILY_PALETTES, value);
}

export function isFamilyLayout(value: unknown): value is FamilyLayout {
  return FAMILY_LAYOUTS.some((layout) => layout === value);
}
