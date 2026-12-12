import React, { useEffect, useState } from 'react';
import { clamp, useReducedMotion, useSpringValue } from '../../shared/hooks.js';
import { BlurTextMorph } from '../blur-text-morph/index.js';

export interface WeatherCurveScrubberProps {
  euId?: string;
  city?: string;
  hourIndex?: number;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const SLOTS = [
  { time: '00:00', temp: 4, condition: 'Clear night', sky: 'linear-gradient(180deg, #1e293b 0%, #334155 58%, #475569 100%)' },
  { time: '03:00', temp: 3, condition: 'Chilly mist', sky: 'linear-gradient(180deg, #334155 0%, #475569 54%, #64748b 100%)' },
  { time: '07:30', temp: 3, condition: 'Partly cloudy', sky: 'linear-gradient(180deg, #4b5c77 0%, #8b8f98 52%, #bfa995 100%)' },
  { time: '10:30', temp: 7, condition: 'Bright breeze', sky: 'linear-gradient(180deg, #3b6ea5 0%, #7da4c8 56%, #d4c4b2 100%)' },
  { time: '13:30', temp: 11, condition: 'Mild sun', sky: 'linear-gradient(180deg, #2b6cb0 0%, #63a4db 56%, #c6d8e8 100%)' },
  { time: '16:40', temp: 10, condition: 'Windy', sky: 'linear-gradient(180deg, #526e94 0%, #869db7 56%, #c2a98e 100%)' },
  { time: '19:15', temp: 7, condition: 'Dusk clouds', sky: 'linear-gradient(180deg, #3c4666 0%, #7b6679 58%, #b9856f 100%)' },
  { time: '21:30', temp: 5, condition: 'Cool air', sky: 'linear-gradient(180deg, #1f2a44 0%, #394867 58%, #5b6378 100%)' },
  { time: '23:59', temp: 4, condition: 'Calm night', sky: 'linear-gradient(180deg, #172033 0%, #2a364f 60%, #404b63 100%)' },
] as const;

const DAYS = [
  { day: 'Mon', hi: 15, lo: 6 },
  { day: 'Tue', hi: 13, lo: 6 },
  { day: 'Wed', hi: 9, lo: 4 },
  { day: 'Thu', hi: 11, lo: 3 },
  { day: 'Fri', hi: 14, lo: 5 },
] as const;

export function WeatherCurveScrubber({
  euId = 'eu_weather_curve_scrubber',
  city = 'Seoul',
  hourIndex = 2,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: WeatherCurveScrubberProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const [idx, setIdx] = useState(() => clamp(Math.trunc(hourIndex), 0, SLOTS.length - 1));
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    setIdx(clamp(Math.trunc(hourIndex), 0, SLOTS.length - 1));
  }, [hourIndex]);

  const current = SLOTS[idx] ?? SLOTS[2]!;
  const animTemp = Math.round(useSpringValue(current.temp, 'snappy', reducedMotion));
  const animPos = useSpringValue(idx / (SLOTS.length - 1), 'snappy', reducedMotion);

  // Compute curve points (viewBox 280 x 72)
  const points = SLOTS.map((slot, i) => {
    const x = 14 + (i / (SLOTS.length - 1)) * 252;
    const norm = (slot.temp - 2) / 10;
    const y = 58 - norm * 42;
    return { x, y };
  });
  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  const rawIndex = animPos * (SLOTS.length - 1);
  const loIdx = clamp(Math.floor(rawIndex), 0, points.length - 1);
  const hiIdx = clamp(Math.ceil(rawIndex), 0, points.length - 1);
  const frac = rawIndex - loIdx;
  const dotX = points[loIdx]!.x + (points[hiIdx]!.x - points[loIdx]!.x) * frac;
  const dotY = points[loIdx]!.y + (points[hiIdx]!.y - points[loIdx]!.y) * frac;

  const scrubFromClientX = (clientX: number, rect: DOMRect) => {
    if (rect.width <= 0) return;
    const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
    setIdx(Math.round(ratio * (SLOTS.length - 1)));
  };

  return (
    <section
      data-eu-id={euId}
      data-hour-index={idx}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="天气气温折线交互卡片"
      style={{
        width: '100%',
        maxWidth: 340,
        boxSizing: 'border-box',
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        overflow: 'hidden',
        position: 'relative',
        color: '#ffffff',
        fontFamily: 'var(--kw-font-sans)',
        background: current.sky,
        padding: 20,
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em' }}>{city}</h3>
          <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.82)', marginTop: 2 }}>Thursday, Nov 12</div>
        </div>
        <span style={{ fontFamily: 'var(--kw-font-mono)', fontSize: 12, padding: '3px 8px', borderRadius: 999, background: 'rgba(15, 23, 42, 0.36)' }}>
          {current.time}
        </span>
      </header>

      <div>
        <div style={{ fontSize: 56, fontWeight: 300, lineHeight: 1, letterSpacing: '-0.04em', fontVariantNumeric: 'tabular-nums' }}>
          {animTemp}°
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8, fontSize: 13.5, color: 'rgba(255,255,255,0.9)' }}>
          <BlurTextMorph compact text={current.condition} reducedMotion={reducedMotion} lowGpu={lowGpu} blurPx={3} travelPx={3} />
          <span style={{ color: 'rgba(255,255,255,0.72)' }}>H 11° L 3°</span>
        </div>
      </div>

      {/* Interactive Scrubbing Curve */}
      <div
        role="slider"
        tabIndex={0}
        aria-label="沿 24 小时温度折线滑动选择时刻"
        aria-valuemin={0}
        aria-valuemax={SLOTS.length - 1}
        aria-valuenow={idx}
        aria-valuetext={`${current.time}, ${current.temp} degrees, ${current.condition}`}
        onPointerDown={(e) => {
          setDragging(true);
          scrubFromClientX(e.clientX, e.currentTarget.getBoundingClientRect());
        }}
        onPointerMove={(e) => {
          if (dragging) scrubFromClientX(e.clientX, e.currentTarget.getBoundingClientRect());
        }}
        onPointerUp={() => setDragging(false)}
        onPointerLeave={() => setDragging(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') setIdx((v) => Math.min(SLOTS.length - 1, v + 1));
          if (e.key === 'ArrowLeft') setIdx((v) => Math.max(0, v - 1));
        }}
        style={{
          position: 'relative',
          paddingTop: 24,
          cursor: 'ew-resize',
          touchAction: 'none',
          userSelect: 'none',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: `${(dotX / 280) * 100}%`,
            transform: 'translateX(-50%)',
            padding: '2px 8px',
            borderRadius: 999,
            background: 'rgba(15, 23, 42, 0.54)',
            color: '#ffffff',
            fontFamily: 'var(--kw-font-mono)',
            fontSize: 11,
            fontWeight: 600,
            pointerEvents: 'none',
          }}
        >
          {current.time}
        </div>
        <svg viewBox="0 0 280 72" width="100%" height="72" style={{ display: 'block', overflow: 'visible' }}>
          <path d={pathD} fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={dotX} cy={dotY} r="5.5" fill="#ffffff" stroke="rgba(15,23,42,0.4)" strokeWidth="2" />
        </svg>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--kw-font-mono)', fontSize: 11, color: 'rgba(255,255,255,0.75)', marginTop: 2 }}>
          <span>00</span><span>06</span><span>12</span><span>18</span><span>24</span>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
        {DAYS.map((item) => {
          const isToday = item.day === 'Thu';
          return (
            <div
              key={item.day}
              style={{
                padding: '8px 4px',
                borderRadius: 'var(--kw-radius-md)',
                background: isToday ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.09)',
                textAlign: 'center',
                fontSize: 12,
              }}
            >
              <div style={{ fontWeight: isToday ? 700 : 500, opacity: 0.88 }}>{item.day}</div>
              <div style={{ fontWeight: 700, marginTop: 4 }}>{item.hi}°</div>
              <div style={{ fontSize: 11, opacity: 0.72 }}>{item.lo}°</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
