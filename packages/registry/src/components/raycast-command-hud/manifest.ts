import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';
import { RAYCAST_LAYOUTS, RAYCAST_PALETTES } from './raycast-theme.js';

export const RAYCAST_TOKENS_REQUIRED = [
  '--ry-bg', '--ry-panel', '--ry-raised', '--ry-line',
  '--ry-ink', '--ry-muted', '--ry-accent', '--ry-accent-ink',
  '--ry-signal', '--ry-trace', '--ry-grid', '--ry-shadow',
  '--ry-font-body', '--ry-font-mono', '--ry-gap', '--ry-gutter',
  '--ry-radius', '--ry-measure', '--ry-ease', '--ry-tempo',
] as const;

export const raycastCommandHudManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/raycast-command-hud', slug: 'raycast-command-hud', name: 'Raycast 命令面板与键阵 HUD', version: '3.6.0',
  category: 'shell-patterns', spatialTier: '2D', entryFile: 'index.tsx',
  description: '检索剪贴记录、预览代码色值、编排背光和弦，并按扩展分类导出快捷键。',
  dependencies: ['react'], registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel'],
  tokensRequired: ['--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono'],
  controls: [
    { key: 'theme', label: '明暗模式', type: 'select', options: ['dark', 'light'], defaultValue: 'dark' },
    { key: 'palette', label: '色板', type: 'select', options: Object.keys(RAYCAST_PALETTES), defaultValue: 'flame-obsidian' },
    { key: 'layout', label: '舞台布局', type: 'select', options: Object.keys(RAYCAST_LAYOUTS), defaultValue: 'command' },
  ],
  physicsPresets: {
    snappy: { theme: 'dark', palette: 'flame-obsidian', layout: 'command' },
    'heavy-glass': { theme: 'dark', palette: 'crimson-carbon', layout: 'keymatrix' },
    silk: { theme: 'light', palette: 'studio-ivory', layout: 'compact' },
  },
  degradation: {
    reducedMotion: '立即切换布局和读数，保留所有鼠标和键盘操作。',
    lowGpu: '采用静态数字与轻量面板纹理。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'V-01', 'V-02', 'V-03'], defaultEuRole: 'application',
  shellMeta: {
    selfContained: true, layered: true, htmlLang: 'en', styleId: 'kaiwu-raycast-styles', styleFilename: 'raycast.css',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'flame-obsidian', 'data-layout': 'command' },
  },
});
