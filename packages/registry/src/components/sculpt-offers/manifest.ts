import { piece, range, choice, toggle } from '../../work-manifest.js';

export const sculptOffersManifest = piece({
  source: 'financial-strength-dashboard', slug: 'sculpt-offers', name: '方案比较',
  role: 'offer_comparison', category: 'primitives',
  description: '比较利率、期限、额度区间，排序并展开方案',
  controls: [
    choice('order', '排序方式', '默认', ['默认', '利率', '期限']),
    range('maxMonths', '期限上限', 36, 12, 36, 6, '个月'),
    toggle('compact', '紧凑模式', false),
  ],
});
