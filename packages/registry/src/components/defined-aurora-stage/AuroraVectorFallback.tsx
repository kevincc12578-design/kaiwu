import React, { memo, useId, useMemo } from 'react';
import type { AuroraSpectrum } from './aurora-theme.js';

type Plate = 'hero' | 'dots' | 'sphere' | 'compass';
interface VectorProps {
  plate: Plate;
  preset: AuroraSpectrum;
  dotPitch: number;
  viscosity: number;
  spectrum: number;
  preview?: boolean;
}

// Batch each dot size and spectral band into a single path. The four plates stay mounted through context loss.
function printScreen(plate: Exclude<Plate, 'hero'>, pitch: number) {
  const wide = plate === 'dots';
  const cols = Math.max(20, Math.round((wide ? 94 : 66) / pitch));
  const rows = wide ? Math.round(cols * .42) : cols;
  const paths = Array.from({ length: 20 }, () => '');
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = (i + .5) / cols, y = (j + .5) / rows;
      const px = (x - .5) * 2.08, py = (y - .5) * 2.08;
      const r = Math.hypot(px,py), a = Math.atan2(py,px);
      let intensity: number, color: number;
      if (wide) {
        intensity = (.52 + .46 * Math.sin(8*x + 3*Math.sin(6*y+2*x))) * Math.min(1,Math.abs(x-.58)*3+.2);
        color = (Math.floor(4*x+1.7*y+Math.sin(y*8)) + 5) % 5;
      } else if (plate === 'sphere') {
        if (r >= 1) continue;
        const z = Math.sqrt(1-r*r);
        const nerve = Math.sin(13*px + 1.5*Math.sin(6*py+6*z)) * Math.sin(py*13.4-4*z+1.4*Math.sin(px*8));
        intensity = Math.max(Math.pow(r,8)*.52, 1-Math.min(1,Math.abs(nerve+.3*Math.cos(14*z+6*py)-.09)*2.3));
        color = [1,2,4,3][Math.min(3,Math.max(0,Math.floor((py-.45*px+1)*2)))]!;
      } else {
        const sector = a - Math.round(a/(Math.PI/4))*(Math.PI/4);
        const ring = Math.max(Math.exp(-((r-.94)**2)*1700),.78*Math.exp(-((r-.85)**2)*2300));
        const arm = r < .70+.045*Math.cos(4*a) ? Math.exp(-((Math.sin(sector)*r)**2)*520) : 0;
        intensity = Math.max(ring,arm);
        color = [2,1,4,3][(Math.round(a/(Math.PI/4))+8)%4]!;
      }
      if (intensity < .1) continue;
      const bucket = Math.min(3,Math.floor(intensity*4));
      paths[color*4+bucket] += `M${i+.5} ${j+.5}h.015`;
    }
  }
  return { paths, viewBox: `0 0 ${cols} ${rows}` };
}

export const AuroraVectorFallback = memo(function AuroraVectorFallback({
  plate, preset, dotPitch, viscosity, spectrum, preview = false,
}: VectorProps) {
  const prefix = useId();
  const screen = useMemo(() => plate === 'hero' ? null : printScreen(plate, dotPitch), [plate,dotPitch]);
  const inks = preset.inks;
  const props = { className: preview ? 'df-lab-image' : 'df-vector', 'aria-hidden': true as const,
    'data-kaiwu-fallback': preview ? undefined : '', style: { filter: spectrum ? `hue-rotate(${spectrum}deg)` : undefined } };
  if (screen) return <svg {...props} viewBox={screen.viewBox} preserveAspectRatio={plate === 'dots' ? 'none' : 'xMidYMid meet'}>
    {screen.paths.map((d,i) => d && <path key={i} d={d} fill="none" stroke={inks[Math.floor(i/4)]}
      strokeWidth={.25+(i%4)*.20} strokeLinecap="round" />)}
  </svg>;
  const fill = (id: string) => `url(#${prefix}-${id})`;
  return <svg {...props} viewBox="0 0 1440 900" preserveAspectRatio="none">
    <defs>
      <linearGradient id={prefix+'-oil'} x2=".82" y2="1">
        {([0,4,0,1,2,3,1] as const).map((k,i) => <stop key={i} offset={i/6} stopColor={inks[k]} />)}
      </linearGradient>
      <linearGradient id={prefix+'-folds'} x2="1" y2="1">
        {([4,2,1,3,2] as const).map((k,i) => <stop key={i} offset={i/4} stopColor={inks[k]} />)}
      </linearGradient>
      <radialGradient id={prefix+'-bead'} cx=".31" cy=".28" r=".79">
        <stop stopColor={inks[2]} /><stop offset=".17" stopColor={inks[1]} />
        <stop offset=".58" stopColor="#030b24" /><stop offset=".85" stopColor={inks[0]} /><stop offset="1" stopColor={inks[2]} />
      </radialGradient>
      <pattern id={prefix+'-crystals'} width={10*dotPitch} height={10*dotPitch} patternUnits="userSpaceOnUse">
        <circle cx="2" cy="4" r="1.3" fill={inks[2]} /><circle cx="7" cy="8" r="1" fill={inks[3]} />
      </pattern>
    </defs>
    <rect width="1440" height="900" fill={fill('oil')} />
    <g transform={`translate(0,${(viscosity-.75)*24})`}>
      <path fill="#050b24" d="M0 112C164 90 200 180 285 120S334 0 546 0h350c-132 82-39 224 111 247 153 23 258-202 433-173v152c-211-57-242 232-474 156C763 316 788 111 600 145 437 174 558 283 391 275 204 267 253 144 111 275 48 333 13 298 0 298z" />
      <path fill={inks[0]} d="M1440 527c-271-111-398 103-548 75-168-32-147-257-318-223-182 36-141 261-289 284C158 681 86 562 0 645v128c184-142 267 75 398-52 134-128 54-196 209-234 94-24 139 209 292 243 184 41 362-190 541-50z" />
      <g fill="none" stroke={fill('folds')}>
        {Array.from({ length: 15 },(_,i) => <path key={i} transform={`translate(0,${i*6})`} opacity={.40+(i%3)*.23} strokeWidth={i%4===0?12:2}
          d="M-26 393C151 447 124 201 269 193s119 287 378 113S867 396 1045 336 1320 31 1461 116" />)}
        <path strokeWidth="22" d="M-12 563C135 466 237 678 389 590c139-79 47-245 217-255 160-10 184 211 333 180S1240 328 1453 437" />
        <path strokeWidth="8" d="M-13 823C150 718 131 904 362 753 531 642 582 493 715 610s159 226 306 211 224-123 432-81" />
      </g>
    </g>
    <rect width="1440" height="900" fill={fill('crystals')} opacity=".32" />
    <g fill={fill('bead')}><circle cx="246" cy="486" r="59"/><circle cx="455" cy="303" r="45"/><circle cx="592" cy="287" r="13"/></g>
  </svg>;
});

// The portfolio's eight original engraved specimens share their vector definitions across cards.
export const CompanyPlateDefinitions = memo(function CompanyPlateDefinitions({ prefix }: { prefix: string }) {
  return <svg width="0" height="0" className="df-plate-library" aria-hidden="true"><defs>
<radialGradient id={prefix + "-zy-field"}>
        <stop stopColor="#032438"/><stop offset=".38" stopColor="#007e9a"/><stop offset=".75" stopColor="#053c70"/><stop offset="1" stopColor="#061727"/>
      </radialGradient>
      <linearGradient id={prefix + "-zy-beam"}>
        <stop stopColor="#ec5661" stopOpacity=".25"/><stop offset=".29" stopColor="#ffa892"/>
        <stop offset=".47" stopColor="#fcf6db"/><stop offset=".52" stopColor="#19214e" stopOpacity=".12"/>
        <stop offset=".72" stopColor="#54e9e0"/><stop offset="1" stopColor="#0ab9dd" stopOpacity=".18"/>
      </linearGradient>
      <linearGradient id={prefix + "-zy-veils"} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#48e2f8" stopOpacity="0"/><stop offset=".48" stopColor="#54f9e9" stopOpacity=".6"/><stop offset=".71" stopColor="#005bad" stopOpacity=".22"/><stop offset="1" stopColor="#00344b" stopOpacity="0"/>
      </linearGradient>
      <filter id={prefix + "-zy-soft"} x="-.2" width="1.4" y="-.6" height="2.2"><feGaussianBlur stdDeviation="7"/></filter>
      <pattern id={prefix + "-zy-cell"} width="39" height="25" patternUnits="userSpaceOnUse">
        <path d="M0 0h39M0 0v25" fill="none" stroke="#b5ffee" strokeOpacity=".09"/>
        <circle cx="4" cy="4" r="1" fill="#b6eaff" opacity=".4"/>
        <circle cx="29" cy="19" r=".66" fill="#e7fff9" opacity=".65"/>
      </pattern>
      <symbol id={prefix + "-art-zyphra"} viewBox="0 0 640 704">
        <rect width="640" height="704" fill={`url(#${prefix}-zy-field)`}/>
        <path d="M0 0L341 325 640 62M0 127l341 200L640 194M0 235l337 100 303-46M0 704l341-340 299 292M0 600l344-239 296 194M0 462l343-103 297 112" stroke="#4ce1f5" strokeOpacity=".22" strokeWidth="3" fill="none"/>
        <path d="M0 182c87 27 212 93 318 133 101-35 230-96 322-100v264c-100-13-226-56-322-102C194 425 116 483 0 519z" fill={`url(#${prefix}-zy-veils)`} filter={`url(#${prefix}-zy-soft)`}/>
        <path d="M0 314C123 323 196 329 325 329s214-17 315-12M0 374c110-4 195-10 325-10s203 11 315 13" fill="none" stroke={`url(#${prefix}-zy-beam)`} strokeWidth="14" filter={`url(#${prefix}-zy-soft)`}/>
        <path d="M0 315C123 324 196 330 325 330s214-17 315-12M0 372c110-4 195-10 325-10s203 11 315 13" fill="none" stroke={`url(#${prefix}-zy-beam)`} strokeWidth="2.3"/>
        <path d="M0 309h640v83H0zM0 580 341 366 640 539v165H0z" fill={`url(#${prefix}-zy-cell)`} opacity=".5"/>
        <path d="M39 348h72m29 0h173m36 0h102m25 0h131" stroke="#90f3ff" strokeWidth="1" strokeDasharray="2 4 7 13" opacity=".43"/>
      </symbol>

      <linearGradient id={prefix + "-dw-copper"} x2="1" y2="1">
        <stop stopColor="#1f0c14"/><stop offset=".33" stopColor="#9d4b24"/><stop offset=".63" stopColor="#d59c60"/><stop offset="1" stopColor="#331812"/>
      </linearGradient>
      <radialGradient id={prefix + "-dw-chip"} cx=".33" cy=".25" r=".9">
        <stop stopColor="#504138"/><stop offset=".66" stopColor="#1a171b"/><stop offset="1" stopColor="#080f1a"/>
      </radialGradient>
      <pattern id={prefix + "-dw-circuit"} width="18" height="18" patternUnits="userSpaceOnUse">
        <path d="M-4 15H2l9-9h11M-4 12H1l9-9h12M-4 18H4l10-9h8" stroke="#ffbf7e" strokeOpacity=".6" strokeWidth=".65" fill="none"/>
      </pattern>
      <g id={prefix + "-dw-bank"}>
        <rect x="190" y="119" width="260" height="49" rx="5" fill="#1b1517" stroke="#954b32" strokeWidth="5"/>
        <path d="M202 156h236" stroke="#e7bf8b" strokeWidth="14" strokeDasharray="2 4"/>
        <path d="M210 130h220m-215 8h210" stroke="#8b6756" strokeWidth="2"/>
      </g>
      <symbol id={prefix + "-art-dwave"} viewBox="0 0 640 704">
        <rect width="640" height="704" fill={`url(#${prefix}-dw-copper)`}/>
        <rect width="640" height="704" fill={`url(#${prefix}-dw-circuit)`}/>
        <g transform="rotate(-12 320 352)">
          <path d="M-30 240H84l126-126h254l129 126h76v220h-82L453 592H198L70 460H-30z" fill="#4d271d" stroke="#1a1115" strokeWidth="11"/>
          <path d="M-30 240H84l126-126h254l129 126h76v220h-82L453 592H198L70 460H-30z" fill={`url(#${prefix}-dw-circuit)`}/>
          <use href={"#" + prefix + "-dw-bank"}/><use href={"#" + prefix + "-dw-bank"} transform="rotate(60 320 352)"/><use href={"#" + prefix + "-dw-bank"} transform="rotate(120 320 352)"/>
          <use href={"#" + prefix + "-dw-bank"} transform="rotate(180 320 352)"/><use href={"#" + prefix + "-dw-bank"} transform="rotate(240 320 352)"/><use href={"#" + prefix + "-dw-bank"} transform="rotate(300 320 352)"/>
          <path d="M214 176h212l106 176-106 176H214L108 352z" fill={`url(#${prefix}-dw-copper)`} stroke="#ffd398" strokeWidth="1.7"/>
          <path d="M223 191h194l98 161-98 161H223l-98-161z" fill={`url(#${prefix}-dw-chip)`} stroke="#80523b" strokeWidth="2.3"/>
          <path d="M236 203h170l92 149-92 149H236l-92-149z" fill="none" stroke="#cdba93" strokeOpacity=".45"/>
          <g fill="#171c25" stroke={`url(#${prefix}-dw-copper)`} strokeWidth="9">
            <circle cx="138" cy="255" r="17"/><circle cx="501" cy="255" r="17"/><circle cx="138" cy="449" r="17"/><circle cx="501" cy="449" r="17"/>
          </g>
          <path d="M105 252h18m392 0h18M105 448h18m392 0h18" stroke="#ffe5ab" strokeWidth="1.3" opacity=".64"/>
        </g>
        <path d="M-10 583c118-82 147 57 278 42s179-33 386-113" fill="none" stroke="#311518" strokeWidth="17"/>
        <path d="M-10 582c118-82 147 57 278 42s179-33 386-113" fill="none" stroke="#ad5c46" strokeWidth="6" strokeDasharray="1 2"/>
      </symbol>

      <linearGradient id={prefix + "-vi-field"} x2="1" y2="1">
        <stop stopColor="#160f26"/><stop offset=".47" stopColor="#5a3977"/><stop offset=".8" stopColor="#231b52"/><stop offset="1" stopColor="#10172a"/>
      </linearGradient>
      <linearGradient id={prefix + "-vi-glass"} x2="1" y2="1">
        <stop stopColor="#bfe6ff" stopOpacity=".87"/><stop offset=".25" stopColor="#594bbf" stopOpacity=".38"/>
        <stop offset=".7" stopColor="#be8ef9" stopOpacity=".24"/><stop offset="1" stopColor="#fff7ff" stopOpacity=".74"/>
      </linearGradient>
      <pattern id={prefix + "-vi-wells"} width="37" height="31" patternUnits="userSpaceOnUse">
        <circle cx="11" cy="15" r="8.5" fill="#3b235b" stroke="#c9b8f7" strokeWidth=".9"/><circle cx="11" cy="15" r="4.5" fill="#ffd4ff" opacity=".6"/>
        <circle cx="28" cy="15" r="3" fill="#d5ccff" opacity=".46"/>
        <path d="M0 15h3m17 0h4m7 0h6" stroke="#ded1fb" strokeWidth="1"/>
      </pattern>
      <symbol id={prefix + "-art-vivodyne"} viewBox="0 0 640 704">
        <rect width="640" height="704" fill={`url(#${prefix}-vi-field)`}/>
        <g transform="translate(73 148) skewY(-13)">
          <rect x="-21" y="-21" width="570" height="427" rx="36" fill="#3b295b" stroke="#bdadeb" strokeWidth="2"/>
          <rect x="0" y="0" width="524" height="384" rx="24" fill={`url(#${prefix}-vi-glass)`} stroke="#d9edff" strokeWidth="5"/>
          <rect x="25" y="34" width="475" height="321" rx="16" fill={`url(#${prefix}-vi-wells)`} opacity=".88"/>
          <path d="M0 58h93c38 0 48 26 48 47v111c0 43 30 59 66 59h79c35 0 56-18 56-54v-39c0-40 19-56 53-56h129M0 86h76c17 0 29 11 29 26v111c0 52 38 88 100 88h98c49 0 78-26 78-76v-42c0-23 14-37 39-37h104" fill="none" stroke="#d4f1ff" strokeWidth="8" opacity=".68"/>
          <path d="M0 58h93c38 0 48 26 48 47v111c0 43 30 59 66 59h79c35 0 56-18 56-54v-39c0-40 19-56 53-56h129" fill="none" stroke="#c92595" strokeWidth="3"/>
          <g fill="#edf7ff" stroke="#333b79" strokeWidth="4"><circle cx="34" cy="30" r="10"/><circle cx="492" cy="30" r="10"/><circle cx="34" cy="352" r="10"/><circle cx="492" cy="352" r="10"/></g>
        </g>
        <path fill="#0e0929" opacity=".8" d="M0 287h640v123H0z"/>
        <g fill="none" stroke="#e9eaff" strokeWidth="2.4"><circle cx="230" cy="349" r="16"/><path d="M220 349h20m-10-10v20m-7-17 14 14m0-14-14 14"/></g>
      </symbol>

      <linearGradient id={prefix + "-lo-aisle"} x2="0" y2="1">
        <stop stopColor="#252a31"/><stop offset=".5" stopColor="#577079"/><stop offset="1" stopColor="#191f27"/>
      </linearGradient>
      <pattern id={prefix + "-lo-grid"} width="19" height="20" patternUnits="userSpaceOnUse">
        <path d="M0 0h19v20" fill="none" stroke="#c5ded2" strokeWidth=".8" opacity=".36"/><circle cx="2" cy="2" r="1.1" fill="#99ebc6"/>
      </pattern>
      <g id={prefix + "-lo-rack"}>
        <path d="M0 0 188 108v243L0 489z" fill="#39464d" stroke="#a1a896" strokeWidth="2"/>
        <path d="M0 0 188 108v243L0 489z" fill={`url(#${prefix}-lo-grid)`}/>
        <path d="M0 114l188 57M0 230l188 18M0 345l188-30M0 465l188-108" stroke="#c19a65" strokeWidth="8"/>
        <path d="M0-27h12v519H0zM57 34h10v414H57zM116 68h8v326h-8zM181 105h9v252h-9z" fill="#131e27" stroke="#82959a"/>
        <path d="M8 147l45 18v61l-45-8m61 37 43 2v57l-43 8m55-171 55 16v47l-55-8" fill="#baa58a" opacity=".79"/>
      </g>
      <symbol id={prefix + "-art-locus"} viewBox="0 0 640 704">
        <rect width="640" height="704" fill={`url(#${prefix}-lo-aisle)`}/>
        <path d="M0 0h640L350 265h-58z" fill="#26294a" opacity=".37"/>
        <path d="M17 0l305 275L640 13M95 0l227 275L535 0M157 0l165 275L472 0M226 0l96 275L413 0" fill="none" stroke="#d3decc" strokeWidth="1.5" opacity=".6"/>
        <use href={"#" + prefix + "-lo-rack"} y="67"/><use href={"#" + prefix + "-lo-rack"} transform="translate(640 67) scale(-1 1)"/>
        <path d="M0 667l322-301 318 301m-493 37 175-338 180 338M0 643h640M81 569h482M165 497h312M234 435h175" stroke="#a2bac2" strokeOpacity=".45" fill="none"/>
        <path d="M47 687 192 602l134-13 119 31 147-101M83 624l112-84 125-13 151 28" fill="none" stroke="#cdf38b" strokeWidth="3" strokeDasharray="10 5"/>
        <g fill="#131d26" stroke="#d1ddd2">
          <path d="M247 525l67-31 66 20 11 47-72 29-73-25z"/><path d="M247 525l67-31 66 20-67 29z" fill="#b9cbc2"/>
          <path d="M423 575l39-16 51 9 6 24-49 22-45-13z"/><path d="M423 575l39-16 51 9-45 18z" fill="#9ebbb3"/>
        </g>
        <rect y="298" width="640" height="107" fill="#090e15" opacity=".76"/>
        <g stroke="none" fill="#e0fae3">
          <path d="M188 331h11v34h28v9h-39z"/><path d="M179 333h4v4h-4zm-7 9h4v4h-4zm6 10h4v4h-4zm-9 11h4v4h-4zm8 7h4v4h-4z"/>
        </g>
      </symbol>

      <linearGradient id={prefix + "-my-silicon"} x2="1" y2="1">
        <stop stopColor="#243c24"/><stop offset=".38" stopColor="#a8a568"/><stop offset=".65" stopColor="#37624c"/><stop offset="1" stopColor="#071718"/>
      </linearGradient>
      <linearGradient id={prefix + "-my-wafer"} x2="1" y2="1">
        <stop stopColor="#baba81"/><stop offset=".31" stopColor="#435643"/><stop offset=".66" stopColor="#97b787"/><stop offset="1" stopColor="#22393b"/>
      </linearGradient>
      <pattern id={prefix + "-my-cells"} width="26" height="24" patternUnits="userSpaceOnUse">
        <rect x="1" y="1" width="24" height="22" fill="#29332d" stroke="#ccc27e"/>
        <path d="M5 4h12v6H5zm0 9h6v7H5zm9 0h7v7h-7z" fill="#aab27b"/>
        <path d="M1 9h5m11 0h8m-13 0v15" stroke="#dbe5b0" strokeWidth=".7"/>
      </pattern>
      <symbol id={prefix + "-art-mythic"} viewBox="0 0 640 704">
        <rect width="640" height="704" fill={`url(#${prefix}-my-silicon)`}/>
        <g transform="translate(322 353) rotate(23) skewX(-14)">
          <path d="M-310-240H311V245h-621z" fill="#142622" stroke="#b0b995" strokeWidth="4"/>
          <path d="M-295-223H296V221h-591z" fill={`url(#${prefix}-my-wafer)`} stroke="#293b32" strokeWidth="6"/>
          <path d="M-265-194H270V193h-535z" fill={`url(#${prefix}-my-cells)`} stroke="#bccaa3"/>
          <path d="M-330-140h670m-670 47h670m-670 43h670m-670 46h670m-670 46h670m-670 46h670m-670 46h670" fill="none" stroke="#f1d592" strokeDasharray="2 5" opacity=".7"/>
          <path d="M-65-247v495m-7-495v495m145-495v495m-7-495v495" fill="none" stroke="#a1d3b5" strokeWidth="2"/>
          <path d="M-304-208h36v80h-36zm574 319h36v80h-36z" fill="#f0e7b9" opacity=".77"/>
        </g>
        <path d="M0 296h640v106H0z" fill="#0a1512" opacity=".89"/>
        <g fill="none" stroke="#e2f2c8" strokeWidth="6">
          <path d="M177 370v-36l17 16 17-16v36m-17-12v12"/>
        </g>
      </symbol>

      <radialGradient id={prefix + "-mu-wafer"} cx=".54" cy=".38" r=".72">
        <stop stopColor="#ffdb8f"/><stop offset=".24" stopColor="#e68442"/><stop offset=".39" stopColor="#b14630"/>
        <stop offset=".52" stopColor="#f4af60"/><stop offset=".63" stopColor="#5b2233"/><stop offset=".85" stopColor="#932235"/><stop offset="1" stopColor="#241522"/>
      </radialGradient>
      <linearGradient id={prefix + "-mu-field"} x2="1" y2="1">
        <stop stopColor="#150b1b"/><stop offset=".55" stopColor="#44202d"/><stop offset="1" stopColor="#a45d37"/>
      </linearGradient>
      <pattern id={prefix + "-mu-dice"} width="20" height="20" patternUnits="userSpaceOnUse">
        <path d="M0 0h20v20H0zM3 3h14v13H3z" stroke="#3d1531" strokeWidth=".8" fill="none"/>
        <path d="M4 11h11m-9-5h5m2 7h1" stroke="#fff1b2" strokeOpacity=".6" strokeWidth=".75"/>
      </pattern>
      <symbol id={prefix + "-art-mueon"} viewBox="0 0 640 704">
        <rect width="640" height="704" fill={`url(#${prefix}-mu-field)`}/>
        <g transform="rotate(-28 320 352)">
          <ellipse cx="320" cy="372" rx="264" ry="232" fill="#361c2b" stroke="#190d15" strokeWidth="11"/>
          <ellipse cx="320" cy="347" rx="264" ry="232" fill={`url(#${prefix}-mu-wafer)`} stroke="#ffb869" strokeOpacity=".86" strokeWidth="2"/>
          <ellipse cx="320" cy="347" rx="264" ry="232" fill={`url(#${prefix}-mu-dice)`} opacity=".69"/>
          <g stroke="#ffdca4" strokeOpacity=".46" fill="none">
            <ellipse cx="320" cy="347" rx="246" ry="213"/><ellipse cx="320" cy="347" rx="235" ry="204"/>
            <ellipse cx="320" cy="347" rx="170" ry="149"/><ellipse cx="320" cy="347" rx="161" ry="139"/>
            <ellipse cx="320" cy="347" rx="82" ry="69"/><ellipse cx="320" cy="347" rx="77" ry="64"/>
          </g>
          <path d="M69 340h501m-444 12h450m-447 8h423" stroke="#fff4bf" strokeOpacity=".81"/>
        </g>
        <path d="M0 395h640v35H0z" fill="#2a1021" opacity=".51"/>
      </symbol>

      <radialGradient id={prefix + "-an-deep"} cx=".54" cy=".61" r=".76">
        <stop stopColor="#233d73"/><stop offset=".67" stopColor="#0b1429"/><stop offset="1" stopColor="#050815"/>
      </radialGradient>
      <linearGradient id={prefix + "-an-sail"} x2="1" y2="1">
        <stop stopColor="#809dc3"/><stop offset=".37" stopColor="#273c67"/><stop offset=".82" stopColor="#28528b"/><stop offset="1" stopColor="#7399bf"/>
      </linearGradient>
      <linearGradient id={prefix + "-an-limb"} x2="0" y2="1">
        <stop stopColor="#6eccff"/><stop offset=".24" stopColor="#303f73"/><stop offset="1" stopColor="#090d24"/>
      </linearGradient>
      <pattern id={prefix + "-an-stars"} width="111" height="89" patternUnits="userSpaceOnUse">
        <g fill="#acd9ff"><circle cx="18" cy="13" r=".8"/><circle cx="42" cy="56" r=".7"/><circle cx="73" cy="62" r="1.05"/><circle cx="94" cy="20" r=".45"/><circle cx="23" cy="81" r=".53"/></g>
      </pattern>
      <pattern id={prefix + "-an-panels"} width="24" height="19" patternUnits="userSpaceOnUse">
        <rect x="1" y="1" width="21" height="16" fill="none" stroke="#a8dded" opacity=".63"/>
        <path d="M1 6h21M9 2v15" stroke="#abc3f8" strokeOpacity=".44" strokeWidth=".5"/>
      </pattern>
      <symbol id={prefix + "-art-antaris"} viewBox="0 0 640 704">
        <rect width="640" height="704" fill={`url(#${prefix}-an-deep)`}/><rect width="640" height="704" fill={`url(#${prefix}-an-stars)`}/>
        <circle cx="350" cy="874" r="407" fill={`url(#${prefix}-an-limb)`} stroke="#7ccdff" strokeOpacity=".83" strokeWidth="3"/>
        <g transform="rotate(-32 322 335)" fill="none">
          <ellipse cx="320" cy="352" rx="336" ry="113" stroke="#84c5fc" opacity=".53"/>
          <ellipse cx="326" cy="358" rx="314" ry="130" stroke="#b99af0" strokeDasharray="3 8" opacity=".67"/>
          <ellipse cx="316" cy="348" rx="278" ry="170" stroke="#438fb8" opacity=".54"/>
          <g fill={`url(#${prefix}-an-sail)`} stroke="#849fb5" strokeWidth="2"><rect x="70" y="243" width="187" height="96"/><rect x="386" y="243" width="187" height="96"/></g>
          <g fill={`url(#${prefix}-an-panels)`}><rect x="72" y="245" width="183" height="92"/><rect x="388" y="245" width="183" height="92"/></g>
          <path d="M256 282h130" stroke="#b2cfec" strokeWidth="5"/>
          <path d="M281 230l54-30 42 33-12 91-52 37-47-32z" fill="#2f486f" stroke="#c2cee6" strokeWidth="2"/>
          <path d="M281 230l54-30 42 33-52 33z" fill="#b4c1ce"/>
          <path d="M266 329l59-37 40 32-52 37z" fill="#0c1932" stroke="#7091b8"/>
          <path d="M321 245l-22-58 32-14" stroke="#e0e5eb" strokeWidth="2"/>
          <path d="M286 174q28-20 53-12-4 31-53 12z" fill="#d0dceb"/>
          <circle cx="66" cy="371" r="3.4" fill="#bdeeff"/><circle cx="565" cy="291" r="3" fill="#eeadff"/>
        </g>
        <rect y="347" width="640" height="82" fill="#090c24" opacity=".67"/>
        <path d="M199 402l19-37 19 37m-31-10h24" fill="none" stroke="#e3f7ff" strokeWidth="3.6"/>
      </symbol>

      <radialGradient id={prefix + "-va-field"} cx=".6" cy=".45">
        <stop stopColor="#313272"/><stop offset=".49" stopColor="#171e3f"/><stop offset="1" stopColor="#0a1023"/>
      </radialGradient>
      <linearGradient id={prefix + "-va-edge"} x2="1" y2="1">
        <stop stopColor="#74edce"/><stop offset=".52" stopColor="#975dff"/><stop offset="1" stopColor="#ed98d5"/>
      </linearGradient>
      <radialGradient id={prefix + "-va-node"} cx=".28" cy=".27">
        <stop stopColor="#e6fff4"/><stop offset=".25" stopColor="#8cf5de"/><stop offset="1" stopColor="#237c8f"/>
      </radialGradient>
      <g id={prefix + "-va-molecule"} stroke="#b5dbf9" strokeWidth="2.6">
        <path d="M0 42 41 18l41 24v48l-41 24L0 90zM41 18v-26M82 42l36-19 34 19m-70 48 35 14M0 42-30 22" fill="none"/>
        <g fill={`url(#${prefix}-va-node)`} stroke="none">
          <circle cy="42" r="8"/><circle cx="41" cy="18" r="8"/><circle cx="82" cy="42" r="10"/><circle cx="82" cy="90" r="7"/>
          <circle cx="41" cy="114" r="8"/><circle cy="90" r="6"/><circle cx="-30" cy="22" r="5"/><circle cx="41" cy="-8" r="5.6"/>
          <circle cx="118" cy="23" r="8"/><circle cx="152" cy="42" r="5"/><circle cx="117" cy="104" r="5"/>
        </g>
      </g>
      <symbol id={prefix + "-art-variational"} viewBox="0 0 640 704">
        <rect width="640" height="704" fill={`url(#${prefix}-va-field)`}/>
        <g fill="none" stroke={`url(#${prefix}-va-edge)`} strokeOpacity=".62">
          <path d="M-50 384C58 47 363 500 692 86M-50 408C66 78 368 512 692 111M-50 434C71 100 381 533 692 129M-50 459C81 129 390 554 692 161M-50 488C88 161 402 577 692 186M-50 513C97 193 412 598 692 222M-50 540C102 234 409 620 692 253M-50 565C113 259 420 647 692 279M-50 590C121 291 425 667 692 309M-50 617C139 323 436 689 692 336M-50 644C142 352 454 706 692 363"/>
          <path d="M-6 272 119 469M32 234l151 233m-91-256 164 272m-97-254 170 275m-111-257 176 257m-108-238 178 219m-103-218 171 183m-120-208 167 173m-97-212 157 157m-99-207 159 158" strokeOpacity=".35"/>
        </g>
        <g opacity=".86">
          <use href={"#" + prefix + "-va-molecule"} transform="translate(130 193) rotate(-16) scale(1.22)"/>
          <use href={"#" + prefix + "-va-molecule"} transform="translate(440 120) rotate(22) scale(.87)" opacity=".82"/>
          <use href={"#" + prefix + "-va-molecule"} transform="translate(348 498) rotate(-30)" opacity=".8"/>
          <use href={"#" + prefix + "-va-molecule"} transform="translate(76 553) rotate(-10) scale(.65)" opacity=".55"/>
        </g>
        <path d="M0 303h640v103H0z" fill="#090f20" opacity=".87"/>
        <path d="m164 337 13 32 15-32m-7 0 14 32 15-32" stroke="#badeee" strokeWidth="5" fill="none"/>
      </symbol>
  </defs></svg>;
});
