import { piece, range, choice, toggle } from '../../work-manifest.js';

export const moRevenueTrendManifest = piece({
  source: 'mo-crm-dashboard', slug: 'mo-revenue-trend', name: '营收趋势',
  role: 'revenue_trend', category: 'primitives',
  description: '营收点线图，逐日查看累计金额与目标差额',
  controls: [
    range('goal', '目标金额', 600000, 200000, 1000000, 20000, '美元'),
    toggle('showStems', '显示竖线', true),
    choice('days', '采样点数', '42', ['14', '28', '42']),
  ],
});
