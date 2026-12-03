export const ATELIER_NARRATIVE = {
  workspaceTitle: '上午好，沈砚', sprintSummary: '第四季度 · 交付冲刺与经营总览',
} as const;

export const ATELIER_ROUTES = {
  overview: { label: '经营总览', euId: 'eu_L4_at_route_overview', summary: '查看季度交付、审稿安排和已确认营收。' },
  studio: { label: '项目冲刺', euId: 'eu_L4_at_route_studio', summary: '打开委任看板，按业务线筛选并推进工序。' },
  finance: { label: '营收账务', euId: 'eu_L4_at_route_finance', summary: '按季度核对收入与成本，登记账单回款。' },
  team: { label: '主创团队', euId: 'eu_L4_at_route_team', summary: '查看六位主创各自的排班负荷及所负责的委任。' },
  archive: { label: '交付资产库', euId: 'eu_L4_at_route_archive', summary: '检索项目资产、核对交付版本与制作规格。' },
  settings: { label: '工作区设置', euId: 'eu_L4_at_route_settings', summary: '管理界面偏好并导出事务所业务备份。' },
} as const;
export type AtelierRoute = keyof typeof ATELIER_ROUTES;
export const ATELIER_GROUPS = [
  { id: 'core', label: '核心业务', euId: 'eu_L3_at_core_routes', routes: ['overview', 'studio', 'finance'] },
  { id: 'assets', label: '团队与资产', euId: 'eu_L3_at_team_routes', routes: ['team', 'archive', 'settings'] },
] as const;

export const ATELIER_LINES = {
  space: { label: '空间导视', color: 'var(--at-cinnabar)' },
  digital: { label: '交互原型', color: 'var(--at-bronze)' },
  identity: { label: '品牌系统', color: 'var(--at-mist)' },
  exhibition: { label: '数字展陈', color: 'var(--at-rose)' },
} as const;
export type AtelierLine = keyof typeof ATELIER_LINES;
export const ATELIER_PHASES = [
  { label: '概念构思', weight: 38 },
  { label: '深化打样', weight: 68 },
  { label: '终审交付', weight: 100 },
] as const;

export const ATELIER_MEMBERS = [
  {
    id: 'yan', name: '沈砚', role: '创意总监', field: '建筑叙事与空间导视', load: 36, capacity: 40,
    portrait: { paper: '#e7c9a3', skin: '#d8a17b', hair: '#3c2b2d', cloth: '#53403b', glasses: true,
      silhouette: 'M15 37c-8-14 2-25 16-25s22 11 17 24c-2-3-3-7-4-11-7 5-14 7-23 5l-4 9Z' },
  },
  {
    id: 'su', name: '顾素', role: '展陈设计总监', field: '数字展陈与叙事动线', load: 32, capacity: 40,
    portrait: { paper: '#dec4b8', skin: '#dbab88', hair: '#453234', cloth: '#8e594d', glasses: false,
      silhouette: 'M14 46c-3-5-5-12-3-19 1-10 9-16 20-16 15 0 22 11 21 23l-3 14-4-9c1-8-1-14-4-18-4 5-12 10-23 12l-2 10Z' },
  },
  {
    id: 'qiao', name: '乔樱', role: '品牌设计主创', field: '品牌策略与视觉识别', load: 34, capacity: 40,
    portrait: { paper: '#e3d3af', skin: '#edbb96', hair: '#514033', cloth: '#677764', glasses: false,
      silhouette: 'M13 39c-5-19 4-26 15-29 16-3 24 8 22 22l-2 6-4-10c-6 0-10-3-14-9-4 8-10 12-16 13Z' },
  },
  {
    id: 'lin', name: '林徵', role: '建筑交付主创', field: '空间校核与光学集成', load: 31, capacity: 40,
    portrait: { paper: '#cfcbc7', skin: '#be8268', hair: '#292b30', cloth: '#5d6370', glasses: true,
      silhouette: 'M16 35c-5-9-1-20 5-23 5-2 11-4 15 0 7-2 12 1 13 6 2 5 0 11-1 16l-4-8c-8-4-16 2-23-2l-4 12Z' },
  },
  {
    id: 'ning', name: '许宁', role: '交互设计主创', field: '产品交互与数字原型', load: 35, capacity: 40,
    portrait: { paper: '#ded0ad', skin: '#deaa81', hair: '#3d2933', cloth: '#a06d57', glasses: false,
      silhouette: 'M14 47c-4-8-3-24 2-28 2-9 17-13 25-6 8 4 11 12 8 22l-4 9c-1-8 0-16-7-20-6 4-12 7-20 7l-1 11Z' },
  },
  {
    id: 'lu', name: '陆遥', role: '技术设计主创', field: '原型工程与交付验证', load: 34, capacity: 40,
    portrait: { paper: '#cfd0b2', skin: '#d29c76', hair: '#3a302b', cloth: '#555f4f', glasses: false,
      silhouette: 'M15 33c-3-10 4-16 11-18 5-5 16-3 20 2 3 3 5 9 2 17l-4-8-4-1c-7 1-13 1-19-1l-4 10Z' },
  },
] as const;
export type AtelierMember = (typeof ATELIER_MEMBERS)[number];

export interface AtelierProject {
  id: string;
  name: string;
  city: string;
  type: AtelierLine;
  lead: string;
  phase: number;
  due: string;
  budget: number;
  scope: string;
}

export const ATELIER_PROJECTS: readonly AtelierProject[] = [
  { id: 'kyoto', name: '京都器物品牌重塑', city: '京都', type: 'identity', lead: 'qiao', phase: 0, due: '2026-12-29', budget: 106000, scope: '器物谱系、包装应用与零售陈列' },
  { id: 'jingan', name: '静安里弄导视更新', city: '上海', type: 'space', lead: 'yan', phase: 0, due: '2026-12-30', budget: 89000, scope: '三条步行支路的公共识别系统' },
  { id: 'taipei', name: '台北书店服务触点', city: '台北', type: 'digital', lead: 'ning', phase: 0, due: '2026-12-22', budget: 76500, scope: '选书、借阅与活动签到的桌面原型' },
  { id: 'nanshan', name: '南山光学体验馆', city: '深圳', type: 'space', lead: 'lin', phase: 1, due: '2026-12-22', budget: 240000, scope: '展项寻路与光路标识系统' },
  { id: 'suzhou', name: '苏州园林数字孪生展陈', city: '苏州', type: 'exhibition', lead: 'su', phase: 1, due: '2026-12-23', budget: 302000, scope: '传统园林场景、交互台与数字图册' },
  { id: 'fukuoka', name: '福冈港湾材料档案', city: '福冈', type: 'exhibition', lead: 'su', phase: 1, due: '2026-12-24', budget: 98600, scope: '港区材料的编目与样本展柜' },
  { id: 'jingdezhen', name: '景德镇窑口数字选样', city: '景德镇', type: 'digital', lead: 'ning', phase: 1, due: '2026-12-18', budget: 128000, scope: '窑口色阶索引与交互选样流程' },
  { id: 'westlake', name: '西湖美术馆导视系统', city: '杭州', type: 'space', lead: 'yan', phase: 2, due: '2026-12-18', budget: 280000, scope: '馆内导视、入口铭牌与无障碍路径' },
  { id: 'shenzhenbay', name: '深圳湾声学展厅', city: '深圳', type: 'exhibition', lead: 'lin', phase: 2, due: '2026-12-17', budget: 205000, scope: '声场实测、展墙与听觉互动单元' },
  { id: 'tokyo', name: '东京纸品店品牌系统', city: '东京', type: 'identity', lead: 'qiao', phase: 2, due: '2026-12-21', budget: 114000, scope: '纸张标识、包装体系与店内应用' },
  { id: 'shanghai', name: '上海滨江步行导览', city: '上海', type: 'digital', lead: 'lu', phase: 2, due: '2026-12-11', budget: 192000, scope: '步行导航原型及沿江内容节点' },
  { id: 'chengdu', name: '成都设计双年展展陈', city: '成都', type: 'exhibition', lead: 'lu', phase: 2, due: '2026-12-15', budget: 132000, scope: '展览图形系统与展陈工程移交' },
];

const completedProjects = [
  { id: 'hk', name: '香港岛艺术中心灯光导览', type: 'space' },
  { id: 'ningbo', name: '宁波港口设计文献馆', type: 'exhibition' },
  { id: 'taipei-hall', name: '台北社区剧场预约产品', type: 'digital' },
  { id: 'guangzhou', name: '广州荔湾织物品牌更新', type: 'identity' },
  { id: 'qingdao', name: '青岛海岸展馆公众档案', type: 'exhibition' },
  { id: 'osaka', name: '大阪手作工场识别系统', type: 'identity' },
  { id: 'qiantang', name: '钱塘书房空间导视', type: 'space' },
] as const;

export interface AtelierInvoice {
  id: string;
  date: string;
  project: string;
  scope: string;
  revenue: number;
  cost: number;
  paidAt: string | null;
}

export const ATELIER_LEDGER: readonly AtelierInvoice[] = [
  { id: 'JY-2512-01', date: '2025-12-08', project: 'hk', scope: '导览方案签认', revenue: 64000, cost: 36900, paidAt: '2025-12-15' },
  { id: 'JY-2512-02', date: '2025-12-19', project: 'ningbo', scope: '展柜施工放样', revenue: 42000, cost: 23100, paidAt: '2025-12-26' },
  { id: 'JY-2601-03', date: '2026-01-09', project: 'hk', scope: '夜间照度复核', revenue: 88000, cost: 48600, paidAt: '2026-01-19' },
  { id: 'JY-2601-04', date: '2026-01-20', project: 'ningbo', scope: '文献馆交付验收', revenue: 39000, cost: 20800, paidAt: '2026-01-30' },
  { id: 'JY-2602-05', date: '2026-02-05', project: 'taipei-hall', scope: '观众旅程与服务蓝图', revenue: 52000, cost: 26100, paidAt: '2026-02-12' },
  { id: 'JY-2602-06', date: '2026-02-21', project: 'guangzhou', scope: '织物识别预付款', revenue: 33000, cost: 14800, paidAt: '2026-02-27' },
  { id: 'JY-2603-07', date: '2026-03-06', project: 'taipei-hall', scope: '交互原型可用性验收', revenue: 61000, cost: 30600, paidAt: '2026-03-13' },
  { id: 'JY-2603-08', date: '2026-03-24', project: 'guangzhou', scope: '主品牌识别签认', revenue: 72000, cost: 29300, paidAt: '2026-03-31' },
  { id: 'JY-2604-09', date: '2026-04-08', project: 'qingdao', scope: '海岸展馆策展签认', revenue: 78000, cost: 39400, paidAt: '2026-04-17' },
  { id: 'JY-2604-10', date: '2026-04-18', project: 'taipei-hall', scope: '前端上线验收', revenue: 28000, cost: 15500, paidAt: '2026-04-29' },
  { id: 'JY-2605-11', date: '2026-05-07', project: 'qingdao', scope: '展厅首批打样', revenue: 54000, cost: 28300, paidAt: '2026-05-15' },
  { id: 'JY-2605-12', date: '2026-05-18', project: 'guangzhou', scope: '包装系统印前验收', revenue: 60000, cost: 28700, paidAt: '2026-05-27' },
  { id: 'JY-2606-13', date: '2026-06-05', project: 'qingdao', scope: '公众档案上线', revenue: 63500, cost: 31000, paidAt: '2026-06-12' },
  { id: 'JY-2606-14', date: '2026-06-22', project: 'osaka', scope: '工场识别系统立项', revenue: 68000, cost: 30300, paidAt: '2026-06-29' },
  { id: 'JY-2607-15', date: '2026-07-07', project: 'osaka', scope: '物料设计系统签认', revenue: 94000, cost: 51300, paidAt: '2026-07-16' },
  { id: 'JY-2607-16', date: '2026-07-22', project: 'qiantang', scope: '借阅及寻路调研', revenue: 41500, cost: 19200, paidAt: '2026-07-30' },
  { id: 'JY-2608-17', date: '2026-08-13', project: 'osaka', scope: '零售识别与门店验收', revenue: 83000, cost: 45300, paidAt: '2026-08-25' },
  { id: 'JY-2608-18', date: '2026-08-24', project: 'qiantang', scope: '导视概念深化', revenue: 38500, cost: 19800, paidAt: '2026-08-31' },
  { id: 'JY-2609-19', date: '2026-09-08', project: 'qiantang', scope: '标牌落成验收', revenue: 78000, cost: 43200, paidAt: '2026-09-18' },
  { id: 'JY-2609-20', date: '2026-09-21', project: 'westlake', scope: '现场踏勘及委任启动', revenue: 32000, cost: 15100, paidAt: '2026-09-28' },
  { id: 'JY-2610-21', date: '2026-10-08', project: 'westlake', scope: '导视体系阶段签认', revenue: 148000, cost: 68200, paidAt: '2026-10-19' },
  { id: 'JY-2610-22', date: '2026-10-21', project: 'nanshan', scope: '光学展项深化样本', revenue: 112600, cost: 58800, paidAt: '2026-10-30' },
  { id: 'JY-2611-23', date: '2026-11-04', project: 'suzhou', scope: '园林场景与交互审阅', revenue: 96000, cost: 47200, paidAt: '2026-11-12' },
  { id: 'JY-2611-24', date: '2026-11-10', project: 'shenzhenbay', scope: '吸声材料验收款', revenue: 72000, cost: 40200, paidAt: '2026-11-18' },
  { id: 'JY-2611-25', date: '2026-11-19', project: 'jingdezhen', scope: '釉面色阶原型校核', revenue: 38400, cost: 19400, paidAt: null },
  { id: 'JY-2611-26', date: '2026-11-24', project: 'tokyo', scope: '货架物料与厂样签认', revenue: 64000, cost: 28300, paidAt: null },
];

export const ATELIER_REVIEWS = [
  { date: '2026-11-23', time: '09:30', minutes: 60, project: 'nanshan', name: '光路标识样板审查', venue: '深圳南山 · 展厅现场', decision: '确认偏振光展项的访客动线与标识安装高度。' },
  { date: '2026-11-23', time: '14:00', minutes: 45, project: 'suzhou', name: '园林模型材质评审', venue: '苏州 · 线上会审', decision: '核对漏窗、铺地与水面层级的材质反射参数。' },
  { date: '2026-11-24', time: '10:00', minutes: 75, project: 'westlake', name: '一级导视样牌签认', venue: '杭州西湖 · 馆务会议室', decision: '现场对照宋体字样、盲文间距和雕刻深度。' },
  { date: '2026-11-25', time: '11:00', minutes: 45, project: 'shenzhenbay', name: '混响复测与展墙验收', venue: '深圳湾 · 声学展厅', decision: '按 500 Hz 和 1 kHz 的实测记录确认展墙收口。' },
  { date: '2026-11-25', time: '15:00', minutes: 50, project: 'kyoto', name: '器物品牌叙事提案', venue: '京都 · 线上会审', decision: '确认制器谱系、门店陈列与季节包装的叙事顺序。' },
  { date: '2026-11-26', time: '10:30', minutes: 60, project: 'shanghai', name: '沿江导航原型走查', venue: '上海杨浦 · 滨江步道', decision: '对照四处沿江节点的距离标记和转向提示。' },
  { date: '2026-11-26', time: '15:00', minutes: 45, project: 'jingdezhen', name: '釉面色阶与色差复核', venue: '景德镇 · 窑口选样室', decision: '用日光与暖光两套光源对照透明釉与缎光釉。' },
  { date: '2026-11-27', time: '09:45', minutes: 60, project: 'fukuoka', name: '材料档案目录审阅', venue: '福冈博多 · 线上会审', decision: '校准港区材料编号与样柜实物标签。' },
  { date: '2026-11-27', time: '14:30', minutes: 60, project: 'chengdu', name: '主展厅试装见证', venue: '成都 · 双年展展馆', decision: '复核展陈节点、现场电源与移交编号。' },
  { date: '2026-11-28', time: '10:30', minutes: 50, project: 'tokyo', name: '纸品包装厂样终审', venue: '东京神保町 · 线上会审', decision: '签认棉纸压凹、纸带克重和首批印刷色序。' },
  { date: '2026-11-28', time: '15:00', minutes: 45, project: 'suzhou', name: '园林孪生场景走查', venue: '苏州园林 · 数字展厅', decision: '对照漏窗视角和水面行走路径完成展前核对。' },
  { date: '2026-11-30', time: '09:30', minutes: 45, project: 'westlake', name: '馆内导视动线复核', venue: '杭州西湖 · 美术馆', decision: '从无障碍入口逐点核对通道宽度和标牌阅读高度。' },
  { date: '2026-12-01', time: '13:30', minutes: 60, project: 'nanshan', name: '光学体验样板交接', venue: '深圳南山 · 光学体验馆', decision: '向现场工班移交展项编号、安装定位与图纸。' },
  { date: '2026-12-02', time: '10:00', minutes: 45, project: 'taipei', name: '借阅触点访谈', venue: '台北 · 门店一层', decision: '记录咨询、检索与归还时的主要操作路径。' },
  { date: '2026-12-03', time: '14:00', minutes: 45, project: 'jingan', name: '里弄步行节点核查', venue: '上海静安 · 街区现场', decision: '记录行人流线、檐下灯位与历史门牌边界。' },
  { date: '2026-12-04', time: '11:00', minutes: 60, project: 'shenzhenbay', name: '声学展厅完工复听', venue: '深圳湾 · 声学展厅', decision: '通过固定点位试听确认导览和隔声门的最终表现。' },
  { date: '2026-12-07', time: '10:00', minutes: 90, project: 'shanghai', name: '滨江导览客户验收', venue: '上海杨浦 · 滨江步道', decision: '按沿江节点顺序验收移动端交付包。' },
  { date: '2026-12-09', time: '15:30', minutes: 60, project: 'chengdu', name: '展陈竣工资料审阅', venue: '成都 · 组委会会议室', decision: '审核节点图、用料清单及工程质保联系表。' },
] as const;
export type AtelierReview = (typeof ATELIER_REVIEWS)[number];

export const ATELIER_ASSET_TYPES = { space: '空间导视', digital: '交互原型', material: '材质样板' } as const;
export const ATELIER_ASSETS = [
  { id: 'lake-sign', name: '西湖馆一级导视', type: 'space', project: 'westlake', format: 'SVG / PDF', version: 'R4', size: '600 × 320 mm', note: '入口、廊道和无障碍路径统一使用暖铜蚀刻，盲文与信息正文保持 18 mm 净距。', colors: ["#62362c","#aa7857","#e2bd93","#f7eddb"] },
  { id: 'light-mark', name: '南山展项光路标识', type: 'space', project: 'nanshan', format: 'SVG / DXF', version: 'R3', size: '420 × 145 mm', note: '发光标识用于偏振光交互区与暗适应廊道，线稿最小笔画 2.4 mm。', colors: ["#433634","#8a5140","#d49268","#f4d9ad"] },
  { id: 'garden-map', name: '园林数字导览原型', type: 'digital', project: 'suzhou', format: 'HTML / SVG', version: 'R5', size: '1280 × 800 px', note: '覆盖漏窗叙事、水面视角和三条自主游览路径，支持触屏与键盘寻路。', colors: ["#455d59","#7b8d76","#c1be92","#eee7cc"] },
  { id: 'walk-flow', name: '滨江步行触点原型', type: 'digital', project: 'shanghai', format: 'HTML / PDF', version: 'R3', size: '390 × 844 px', note: '包括当前位置、步行距离、障碍通道和离线导览四组主状态。', colors: ["#415e6a","#6e8a8f","#d2a77d","#f6e6d1"] },
  { id: 'kiln-samples', name: '景德镇窑口釉面色阶', type: 'material', project: 'jingdezhen', format: 'PDF / 色板', version: 'R2', size: '35 × 55 mm', note: '包含朱砂红、茶白、雨青和淡杏四枚缎光釉片，按 4000 K 与自然日光复核色差。', colors: ["#9a4e3c","#cca887","#8a9c87","#eadbc0"] },
  { id: 'paper-spec', name: '京都手作纸纤维样板', type: 'material', project: 'kyoto', format: 'PDF / 色板', version: 'R2', size: '148 × 105 mm', note: '对照楮皮纸、再生棉纸和米色染浆，供器物吊牌与包装内衬选型。', colors: ["#644943","#b2806b","#d7b39a","#f0dfbb"] },
] as const;

export const ATELIER_RANGES = [
  { id: 'half', label: '近 6 月' },
  { id: 'year', label: '近 12 月' },
  { id: 'quarters', label: '季度' },
] as const;
export type AtelierRange = (typeof ATELIER_RANGES)[number]['id'];

export const atelierUsd = (amount: number) => usd.format(amount);
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const shanghai = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
});
export const atelierToday = () => shanghai.format(new Date());
const dateAtNoon = (date: string) => new Date(date + 'T12:00:00Z');

export function atelierOffsetDay(day: string, delta: number): string {
  const date = dateAtNoon(day);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function atelierWeek(day: string): string[] {
  const monday = atelierOffsetDay(day, -(dateAtNoon(day).getUTCDay() + 6) % 7);
  return Array.from({ length: 7 }, (_, i) => atelierOffsetDay(monday, i));
}

export function atelierQuarter(day: string): string {
  return `${day.slice(0, 4)}-Q${Math.ceil(Number(day.slice(5, 7)) / 3)}`;
}

export const ATELIER_QUARTERS = [...new Set(ATELIER_LEDGER.map(({ date }) => atelierQuarter(date)))].reverse();
export const ATELIER_QUARTER = ATELIER_QUARTERS[0]!;

export function atelierProjectFor(id: string, projects: readonly AtelierProject[]) {
  return projects.find((item) => item.id === id) ?? completedProjects.find((item) => item.id === id);
}

export const atelierTotal = (rows: readonly AtelierInvoice[], key: 'revenue' | 'cost') =>
  rows.reduce((sum, row) => sum + row[key], 0);

export function atelierSeries(range: AtelierRange) {
  const monthCount = range === 'half' ? 6 : 12;
  const periods = range === 'quarters' ? ATELIER_QUARTERS.slice(0, 4).reverse() :
    Array.from({ length: monthCount }, (_, i) => {
      const lastMonth = dateAtNoon(ATELIER_LEDGER.at(-1)!.date.slice(0, 7) + '-01');
      lastMonth.setUTCMonth(lastMonth.getUTCMonth() + 1 - monthCount + i);
      return lastMonth.toISOString().slice(0, 7);
    });
  return periods.map((id) => {
    const rows = ATELIER_LEDGER.filter(({ date }) => range === 'quarters' ? atelierQuarter(date) === id : date.startsWith(id));
    const label = range === 'quarters' ? id.slice(-2) : Number(id.slice(-2)) + '月';
    return { id, label, rows, revenue: atelierTotal(rows, 'revenue'), cost: atelierTotal(rows, 'cost') };
  });
}

export interface AtelierInvite { name: string; email: string; discipline: string; date: string }
export interface AtelierRecords {
  projects: readonly AtelierProject[];
  paid: Record<string, string | null>;
  invites: readonly AtelierInvite[];
  reminders: boolean;
}
export const ATELIER_RECORDS: AtelierRecords = { projects: ATELIER_PROJECTS, paid: {}, invites: [], reminders: true };
export const ATELIER_STORAGE_KEY = 'kaiwu.atelier-os.records.v36';

export const atelierPaidDate = (row: AtelierInvoice, records: AtelierRecords) =>
  Object.hasOwn(records.paid, row.id) ? records.paid[row.id] : row.paidAt;

export function atelierIsDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const date = dateAtNoon(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isProject(value: unknown): value is AtelierProject {
  if (!value || typeof value !== 'object') return false;
  const p = value as Partial<AtelierProject>;
  return typeof p.id === 'string' && /^[a-z0-9-]{1,64}$/.test(p.id) &&
    typeof p.name === 'string' && p.name.trim().length > 0 && typeof p.city === 'string' &&
    typeof p.scope === 'string' && typeof p.type === 'string' && Object.hasOwn(ATELIER_LINES, p.type) &&
    ATELIER_MEMBERS.some(({ id }) => id === p.lead) && typeof p.phase === 'number' && Number.isInteger(p.phase) &&
    p.phase >= 0 && p.phase < ATELIER_PHASES.length && typeof p.budget === 'number' &&
    Number.isFinite(p.budget) && p.budget > 0 && atelierIsDay(p.due);
}

const legacyStorageKey = 'atelier-jiyun.workspace.v1';
function frameRecordPrefix(view: Window) {
  return view.origin === 'null' && view.parent !== view ? ATELIER_STORAGE_KEY + ':' + view.location.pathname + '\n' : null;
}

export function writeAtelierRecords(view: Window, records: AtelierRecords): void {
  const raw = JSON.stringify(records);
  try { view.localStorage.setItem(ATELIER_STORAGE_KEY, raw); return; } catch { /* Sandboxed workbench previews have an opaque origin. */ }
  const prefix = frameRecordPrefix(view);
  if (prefix && (!view.name || view.name.startsWith(prefix) || view.name.startsWith(legacyStorageKey + ':' + view.location.href + '\n'))) {
    view.name = prefix + raw;
  }
}

export function readAtelierRecords(view: Window): AtelierRecords {
  let raw: string | null = null;
  try { raw = view.localStorage.getItem(ATELIER_STORAGE_KEY) ?? view.localStorage.getItem(legacyStorageKey); } catch {
    const prefix = frameRecordPrefix(view);
    const oldPrefix = legacyStorageKey + ':' + view.location.href + '\n';
    if (prefix && view.name.startsWith(prefix)) raw = view.name.slice(prefix.length);
    else if (prefix && view.name.startsWith(oldPrefix)) raw = view.name.slice(oldPrefix.length);
  }
  if (!raw) return ATELIER_RECORDS;
  let saved: Partial<AtelierRecords> | null;
  try { saved = JSON.parse(raw); } catch { return ATELIER_RECORDS; }
  if (!saved) return ATELIER_RECORDS;
  const projects = new Map(ATELIER_PROJECTS.map((p) => [p.id, p]));
  if (Array.isArray(saved.projects)) {
    for (const project of saved.projects.filter(isProject)) projects.set(project.id, project);
  }
  const paid: AtelierRecords['paid'] = {};
  for (const row of ATELIER_LEDGER) {
    const date = saved.paid?.[row.id];
    if (date === null || atelierIsDay(date)) paid[row.id] = date;
  }
  const invites = Array.isArray(saved.invites) ? saved.invites.filter((invite) => invite &&
    typeof invite.email === 'string' && typeof invite.name === 'string' && typeof invite.discipline === 'string' &&
    atelierIsDay(invite.date)) : [];
  return { projects: [...projects.values()], paid, invites, reminders: saved.reminders !== false };
}
