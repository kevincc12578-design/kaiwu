import { piece, range, toggle } from '../../work-manifest.js';

export const studioCommandSearchManifest = piece({
  source: 'glassmorphic-studio-menu', slug: 'studio-command-search', name: '工作室搜索',
  role: 'command_search', category: 'shell-patterns',
  description: '键盘查找项目与操作，分组浏览和选择搜索结果',
  controls: [
    range('limit', '最多显示', 6, 2, 8, 1, '项'),
    toggle('showGroups', '结果分类', true),
    toggle('includeCommands', '包含操作', true),
  ],
});
