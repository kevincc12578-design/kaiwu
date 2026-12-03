export const REFRACT_STAGE_TITLE = 'Good morning, Leah';
export const REFRACT_STAGE_SUBTITLE = 'Monday, November 23 · Refract Liquid-Glass CRM';
export const REFRACT_QUOTA_SUMMARY = '$386k of $420k · $33.6k to go';

export const REFRACT_ROUTE_GROUPS = [
  {
    id: 'workspace', label: 'WORKSPACE', euId: 'eu_L3_rf_grp_workspace',
    routes: [
      { id: 'overview', label: 'Overview', icon: 'grid', euId: 'eu_L4_rf_route_overview' },
      { id: 'inbox', label: 'Inbox', icon: 'mail', euId: 'eu_L4_rf_route_inbox' },
      { id: 'calendar', label: 'Calendar', icon: 'calendar', euId: 'eu_L4_rf_route_calendar' },
      { id: 'tasks', label: 'Tasks', icon: 'check', euId: 'eu_L4_rf_route_tasks' },
    ],
  },
  {
    id: 'sales', label: 'SALES', euId: 'eu_L3_rf_grp_sales',
    routes: [
      { id: 'pipeline', label: 'Pipeline', icon: 'pipeline', euId: 'eu_L4_rf_route_pipeline' },
      { id: 'leads', label: 'Leads', icon: 'filter', euId: 'eu_L4_rf_route_leads' },
      { id: 'contacts', label: 'Contacts', icon: 'users', euId: 'eu_L4_rf_route_contacts' },
      { id: 'quotes', label: 'Quotes', icon: 'file', euId: 'eu_L4_rf_route_quotes' },
    ],
  },
  {
    id: 'insights', label: 'INSIGHTS', euId: 'eu_L3_rf_grp_insights',
    routes: [{ id: 'reports', label: 'Reports', icon: 'chart', euId: 'eu_L4_rf_route_reports' }],
  },
] as const;

export type RefractRoute = (typeof REFRACT_ROUTE_GROUPS)[number]['routes'][number]['id'];

export function isRefractRoute(value: string): value is RefractRoute {
  return REFRACT_ROUTE_GROUPS.some(({ routes }) => routes.some(({ id }) => id === value));
}

export const REFRACT_REVENUE_RANGES = [
  { id: '7D', label: '7D' },
  { id: '30D', label: '30D' },
  { id: '12M', label: '12M' },
] as const;

export type RefractRevenueRange = (typeof REFRACT_REVENUE_RANGES)[number]['id'];

export interface RefractRevenueSeries {
  readonly rows: ReadonlyArray<readonly [period: string, revenueK: number, targetK: number]>;
  readonly annualTotals?: { readonly revenueK: number; readonly targetK: number };
}

export const REFRACT_REVENUE: Readonly<Record<RefractRevenueRange, RefractRevenueSeries>> = {
  '7D': {
    rows: [
      ['Mon', 58, 55], ['Tue', 64, 59], ['Wed', 62, 61], ['Thu', 74, 65],
      ['Fri', 81, 70], ['Sat', 69, 68], ['Sun', 74, 72],
    ],
  },
  '30D': { rows: [['W1', 310, 305], ['W2', 345, 330], ['W3', 368, 355], ['W4', 397, 380]] },
  '12M': {
    rows: [
      ['Dec', 250, 254], ['Feb', 224, 240], ['Apr', 275, 268], ['Jun', 292, 286],
      ['Aug', 335, 322], ['Oct', 358, 348], ['Nov', 412, 392],
    ],
    annualTotals: { revenueK: 3620, targetK: 3550 },
  },
};

export const REFRACT_CONTACTS = [
  {
    id: 'sofia', initials: 'SB', name: 'Sofia Brandt', title: 'COO · Brightwater Co',
    subject: 'Pricing for all 38 stores', deal: 'Store analytics rollout · $86.0k', phone: '+1 (555) 874-2000',
    message: 'Please send pricing by location for the store analytics rollout so procurement can review the order for all 38 stores.',
  },
  {
    id: 'marcus', initials: 'MK', name: 'Marcus Klein', title: 'VP Ops · Nordik Retail',
    subject: 'Annual renewal & SLA upgrade', deal: 'Enterprise license · $142.0k', phone: '+1 (555) 391-8840',
    message: 'Could we review the revised SLA and the renewal term on our next call?',
  },
  {
    id: 'aria', initials: 'AL', name: 'Aria Lin', title: 'Head of IT · Crestline',
    subject: 'Security audit sign-off call', deal: 'Multi-region seat pack · $64.5k', phone: '+1 (555) 602-1190',
    message: 'The audit findings are ready. Let’s confirm who will sign off on the multi-region deployment.',
  },
] as const;

export const REFRACT_DEAL_STAGES = ['Qualified', 'Proposal', 'Negotiation'] as const;
export type RefractDealStage = (typeof REFRACT_DEAL_STAGES)[number];

export interface RefractDeal {
  readonly id: string;
  readonly name: string;
  readonly amount: number;
  readonly stage: RefractDealStage;
  readonly probability: number;
}

export const REFRACT_INITIAL_DEALS: readonly RefractDeal[] = [
  { id: 'brightwater', name: 'Brightwater Co · 38 Stores', stage: 'Proposal', amount: 86000, probability: 78 },
  { id: 'nordik', name: 'Nordik Retail · Enterprise', stage: 'Negotiation', amount: 142000, probability: 84 },
  { id: 'crestline', name: 'Crestline Group · Core', stage: 'Qualified', amount: 64500, probability: 55 },
];

export const REFRACT_CALENDAR = [
  { day: 'Mon 23', date: '2026-11-23', sessions: [['11:00', 'Discovery call', 'Brightwater Co'], ['14:00', 'Renewal review', 'Nordik Retail']] },
  { day: 'Tue 24', date: '2026-11-24', sessions: [['10:30', 'Security audit sign-off', 'Crestline Group']] },
  { day: 'Wed 25', date: '2026-11-25', sessions: [['13:00', 'Quote review', 'Brightwater Co']] },
  { day: 'Thu 26', date: '2026-11-26', sessions: [['09:30', 'Onboarding handoff', 'Crestline Group']] },
  { day: 'Fri 27', date: '2026-11-27', sessions: [['15:00', 'Q4 executive forecast', 'Sales leadership']] },
] as const;

export const REFRACT_LEADS = [
  { id: 'harbor', name: 'Harbor Logistics', opportunity: 'Warehouse rollout · 24 hubs' },
  { id: 'aster', name: 'Aster Foods', opportunity: 'Inventory analytics · 12 markets' },
  { id: 'juniper', name: 'Juniper Labs', opportunity: 'Seat expansion · product operations' },
  { id: 'tern', name: 'Tern Outfitters', opportunity: 'Retail reporting · 16 locations' },
  { id: 'meridian', name: 'Meridian Works', opportunity: 'Regional rollout · 4 teams' },
  { id: 'solace', name: 'Solace Properties', opportunity: 'Portfolio reporting · 32 sites' },
] as const;

export const REFRACT_TASKS = [
  { id: 't1', label: 'Send updated quote to Brightwater COO' },
  { id: 't2', label: 'Review Q4 pipeline velocity outliers' },
  { id: 't3', label: 'Follow up with Marcus on SLA clauses' },
  { id: 't4', label: 'Export 12M closed-won CSV for finance' },
  { id: 't5', label: 'Prepare Friday executive forecast' },
  { id: 't6', label: 'Confirm Crestline onboarding schedule' },
] as const;

const amountFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2,
});

const compactFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2,
});

export function formatRefractAmount(amount: number): string {
  return amountFormatter.format(amount);
}

export function formatRefractCompactAmount(amount: number): string {
  return compactFormatter.format(amount).replace('K', 'k');
}

export function summarizeRefractRevenue({ rows, annualTotals }: RefractRevenueSeries) {
  if (annualTotals) return annualTotals;
  return rows.reduce(({ revenueK, targetK }, [, revenue, target]) => ({
    revenueK: revenueK + revenue,
    targetK: targetK + target,
  }), { revenueK: 0, targetK: 0 });
}
