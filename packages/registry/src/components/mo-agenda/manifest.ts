import { piece, range, toggle } from '../../work-manifest.js';

export const moAgendaManifest = piece({
  source: 'mo-crm-dashboard', slug: 'mo-agenda', name: '客户日程',
  role: 'meeting_agenda', category: 'primitives',
  description: '按时间浏览会议、参与人和待办，切换完成状态',
  controls: [
    toggle('showPeople', '参与人', true),
    range('startHour', '起始时间', 9, 8, 17, 1, '时'),
    toggle('compact', '紧凑模式', false),
  ],
});
