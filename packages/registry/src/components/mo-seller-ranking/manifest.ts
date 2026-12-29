import { piece, range, choice, toggle } from '../../work-manifest.js';

export const moSellerRankingManifest = piece({
  source: 'mo-crm-dashboard', slug: 'mo-seller-ranking', name: '销售排行',
  role: 'seller_ranking', category: 'primitives',
  description: '按业绩或达成率排序，查看个人销售目标',
  controls: [
    choice('order', '排名依据', '业绩', ['业绩', '达成率']),
    range('limit', '展示人数', 6, 2, 6, 1, '人'),
    toggle('showAvatar', '显示头像', true),
  ],
});
