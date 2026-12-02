import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';
import { AURORA_LAYOUTS, SPECTRA } from './aurora-theme.js';

export const AURORA_TOKENS_REQUIRED = [
  '--df-bg', '--df-surface', '--df-raised', '--df-ink', '--df-muted', '--df-line',
  '--df-accent', '--df-accent-ink', '--df-secondary', '--df-tertiary',
  '--df-display', '--df-body', '--df-mono', '--df-serif',
  '--df-gutter', '--df-gap', '--df-measure', '--df-radius', '--df-cut', '--df-ease',
] as const;

export const definedAuroraStageManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/defined-aurora-stage',
  slug: 'defined-aurora-stage',
  name: 'Defined Aurora',
  version: '3.6.0',
  category: 'tactile-3d',
  spatialTier: 'DOM_SYNCED_3D',
  description: '单通道极光磁流体与同位矢量光场驱动的五幕前沿投资官网。',
  entryFile: 'index.tsx',
  dependencies: ['react'],
  registryDependencies: ['@kaiwu/exact-glyph-reel'],
  tokensRequired: ['--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono'],
  controls: [
    { key: 'theme', label: '科研纸面', type: 'select', options: ['dark', 'light'], defaultValue: 'dark' },
    { key: 'palette', label: '磁流体光谱', type: 'select', options: SPECTRA.map(p => p.id), defaultValue: 'magnetic-aurora' },
    { key: 'layout', label: '叙事版式', type: 'select', options: [...AURORA_LAYOUTS], defaultValue: 'editorial' },
  ],
  physicsPresets: {
    snappy: { theme: 'dark', palette: 'orchid-plasma', layout: 'matrix' },
    'heavy-glass': { theme: 'dark', palette: 'thermal-amber', layout: 'compact' },
    silk: { theme: 'dark', palette: 'magnetic-aurora', layout: 'editorial' },
  },
  degradation: {
    reducedMotion: '定格磁流体与两幅网络图版，停止动画帧并保留滚动映射。',
    lowGpu: '沿用当前光谱和缩放，立即显示预挂载的半调磁流体、神经球和双环罗盘。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'WB-01', 'WB-02',
    'S3D-01', 'S3D-02', 'S3D-03', 'S3D-04', 'V-01', 'V-02', 'V-03'],
  defaultEuRole: 'document',
  shellMeta: {
    selfContained: true, styleId: 'kaiwu-aurora-styles', styleFilename: 'aurora.css',
    layered: true, htmlLang: 'en',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'magnetic-aurora', 'data-layout': 'editorial' },
  },
});
