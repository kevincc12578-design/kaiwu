import { piece, toggle } from '../../work-manifest.js';

export const studioActivityFeedManifest = piece({
  source: 'glassmorphic-studio-menu', slug: 'studio-activity-feed', name: '协作动态',
  role: 'activity_stream', category: 'primitives',
  description: '成员头像与事件摘要，筛选未读并标记已读',
  controls: [
    toggle('unreadOnly', '仅显示未读', false),
    toggle('showTime', '时间', true),
    toggle('compact', '紧凑模式', false),
  ],
});
