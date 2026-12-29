import { piece, range, choice, toggle } from '../../work-manifest.js';

export const moPipelineManifest = piece({
  source: 'mo-crm-dashboard', slug: 'mo-pipeline', name: '商机漏斗',
  role: 'deal_pipeline', category: 'primitives',
  description: '销售阶段的商机数与金额，加权预测可逐项核对',
  controls: [
    choice('view', '统计口径', '金额', ['金额', '数量']),
    toggle('showForecast', '显示加权预测', true),
    range('barHeight', '条形高度', 7, 4, 14, 1, 'px'),
  ],
});
