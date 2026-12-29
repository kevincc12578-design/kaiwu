import { piece, range, toggle } from '../../work-manifest.js';

export const studioGlassNavManifest = piece({
  source: 'glassmorphic-studio-menu', slug: 'studio-glass-nav', name: '磨砂侧栏',
  role: 'glass_sidebar', category: 'tactile-3d',
  description: '毛玻璃双层导航，切换工作区模块、透明度和专注模式',
  controls: [
    range('blur', '背景虚化', 22, 0, 36, 2, 'px'),
    toggle('clearGlass', '清透玻璃', false),
    toggle('focusMode', '专注模式', false),
  ],
});
