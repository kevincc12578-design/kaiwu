import { piece, range, choice } from '../../work-manifest.js';

export const moTargetBarsManifest = piece({
  source: 'mo-crm-dashboard', slug: 'mo-target-bars', name: '业绩目标',
  role: 'target_bars', category: 'primitives',
  description: '月度或周度柱图，按期查看实际值与目标差额',
  controls: [
    choice('period', '汇总周期', '月', ['月', '周']),
    range('target', '月目标', 95000, 50000, 150000, 5000, '美元'),
    range('barRadius', '柱顶圆角', 6, 0, 14, 1, 'px'),
  ],
});
