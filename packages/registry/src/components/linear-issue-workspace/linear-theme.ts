import { buildThemeCss, type ThemeConfig } from '@kaiwu/theme-engine';

export const LINEAR_PALETTE_ORDER = ['obsidian-indigo', 'nord-frost', 'paper-graphite'] as const;
export const LINEAR_LAYOUTS = ['split', 'focus', 'compact'] as const;
export type LinearPalette = typeof LINEAR_PALETTE_ORDER[number];
export type LinearLayout = typeof LINEAR_LAYOUTS[number];

export const LINEAR_PALETTES = {
  'obsidian-indigo': {
    label: 'Obsidian indigo', swatch: '#7986ee',
    light: {
      '--ln-bg': '#f3f4fb',
      '--ln-surface': '#ffffff',
      '--ln-raised': '#eef0fa',
      '--ln-inset': '#f7f7fb',
      '--ln-line': '#ced2e3',
      '--ln-ink': '#1b2036',
      '--ln-muted': '#49516b',
      '--ln-primary': '#4c58c9',
      '--ln-on-primary': '#ffffff',
      '--ln-accent': '#3546a1',
      '--ln-positive': '#146345',
      '--ln-warning': '#804319',
      '--ln-secondary': '#66448c',
    },
    dark: {
      '--ln-bg': '#101116',
      '--ln-surface': '#191b23',
      '--ln-raised': '#242733',
      '--ln-inset': '#12141b',
      '--ln-line': '#373b4c',
      '--ln-ink': '#f3f4fb',
      '--ln-muted': '#b7bcd0',
      '--ln-primary': '#4c58c9',
      '--ln-on-primary': '#ffffff',
      '--ln-accent': '#abb5ff',
      '--ln-positive': '#8be3bc',
      '--ln-warning': '#f2bf79',
      '--ln-secondary': '#d4b1f4',
    },
  },
  'nord-frost': {
    label: 'Nord frost', swatch: '#78adc2',
    light: {
      '--ln-bg': '#edf4f5',
      '--ln-surface': '#fbfefe',
      '--ln-raised': '#e6eff2',
      '--ln-inset': '#f3f9fa',
      '--ln-line': '#c4d6db',
      '--ln-ink': '#152633',
      '--ln-muted': '#435761',
      '--ln-primary': '#25506a',
      '--ln-on-primary': '#ffffff',
      '--ln-accent': '#28536d',
      '--ln-positive': '#176052',
      '--ln-warning': '#75451a',
      '--ln-secondary': '#584781',
    },
    dark: {
      '--ln-bg': '#101921',
      '--ln-surface': '#19252e',
      '--ln-raised': '#24323d',
      '--ln-inset': '#121c25',
      '--ln-line': '#3a5260',
      '--ln-ink': '#f0f8fa',
      '--ln-muted': '#b4ced9',
      '--ln-primary': '#30566f',
      '--ln-on-primary': '#ffffff',
      '--ln-accent': '#9dddee',
      '--ln-positive': '#98dec9',
      '--ln-warning': '#f2c888',
      '--ln-secondary': '#c9b7ed',
    },
  },
  'paper-graphite': {
    label: 'Paper graphite', swatch: '#8e909c',
    light: {
      '--ln-bg': '#f3f3ef',
      '--ln-surface': '#fffffb',
      '--ln-raised': '#eeeee8',
      '--ln-inset': '#f7f7f1',
      '--ln-line': '#cdcec6',
      '--ln-ink': '#20221f',
      '--ln-muted': '#494e47',
      '--ln-primary': '#3c4448',
      '--ln-on-primary': '#ffffff',
      '--ln-accent': '#374651',
      '--ln-positive': '#31634a',
      '--ln-warning': '#704722',
      '--ln-secondary': '#5b506c',
    },
    dark: {
      '--ln-bg': '#171817',
      '--ln-surface': '#202220',
      '--ln-raised': '#2a2d29',
      '--ln-inset': '#191b18',
      '--ln-line': '#45483f',
      '--ln-ink': '#f6f5ec',
      '--ln-muted': '#cacdbf',
      '--ln-primary': '#474c47',
      '--ln-on-primary': '#ffffff',
      '--ln-accent': '#c3ced9',
      '--ln-positive': '#acdbab',
      '--ln-warning': '#e7c893',
      '--ln-secondary': '#d4bddc',
    },
  },
} as const;

const themeConfig: ThemeConfig<LinearPalette> = {
  defaultMode: 'dark',
  defaultPalette: 'obsidian-indigo',
  colorProperties: [],
  staticTokens: {
    '--ln-font-sans': '"Inter", "Segoe UI", system-ui, sans-serif',
    '--ln-font-mono': '"Cascadia Mono", Consolas, ui-monospace, monospace',
    '--ln-radius': '12px',
    '--ln-gap': '16px',
    '--ln-rail': '60px',
    '--ln-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
    '--ln-duration': '220ms',
  },
  modes: { light: {}, dark: {} },
  paletteOrder: LINEAR_PALETTE_ORDER,
  palettes: {
    'obsidian-indigo': { id: 'obsidian-indigo', label: LINEAR_PALETTES['obsidian-indigo'].label, tokens: LINEAR_PALETTES['obsidian-indigo'].dark },
    'nord-frost': { id: 'nord-frost', label: LINEAR_PALETTES['nord-frost'].label, tokens: LINEAR_PALETTES['nord-frost'].dark },
    'paper-graphite': { id: 'paper-graphite', label: LINEAR_PALETTES['paper-graphite'].label, tokens: LINEAR_PALETTES['paper-graphite'].dark },
  },
  compoundOverrides: [
    { selector: 'html[data-theme="light"]', tokens: LINEAR_PALETTES['obsidian-indigo'].light },
    ...LINEAR_PALETTE_ORDER.map((id) => ({
      selector: `html[data-palette="${id}"][data-theme="light"]`,
      tokens: LINEAR_PALETTES[id].light,
    })),
  ],
  transitionDurationMs: 0,
};

export function buildLinearThemeCss(): string {
  return buildThemeCss(themeConfig);
}

export function isLinearPalette(value: unknown): value is LinearPalette {
  return typeof value === 'string' && Object.hasOwn(LINEAR_PALETTES, value);
}

export function isLinearLayout(value: unknown): value is LinearLayout {
  return LINEAR_LAYOUTS.some((layout) => layout === value);
}
