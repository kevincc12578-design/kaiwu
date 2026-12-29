import { piece, choice, toggle } from '../../work-manifest.js';

export const moMetricGridManifest = piece({
  source: 'mo-crm-dashboard', slug: 'mo-metric-grid', name: '销售指标',
  role: 'sales_metrics', category: 'primitives',
  description: '商机金额、赢单率、销售周期与客户数，可切换趋势详情',
  controls: [
    choice('columns', '列数', '2', ['1', '2', '4']),
    toggle('showSpark', '微型图表', true),
    toggle('compact', '紧凑模式', false),
  ],
});
