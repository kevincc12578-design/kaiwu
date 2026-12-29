import { piece, range, toggle } from '../../work-manifest.js';

export const sculptBalanceManifest = piece({
  source: 'financial-strength-dashboard', slug: 'sculpt-balance', name: '资产负债',
  role: 'asset_split', category: 'primitives',
  description: '净资产、负债与占比标尺，切换金额显示',
  controls: [
    range('assets', '总资产', 201136, 50000, 450000, 1, '美元'),
    range('debt', '总负债', 64100, 0, 200000, 100, '美元'),
    toggle('hideAmounts', '隐藏金额', false),
  ],
});
