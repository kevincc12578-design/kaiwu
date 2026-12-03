import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { clamp } from '../../shared/hooks.js';

export const KEVIN_CHAPTERS = [
  { id: 'forge', label: '个人简介' }, { id: 'reports', label: '项目实践' },
  { id: 'career', label: '教育与经历' }, { id: 'sandbox', label: '工程沙盒' },
  { id: 'contact', label: '联系方式' },
  { id: 'instruments', label: '专业能力' },
] as const;

export function resolveKevinNarrative(content?: SemanticContentPayload) {
  function read(key: string, fallback: string) {
    const value = content?.narrativeAtoms[key];
    return typeof value === 'string' ? value : fallback;
  }
  return {
    title: read('kf.narrative.hero_title', 'Kevin Wang\nEngineering Meets AI'),
    summary: read('kf.narrative.mission_summary', '王凯诚 · 聚焦制造现场的成形仿真自动化、结构设计与 AI 应用落地。'),
  };
}

export const KEVIN_SECTORS = {
  all: '全部', simulation: '仿真自动化', 'site-fde': '业务系统交付', structure: '结构设计', agents: 'AI 工作流',
} as const;
export type KevinSector = keyof typeof KEVIN_SECTORS;

export const KEVIN_PROJECTS = [
  { id: 'op-01', sector: 'simulation', title: '圆抱箍自动出图与 AutoForm R13 自动仿真', result: '148 款改型件 · 11 处起皱风险',
    detail: '非标规格变化使重复出图与仿真前处理耗时过高。以参数生成 2D 工程图及 3D 模型，串联 STEP 导入、工序配置、回弹求解和保存重开复核。连续三次运行平均 4.7 分钟，在批量校核中提前定位 11 处法兰起皱风险。',
    process: '参数化 CAD → STEP → AutoForm R13 → 结果复核' },
  { id: 'op-02', sector: 'site-fde', title: '模具全生命周期管理系统', result: '58 项功能需求 · 24 个验收场景',
    detail: '针对台账分散、返修与领用状态不同步的问题，将型号、设计版本和实物编号分层建档。用现场流转记录验证防重复扣库和超量退料逻辑，试运行阶段寻模与异常停机耗时下降 84%。',
    process: '三层建档 → 领用维修 → 库存防呆 → 现场交接' },
  { id: 'op-03', sector: 'structure', title: '六向电动记忆座椅开关结构设计', result: '±0.08 mm 配合公差 · 10 万次耐久验证',
    detail: '在上海毅赫使用 CATIA 完成壳体、按键、接插件、滑块与钣金的整机建模及工程图。通过干涉、拔模分析及多轮 3D 打印样件调整卡扣和滑块间隙，同步维护 BOM、DFMEA 与 DVP。',
    process: 'CATIA 整机建模 → 干涉与拔模 → 样件调优 → DVP' },
  { id: 'op-04', sector: 'simulation', title: 'Soltigua 八角管抱箍成形与回弹分析', result: '批次成形不良率 6.8% → 0.4%',
    detail: '在江苏国强建立多工序 AutoForm 模型，定位高强钢抱箍开口收缩的敏感区域。分析底边、侧边以及法兰角回弹，为后序整形、现场修模与回弹补偿提供定量依据。',
    process: '成形建模 → 开口收缩定位 → 法兰回弹 → 补偿整形' },
  { id: 'op-05', sector: 'agents', title: '制造现场 AI 原型开发与交付工作流', result: '半天至一天形成可运行原型',
    detail: '针对个性化表单、台账校验和工艺辅助需求，结合 Codex 与多智能体协作拆解任务。从规格确认到自动化核验与现场演示，缩短工程团队的方案确认周期。',
    process: '需求确认 → 模块开发 → 自动核验 → 现场交接' },
] as const;

export const KEVIN_METRICS = [
  { euId: 'eu_L4_kf_time', value: '4.7 min', label: '三次求解平均时长' },
  { euId: 'eu_L4_kf_requirements', value: '58+', label: '模具需求及验收项' },
  { euId: 'eu_L4_kf_reduction', value: '84%', label: '寻模与停机耗时降幅' },
  { euId: 'eu_L4_kf_batch', value: '148', label: '批量校核改型件数' },
] as const;

export const KEVIN_CAREER = [
  { period: '2019.09–2025.06', name: '华中科技大学', role: '本科 · 材料成型及控制工程',
    detail: 'Huazhong University of Science and Technology。材料成型及控制工程专业，CET-4。' },
  { period: '2026.06–2026.08', name: '上海毅赫汽车科技', role: '机械工程师（结构）',
    detail: '负责六向电动调节及位置记忆座椅开关的整机结构设计，完成 CATIA 壳体、按键、接插件、滑块与钣金建模和工程图，维护 BOM、DFMEA、DVP 并用打印样件复核卡扣间隙。' },
  { period: '2026.08–至今', name: '江苏国强', role: '管培生 · 成形仿真技术',
    detail: '负责 Soltigua 八角管抱箍的 AutoForm 成形与回弹仿真，识别开口收缩风险，分析底边、侧边成形规律，论证立边与法兰的后序整形方案。' },
  { period: '职业方向', name: 'Forward Deployed Engineer', role: 'AI 工业解决方案工程师',
    detail: '将结构设计、成形工艺与 AI 开发带到制造现场，围绕业务规则、原型验证和操作交接完成交付。' },
] as const;

export const KEVIN_PRINCIPLES = [
  ['工艺与业务优先', '先理清现场工艺、数据结构与约束条件，用仿真和实测结果支撑判断。'],
  ['流程自动化', '将重复建模、数据导入、参数配置与结果复核脚本化，提高批量处理效率。'],
  ['现场验证闭环', '在一线识别实际作业边界，将隐性经验整理为状态规则与验收用例。'],
  ['敏捷原型交付', '将需求拆分为可核验模块，用 AI 编码工具缩短原型搭建与现场迭代周期。'],
] as const;

export const KEVIN_SKILLS = [
  { id: 'physical', label: '结构与成形仿真', tools: ['CATIA', 'AutoForm R13', 'Simufact.Forming', 'SolidWorks', 'UG/NX', 'AutoCAD'] },
  { id: 'agentic', label: 'AI 开发与自动化', tools: ['Codex', '多智能体协作', 'HTML / CSS / JS', 'WebGL'] },
  { id: 'field', label: '现场交付能力', tools: ['现场工艺分析', '业务状态与防呆校验', 'BOM / DFMEA / DFM', 'DVP 与现场交付'] },
] as const;
export const KEVIN_CONTACTS = {
  '邮箱': 'kevincc12578@gmail.com', GitHub: 'github.com/kevincc12578-design', '电话': '183-3865-9172',
} as const;

export function kevinResume(format: 'md' | 'json', summary: string) {
  const profile = { name: '王凯诚 · Kevin Wang', role: 'FDE / AI 工业解决方案工程师', summary,
    career: KEVIN_CAREER, projects: KEVIN_PROJECTS, metrics: KEVIN_METRICS.map(({ value, label }) => ({ value, label })),
    principles: KEVIN_PRINCIPLES, skills: KEVIN_SKILLS, contacts: KEVIN_CONTACTS };
  if (format === 'json') return JSON.stringify(profile, null, 2) + '\n';
  return [
    '# ' + profile.name, profile.role, summary, '## 教育与经历',
    ...profile.career.map((e) => `### ${e.period} · ${e.name}\n\n${e.role}\n\n${e.detail}`),
    '## 项目实践', ...profile.projects.map((p) => `### ${p.title}\n\n${p.result}\n\n${p.detail}\n\n${p.process}`),
    '## 项目指标', ...profile.metrics.map((m) => `- ${m.label} · ${m.value}`),
    '## 工程原则', ...profile.principles.map(([name, detail]) => `- **${name}**  ${detail}`),
    '## 技术能力', ...profile.skills.map((s) => `- ${s.label} · ${s.tools.join('、')}`),
    '## 联系方式', ...Object.entries(profile.contacts).map(([k, v]) => `- ${k} · ${v}`),
  ].join('\n\n') + '\n';
}

export interface KevinFormingInput { pressure: number; strength: number; compensation: number }
export const KEVIN_PRESETS = [
  { id: 'q355', label: 'Q355B 圆抱箍', values: { pressure: 110, strength: 355, compensation: 1.6 } },
  { id: 's350', label: 'S350GD 八角箍', values: { pressure: 132, strength: 420, compensation: 2.1 } },
  { id: 'raw', label: '未补偿工况', values: { pressure: 62, strength: 460, compensation: 0 } },
] as const;

export function estimateKevinForming({ pressure, strength, compensation }: KevinFormingInput) {
  const residual = 1.25 + (strength - 235) * .0052 - (pressure - 40) * .0044 - compensation;
  const thinning = clamp(5.8 + (pressure - 40) * .068 + (strength - 235) * .006, 4.5, 24.5);
  const wrinkle = pressure < 72 ? '高' : pressure < 92 ? '中' : '低';
  let verdict = 'PASS · 公差内';
  if (thinning > 18) verdict = '开裂风险 · 降压边力';
  else if (pressure < 72) verdict = '起皱风险 · 增压边力';
  else if (Math.abs(residual) > .65) verdict = '角度超差 · 需后序整形';
  return { residual, thinning, wrinkle, verdict };
}

export const KEVIN_MOLD_ACTIONS = {
  checkout: '领用出库', 'dup-deduct': '测试重复扣库', 'over-return': '测试超量退料', checkin: '合规归还入库',
} as const;
export type KevinMoldAction = keyof typeof KEVIN_MOLD_ACTIONS;
interface AuditLine { sequence: number; status: 'READY' | 'PASS' | 'BLOCK'; text: string }
interface MoldLedger { locked: boolean; shots: number; issued: number; audit: string; log: AuditLine[] }

export const INITIAL_KEVIN_LEDGER: MoldLedger = {
  locked: false, shots: 42800, issued: 0, audit: 'ready',
  log: [{ sequence: 0, status: 'READY', text: '#M-0417 在库，等待领用。' }],
};

export function updateKevinLedger(ledger: MoldLedger, action: KevinMoldAction): MoldLedger {
  let { locked, shots, issued } = ledger;
  let status: AuditLine['status'] = 'BLOCK';
  let audit: string = action;
  let text: string;
  switch (action) {
    case 'checkout':
      if (locked) { audit = 'duplicate'; text = '实物已锁定至机台 B-04，拦截重复出库。'; }
      else { locked = true; issued = 2; status = 'PASS'; text = '锁定至机台 B-04，实领导向备件 2 件。'; }
      break;
    case 'dup-deduct':
      text = locked ? '出库单已锁定，拒绝二次扣减库存。' : '首笔出库锁定并实领 2 件，拦截第二笔并发扣库。';
      locked = true; issued = 2; audit = 'duplicate';
      break;
    case 'over-return':
      text = `申请退料 5 件，超过实领 ${issued} 件，退料驳回。`;
      break;
    case 'checkin':
      if (!locked) text = '实物已在库，驳回重复归还。';
      else { locked = false; issued = 0; shots += 620; status = 'PASS'; text = '解除锁定并核销 2 件备件，本次新增 620 冲次。'; }
      break;
  }
  const entry = { sequence: ledger.log[0]!.sequence + 1, status, text };
  return { locked, shots, issued, audit, log: [entry, ...ledger.log] };
}
