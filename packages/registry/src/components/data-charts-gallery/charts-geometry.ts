import { CHARTS, CONTOUR_VERTICES, HOURS, TOTAL, type ChartKey } from './data-charts-data.js';

export type Point = readonly [number, number];
export interface Mark { points: readonly Point[]; anchor: Point; opacity: number }
export type Frame = readonly Mark[];
export const VERTICES = CONTOUR_VERTICES;
export const PLOT = { width: 720, height: 380, left: 58, top: 40, right: 686, bottom: 342 } as const;
const width = PLOT.right - PLOT.left;
const height = PLOT.bottom - PLOT.top;
const step = width / HOURS.length;
const cx = PLOT.width / 2;
const cy = PLOT.height / 2;
const tau = Math.PI * 2;
const yByHour = HOURS.map(({ visitors }) => PLOT.bottom - height * visitors / 10000);
const linePoints = yByHour.map((y, hour) => [PLOT.left + (hour + .5) * step, y] as const);
export const LINE_PATH = linePoints.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join(' ');
export const AREA_PATH = LINE_PATH + ` L${linePoints.at(-1)![0]} ${PLOT.bottom} L${linePoints[0]![0]} ${PLOT.bottom} Z`;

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
function roundedRect(x: number, y: number, w: number, h: number, radius: number, opacity = 1) {
  const r = Math.min(radius, w / 2, h / 2);
  const corners = [[x + w - r, y + r], [x + w - r, y + h - r], [x + r, y + h - r], [x + r, y + r]] as const;
  const outline: Point[] = [[x + w / 2, y]];
  corners.forEach(([cx, cy], corner) => {
    for (let i = 0; i <= 6; i++) {
      const a = (corner - 1 + i / 6) * Math.PI / 2;
      outline.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  });
  return mark(outline, [x + w / 2, y], opacity);
}
function circle(x: number, y: number, r: number) {
  return mark(Array.from({ length: VERTICES }, (_, i) =>
    [x + Math.sin(i * tau / VERTICES) * r, y - Math.cos(i * tau / VERTICES) * r]), [x, y - r]);
}
function polar(angle: number, radius: number, centerY: number): Point {
  return [cx + Math.sin(angle) * radius, centerY - Math.cos(angle) * radius];
}
function sector(start: number, end: number, inner: number, outer: number, centerY: number) {
  const angles = Array.from({ length: 17 }, (_, i) => start + (end - start) * i / 16);
  return mark([...angles.map(a => polar(a, outer, centerY)), ...angles.reverse().map(a => polar(a, inner, centerY))],
    polar((start + end) / 2, outer, centerY));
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
  let x: number = PLOT.left, y: number = PLOT.top;
  let w = width, h = height, remaining = TOTAL, start = 0;
  while (start < bySize.length) {
    const vertical = w >= h;
    const breadth = vertical ? w : h, length = vertical ? h : w;
    let end = start, weight = 0, ratio = Infinity;
    while (end < bySize.length) {
      const sum = weight + bySize[end]!.visitors;
      const size = breadth * sum / remaining;
      const row = bySize.slice(start, end + 1);
      const nextRatio = Math.max(...row.map((item) => {
        const extent = length * item.visitors / sum;
        return Math.max(size / extent, extent / size);
      }));
      if (end > start && nextRatio > ratio) break;
      end++;
      weight = sum;
      ratio = nextRatio;
    }
    const size = breadth * weight / remaining;
    let cursor = vertical ? y : x;
    for (const item of bySize.slice(start, end)) {
      const extent = length * item.visitors / weight;
      result[item.hour] = vertical
        ? roundedRect(x + 2, cursor + 2, size - 4, extent - 4, 8)
        : roundedRect(cursor + 2, y + 2, extent - 4, size - 4, 8);
      cursor += extent;
    }
    if (vertical) { x += size; w -= size; }
    else { y += size; h -= size; }
    start = end;
    remaining -= weight;
  }
  return result;
}

function makeFrame(key: ChartKey): Frame {
  if (key === 'bubbles') return bubbles();
  if (key === 'beeswarm') return beeswarm();
  if (key === 'treemap') return treemap();
  let accumulated = 0;
  return HOURS.map(({ hour, visitors }) => {
    const [x, y] = linePoints[hour]!;
    const fraction = visitors / 10000;
    const before = accumulated;
    accumulated += visitors;
    switch (key) {
      case 'column': return roundedRect(x - step * .31, y, step * .62, PLOT.bottom - y, step * .31);
      case 'line':
      case 'area': return circle(x, y, 5.6);
      case 'rose':
      case 'radial': {
        const angle = (hour + .5) / 24 * tau;
        const half = key === 'rose' ? tau / 48 - .018 : .035;
        const inner = key === 'rose' ? 26 : 29;
        return sector(angle - half, angle + half, inner, Math.max(inner + 8, 26 + 122 * fraction), cy + 4);
      }
      case 'donut': return sector(tau * before / TOTAL + .008, tau * accumulated / TOTAL - .008, 94, 142, cy);
      case 'heatmap': {
        const gap = 10, w = (width - gap * 5) / 6, h = (height - gap * 3) / 4;
        return roundedRect(PLOT.left + hour % 6 * (w + gap), PLOT.top + Math.floor(hour / 6) * (h + gap), w, h, 10,
          .36 + fraction / .94 * .64);
      }
      case 'ranked': {
        const rank = bySize.findIndex(d => d.hour === hour), h = height / 24;
        return roundedRect(PLOT.left, PLOT.top + (rank + .16) * h, fraction * (width - 38), h * .68, h * .34);
      }
      case 'waterfall': {
        const top = PLOT.bottom - accumulated / 125000 * height;
        return roundedRect(x - step * .29, top, step * .58, Math.max(5, visitors / 125000 * height), 3.5);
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
