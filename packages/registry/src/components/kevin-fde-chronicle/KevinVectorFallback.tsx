import React, { useId } from 'react';
import { clamp } from '../../shared/hooks.js';

type Point = readonly [number, number];
const seq = (count: number) => Array.from({ length: count }, (_, i) => i);
const path = (points: Point[], close = false) =>
  points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ') + (close ? ' Z' : '');

function omegaPoint(x: number, z: number, spring: number): Point {
  const flange = clamp((Math.abs(x) - .42) / .46, 0, 1);
  const y = .68 * Math.exp(-((x / .43) ** 4)) - .34 + .18 * spring * flange * flange * (3 - 2 * flange);
  return [200 + 144 * x + 72 * z, 119 - 135 * y - 56 * z + 12 * x];
}

function OmegaWire({ residual }: { residual: number }) {
  const spring = clamp(residual / 2.2, -1, 1);
  const section = (z: number, s: number) => seq(61).map((i) => omegaPoint(-.88 + 1.76 * i / 60, z, s));
  return <g fill="none" strokeLinejoin="round">
    <path d={path(section(.54, spring).concat(section(-.54, spring).reverse()), true)} fill="var(--kf-midnight)" />
    {seq(15).map((i) => <path key={i} d={path(section(.54 - i * 1.08 / 14, spring))}
      stroke={i % 7 === 0 ? 'var(--kf-ice)' : 'var(--kf-cyan)'} opacity={i % 7 === 0 ? .96 : .55} />)}
    {seq(27).map((i) => {
      const x = (i / 26 - .5) * 1.76;
      return <path key={i} d={path([omegaPoint(x, -.54, spring), omegaPoint(x, .54, spring)])}
        stroke={Math.abs(Math.abs(x) - .42) < .15 ? 'var(--kf-gold-light)' : 'var(--kf-cobalt)'} />;
    })}
    <path d={path(section(-.54, 0))} stroke="var(--kf-gold-light)" strokeDasharray="3 4" />
  </g>;
}

function GaugeWire({ dimension }: { dimension: number }) {
  const project = (r: number, a: number, z = 0): Point => [
    200 + Math.cos(a) * r + z * 8, 119 + Math.sin(a) * r * .76 - z * 18,
  ];
  const octagon = (r: number, z: number) => seq(8).map((i) => project(r, i * Math.PI / 4 + Math.PI / 8 + dimension * .15, z));
  const top = octagon(76, 1), bottom = octagon(76, 0), bore = octagon(56, 1);
  const ink = ['var(--kf-cyan)', 'var(--kf-ice)', 'var(--kf-gold-light)'][dimension];
  return <g fill="none">
    <ellipse cx="200" cy="119" rx="109" ry="83" stroke="var(--kf-cobalt)" />
    <ellipse cx="200" cy="119" rx="103" ry="78" stroke="var(--kf-ice)" opacity=".45" />
    {seq(64).map((i) => <path key={i} d={path([project(i % 8 === 0 ? 92 : 100, i * Math.PI / 32), project(108, i * Math.PI / 32)])}
      stroke={i % 8 === 0 ? 'var(--kf-gold-light)' : ink} />)}
    <path d={path(octagon(87, 0), true)} stroke="var(--kf-gold-light)" strokeDasharray="4 4" />
    {top.map((a, i) => <path key={i} d={path([a, top[(i + 1) % 8]!, bottom[(i + 1) % 8]!, bottom[i]!], true)}
      fill="var(--kf-midnight)" stroke={ink} />)}
    <path d={path(top, true) + path(bore, true)} fillRule="evenodd" fill="var(--kf-cobalt)" stroke="var(--kf-ice)" />
    <path d={path(octagon(65, 1), true)} stroke={ink} />
  </g>;
}

function FluxContours() {
  return <g fill="none">
    {seq(49).map((i) => {
      const y = i * 6 - 25;
      const line = seq(68).map((j): Point => {
        const x = j * 6.3 - 10;
        const bend = Math.sin(x * .015 + y * .018) * 27 + Math.sin(x * .034 - y * .029) * 8;
        const depression = 42 * Math.exp(-(((x - 205) / 64) ** 2 + ((y - 110) / 40) ** 2));
        return [x, y + bend - depression];
      });
      return <path key={i} d={path(line)} stroke={i > 29 ? 'var(--kf-gold-light)' : i % 6 === 0 ? 'var(--kf-ice)' : 'var(--kf-cyan)'}
        opacity={i % 6 === 0 ? .95 : .48} strokeWidth={i % 6 === 0 ? 1.6 : .7} />;
    })}
  </g>;
}

export function KevinVectorFallback({ view, residual = 0, dimension = 0 }: {
  view: 'field' | 'omega' | 'gauge'; residual?: number; dimension?: number;
}) {
  const grid = useId();
  return <svg className="kf-vector" data-kaiwu-fallback="" aria-hidden="true" viewBox="0 0 400 240"
    preserveAspectRatio={view === 'field' ? 'xMidYMid slice' : 'xMidYMid meet'}>
    <defs><pattern id={grid} width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M20 0H0V20" fill="none" stroke="var(--kf-ice)" opacity=".13" />
      <path d="M0 2V0H2" fill="none" stroke="var(--kf-ice)" opacity=".45" />
    </pattern></defs>
    <rect width="400" height="240" fill="var(--kf-midnight)" />
    <rect width="400" height="240" fill={`url(#${grid})`} />
    {view === 'field' ? <FluxContours /> : view === 'omega' ? <OmegaWire residual={residual} /> : <GaugeWire dimension={dimension} />}
  </svg>;
}

export function KevinSectionProfile({ residual }: { residual: number }) {
  const curve = (r: number) => path(seq(81).map((i): Point => {
    const x = (i / 80 - .5) * 1.84;
    const lift = clamp((Math.abs(x) - .42) / .46, 0, 1) * clamp(r / 2.2, -1, 1) * 12;
    return [100 + 91 * x, 54 - 36 * Math.exp(-((x / .43) ** 4)) - lift];
  }));
  return <svg className="kf-section-profile" viewBox="0 0 200 72" role="img" aria-label="抱箍目标截面与回弹后截面对照">
    <path d="M8 54H192 M100 8V65" fill="none" stroke="var(--kf-line)" strokeDasharray="3 4" />
    <path d={curve(0)} fill="none" stroke="var(--kf-muted)" strokeWidth="1.5" strokeDasharray="4 3" />
    <path id="kf-actual-profile" d={curve(residual)} fill="none" stroke="var(--kf-accent)" strokeWidth="2" />
  </svg>;
}

const PROJECT_PATHS = [
  'M5 28h10l5-14q5-10 12 0l5 14h10 M6 32h10l6-15q4-7 8 0l6 15h11 M9 35h35',
  'M6 12l19-8 20 8-20 8z M6 20l19 8 20-8 M6 28l19 8 20-8 M11 15v11m29-11v11',
  'M5 25l4-12 25-4 12 7-4 12-28 6z M9 13l9 6 28-3 M18 19l-4 15 M22 13l7-1 5 2-8 2z',
  'M15 5h19l10 10v12L34 37H16L6 27V15z M18 11h13l7 7v7l-7 7H18l-6-7v-7z',
  'M5 7h12v9H5z M34 15h12v9H34z M6 28h12v9H6z M17 11h8v9h9 M18 32h7V20',
] as const;
export function KevinProjectDrawing({ index }: { index: number }) {
  return <svg viewBox="0 0 50 42" aria-hidden="true" className="kf-project-drawing">
    <path d={PROJECT_PATHS[index]} fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
  </svg>;
}
