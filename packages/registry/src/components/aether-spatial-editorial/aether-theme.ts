import { applyDocumentThemeState, type ThemeMode } from '@kaiwu/theme-engine';

export type AetherTheme = ThemeMode;
export const AETHER_LAYOUTS = { monograph: '专著', matrix: '矩阵', compact: '紧凑' } as const;
export type AetherLayout = keyof typeof AETHER_LAYOUTS;

export const AETHER_MATERIALS = {
  'obsidian-titanium': {
    label: '黑曜钛', finish: 'Obsidian Titanium', tone: [.26, .40, .61], metal: 86, roughness: 26, lightAngle: 45, temperature: 6200,
    accent: '#9bc8ff', lightAccent: '#214e87', metalInk: '#789ab8', trace: '#c3dcf3', core: '#e9bb7d', drawing: '#101a2a',
  },
  'brushed-brass': {
    label: '拉丝黄铜', finish: 'Brushed Brass', tone: [.83, .49, .19], metal: 92, roughness: 34, lightAngle: 28, temperature: 3900,
    accent: '#f2c58d', lightAccent: '#79501c', metalInk: '#ad8859', trace: '#f1dbb6', core: '#fff1c6', drawing: '#261e19',
  },
  'frosted-silica': {
    label: '磨砂硅', finish: 'Frosted Silica', tone: [.63, .78, .83], metal: 12, roughness: 74, lightAngle: 59, temperature: 7200,
    accent: '#aee1d8', lightAccent: '#285e59', metalInk: '#82a9aa', trace: '#d6eee9', core: '#a2dfd1', drawing: '#142324',
  },
  'blueprint-grid': {
    label: '工程蓝图', finish: 'Wireframe Blueprint', tone: [.20, .50, .93], metal: 32, roughness: 46, lightAngle: 48, temperature: 8100,
    accent: '#a8cbff', lightAccent: '#264c98', metalInk: '#668bc4', trace: '#bfdfff', core: '#85cfff', drawing: '#0c2045',
  },
} as const;
export type AetherPalette = keyof typeof AETHER_MATERIALS;
export const AETHER_PALETTE_ORDER = Object.keys(AETHER_MATERIALS) as AetherPalette[];
export const AETHER_LAYOUT_ORDER = Object.keys(AETHER_LAYOUTS) as AetherLayout[];

export function isAetherPalette(value: unknown): value is AetherPalette {
  return typeof value === 'string' && Object.hasOwn(AETHER_MATERIALS, value);
}
export function isAetherLayout(value: unknown): value is AetherLayout {
  return typeof value === 'string' && Object.hasOwn(AETHER_LAYOUTS, value);
}
export function applyAetherTheme(doc: Document, theme: AetherTheme, palette: AetherPalette, layout: AetherLayout) {
  applyDocumentThemeState(doc, { theme, palette, layout });
  doc.documentElement.style.colorScheme = theme;
}

export const AETHER_THEME_CSS = `@layer tokens {
  :root {
    --ae-bg: #0a0e15;
    --ae-surface: #111923;
    --ae-elevated: #192536;
    --ae-ink: #f2f5f7;
    --ae-muted: #aebdca;
    --ae-line: #344355;
    --ae-accent: #9bc8ff;
    --ae-accent-ink: #102032;
    --ae-drawing: #101a2a;
    --ae-trace: #c3dcf3;
    --ae-metal: #789ab8;
    --ae-core: #e9bb7d;
    --ae-font-display: "Inter", "Microsoft YaHei", system-ui, sans-serif;
    --ae-font-body: "Inter", "PingFang SC", "Microsoft YaHei", sans-serif;
    --ae-font-mono: "IBM Plex Mono", Consolas, "Microsoft YaHei", monospace;
    --ae-gutter: clamp(16px, 4.3vw, 74px);
    --ae-gap: clamp(16px, 2.2vw, 36px);
    --ae-radius: 4px;
    --ae-ease: cubic-bezier(0.22, 1, 0.36, 1);
    --ae-flip-duration: 460ms;
  }
  html[data-theme="light"] {
    --ae-bg: #f0f2f2; --ae-surface: #fafbf9; --ae-elevated: #e4e9ed; --ae-ink: #162530;
    --ae-muted: #465765; --ae-line: #adbac5; --ae-accent: #214e87; --ae-accent-ink: #ffffff;
  }
  ${AETHER_PALETTE_ORDER.map((id) => {
    const p = AETHER_MATERIALS[id];
    return `html[data-palette="${id}"] { --ae-accent: ${p.accent}; --ae-drawing: ${p.drawing};
      --ae-metal: ${p.metalInk}; --ae-core: ${p.core}; --ae-trace: ${p.trace}; }
      html[data-palette="${id}"][data-theme="light"] { --ae-accent: ${p.lightAccent}; }`;
  }).join('\n')}
}`;
