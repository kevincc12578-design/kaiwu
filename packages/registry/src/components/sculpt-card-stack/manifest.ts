import { piece, range, toggle } from '../../work-manifest.js';

export const sculptCardStackManifest = piece({
  source: 'financial-strength-dashboard', slug: 'sculpt-card-stack', name: '层叠卡包',
  role: 'wallet_deck', category: 'tactile-3d',
  description: '珠光卡片错层展开，选卡并查看卡片详情',
  controls: [
    range('spread', '展开距离', 82, 44, 106, 2, 'px'),
    toggle('showDigits', '显示尾号', true),
    range('lift', '选中抬升', 20, 6, 32, 2, 'px'),
  ],
});
