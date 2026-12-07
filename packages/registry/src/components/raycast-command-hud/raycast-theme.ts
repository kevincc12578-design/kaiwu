import { buildThemeCss } from '@kaiwu/theme-engine';

export const RAYCAST_LAYOUTS = { command: 'Command', keymatrix: 'Key matrix', compact: 'Compact' } as const;
export type RaycastLayout = keyof typeof RAYCAST_LAYOUTS;

export const RAYCAST_PALETTES = {
  'flame-obsidian': {
    id: 'flame-obsidian', label: 'Flame obsidian',
    tokens: {
      '--ry-bg': '#070709', '--ry-panel': '#121318', '--ry-raised': '#1a1b22',
      '--ry-line': '#27272e', '--ry-ink': '#f4f4f6', '--ry-muted': '#90929c',
      '--ry-accent': '#ff6363', '--ry-accent-ink': '#160606', '--ry-signal': '#ff6363',
      '--ry-trace': '#bcb5ed', '--ry-grid': '#53404a', '--ry-shadow': '#09090c',
    },
    light: {
      '--ry-bg': '#f7f2ef', '--ry-panel': '#fffcf9', '--ry-raised': '#f0e6e1',
      '--ry-line': '#c7afa9', '--ry-ink': '#281c22', '--ry-muted': '#654e55',
      '--ry-accent': '#b32438', '--ry-accent-ink': '#ffffff', '--ry-signal': '#9d2536',
      '--ry-trace': '#584386', '--ry-grid': '#dfc9c2', '--ry-shadow': '#d8c6c1',
    },
  },
  'crimson-carbon': {
    id: 'crimson-carbon', label: 'Crimson carbon',
    tokens: {
      '--ry-bg': '#100f15', '--ry-panel': '#201a24', '--ry-raised': '#302632',
      '--ry-line': '#51404f', '--ry-ink': '#fff1f4', '--ry-muted': '#d8becc',
      '--ry-accent': '#ff7796', '--ry-accent-ink': '#230810', '--ry-signal': '#ffa9ba',
      '--ry-trace': '#dfb3ed', '--ry-grid': '#583743', '--ry-shadow': '#08070a',
    },
    light: {
      '--ry-bg': '#fbf1f4', '--ry-panel': '#fffafd', '--ry-raised': '#f1e4eb',
      '--ry-line': '#c8aeba', '--ry-ink': '#301826', '--ry-muted': '#654353',
      '--ry-accent': '#a51e47', '--ry-accent-ink': '#ffffff', '--ry-signal': '#912146',
      '--ry-trace': '#693679', '--ry-grid': '#e5cbd5', '--ry-shadow': '#d8c1cb',
    },
  },
  'studio-ivory': {
    id: 'studio-ivory', label: 'Studio ivory',
    tokens: {
      '--ry-bg': '#1d1c1b', '--ry-panel': '#292824', '--ry-raised': '#373632',
      '--ry-line': '#55544e', '--ry-ink': '#fff9ee', '--ry-muted': '#d4cdbd',
      '--ry-accent': '#eec8a8', '--ry-accent-ink': '#261b15', '--ry-signal': '#f4c8a4',
      '--ry-trace': '#c4d2b2', '--ry-grid': '#555046', '--ry-shadow': '#11110f',
    },
    light: {
      '--ry-bg': '#f4f1e9', '--ry-panel': '#fdfbf5', '--ry-raised': '#ebe7dd',
      '--ry-line': '#bcb7ac', '--ry-ink': '#272623', '--ry-muted': '#555149',
      '--ry-accent': '#825039', '--ry-accent-ink': '#ffffff', '--ry-signal': '#81412d',
      '--ry-trace': '#455a39', '--ry-grid': '#dcd7cc', '--ry-shadow': '#d2cec3',
    },
  },
} as const;
export type RaycastPalette = keyof typeof RAYCAST_PALETTES;
const palettes = Object.values(RAYCAST_PALETTES);

export const RAYCAST_THEME_CSS = buildThemeCss({
  defaultMode: 'dark', defaultPalette: 'flame-obsidian', colorProperties: [], transitionDurationMs: 0,
  modes: { dark: {}, light: RAYCAST_PALETTES['flame-obsidian'].light },
  palettes: RAYCAST_PALETTES,
  compoundOverrides: palettes.map((p) => ({
    selector: `html[data-theme="light"][data-palette="${p.id}"]`, tokens: p.light,
  })),
  staticTokens: {
    '--ry-font-body': '"Segoe UI", "Inter", sans-serif',
    '--ry-font-mono': '"IBM Plex Mono", Consolas, monospace',
    '--ry-gap': '14px',
    '--ry-gutter': 'clamp(14px, 3vw, 24px)',
    '--ry-radius': '14px',
    '--ry-measure': '1160px',
    '--ry-ease': 'cubic-bezier(0.22, 1, 0.36, 1)',
    '--ry-tempo': '180ms',
  },
});
