import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';
import { RESEND_LAYOUTS, RESEND_PALETTE_ORDER, RESEND_TOKENS_REQUIRED } from './resend-theme.js';

export { RESEND_TOKENS_REQUIRED };

export const resendDevConsoleManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/resend-dev-console', slug: 'resend-dev-console', name: 'Resend 邮件开发者控制台', version: '3.6.0',
  category: 'shell-patterns', spatialTier: '2D', entryFile: 'index.tsx',
  description: '从 OLED 黑色界面顶部投下一束柔光，以翡翠色标记已接受的请求和完成的投递。',
  dependencies: ['react'],
  registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel'],
  tokensRequired: ['--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono'],
  controls: [
    { key: 'theme', label: 'Theme', type: 'select', options: ['light', 'dark'], defaultValue: 'dark' },
    { key: 'palette', label: 'Palette', type: 'select', options: [...RESEND_PALETTE_ORDER], defaultValue: 'oled-emerald' },
    { key: 'layout', label: 'Layout', type: 'select', options: [...RESEND_LAYOUTS], defaultValue: 'console' },
  ],
  physicsPresets: {
    snappy: { theme: 'dark', palette: 'oled-emerald', layout: 'console' },
    'heavy-glass': { theme: 'dark', palette: 'cobalt-relay', layout: 'preview' },
    silk: { theme: 'light', palette: 'porcelain-mail', layout: 'compact' },
  },
  degradation: { reducedMotion: '静态切换布局、指标与控件状态。', lowGpu: '使用静态材质与读数。' },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'V-01', 'V-02', 'V-03'], defaultEuRole: 'application',
  shellMeta: {
    selfContained: true, styleId: 'kaiwu-resend-styles', styleFilename: 'resend.css', layered: true, htmlLang: 'en',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'oled-emerald', 'data-layout': 'console' },
  },
});
