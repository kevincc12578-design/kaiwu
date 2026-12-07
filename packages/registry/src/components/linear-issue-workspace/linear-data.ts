export const LINEAR_NARRATIVE = {
  workspace_title: 'KAI / Cycle 42',
  cycle_summary: 'Built for speed · Linear Agent & Triage',
} as const;

export const LINEAR_ROUTES = [
  { id: 'issues', label: 'Active Issues', short: 'ISS' },
  { id: 'isometric', label: 'Isometric Pulse', short: 'ISO' },
  { id: 'diff', label: 'Code Diff', short: 'DIFF' },
  { id: 'cycles', label: 'Cycle 42', short: 'CYC' },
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
  { before: 'const transition = "linear 400ms";', after: 'const transition = "cubic-bezier(0.22, 1, 0.36, 1) 160ms";' },
  { before: 'const spring = { stiffness: 320, damping: 28 };', after: 'const spring = { stiffness: 320, damping: 28 };' },
  { before: 'dock.style.opacity = 0.5;', after: 'dock.style.transform = `scale(${scale})`;' },
] as const;

export const LINEAR_LAYERS = [
  { x: 150, y: 95, label: 'Input', color: 'var(--ln-ink)' },
  { x: 280, y: 115, label: 'Engine', color: 'var(--ln-primary)' },
  { x: 410, y: 95, label: 'Output', color: 'var(--ln-positive)' },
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
