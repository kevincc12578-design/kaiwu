import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';
import { NOGOOD_LAYOUTS, NOGOOD_PALETTES } from './nogood-theme.js';

export const NOGOOD_TOKENS_REQUIRED = [
  '--ng-bg', '--ng-panel', '--ng-raised', '--ng-ink',
  '--ng-muted', '--ng-line', '--ng-accent', '--ng-accent-ink',
  '--ng-shop', '--ng-shop-ink', '--ng-paper', '--ng-font-body',
  '--ng-font-display', '--ng-font-mono', '--ng-body-size', '--ng-hero-size',
  '--ng-rule', '--ng-gutter', '--ng-ease', '--ng-tempo',
] as const;

export const nogoodBrutalSiteManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/nogood-brutal-site', slug: 'nogood-brutal-site', name: 'NoGood · 阿姆斯特丹独立插画商店', version: '3.6.0',
  category: 'shell-patterns', spatialTier: '2D', entryFile: 'index.tsx',
  description: '浏览独立插画、切换电台频道、筛选工作室日志并将限量印本加入购物车。',
  dependencies: ['react'], registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel'],
  tokensRequired: ['--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono'],
  controls: [
    { key: 'theme', label: '明暗模式', type: 'select', options: ['light', 'dark'], defaultValue: 'light' },
    { key: 'palette', label: '色板', type: 'select', options: Object.keys(NOGOOD_PALETTES), defaultValue: 'acid-signal' },
    { key: 'layout', label: '布局', type: 'select', options: Object.keys(NOGOOD_LAYOUTS), defaultValue: 'bento' },
  ],
  physicsPresets: {
    'snappy': { theme: 'light', palette: 'acid-signal', layout: 'bento' },
    'heavy-glass': { theme: 'light', palette: 'risograph-paper', layout: 'manifesto' },
    'silk': { theme: 'dark', palette: 'obsidian-acid', layout: 'compact' },
  },
  degradation: {
    reducedMotion: '定格发行新闻条，立即更新购物袋和版式。',
    lowGpu: '采用静态读数与即时布局切换，保留键盘操作和焦点归还。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'WB-01', 'WB-02', 'V-01', 'V-02', 'V-03'],
  defaultEuRole: 'document',
  shellMeta: {
    selfContained: true, layered: true, htmlLang: 'en', styleId: 'kaiwu-nogood-styles', styleFilename: 'nogood.css',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'light', 'data-palette': 'acid-signal', 'data-layout': 'bento' },
  },
});
