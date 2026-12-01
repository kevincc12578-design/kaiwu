import React, { useId, useMemo, useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { clamp, useReducedMotion } from '../../shared/hooks.js';

export interface DataMetricCardProps {
  euId?: string;
  title?: string;
  unit?: string;
  sparklineSmooth?: number;
  elevation?: number;
  compact?: boolean;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const SERIES_BY_RANGE: Record<'7D' | '30D' | '90D', { value: string; delta: string; positive: boolean; points: number[] }> = {
  '7D': { value: '99.42', delta: '+1.8%', positive: true, points: [88, 91, 90, 94, 95, 97, 99.4] },
  '30D': { value: '98.86', delta: '+4.2%', positive: true, points: [82, 85, 84, 89, 92, 91, 95, 97, 98.9] },
  '90D': { value: '96.15', delta: '-0.6%', positive: false, points: [98, 97, 95, 96, 94, 95, 96.2] },
};

function buildSparklinePath(points: number[], width: number, height: number, smooth: number): {
  line: string;
  area: string;
  lastX: number;
  lastY: number;
} {
  const padX = 6;
  const padY = 8;
  const minVal = Math.min(...points);
  const maxVal = Math.max(...points);
  const span = Math.max(0.001, maxVal - minVal);
  const coords = points.map((v, i) => ({
    x: padX + (i / Math.max(1, points.length - 1)) * (width - padX * 2),
    y: height - padY - ((v - minVal) / span) * (height - padY * 2),
  }));

  let line = `M ${coords[0]!.x.toFixed(2)} ${coords[0]!.y.toFixed(2)}`;
  const t = clamp(smooth, 0, 1) * 0.45;
  for (let i = 1; i < coords.length; i += 1) {
    const prev = coords[i - 1]!;
    const curr = coords[i]!;
    if (t <= 0.01) {
      line += ` L ${curr.x.toFixed(2)} ${curr.y.toFixed(2)}`;
    } else {
      const dx = (curr.x - prev.x) * t;
      line += ` C ${(prev.x + dx).toFixed(2)} ${prev.y.toFixed(2)}, ${(curr.x - dx).toFixed(2)} ${curr.y.toFixed(2)}, ${curr.x.toFixed(2)} ${curr.y.toFixed(2)}`;
    }
  }
  const last = coords[coords.length - 1]!;
  const area = `${line} L ${last.x.toFixed(2)} ${(height - 2).toFixed(2)} L ${coords[0]!.x.toFixed(2)} ${(height - 2).toFixed(2)} Z`;
  return { line, area, lastX: last.x, lastY: last.y };
}

export function DataMetricCard({
  euId = 'eu_data_metric_card',
  title = '门禁通过率',
  unit = '%',
  sparklineSmooth = 0.45,
  elevation = 1,
  compact = false,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: DataMetricCardProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const [range, setRange] = useState<'7D' | '30D' | '90D'>('30D');
  const gradId = useId();
  const safeSmooth = clamp(Number(sparklineSmooth) || 0, 0, 1);
  const safeElev = Math.round(clamp(Number(elevation) || 0, 0, 2));

  const current = SERIES_BY_RANGE[range];
  const { line, area, lastX, lastY } = useMemo(
    () => buildSparklinePath(current.points, 220, compact ? 52 : 72, safeSmooth),
    [current.points, compact, safeSmooth],
  );

  const shadow =
    lowGpu || safeElev === 0
      ? 'none'
      : safeElev === 1
        ? 'var(--kw-shadow-sm)'
        : 'var(--kw-shadow-md)';

  return (
    <section
      data-eu-id={euId}
      data-range={range}
      className="kw-root"
      aria-label={title}
      style={{
        width: '100%',
        maxWidth: '100%',
        padding: compact ? '12px 14px' : '18px 20px',
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: safeElev === 2 ? 'var(--kw-surface-elevated)' : 'var(--kw-surface)',
        boxShadow: shadow,
        display: 'flex',
        flexDirection: 'column',
        gap: compact ? 8 : 14,
        transition: reducedMotion ? 'none' : 'box-shadow 200ms var(--kw-ease-standard)',
      }}
    >
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ fontSize: compact ? 13 : 14, fontWeight: 700, color: 'var(--kw-ink)' }}>{title}</div>
        <div role="group" aria-label="统计周期" style={{ display: 'inline-flex', gap: 4 }}>
          {(['7D', '30D', '90D'] as const).map((r) => {
            const active = range === r;
            return (
              <button
                key={r}
                type="button"
                aria-pressed={active}
                onClick={() => setRange(r)}
                style={{
                  padding: '3px 8px',
                  borderRadius: 'var(--kw-radius-sm)',
                  border: '1px solid var(--kw-border)',
                  background: active ? 'var(--kw-accent)' : 'transparent',
                  color: active ? 'var(--kw-accent-ink)' : 'var(--kw-ink-muted)',
                  fontFamily: 'var(--kw-font-mono)',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {r}
              </button>
            );
          })}
        </div>
      </header>

      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <div
          style={{
            fontSize: compact ? 26 : 34,
            fontWeight: 800,
            letterSpacing: '-0.03em',
            lineHeight: 1.05,
            fontVariantNumeric: 'tabular-nums',
            fontFamily: 'var(--kw-font-sans)',
            color: 'var(--kw-ink)',
          }}
        >
          {current.value}
          <span style={{ fontSize: compact ? 14 : 18, fontWeight: 600, marginLeft: 2, color: 'var(--kw-ink-muted)' }}>
            {unit}
          </span>
        </div>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: '3px 8px',
            borderRadius: 999,
            border: '1px solid var(--kw-border)',
            fontFamily: 'var(--kw-font-mono)',
            fontSize: 12,
            fontWeight: 700,
            fontVariantNumeric: 'tabular-nums',
            color: current.positive ? 'var(--kw-pass)' : 'var(--kw-fail)',
          }}
        >
          {current.positive ? <TrendingUp size={13} aria-hidden="true" /> : <TrendingDown size={13} aria-hidden="true" />}
          {current.delta}
        </span>
      </div>

      <svg
        viewBox={`0 0 220 ${compact ? 52 : 72}`}
        width="100%"
        height={compact ? 52 : 72}
        role="img"
        aria-label={`${title} ${range} 趋势折线`}
        style={{ display: 'block', overflow: 'visible' }}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--kw-accent)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--kw-accent)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${gradId})`} />
        <path
          d={line}
          fill="none"
          stroke="var(--kw-accent)"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={lastX} cy={lastY} r={3.6} fill="var(--kw-accent)" stroke="var(--kw-surface)" strokeWidth={1.8} />
      </svg>
    </section>
  );
}

export default DataMetricCard;
