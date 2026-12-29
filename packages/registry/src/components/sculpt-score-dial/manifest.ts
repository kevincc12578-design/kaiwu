import { piece, range, toggle } from '../../work-manifest.js';

export const sculptScoreDialManifest = piece({
  source: 'financial-strength-dashboard', slug: 'sculpt-score-dial', name: '信用刻度盘',
  role: 'score_gauge', category: 'tactile-3d',
  description: '半圆刻度与分数指针，选择参考线查看差距',
  controls: [
    range('score', '当前分数', 680, 300, 850, 5, '分'),
    range('ticks', '刻度数', 68, 32, 100, 2),
    toggle('showDelta', '显示差额', true),
  ],
});
