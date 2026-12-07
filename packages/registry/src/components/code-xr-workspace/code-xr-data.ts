export const CODE_XR_NARRATIVE = {
  greetingTitle: '下午好，Code XR',
  sprintSummary: '2026年11月9日 星期一 · 7 项待办需要关注',
} as const;

export const CODE_XR_GLYPHS = {
  mark: 'm5 19 7-13m-1 13 6-15m2 2h.75',
  home: 'M3 10 12 3l9 7v10h-6v-6H9v6H3z',
  chart: 'M11 3a9 9 0 1 0 10 10H11ZM15 3v6h6a8 8 0 0 0-6-6Z',
  people: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-4M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm3-4a4 4 0 0 1 0 8',
  calendar: 'M4 5h16v15H4zM4 9h16M8 3v4m8-4v4m-8 6h2m4 0h2m-8 4h2',
  file: 'M4 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Zm12 4 6-3v10l-6-3',
  inbox: 'M21 11a8 8 0 0 1-8 8H4l1.7-3.7A8 8 0 1 1 21 11Z',
  activity: 'm13 2-9 12h7l-1 8 10-12h-7z',
  settings: 'm10 3-1 3-3 1-3 2v4l2 2 1 3 3 2 3-1 3 1 3-2 1-3 2-2V9l-3-2-3-1-1-3Zm5 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
  bell: 'M5 17h14l-2-3V9a5 5 0 0 0-10 0v5l-2 3Zm5 3a2 2 0 0 0 4 0',
  search: 'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-2 4 5 5',
  left: 'm14 6-6 6 6 6',
  right: 'm10 6 6 6-6 6',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  arrowUpRight: 'm6 18 12-12m-9 0h9v9',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  moon: 'M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z',
  plus: 'M12 5v14M5 12h14',
  close: 'm6 6 12 12M6 18 18 6',
  pin: 'M12 21s6-5.6 6-11a6 6 0 1 0-12 0c0 5.4 6 11 6 11Zm2-11a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  briefcase: 'M3 7h18v13H3zM8 7V4h8v3M3 12h18m-11 0v2h4v-2',
  coin: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v10m3-8h-5a1.5 1.5 0 0 0 0 3h4a1.5 1.5 0 0 1 0 3H9',
  server: 'M4 4h16v7H4zM4 13h16v7H4zM7 7.5h1m-1 9h1m3-9h6m-6 9h6',
  list: 'M8 5h12v15H4V9l4-4Zm0 0v4H4m4 4h8m-8 4h8',
  announce: 'M4 10h4l10-5v14l-10-5H4zM7 14l2 6h3l-2-5m10-5 2-1m-2 5 2 1',
  support: 'M4 14v-2a8 8 0 0 1 16 0v2m-16 0h4v5H6a2 2 0 0 1-2-2v-3Zm16 0h-4v5h2a2 2 0 0 0 2-2v-3Zm0 3v3h-6',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  archive: 'M4 4h16v5H4zM5 9h14v11H5zM9 13h6',
} as const;
export type CodeXrGlyph = keyof typeof CODE_XR_GLYPHS;

export const CODE_XR_ROUTES = {
  dashboard: { euId: 'eu_L4_cx_route_dashboard', label: '总览', icon: 'home', summary: '' },
  analytics: { euId: 'eu_L4_cx_route_analytics', label: '数据分析', icon: 'chart', summary: '汇总月度利润、成本与经营指标' },
  team: { euId: 'eu_L4_cx_route_team', label: '团队成员', icon: 'people', summary: '工作室成员与邀请草稿' },
  schedule: { euId: 'eu_L4_cx_route_schedule', label: '日程安排', icon: 'calendar', summary: '2026 年 11 月 9 日至 15 日' },
  media: { euId: 'eu_L4_cx_route_media', label: '媒体与文件', icon: 'file', summary: '经营报表与工作区备份' },
  inbox: { euId: 'eu_L4_cx_route_inbox', label: '收件箱', icon: 'inbox', summary: '工作室消息与交付提醒' },
  activity: { euId: 'eu_L4_cx_route_activity', label: '动态日志', icon: 'activity', summary: '最近的交付与工作区变更' },
  settings: { euId: 'eu_L4_cx_route_settings', label: '偏好设置', icon: 'settings', summary: '外观、布局与工作区数据' },
} as const satisfies Record<string, { euId: string; label: string; icon: CodeXrGlyph; summary: string }>;

export type CodeXrRouteId = keyof typeof CODE_XR_ROUTES;

export const CODE_XR_ROUTE_GROUPS = [
  { id: 'primary', euId: 'eu_L3_cx_grp_primary', label: '主导航', routes: ['dashboard', 'analytics', 'team', 'schedule'] },
  { id: 'workspace', euId: 'eu_L3_cx_grp_workspace', label: '工作区', routes: ['media', 'inbox', 'activity'] },
  { id: 'system', euId: 'eu_L3_cx_grp_system', label: '系统', routes: ['settings'] },
] as const satisfies readonly { id: string; euId: string; label: string; routes: readonly CodeXrRouteId[] }[];

export interface CodeXrPerson {
  readonly name: string;
  readonly initials: string;
  readonly role: string;
  readonly color: string;
}

export const CODE_XR_ROSTER: readonly CodeXrPerson[] = [
  { name: '林安雅', initials: '林', role: '创意总监', color: '#75404A' },
  { name: '朴俊赫', initials: '朴', role: '设计主管', color: '#385F78' },
  { name: '陆知行', initials: '陆', role: '制片人', color: '#3F6653' },
  { name: '森田空', initials: '森', role: '美术指导', color: '#66457F' },
  { name: '陈美雅', initials: '陈', role: '动效设计师', color: '#864626' },
  { name: '顾明朗', initials: '顾', role: '研发工程师', color: '#335A63' },
];

export const CODE_XR_SPRINT = {
  title: '第 24 期冲刺', progress: 68, releaseCount: 3, onlineCount: 4,
  stats: [
    { value: '12', label: '进行中项目' },
    { value: '7', label: '今日到期' },
    { value: '98%', label: '准时交付' },
  ],
  releases: ['插画资产包', '工作台正式发布', '11 月工作室官网'],
} as const;

export const CODE_XR_ORBIT = [
  { member: 0, x: 27, y: 15 },
  { member: 1, x: 69, y: 12 },
  { member: 2, x: 92, y: 47 },
  { member: 3, x: 73, y: 85 },
  { member: 4, x: 12, y: 56 },
] as const;

export const CODE_XR_WEEK = [
  { day: 9, label: '一' }, { day: 10, label: '二' }, { day: 11, label: '三' }, { day: 12, label: '四' },
  { day: 13, label: '五' }, { day: 14, label: '六' }, { day: 15, label: '日' },
] as const;

export interface CodeXrEvent {
  readonly day: number;
  readonly time: string;
  readonly title: string;
  readonly location: string;
  readonly detail: string;
}

export const CODE_XR_EVENTS: readonly CodeXrEvent[] = [
  { day: 9, time: '09:30', title: '管理层周同步会', location: '极光会议室', detail: '核对近期上线计划并确认跨组依赖。' },
  { day: 9, time: '12:45', title: '创意突破头脑风暴', location: '设计实验室', detail: '为下一期冲刺整理核心创意与视觉参考。' },
  { day: 11, time: '10:00', title: '第 24 期冲刺同步', location: '极光会议室', detail: '复盘当前已交付成果与待核验版本。' },
  { day: 12, time: '14:00', title: '设计方案评审会', location: '设计实验室', detail: '与核心团队评审最新视觉概念稿。' },
  { day: 13, time: '11:00', title: '上线发布核验会', location: '极光会议室', detail: '逐项确认交付上线检查清单。' },
  { day: 14, time: '10:30', title: '工作室开放交流时段', location: '设计实验室', detail: '项目短会与跨组沟通预约。' },
];

export const CODE_XR_RANGES = [
  { id: '3M', label: '近 3 个月', months: 3 },
  { id: '6M', label: '近 6 个月', months: 6 },
  { id: '12M', label: '近 12 个月', months: 12 },
] as const;
export type CodeXrRangeId = (typeof CODE_XR_RANGES)[number]['id'];
export interface CodeXrMonth {
  readonly label: string;
  readonly profit: number;
  readonly cost: number;
}

const MONTHS: readonly CodeXrMonth[] = [
  { label: '12', profit: 22000, cost: 13000 }, { label: '1', profit: 26000, cost: 15000 },
  { label: '2', profit: 24000, cost: 13000 }, { label: '3', profit: 29000, cost: 18000 },
  { label: '4', profit: 31000, cost: 17000 }, { label: '5', profit: 27000, cost: 14000 },
  { label: '6', profit: 28500, cost: 14200 }, { label: '7', profit: 36000, cost: 18000 },
  { label: '8', profit: 34300, cost: 16800 }, { label: '9', profit: 41000, cost: 19000 },
  { label: '10', profit: 54500, cost: 20400 }, { label: '11', profit: 42500, cost: 18300 },
];

export const CODE_XR_CHANNELS = [
  { label: '官网直销', value: 109300, color: 'var(--cx-accent)' },
  { label: '客户推荐', value: 58000, color: 'var(--cx-chart-cost)' },
  { label: '社媒获客', value: 49100, color: 'var(--cx-channel-social)' },
  { label: '合作伙伴', value: 20400, color: 'var(--cx-channel-partners)' },
] as const;

export const CODE_XR_KPIS = [
  {
    id: 'people', icon: 'people', label: '活跃成员', detail: '当前 24 人在线', delta: '↑ 12%',
    spark: 'M3 33 12 27 20 29 32 21 39 22 50 13 62 14 76 5', end: [76, 5],
  },
  {
    id: 'deals', icon: 'briefcase', label: '跟进中商机', detail: '管线总额 $4.8M', delta: '↑ 8%',
    spark: 'M3 34 10 29 17 32 27 24 38 25 48 16 58 17 73 8', end: [73, 8],
  },
  {
    id: 'revenue', icon: 'coin', label: '本月营收', detail: '上月营收 $44.7K', delta: '↓ 5%',
    spark: 'M3 8 13 19 20 16 30 25 39 21 49 28 57 26 73 34', end: [73, 34],
  },
  {
    id: 'uptime', icon: 'server', label: '系统可用性', detail: '近 30 天 · 全绿运行', delta: '↑ 0.4%',
    spark: 'M3 34 12 24 22 28 34 13 44 11 52 19 61 8 73 8', end: [73, 8],
  },
] as const;

export const CODE_XR_QUICK_ACTIONS = [
  { id: 'requests', icon: 'list', label: '审核创意请求', detail: '6 项待处理' },
  { id: 'pay', icon: 'coin', label: '团队薪资结算', detail: '薪资汇总' },
  { id: 'announce', icon: 'announce', label: '发布新公告', detail: '1 项已排期' },
  { id: 'support', icon: 'support', label: '处理支持工单', detail: '4 项未关闭' },
  { id: 'download', icon: 'download', label: '下载营收报表', detail: '' },
  { id: 'backup', icon: 'archive', label: '立即备份', detail: '导出工作区副本' },
] as const;
export type CodeXrQuickActionId = (typeof CODE_XR_QUICK_ACTIONS)[number]['id'];

export const CODE_XR_MESSAGES = [
  { id: 'assets', title: '发布资产已就绪', sender: '林安雅', detail: '最终发布文件已上传至媒体与文件。' },
  { id: 'usage', title: '11 月用量分析报告', sender: '朴俊赫', detail: '请在数据分析中对比近 3、6 或 12 个月的经营表现。' },
  { id: 'sprint', title: '第 24 期冲刺检查点', sender: '陆知行', detail: '今日有 7 项任务到期，请核对冲刺交付清单。' },
] as const;
export type CodeXrMessage = (typeof CODE_XR_MESSAGES)[number];

export const CODE_XR_NOTICES = [
  { title: '两项上线版本等待复核', detail: '今日 · 发布核验' },
  { title: '管理层周同步会', detail: '今日 09:30 · 极光会议室' },
] as const;

export const CODE_XR_ACTIVITY = [
  { title: '交付检查清单已更新', detail: '09:10 · 林安雅' },
  { title: '新增 2 项创意需求', detail: '08:54 · 森田空' },
  { title: '11 月经营报表已归档', detail: '昨天 · 顾明朗' },
] as const;

export interface CodeXrDeal {
  readonly name: string;
  readonly amount: number;
}

export function codeXrRevenueSeries(range: CodeXrRangeId, deals: readonly CodeXrDeal[]): readonly CodeXrMonth[] {
  const months = CODE_XR_RANGES.find(({ id }) => id === range)?.months ?? 6;
  const newRevenue = deals.reduce((total, { amount }) => total + amount, 0);
  return MONTHS.slice(-months).map((month) => month.label === '11'
    ? { ...month, profit: month.profit + newRevenue }
    : month);
}

const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const COMPACT_USD = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1,
});

export function formatCodeXrUsd(value: number): string {
  return USD.format(value);
}

export function formatCodeXrCompactUsd(value: number): string {
  return COMPACT_USD.format(value);
}
