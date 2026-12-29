import { piece, choice, toggle } from '../../work-manifest.js';

export const studioMetricStripManifest = piece({
  source: 'glassmorphic-studio-menu', slug: 'studio-metric-strip', name: '工作室概览',
  role: 'workspace_summary', category: 'primitives',
  description: '对比活跃项目、未读消息与工时的分时趋势',
  controls: [
    choice('days', '统计窗口', '7', ['7', '14']),
    toggle('showLine', '迷你曲线', true),
    toggle('compact', '紧凑模式', false),
  ],
});
