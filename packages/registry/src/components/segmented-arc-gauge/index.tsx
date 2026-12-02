import React, { useId, useMemo, useState } from 'react';
import { clamp, useReducedMotion } from '../../shared/hooks.js';

export interface SegmentedArcItem {
  readonly label: string;
  readonly share: number;
  readonly color?: string;
  readonly strokeVar?: string;
  readonly toneClass?: string;
}

export interface ComputedSegmentedArc {
  readonly index: number;
  readonly label: string;
  readonly share: number;
  readonly percentageText: string;
  readonly span: number;
  readonly dasharray: string;
  readonly dashoffset: string;
  readonly toneClass: string;
  readonly color?: string;
  readonly strokeVar?: string;
}

export interface SegmentedArcGaugeProps {
  euId?: string;
  title?: string;
  scenario?: 'stages' | 'channels' | 'tiers' | string;
  segments?: readonly SegmentedArcItem[];
  totalLabel?: string;
  centerValue?: string;
  activeIndex?: number | null;
  onActiveIndexChange?: (index: number | null) => void;
  gap?: number;
  pathLength?: number;
  strokeWidth?: number;
  innerStrokeWidth?: number;
  compact?: boolean;
  embedded?: boolean;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  // Optional DOM passthrough hooks for zero-drift host embedding
  figureClassName?: string;
  svgShadeId?: string;
  semicircleId?: string;
  totalId?: string;
  captionId?: string;
  keyListId?: string;
  keyListClassName?: string;
  readoutClassName?: string;
  valueClassName?: string;
  mutedClassName?: string;
  dotClassName?: string;
  numClassName?: string;
}

const DEFAULT_SCENARIOS: Record<
  'stages' | 'channels' | 'tiers',
  { centerValue: string; totalLabel: string; segments: readonly SegmentedArcItem[] }
> = {
  stages: {
    centerValue: '$1.28M',
    totalLabel: 'open pipeline',
    segments: [
      { label: 'Discovery', share: 48, strokeVar: '--kw-accent' },
      { label: 'Evaluation', share: 26, strokeVar: '--kw-pass' },
      { label: 'Proposal', share: 16, strokeVar: '--kw-warn' },
      { label: 'Closed won', share: 10, strokeVar: '--kw-ink-muted' },
    ],
  },
  channels: {
    centerValue: '$1.19M',
    totalLabel: 'attributed pipeline',
    segments: [
      { label: 'Inbound', share: 35, strokeVar: '--kw-accent' },
      { label: 'Outbound', share: 28, strokeVar: '--kw-pass' },
      { label: 'Partners', share: 22, strokeVar: '--kw-warn' },
      { label: 'Referrals', share: 15, strokeVar: '--kw-ink-muted' },
    ],
  },
  tiers: {
    centerValue: '$1.13M',
    totalLabel: 'pipeline by tier',
    segments: [
      { label: 'Enterprise', share: 46, strokeVar: '--kw-accent' },
      { label: 'Mid-market', share: 27, strokeVar: '--kw-pass' },
      { label: 'Growth', share: 17, strokeVar: '--kw-warn' },
      { label: 'Starter', share: 10, strokeVar: '--kw-ink-muted' },
    ],
  },
};

const FALLBACK_COLORS = [
  'var(--kw-accent)',
  'var(--kw-pass)',
  'var(--kw-warn)',
  'var(--kw-ink-muted)',
] as const;

export function computeSegmentedArcs(
  segments: readonly SegmentedArcItem[],
  pathLength = 180,
  gap = 6.5,
): ComputedSegmentedArc[] {
  if (segments.length === 0) return [];
  const totalShare = segments.reduce((sum, item) => sum + Math.max(0, item.share), 0) || 100;
  const normalizedScale = totalShare === 100 ? 1 : 100 / totalShare;
  const availableArc = Math.max(12, pathLength - gap * (segments.length - 1));
  let offset = 0;

  return segments.map((item, index) => {
    const share = Math.max(0, item.share);
    const span = (availableArc * (share * normalizedScale)) / 100;
    const computed: ComputedSegmentedArc = {
      index,
      label: item.label,
      share,
      percentageText: `${share}%`,
      span,
      dasharray: `${span} ${pathLength}`,
      dashoffset: String(-offset),
      toneClass: item.toneClass ?? `vx-gauge-tone-${index}`,
      color: item.color,
      strokeVar: item.strokeVar,
    };
    offset += span + gap;
    return computed;
  });
}

export function SegmentedArcGauge({
  euId = 'eu_segmented_arc_gauge',
  title = 'Pipeline Distribution',
  scenario = 'stages',
  segments: segmentsProp,
  totalLabel: totalLabelProp,
  centerValue: centerValueProp,
  activeIndex: controlledActiveIndex,
  onActiveIndexChange,
  gap = 6.5,
  pathLength = 180,
  strokeWidth = 6.5,
  innerStrokeWidth = 18,
  compact = false,
  embedded = false,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
  figureClassName = 'vx-gauge',
  svgShadeId,
  semicircleId,
  totalId,
  captionId,
  keyListId,
  keyListClassName = 'vx-pipeline-key',
  readoutClassName = 'vx-gauge-readout',
  valueClassName = 'vx-kpi-val',
  mutedClassName = 'vx-muted',
  dotClassName = 'vx-dot',
  numClassName = 'vx-num',
}: SegmentedArcGaugeProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const autoId = useId();
  const [internalActive, setInternalActive] = useState<number | null>(null);

  const safeScenario =
    scenario === 'channels' || scenario === 'tiers' ? scenario : 'stages';
  const preset = DEFAULT_SCENARIOS[safeScenario];
  const segments = segmentsProp && segmentsProp.length > 0 ? segmentsProp : preset.segments;
  const totalLabel = totalLabelProp ?? preset.totalLabel;
  const centerValue = centerValueProp ?? preset.centerValue;
  const safeGap = clamp(Number(gap) || 6.5, 2, 12);
  const safeStroke = clamp(Number(strokeWidth) || 6.5, 4, 11);

  const activeIndex =
    controlledActiveIndex !== undefined ? controlledActiveIndex : internalActive;

  const setActive = (next: number | null) => {
    if (controlledActiveIndex === undefined) {
      setInternalActive(next);
    }
    onActiveIndexChange?.(next);
  };

  const arcs = useMemo(
    () => computeSegmentedArcs(segments, pathLength, safeGap),
    [segments, pathLength, safeGap],
  );

  const resolvedShadeId = svgShadeId ?? `${autoId}-shade`;
  const resolvedSemiId = semicircleId ?? `${autoId}-semi`;

  // Zero-drift embedded output matching VeltrixPipelineCard DOM tree byte-for-byte.
  if (embedded) {
    return (
      <>
        <figure className={figureClassName}>
          <svg viewBox="0 0 264 142" aria-hidden="true">
            <defs>
              <linearGradient id={resolvedShadeId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.11" />
                <stop offset="68%" stopColor="#FFFFFF" stopOpacity="0.03" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
              <path id={resolvedSemiId} d="M 16 130 A 116 116 0 0 1 248 130" />
            </defs>
            <g fill="none" strokeLinecap="round">
              <path
                className="vx-gauge-inner"
                d="M 32 130 A 100 100 0 0 1 232 130"
                strokeWidth={String(innerStrokeWidth)}
              />
              <use
                className="vx-gauge-track"
                href={`#${resolvedSemiId}`}
                strokeWidth={String(safeStroke)}
              />
              {arcs.map((arc) => (
                <path
                  key={arc.index}
                  className={`vx-gauge-arc ${arc.toneClass}`}
                  d="M 16 130 A 116 116 0 0 1 248 130"
                  pathLength={pathLength}
                  strokeWidth={String(safeStroke)}
                  style={{
                    strokeDasharray: arc.dasharray,
                    strokeDashoffset: arc.dashoffset,
                    opacity: activeIndex === null || activeIndex === arc.index ? 1 : 0.38,
                  }}
                />
              ))}
            </g>
          </svg>
          <figcaption className={readoutClassName}>
            <span className={valueClassName} id={totalId}>
              {centerValue}
            </span>
            <span className={mutedClassName} id={captionId}>
              {totalLabel}
            </span>
          </figcaption>
        </figure>

        <dl className={keyListClassName} id={keyListId}>
          {arcs.map((arc) => (
            <div
              key={arc.label}
              onPointerEnter={() => setActive(arc.index)}
              onPointerLeave={() => setActive(null)}
            >
              <dt>
                <span className={`${dotClassName} ${arc.toneClass}`} aria-hidden="true" />
                {arc.label}
              </dt>
              <dd className={numClassName}>{arc.percentageText}</dd>
            </div>
          ))}
        </dl>
      </>
    );
  }

  const focusedArc = activeIndex !== null ? arcs[activeIndex] ?? null : null;

  const handleSegmentKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = arcs.length;
    if (count === 0) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((index + 1) % count);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index - 1 + count) % count);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActive(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActive(count - 1);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setActive(null);
    }
  };

  return (
    <section
      data-eu-id={euId}
      data-active-segment={activeIndex !== null ? String(activeIndex) : 'all'}
      className="kw-root"
      aria-label={title}
      style={{
        width: '100%',
        maxWidth: '100%',
        padding: compact ? 14 : 20,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        boxShadow: lowGpu ? 'none' : 'var(--kw-shadow-sm)',
        display: 'flex',
        flexDirection: 'column',
        gap: compact ? 10 : 14,
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <strong style={{ fontSize: compact ? 14 : 15, fontWeight: 700, color: 'var(--kw-ink)' }}>
          {title}
        </strong>
        <span
          style={{
            fontFamily: 'var(--kw-font-mono)',
            fontSize: 11,
            color: 'var(--kw-ink-muted)',
          }}
        >
          {arcs.length} segments · gap {safeGap}
        </span>
      </header>

      <figure
        style={{
          position: 'relative',
          margin: '0 auto',
          width: 'min(100%, 260px)',
          maxWidth: '100%',
        }}
      >
        <svg
          viewBox="0 0 264 142"
          role="img"
          aria-label={`${title} ${centerValue} ${totalLabel}`}
          style={{ display: 'block', width: '100%', height: 'auto', overflow: 'visible' }}
        >
          <defs>
            <linearGradient id={resolvedShadeId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--kw-ink)" stopOpacity="0.09" />
              <stop offset="72%" stopColor="var(--kw-ink)" stopOpacity="0.02" />
              <stop offset="100%" stopColor="var(--kw-ink)" stopOpacity="0" />
            </linearGradient>
            <path id={resolvedSemiId} d="M 16 130 A 116 116 0 0 1 248 130" />
          </defs>
          <g fill="none" strokeLinecap="round">
            <path
              d="M 32 130 A 100 100 0 0 1 232 130"
              stroke={`url(#${resolvedShadeId})`}
              strokeWidth={innerStrokeWidth}
            />
            <use
              href={`#${resolvedSemiId}`}
              stroke="var(--kw-border)"
              strokeWidth={safeStroke}
            />
            {arcs.map((arc) => {
              const strokeColor =
                arc.color ??
                (arc.strokeVar ? `var(${arc.strokeVar})` : FALLBACK_COLORS[arc.index % FALLBACK_COLORS.length]);
              const isHighlighted = activeIndex === null || activeIndex === arc.index;
              return (
                <path
                  key={arc.index}
                  d="M 16 130 A 116 116 0 0 1 248 130"
                  pathLength={pathLength}
                  stroke={strokeColor}
                  strokeWidth={activeIndex === arc.index ? safeStroke + 1.6 : safeStroke}
                  style={{
                    strokeDasharray: arc.dasharray,
                    strokeDashoffset: arc.dashoffset,
                    opacity: isHighlighted ? 1 : 0.3,
                    transition: reducedMotion
                      ? 'none'
                      : 'stroke-dasharray 360ms var(--kw-ease-standard), stroke-dashoffset 360ms var(--kw-ease-standard), opacity 180ms ease',
                  }}
                />
              );
            })}
          </g>
        </svg>

        <figcaption
          style={{
            position: 'absolute',
            inset: 'auto 0 6%',
            display: 'grid',
            justifyItems: 'center',
            gap: 2,
            textAlign: 'center',
          }}
        >
          <span
            style={{
              fontFamily: 'var(--kw-font-sans)',
              fontSize: compact ? 22 : 26,
              fontWeight: 800,
              letterSpacing: '-0.03em',
              fontVariantNumeric: 'tabular-nums',
              color: 'var(--kw-ink)',
            }}
          >
            {focusedArc ? focusedArc.percentageText : centerValue}
          </span>
          <span
            style={{
              fontFamily: 'var(--kw-font-mono)',
              fontSize: 11,
              color: 'var(--kw-ink-muted)',
            }}
          >
            {focusedArc ? focusedArc.label : totalLabel}
          </span>
        </figcaption>
      </figure>

      <div
        role="group"
        aria-label="分段指标明细"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(128px, 1fr))',
          gap: 6,
        }}
      >
        {arcs.map((arc) => {
          const dotColor =
            arc.color ??
            (arc.strokeVar ? `var(${arc.strokeVar})` : FALLBACK_COLORS[arc.index % FALLBACK_COLORS.length]);
          const isSelected = activeIndex === arc.index;
          return (
            <button
              key={arc.label}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setActive(isSelected ? null : arc.index)}
              onPointerEnter={() => setActive(arc.index)}
              onPointerLeave={() => setActive(null)}
              onKeyDown={(event) => handleSegmentKeyDown(event, arc.index)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: compact ? '6px 8px' : '7px 10px',
                borderRadius: 'var(--kw-radius-sm)',
                border: `1px solid ${isSelected ? 'var(--kw-accent)' : 'var(--kw-border)'}`,
                background: isSelected ? 'var(--kw-surface-elevated)' : 'var(--kw-bg)',
                color: 'var(--kw-ink)',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 999,
                    background: dotColor,
                    flexShrink: 0,
                  }}
                />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {arc.label}
                </span>
              </span>
              <span
                style={{
                  fontFamily: 'var(--kw-font-mono)',
                  fontSize: 11.5,
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {arc.percentageText}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default SegmentedArcGauge;
