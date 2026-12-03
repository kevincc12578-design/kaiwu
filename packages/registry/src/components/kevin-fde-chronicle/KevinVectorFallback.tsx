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

function FieldPlate() {
  const id = useId();
  const ink = (color: string) => `var(--kf-${color})`;
  const fill = (name: string) => `url(#${id}-${name})`;
  return <svg className="kf-vector" data-kaiwu-fallback="" aria-hidden="true" viewBox="0 0 1440 900" preserveAspectRatio="none">
    <defs>
      <linearGradient id={id+'-cold'} x1=".12" y1=".92" x2=".84" y2=".13">
        <stop stopColor={ink('midnight')}/><stop offset=".22" stopColor={ink('cobalt')}/>
        <stop offset=".45" stopColor={ink('cyan')}/><stop offset=".51" stopColor={ink('ice')}/>
        <stop offset=".64" stopColor={ink('cobalt')}/><stop offset=".83" stopColor={ink('midnight')}/>
        <stop offset="1" stopColor={ink('twilight')}/>
      </linearGradient>
      <linearGradient id={id+'-warm'} x1=".04" y1=".94" x2=".92" y2=".22">
        <stop stopColor="#4b2814"/><stop offset=".25" stopColor={ink('gold')}/>
        <stop offset=".43" stopColor={ink('gold-light')}/><stop offset=".63" stopColor={ink('gold')}/>
        <stop offset="1" stopColor={ink('midnight')}/>
      </linearGradient>
      <linearGradient id={id+'-corona'} x1=".19" y1=".16" x2=".63" y2=".84">
        <stop stopColor={ink('midnight')}/><stop offset=".28" stopColor={ink('twilight')}/>
        <stop offset=".54" stopColor={ink('corona')}/><stop offset=".62" stopColor={ink('gold-light')}/>
        <stop offset=".73" stopColor={ink('twilight')}/><stop offset="1" stopColor={ink('midnight')}/>
      </linearGradient>
      <radialGradient id={id+'-abyss'} cx=".67" cy=".29" r=".62">
        <stop stopColor="#000000"/><stop offset=".47" stopColor="#05070c" stopOpacity=".91"/>
        <stop offset="1" stopColor={ink('midnight')} stopOpacity="0"/>
      </radialGradient>
      <radialGradient id={id+'-bead'} cx=".31" cy=".26" r=".76">
        <stop stopColor={ink('ice')}/><stop offset=".12" stopColor={ink('gold-light')}/>
        <stop offset=".29" stopColor="#193f6a"/><stop offset=".57" stopColor="#070e1d"/>
        <stop offset=".93" stopColor="#010308"/><stop offset="1" stopColor={ink('cyan')}/>
      </radialGradient>
      <pattern id={id+'-grain'} width="63" height="47" patternUnits="userSpaceOnUse">
        <path d="M2 5h.01m19 4h.01m19 9h.01m17-15h.01m-42 28h.01m10 13h.01m12-17h.01m20 15h.01m-46-3h.01m41-17h.01"
          stroke={ink('gold-light')} strokeWidth=".85" strokeLinecap="round"/>
        <path d="M8 14h.01m25-1h.01m13 20h.01m16-9h.01m-53 18h.01m31 2h.01m-21-24h.01"
          stroke={ink('ice')} strokeWidth="1.2" strokeLinecap="round" opacity=".66"/>
      </pattern>
    </defs>
    <rect width="1440" height="900" fill={ink('midnight')}/>
    <path d="M0 192C163 103 302 173 446 273c190 131 326 12 434-79 181-152 305-52 560-111V900H0Z" fill={fill('cold')}/>
    <path d="M0 328C175 225 247 409 400 461c140 48 248-31 380-116 192-123 452-84 660-201v168c-243 51-511 19-678 142-131 96-240 137-401 91C192 497 150 342 0 424Z" fill={ink('midnight')}/>
    <path d="M0 480C180 310 273 530 416 557c141 27 277-69 445-131 195-71 398-65 579-121v82c-196 71-439 59-589 119-181 72-241 153-417 152C239 655 213 455 0 567Z" fill={fill('cold')}/>
    <path d="M0 525C219 432 183 598 376 675c155 61 223-55 429-104 261-63 300 73 635-19v348H0Z" fill={fill('warm')}/>
    <path d="M0 694c151-140 213 27 370 64 164 38 260-133 443-139 236-8 235 82 627 9v272H0Z" fill={fill('cold')} opacity=".68"/>
    <path d="M0 762c155-117 238 64 366 70 155 7 251-135 449-165 239-36 284 95 625 29v204H0Z" fill={fill('warm')}/>
    <path d="M0 98c158 27 248-101 415-92 96 5 119 106 50 154-67 46-174 1-223 55-39 44 42 114 127 126C174 372 130 204 0 261Z" fill={fill('corona')}/>
    <path d="M420 0h1020v477c-250 55-342-105-550-126-182-18-347 27-412-46-75-85 16-163 39-207S504 21 420 0Z" fill={fill('abyss')}/>
    <g fill="none" strokeLinecap="round">
      <path d="M-54 366C150 199 232 370 386 412c136 38 248-27 389-98 169-85 354-89 703-178" stroke={fill('cold')} strokeWidth="5"/>
      <path d="M-35 382C177 243 221 392 387 438c155 43 270-50 408-105 209-83 419-70 674-166" stroke={fill('cold')} strokeWidth="1.8"/>
      <path d="M-32 498C147 349 286 581 408 594c123 13 261-61 426-121 166-61 336-53 636-103" stroke={fill('cold')} strokeWidth="7"/>
      <path d="M-37 690c199-146 218 38 419 75 174 32 264-96 422-113 236-25 289 68 653-19" stroke={fill('warm')} strokeWidth="2.1"/>
      <path d="M-39 778c180-144 265 45 414 62 157 19 284-162 458-159 186 3 269 97 607 26" stroke={fill('warm')} strokeWidth="6.2"/>
      <path d="M-41 798c158-130 283 48 418 60 159 14 289-161 456-156 201 6 288 97 607 24" stroke={fill('warm')} strokeWidth="2.1"/>
    </g>
    <rect width="1440" height="900" fill={fill('grain')} opacity=".62"/>
    <g fill={fill('bead')}><circle cx="244" cy="482" r="58"/><circle cx="466" cy="294" r="44"/></g>
  </svg>;
}

export function KevinVectorFallback({ view, residual = 0, dimension = 0 }: {
  view: 'field' | 'omega' | 'gauge'; residual?: number; dimension?: number;
}) {
  const grid = useId();
  if (view === 'field') return <FieldPlate />;
  return <svg className="kf-vector" data-kaiwu-fallback="" aria-hidden="true" viewBox="0 0 400 240">
    <defs><pattern id={grid} width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M20 0H0V20" fill="none" stroke="var(--kf-ice)" opacity=".13" />
      <path d="M0 2V0H2" fill="none" stroke="var(--kf-ice)" opacity=".45" />
    </pattern></defs>
    <rect width="400" height="240" fill="var(--kf-midnight)" />
    <rect width="400" height="240" fill={`url(#${grid})`} />
    {view === 'omega' ? <OmegaWire residual={residual} /> : <GaugeWire dimension={dimension} />}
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
