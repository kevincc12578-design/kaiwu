import { CHARTS, CONTOUR_VERTICES, HOURS, TOTAL, type ChartKey } from './data-charts-data.js';

export type Point = readonly [number, number];
export interface Mark { points: readonly Point[]; anchor: Point; opacity: number }
export type Frame = readonly Mark[];
export const VERTICES = CONTOUR_VERTICES;
export const PLOT = { width: 720, height: 320, left: 42, top: 24, right: 684, bottom: 282 } as const;
const width = PLOT.right - PLOT.left;
const height = PLOT.bottom - PLOT.top;
const step = width / HOURS.length;
const cx = (PLOT.left + PLOT.right) / 2;
const cy = (PLOT.top + PLOT.bottom) / 2;
const tau = Math.PI * 2;

/** Sample equal distances along a closed boundary, clockwise in screen coordinates. */
export function sampleClosedContour(outline: readonly Point[]): Point[] {
  const area = outline.reduce((sum, [x, y], i) => {
    const [nx, ny] = outline[(i + 1) % outline.length]!;
    return sum + x * ny - nx * y;
  }, 0);
  const ring = area < 0 ? [...outline].reverse() : outline;
  const lengths = ring.map(([x, y], i) => {
    const next = ring[(i + 1) % ring.length]!;
    return Math.hypot(next[0] - x, next[1] - y);
  });
  const perimeter = lengths.reduce((sum, length) => sum + length, 0);
  let edge = 0, covered = 0;
  return Array.from({ length: VERTICES }, (_, i) => {
    const distance = perimeter * i / VERTICES;
    while (edge < ring.length - 1 && covered + lengths[edge]! < distance) covered += lengths[edge++]!;
    const a = ring[edge]!, b = ring[(edge + 1) % ring.length]!;
    return mixPoint(a, b, lengths[edge] ? (distance - covered) / lengths[edge]! : 0);
  });
}

const mixPoint = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
function mark(outline: Point[], anchor: Point, opacity = 1): Mark {
  return { points: sampleClosedContour(outline), anchor, opacity };
}
function rect(x: number, y: number, w: number, h: number, anchor: Point = [x + w / 2, y + h / 2], opacity = 1) {
  return mark([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], anchor, opacity);
}
function circle(x: number, y: number, r: number) {
  return mark(Array.from({ length: VERTICES }, (_, i) =>
    [x + Math.sin(i * tau / VERTICES) * r, y - Math.cos(i * tau / VERTICES) * r]), [x, y]);
}
function polar(angle: number, radius: number): Point { return [cx + Math.sin(angle) * radius, cy - Math.cos(angle) * radius]; }
function sector(start: number, end: number, inner: number, outer: number) {
  const angles = Array.from({ length: 17 }, (_, i) => start + (end - start) * i / 16);
  return mark([...angles.map(a => polar(a, outer)), ...angles.reverse().map(a => polar(a, inner))],
    polar((start + end) / 2, (inner + outer) / 2));
}

const bySize = [...HOURS].sort((a, b) => b.visitors - a.visitors || a.hour - b.hour);
const volumeX = (value: number) => PLOT.left + 12 + value / 10000 * (width - 24);

function beeswarm(): Mark[] {
  const radius = 9;
  const placed: Point[] = [];
  return HOURS.map(({ visitors }) => {
    const x = volumeX(visitors);
    const near = placed.filter(p => Math.abs(x - p[0]) < 2 * radius + 2);
    const candidates = [cy, ...near.flatMap(p => {
      const offset = Math.sqrt((2 * radius + 2) ** 2 - (x - p[0]) ** 2);
      return [p[1] - offset, p[1] + offset];
    })].sort((a, b) => Math.abs(a - cy) - Math.abs(b - cy));
    const y = candidates.find(y => near.every(p => Math.hypot(x - p[0], y - p[1]) >= radius * 2 + 1.99))!;
    placed.push([x, y]);
    return circle(x, y, radius);
  });
}

function bubbles(): Mark[] {
  const packed: { x: number; y: number; r: number; hour: number }[] = [];
  for (const { hour, visitors } of bySize) {
    const r = Math.sqrt(visitors / Math.PI);
    let best = Infinity, x = 0, y = 0;
    for (const p of packed) {
      for (let i = 0; i < 64; i++) {
        const angle = i * tau / 64, distance = p.r + r + 3;
        const nx = p.x + Math.cos(angle) * distance, ny = p.y + Math.sin(angle) * distance;
        const cost = nx * nx + ny * ny * 2.8;
        if (cost >= best || packed.some(q => Math.hypot(nx - q.x, ny - q.y) < r + q.r + 2.99)) continue;
        best = cost; x = nx; y = ny;
      }
    }
    packed.push({ x, y, r, hour });
  }
  const left = Math.min(...packed.map(p => p.x - p.r)), right = Math.max(...packed.map(p => p.x + p.r));
  const top = Math.min(...packed.map(p => p.y - p.r)), bottom = Math.max(...packed.map(p => p.y + p.r));
  const scale = Math.min(width / (right - left), height / (bottom - top));
  return packed.sort((a, b) => a.hour - b.hour).map(p =>
    circle(cx + (p.x - (left + right) / 2) * scale, cy + (p.y - (top + bottom) / 2) * scale, p.r * scale));
}

function treemap(): Mark[] {
  const result: Mark[] = [];
  function divide(items: typeof bySize, total: number, x: number, y: number, w: number, h: number) {
    if (items.length === 1) {
      result[items[0]!.hour] = rect(x + 1, y + 1, w - 2, h - 2);
      return;
    }
    let split = 1, weight = items[0]!.visitors;
    while (split < items.length - 1 && Math.abs(weight + items[split]!.visitors - total / 2) < Math.abs(weight - total / 2)) {
      weight += items[split++]!.visitors;
    }
    const fraction = weight / total, wide = w >= h;
    const dw = wide ? w * fraction : w, dh = wide ? h : h * fraction;
    divide(items.slice(0, split), weight, x, y, dw, dh);
    divide(items.slice(split), total - weight, wide ? x + dw : x, wide ? y : y + dh, wide ? w - dw : w, wide ? h : h - dh);
  }
  divide(bySize, TOTAL, PLOT.left, PLOT.top, width, height);
  return result;
}

function makeFrame(key: ChartKey): Frame {
  if (key === 'bubbles') return bubbles();
  if (key === 'beeswarm') return beeswarm();
  if (key === 'treemap') return treemap();
  const ys = HOURS.map(d => PLOT.bottom - height * d.visitors / 10000);
  let accumulated = 0;
  return HOURS.map(({ hour, visitors }) => {
    const x = PLOT.left + (hour + 0.5) * step, y = ys[hour]!, fraction = visitors / 10000;
    const before = accumulated;
    accumulated += visitors;
    switch (key) {
      case 'column': return rect(x - step * .32, y, step * .64, PLOT.bottom - y, [x, y]);
      case 'line':
      case 'area': {
        const l = x - step / 2, r = x + step / 2;
        const yl = ((ys[hour - 1] ?? y) + y) / 2, yr = ((ys[hour + 1] ?? y) + y) / 2;
        const base: Point[] = key === 'line' ? [[r, yr + 5], [x, y + 5], [l, yl + 5]] : [[r, PLOT.bottom], [l, PLOT.bottom]];
        return mark([[l, yl], [x, y], [r, yr], ...base], [x, y]);
      }
      case 'rose':
      case 'radial': {
        const angle = (hour + .5) / 24 * tau, inner = key === 'rose' ? 20 : 41;
        const half = tau / 48 * (key === 'rose' ? .94 : .43);
        const outer = key === 'rose' ? Math.sqrt(inner ** 2 + fraction * (126 ** 2 - inner ** 2)) : inner + 85 * fraction;
        return sector(angle - half, angle + half, inner, outer);
      }
      case 'donut': return sector(tau * before / TOTAL + .006, tau * accumulated / TOTAL - .006, 69, 124);
      case 'heatmap': {
        const w = width / 6, h = height / 4;
        return rect(PLOT.left + hour % 6 * w + 2, PLOT.top + Math.floor(hour / 6) * h + 2, w - 4, h - 4,
          undefined, .21 + fraction * .79);
      }
      case 'ranked': {
        const rank = bySize.findIndex(d => d.hour === hour), h = height / 24;
        return rect(PLOT.left, PLOT.top + (rank + .12) * h, fraction * width, h * .76);
      }
      case 'waterfall': {
        const top = PLOT.bottom - accumulated / 125000 * height;
        return rect(x - step * .36, top, step * .72, visitors / 125000 * height, [x, top]);
      }
    }
  });
}

export const FRAMES = Object.fromEntries(CHARTS.map(chart => [chart.key, makeFrame(chart.key)])) as Record<ChartKey, Frame>;

/** Choose corresponding starting vertices at transition time, including interrupted morphs. */
export function alignFrame(from: Frame, to: Frame): Frame {
  return to.map((mark, hour) => {
    const source = from[hour]!.points;
    let best = Infinity, offset = 0;
    for (let shift = 0; shift < VERTICES; shift++) {
      let cost = 0;
      for (let i = 0; i < VERTICES; i++) {
        const a = source[i]!, b = mark.points[(i + shift) % VERTICES]!;
        cost += (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
      }
      if (cost < best) { best = cost; offset = shift; }
    }
    return { ...mark, points: source.map((_, i) => mark.points[(i + offset) % VERTICES]!) };
  });
}

export function interpolateFrame(from: Frame, to: Frame, progress: number): Frame {
  return from.map((start, i) => {
    const end = to[i]!, t = progress * progress * (3 - 2 * progress);
    return { anchor: mixPoint(start.anchor, end.anchor, t), opacity: start.opacity + (end.opacity - start.opacity) * t,
      points: start.points.map((p, j) => mixPoint(p, end.points[j]!, t)) };
  });
}

export function contourPath(points: readonly Point[]) {
  return points.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2)).join('') + 'Z';
}
