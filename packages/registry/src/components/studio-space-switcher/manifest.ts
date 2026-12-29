import { piece, choice, toggle } from '../../work-manifest.js';

export const studioSpaceSwitcherManifest = piece({
  source: 'glassmorphic-studio-menu', slug: 'studio-space-switcher', name: '工作区切换',
  role: 'workspace_picker', category: 'shell-patterns',
  description: '按团队筛选与切换当前工作室，查看项目数量',
  controls: [
    choice('active', '默认工作区', 'Studio', ['Studio', 'Nordic Lab', 'Personal']),
    toggle('showCounts', '显示项目数', true),
    toggle('expanded', '默认展开', true),
  ],
});
