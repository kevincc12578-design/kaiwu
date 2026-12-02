export const WEEKSYNC_NARRATIVE = {
  workspace_title: 'WeekSync Studio',
  week_summary: 'Week 48 · 23–29 November',
} as const;

export const WEEKSYNC_ROUTES = [
  { id: 'weeks', label: 'Weeks', path: 'M3 5h18v15H3z M3 10h18 M9 10v10m6-10v10M7 3v4m10-4v4' },
  { id: 'days', label: 'Days', path: 'M4 5h16v16H4z M4 10h16m-12 4h5M8 3v4m8-4v4' },
  { id: 'team', label: 'Team', path: 'M8 12a4 4 0 1 0 0-8 4 4 0 1 0 0 8Zm-6 8a6 6 0 0 1 12 0m1-16a4 4 0 0 1 0 8m2 2a6 6 0 0 1 5 6' },
  { id: 'notes', label: 'Notes', path: 'M5 3h14v18H5z M8 7h8m-8 5h8m-8 5h5' },
] as const;
export type Route = typeof WEEKSYNC_ROUTES[number]['id'];

export const WEEKSYNC_PROJECTS = ['Brand', 'Core', 'Design'] as const;
export type Project = typeof WEEKSYNC_PROJECTS[number];
export const WEEKSYNC_DAYS = ['Mon 23', 'Tue 24', 'Wed 25', 'Thu 26', 'Fri 27'] as const;
export const WEEKLY_LIMIT = 40;
export const WEEKSYNC_MEMBERS = [
  { id: 'mia', name: 'Mia Chen', role: 'Design lead', initials: 'MC' },
  { id: 'leo', name: 'Leo Novak', role: 'Systems engineer', initials: 'LN' },
  { id: 'sofia', name: 'Sofia Reyes', role: 'Product director', initials: 'SR' },
] as const;
export type MemberId = typeof WEEKSYNC_MEMBERS[number]['id'];

export interface TimeBlock {
  id: number;
  member: MemberId;
  day: number;
  project: Project;
  title: string;
  hours: number;
}

export const WEEKSYNC_BLOCKS: readonly TimeBlock[] = [
  { id: 1, member: 'mia', day: 0, project: 'Brand', title: 'Type scale pass', hours: 8 },
  { id: 2, member: 'mia', day: 1, project: 'Design', title: 'Paper cards', hours: 8 },
  { id: 3, member: 'mia', day: 2, project: 'Brand', title: 'Press export', hours: 8 },
  { id: 4, member: 'mia', day: 4, project: 'Design', title: 'Critique sync', hours: 8 },
  { id: 5, member: 'leo', day: 0, project: 'Core', title: 'Calendar engine', hours: 8 },
  { id: 6, member: 'leo', day: 1, project: 'Core', title: 'Sync cursor API', hours: 8 },
  { id: 7, member: 'leo', day: 2, project: 'Core', title: 'Hour rollup', hours: 8 },
  { id: 8, member: 'leo', day: 3, project: 'Core', title: 'CSV serializer', hours: 8 },
  { id: 9, member: 'sofia', day: 0, project: 'Brand', title: 'Editorial brief', hours: 8 },
  { id: 10, member: 'sofia', day: 2, project: 'Design', title: 'Studio review', hours: 8 },
  { id: 11, member: 'sofia', day: 3, project: 'Core', title: 'Release notes', hours: 12 },
];

export function scheduledHours(blocks: readonly TimeBlock[]): number {
  return blocks.reduce((total, block) => total + block.hours, 0);
}

export function downloadWeeksyncSchedule(doc: Document, filter: string, blocks: readonly TimeBlock[]): void {
  const rows = [
    ['id', 'member', 'day', 'project', 'task', 'hours'],
    ...blocks.map((block) => [String(block.id), block.member, WEEKSYNC_DAYS[block.day]!, block.project, block.title, String(block.hours)]),
  ];
  const csv = rows.map((row) => row.map((cell) => {
    const text = /^\s*[=+@-]|^[\t\r\n]/.test(cell) ? "'" + cell : cell;
    return '"' + text.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = doc.createElement('a');
  link.href = url;
  link.download = 'weeksync-' + filter.toLowerCase() + '-w48.csv';
  try {
    doc.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
