export type KineticLoaderGroup = 'mechanics' | 'dynamics' | 'signals';

export type KineticPartValues = Record<string, string | number>;
export type KineticFrameOutput = Record<string, KineticPartValues>;

export interface KineticLoaderModel {
  readonly id: string; // '01' .. '18'
  readonly name: string;
  readonly group: KineticLoaderGroup;
  readonly period: number;
  readonly still: number;
  readonly curve: string;
  readonly degrees: string;
  readonly staticPaths?: readonly { d: string; className: string; opacity?: number }[];
  readonly staticCircles?: readonly { cx: number; cy: number; r: number; className: string }[];
  readonly dynamicParts: readonly {
    part: string;
    tag: 'path' | 'circle' | 'text';
    className: string;
    attrs?: Readonly<Record<string, string | number>>;
  }[];
  readonly staticTexts?: readonly { x: number; y: number; className: string; text: string }[];
  readonly frame: (t: number) => KineticFrameOutput;
}

const TAU = 2 * Math.PI;
const MARKER_RADIUS = 3.45;

const clamp01 = (value: number, min = 0, max = 1): number => Math.min(max, Math.max(min, value));
const wrap = (value: number, period = 1): number => ((value % period) + period) % period;
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (t: number): number => t * t * (3 - 2 * t);
const fmt = (value: number): number => Number(value.toFixed(2));

type Pt = readonly [number, number];

const polar = (x: number, y: number, radius: number, angle: number): Pt => [
  x + Math.cos(angle) * radius,
  y + Math.sin(angle) * radius,
];
const mixPoint = (a: Pt, b: Pt, t: number): Pt => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const xy = ([x, y]: Pt): string => `${fmt(x)} ${fmt(y)}`;
const pathFromPoints = (points: readonly Pt[], closed = false): string =>
  `M${points.map(xy).join('L')}${closed ? 'Z' : ''}`;
const sampleCurve = (point: (t: number) => Pt, start: number, end: number, count: number): Pt[] =>
  Array.from({ length: count + 1 }, (_, index) => point(mix(start, end, index / count)));
const arcPath = (x: number, y: number, radius: number, start: number, end: number): string =>
  `M${xy(polar(x, y, radius, start))}A${radius} ${radius} 0 ${end - start > Math.PI ? 1 : 0} 1 ${xy(polar(x, y, radius, end))}`;
const dotAttrs = ([x, y]: Pt, radius = MARKER_RADIUS): KineticPartValues => ({
  cx: fmt(x),
  cy: fmt(y),
  r: fmt(radius),
});

function alongRoute(route: readonly Pt[], progress: number): Pt {
  const segment = Math.floor(progress);
  const a = route[wrap(segment, route.length)]!;
  const b = route[wrap(segment + 1, route.length)]!;
  return mixPoint(a, b, progress - segment);
}

function routeTrace(route: readonly Pt[], progress: number, trail: number): string {
  const start = progress - trail;
  const points: Pt[] = [alongRoute(route, start)];
  for (let index = Math.floor(progress) - Math.ceil(trail) + 1; index <= Math.floor(progress); index += 1) {
    points.push(alongRoute(route, Math.max(start, index)));
  }
  points.push(alongRoute(route, progress));
  return pathFromPoints(points);
}

const infinityCurve = (t: number): Pt => {
  const angle = t * TAU;
  return [48 + 31.5 * Math.sin(angle), 36 + 18.7 * Math.sin(angle) * Math.cos(angle)];
};

const radarTargets = [
  { phase: 0.15, distance: 14 },
  { phase: 0.43, distance: 16 },
  { phase: 0.78, distance: 13 },
].map(({ phase, distance }) => {
  const [x, y] = polar(48, 36, distance, phase * TAU - TAU / 4);
  return { phase, x, y };
});

const stair = Array.from({ length: 5 }, (_, index) => ({
  x: 10 + index * 14,
  y: 63 - index * 10,
}));
const stairPath = pathFromPoints(
  stair.flatMap(({ x, y }): Pt[] => [
    [x, y],
    [x + 14, y],
  ]),
);
const stairLength = stair.length * 14 + (stair.length - 1) * 10;

function roundedPolygonRadius(angle: number, sides: number, rotation: number): number {
  const sector = TAU / sides;
  const half = sector / 2;
  const margin = half - Math.abs(wrap(angle - rotation + half, sector) - half);
  const rounding = 0.23;
  const distance = margin < rounding ? (rounding ** 2 + margin ** 2) / (2 * rounding) : margin;
  return (26 * Math.cos(half)) / Math.cos(half - distance);
}

const spiralCurve = (t: number): Pt =>
  polar(48, 38, 1.6 + 27.4 * t, -TAU / 4 + (t - 1) * 2.25 * TAU);

const gridPoints: Pt[] = [24, 40, 56, 72].flatMap((x) =>
  [12, 28, 44, 60].map((y): Pt => [x, y]),
);
const searchRoute: Pt[] = [
  [72, 12], [72, 28], [72, 44], [72, 60], [56, 60], [40, 60], [24, 60], [24, 44],
  [40, 44], [56, 44], [56, 28], [40, 28], [24, 28], [24, 12], [40, 12], [56, 12],
];

const cubeVertices: Pt[] = [
  [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
  [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1],
].map(([x, y, z]): Pt => [48 + 22.5 * (x! - y!), 37 + 13 * (x! + y! - 2 * z!)]);

const cubeRoute: Pt[] = [0, 1, 2, 3, 0, 4, 5, 6, 7, 4, 5, 1, 2, 6, 7, 3].map(
  (idx) => cubeVertices[idx]!,
);

const dialStart = (144 * Math.PI) / 180;
const dialEnd = (396 * Math.PI) / 180;
const dialPath = arcPath(48, 39, 26.5, dialStart, dialEnd);
const dialTicksPath = Array.from({ length: 11 }, (_, index) => {
  const angle = mix(dialStart, dialEnd, index / 10);
  return pathFromPoints([polar(48, 39, 21, angle), polar(48, 39, 23, angle)]);
}).join('');

const TRACE_AND_DOT: KineticLoaderModel['dynamicParts'] = [
  { part: 'trace', tag: 'path', className: 'kw-kl-trace' },
  { part: 'dot', tag: 'circle', className: 'kw-kl-dot' },
];

export const KINETIC_LOADER_MODELS: readonly KineticLoaderModel[] = [
  {
    id: '01',
    name: 'SYNCING',
    group: 'mechanics',
    period: 1.18,
    still: 0.87,
    curve: 'Linear rotation · sinusoidal arc',
    degrees: '2 · angle and arc length',
    staticCircles: [{ cx: 48, cy: 36, r: 23.5, className: 'kw-kl-track' }],
    dynamicParts: TRACE_AND_DOT,
    frame: (t) => {
      const end = t * TAU - TAU / 4;
      const span = TAU * (0.29 + 0.14 * Math.sin(TAU * t));
      return {
        trace: { d: arcPath(48, 36, 23.5, end - span, end) },
        dot: dotAttrs(polar(48, 36, 23.5, end)),
      };
    },
  },
  {
    id: '02',
    name: 'PROCESSING',
    group: 'mechanics',
    period: 1.92,
    still: 0.73,
    curve: 'Periodic parametric curve',
    degrees: '1 · position along lemniscate',
    staticPaths: [{ d: pathFromPoints(sampleCurve(infinityCurve, 0, 1, 80), true), className: 'kw-kl-track' }],
    dynamicParts: TRACE_AND_DOT,
    frame: (t) => ({
      trace: { d: pathFromPoints(sampleCurve(infinityCurve, t - 0.2, t, 24)) },
      dot: dotAttrs(infinityCurve(t)),
    }),
  },
  {
    id: '03',
    name: 'BUFFERING',
    group: 'mechanics',
    period: 1.58,
    still: 0.4,
    curve: 'Parabolic flight · spring rebound',
    degrees: '1 · axial displacement',
    dynamicParts: TRACE_AND_DOT,
    frame: (t) => {
      const contact = 0.34;
      const release = 0.65;
      const impact = clamp01((t - contact) / (release - contact));
      const compression = 20 * Math.sin(Math.PI * impact) ** 1.15;
      const top = 17.5 + compression;
      const coils: Pt[] = [48, 60.5, 35.5, 60.5, 35.5, 60.5, 35.5, 48].map((x, index, list) => [
        x,
        mix(top, 62, index / (list.length - 1)),
      ]);
      const flight = clamp01(wrap(t - release) / (1 - release + contact));
      const lift = 4 * 9.5 * flight * (1 - flight);
      const cap = pathFromPoints([[34, top], [62, top]]);
      return {
        trace: { d: cap + pathFromPoints(coils) },
        dot: dotAttrs([48, top - MARKER_RADIUS - lift]),
      };
    },
  },
  {
    id: '04',
    name: 'CONNECTING',
    group: 'mechanics',
    period: 1.36,
    still: 0.82,
    curve: 'Linear sweep · periodic pulse',
    degrees: '2 · scan position and pulse offset',
    staticPaths: [{ d: 'M6 42H90', className: 'kw-kl-track' }],
    dynamicParts: TRACE_AND_DOT,
    frame: (t) => {
      const peak = 49 + 9 * Math.sin(TAU * t);
      const points: Pt[] = [
        [9, 42], [peak - 15, 42], [peak - 10, 42], [peak - 7, 38], [peak - 4, 42],
        [peak - 2, 46], [peak, 19], [peak + 3, 53], [peak + 6, 42], [peak + 9, 42],
        [peak + 15, 36.5], [peak + 20, 42], [90, 42],
      ];
      const x = mix(9, 90, t);
      const rightIdx = Math.max(1, points.findIndex(([px], idx) => idx > 0 && px >= x));
      const a = points[rightIdx - 1]!;
      const b = points[rightIdx]!;
      const denom = b[0] - a[0] || 1;
      const y = mix(a[1], b[1], (x - a[0]) / denom);
      return {
        trace: { d: pathFromPoints(points) },
        dot: dotAttrs([x, y], MARKER_RADIUS * (0.65 + 0.35 * Math.sin(Math.PI * t))),
      };
    },
  },
  {
    id: '05',
    name: 'UNPACKING',
    group: 'mechanics',
    period: 2.66,
    still: 0.43,
    curve: 'Smoothstep around alternating hinges',
    degrees: '3 · relative hinge angles',
    dynamicParts: TRACE_AND_DOT,
    frame: (t) => {
      const fold = smooth(clamp01((0.5 - Math.abs(t - 0.5)) / 0.42));
      const points: Pt[] = [[0, 0]];
      const link = 17.5;
      for (const angle of [-TAU / 8, TAU / 8, (3 * TAU) / 8, (5 * TAU) / 8]) {
        const [px, py] = points[points.length - 1]!;
        points.push(polar(px, py, link, angle * fold));
      }
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      const dx = 48 - (Math.min(...xs) + Math.max(...xs)) / 2;
      const dy = 40 - (Math.min(...ys) + Math.max(...ys)) / 2;
      const centered: Pt[] = points.map(([x, y]) => [x + dx, y + dy]);
      return {
        trace: { d: pathFromPoints(centered) },
        dot: dotAttrs(centered[centered.length - 1]!),
      };
    },
  },
  {
    id: '06',
    name: 'SCANNING',
    group: 'mechanics',
    period: 1.8,
    still: 0.42,
    curve: 'Linear sweep · exponential decay',
    degrees: '1 · scan angle',
    staticCircles: [
      { cx: 48, cy: 36, r: 25, className: 'kw-kl-track' },
      ...radarTargets.map(({ x, y }) => ({ cx: fmt(x), cy: fmt(y), r: 1.4, className: 'kw-kl-grid-point' })),
    ],
    staticPaths: [{ d: 'M48 16V21M48 51V56M28 36H33M63 36H68', className: 'kw-kl-track kw-kl-ticks' }],
    dynamicParts: TRACE_AND_DOT,
    frame: (t) => {
      let target = radarTargets[radarTargets.length - 1]!;
      for (const item of radarTargets) {
        if (t >= item.phase) target = item;
      }
      const age = wrap(t - target.phase);
      const tip = polar(48, 36, 21.6, t * TAU - TAU / 4);
      return {
        trace: { d: pathFromPoints([[48, 36], tip]) },
        dot: {
          ...dotAttrs([target.x, target.y], 2.9 + 0.55 * Math.exp(-12 * age)),
          opacity: fmt(0.45 + 0.55 * Math.exp(-8 * age)),
        },
      };
    },
  },
  {
    id: '07',
    name: 'RETRYING',
    group: 'dynamics',
    period: 1.78,
    still: 0.78,
    curve: 'Parabolic flight · elastic contact',
    degrees: '1 · vertical displacement',
    staticPaths: [{ d: 'M18 64V56M78 56V64', className: 'kw-kl-trace' }],
    dynamicParts: TRACE_AND_DOT,
    frame: (t) => {
      const contact = 0.69;
      const airborne = clamp01(t / contact);
      const push = 10 * Math.sin(Math.PI * clamp01((t - contact) / (1 - contact)));
      const apex = 4 * 43 * airborne * (1 - airborne);
      return {
        trace: { d: `M18 56Q48 ${fmt(56 + 2 * push)} 78 56` },
        dot: dotAttrs([48, 56 + push - apex - MARKER_RADIUS]),
      };
    },
  },
  {
    id: '08',
    name: 'UPLOADING',
    group: 'dynamics',
    period: 2.85,
    still: 0.58,
    curve: 'Parabolic hops · stepped contact',
    degrees: '2 · horizontal and vertical position',
    staticPaths: [{ d: stairPath, className: 'kw-kl-track' }],
    dynamicParts: [
      { part: 'trace', tag: 'path', className: 'kw-kl-trace', attrs: { d: stairPath } },
      { part: 'dot', tag: 'circle', className: 'kw-kl-dot' },
    ],
    frame: (t) => {
      const jump = Math.min(4, t / 0.196);
      const landed = Math.floor(jump);
      const next = Math.min(landed + 1, stair.length - 1);
      const u = jump - landed;
      const lift = 4 * 11 * u * (1 - u);
      const x = mix(stair[landed]!.x, stair[next]!.x, u) + 7;
      const y = mix(stair[landed]!.y, stair[next]!.y, u) - lift - MARKER_RADIUS;
      const fade = t > 0.88 ? 1 - smooth((t - 0.88) / 0.12) : smooth(clamp01(t / 0.065));
      const lit = 14 + landed * 24;
      return {
        trace: { 'stroke-dasharray': `${lit} ${stairLength}` },
        dot: { ...dotAttrs([x, y]), opacity: fmt(fade) },
      };
    },
  },
  {
    id: '09',
    name: 'RENDERING',
    group: 'dynamics',
    period: 3.45,
    still: 0.35,
    curve: 'Smoothstep radial interpolation',
    degrees: '2 · contour shape and position',
    dynamicParts: TRACE_AND_DOT,
    frame: (t) => {
      const shape = t * 3;
      const contour = (angle: number): Pt => {
        const radii = [
          24,
          roundedPolygonRadius(angle, 3, 0.23),
          roundedPolygonRadius(angle, 4, 0),
          24,
        ];
        const from = Math.min(2, Math.floor(shape));
        const radius = mix(radii[from]!, radii[from + 1]!, smooth(shape - from));
        return polar(48, 36, radius, angle);
      };
      return {
        trace: { d: pathFromPoints(sampleCurve(contour, 0, TAU, 72), true) },
        dot: dotAttrs(contour(TAU * t - TAU / 4)),
      };
    },
  },
  {
    id: '10',
    name: 'CALIBRATING',
    group: 'dynamics',
    period: 2.26,
    still: 0.09,
    curve: 'Harmonic shuttle · elastic midpoint',
    degrees: '2 · bead travel and beam deflection',
    staticPaths: [{ d: 'M11 33V45M85 33V45', className: 'kw-kl-trace' }],
    dynamicParts: TRACE_AND_DOT,
    frame: (t) => {
      const position = Math.cos(TAU * t);
      const x = 48 - 31.5 * position;
      const impact = Math.exp(-18 * position ** 2);
      const bend = 8.5 * impact - 2.6 * (1 - impact) * Math.sin(2 * TAU * t);
      const u = (x - 11) / 74;
      const y = 39 + 4 * bend * u * (1 - u) - 25 * Math.abs(position) ** 0.85 - MARKER_RADIUS;
      return {
        trace: { d: `M11 39Q48 ${fmt(39 + 2 * bend)} 85 39` },
        dot: dotAttrs([x, y]),
      };
    },
  },
  {
    id: '11',
    name: 'INSTALLING',
    group: 'dynamics',
    period: 2.78,
    still: 0.41,
    curve: 'Staggered falls · synchronized reset',
    degrees: '6 · independent pivot angles',
    staticPaths: [{ d: 'M6 51H91V28', className: 'kw-kl-track' }],
    dynamicParts: TRACE_AND_DOT,
    frame: (t) => {
      const dominos = Array.from({ length: 6 }, (_, index) => {
        const base: Pt = [19.5 + 10.8 * index, 50];
        const fall = clamp01((t - 0.23 - 0.067 * index) / 0.18);
        const reset = 1 - smooth(clamp01((t - 0.77) / 0.18));
        const lean = (index === 5 ? 0.68 : 1.11) * fall ** 1.75 * reset;
        return pathFromPoints([base, polar(base[0], base[1], 26.5, lean - TAU / 4)]);
      }).join('');
      const roll = smooth(clamp01(t / 0.23));
      const reset = smooth(clamp01((t - 0.68) / 0.26));
      const x = 7.5 + 8.4 * roll * (1 - reset);
      const rebound = t > 0.23 && t < 0.41 ? 2.4 * Math.sin((Math.PI * (t - 0.23)) / 0.18) : 0;
      return {
        trace: { d: dominos },
        dot: dotAttrs([x, 50 - MARKER_RADIUS - rebound]),
      };
    },
  },
  {
    id: '12',
    name: 'COMPRESSING',
    group: 'dynamics',
    period: 2.15,
    still: 0.57,
    curve: 'Inward acceleration · outward release',
    degrees: '1 · spiral radius and coupled angle',
    staticPaths: [{ d: pathFromPoints(sampleCurve(spiralCurve, 0, 1, 108)), className: 'kw-kl-track' }],
    dynamicParts: TRACE_AND_DOT,
    frame: (t) => {
      const impact = 0.73;
      const inward = t < impact;
      const progress = inward ? t / impact : (t - impact) / (1 - impact);
      const position = inward ? 1 - 0.98 * progress ** 1.58 : 1 - 0.98 * (1 - progress) ** 2;
      const trail = inward
        ? 0.47 * (1 - smooth(clamp01((progress - 0.68) / 0.32)))
        : -0.36 * Math.sin(Math.PI * progress);
      return {
        trace: { d: pathFromPoints(sampleCurve(spiralCurve, clamp01(position + trail), position, 44)) },
        dot: dotAttrs(spiralCurve(position), 2.65 + 0.8 * position),
      };
    },
  },
  {
    id: '13',
    name: 'PAIRING',
    group: 'signals',
    period: 2.1,
    still: 0.33,
    curve: 'Phase-offset sinusoidal breathing',
    degrees: '3 · concentric radii',
    dynamicParts: [
      { part: 'outer', tag: 'circle', className: 'kw-kl-track', attrs: { cx: 48, cy: 36 } },
      { part: 'middle', tag: 'circle', className: 'kw-kl-trace', attrs: { cx: 48, cy: 36 } },
      { part: 'inner', tag: 'circle', className: 'kw-kl-trace', attrs: { cx: 48, cy: 36 } },
      { part: 'dot', tag: 'circle', className: 'kw-kl-dot' },
    ],
    frame: (t) => {
      const phase = TAU * t;
      return {
        outer: { r: fmt(29 + 2.5 * Math.sin(phase - 1.6)) },
        middle: {
          r: fmt(23 + 2.5 * Math.sin(phase - 0.8)),
          opacity: fmt(0.46 + 0.27 * Math.cos(phase - 0.8)),
        },
        inner: {
          r: fmt(15 + 2.3 * Math.sin(phase)),
          opacity: fmt(0.8 + 0.2 * Math.cos(phase)),
        },
        dot: dotAttrs([48, 36], 3.7 + 0.65 * Math.sin(phase + 0.4)),
      };
    },
  },
  {
    id: '14',
    name: 'SEARCHING',
    group: 'signals',
    period: 3.24,
    still: 0.31,
    curve: 'Smoothstep hops · waypoint dwell',
    degrees: '2 · grid coordinates',
    staticCircles: gridPoints.map(([x, y]) => ({ cx: x, cy: y, r: 1.06, className: 'kw-kl-grid-point' })),
    dynamicParts: TRACE_AND_DOT,
    frame: (t) => {
      const step = t * searchRoute.length;
      const waypoint = Math.floor(step);
      const position = waypoint + smooth(clamp01((step - waypoint) * 1.48));
      return {
        trace: { d: routeTrace(searchRoute, position, 3.5) },
        dot: dotAttrs(alongRoute(searchRoute, position)),
      };
    },
  },
  {
    id: '15',
    name: 'BALANCING',
    group: 'signals',
    period: 2.63,
    still: 0.37,
    curve: 'Harmonic travel · damped phase lag',
    degrees: '2 · bead position and beam angle',
    staticPaths: [{ d: 'M48 39L39 55H57Z', className: 'kw-kl-trace' }],
    dynamicParts: TRACE_AND_DOT,
    frame: (t) => {
      const phase = TAU * t;
      const angle = 0.205 * Math.sin(phase - 0.24);
      const travel = 28 * Math.sin(phase);
      const [x, y] = polar(48, 39, travel, angle);
      return {
        trace: { d: pathFromPoints([polar(48, 39, -37, angle), polar(48, 39, 37, angle)]) },
        dot: dotAttrs(polar(x, y, MARKER_RADIUS + 1.1, angle - TAU / 4)),
      };
    },
  },
  {
    id: '16',
    name: 'BUILDING',
    group: 'signals',
    period: 3.85,
    still: 0.39,
    curve: 'Linear traversal along projected edges',
    degrees: '1 · position on edge circuit',
    staticPaths: [
      {
        d:
          pathFromPoints([cubeVertices[1]!, cubeVertices[0]!, cubeVertices[3]!]) +
          pathFromPoints([cubeVertices[0]!, cubeVertices[4]!]),
        className: 'kw-kl-track',
      },
      {
        d:
          pathFromPoints(cubeVertices.slice(4), true) +
          pathFromPoints([
            cubeVertices[5]!,
            cubeVertices[1]!,
            cubeVertices[2]!,
            cubeVertices[3]!,
            cubeVertices[7]!,
          ]) +
          pathFromPoints([cubeVertices[2]!, cubeVertices[6]!]),
        className: 'kw-kl-trace',
        opacity: 0.78,
      },
    ],
    dynamicParts: TRACE_AND_DOT,
    frame: (t) => {
      const position = t * cubeRoute.length;
      return {
        trace: { d: routeTrace(cubeRoute, position, 1.65) },
        dot: dotAttrs(alongRoute(cubeRoute, position)),
      };
    },
  },
  {
    id: '17',
    name: 'DECODING',
    group: 'signals',
    period: 2.2,
    still: 0.51,
    curve: 'Travelling sines · crossing handoff',
    degrees: '2 · wave phase and scan position',
    dynamicParts: [
      { part: 'forward', tag: 'path', className: 'kw-kl-trace' },
      { part: 'reverse', tag: 'path', className: 'kw-kl-trace', attrs: { opacity: 0.54 } },
      { part: 'dot', tag: 'circle', className: 'kw-kl-dot' },
    ],
    frame: (t) => {
      const offset = (x: number) => 12.4 * Math.sin(((x - 10) * TAU) / 51 - TAU * t);
      const strand = (sign: number) =>
        pathFromPoints(sampleCurve((x) => [x, 36 + sign * offset(x)], 10, 86, 54));
      const step = t * 3;
      const segment = Math.floor(step);
      const x = 10 + (segment + smooth(step - segment)) * (76 / 3);
      return {
        forward: { d: strand(1) },
        reverse: { d: strand(-1) },
        dot: {
          ...dotAttrs([x, 36 - Math.abs(offset(x))]),
          opacity: fmt(0.58 + 0.42 * Math.sin(Math.PI * t)),
        },
      };
    },
  },
  {
    id: '18',
    name: 'DOWNLOADING',
    group: 'signals',
    period: 3.6,
    still: 0.34,
    curve: 'Harmonic sweep · modulated rate',
    degrees: '1 · coupled speed reading and angle',
    staticPaths: [
      { d: dialPath, className: 'kw-kl-track' },
      { d: dialTicksPath, className: 'kw-kl-track kw-kl-ticks' },
    ],
    dynamicParts: [
      { part: 'fill', tag: 'path', className: 'kw-kl-trace', attrs: { pathLength: 100, d: dialPath } },
      { part: 'trace', tag: 'path', className: 'kw-kl-trace' },
      { part: 'dot', tag: 'circle', className: 'kw-kl-dot' },
      { part: 'readout', tag: 'text', className: 'kw-kl-reading', attrs: { x: 48, y: 55.5 } },
    ],
    staticTexts: [{ x: 48, y: 63.4, className: 'kw-kl-reading-unit', text: 'MB/S' }],
    frame: (t) => {
      const phase = TAU * t;
      const rate =
        0.11 +
        0.835 * (0.5 - 0.5 * Math.cos(phase)) +
        0.045 * Math.sin(phase * 2 - 0.6) * Math.sin(phase);
      const angle = mix(dialStart, dialEnd, rate);
      return {
        fill: { 'stroke-dasharray': `${fmt(rate * 100)} 100` },
        trace: { d: pathFromPoints([[48, 39], polar(48, 39, 22.1, angle)]) },
        dot: dotAttrs(polar(48, 39, 26.5, angle)),
        readout: { text: (rate * 100).toFixed(1) },
      };
    },
  },
];

function exportCssValue(key: string, value: string | number): string {
  if (key === 'd') return `path("${value}")`;
  if (key === 'cx' || key === 'cy' || key === 'r') return `${value}px`;
  return String(value);
}

export function exportLoaderCssKeyframes(
  loaderId: string,
  options?: { speed?: number; steps?: number },
): string {
  const normalized = loaderId.trim().padStart(2, '0');
  const model = KINETIC_LOADER_MODELS.find(
    (item) => item.id === normalized || item.name.toLowerCase() === loaderId.trim().toLowerCase(),
  );
  if (!model) {
    throw new Error(`Unknown industrial kinetic loader: ${loaderId}`);
  }

  const steps = Math.max(8, Math.min(128, Math.round(options?.steps ?? 64)));
  const speed = Math.max(0.25, Math.min(2.5, Number(options?.speed ?? 1) || 1));
  const scope = `kinetic-loader-${model.id}`;
  const duration = `${(model.period / speed).toFixed(3)}s`;
  const frames = Array.from({ length: steps + 1 }, (_, index) =>
    model.frame(wrap(model.still + index / steps)),
  );

  const lines: string[] = [
    `/* Industrial Kinetic Loader ${model.id} · ${model.name} (${steps} sampled frames) */`,
    `.${scope} .trace, .${scope} .track { fill: none; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }`,
  ];

  for (const partDef of model.dynamicParts) {
    const part = partDef.part;
    const animName = `${scope}-${part}`;
    const samples = frames.map((frame) => frame[part] ?? {});
    const first = samples[0] ?? {};

    if (Object.hasOwn(first, 'text')) {
      lines.push(
        `@keyframes ${animName} { to { transform: translateY(-${10 * steps}px); } }`,
        `.${scope} [data-part="${part}"] { animation: ${animName} ${duration} steps(${steps}, end) infinite; }`,
      );
      continue;
    }

    const varyingKeys = Object.keys(first).filter((key) =>
      samples.some((sample) => sample[key] !== first[key]),
    );
    if (varyingKeys.length === 0) continue;

    const keyframeLines = samples.map((sample, idx) => {
      const decls = varyingKeys
        .map((key) => `${key}: ${exportCssValue(key, sample[key]!)};`)
        .join(' ');
      return `  ${((idx * 100) / steps).toFixed(4)}% { ${decls} }`;
    });

    lines.push(
      `@keyframes ${animName} {\n${keyframeLines.join('\n')}\n}`,
      `.${scope} [data-part="${part}"] { animation: ${animName} ${duration} linear infinite; }`,
    );
  }

  lines.push(
    `@media (prefers-reduced-motion: reduce) { .${scope} [data-part] { animation: none; } }`,
  );

  return lines.join('\n');
}
