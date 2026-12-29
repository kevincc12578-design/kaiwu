import { piece, choice, toggle } from '../../work-manifest.js';

export const sculptScoreGrowthManifest = piece({
  source: 'financial-strength-dashboard', slug: 'sculpt-score-growth', name: '分数走势',
  role: 'score_history', category: 'primitives',
  description: '切换季度、半年与全年，逐月查看历史读数',
  controls: [
    choice('months', '显示月份', '12', ['3', '6', '12']),
    toggle('stripe', '竖条纹', true),
    toggle('grid', '水平刻线', true),
  ],
});
