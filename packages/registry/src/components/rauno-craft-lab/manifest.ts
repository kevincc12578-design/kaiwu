import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';
import { RAUNO_LAYOUTS, RAUNO_PALETTES } from './rauno-theme.js';

export const RAUNO_TOKENS_REQUIRED = [
  '--rn-bg', '--rn-panel', '--rn-raised', '--rn-line',
  '--rn-ink', '--rn-muted', '--rn-accent', '--rn-accent-ink',
  '--rn-signal', '--rn-trace', '--rn-grid', '--rn-font-body',
  '--rn-font-mono', '--rn-gap', '--rn-gutter', '--rn-radius',
  '--rn-measure', '--rn-ease', '--rn-tempo', '--rn-slow-scale',
] as const;

export const raunoCraftLabManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/rauno-craft-lab', slug: 'rauno-craft-lab', name: 'Rauno 微交互原型实验台', version: '3.6.0',
  category: 'shell-patterns', spatialTier: '2D', entryFile: 'index.tsx',
  description: '在八扇区径向菜单、降挡时间尺和跨卡聚光阵列中比较输入精度与动效速度。',
  dependencies: ['react'], registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel'],
  tokensRequired: ['--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono'],
  controls: [
    { key: 'theme', label: '明暗模式', type: 'select', options: ['dark', 'light'], defaultValue: 'dark' },
    { key: 'palette', label: '色板', type: 'select', options: Object.keys(RAUNO_PALETTES), defaultValue: 'amber-craft' },
    { key: 'layout', label: '舞台布局', type: 'select', options: Object.keys(RAUNO_LAYOUTS), defaultValue: 'lab' },
  ],
  physicsPresets: {
    snappy: { theme: 'dark', palette: 'amber-craft', layout: 'lab' },
    'heavy-glass': { theme: 'dark', palette: 'emerald-lab', layout: 'spotlight' },
    silk: { theme: 'light', palette: 'drafting-paper', layout: 'compact' },
  },
  degradation: {
    reducedMotion: '立即切换布局和读数，保留所有鼠标和键盘操作。',
    lowGpu: '采用静态数字与轻量面板纹理。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'V-01', 'V-02', 'V-03'], defaultEuRole: 'application',
  shellMeta: {
    selfContained: true, layered: true, htmlLang: 'en', styleId: 'kaiwu-rauno-styles', styleFilename: 'rauno.css',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'amber-craft', 'data-layout': 'lab' },
  },
});
