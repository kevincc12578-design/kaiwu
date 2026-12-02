import { buildThemeCss, type ThemeConfig } from '@kaiwu/theme-engine';

export const PALETTE_IDS = ['obsidian-amber', 'jade-cryo', 'ceramic-gold'] as const;
export const LAYOUT_IDS = ['telemetry', 'focus', 'compact'] as const;
export type Palette = (typeof PALETTE_IDS)[number];
export type Layout = (typeof LAYOUT_IDS)[number];
export const LAYOUT_LABELS: Record<Layout, string> = { telemetry: '遥测', focus: '聚焦', compact: '紧凑' };
export const KINETIX_COLOR_TOKENS = [
  '--kx-bg', '--kx-surface', '--kx-raised', '--kx-well', '--kx-line', '--kx-ink',
  '--kx-muted', '--kx-amber', '--kx-on-amber', '--kx-jade', '--kx-ice', '--kx-alert',
] as const;

export const KINETIX_STATIC_TOKENS = {
  '--kx-font-sans': '"Inter", "Segoe UI", "Microsoft YaHei UI", system-ui, sans-serif',
  '--kx-font-mono': '"IBM Plex Mono", "Cascadia Mono", Consolas, monospace',
  '--kx-font-display': '"Bahnschrift", "Barlow Condensed", "Segoe UI", sans-serif',
  '--kx-radius': '15px',
  '--kx-gap': '14px',
  '--kx-inset': '19px',
  '--kx-ease': 'cubic-bezier(0.18, 0.82, 0.24, 1)',
  '--kx-motion-ms': '460ms',
} as const;

type Colors = Record<(typeof KINETIX_COLOR_TOKENS)[number], string>;

export const PALETTES = {
  'obsidian-amber': {
    label: '黑曜琥珀',
    dark: {
      '--kx-bg': '#101113',
      '--kx-surface': '#1B1C1E',
      '--kx-raised': '#28282B',
      '--kx-well': '#131416',
      '--kx-line': '#494643',
      '--kx-ink': '#F8F5EF',
      '--kx-muted': '#C5C1BA',
      '--kx-amber': '#F6B267',
      '--kx-on-amber': '#281A0E',
      '--kx-jade': '#73DFCD',
      '--kx-ice': '#C1D6E5',
      '--kx-alert': '#FFB0A5',
    },
    light: {
      '--kx-bg': '#EFEEE9',
      '--kx-surface': '#FFFEFA',
      '--kx-raised': '#F1EEE7',
      '--kx-well': '#F7F5EE',
      '--kx-line': '#C4BCAF',
      '--kx-ink': '#231F1A',
      '--kx-muted': '#514B41',
      '--kx-amber': '#81460D',
      '--kx-on-amber': '#FFFFFF',
      '--kx-jade': '#146254',
      '--kx-ice': '#334F62',
      '--kx-alert': '#943F39',
    },
  },
  'jade-cryo': {
    label: '低温青玉',
    dark: {
      '--kx-bg': '#0B1517',
      '--kx-surface': '#142326',
      '--kx-raised': '#233538',
      '--kx-well': '#101C1F',
      '--kx-line': '#405657',
      '--kx-ink': '#E9F8F5',
      '--kx-muted': '#B8D1CE',
      '--kx-amber': '#77E5CF',
      '--kx-on-amber': '#102820',
      '--kx-jade': '#A9CDFF',
      '--kx-ice': '#C6E0E4',
      '--kx-alert': '#FFB29C',
    },
    light: {
      '--kx-bg': '#EAF1EE',
      '--kx-surface': '#FCFFFC',
      '--kx-raised': '#E2EEEA',
      '--kx-well': '#F0F6F3',
      '--kx-line': '#AAC4BC',
      '--kx-ink': '#142723',
      '--kx-muted': '#3E5651',
      '--kx-amber': '#125F4E',
      '--kx-on-amber': '#FFFFFF',
      '--kx-jade': '#285786',
      '--kx-ice': '#314F56',
      '--kx-alert': '#923C31',
    },
  },
  'ceramic-gold': {
    label: '陶瓷鎏金',
    dark: {
      '--kx-bg': '#17151B',
      '--kx-surface': '#242127',
      '--kx-raised': '#332E35',
      '--kx-well': '#1B191F',
      '--kx-line': '#584E55',
      '--kx-ink': '#FFF4E6',
      '--kx-muted': '#D3C6BC',
      '--kx-amber': '#EBC980',
      '--kx-on-amber': '#30240F',
      '--kx-jade': '#D3BFF4',
      '--kx-ice': '#C6D8E4',
      '--kx-alert': '#FFAE99',
    },
    light: {
      '--kx-bg': '#F2EEE5',
      '--kx-surface': '#FFFCF6',
      '--kx-raised': '#EEE6D8',
      '--kx-well': '#F7F2E8',
      '--kx-line': '#C7BBA7',
      '--kx-ink': '#29231C',
      '--kx-muted': '#554B3E',
      '--kx-amber': '#715012',
      '--kx-on-amber': '#FFFFFF',
      '--kx-jade': '#69457F',
      '--kx-ice': '#3D5469',
      '--kx-alert': '#924536',
    },
  },
} satisfies Record<Palette, { label: string; dark: Colors; light: Colors }>;

function paletteDefinition(id: Palette) {
  return { id, label: PALETTES[id].label, tokens: PALETTES[id].dark };
}

const defaultColors = PALETTES['obsidian-amber'];
const config: ThemeConfig<Palette> = {
  defaultMode: 'dark',
  defaultPalette: 'obsidian-amber',
  colorProperties: KINETIX_COLOR_TOKENS.map((name) => ({ name, initialValue: defaultColors.dark[name] })),
  staticTokens: KINETIX_STATIC_TOKENS,
  modes: { dark: defaultColors.dark, light: defaultColors.light },
  palettes: {
    'obsidian-amber': paletteDefinition('obsidian-amber'),
    'jade-cryo': paletteDefinition('jade-cryo'),
    'ceramic-gold': paletteDefinition('ceramic-gold'),
  },
  paletteOrder: PALETTE_IDS,
  compoundOverrides: PALETTE_IDS.map((id) => ({
    selector: `html[data-theme="light"][data-palette="${id}"]`, tokens: PALETTES[id].light,
  })),
  transitionDurationMs: 260,
  transitionEasing: 'var(--kx-ease)',
};

export const KINETIX_THEME_CSS = buildThemeCss(config);
export const isPalette = (id: unknown): id is Palette => PALETTE_IDS.some((entry) => id === entry);
export const isLayout = (id: unknown): id is Layout => LAYOUT_IDS.some((entry) => id === entry);
