export const NOGOOD_NARRATIVE = {
  'ng.narrative.hero_title': 'Illustration inspired by retro tech and fuelled by open web counterculture.',
  'ng.narrative.radio_banner': 'NOGOOD RADIO',
} as const;

export const NOGOOD_ROUTES = [
  { id: 'work', label: 'Work', title: NOGOOD_NARRATIVE['ng.narrative.hero_title'], copy: 'I’m Thomas, aka NoGood, an illustrator based in Amsterdam. I started working under the pseudonym in 2021 to experiment and make work I found meaningful.' },
  { id: 'sketchbook', label: 'Sketchbook', title: 'Ink studies from the visor archive.', copy: 'Pencil constructions, lens reflections and halftone separations pulled from the daily sketchbook.' },
  { id: 'shop', label: 'Shop', title: 'The NoGood Book, Vol. 1.', copy: 'A self-published monograph in an edition of 400. A selection of printed covers, finished plates and drawings from the studio.' },
  { id: 'about', label: 'About', title: 'Drawn in Amsterdam since 2021.', copy: 'NoGood is the pseudonym of Thomas, an illustrator working across retro hardware, open-web publishing and hand-drawn type.' },
  { id: 'now', label: 'Now', title: 'Packing books. Cutting mixtapes.', copy: 'The studio is shipping the first book and recording new synth sessions between editorial commissions.' },
] as const;
export type NogoodRoute = typeof NOGOOD_ROUTES[number]['id'];

export const NOGOOD_FILTERS = ['All', 'Node', 'Shop', 'Audio'] as const;
export type NogoodFilter = typeof NOGOOD_FILTERS[number];
export const NOGOOD_LOG = [
  { category: 'Node', key: 'PROJECT', value: 'Rado Go Gen2' },
  { category: 'Node', key: 'NOGOODNODE', value: 'Block 870142' },
  { category: 'Shop', key: 'MONOGRAPH', value: '184 / 400 left' },
  { category: 'Audio', key: 'STREAM', value: 'Synth archive 04' },
] as const;
export const BOOK_PRICE = 70;
