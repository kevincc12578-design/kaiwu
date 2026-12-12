import React, { useEffect, useState } from 'react';
import { useReducedMotion, useSpringCss, useSpringValue } from '../../shared/hooks.js';
import { BlurTextMorph } from '../blur-text-morph/index.js';

export type CommuteMode = 'drive' | 'transit' | 'walk' | 'bike';

export interface CommuteRouteSwitcherProps {
  euId?: string;
  mode?: CommuteMode;
  destination?: string;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const ROUTES: ReadonlyArray<{
  id: CommuteMode;
  label: string;
  minutes: number;
  arrive: string;
  via: string;
  traffic: string;
  color: string;
  dashed: boolean;
  ratio: number;
}> = [
  { id: 'drive', label: 'Drive', minutes: 16, arrive: '8:56 AM', via: 'via Howard St · 2.6 mi', traffic: 'Usual traffic', color: '#2563eb', dashed: false, ratio: 0.72 },
  { id: 'transit', label: 'Transit', minutes: 24, arrive: '9:04 AM', via: 'Muni N-Judah · 4 stops', traffic: 'On schedule', color: '#0d9488', dashed: false, ratio: 0.82 },
  { id: 'walk', label: 'Walk', minutes: 49, arrive: '9:29 AM', via: 'via Valencia St · 2.4 mi', traffic: 'Mostly flat', color: '#7c3aed', dashed: true, ratio: 0.96 },
  { id: 'bike', label: 'Bike', minutes: 19, arrive: '8:59 AM', via: 'via Folsom Bikeway · 2.5 mi', traffic: 'Protected lane', color: '#ea580c', dashed: false, ratio: 0.78 },
];

export function CommuteRouteSwitcher({
  euId = 'eu_commute_route_switcher',
  mode = 'drive',
  destination = 'Work · 535 Mission St',
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: CommuteRouteSwitcherProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const spring = useSpringCss('snappy', reducedMotion);
  const [activeMode, setActiveMode] = useState<CommuteMode>(mode);

  useEffect(() => {
    setActiveMode(mode);
  }, [mode]);

  const activeIndex = Math.max(0, ROUTES.findIndex((r) => r.id === activeMode));
  const route = ROUTES[activeIndex] ?? ROUTES[0]!;
  const animatedMinutes = Math.round(useSpringValue(route.minutes, 'snappy', reducedMotion));
  const [title, address] = destination.includes('·')
    ? destination.split('·').map((s) => s.trim())
    : [destination, '535 Mission St'];

  return (
    <section
      data-eu-id={euId}
      data-mode={activeMode}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="通勤路线切换卡片"
      style={{
        width: '100%',
        maxWidth: 420,
        boxSizing: 'border-box',
        padding: 18,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        fontFamily: 'var(--kw-font-sans)',
        color: 'var(--kw-ink)',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      <header style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--kw-ink)' }}>{title}</h3>
          <div style={{ fontSize: 12.5, color: 'var(--kw-ink-muted)', marginTop: 2 }}>{address}</div>
        </div>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--kw-ink-muted)' }}>Leave now</span>
      </header>

      <div
        role="tablist"
        aria-label="出行方式"
        style={{
          position: 'relative',
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          padding: 3,
          borderRadius: 'var(--kw-radius-md)',
          background: 'var(--kw-surface-elevated)',
          border: '1px solid var(--kw-border)',
        }}
      >
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 3,
            bottom: 3,
            left: 3,
            width: 'calc((100% - 6px) / 4)',
            borderRadius: 'calc(var(--kw-radius-md) - 2px)',
            background: 'var(--kw-surface)',
            border: '1px solid var(--kw-border)',
            boxShadow: lowGpu ? 'none' : '0 2px 6px rgba(15, 23, 42, 0.08)',
            transform: `translateX(${activeIndex * 100}%)`,
            transition: reducedMotion ? 'none' : `transform ${spring.durationMs}ms ${spring.easing}`,
            pointerEvents: 'none',
          }}
        />
        {ROUTES.map((item) => {
          const active = item.id === activeMode;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveMode(item.id)}
              style={{
                position: 'relative',
                zIndex: 1,
                border: 'none',
                background: 'transparent',
                padding: '7px 4px',
                fontSize: 12.5,
                fontWeight: active ? 700 : 500,
                color: active ? 'var(--kw-ink)' : 'var(--kw-ink-muted)',
                cursor: 'pointer',
                transition: reducedMotion ? 'none' : 'color 180ms ease',
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6 }}>
          <span
            style={{
              fontSize: 40,
              fontWeight: 700,
              lineHeight: 1,
              letterSpacing: '-0.04em',
              fontVariantNumeric: 'tabular-nums',
              color: 'var(--kw-ink)',
            }}
          >
            {animatedMinutes}
          </span>
          <span style={{ fontSize: 15, fontWeight: 500, color: 'var(--kw-ink-muted)' }}>min</span>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 11.5, color: 'var(--kw-ink-muted)' }}>Arrive</div>
          <div style={{ fontSize: 14.5, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--kw-ink)' }}>
            <BlurTextMorph compact text={route.arrive} reducedMotion={reducedMotion} lowGpu={lowGpu} blurPx={3} travelPx={4} />
          </div>
        </div>
      </div>

      {/* Compositor-safe route progress bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span
          aria-hidden="true"
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            border: '2px solid var(--kw-ink)',
            flex: 'none',
          }}
        />
        <div
          style={{
            position: 'relative',
            flex: 1,
            height: 6,
            borderRadius: 999,
            background: 'var(--kw-surface-elevated)',
            overflow: 'hidden',
          }}
        >
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 999,
              transformOrigin: 'left center',
              transform: `scaleX(${route.ratio})`,
              background: route.dashed
                ? `repeating-linear-gradient(90deg, ${route.color} 0 8px, transparent 8px 13px)`
                : route.color,
              transition: reducedMotion ? 'none' : `transform ${spring.durationMs}ms ${spring.easing}, background-color 220ms ease`,
            }}
          />
        </div>
        <span
          aria-hidden="true"
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            background: 'var(--kw-ink)',
            flex: 'none',
          }}
        />
      </div>

      <footer style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5, color: 'var(--kw-ink-muted)', gap: 8 }}>
        <BlurTextMorph compact text={route.via} reducedMotion={reducedMotion} lowGpu={lowGpu} blurPx={3} travelPx={3} />
        <BlurTextMorph compact text={route.traffic} reducedMotion={reducedMotion} lowGpu={lowGpu} blurPx={3} travelPx={3} />
      </footer>
    </section>
  );
}
