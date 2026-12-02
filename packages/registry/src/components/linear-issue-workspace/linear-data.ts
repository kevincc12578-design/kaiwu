export const LINEAR_NARRATIVE = {
  workspace_title: 'KAI / Cycle 42',
  cycle_summary: 'Engine architecture and sprint delivery',
} as const;

export const LINEAR_ROUTES = [
  { id: 'issues', label: 'Issues', path: 'M4 6h16M4 12h16M4 18h10' },
  { id: 'isometric', label: 'Isometric', path: 'm12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5' },
  { id: 'diff', label: 'Code diff', path: 'm8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16' },
  { id: 'cycles', label: 'Cycles', path: 'M19 8a8 8 0 1 0 1 6m0-11v6h-6' },
] as const;

export type LinearRoute = typeof LINEAR_ROUTES[number]['id'];

export type LinearIssueStatus = 'In Progress' | 'Done';
export interface LinearIssue {
  readonly id: string;
  readonly title: string;
  readonly status: LinearIssueStatus;
}

export const LINEAR_ISSUES: readonly LinearIssue[] = [
  { id: 'KAI-412', title: 'Spring proximity scale curve calibration', status: 'In Progress' },
  { id: 'KAI-413', title: 'Zero-overflow mobile breakpoint grid pass', status: 'In Progress' },
  { id: 'KAI-414', title: 'Isometric wire pulse GPU shader fallback', status: 'Done' },
  { id: 'KAI-415', title: 'Restore keyboard trigger focus on dialog close', status: 'Done' },
];

export const LINEAR_DIFF = [
  { before: 'const transition = "linear 400ms";', after: 'const transition = "ease-out 160ms";' },
  { before: 'const spring = { stiffness: 320, damping: 28 };', after: 'const spring = { stiffness: 320, damping: 28 };' },
  { before: 'dock.style.opacity = 0.5;', after: 'dock.style.transform = scaleAt(distance);' },
] as const;

export const LINEAR_LAYERS = [
  { x: 103, y: 123, label: 'Input', detail: 'Event bus' },
  { x: 260, y: 91, label: 'Engine', detail: 'Scheduler' },
  { x: 417, y: 59, label: 'Output', detail: 'Renderer' },
] as const;

export function downloadLinearCsv(doc: Document, filename: string, rows: readonly (readonly string[])[]): void {
  const csv = rows.map((row) => row.map((cell) => {
    const text = /^[=+@\t\r-]/.test(cell) ? "'" + cell : cell;
    return '"' + text.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = doc.createElement('a');
  link.href = url;
  link.download = filename;
  doc.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
