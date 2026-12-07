import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';
import { FLUXBEAM_LAYOUTS, FLUXBEAM_PALETTES } from './fluxbeam-theme.js';

export const FLUXBEAM_TOKENS_REQUIRED = [
  '--fb-bg', '--fb-panel', '--fb-raised', '--fb-ink',
  '--fb-muted', '--fb-line', '--fb-accent', '--fb-accent-ink',
  '--fb-beam', '--fb-glass', '--fb-signal', '--fb-font-body',
  '--fb-font-mono', '--fb-body-size', '--fb-title-size', '--fb-gap',
  '--fb-gutter', '--fb-radius', '--fb-ease', '--fb-tempo',
] as const;

export const fluxbeamKinetixWorkspaceManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/fluxbeam-kinetix-workspace', slug: 'fluxbeam-kinetix-workspace', name: 'FluxBeam · 暗金光路', version: '3.6.0',
  category: 'shell-patterns', spatialTier: '2D', entryFile: 'index.tsx',
  description: '在设备间收发消息与文件，观察传输光路并按会话归集站内链接。',
  dependencies: ['react'], registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel'],
  tokensRequired: ['--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono'],
  controls: [
    { key: 'theme', label: '明暗模式', type: 'select', options: ['dark', 'light'], defaultValue: 'dark' },
    { key: 'palette', label: '色板', type: 'select', options: Object.keys(FLUXBEAM_PALETTES), defaultValue: 'honey-obsidian' },
    { key: 'layout', label: '布局', type: 'select', options: Object.keys(FLUXBEAM_LAYOUTS), defaultValue: 'split' },
  ],
  physicsPresets: {
    'snappy': { theme: 'dark', palette: 'honey-obsidian', layout: 'split' },
    'heavy-glass': { theme: 'dark', palette: 'mint-graphite', layout: 'focus' },
    'silk': { theme: 'light', palette: 'warm-parchment', layout: 'compact' },
  },
  degradation: {
    reducedMotion: '定格光包并直接更新收发结果和链接数。',
    lowGpu: '采用静态读数与即时布局切换，保留键盘操作和焦点归还。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'V-01', 'V-02', 'V-03'],
  defaultEuRole: 'application',
  shellMeta: {
    selfContained: true, layered: true, htmlLang: 'zh-CN', styleId: 'kaiwu-fluxbeam-styles', styleFilename: 'fluxbeam.css',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'honey-obsidian', 'data-layout': 'split' },
  },
});
