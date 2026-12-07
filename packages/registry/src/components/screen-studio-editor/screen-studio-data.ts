export const SCREEN_STUDIO_NARRATIVE = {
  studio_title: 'Screen Studio',
  capture_meta: 'macOS Capture · 1440×900 · 60fps',
} as const;

export const SCREEN_STUDIO_ROUTES = [
  { id: 'recording', label: 'Recording', short: 'Rec' },
  { id: 'editing', label: 'Editing', short: 'Edit' },
  { id: 'cursor', label: 'Cursor & Camera', short: 'Cam' },
  { id: 'sharing', label: 'Sharing', short: 'Share' },
] as const;

export type ScreenStudioRoute = typeof SCREEN_STUDIO_ROUTES[number]['id'];

export const SCREEN_STUDIO_SHOTS = [
  { id: 'billing', label: 'Billing Metrics', metric: 'API REVENUE', value: '$48,920', x: 26, y: 40, seconds: 1.25 },
  { id: 'latency', label: 'Webhook Inspector', metric: 'LATENCY P95', value: '18.4 ms', x: 52, y: 56, seconds: 2.60 },
  { id: 'edge', label: 'Deployment Trigger', metric: 'EDGE STATUS', value: '99.99% OK', x: 78, y: 42, seconds: 3.95 },
] as const;

export const SCREEN_STUDIO_AUDIO = [
  { id: 'standard', label: 'Standard', factor: 0.92 },
  { id: 'noise', label: 'Noise Reduction', factor: 0.65 },
  { id: 'podcast', label: 'Podcast Beta', factor: 1.18 },
] as const;

export const SCREEN_STUDIO_TRACKS = [
  { id: 'video', label: 'Video (60fps)', filter: 'Video' },
  { id: 'zoom', label: 'Zoom Keyframes', filter: 'Zoom Keys' },
  { id: 'audio', label: 'Audio (48kHz)', filter: 'Audio Wave' },
] as const;

export const SCREEN_STUDIO_DURATION = 5.2;
export const SCREEN_STUDIO_WAVE = Array.from({ length: 40 }, (_, index) => 24 + ((index * 19) % 62));
export type StudioShot = typeof SCREEN_STUDIO_SHOTS[number];
export type StudioProfile = typeof SCREEN_STUDIO_AUDIO[number]['id'];
export type StudioTrack = typeof SCREEN_STUDIO_TRACKS[number]['id'];

export function downloadScreenStudioCsv(doc: Document, filename: string, rows: readonly (readonly string[])[]): void {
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
