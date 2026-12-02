import React, { useId, useMemo } from 'react';
import type { AetherTuning } from './aether-data.js';
import type { AetherPalette } from './aether-theme.js';
import { AETHER_FACETS, type AetherOrbit, type AetherPoint } from './aether-webgl.js';

export function AetherSectionDrawing() {
  const id = useId();
  return (<svg viewBox="0 0 620 457" role="img" aria-label="蓝黑工程底图上的折光展厅剖面，展示穿过中庭的折板与光路">
  <defs>
    <pattern id={id + '-hero-grid'} width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M24 0H0V24" fill="none" stroke="#344866" strokeWidth=".6" opacity=".65"/>
    </pattern>
    <linearGradient id={id + '-hero-ground'} x1="0" x2="1" y1="0" y2="1">
      <stop stopColor="var(--ae-drawing)"/><stop offset="1" stopColor="#080c16"/>
    </linearGradient>
    <linearGradient id={id + '-hero-edge'} x1="0" x2="1" y1="0" y2="1">
      <stop stopColor="#f0f4ff"/><stop offset=".51" stopColor="var(--ae-trace)"/><stop offset="1" stopColor="#39577d"/>
    </linearGradient>
    <linearGradient id={id + '-hero-slope'} x1="0" x2="1" y1="0" y2="1">
      <stop stopColor="#bed5ee"/><stop offset=".46" stopColor="var(--ae-metal)"/><stop offset="1" stopColor="#263c5b"/>
    </linearGradient>
    <linearGradient id={id + '-hero-side'} x1="0" x2="1" y1="1" y2="0">
      <stop stopColor="#0e192c"/><stop offset="1" stopColor="#4e6c99"/>
    </linearGradient>
    <linearGradient id={id + '-hero-light'} x1="0" y1="0" x2="0" y2="1">
      <stop stopColor="var(--ae-core)" stopOpacity=".8"/><stop offset="1" stopColor="var(--ae-core)" stopOpacity=".06"/>
    </linearGradient>
    <radialGradient id={id + '-hero-field'}>
      <stop stopColor="#335f9b" stopOpacity=".67"/><stop offset="1" stopColor="#253e64" stopOpacity="0"/>
    </radialGradient>
  </defs>
  <path fill={'url(#' + id + '-hero-ground)'} d="M0 0h620v457H0z"/>
  <path fill={'url(#' + id + '-hero-grid)'} d="M0 0h620v457H0z"/>
  <ellipse cx="329" cy="271" rx="276" ry="180" fill={'url(#' + id + '-hero-field)'}/>
  <g fill="none" stroke="#7ca5d8" strokeWidth=".75" opacity=".58">
    <path d="M26 28h26m-13-13v26M568 28h26m-13-13v26M26 429h26m-13-13v26m516-13h26m-13-13v26"/>
    <path d="M61 331V121h486v210M94 370H531M143 395H470M307 40V404" strokeDasharray="3 5"/>
    <path d="M94 391v13m437-13v13M94 398h437M81 116H67m14 228H67m7-228v228"/>
    <path d="m60 338 252 90 241-90-245-96Z"/>
    <path d="m102 352 209-82 203 81m-361 19 157-61 153 61m-260 18 106-43 108 43"/>
  </g>
  <path d="m97 326 215-88 220 91-216 81Z" fill="#050912" stroke="#45658e"/>
  <path d="m127 329 184-72 196 72-188 70Z" fill="#1a2b46" stroke="#637eaa" strokeWidth=".7"/>
  <path d="m128 330 63-208 166-59-43 145-144 109Z" fill={'url(#' + id + '-hero-slope)'} stroke="#adc3e0"/>
  <path d="m191 122 166-59 90 33-165 60Z" fill={'url(#' + id + '-hero-edge)'} stroke="#b5cde9" strokeWidth="1.1"/>
  <path d="m128 330 63-208 91 34-50 151-63 41Z" fill={'url(#' + id + '-hero-side)'} stroke="#89accb"/>
  <path d="m282 156 165-60-52 154-163 57Z" fill="#526c95" stroke="#b3cbe6"/>
  <path d="m230 307 165-57 98 34-170 62Z" fill={'url(#' + id + '-hero-slope)'} stroke="#94b1d8"/>
  <path d="m169 348 63-41 91 39-1 33Z" fill="#223a58" stroke="#647fa1"/>
  <path d="m323 346 170-62v39l-171 56Z" fill="#14253e" stroke="#7a9ac2"/>
  <path d="m447 96 43 19-51 145 69 24-15 39v-39l-98-34Z" fill="#121f32" stroke="#6783a8"/>
  <path d="m287 185 130-47-35 105-130 46Z" fill="#0b1528" stroke="#abc7ed" strokeWidth="1.15"/>
  <path d="m287 185 130-47-18 54-130 48Z" fill="#213756" stroke="#779bc7"/>
  <path d="m338 190 50-18-24 86-47 17Z" fill={'url(#' + id + '-hero-light)'}/>
  <path d="m338 190 29 115 38-14-17-119" fill={'url(#' + id + '-hero-light)'} opacity=".58"/>
  <g fill="none" stroke="#d7e7fb" opacity=".55" strokeWidth=".85">
    <path d="m140 294 46 18 59-162m-92 102 45 18 40-123m-73 65 44 17 28-84m-59 26 45 16 15-40"/>
    <path d="m218 113 91 33m-57-47 91 35m-58-47 91 34m-57-47 91 33M264 315l170-61m-138 74 170-62M323 354l170-61m-170 69 170-61"/>
  </g>
  <g fill="none" stroke="var(--ae-trace)" strokeWidth="1.2">
    <path d="M343 81 462 40h82m-78 136 56-20h35M211 227l-84-31H79m254 132 75 47h125" strokeDasharray="3 3"/>
    <path d="m330 207 48-17m-51 27 48-17m-51 27 48-17m-50 27 48-17" opacity=".62"/>
    <path d="M28 218h16m-8-8v16M577 218h16m-8-8v16"/>
  </g>
  <g fill="#b5d4ff">
    <circle cx="343" cy="81" r="3"/><circle cx="466" cy="176" r="3"/><circle cx="211" cy="227" r="3"/><circle cx="333" cy="328" r="3"/>
  </g>
</svg>);
}

export function AetherCaseDrawings({ prefix }: { prefix: string }) {
  return (<svg className="ae-art-library" width="0" height="0" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id={prefix + '-art-glass'}><stop stopColor="#9ac3f1" stopOpacity=".82"/><stop offset="1" stopColor="#33628f" stopOpacity=".36"/></linearGradient>
    <linearGradient id={prefix + '-art-water'} x1="0" x2="1" y1="0" y2="1"><stop stopColor="#a2d6de"/><stop offset="1" stopColor="#286477"/></linearGradient>
    <linearGradient id={prefix + '-art-wall'} x1="0" x2="1" y1="0" y2="1"><stop stopColor="#edd1e6"/><stop offset="1" stopColor="#966b91"/></linearGradient>
    <linearGradient id={prefix + '-art-seed-light'}><stop stopColor="#f5e9ce"/><stop offset="1" stopColor="#e8b872"/></linearGradient>
    <radialGradient id={prefix + '-art-immersive'}><stop stopColor="#f1c9ff"/><stop offset="1" stopColor="#8e62f0"/></radialGradient>
    <linearGradient id={prefix + '-art-light-grid'} x2="1" y2="1"><stop stopColor="#def4b1"/><stop offset="1" stopColor="#67b891"/></linearGradient>
    <pattern id={prefix + '-art-hatch'} width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8 8 0" stroke="#dbd4cd" strokeWidth=".45" opacity=".5"/></pattern>
  </defs>
  <symbol id={prefix + '-art-westlake'} viewBox="0 0 380 220">
    <g fill="none" stroke="#7dace1" strokeWidth=".65" opacity=".5">
      <path d="m34 156 158 54 156-54-158-55Zm33-12 157 54m-123-66 157 55m-123-67 157 55m-124-66 157 55m-256 4 155-55m-122 66 155-54m-123 66 157-55"/>
      <path d="M47 57v95m302-95v95M47 67h302" strokeDasharray="4 4"/>
    </g>
    <path d="m61 150 132 46 132-47-132-45Z" fill="#27476b" stroke="#a1c4ef"/>
    <path d="m84 80 111 38 0 66-111-38Z" fill={'url(#' + prefix + '-art-glass)'} stroke="#d2e8ff"/>
    <path d="m195 118 110-38v65l-110 39Z" fill="#1b3857" stroke="#c3ddf2"/>
    <path d="m84 80 111-38 110 38-110 38Z" fill="#b1c9e8" stroke="#e3edff"/>
    <path d="m95 121 100 35 100-36m-100 36v28m-77-92v66m27-57v66m24-57v66m49-66v66m26-75v65m25-75v66m24-73v66" fill="none" stroke="#90b5dd" strokeWidth=".9"/>
    <path d="m88 116 107 38 104-38m-104 38v8" fill="none" stroke="#dfedff" strokeWidth="1.6"/>
    <path d="m108 81 87-30 85 29-85 29Z" fill="none" stroke="#6b8bb2" strokeWidth=".8"/>
  </symbol>
  <symbol id={prefix + '-art-marina'} viewBox="0 0 380 220">
    <g fill="none" stroke="#77bfce" opacity=".55" strokeWidth=".75">
      <path d="m23 149 167 59 167-59-165-60Zm45 17 166-60m-121 76 166-60m-122 75 165-61m-253-5 165 62m-125-77 169 61m-127-76 169 60"/>
      <ellipse cx="191" cy="155" rx="118" ry="36" strokeDasharray="4 4"/>
    </g>
    <path d="M258 146 349 116l17 7-91 36z" fill="#3a6874" stroke="#9fcbd0"/>
    <ellipse cx="190" cy="153" rx="91" ry="30" fill="#184952" stroke="#a0cdd7"/>
    <path d="M112 141a78 78 0 0 1 156 0c0 18-35 31-78 31s-78-13-78-31Z" fill={'url(#' + prefix + '-art-water)'} stroke="#c6f1f1"/>
    <g fill="none" stroke="#d1f6fa" strokeWidth=".85" opacity=".72">
      <path d="M119 114c8 13 35 22 71 22s62-9 71-22M130 94c11 9 33 14 60 14s49-5 60-14M151 74c10 5 24 8 39 8s29-3 39-8m-39-11v109"/>
      <path d="M190 63c-29 12-45 49-45 99m45-99c29 12 45 49 45 99m-45-99c-49 11-66 40-66 89m66-89c49 11 66 40 66 89"/>
    </g>
    <path d="M159 160c13 7 48 7 62 0" stroke="#ebfaff" strokeWidth="2" fill="none"/>
  </symbol>
  <symbol id={prefix + '-art-serpentine'} viewBox="0 0 380 220">
    <path d="m42 161 154 43 145-51-152-44Z" fill="#3b2940" stroke="#c29ebd"/>
    <path d="m52 158 142 39 137-47m-235 20 139-49m-93 62 139-49m-46 53-144-40m186 25-144-40" stroke="#bd93b8" strokeWidth=".6" fill="none"/>
    <path d="M73 154 105 116 146 91 235 46 267 42 299 73 312 148 265 164 242 113 200 133 158 173Z" fill={'url(#' + prefix + '-art-wall)'} stroke="#f8e5f6"/>
    <path d="m73 154 32-38 41-25 89-45 32-4-34 33-60 45-15 53Z" fill="#735875" stroke="#e8bfdc"/>
    <path d="m158 173 15-53 60-45 34-33 32 31 13 75-47 16-23-51-42 20Z" fill={'url(#' + prefix + '-art-hatch)'} stroke="#f5d8ed"/>
    <path d="m81 144 80 21 42-40 42-19 27 51 39-16m-220-11 73 22 43-38 43-19 27 52 31-14m-205-18 66 22 43-37 42-19 30 54 22-9m-190-21 58 20 48-37 44-21 29 54m-172-26 57 19 47-38 44-23m-128 31 56 19 45-37 23-16m-106 26 59 19 30-27" fill="none" stroke="#f5d8ed" strokeWidth="1.05"/>
    <path d="m237 46 19 23m-40-11 20 23m-40-13 19 26m-42-10 21 25m-41-14 19 28m-41-18 37 37m121-75-8 32m23-7-9 32" fill="none" stroke="#523952" strokeWidth="1" opacity=".65"/>
  </symbol>
  <symbol id={prefix + '-art-seed'} viewBox="0 0 380 220">
    <path d="m41 152 152 53 146-51-150-52Z" fill="#554632" stroke="#cbb086" strokeWidth=".8"/>
    <path d="m57 157 146-50m-115 61 146-50m-114 61 146-50m-114 61 146-50m-105 59 135-47" fill="none" stroke="#8f7657" strokeWidth=".6"/>
    <path d="m143 153-30-44 16-44 62-26 65 28 15 42-35 45-47 14Z" fill="#765740" stroke="#ecca9d"/>
    <path d="m112 109 77 24 82-24m-82 24V39m-60 26 60 22 67-20m-67 20v81" stroke="#e3bd80" strokeWidth="1" fill="none"/>
    <g fill="none" stroke={'url(#' + prefix + '-art-seed-light)'} strokeWidth="1.55" strokeLinecap="round">
      <path d="m111 147 59-45m-72 31 66-36m-72 19 69-26M83 95l76-12M81 77l79 1M88 57l77 17M102 41l66 28m-44-44 52 39m-29-45 33 42m-11-49 18 47m4-52-1 60m21-54-17 49m38-41-33 46m61-40-53 44m72-25-65 30m82-15-78 21m84-1-81 8m80 11-82-7m72 27-76-22m69 38-73-32m54 47-58-43m32 54-36-50m16 60-21-55m-2 59-3-55m-20 48 13-53m-43 47 33-55m-54 47 49-52"/>
    </g>
    <circle cx="191" cy="94" r="15" fill="#eab47a" opacity=".7"/>
    <path d="m183 174 14 5 17-6v-27l-17 7-14-5Z" fill="#2f231c" stroke="#dabb82" strokeWidth=".75"/>
  </symbol>
  <symbol id={prefix + '-art-borderless'} viewBox="0 0 380 220">
    <path d="m49 144 141 53 146-53-146-51Z" fill="#342a61" stroke="#b49ff9"/>
    <path d="M49 144V69l141-47 146 47v75M190 22v75m0 100v-75L49 69m287 0-146 53" fill="none" stroke="#b098f2" strokeWidth=".9" opacity=".7"/>
    <g fill="none" stroke={'url(#' + prefix + '-art-immersive)'} strokeWidth="2">
      <path d="m86 154 14-44 76-26 38 13-13 44-78 28Zm46-82 3 38 55 20 55-20 2-40-55-22Zm77 75 15-48 61-24 28 13-13 45-62 25Z" opacity=".92"/>
      <path d="m97 145 11-31 67-23 24 9-10 34-63 23Zm46-70 3 30 45 17 46-18 1-30-45-17Zm78 66 12-36 52-20 17 8-11 35-53 20Z" opacity=".59"/>
    </g>
    <g fill="#e3c9ff">
      <circle cx="100" cy="110" r="2.5"/><circle cx="135" cy="108" r="3"/><circle cx="156" cy="138" r="1.5"/>
      <circle cx="191" cy="48" r="2"/><circle cx="225" cy="99" r="3"/><circle cx="285" cy="75" r="2.5"/><circle cx="288" cy="125" r="1.5"/>
    </g>
    <path d="m49 144 141 53 146-53m-208 29 143-53m-119 65 144-53m-50 45-147-53m172 43-147-52" fill="none" stroke="#9a82da" strokeWidth=".65" opacity=".65"/>
  </symbol>
  <symbol id={prefix + '-art-future'} viewBox="0 0 380 220">
    <path d="m38 149 151 55 153-52-151-57Z" fill="#2b4d42" stroke="#88b8a0"/>
    <path d="m38 149 153-54 151 57-153 52m-151-55v-37m304 40v-37m-151-20V58" fill="none" stroke="#91ba9f" strokeDasharray="3 4"/>
    <path d="m63 145 42-14 87 32 83-29 42 15-127 44Z" fill="#517968" stroke="#94bda7"/>
    <g fill="none" stroke={'url(#' + prefix + '-art-light-grid)'} strokeWidth="1.5">
      <path d="M89 151V92l55-20v99m-40-14V87l56-20v110m-39-14V81l56-20v122m-39-14V75l56-20v133m-40-14V69l57-20v134m-40-3V63l57-19v133m-40 8V57l57 20v100m-41 3V63l57 20v88m-40 3V69l56 19v77m-40 4V75l56 20v64m-40 4V80l57 20v54"/>
      <path d="m89 98 100 37 113-40M89 118l100 37 113-40m-213 25 100 36 113-40" opacity=".5"/>
    </g>
    <g fill="#d8ffce">
      <circle cx="105" cy="108" r="3"/><circle cx="139" cy="122" r="3"/><circle cx="173" cy="135" r="3"/>
      <circle cx="213" cy="133" r="3"/><circle cx="247" cy="120" r="3"/><circle cx="280" cy="109" r="3"/>
    </g>
  </symbol>
</svg>);
}

export function AetherCasePlate({ id, prefix }: { id: string; prefix: string }) {
  return <svg viewBox="0 0 380 220" className={'ae-case-art ae-art-' + id} aria-hidden="true" focusable="false">
    <use href={'#' + prefix + '-art-' + id} />
  </svg>;
}

function sectionFacets(orbit: AetherOrbit, tuning: AetherTuning) {
  const cy = Math.cos(orbit.yaw), sy = Math.sin(orbit.yaw), cx = Math.cos(orbit.pitch), sx = Math.sin(orbit.pitch);
  const elevation = tuning.lightAngle * Math.PI / 180;
  function rotate([x, y, z]: AetherPoint): AetherPoint {
    const depth = -sy * x + cy * z;
    return [cy * x + sy * z, cx * y - sx * depth, sx * y + cx * depth];
  }
  return AETHER_FACETS.flatMap(({ points, normal, finish }, id) => {
    const p = points.map(rotate);
    const depth = (p[0]![2] + p[1]![2] + p[2]![2]) / 3;
    // Remove the near right quadrant of the shell to disclose the octahedral core in section.
    if (finish < 1 && depth > .06 && p.reduce((sum, pt) => sum + pt[0], 0) > 0) return [];
    const [nx, ny, nz] = rotate(normal);
    const lit = Math.max(0, nx * .64 * Math.cos(elevation) + ny * Math.sin(elevation) + nz * .768 * Math.cos(elevation));
    const tint = Math.round(24 + lit * (45 + tuning.metal * .22) + tuning.roughness * .08);
    const ink = finish === 1 ? 'var(--ae-core)' : 'var(--ae-metal)';
    const color = 'color-mix(in srgb, ' + ink + ' ' + tint + '%, var(--ae-drawing))';
    const coords = p.map(([x, y, z]) => {
      const scale = 510 / (4.4 - z);
      return (300 + x * scale).toFixed(2) + ',' + (176 - y * scale).toFixed(2);
    }).join(' ');
    return [{ id, coords, depth, color }];
  }).sort((a, b) => a.depth - b.depth);
}

export function AetherVectorFallback({ orbit, tuning, palette }: { orbit: AetherOrbit; tuning: AetherTuning; palette: AetherPalette }) {
  const faces = useMemo(() => sectionFacets(orbit, tuning), [orbit, tuning]);
  const wire = palette === 'blueprint-grid';
  return <svg id="ae-prism-fallback" className="ae-prism-section" viewBox="0 0 600 350" role="img"
    aria-label="棱晶建筑剖面，切去近侧四分之一晶壳以展示内核" data-kaiwu-fallback="true">
    <g fill="none" stroke="var(--ae-metal)" strokeWidth=".9">
      <ellipse cx="300" cy="314" rx="141" ry="18" /><ellipse cx="300" cy="314" rx="105" ry="12" strokeDasharray="3 4" />
      <path d="M300 12v318M128 176h343M150 313h295" strokeDasharray="3 5" />
      <path d="M137 45v250m-5-250h11m-11 250h11M137 45h130m-130 250h126" />
      <path d="M206 329h192m-192-4v9m192-9v9M36 30h17m-8-8v16M548 30h17m-8-8v16" />
    </g>
    <g className="ae-section-edges" strokeWidth={wire ? 1.25 : .65} strokeLinejoin="round">
      {faces.map((face) => <polygon key={face.id} points={face.coords} fill={wire ? 'none' : face.color} />)}
    </g>
    <g className="ae-section-callouts" fill="none" strokeWidth=".9">
      <path d="m257 90-48-32h-43m169 115 74-67h48" /><circle cx="257" cy="90" r="2" /><circle cx="335" cy="173" r="2" />
    </g>
    <g fill="var(--ae-trace)" fontFamily="var(--ae-font-mono)" fontSize="10">
      <text x="165" y="51">SHELL</text><text x="420" y="99">CORE</text>
      <text x="43" y="320">A—A</text><text x="485" y="320">SECTION</text>
    </g>
  </svg>;
}
