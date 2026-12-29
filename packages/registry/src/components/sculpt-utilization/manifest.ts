import { piece, range, toggle } from '../../work-manifest.js';

export const sculptUtilizationManifest = piece({
  source: 'financial-strength-dashboard', slug: 'sculpt-utilization', name: '额度使用',
  role: 'credit_usage', category: 'tactile-3d',
  description: '调节使用额，联动剩余额度、卡片与比例',
  controls: [
    range('used', '已用金额', 4820, 0, 30000, 20, '美元'),
    range('limit', '总额度', 30000, 30000, 80000, 1000, '美元'),
    toggle('showCards', '卡片缩略图', true),
  ],
});
