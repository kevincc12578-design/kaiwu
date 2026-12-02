import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';
import { KNOB_LAYOUTS, KNOB_PALETTES } from './knob-theme.js';

export const KNOB_TOKENS_REQUIRED = [
  '--kb-bg', '--kb-panel', '--kb-raised', '--kb-ink',
  '--kb-muted', '--kb-line', '--kb-accent', '--kb-accent-ink',
  '--kb-rust', '--kb-lcd', '--kb-key', '--kb-font-body',
  '--kb-font-serif', '--kb-font-mono', '--kb-body-size', '--kb-hero-size',
  '--kb-gap', '--kb-gutter', '--kb-ease', '--kb-tempo',
] as const;

export const knobHardwareShowcaseManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/knob-hardware-showcase', slug: 'knob-hardware-showcase', name: 'KNOB · 工业机械键盘发布站', version: '3.6.0',
  category: 'shell-patterns', spatialTier: '2D', entryFile: 'index.tsx',
  description: '在可按压键阵和双编码器上试用低轮廓键盘，筛选模块规格并选择预购配置。',
  dependencies: ['react'], registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel'],
  tokensRequired: ['--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono'],
  controls: [
    { key: 'theme', label: '明暗模式', type: 'select', options: ['dark', 'light'], defaultValue: 'dark' },
    { key: 'palette', label: '色板', type: 'select', options: Object.keys(KNOB_PALETTES), defaultValue: 'anodized-volt' },
    { key: 'layout', label: '布局', type: 'select', options: Object.keys(KNOB_LAYOUTS), defaultValue: 'showcase' },
  ],
  physicsPresets: {
    'snappy': { theme: 'dark', palette: 'anodized-volt', layout: 'showcase' },
    'heavy-glass': { theme: 'dark', palette: 'rust-graphite', layout: 'specs' },
    'silk': { theme: 'light', palette: 'brushed-silver', layout: 'compact' },
  },
  degradation: {
    reducedMotion: '静置键盘机身并直接更新旋钮刻度与液晶读数。',
    lowGpu: '采用静态读数与即时布局切换，保留键盘操作和焦点归还。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'WB-01', 'WB-02', 'V-01', 'V-02', 'V-03'],
  defaultEuRole: 'document',
  shellMeta: {
    selfContained: true, layered: true, htmlLang: 'en', styleId: 'kaiwu-knob-styles', styleFilename: 'knob.css',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'anodized-volt', 'data-layout': 'showcase' },
  },
});
