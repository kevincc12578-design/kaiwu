export const RAYCAST_NARRATIVE = {
  'ry.narrative.hero_kicker': 'YOUR SHORTCUT TO EVERYTHING',
  'ry.narrative.hero_title': 'Command Palette',
} as const;

export const RAYCAST_VIEWS = [
  { id: 'clipboard', label: 'Clipboard' }, { id: 'keyboard', label: 'Keyboard' },
  { id: 'extensions', label: 'Extensions' },
] as const;
export type RaycastView = typeof RAYCAST_VIEWS[number]['id'];

export const RAYCAST_CLIPS = [
  { id: 'flame', title: 'Flame accent', type: 'Color', source: 'Design tokens', time: '12s', swatch: '#ff6363', code: '--ry-accent: #ff6363;' },
  { id: 'spring', title: 'Spring curve', type: 'Code', source: 'Motion library', time: '2m', code: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  { id: 'glass', title: 'Glass surface', type: 'Color', source: 'Stylesheet', time: '9m', swatch: '#121318', code: 'background: rgba(18, 19, 24, .92);' },
  { id: 'rebase', title: 'Interactive rebase', type: 'Shell', source: 'Terminal', time: '24m', code: 'git rebase -i HEAD~4 --autosquash' },
] as const;

export const RAYCAST_KEYS = [
  'Esc', '1', '2', '3', 'K', 'Del',
  'Tab', 'Q', 'W', 'E', 'R', 'V',
  'Shift', 'Cmd', 'Opt', 'Space', '↑', '↓',
] as const;
export type RaycastKey = typeof RAYCAST_KEYS[number];
export interface RaycastChord {
  readonly name: string;
  readonly keys: readonly RaycastKey[];
  readonly label: string;
}
export const RAYCAST_CHORDS: readonly RaycastChord[] = [
  { name: 'Clipboard history', keys: ['Cmd', 'Shift', 'V'], label: '⌘ ⇧ V' },
  { name: 'Command palette', keys: ['Cmd', 'K'], label: '⌘ K' },
  { name: 'Quick AI search', keys: ['Opt', 'Space'], label: '⌥ Space' },
];

export const RAYCAST_CATEGORIES = ['All', 'Productivity', 'Engineering', 'Design', 'Writing'] as const;
export type RaycastCategory = typeof RAYCAST_CATEGORIES[number];
export const RAYCAST_EXTENSIONS = [
  { name: 'Clipboard History', category: 'Productivity', chord: 'Cmd + Shift + V', action: 'Search recent copies', icon: 'clipboard' },
  { name: 'GitHub PR Triage', category: 'Engineering', chord: 'Cmd + G + P', action: 'Review open pull requests', icon: 'branch' },
  { name: 'Color Picker Studio', category: 'Design', chord: 'Cmd + Shift + C', action: 'Pick & copy HEX / OKLCH', icon: 'drop' },
  { name: 'Quick AI Rewrite', category: 'Writing', chord: 'Opt + Space', action: 'Refine selected paragraph', icon: 'pen' },
] as const;
