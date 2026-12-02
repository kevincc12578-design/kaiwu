import { applyDocumentThemeState, type ThemeMode } from '@kaiwu/theme-engine';

export type KevinTheme = ThemeMode;
export const KEVIN_LAYOUTS = { chronicle: '编年', matrix: '矩阵', compact: '紧凑' } as const;
export type KevinLayout = keyof typeof KEVIN_LAYOUTS;

export const KEVIN_PALETTES = {
  'cobalt-gold': { label: '曜金深蓝', lightAccent: '#785012', channels: ['#06133b', '#1348f5', '#2ce3ff', '#7cf3ff', '#f7b944', '#ffd97d', '#ff4c1e', '#5c2be2'] },
  'obsidian-cyan': { label: '深海冰青', lightAccent: '#005e68', channels: ['#030c24', '#115ac5', '#21c6e2', '#b2f9ff', '#266ba4', '#72e5eb', '#6779d3', '#3b3fb2'] },
  'warm-copper': { label: '暖铜暮光', lightAccent: '#824019', channels: ['#1d142c', '#6541bb', '#386bbc', '#92d6ff', '#f29b37', '#ffdc98', '#ff4c1e', '#752cc8'] },
  'midnight-indigo': { label: '静谧靛蓝', lightAccent: '#473985', channels: ['#080e30', '#242ed0', '#57a9e9', '#b1d5ff', '#5e50d4', '#a69ef3', '#c65d8f', '#5c2be2'] },
} as const;
export type KevinPalette = keyof typeof KEVIN_PALETTES;
export const KEVIN_PALETTE_ORDER = Object.keys(KEVIN_PALETTES) as KevinPalette[];
export const KEVIN_LAYOUT_ORDER = Object.keys(KEVIN_LAYOUTS) as KevinLayout[];
export const KEVIN_CHANNELS = ['midnight', 'cobalt', 'cyan', 'ice', 'gold', 'gold-light', 'corona', 'twilight'] as const;

export function isKevinTheme(value: unknown): value is KevinTheme {
  return value === 'dark' || value === 'light';
}
export function isKevinPalette(value: unknown): value is KevinPalette {
  return typeof value === 'string' && Object.hasOwn(KEVIN_PALETTES, value);
}
export function isKevinLayout(value: unknown): value is KevinLayout {
  return typeof value === 'string' && Object.hasOwn(KEVIN_LAYOUTS, value);
}
export function applyKevinTheme(doc: Document, theme: KevinTheme, palette: KevinPalette, layout: KevinLayout) {
  applyDocumentThemeState(doc, { theme, palette, layout });
  doc.documentElement.style.colorScheme = theme;
}

export function buildKevinThemeCss(): string {
  const spectra = KEVIN_PALETTE_ORDER.map((id) => {
    const { channels, lightAccent } = KEVIN_PALETTES[id];
    const variables = KEVIN_CHANNELS.map((name, index) => `--kf-${name}: ${channels[index]};`).join('\n');
    const selector = `html[data-palette="${id}"]`;
    return `${id === 'cobalt-gold' ? ':root, ' : ''}${selector} { ${variables} --kf-accent: var(--kf-gold-light); }
      ${selector}[data-theme="light"] { --kf-accent: ${lightAccent}; }`;
  }).join('\n');
  return `@layer tokens {
    :root {
      --kf-bg: #0a101a; --kf-surface: #101a28; --kf-ink: #f1f3ed;
      --kf-muted: #b2c1cf; --kf-line: #354455; --kf-accent: var(--kf-gold-light);
      --kf-font-display: "Barlow Condensed", "Arial Narrow", "Microsoft YaHei", sans-serif;
      --kf-font-body: "Inter", "Microsoft YaHei", system-ui, sans-serif;
      --kf-font-mono: "IBM Plex Mono", Consolas, "Microsoft YaHei", monospace;
      --kf-gutter: clamp(16px, 4.5vw, 76px); --kf-radius: 6px;
      --kf-ease: cubic-bezier(0.22, 1, 0.36, 1);
    }
    html[data-theme="light"] {
      --kf-bg: #edf2f5; --kf-surface: #fafcfd; --kf-ink: #132432;
      --kf-muted: #40576a; --kf-line: #a6b8c4; --kf-accent: #785012;
    }
    ${spectra}
  }`;
}

export function kevinGpuSpectrum(palette: KevinPalette): Float32Array {
  return Float32Array.from(KEVIN_PALETTES[palette].channels.flatMap((hex) =>
    [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255)));
}
