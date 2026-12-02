import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const SCROLLTIDE_TOKENS_REQUIRED = [
  '--st-bg', '--st-panel', '--st-ink', '--st-muted', '--st-line', '--st-accent', '--st-accent-ink',
  '--st-porcelain', '--st-paper', '--st-copper', '--st-enamel-ink', '--st-copper-ink', '--st-beam',
  '--st-font-sans', '--st-font-mono', '--st-radius', '--st-gap', '--st-perspective', '--st-ease', '--st-duration',
] as const;

export const scrolltideTactileStudioManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/scrolltide-tactile-studio',
  slug: 'scrolltide-tactile-studio',
  name: 'Scrolltide 触感交互工作室',
  version: '3.6.0',
  category: 'shell-patterns',
  spatialTier: 'CSS_3D',
  description: '以六组折叠卡片、弧面与环形展台演示透视、光束和景深，支持十八项独立物理参数与 JSX 源码导出。',
  entryFile: 'index.tsx',
  dependencies: ['react', 'lucide-react'],
  registryDependencies: ['@kaiwu/magnetic-folder-card', '@kaiwu/lifting-bookmark-deck', '@kaiwu/cylinder-3d-carousel'],
  tokensRequired: ['--kw-bg', '--kw-surface', '--kw-border', '--kw-ink', '--kw-ink-muted', '--kw-accent', '--kw-font-sans', '--kw-font-mono'],
  controls: [
    { key: 'theme', label: '明暗模式', type: 'select', options: ['dark', 'light'], defaultValue: 'dark' },
    { key: 'palette', label: '工作室色板', type: 'select', options: ['studio-slate', 'copper-forge', 'alabaster-craft'], defaultValue: 'studio-slate' },
    { key: 'layout', label: '展陈布局', type: 'select', options: ['gallery', 'focus', 'compact'], defaultValue: 'gallery' },
  ],
  physicsPresets: {
    snappy: { theme: 'dark', palette: 'studio-slate', layout: 'gallery' },
    'heavy-glass': { theme: 'dark', palette: 'copper-forge', layout: 'focus' },
    silk: { theme: 'light', palette: 'alabaster-craft', layout: 'compact' },
  },
  degradation: {
    reducedMotion: '即时呈现折页、焦点和环面最终几何，关闭过渡和布局补间。',
    lowGpu: '保留透视、深度排序和矢量卡面，关闭投影。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'WB-01', 'WB-02', 'V-01', 'V-02', 'V-03'],
  defaultEuRole: 'document',
  shellMeta: {
    selfContained: true, styleId: 'kaiwu-scrolltide-styles', styleFilename: 'scrolltide.css',
    layered: true, htmlLang: 'zh-CN',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'studio-slate', 'data-layout': 'gallery' },
  },
});
