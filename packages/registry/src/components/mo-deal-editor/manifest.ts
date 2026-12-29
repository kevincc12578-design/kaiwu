import { piece, choice, toggle } from '../../work-manifest.js';

export const moDealEditorManifest = piece({
  source: 'mo-crm-dashboard', slug: 'mo-deal-editor', name: '商机表单',
  role: 'deal_form', category: 'shell-patterns',
  description: '编辑客户、金额、销售阶段，校验后回传记录',
  controls: [
    choice('currency', '金额单位', 'USD', ['USD', 'CNY', 'EUR']),
    toggle('showNotes', '备注', true),
    choice('defaultStage', '初始阶段', '意向', ['意向', '确认', '提案', '谈判', '赢单']),
  ],
});
