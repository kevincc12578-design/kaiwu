export const FAMILIES = {
  loaders: { label: 'Loaders', title: 'Loaders & signal loops', code: 'LD' },
  controls: { label: 'Controls', title: 'Switches & tactile controls', code: 'CT' },
  feedback: { label: 'Feedback', title: 'Feedback & verification', code: 'FB' },
  workspace: { label: 'Workspace', title: 'Workspace & direct manipulation', code: 'WS' },
} as const;

export type Family = keyof typeof FAMILIES;
export type Category = 'all' | Family;
export const FAMILY_IDS = Object.keys(FAMILIES) as Family[];
export const GALLERY_TITLE = 'UI Moments';
export const MOTION_SUMMARY = '36 micro-interactions across four motion families.';

export interface Moment {
  id: string;
  name: string;
  family: Family;
  curve: string;
  action: string;
  states: readonly string[];
  initial: number;
}

function specimen(id: string, name: string, family: Family, curve: string, action: string, states: string[], initial: number): Moment {
  return { id, name, family, curve, action, states, initial };
}

export const MOMENTS: readonly Moment[] = [
  specimen('01', 'Eight Dot Orbit', 'loaders', 'linear / 1.4s orbit', 'Switch orbit speed', ['Orbit', 'Fast orbit'], 0),
  specimen('02', 'Theme Switch', 'controls', 'cubic-bezier(0.34, 1.45, 0.64, 1)', 'Switch theme', ['Light', 'Dark'], 1),
  specimen('03', 'Live Search', 'workspace', 'cubic-bezier(0.22, 1, 0.36, 1)', 'Search destinations', ['In', 'Inv', 'Int', 'Inbox'], 0),
  specimen('04', 'Like Button', 'feedback', 'cubic-bezier(0.34, 1.65, 0.64, 1)', 'Toggle like', ['Unliked', 'Liked'], 0),
  specimen('05', 'Save Status', 'feedback', 'cubic-bezier(0.22, 1, 0.36, 1)', 'Toggle save', ['Save', 'Saved'], 1),
  specimen('06', 'Wave Scanner', 'loaders', 'sine-envelope / 1.8s sweep', 'Boost the scan', ['Scanning', 'Boosted'], 0),
  specimen('07', 'Center Dots', 'loaders', 'cubic-bezier(0.45, 0, 0.55, 1)', 'Pause the pulse', ['Pulsing', 'Paused'], 0),
  specimen('08', 'Filter Tags', 'controls', 'cubic-bezier(0.34, 1.4, 0.64, 1)', 'Select filter tags', ['Design', 'UI', 'Motion'], 0),
  specimen('09', 'Bottom Sheet', 'workspace', 'cubic-bezier(0.22, 1, 0.36, 1)', 'Open or close the sheet', ['Closed', 'Open'], 1),
  specimen('10', 'Play / Pause', 'controls', 'cubic-bezier(0.34, 1.5, 0.64, 1)', 'Toggle playback', ['Paused', 'Playing'], 0),
  specimen('11', 'Clear Input', 'controls', 'cubic-bezier(0.22, 1, 0.36, 1)', 'Clear the field', ['Alex', ''], 0),
  specimen('12', 'Split Diamond', 'loaders', 'cubic-bezier(0.45, 0.05, 0.55, 0.95)', 'Change diamond tempo', ['Breathing', 'Accelerated'], 0),
  specimen('13', 'Radio Select', 'controls', 'cubic-bezier(0.34, 1.56, 0.64, 1)', 'Select a frequency', ['Daily', 'Weekly'], 1),
  specimen('14', 'Step Relay', 'loaders', 'cubic-bezier(0.22, 1, 0.36, 1)', 'Advance the relay', ['Apex', 'Right', 'Left'], 2),
  specimen('15', 'Undo Toast', 'feedback', 'cubic-bezier(0.22, 1, 0.36, 1)', 'Remove or restore the row', ['Restored', 'Removed'], 1),
  specimen('16', 'Upload Queue', 'feedback', 'cubic-bezier(0.25, 0.8, 0.25, 1)', 'Advance the upload queue', ['Queued', 'Uploading', 'Finishing', 'Uploaded'], 1),
  specimen('17', 'Link Preview', 'controls', 'cubic-bezier(0.22, 1, 0.36, 1)', 'Expand link preview', ['Collapsed', 'Expanded'], 0),
  specimen('18', 'Six Dot Scale', 'loaders', 'linear / 1.35s arc', 'Reverse the arc', ['Forward', 'Reverse'], 0),
  specimen('19', 'Folder Drop', 'workspace', 'cubic-bezier(0.34, 1.4, 0.64, 1)', 'Drop or retrieve a document', ['Ready', 'Filed'], 1),
  specimen('20', 'Scale Fade', 'loaders', 'cubic-bezier(0.45, 0, 0.55, 1)', 'Pause the bars', ['Pulsing', 'Paused'], 0),
  specimen('21', 'Quick Reply', 'feedback', 'cubic-bezier(0.22, 1, 0.36, 1)', 'Send a quick reply', ['On my way', 'Sounds good', 'Ship it!'], 0),
  specimen('22', 'Mute Switch', 'controls', 'cubic-bezier(0.34, 1.45, 0.64, 1)', 'Toggle microphone', ['Live', 'Muted'], 1),
  specimen('23', 'Twin Pulse', 'loaders', 'cubic-bezier(0.2, 0.8, 0.2, 1)', 'Pause the pulse rings', ['Pulsing', 'Paused'], 0),
  specimen('24', 'Reaction Tray', 'feedback', 'cubic-bezier(0.34, 1.55, 0.64, 1)', 'Choose a reaction', ['Heart', 'Smile', 'Spark'], 2),
  specimen('25', 'Focus Lock', 'controls', 'cubic-bezier(0.34, 1.55, 0.64, 1)', 'Toggle the focus lock', ['Locked', 'Unlocked'], 1),
  specimen('26', 'Pin Toggle', 'controls', 'cubic-bezier(0.34, 1.5, 0.64, 1)', 'Toggle pin', ['Unpinned', 'Pinned'], 1),
  specimen('27', 'Signal Trace', 'loaders', 'path-trace / 2.2s continuous', 'Pause the signal', ['Tracing', 'Paused'], 0),
  specimen('28', 'Loop Track', 'loaders', 'linear / 1.8s stadium orbit', 'Reverse the track', ['Forward', 'Reverse'], 0),
  specimen('29', 'List to Grid', 'workspace', 'cubic-bezier(0.22, 1, 0.36, 1)', 'Change arrangement', ['List', 'Grid'], 1),
  specimen('30', 'Permission Gate', 'feedback', 'cubic-bezier(0.34, 1.45, 0.64, 1)', 'Toggle permission', ['Locked', 'Verified'], 1),
  specimen('31', 'Face Scan', 'feedback', 'cubic-bezier(0.45, 0, 0.55, 1)', 'Capture or resume the scan', ['Scanning', 'Captured'], 0),
  specimen('32', 'Crop Frame', 'workspace', 'cubic-bezier(0.22, 1, 0.36, 1)', 'Cycle the crop frame', ['Landscape', 'Portrait', 'Wide'], 0),
  specimen('33', 'Half Ring', 'loaders', 'cubic-bezier(0.6, 0.2, 0.4, 0.8)', 'Reverse the half ring', ['Forward', 'Reverse'], 0),
  specimen('34', 'Sort Handle', 'workspace', 'cubic-bezier(0.22, 1, 0.36, 1)', 'Reorder the rows', ['Original', 'Second', 'Third'], 0),
  specimen('35', 'Type Sweep', 'loaders', 'step-sweep / 2.1s wave', 'Pause the type sweep', ['Sweeping', 'Paused'], 0),
  specimen('36', 'Resize Frame', 'workspace', 'cubic-bezier(0.22, 1, 0.36, 1)', 'Cycle the frame size', ['Small', 'Medium', 'Large'], 1),
];

export function scopedMoments(category: Category): readonly Moment[] {
  return category === 'all' ? MOMENTS : MOMENTS.filter(moment => moment.family === category);
}
