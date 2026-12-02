export const HAVEN_COPY = {
  stageTitle: 'Haven Spatial Operations',
  targetSummary: 'Quarterly telemetry aligned across 4 commercial streams',
} as const;

export const RAIL_GROUPS = [
  {
    id: 'core', label: 'Core operations', items: [
      { id: 'overview', label: 'Home', glyph: 'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z' },
      { id: 'search', label: 'Search', glyph: 'M16.5 10.5a6 6 0 1 1-12 0 6 6 0 0 1 12 0ZM15 15l5 5' },
      { id: 'orders', label: 'Orders', glyph: 'M6 7h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Zm3 0V5a3 3 0 0 1 6 0v2' },
    ],
  },
  {
    id: 'commerce', label: 'Commerce catalog', items: [
      { id: 'products', label: 'Products', glyph: 'm12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm0 9v9m0-9 8-4.5M12 12 4 7.5' },
      { id: 'customers', label: 'Customers', glyph: 'M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM2 20a7 7 0 0 1 14 0m.7-15a3 3 0 0 1 0 6M18 14a6 6 0 0 1 4 6' },
      { id: 'apps', label: 'Modules', glyph: 'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z' },
    ],
  },
  {
    id: 'collab', label: 'Collaboration and analysis', items: [
      { id: 'messages', label: 'Messages', glyph: 'M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.6-4A8.5 8.5 0 1 1 21 11.5ZM8 11h8m-8 3h5' },
      { id: 'calendar', label: 'Calendar', glyph: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm3-3v6m8-6v6M3 10h18' },
      { id: 'analytics', label: 'Analytics', glyph: 'M4 4v16h16M8 16v-5m5 5V7m5 9v-6' },
    ],
  },
] as const;

export type HavenRoute = (typeof RAIL_GROUPS)[number]['items'][number]['id'];

export const DOMAINS = [
  { id: 'overview', label: 'Overview' }, { id: 'sales', label: 'Sales' },
  { id: 'marketing', label: 'Marketing' }, { id: 'support', label: 'Support' },
] as const;

export type HavenDomain = (typeof DOMAINS)[number]['id'];

interface DomainMetrics {
  target: number;
  revenue: number;
  revenueGoal: number;
  revenueDelta: string;
  leads: string;
  leadsDelta: string;
  customers: string;
  pipeline: string;
  activeUsers: string;
  tickets: string;
  sales: readonly number[];
}

export const DOMAIN_METRICS: Readonly<Record<HavenDomain, DomainMetrics>> = {
  overview: {
    target: 64, revenue: 23.4, revenueGoal: 28, revenueDelta: '+12.4%', leads: '1,270', leadsDelta: '+18.2%',
    customers: '2,837', pipeline: '$1.24M', activeUsers: '311', tickets: '18', sales: [31, 34, 29, 36, 24, 27, 19],
  },
  sales: {
    target: 76, revenue: 31.8, revenueGoal: 35, revenueDelta: '+16.9%', leads: '1,540', leadsDelta: '+22.4%',
    customers: '3,012', pipeline: '$1.58M', activeUsers: '348', tickets: '14', sales: [34, 36, 39, 32, 29, 31, 25],
  },
  marketing: {
    target: 58, revenue: 19.2, revenueGoal: 24, revenueDelta: '+9.5%', leads: '2,180', leadsDelta: '+29.1%',
    customers: '2,690', pipeline: '$980k', activeUsers: '412', tickets: '21', sales: [22, 25, 29, 27, 26, 24, 18],
  },
  support: {
    target: 82, revenue: 18.6, revenueGoal: 20, revenueDelta: '+7.2%', leads: '940', leadsDelta: '+11.0%',
    customers: '2,945', pipeline: '$1.10M', activeUsers: '289', tickets: '9', sales: [20, 22, 24, 21, 19, 17, 15],
  },
};

export const TEAM = [
  { initials: 'AR', name: 'Alma Reed', role: 'Lead', color: '#8C411A' },
  { initials: 'JP', name: 'Jules Park', role: 'Operations', color: '#146354' },
  { initials: 'SC', name: 'Sarah Chen', role: 'Sales', color: '#2A509A' },
  { initials: 'MB', name: 'Milo Bell', role: 'Engineering', color: '#694998' },
] as const;

export interface Approval {
  id: string;
  account: string;
  request: string;
  amount: string;
}

export const APPROVALS: Readonly<Record<HavenDomain, readonly Approval[]>> = {
  overview: [
    { id: 'discount', account: 'Lumen Labs', request: '15% annual discount', amount: '$4,800' },
    { id: 'renewal', account: 'Northwind Co.', request: 'Multi-seat renewal', amount: '$7,200' },
    { id: 'sla', account: 'Kestrel AI', request: 'Custom SLA waiver', amount: '$3,450' },
  ],
  sales: [
    { id: 'expansion', account: 'Northwind Co.', request: '40-seat expansion', amount: '$9,600' },
    { id: 'invoice', account: 'Halcyon Systems', request: 'Quarterly billing', amount: '$2,250' },
    { id: 'upgrade', account: 'Vesper Retail', request: 'Pilot plan upgrade', amount: '$1,800' },
  ],
  marketing: [
    { id: 'launch', account: 'Haven Growth', request: 'Launch campaign spend', amount: '$5,200' },
    { id: 'partner', account: 'Kestrel AI', request: 'Partner webinar budget', amount: '$2,800' },
    { id: 'creative', account: 'Lumen Labs', request: 'Case study production', amount: '$1,450' },
  ],
  support: [
    { id: 'credit', account: 'Halcyon Systems', request: 'Priority support credit', amount: '$1,250' },
    { id: 'migration', account: 'Vesper Retail', request: 'Migration hours', amount: '$980' },
    { id: 'training', account: 'Lumen Labs', request: 'Operations training', amount: '$820' },
  ],
};

export const REVENUE_RANGES = [
  { id: 'today', label: 'Today', multiplier: 1, comparison: 'vs yesterday', values: [25, 32, 29, 46, 41, 65, 58, 83, 76] },
  { id: 'week', label: 'Week', multiplier: 7, comparison: 'vs last week', values: [31, 40, 36, 57, 48, 62, 79, 75, 91] },
  { id: 'month', label: 'Month', multiplier: 28, comparison: 'vs last month', values: [22, 38, 33, 60, 57, 72, 66, 87, 96] },
] as const;

export const SALES_RANGES = [
  { id: 'week', label: 'Week', multipliers: [1, 1, 1, 1, 1, 1, 1] },
  { id: 'month', label: 'Month', multipliers: [2.9, 3.7, 4, 4.4, 3.5, 4.2, 3.3] },
  { id: 'year', label: 'Year', multipliers: [38, 52, 54, 47, 51, 56, 45] },
] as const;

export const KPI_METRICS = [
  { id: 'customers', label: 'Customers', trend: '+4.2%', values: [12, 16, 15, 21, 22, 28, 26, 33] },
  { id: 'pipeline', label: 'Pipeline', trend: '+9.6%', values: [11, 18, 15, 25, 24, 31, 34, 42] },
  { id: 'activeUsers', label: 'Active users', trend: '+2.8%', values: [12, 15, 19, 14, 24, 24, 33, 32] },
  { id: 'tickets', label: 'Open tickets', trend: '−6.4%', values: [33, 29, 32, 22, 24, 20, 19, 14] },
] as const;

export const ORDER_STATUSES = ['Processing', 'Paid', 'Refunded'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDERS = [
  { id: 'ORD-9428', name: 'Northwind Co.', plan: 'Enterprise · 120 seats', amount: '$14,400', status: 'Paid', owner: 'Sarah Chen' },
  { id: 'ORD-9427', name: 'Lumen Labs', plan: 'Growth · 45 seats', amount: '$5,400', status: 'Processing', owner: 'Alma Reed' },
  { id: 'ORD-9426', name: 'Kestrel AI', plan: 'Spatial Audio add-on', amount: '$3,450', status: 'Paid', owner: 'Jules Park' },
  { id: 'ORD-9425', name: 'Halcyon Systems', plan: 'Core Workspace · 25 seats', amount: '$2,250', status: 'Processing', owner: 'Milo Bell' },
  { id: 'ORD-9424', name: 'Vesper Retail', plan: 'Pilot bundle', amount: '$980', status: 'Refunded', owner: 'Sarah Chen' },
] as const satisfies readonly { id: string; name: string; plan: string; amount: string; status: OrderStatus; owner: string }[];

export const PRODUCTS = [
  { id: 'HVG-120', name: 'Haven Enterprise Grid', detail: 'Plans · $120 per seat', enabled: true },
  { id: 'HGT-065', name: 'Haven Growth Team', detail: 'Plans · $65 per seat', enabled: true },
  { id: 'DWA-290', name: 'Discovery Waveform AI', detail: 'Add-ons · $290 / mo', enabled: true },
  { id: 'SSO-450', name: 'Zero-Trust SSO Guard', detail: 'Add-ons · $450 / mo', enabled: true },
  { id: 'WGM-280', name: 'White-Glove Migration', detail: 'Services · $2,800 flat', enabled: false },
  { id: 'HFW-190', name: 'High-Frequency Webhook', detail: 'Services · $190 / mo', enabled: true },
] as const;

export const CUSTOMERS = [
  { id: 'northwind', name: 'Northwind Co.', tier: 'Enterprise', health: 94, arr: '$172,800', note: 'Expanded its APAC pilot by 40 seats.' },
  { id: 'lumen', name: 'Lumen Labs', tier: 'Growth', health: 86, arr: '$64,800', note: 'Annual plan discount is pending commercial review.' },
  { id: 'kestrel', name: 'Kestrel AI', tier: 'Enterprise', health: 91, arr: '$118,500', note: 'Three sales pods are using Discovery Waveform AI.' },
  { id: 'halcyon', name: 'Halcyon Systems', tier: 'At risk', health: 58, arr: '$38,400', note: 'Alma is following up on the SSO sync ticket.' },
] as const;

export const MODULES = [
  { id: 'stripe', name: 'Stripe Billing', detail: 'Invoices and payout reconciliation', enabled: true },
  { id: 'slack', name: 'Slack Alerts', detail: 'Approval and escalation routing', enabled: true },
  { id: 'linear', name: 'Linear Issues', detail: 'Support and engineering escalations', enabled: true },
  { id: 'resend', name: 'Resend SMTP', detail: 'Invoice receipts and digest delivery', enabled: true },
  { id: 'hubspot', name: 'HubSpot Sync', detail: 'Outbound attribution cohorts', enabled: false },
  { id: 'notion', name: 'Notion Runbooks', detail: 'Call notes in account wikis', enabled: true },
] as const;

export const THREADS = [
  {
    id: 'northwind-thread', name: 'Elena Vance', account: 'Northwind Co.', subject: 'Q4 forecast',
    messages: [
      { from: 'Elena Vance', time: '11:36', text: 'Sarah, the Q4 forecast in Haven matches our board sheet.' },
      { from: 'Sarah Chen', time: '11:39', text: 'I attached our Discovery Call recap for the forecast meeting.' },
    ],
  },
  {
    id: 'lumen-thread', name: 'Marcus Holt', account: 'Lumen Labs', subject: 'Annual discount',
    messages: [{ from: 'Marcus Holt', time: '11:18', text: 'Did the 15% annual discount clear on your side?' }],
  },
  {
    id: 'halcyon-thread', name: 'Devon Cruz', account: 'Halcyon Systems', subject: 'SSO sync review',
    messages: [{ from: 'Devon Cruz', time: '10:25', text: 'Can we move the SSO sync review to Thursday morning?' }],
  },
] as const;

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export interface Shift {
  id: string;
  week: number;
  day: number;
  time: string;
  title: string;
  owner: string;
}

export const SHIFTS: readonly Shift[] = [
  { id: 'pipeline-sync', week: 0, day: 0, time: '09:30', title: 'Executive Pipeline Sync', owner: 'Sarah Chen' },
  { id: 'northwind-call', week: 0, day: 0, time: '14:00', title: 'Northwind follow-up', owner: 'Alma Reed' },
  { id: 'lumen-renewal', week: 0, day: 1, time: '11:00', title: 'Lumen renewal review', owner: 'Jules Park' },
  { id: 'kestrel-wave', week: 0, day: 2, time: '15:30', title: 'Kestrel waveform review', owner: 'Milo Bell' },
  { id: 'halcyon-call', week: 0, day: 3, time: '10:00', title: 'Halcyon SSO triage', owner: 'Alma Reed' },
  { id: 'closeout', week: 0, day: 4, time: '13:30', title: 'Q4 revenue closeout', owner: 'Sarah Chen' },
];

export const ANALYTICS_RANGES = [
  { id: 'week', label: 'Week', revenue: '$164.2k', retention: '118.4%', payback: '4.2 mo', winRate: '38.6%', values: [34, 44, 40, 53, 69, 66, 87] },
  { id: 'month', label: 'Month', revenue: '$648.0k', retention: '121.8%', payback: '3.9 mo', winRate: '41.2%', values: [26, 42, 56, 51, 68, 82, 91] },
  { id: 'quarter', label: 'Quarter', revenue: '$1.94M', retention: '124.6%', payback: '3.6 mo', winRate: '43.5%', values: [20, 32, 43, 62, 65, 78, 96] },
] as const;

export const DISCOVERY_TRANSCRIPT = 'Northwind confirmed the pilot is on track. We will review seat expansion at the next forecast meeting.';
export const DISCOVERY_WAVEFORM = [58, 94, 46, 97, 86, 66, 94, 73, 50, 87, 68, 66, 83, 61, 86, 41, 18, 7, 7, 7, 7, 7, 94, 89, 89, 91, 82, 100, 58, 41, 86, 73, 70, 71, 82, 40, 68, 80, 82, 55, 87, 77, 49, 7, 7, 7, 7, 7];

// Offline Opus voice recap, with its measured waveform above.
export const DISCOVERY_AUDIO_SRC = 'data:audio/ogg;base64,' + [
  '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',
  'ecjJV8BICK95yMlXwEgIr3nIyVfASAivecjJV8BICK95yMlXwEgIr3nIyVfASAivecjJV8BICK95yMlXwEgIr3nIyVfASAivecjJ',
  'V8BICK95yMlXwEgIr3nIyVfASAivecjJV8BICK95yMlXwEgIr3nIyVfASAivecjJV8BICK95yMlXwEgIr3nIyVfASAivecjJV8BI',
  'CK95yMlXwEgIr3nIyVfASAivecjJV8BICK95yMlXwEgIr3nIyVfASAivecjJV8BICK95yMlXwEgIr3nIyVfASIYNGPF5L4nlJN2S',
  'ulIQSIDRjcPlhAjnE2aZdajdG/UIjU69Q0hIob/i6IMIY3ih2wQBxk2LFHEhiM0aEUAtrGP27/FcFgCCP6BIrYeW7Mfo/FLyNYcF',
  'kw79wNB94bb+WQwqJBCj7Ui1+N1pwt4FvLfp+W7TSZ0OR3t+FEv3wUu35Q9+VbxASLW3y5mOY464ycCPXJ8ma95sZygmWI7p54BI',
  'tMuX063ISNit7jIVqG/Z3B6uahEYSLHWmY/KzM5INNugY22G3psDfW0lsguRzXQLIrzoSKj2gghsO5pxGDnbYVDE6xDnIILi42z9',
  '4uBIpTJ+BSKxBp1xbdDaqUbKj+8meS4Fiq/nSKbUww/8ytCCU3q/T0BsBOUbYVLON92P/8vFqEiunfADbRcIATy7kSib87WP3ego',
  'IPhIrzGuQ/zUUk2dr65ES3Sm30eyYEi3N5ibLBdlvSkm1XZVSchjRaIDsEiwB72faK7Bxib/2q1UgGKWphY1A90W4Eiq7rDm+xhs',
  'FSJ8+o8p2sSvPFmmu6BIp5XLE1PYn0QnoTBea0YrTsQEOhIPSKbPCrmQX3jtAGICcHiIJ+CUXvBNrWBIrzWr3RMvCgsExs4DKlEE',
  'STmj606VSLk15w+W6Y1JGfMX8oTwhgXZLyMiIY+2gEi1IYp/lTP3GBQun+sEJzrjXrblQxqASLTS0raq96s52aHfwCV/yhtVuGPm',
  'Pl0egE9nZ1MAAICpAwAAAAAALQIWUQYAAADJvF1IMhUWExYaHB4cGxgYFxobGRcZGBoYFhcTEhMVGRoSExYREhQXGhgaEAsNEhQV',
  'FBMUHBsYSLFKvluwb2fWyXM6Z0QdYQb/ComPSKgijz1x6enGqorZB8e1jLmmq+DW7kiu7mOvU30BsRhCATMAaX92j4BIs/tLbm9/',
  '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',
].join('');
