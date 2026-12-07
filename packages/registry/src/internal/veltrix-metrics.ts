export type VeltrixRangeId = '7D' | '30D' | '90D';
export type VeltrixPipelineViewId = 'stages' | 'channels' | 'tiers';
export type VeltrixMovementFilter = 'all' | 'growth' | 'churn';

export interface VeltrixPeriodMetrics {
  readonly mrr: number;
  readonly mrrDelta: number;
  readonly comparison: string;
  readonly signups: number;
  readonly signupGrowth: string;
  readonly conversion: number;
  readonly conversionGrowth: string;
  readonly payback: number;
  readonly paybackGrowth: string;
  readonly expansion: number;
  readonly expansionGrowth: string;
  readonly nrr: number;
  readonly retentionGain: number;
  readonly cohort: string;
  readonly pipelineTotals: readonly [number, number, number];
  readonly pipelineShares: readonly [
    readonly [number, number, number, number],
    readonly [number, number, number, number],
    readonly [number, number, number, number],
  ];
  readonly mixFactor: number;
  readonly trendShift: number;
}

export interface VeltrixPipelineViewMeta {
  readonly key: VeltrixPipelineViewId;
  readonly tabId: string;
  readonly tabLabel: string;
  readonly caption: string;
  readonly labels: readonly [string, string, string, string];
}

export interface VeltrixRevenueSeriesMeta {
  readonly key: 'enterprise' | 'midmarket' | 'growth' | 'starter';
  readonly label: string;
  readonly colorClass: string;
}

export interface VeltrixMovementItem {
  readonly id: string;
  readonly initials: string;
  readonly name: string;
  readonly action: string;
  readonly time: string;
  readonly amount: number;
}

export interface PipelineArcSegmentInput {
  readonly label?: string;
  readonly share: number;
}

export interface PipelineArcSegment {
  readonly index: number;
  readonly label: string;
  readonly share: number;
  readonly percentageText: string;
  readonly span: number;
  readonly dasharray: string;
  readonly dashoffset: string;
  readonly toneClass: string;
}

export interface RevenueMixSegment {
  readonly label: string;
  readonly colorClass: string;
  readonly amount: number;
  readonly formatted: string;
  readonly ratio: number;
}

export interface RevenueMixColumn {
  readonly label: string;
  readonly amounts: readonly [number, number, number, number];
  readonly total: number;
  readonly totalFormatted: string;
  readonly ariaLabel: string;
  readonly segments: readonly RevenueMixSegment[];
}

export interface FilteredMovementsResult {
  readonly items: readonly VeltrixMovementItem[];
  readonly count: number;
  readonly netTotal: number;
  readonly netFormatted: string;
  readonly countText: string;
  readonly isFiltered: boolean;
}

export const VELTRIX_MONTHLY_TARGET = 55_000;
export const VELTRIX_MIX_MAX_SCALE = 60_000;

export const VELTRIX_PERIODS: Readonly<Record<VeltrixRangeId, VeltrixPeriodMetrics>> = {
  '7D': {
    mrr: 47_280,
    mrrDelta: 980,
    comparison: 'last week',
    signups: 72,
    signupGrowth: '8.3%',
    conversion: 29,
    conversionGrowth: '2.1%',
    payback: 20,
    paybackGrowth: '1.6%',
    expansion: 11_600,
    expansionGrowth: '5.2%',
    nrr: 96.8,
    retentionGain: 0.8,
    cohort: 'Q1 cohort',
    pipelineTotals: [1_080_000, 990_000, 940_000],
    pipelineShares: [
      [44, 29, 18, 9],
      [31, 29, 23, 17],
      [43, 26, 19, 12],
    ],
    mixFactor: 0.93,
    trendShift: -7,
  },
  '30D': {
    mrr: 48_920,
    mrrDelta: 4_120,
    comparison: 'last month',
    signups: 284,
    signupGrowth: '11.4%',
    conversion: 31,
    conversionGrowth: '3.6%',
    payback: 19,
    paybackGrowth: '2.8%',
    expansion: 12_400,
    expansionGrowth: '8.4%',
    nrr: 97.4,
    retentionGain: 1.4,
    cohort: 'Q1 cohort',
    pipelineTotals: [1_280_000, 1_190_000, 1_130_000],
    pipelineShares: [
      [48, 26, 16, 10],
      [35, 28, 22, 15],
      [46, 27, 17, 10],
    ],
    mixFactor: 1,
    trendShift: 0,
  },
  '90D': {
    mrr: 52_860,
    mrrDelta: 7_040,
    comparison: 'last quarter',
    signups: 837,
    signupGrowth: '16.8%',
    conversion: 34,
    conversionGrowth: '4.8%',
    payback: 17,
    paybackGrowth: '3.4%',
    expansion: 13_850,
    expansionGrowth: '12.7%',
    nrr: 98.6,
    retentionGain: 2.6,
    cohort: 'Q1 cohort',
    pipelineTotals: [1_470_000, 1_370_000, 1_310_000],
    pipelineShares: [
      [41, 28, 19, 12],
      [38, 30, 20, 12],
      [49, 24, 15, 12],
    ],
    mixFactor: 1.09,
    trendShift: 8,
  },
};

export const VELTRIX_PIPELINE_VIEWS: readonly VeltrixPipelineViewMeta[] = [
  {
    key: 'stages',
    tabId: 'vx-stage-tab',
    tabLabel: 'Stages',
    caption: 'open pipeline',
    labels: ['Discovery', 'Evaluation', 'Proposal', 'Closed won'],
  },
  {
    key: 'channels',
    tabId: 'vx-channel-tab',
    tabLabel: 'Channels',
    caption: 'attributed pipeline',
    labels: ['Inbound', 'Outbound', 'Partners', 'Referrals'],
  },
  {
    key: 'tiers',
    tabId: 'vx-tier-tab',
    tabLabel: 'Tiers',
    caption: 'pipeline by tier',
    labels: ['Enterprise', 'Mid-market', 'Growth', 'Starter'],
  },
] as const;

export const VELTRIX_REVENUE_SERIES: readonly VeltrixRevenueSeriesMeta[] = [
  { key: 'enterprise', label: 'Enterprise', colorClass: 'vx-bar-enterprise' },
  { key: 'midmarket', label: 'Mid-market', colorClass: 'vx-bar-midmarket' },
  { key: 'growth', label: 'Growth', colorClass: 'vx-bar-growth' },
  { key: 'starter', label: 'Starter', colorClass: 'vx-bar-starter' },
] as const;

export const VELTRIX_BASE_MONTHS: readonly (readonly [
  string,
  readonly [number, number, number, number],
])[] = [
  ['May', [12_400, 9_400, 5_600, 2_800]],
  ['Jun', [13_100, 9_800, 5_900, 3_100]],
  ['Jul', [14_100, 10_100, 6_200, 3_300]],
  ['Aug', [14_800, 10_700, 6_300, 3_500]],
  ['Sep', [15_200, 11_500, 6_700, 3_600]],
  ['Oct', [15_800, 12_000, 7_200, 3_800]],
  ['Nov', [16_400, 12_600, 7_900, 3_900]],
  ['Dec', [17_100, 12_900, 8_100, 4_200]],
  ['Jan', [17_800, 13_300, 8_300, 4_400]],
  ['Feb', [18_600, 13_800, 8_600, 4_500]],
  ['Mar', [19_200, 14_600, 9_200, 4_800]],
  ['Apr', [20_000, 15_300, 9_600, 5_000]],
] as const;

export const VELTRIX_MOVEMENTS: readonly VeltrixMovementItem[] = [
  { id: 'mov-nl', initials: 'NL', name: 'Northstar Labs', action: 'Upgraded to Scale', time: '14m ago', amount: 4_200 },
  { id: 'mov-vc', initials: 'VC', name: 'Vanta Cloud', action: 'New Enterprise contract', time: '1h ago', amount: 6_400 },
  { id: 'mov-hr', initials: 'HR', name: 'Halcyon Retail', action: 'Downgraded to Starter', time: '2h ago', amount: -620 },
  { id: 'mov-ka', initials: 'KA', name: 'Kestrel AI', action: 'Annual renewal, Growth', time: '3h ago', amount: 2_850 },
  { id: 'mov-of', initials: 'OF', name: 'Orbital Freight', action: 'Cancelled Growth plan', time: '6h ago', amount: -1_080 },
] as const;

export const VELTRIX_SPECTRUM_BASE: readonly number[] = [
  38, 46, 51, 56, 63, 55, 44, 38, 33, 37, 30, 25, 19, 22, 26, 56, 73, 62, 74, 80, 75, 83, 78, 93,
  68, 58, 50, 55,
] as const;

export const VELTRIX_PAYBACK_HISTORY: readonly number[] = [
  82, 87, 76, 72, 73, 66, 69, 61, 64, 53, 58, 57,
] as const;

const dollarFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

export function isVeltrixRangeId(value: unknown): value is VeltrixRangeId {
  return value === '7D' || value === '30D' || value === '90D';
}

export function formatDollars(value: number): string {
  return dollarFormatter.format(value);
}

export function formatSignedDollars(value: number): string {
  return (value > 0 ? '+' : '') + formatDollars(value);
}

export function formatThousands(value: number): string {
  return '$' + (value / 1_000).toFixed(1) + 'k';
}

export function formatPipelineMillions(value: number): string {
  return '$' + (value / 1_000_000).toFixed(2) + 'M';
}

export function computeMrrChangePercent(period: VeltrixPeriodMetrics): string {
  return `${((period.mrrDelta / (period.mrr - period.mrrDelta)) * 100).toFixed(1)}%`;
}

export function computeTargetProgressPercent(period: VeltrixPeriodMetrics): number {
  return Math.min(100, (period.mrr / VELTRIX_MONTHLY_TARGET) * 100);
}

export function computeSpectrumBars(
  range: VeltrixRangeId,
): Array<{ heightPct: number; title: string }> {
  const period = VELTRIX_PERIODS[range];
  return VELTRIX_SPECTRUM_BASE.map((base, index) => {
    const height = base + Math.cos(index * 0.67) * period.trendShift;
    return {
      heightPct: Number(height.toFixed(1)),
      title: formatDollars(period.mrr - Math.round(period.mrrDelta * (1 - height / 100))),
    };
  });
}

export function computePaybackBars(range: VeltrixRangeId): Array<{ heightPct: number }> {
  const period = VELTRIX_PERIODS[range];
  return VELTRIX_PAYBACK_HISTORY.map((base, index) => {
    const height = base + (period.payback - 19) * (2 + index / 5);
    return {
      heightPct: Number(height.toFixed(1)),
    };
  });
}

export function computePipelineArcs(
  segments: ReadonlyArray<number | PipelineArcSegmentInput>,
  pathLength = 180,
  gap = 6.5,
): PipelineArcSegment[] {
  if (segments.length === 0) return [];
  const availableArc = pathLength - gap * (segments.length - 1);
  let offset = 0;

  return segments.map((item, index) => {
    const share = typeof item === 'number' ? item : item.share;
    const label = typeof item === 'number' ? `Segment ${index + 1}` : (item.label ?? `Segment ${index + 1}`);
    const span = (availableArc * share) / 100;
    const result: PipelineArcSegment = {
      index,
      label,
      share,
      percentageText: `${share}%`,
      span,
      dasharray: `${span} ${pathLength}`,
      dashoffset: String(-offset),
      toneClass: `vx-gauge-tone-${index}`,
    };
    offset += span + gap;
    return result;
  });
}

export function computeRevenueMixColumns(
  months: 6 | 12,
  range: VeltrixRangeId = '30D',
): RevenueMixColumn[] {
  const { mixFactor } = VELTRIX_PERIODS[range];
  const slice = VELTRIX_BASE_MONTHS.slice(-months);

  return slice.map(([label, base]) => {
    const scaled = base.map((value) => Math.round((value * mixFactor) / 100) * 100) as [
      number,
      number,
      number,
      number,
    ];
    const total = scaled[0] + scaled[1] + scaled[2] + scaled[3];
    const totalFormatted = formatThousands(total);
    const segments: RevenueMixSegment[] = VELTRIX_REVENUE_SERIES.map((seriesItem, tier) => {
      const amount = scaled[tier]!;
      return {
        label: seriesItem.label,
        colorClass: seriesItem.colorClass,
        amount,
        formatted: formatThousands(amount),
        ratio: amount / VELTRIX_MIX_MAX_SCALE,
      };
    });
    const ariaParts = segments.map((seg) => `${seg.label} ${seg.formatted}`);
    return {
      label,
      amounts: scaled,
      total,
      totalFormatted,
      ariaLabel: [label, totalFormatted, ...ariaParts].join(', '),
      segments,
    };
  });
}

export function filterMovements(
  items: ReadonlyArray<VeltrixMovementItem>,
  options: { filter: VeltrixMovementFilter; query: string },
): FilteredMovementsResult {
  const normalizedQuery = options.query.trim().toLowerCase();
  const matched: VeltrixMovementItem[] = [];
  let netTotal = 0;

  for (const item of items) {
    const category: VeltrixMovementFilter = item.amount < 0 ? 'churn' : 'growth';
    const matchesCategory = options.filter === 'all' || options.filter === category;
    if (!matchesCategory) continue;
    const searchHaystack = `${item.initials} ${item.name} ${item.action} ${item.time}`.toLowerCase();
    if (normalizedQuery && !searchHaystack.includes(normalizedQuery)) continue;
    matched.push(item);
    netTotal += item.amount;
  }

  const count = matched.length;
  return {
    items: matched,
    count,
    netTotal,
    netFormatted: formatSignedDollars(netTotal),
    countText: `Net today · ${count}${count === 1 ? ' account' : ' accounts'}`,
    isFiltered: normalizedQuery.length > 0 || options.filter !== 'all',
  };
}

export function animateMetricText(
  el: HTMLElement | null,
  from: number,
  to: number,
  format: (value: number) => string,
  options: { durationMs?: number; reducedMotion: boolean },
): () => void {
  if (!el) {
    return () => {};
  }
  const duration = options.durationMs ?? 520;
  if (
    options.reducedMotion ||
    from === to ||
    duration <= 0 ||
    typeof requestAnimationFrame !== 'function' ||
    typeof performance === 'undefined'
  ) {
    el.textContent = format(to);
    return () => {};
  }

  let frameId = 0;
  let cancelled = false;
  const start = performance.now();

  const tick = (now: number) => {
    if (cancelled) return;
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - (1 - progress) ** 3;
    const current = Math.round(from + (to - from) * eased);
    el.textContent = format(current);
    if (progress < 1) {
      frameId = requestAnimationFrame(tick);
    }
  };

  tick(start);

  return () => {
    cancelled = true;
    if (frameId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(frameId);
    }
  };
}
