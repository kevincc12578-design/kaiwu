import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';
import { LAYOUT_IDS, MOMENT_TOKENS, PALETTE_IDS } from './ui-moments-theme.js';

export const UI_MOMENTS_TOKENS_REQUIRED = MOMENT_TOKENS;

export const uiMomentsMatrixManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/ui-moments-matrix',
  slug: 'ui-moments-matrix',
  name: 'UI Moments · 36 Micro Interactions',
  version: '3.6.0',
  category: 'shell-patterns',
  spatialTier: '2D',
  description: '可操作的三十六枚微交互标本，按四个家族编目，支持全局慢放、源码检视与规格导出。',
  entryFile: 'index.tsx',
  dependencies: ['react'],
  registryDependencies: ['@kaiwu/kinetic-micro-pack'],
  tokensRequired: [
    '--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono',
  ],
  controls: [
    { key: 'theme', label: '明暗模式', type: 'select', options: ['dark', 'light'], defaultValue: 'dark' },
    { key: 'palette', label: '标本色板', type: 'select', options: PALETTE_IDS, defaultValue: 'oled-mono' },
    { key: 'layout', label: '标本排布', type: 'select', options: LAYOUT_IDS, defaultValue: 'matrix' },
  ],
  physicsPresets: {
    snappy: { theme: 'dark', palette: 'oled-mono', layout: 'matrix' },
    'heavy-glass': { theme: 'dark', palette: 'cobalt-craft', layout: 'spotlight' },
    silk: { theme: 'light', palette: 'alabaster-studio', layout: 'compact' },
  },
  degradation: {
    reducedMotion: '定格所有标本，停止自动巡演与布局补间，保留即时交互、规格检查与导出。',
    lowGpu: '使用平面矢量与实色，减去投影与复合滤镜。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'WB-01', 'WB-02', 'V-01', 'V-02', 'V-03'],
  defaultEuRole: 'application',
  shellMeta: {
    selfContained: true, styleId: 'kaiwu-ui-moments-styles', styleFilename: 'ui-moments.css',
    layered: true, htmlLang: 'en',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'oled-mono', 'data-layout': 'matrix' },
  },
});
