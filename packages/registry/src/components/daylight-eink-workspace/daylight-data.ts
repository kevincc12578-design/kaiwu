export const DAYLIGHT_NARRATIVE = {
  workspace_title: 'Daylight Sol:OS',
  study_summary: 'Personal reading journal',
} as const;

export const DAYLIGHT_ROUTES = [
  { id: 'read', label: 'Read', path: 'M3 5c4-1 7 0 9 2 2-2 5-3 9-2v14c-4-1-7 0-9 2-2-2-5-3-9-2Zm9 2v14' },
  { id: 'notes', label: 'Notes', path: 'M4 4h12v16H4z M9 14l2-5 7-7 3 3-7 7z' },
  { id: 'focus', label: 'Focus', path: 'M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 3v5l3 2M9 2h6' },
  { id: 'log', label: 'Log', path: 'M4 3v17h17 M8 16V9m5 7V5m5 11v-6' },
] as const;
export type Route = typeof DAYLIGHT_ROUTES[number]['id'];

export const DAYLIGHT_CATEGORIES = ['Reading', 'Notes', 'Tasks'] as const;
export type NoteCategory = typeof DAYLIGHT_CATEGORIES[number];

export interface LedgerEntry {
  id: number;
  category: NoteCategory;
  title: string;
  source: string;
  quote?: string;
  status: 'Clipped' | 'Verified' | 'Queued';
}

export const DAYLIGHT_LEDGER: readonly LedgerEntry[] = [
  { id: 1, category: 'Reading', title: 'Ambient Backlight Discipline', source: 'Ch. 04 · 38 min', status: 'Clipped' },
  { id: 2, category: 'Notes', title: 'Chunked Focus Intervals', source: 'Deep note · 25 min', status: 'Verified' },
  { id: 3, category: 'Tasks', title: 'Audit Blue-Light Cutoff', source: 'Sol:OS · 45 min', status: 'Queued' },
  { id: 4, category: 'Reading', title: 'Zero-Flicker Frame Pacing', source: 'Ch. 06 · 32 min', status: 'Clipped' },
];

interface ReadingPage {
  page: number;
  heading: string;
  passage: string;
  excerpts: readonly { heading: string; text: string; category: NoteCategory }[];
}

export const DAYLIGHT_PAGES: readonly [ReadingPage, ReadingPage, ReadingPage] = [
  { page: 42, heading: 'Designing Calm Interfaces Without Glare',
    passage: 'True paper legibility pairs high contrast ink with unhurried spacing.',
    excerpts: [
      { heading: 'Reflectance first', text: 'Surfaces reflect room luminance rather than blasting pixels.', category: 'Reading' },
      { heading: 'Unhurried cadence', text: 'Single-column rhythm preserves working memory under deep reading.', category: 'Notes' },
      { heading: 'Clean state clears', text: 'Intentional paper refreshes eliminate phantom animation noise.', category: 'Tasks' },
    ] },
  { page: 43, heading: 'Reading in the Margin',
    passage: 'A short marginal note records the moment a sentence became worth returning to.',
    excerpts: [
      { heading: 'Mark the source', text: 'A page number keeps a clipped sentence anchored in the original chapter.', category: 'Reading' },
      { heading: 'Leave a cue', text: 'Write the question that first made the passage stand out.', category: 'Notes' },
      { heading: 'Return tomorrow', text: 'Set aside one session to revisit the marks from yesterday.', category: 'Tasks' },
    ] },
  { page: 44, heading: 'The Shape of a Reading Week',
    passage: 'Recording each session makes the rhythm of a reading week visible.',
    excerpts: [
      { heading: 'Count minutes', text: 'A daily bar records the time spent on the page.', category: 'Reading' },
      { heading: 'Find a rhythm', text: 'Compare the pace of a long session with a series of short ones.', category: 'Notes' },
      { heading: 'Plan a sprint', text: 'Reserve a quiet interval for the next chapter.', category: 'Tasks' },
    ] },
];

export const DAYLIGHT_WEEK = [
  { day: 'Mon', minutes: 45 }, { day: 'Tue', minutes: 62 }, { day: 'Wed', minutes: 54 },
  { day: 'Thu', minutes: 78 }, { day: 'Fri', minutes: 66 }, { day: 'Sat', minutes: 58 }, { day: 'Sun', minutes: 47 },
] as const;
export const DAYLIGHT_FOCUS = 88;
export const DAYLIGHT_HEAT = [
  2, 3, 3, 2, 3, 1, 0, 3, 3, 2, 3, 3, 2, 1,
  2, 3, 3, 3, 2, 1, 0, 3, 3, 3, 3, 2, 2, 1,
] as const;

export function downloadDaylightLedger(doc: Document, filter: string, amber: number, entries: readonly LedgerEntry[]): void {
  const rows = [
    ['amber_pct', 'category', 'title', 'source', 'status', 'excerpt'],
    ...entries.map((entry) => [amber + '%', entry.category, entry.title, entry.source, entry.status, entry.quote ?? '']),
  ];
  const csv = rows.map((row) => row.map((cell) => {
    const text = /^\s*[=+@-]|^[\t\r\n]/.test(cell) ? "'" + cell : cell;
    return '"' + text.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = doc.createElement('a');
  link.href = url;
  link.download = 'daylight-paper-' + filter.toLowerCase() + '.csv';
  try {
    doc.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
