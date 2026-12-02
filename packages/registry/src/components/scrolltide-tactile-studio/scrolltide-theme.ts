import { buildThemeCss, type ThemeConfig } from '@kaiwu/theme-engine';

export const SCROLLTIDE_LAYOUTS = { gallery: '展览', focus: '专注', compact: '紧凑' } as const;
export type StudioLayout = keyof typeof SCROLLTIDE_LAYOUTS;
export const SCROLLTIDE_PALETTES = {
  'studio-slate': { label: '板岩蓝', chip: '#9bbdea' },
  'copper-forge': { label: '锻造铜', chip: '#d8976d' },
  'alabaster-craft': { label: '雪花石', chip: '#dad4ae' },
} as const;
export type StudioPalette = keyof typeof SCROLLTIDE_PALETTES;

const defaults = {
  '--st-bg': '#10151c', '--st-panel': '#1d2530', '--st-ink': '#f4f6fa',
  '--st-muted': '#c1cbd7', '--st-line': '#42505f', '--st-accent': '#a9caff', '--st-accent-ink': '#142944',
  '--st-porcelain': '#dce4ec', '--st-paper': '#f8f7f3', '--st-copper': '#9e5840',
  '--st-enamel-ink': '#1a2938', '--st-copper-ink': '#fffaf2', '--st-beam': '#92e0ed',
};
const slateLight = {
  '--st-bg': '#eef1f4', '--st-panel': '#ffffff', '--st-ink': '#172435',
  '--st-muted': '#445368', '--st-line': '#a8b4c2', '--st-accent': '#264e82', '--st-accent-ink': '#ffffff',
};

const paletteConfig: ThemeConfig<StudioPalette> = {
  defaultMode: 'dark', defaultPalette: 'studio-slate', colorProperties: [], transitionDurationMs: 0,
  modes: { dark: defaults, light: slateLight },
  staticTokens: {
    '--st-font-sans': '"Inter", "Microsoft YaHei UI", Arial, sans-serif',
    '--st-font-mono': '"IBM Plex Mono", Consolas, monospace',
    '--st-radius': '16px', '--st-gap': '18px', '--st-perspective': '900px',
    '--st-ease': 'cubic-bezier(0.22, 1, 0.36, 1)', '--st-duration': '420ms',
  },
  palettes: {
    'studio-slate': { id: 'studio-slate', label: '板岩蓝', tokens: {} },
    'copper-forge': { id: 'copper-forge', label: '锻造铜', tokens: {
      '--st-bg': '#1e1917', '--st-panel': '#30241f', '--st-ink': '#fff3e9', '--st-muted': '#dfc6b5',
      '--st-line': '#665145', '--st-accent': '#ffc497', '--st-accent-ink': '#361c10',
      '--st-porcelain': '#e4ded4', '--st-paper': '#fff7ed', '--st-copper': '#995339', '--st-beam': '#a1dcdb',
    } },
    'alabaster-craft': { id: 'alabaster-craft', label: '雪花石', tokens: {
      '--st-bg': '#191b19', '--st-panel': '#292d29', '--st-ink': '#f7f6e9', '--st-muted': '#cdd0bc',
      '--st-line': '#535a4e', '--st-accent': '#e3d7a0', '--st-accent-ink': '#282715',
      '--st-porcelain': '#e1e6de', '--st-paper': '#faf8e9', '--st-copper': '#8c5e46', '--st-beam': '#a7ded4',
    } },
  },
  compoundOverrides: [
    { selector: 'html[data-theme="light"][data-palette="copper-forge"]', tokens: {
      '--st-bg': '#f0e7df', '--st-panel': '#fff9f3', '--st-ink': '#38261f', '--st-muted': '#665044',
      '--st-line': '#baaa9b', '--st-accent': '#783b26', '--st-accent-ink': '#fff7ec',
    } },
    { selector: 'html[data-theme="light"][data-palette="alabaster-craft"]', tokens: {
      '--st-bg': '#efeee3', '--st-panel': '#fffef5', '--st-ink': '#292d22', '--st-muted': '#525840',
      '--st-line': '#a8af99', '--st-accent': '#485237', '--st-accent-ink': '#fffef0',
    } },
  ],
};
export const SCROLLTIDE_THEME_CSS = buildThemeCss(paletteConfig);

export function isStudioPalette(id: unknown): id is StudioPalette {
  return typeof id === 'string' && Object.hasOwn(SCROLLTIDE_PALETTES, id);
}
export function isStudioLayout(id: unknown): id is StudioLayout {
  return typeof id === 'string' && Object.hasOwn(SCROLLTIDE_LAYOUTS, id);
}
