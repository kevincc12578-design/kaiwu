export const AMIE_NARRATIVE = {
  workspace_title: 'Amie',
  sync_summary: 'Meeting notes & weekly calendar',
} as const;

export const AMIE_ROUTES = [
  { id: 'notes', label: 'AI Notes', path: 'M5 4h14v16H5z M8 8h8 M8 12h8 M8 16h5' },
  { id: 'week', label: 'Week Planner', path: 'M3 6h18v15H3z M7 3v6m10-6v6M3 11h18' },
  { id: 'onboarding', label: 'Onboarding', path: 'm4 18 5-12 5 9 6-12 M16 3h4v4' },
  { id: 'faq', label: 'FAQ', path: 'M4 4h16v13H9l-5 4z M9 8a3 3 0 0 1 6 1c0 2-3 2-3 4m0 1v1' },
] as const;
export type Route = typeof AMIE_ROUTES[number]['id'];

export const AMIE_CATEGORIES = ['Focus', 'Sync', 'Deep Work'] as const;
export type BlockCategory = typeof AMIE_CATEGORIES[number];
export const AMIE_DAYS = ['Mon 24', 'Tue 25', 'Wed 26', 'Thu 27', 'Fri 28'] as const;

export interface ScheduleBlock {
  id: number;
  day: string;
  category: BlockCategory;
  title: string;
  hours: number;
}

export const AMIE_BLOCKS: readonly ScheduleBlock[] = [
  { id: 1, day: 'Mon 24', category: 'Deep Work', title: 'Spring Physics Audit', hours: 8 },
  { id: 2, day: 'Tue 25', category: 'Sync', title: '47s AI Summary Sync', hours: 4 },
  { id: 3, day: 'Wed 26', category: 'Focus', title: 'Radial Scrubber Polish', hours: 8 },
  { id: 4, day: 'Thu 27', category: 'Deep Work', title: 'Ask Amie Capsule UX', hours: 6 },
];

export const AMIE_TRANSCRIPT = [
  { time: '00:14', quote: 'Let us refine the tactile spring curve tabs before Thursday review.',
    task: 'Ship tactile spring tabs', category: 'Deep Work', hours: 4 },
  { time: '00:31', quote: 'Sofia needs updated design engineering hours across Week 47.',
    task: 'Sync CRM weekly capacity', category: 'Sync', hours: 2 },
  { time: '00:47', quote: 'Trigger instant calendar block creation right from Ask Amie bar.',
    task: 'Polish Ask capsule prompt', category: 'Focus', hours: 3 },
] as const;

export const AMIE_ONBOARDING = [
  'Read the design sync transcript', 'Add an action from a timestamp', 'Review the week by category',
  'Reserve a deep work block', 'Compare committed hours', 'Export the weekly schedule', 'Review the week with your team',
] as const;

export function downloadAmieSchedule(doc: Document, filter: string, blocks: readonly ScheduleBlock[]): void {
  const rows = [
    ['day', 'category', 'title', 'hours'],
    ...blocks.map((block) => [block.day, block.category, block.title, String(block.hours)]),
  ];
  const csv = rows.map((row) => row.map((cell) => {
    const text = /^\s*[=+@-]|^[\t\r\n]/.test(cell) ? "'" + cell : cell;
    return '"' + text.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = doc.createElement('a');
  link.href = url;
  link.download = 'amie-week47-' + filter.toLowerCase().replaceAll(' ', '-') + '.csv';
  try {
    doc.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
