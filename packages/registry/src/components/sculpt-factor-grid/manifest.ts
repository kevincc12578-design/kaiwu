import { piece, choice, toggle } from '../../work-manifest.js';

export const sculptFactorGridManifest = piece({
  source: 'financial-strength-dashboard', slug: 'sculpt-factor-grid', name: '信用因素',
  role: 'score_factors', category: 'primitives',
  description: '查看各项记录、分数影响与参考权重',
  controls: [
    choice('columns', '列数', '3', ['2', '3']),
    toggle('showWeight', '显示权重', true),
    toggle('compact', '紧凑模式', false),
  ],
});
