import React, { useMemo } from 'react';
import type { QuadrupoleBudgetTier, QuadrupolePresetSpec } from './quadrupole-data.js';
import {
  QUADRUPOLE_PALETTES,
  type QuadrupolePaletteId,
  type QuadrupoleThemeMode,
} from './quadrupole-theme.js';

export interface QuadrupoleVectorFallbackProps {
  fallbackRef: React.RefObject<HTMLDivElement | null>;
  visible: boolean;
  reason: 'low-gpu' | 'context-lost' | 'manual' | 'unavailable';
  budgetTier: QuadrupoleBudgetTier;
  theme: QuadrupoleThemeMode;
  palette: QuadrupolePaletteId;
  preset: QuadrupolePresetSpec;
  poles: Float32Array;
  fluxGain: number;
  harmonics: number;
  damping: number;
  phase: number;
}

interface DipoleGlyph {
  readonly x: number;
  readonly y: number;
  readonly angleDeg: number;
  readonly len: number;
  readonly color: string;
}

export function QuadrupoleVectorFallback({
  fallbackRef,
  visible,
  reason,
  budgetTier,
  theme,
  palette,
  preset,
  poles,
  fluxGain,
  harmonics,
  damping,
  phase,
}: QuadrupoleVectorFallbackProps): React.ReactElement {
  const paletteMeta = QUADRUPOLE_PALETTES[palette];
  const spectrum = theme === 'light' ? paletteMeta.lightSpectrum : paletteMeta.darkSpectrum;

  const poleCoords = useMemo(() => {
    const items: Array<{ x: number; y: number; positive: boolean; label: string }> = [];
    for (let i = 0; i < 4; i += 1) {
      const px = poles[i * 2 + 0] ?? 0;
      const py = poles[i * 2 + 1] ?? 0;
      const positive = (i % 2 === 0 ? 1 : -1) * preset.polarity > 0;
      items.push({
        x: 540 + px * 490,
        y: 540 - py * 490,
        positive,
        label: positive ? '+q' : '-q',
      });
    }
    return items;
  }, [poles, preset.polarity]);

  // Analytical hyperbolic equipotential contours & radial streamlines rotated by phase.
  const fieldAngleDeg = useMemo(() => -((phase * 180) / Math.PI) * 0.5, [phase]);

  const harmonicRings = useMemo(() => {
    const count = Math.max(2, Math.min(6, Math.round(harmonics)));
    const paths: string[] = [];
    const steps = 72;
    for (let ring = 0; ring < 3; ring += 1) {
      const baseR = 165 + ring * 118;
      const amp = (10 + fluxGain * 14) * (1 - ring * 0.18);
      const pts: string[] = [];
      for (let s = 0; s <= steps; s += 1) {
        const a = (s / steps) * Math.PI * 2;
        const r = baseR + amp * Math.cos(count * a - phase);
        const x = 540 + Math.cos(a) * r;
        const y = 540 + Math.sin(a) * r;
        pts.push(`${s === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
      }
      pts.push('Z');
      paths.push(pts.join(' '));
    }
    return paths;
  }, [fluxGain, harmonics, phase]);

  // Compact vector dipole needles rendered in SVG so Stage 1 fallback preserves the dipole metaphor.
  const dipoleGlyphs = useMemo<DipoleGlyph[]>(() => {
    const items: DipoleGlyph[] = [];
    const rings = [
      { r: 0.28, count: 10 },
      { r: 0.54, count: 18 },
      { r: 0.78, count: 24 },
    ];
    for (const ring of rings) {
      for (let i = 0; i < ring.count; i += 1) {
        const a = (i / ring.count) * Math.PI * 2 + 0.15;
        const px = Math.cos(a) * ring.r;
        const py = Math.sin(a) * ring.r;
        let gx = 0;
        let gy = 0;
        for (let k = 0; k < 4; k += 1) {
          const dx = px - (poles[k * 2 + 0] ?? 0);
          const dy = py - (poles[k * 2 + 1] ?? 0);
          const r2 = Math.max(0.02, dx * dx + dy * dy);
          const q = (k % 2 === 0 ? 1 : -1) * preset.polarity;
          gx += (q * dx) / r2;
          gy += (q * dy) / r2;
        }
        const shear = 0.42 - damping * 0.25;
        const vx = gx - gy * shear;
        const vy = gy + gx * shear;
        const angleDeg = -(Math.atan2(vy, vx) * 180) / Math.PI;
        const colorIdx = Math.abs(Math.floor(((angleDeg + 360) / 72) % 5));
        items.push({
          x: 540 + px * 490,
          y: 540 - py * 490,
          angleDeg,
          len: 14 + fluxGain * 6,
          color: spectrum[colorIdx] ?? spectrum[0],
        });
      }
    }
    return items;
  }, [poles, preset.polarity, damping, fluxGain, spectrum]);

  const tickLines = useMemo(() => {
    const out: Array<{ x1: number; y1: number; x2: number; y2: number; major: boolean }> = [];
    for (let i = 0; i < 72; i += 1) {
      const a = (i / 72) * Math.PI * 2;
      const major = i % 6 === 0;
      const rOuter = 516;
      const rInner = major ? 492 : 504;
      out.push({
        x1: 540 + Math.cos(a) * rInner,
        y1: 540 + Math.sin(a) * rInner,
        x2: 540 + Math.cos(a) * rOuter,
        y2: 540 + Math.sin(a) * rOuter,
        major,
      });
    }
    return out;
  }, []);

  const dashPattern = `${(5.4 / Math.max(0.6, fluxGain)).toFixed(1)} ${(4.2 / Math.max(0.6, fluxGain)).toFixed(1)}`;

  return (
    <div
      ref={fallbackRef}
      id="qp-vector-fallback"
      className="qp-vector-fallback"
      data-eu-id="eu_L2_qp_fallback_stage"
      data-eu-role="img"
      data-eu-mutable="OPEN"
      data-kaiwu-fallback="true"
      data-fallback-reason={reason}
      role="img"
      aria-label={`Precision quadrupole equipotential SVG plate (${reason})`}
      hidden={!visible}
      style={{ display: visible ? 'block' : 'none' }}
    >
      <svg
        className="qp-vector-svg"
        viewBox="0 0 1080 1080"
        width="100%"
        height="100%"
        aria-hidden="true"
      >
        <defs>
          <pattern id="qp-fb-grid" width="36" height="36" patternUnits="userSpaceOnUse">
            <path className="qp-fb-cross" d="M18 14v8M14 18h8" />
          </pattern>
          <clipPath id="qp-fb-disc">
            <circle cx="540" cy="540" r="522" />
          </clipPath>
          <g id="qp-fb-quadrant" fill="none">
            <path
              stroke={spectrum[0]}
              strokeWidth="2.4"
              strokeDasharray={dashPattern}
              d="M556 32 C658 164 602 292 652 356 S822 368 824 282 742 192 702 244 710 326 754 314"
            />
            <path
              stroke={spectrum[1]}
              strokeWidth="2.1"
              strokeDasharray={dashPattern}
              d="M660 44 C724 166 638 254 674 322 S802 352 802 280 726 218 712 262"
            />
            <path
              stroke={spectrum[3]}
              strokeWidth="2.2"
              strokeDasharray={dashPattern}
              d="M936 212 C844 178 756 220 746 264 S790 306 788 268 728 206 682 226"
            />
            <path
              stroke={spectrum[4]}
              strokeWidth="1.7"
              opacity="0.86"
              d="M1018 342 C918 372 848 308 804 248 S688 168 646 226 672 352 742 368"
            />
            <path
              stroke={spectrum[2]}
              strokeWidth="1.5"
              opacity="0.78"
              d="M972 218 C942 108 738 80 642 196 S652 422 752 408"
            />
          </g>
        </defs>

        <g clipPath="url(#qp-fb-disc)">
          <circle className="qp-fb-base" cx="540" cy="540" r="522" />
          <rect width="1080" height="1080" fill="url(#qp-fb-grid)" />

          {/* Polar instrumentation rings & 72 precision compass ticks */}
          <circle className="qp-fb-ring-strong" cx="540" cy="540" r="516" />
          <circle className="qp-fb-ring" cx="540" cy="540" r="442" strokeDasharray="4 10" />
          <circle className="qp-fb-ring" cx="540" cy="540" r="296" strokeDasharray="3 8" />
          <circle className="qp-fb-ring" cx="540" cy="540" r="148" strokeDasharray="2 7" />
          <path className="qp-fb-axis" d="M24 540H1056M540 24V1056" />

          <g className="qp-fb-ticks">
            {tickLines.map((tick, idx) => (
              <line
                key={idx}
                x1={tick.x1}
                y1={tick.y1}
                x2={tick.x2}
                y2={tick.y2}
                strokeWidth={tick.major ? 2.1 : 1.1}
                opacity={tick.major ? 0.85 : 0.45}
              />
            ))}
          </g>

          {/* Harmonic multipole equipotential shells */}
          <g fill="none">
            {harmonicRings.map((d, idx) => (
              <path
                key={idx}
                d={d}
                stroke={spectrum[(idx + 1) % 5]}
                strokeWidth={idx === 1 ? 1.8 : 1.25}
                strokeDasharray="6 6"
                opacity={0.62 - idx * 0.12}
              />
            ))}
          </g>

          {/* Four-quadrant hyperbolic streamlines */}
          <g transform={`rotate(${fieldAngleDeg.toFixed(1)} 540 540)`}>
            <use href="#qp-fb-quadrant" />
            <use href="#qp-fb-quadrant" transform="rotate(90 540 540)" />
            <use href="#qp-fb-quadrant" transform="rotate(180 540 540)" />
            <use href="#qp-fb-quadrant" transform="rotate(270 540 540)" />
          </g>

          {/* Vector magnetic dipole field needles (accentuated in instanced_mesh mode) */}
          <g opacity={budgetTier === 'instanced_mesh' ? 0.94 : 0.46}>
            {dipoleGlyphs.map((needle, idx) => (
              <g
                key={idx}
                transform={`translate(${needle.x.toFixed(1)} ${needle.y.toFixed(1)}) rotate(${needle.angleDeg.toFixed(1)})`}
              >
                <polygon
                  points={`${needle.len.toFixed(1)},0 ${(-needle.len * 0.45).toFixed(1)},${(needle.len * 0.24).toFixed(1)} ${(-needle.len * 0.45).toFixed(1)},${(-needle.len * 0.24).toFixed(1)}`}
                  fill={needle.color}
                />
              </g>
            ))}
          </g>

          {/* Four alternating magnetic poles */}
          {poleCoords.map((pole, idx) => {
            const poleColor = pole.positive ? spectrum[0] : spectrum[3];
            return (
              <g key={idx} transform={`translate(${pole.x.toFixed(1)} ${pole.y.toFixed(1)})`}>
                <circle r="24" fill="none" stroke={poleColor} strokeWidth="1.6" strokeDasharray="4 5" />
                <circle r="13" className="qp-fb-base" stroke={poleColor} strokeWidth="2.4" />
                <path
                  d={pole.positive ? 'M-6 0H6M0 -6V6' : 'M-6 0H6'}
                  stroke={poleColor}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
