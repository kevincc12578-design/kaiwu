export const SCREEN_STUDIO_NARRATIVE = {
  studio_title: 'Screen Studio',
  capture_meta: 'macOS capture · 1440 × 900 · 60 fps',
} as const;

export const SCREEN_STUDIO_ROUTES = [
  { id: 'recording', label: 'Recording', path: 'M3 6h12v12H3z m12 4 6-3v10l-6-3' },
  { id: 'editing', label: 'Editing', path: 'M3 7h18M3 17h18m-13-13v6m9 4v6' },
  { id: 'cursor', label: 'Cursor', path: 'm4 2 4 18 4-7 7-3L4 2Z' },
  { id: 'sharing', label: 'Sharing', path: 'M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6' },
] as const;

export type ScreenStudioRoute = typeof SCREEN_STUDIO_ROUTES[number]['id'];

export const SCREEN_STUDIO_SHOTS = [
  { id: 'billing', label: 'Billing metrics', metric: 'API revenue', value: '$48,920', x: 21, y: 50, seconds: 1.25,
    spark: '0,32 12,28 24,31 38,22 51,25 63,14 77,16 89,9 100,4' },
  { id: 'latency', label: 'Webhook inspector', metric: 'Latency P95', value: '18.4 ms', x: 50, y: 50, seconds: 2.60,
    spark: '0,10 12,12 23,8 35,17 46,13 60,23 72,21 85,26 100,29' },
  { id: 'edge', label: 'Edge deployment', metric: 'Edge status', value: '99.99%', x: 79, y: 50, seconds: 3.95,
    spark: '0,24 14,25 25,21 38,22 48,18 62,20 75,14 87,14 100,10' },
] as const;

export const SCREEN_STUDIO_AUDIO = [
  { id: 'standard', label: 'Standard', factor: 0.92 },
  { id: 'noise', label: 'Noise reduction', factor: 0.65 },
  { id: 'podcast', label: 'Podcast', factor: 1.18 },
] as const;

export const SCREEN_STUDIO_TRACKS = [
  { id: 'video', label: 'Video' }, { id: 'zoom', label: 'Zoom Keyframes' }, { id: 'audio', label: 'Audio' },
] as const;

export const SCREEN_STUDIO_DURATION = 5;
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
