import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';
import { NOTHING_LAYOUTS, NOTHING_PALETTES } from './nothing-theme.js';

export const NOTHING_TOKENS_REQUIRED = [
  '--nd-bg', '--nd-panel', '--nd-raised', '--nd-line',
  '--nd-ink', '--nd-muted', '--nd-accent', '--nd-accent-ink',
  '--nd-signal', '--nd-trace', '--nd-grid', '--nd-shadow',
  '--nd-font-body', '--nd-font-mono', '--nd-gap', '--nd-gutter',
  '--nd-radius', '--nd-measure', '--nd-ease', '--nd-tempo',
] as const;

export const nothingDotHudManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/nothing-dot-hud', slug: 'nothing-dot-hud', name: 'Nothing OS 点阵遥测 HUD', version: '3.6.0',
  category: 'shell-patterns', spatialTier: '2D', entryFile: 'index.tsx',
  description: '从四区灯环、计算负载、音频和活动读数诊断三组硬件配置。',
  dependencies: ['react'], registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel'],
  tokensRequired: ['--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono'],
  controls: [
    { key: 'theme', label: '明暗模式', type: 'select', options: ['dark', 'light'], defaultValue: 'dark' },
    { key: 'palette', label: '色板', type: 'select', options: Object.keys(NOTHING_PALETTES), defaultValue: 'nothing-red' },
    { key: 'layout', label: '舞台布局', type: 'select', options: Object.keys(NOTHING_LAYOUTS), defaultValue: 'matrix' },
  ],
  physicsPresets: {
    snappy: { theme: 'dark', palette: 'nothing-red', layout: 'matrix' },
    'heavy-glass': { theme: 'dark', palette: 'mono-phosphor', layout: 'telemetry' },
    silk: { theme: 'light', palette: 'eink-slate', layout: 'compact' },
  },
  degradation: {
    reducedMotion: '立即切换布局和读数，保留所有鼠标和键盘操作。',
    lowGpu: '采用静态数字与轻量面板纹理。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'V-01', 'V-02', 'V-03'], defaultEuRole: 'application',
  shellMeta: {
    selfContained: true, layered: true, htmlLang: 'en', styleId: 'kaiwu-nothing-styles', styleFilename: 'nothing.css',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'nothing-red', 'data-layout': 'matrix' },
  },
});
