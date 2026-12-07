export const KNOB_NARRATIVE = {
  'kb.narrative.hero_title': 'The low-profile mechanical keyboard of your dreams.',
  'kb.narrative.hardware_tagline': 'The k.no.b.1 is a low-profile mechanical keyboard with sculpted keycaps, two programmable knobs and a full-color display.',
} as const;

export const KNOB_LINES = [
  { id: 'keyboard', label: 'Keyboard', model: 'k.no.b.1', title: KNOB_NARRATIVE['kb.narrative.hero_title'], lead: KNOB_NARRATIVE['kb.narrative.hardware_tagline'] },
  { id: 'numpad', label: 'Numpad', model: 'Number pad', title: 'A number pad with a mind for macros.', lead: 'A wireless numeric block in matching anodized aluminum, with a dedicated macro wheel for a compact studio desk.' },
  { id: 'keysets', label: 'Keysets', model: 'PBT keyset', title: 'Warm grey. Rust red. Sculpted PBT.', lead: 'Concave low-profile caps in warm grey with a rust modifier cluster and crisp double-shot legends.' },
  { id: 'lightswitch', label: 'Lightswitch', model: '38 g linear', title: 'A lighter switch for long sessions.', lead: 'A factory-lubed optical switch with a 38 g spring, a dust-resistant stem and 1.4 mm of pre-travel.' },
] as const;
export type KnobLine = typeof KNOB_LINES[number]['id'];

export const KNOB_KEYS = [
  'ESC', '1', '2', '3', '4', '5', '6', 'DEL',
  'TAB', 'Q', 'W', 'E', 'R', 'T', 'Y', 'BACK',
  'FN', 'A', 'S', 'D', 'F', 'G', 'SHIFT',
] as const;

export const KNOB_FILTERS = ['All', 'Switches', 'Controls', 'Keycaps'] as const;
export type KnobFilter = typeof KNOB_FILTERS[number];
export const KNOB_SPECS = [
  { group: 'All', label: 'CHASSIS', name: 'Anodized aluminum', measure: '6063 Al', detail: 'A one-piece frame milled from solid billet keeps the low-profile deck rigid.',
    drawing: 'm3 18 23-10 20 5-23 12Zm0 0v5l20 7 23-12v-5M23 25v5M9 17l16-7 13 4-15 8Z' },
  { group: 'Switches', label: 'LIGHTSWITCH', name: 'Linear hot-swap', measure: '38 g', detail: 'A factory-lubed linear stem travels 1.4 mm before optical actuation.',
    drawing: 'm10 16 13-6 15 5-14 7Zm0 0v9l14 5 14-7v-8M24 22v8m-9-17V8l8-4 8 3v6m-12-3 6 2 5-3M17 28v5m13-6v5' },
  { group: 'Controls', label: 'ENCODERS', name: 'Knurled twin dials', measure: '2 × rotary', detail: 'Stepped magnetic detents control display brightness and the tempo clock.',
    drawing: 'M5 14c0-8 23-8 23 0s-23 8-23 0Zm0 0v9c0 8 23 8 23 0v-9M9 20v6m4-5v6m5-6v7m5-8v6m8-12c9-2 15 1 15 5 0 5-7 7-15 5m0 5c8 2 15 0 15-5v-5' },
  { group: 'Keycaps', label: 'KEYCAPS', name: 'Sculpted PBT', measure: 'Double-shot', detail: 'Matte concave faces and warm grey legends sit beside the rust modifier cluster.',
    drawing: 'm4 24 6-13 16-6 12 5 6 13-19 9Zm6-13 15 5 13-6M25 16v16M9 22l14 5m9-13 3-2' },
] as const;
