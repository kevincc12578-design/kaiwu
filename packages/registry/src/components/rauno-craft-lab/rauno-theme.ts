import { buildThemeCss } from '@kaiwu/theme-engine';

export const RAUNO_LAYOUTS = { lab: 'Lab', spotlight: 'Spotlight', compact: 'Compact' } as const;
export type RaunoLayout = keyof typeof RAUNO_LAYOUTS;

export const RAUNO_PALETTES = {
  'amber-craft': {
    id: 'amber-craft', label: 'Amber craft',
    tokens: {
      '--rn-bg': '#101010', '--rn-panel': '#1b1b1b', '--rn-raised': '#272727',
      '--rn-line': '#464440', '--rn-ink': '#f5f3ed', '--rn-muted': '#c2bdb4',
      '--rn-accent': '#f59e0b', '--rn-accent-ink': '#0b0b0c', '--rn-signal': '#f7c879',
      '--rn-trace': '#bdc6cb', '--rn-grid': '#33322f',
    },
    light: {
      '--rn-bg': '#f6f1e7', '--rn-panel': '#fffcf6', '--rn-raised': '#ece6d9',
      '--rn-line': '#bdb3a1', '--rn-ink': '#241f18', '--rn-muted': '#5d5141',
      '--rn-accent': '#8d4d05', '--rn-accent-ink': '#ffffff', '--rn-signal': '#844805',
      '--rn-trace': '#4d5963', '--rn-grid': '#dad2c2',
    },
  },
  'emerald-lab': {
    id: 'emerald-lab', label: 'Emerald lab',
    tokens: {
      '--rn-bg': '#111614', '--rn-panel': '#1a231e', '--rn-raised': '#28332c',
      '--rn-line': '#43554a', '--rn-ink': '#eff9f1', '--rn-muted': '#bfd2c5',
      '--rn-accent': '#83dbaf', '--rn-accent-ink': '#10241a', '--rn-signal': '#a1e7c2',
      '--rn-trace': '#b6cbd5', '--rn-grid': '#334439',
    },
    light: {
      '--rn-bg': '#edf4ee', '--rn-panel': '#fafffa', '--rn-raised': '#e0ece3',
      '--rn-line': '#aabeb1', '--rn-ink': '#19271f', '--rn-muted': '#45574c',
      '--rn-accent': '#28664c', '--rn-accent-ink': '#ffffff', '--rn-signal': '#285b43',
      '--rn-trace': '#455b65', '--rn-grid': '#c7d7cb',
    },
  },
  'drafting-paper': {
    id: 'drafting-paper', label: 'Drafting paper',
    tokens: {
      '--rn-bg': '#1b1c1e', '--rn-panel': '#26282a', '--rn-raised': '#323538',
      '--rn-line': '#565858', '--rn-ink': '#f5f2e9', '--rn-muted': '#d2cfc4',
      '--rn-accent': '#e7d4a5', '--rn-accent-ink': '#242017', '--rn-signal': '#ebd598',
      '--rn-trace': '#bdd1dd', '--rn-grid': '#464743',
    },
    light: {
      '--rn-bg': '#f1eee5', '--rn-panel': '#fcfaf4', '--rn-raised': '#e9e6dc',
      '--rn-line': '#c1bbab', '--rn-ink': '#292820', '--rn-muted': '#555144',
      '--rn-accent': '#695635', '--rn-accent-ink': '#ffffff', '--rn-signal': '#67502a',
      '--rn-trace': '#46596a', '--rn-grid': '#d6d2c5',
    },
  },
} as const;
export type RaunoPalette = keyof typeof RAUNO_PALETTES;
const palettes = Object.values(RAUNO_PALETTES);

export const RAUNO_THEME_CSS = buildThemeCss({
  defaultMode: 'dark', defaultPalette: 'amber-craft', colorProperties: [], transitionDurationMs: 0,
  modes: { dark: {}, light: RAUNO_PALETTES['amber-craft'].light },
  palettes: RAUNO_PALETTES,
  compoundOverrides: palettes.map((p) => ({
    selector: `html[data-theme="light"][data-palette="${p.id}"]`, tokens: p.light,
  })),
  staticTokens: {
    '--rn-font-body': '"Geist", "Segoe UI", sans-serif',
    '--rn-font-mono': '"IBM Plex Mono", Consolas, monospace',
    '--rn-gap': '16px',
    '--rn-gutter': 'clamp(16px, 4vw, 64px)',
    '--rn-radius': '12px',
    '--rn-measure': '1264px',
    '--rn-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
    '--rn-tempo': '280ms',
    '--rn-slow-scale': '1',
  },
});
