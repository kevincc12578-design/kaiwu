import { piece, choice, toggle } from '../../work-manifest.js';

export const studioProjectGridManifest = piece({
  source: 'glassmorphic-studio-menu', slug: 'studio-project-grid', name: '项目画廊',
  role: 'project_browser', category: 'shell-patterns',
  description: '从原作项目封面浏览进度、筛选项目并切换列表',
  controls: [
    choice('view', '展示方式', '网格', ['网格', '列表']),
    toggle('showProgress', '显示进度', true),
    choice('columns', '列数', '2', ['2', '3']),
  ],
});
