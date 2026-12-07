export const NARRATIVE = {
  'dc.narrative.gallery_title': 'One dataset. 12 charts.',
  'dc.narrative.dataset_summary': 'VISITORS BY HOUR · 24 VALUES',
} as const;

const visitors = [
  2100, 1400, 900, 700, 600, 900, 1800, 3400, 5200, 6600, 7400, 7100,
  6400, 6800, 7000, 6500, 6100, 6300, 7200, 8600, 9400, 8700, 6200, 3800,
];
const spectrum = [
  '#4c63ff', '#5c5cf8', '#6d5af0', '#7f58ea', '#945ae6', '#b25fd8',
  '#d163c2', '#ec679b', '#f6786b', '#f98e53', '#fba24f', '#fbb150',
  '#fbbd52', '#fbb751', '#fba850', '#f88f53', '#f67a63', '#f46c7d',
  '#ef649a', '#de64c0', '#be64e6', '#8f62ee', '#6364f4', '#4c63ff',
];

export const HOURS = visitors.map((value, hour) => ({
  hour, time: String(hour).padStart(2, '0') + ':00', visitors: value, color: spectrum[hour]!,
}));
export const TOTAL = visitors.reduce((sum, value) => sum + value, 0);
export const PEAK = HOURS.reduce((peak, next) => next.visitors > peak.visitors ? next : peak);
export function thousands(value: number) { return (value / 1000).toFixed(1) + 'k'; }
export const CONTOUR_VERTICES = 32;
export const AUTO_INTERVAL_MS = 4000;

export const FAMILIES = {
  cartesian: { label: 'Cartesian', question: 'How does traffic change over time?' },
  polar: { label: 'Polar', question: 'Where does the daily cycle peak?' },
  distribution: { label: 'Distribution', question: 'Which hourly volumes cluster together?' },
  hierarchy: { label: 'Hierarchy', question: 'How much does each hour contribute?' },
} as const;
export type Family = keyof typeof FAMILIES;
export type Category = 'all' | Family;
export const FAMILY_IDS = Object.keys(FAMILIES) as Family[];
export const FILTERS = [{ id: 'all' as const, label: 'All 12' }, ...FAMILY_IDS.map(id => ({ id, label: FAMILIES[id].label }))];

export const CHARTS = [
  { id: '01', key: 'column', name: 'Column', family: 'cartesian', encoding: 'Compare hourly volumes on a common baseline.',
    purpose: 'COMPARE VALUES ACROSS CATEGORIES', shortPurpose: 'COMPARE VALUES' },
  { id: '02', key: 'line', name: 'Line', family: 'cartesian', encoding: 'Trace the trend from midnight to the evening peak.',
    purpose: 'SHOW A TREND OVER TIME', shortPurpose: 'TREND OVER TIME' },
  { id: '03', key: 'area', name: 'Area', family: 'cartesian', encoding: 'Fill the space under the hourly traffic curve.',
    purpose: 'SHOW VOLUME OVER TIME', shortPurpose: 'VOLUME OVER TIME' },
  { id: '04', key: 'rose', name: 'Rose', family: 'polar', encoding: 'Compare hourly volumes by how far each petal reaches.',
    purpose: 'REVEAL CYCLICAL PATTERNS', shortPurpose: 'CYCLICAL PATTERNS' },
  { id: '05', key: 'radial', name: 'Radial bars', family: 'polar', encoding: 'Compare hourly lengths around a twenty-four-hour dial.',
    purpose: 'A COMPACT VIEW OF A CYCLE', shortPurpose: 'COMPACT CYCLE' },
  { id: '06', key: 'donut', name: 'Donut', family: 'polar', encoding: 'Read each hour as a fraction of the daily total.',
    purpose: 'SHOW PARTS OF A WHOLE', shortPurpose: 'PARTS OF A WHOLE' },
  { id: '07', key: 'bubbles', name: 'Bubbles', family: 'distribution', encoding: 'Compare the area of one packed bubble per hour.',
    purpose: 'COMPARE MAGNITUDE AT A GLANCE', shortPurpose: 'COMPARE MAGNITUDE' },
  { id: '08', key: 'beeswarm', name: 'Beeswarm', family: 'distribution', encoding: 'Read volume horizontally and see nearby hours stack.',
    purpose: 'SHOW HOW VALUES ARE DISTRIBUTED', shortPurpose: 'VALUE DISTRIBUTION' },
  { id: '09', key: 'heatmap', name: 'Heatmap', family: 'distribution', encoding: 'Find low and high traffic in a four-by-six hour grid.',
    purpose: 'SPOT HOT AND COLD ZONES', shortPurpose: 'HOT & COLD ZONES' },
  { id: '10', key: 'treemap', name: 'Treemap', family: 'hierarchy', encoding: 'Partition the day into rectangles weighted by visitors.',
    purpose: 'SHOW PROPORTIONS BY AREA', shortPurpose: 'PROPORTIONS BY AREA' },
  { id: '11', key: 'ranked', name: 'Ranked bars', family: 'hierarchy', encoding: 'Order the hourly volumes from largest to smallest.',
    purpose: 'RANK FROM HIGHEST TO LOWEST', shortPurpose: 'HIGHEST TO LOWEST' },
  { id: '12', key: 'waterfall', name: 'Waterfall', family: 'hierarchy', encoding: 'Accumulate each hour until the full day is accounted for.',
    purpose: 'SHOW HOW A TOTAL BUILDS UP', shortPurpose: 'CUMULATIVE TOTAL' },
] as const;
export type Chart = typeof CHARTS[number];
export type ChartKey = Chart['key'];

export function chartSpec(chart: Chart) {
  return {
    chart: chart.name, id: chart.id, family: FAMILIES[chart.family].label, encoding: chart.encoding,
    unit: 'visitors', total: TOTAL, peak: PEAK.time, peakVisitors: PEAK.visitors,
    verticesPerHour: CONTOUR_VERTICES, hours: HOURS.map(({ time, visitors, color }) => ({ time, visitors, color })),
  };
}
