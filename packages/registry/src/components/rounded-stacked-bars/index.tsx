import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { clamp, useReducedMotion } from '../../shared/hooks.js';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface StackedBarSegment {
  readonly label: string;
  readonly amount: number;
  readonly formatted: string;
  readonly ratio: number;
  readonly colorClass?: string;
  readonly color?: string;
}

export interface StackedBarColumn {
  readonly label: string;
  readonly total: number;
  readonly totalFormatted: string;
  readonly ariaLabel: string;
  readonly segments: readonly StackedBarSegment[];
}

export interface StackedBarSeriesMeta {
  readonly key: string;
  readonly label: string;
  readonly colorClass?: string;
  readonly color?: string;
}

export interface RoundedStackedBarsProps {
  euId?: string;
  title?: string;
  monthCount?: 6 | 12 | '6' | '12' | string;
  columns?: readonly StackedBarColumn[];
  seriesLabels?: readonly StackedBarSeriesMeta[];
  axisTicks?: readonly string[];
  valueFormatter?: (value: number) => string;
  highlightIndex?: number | null;
  barRadius?: number;
  compact?: boolean;
  embedded?: boolean;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  // Optional host refs and DOM passthrough IDs for zero-drift embedding
  hostCardRef?: React.RefObject<HTMLElement | null>;
  hostHeadRef?: React.RefObject<HTMLElement | null>;
  figureLabelledBy?: string;
  columnsId?: string;
  legendId?: string;
  tooltipId?: string;
  tooltipTitleId?: string;
  tooltipValuesId?: string;
}

const DEFAULT_SERIES: readonly StackedBarSeriesMeta[] = [
  { key: 'enterprise', label: 'Enterprise', color: 'var(--kw-accent)' },
  { key: 'midmarket', label: 'Mid-market', color: 'var(--kw-pass)' },
  { key: 'growth', label: 'Growth', color: 'var(--kw-warn)' },
  { key: 'starter', label: 'Starter', color: 'var(--kw-ink-muted)' },
];

const DEFAULT_RAW_MONTHS: readonly (readonly [string, readonly [number, number, number, number]])[] = [
  ['May', [12_400, 9_400, 5_600, 2_800]],
  ['Jun', [13_100, 9_800, 5_900, 3_100]],
  ['Jul', [14_100, 10_100, 6_200, 3_300]],
  ['Aug', [14_800, 10_700, 6_300, 3_500]],
  ['Sep', [15_200, 11_500, 6_700, 3_600]],
  ['Oct', [15_800, 12_000, 7_200, 3_800]],
  ['Nov', [16_400, 12_600, 7_900, 3_900]],
  ['Dec', [17_100, 12_900, 8_100, 4_200]],
  ['Jan', [17_800, 13_300, 8_300, 4_400]],
  ['Feb', [18_600, 13_800, 8_600, 4_500]],
  ['Mar', [19_200, 14_600, 9_200, 4_800]],
  ['Apr', [20_000, 15_300, 9_600, 5_000]],
];

function defaultFormatK(value: number): string {
  return '$' + (value / 1_000).toFixed(1) + 'k';
}

function buildDefaultColumns(
  months: 6 | 12,
  formatter: (v: number) => string,
  series: readonly StackedBarSeriesMeta[],
): StackedBarColumn[] {
  const maxScale = 60_000;
  return DEFAULT_RAW_MONTHS.slice(-months).map(([label, values]) => {
    const total = values[0] + values[1] + values[2] + values[3];
    const totalFormatted = formatter(total);
    const segments: StackedBarSegment[] = series.map((meta, idx) => {
      const amount = values[idx] ?? 0;
      return {
        label: meta.label,
        amount,
        formatted: formatter(amount),
        ratio: amount / maxScale,
        colorClass: meta.colorClass,
        color: meta.color,
      };
    });
    return {
      label,
      total,
      totalFormatted,
      ariaLabel: [label, totalFormatted, ...segments.map((s) => `${s.label} ${s.formatted}`)].join(', '),
      segments,
    };
  });
}

export function RoundedStackedBars({
  euId = 'eu_rounded_stacked_bars',
  title = 'Revenue Mix',
  monthCount: monthCountProp = 6,
  columns: columnsProp,
  seriesLabels,
  axisTicks = ['60k', '40k', '20k', '0'],
  valueFormatter = defaultFormatK,
  highlightIndex = null,
  barRadius = 7.5,
  compact = false,
  embedded = false,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
  hostCardRef,
  hostHeadRef,
  figureLabelledBy,
  columnsId = 'vx-columns',
  legendId = 'vx-revenue-legend',
  tooltipId = 'vx-mix-tooltip',
  tooltipTitleId = 'vx-tooltip-title',
  tooltipValuesId = 'vx-tooltip-values',
}: RoundedStackedBarsProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const internalCardRef = useRef<HTMLElement | null>(null);
  const internalHeadRef = useRef<HTMLElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const topSegmentRefs = useRef<Record<string, HTMLSpanElement | null>>({});

  const parsedInitialMonths: 6 | 12 = Number(monthCountProp) === 12 ? 12 : 6;
  const [localMonths, setLocalMonths] = useState<6 | 12>(parsedInitialMonths);
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const [focusedLabel, setFocusedLabel] = useState<string | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ left: number; top: number }>({ left: 10, top: 64 });

  useEffect(() => {
    setLocalMonths(Number(monthCountProp) === 12 ? 12 : 6);
  }, [monthCountProp]);

  const effectiveMonths: 6 | 12 = columnsProp ? (columnsProp.length > 6 ? 12 : 6) : localMonths;
  const series = seriesLabels && seriesLabels.length > 0 ? seriesLabels : DEFAULT_SERIES;
  const columns = useMemo(
    () =>
      columnsProp && columnsProp.length > 0
        ? columnsProp
        : buildDefaultColumns(effectiveMonths, valueFormatter, series),
    [columnsProp, effectiveMonths, valueFormatter, series],
  );

  const highlightLabel =
    highlightIndex !== null && highlightIndex >= 0 && highlightIndex < columns.length
      ? columns[highlightIndex]!.label
      : null;

  const activeLabel = hoveredLabel ?? focusedLabel ?? highlightLabel;
  const activeColumn = useMemo(
    () => (activeLabel ? columns.find((col) => col.label === activeLabel) ?? null : null),
    [activeLabel, columns],
  );

  const cardRef = hostCardRef ?? internalCardRef;
  const headRef = hostHeadRef ?? internalHeadRef;

  const placeTooltip = useCallback(() => {
    if (!activeColumn) return;
    const card = cardRef.current;
    const head = headRef.current;
    const tooltip = tooltipRef.current;
    const topSeg = topSegmentRefs.current[activeColumn.label];
    if (!card || !tooltip || !topSeg) return;

    const cardRect = card.getBoundingClientRect();
    const headBottom = head ? head.getBoundingClientRect().bottom - cardRect.top : 36;
    const segRect = topSeg.getBoundingClientRect();
    const gap = 10;
    const pad = 10;
    const safeTop = Math.max(pad, headBottom + 8);
    const maxX = Math.max(pad, card.clientWidth - tooltip.offsetWidth - pad);
    const maxY = Math.max(safeTop, card.clientHeight - tooltip.offsetHeight - pad);
    const right = segRect.right - cardRect.left + gap;
    const left = segRect.left - cardRect.left - tooltip.offsetWidth - gap;
    const barTop = segRect.top - cardRect.top;
    const preferredY = barTop - tooltip.offsetHeight * 0.52;
    const x = right <= maxX ? right : left;

    setTooltipPos({
      left: Math.max(pad, Math.min(x, maxX)),
      top: Math.max(safeTop, Math.min(preferredY, maxY)),
    });
  }, [activeColumn, cardRef, headRef]);

  useIsomorphicLayoutEffect(() => {
    placeTooltip();
  }, [placeTooltip, effectiveMonths, columns]);

  useEffect(() => {
    const card = cardRef.current;
    if (!card || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => placeTooltip());
    observer.observe(card);
    return () => observer.disconnect();
  }, [cardRef, placeTooltip]);

  // Zero-drift embedded output matching VeltrixRevenueMixCard DOM tree byte-for-byte.
  if (embedded) {
    return (
      <>
        <figure className="vx-revenue-figure" aria-labelledby={figureLabelledBy}>
          <div className="vx-plot">
            <div className="vx-axis vx-mono" aria-hidden="true">
              {axisTicks.map((tick) => (
                <span key={tick}>{tick}</span>
              ))}
            </div>
            <div className="vx-plot-area">
              <div className="vx-guide-lines" aria-hidden="true">
                {axisTicks.map((tick) => (
                  <span key={tick} />
                ))}
              </div>
              <div
                className="vx-columns"
                id={columnsId}
                data-count={String(effectiveMonths)}
                data-active={String(Boolean(activeColumn))}
                style={{ '--month-count': effectiveMonths } as React.CSSProperties}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    setHoveredLabel(null);
                    setFocusedLabel(null);
                  }
                }}
              >
                {columns.map((col) => {
                  const isActive = activeColumn?.label === col.label;
                  return (
                    <button
                      key={col.label}
                      type="button"
                      className="vx-month"
                      aria-label={col.ariaLabel}
                      data-active={isActive ? 'true' : undefined}
                      onPointerEnter={() => setHoveredLabel(col.label)}
                      onPointerLeave={() =>
                        setHoveredLabel((prev) => (prev === col.label ? null : prev))
                      }
                      onFocus={() => setFocusedLabel(col.label)}
                      onBlur={() =>
                        setFocusedLabel((prev) => (prev === col.label ? null : prev))
                      }
                    >
                      <span className="vx-stack" aria-hidden="true">
                        {col.segments.map((segment, segIndex) => (
                          <span
                            key={segment.label}
                            ref={
                              segIndex === col.segments.length - 1
                                ? (el) => {
                                    topSegmentRefs.current[col.label] = el;
                                  }
                                : undefined
                            }
                            className={`vx-bar ${segment.colorClass ?? ''}`}
                            style={{ '--segment-ratio': segment.ratio } as React.CSSProperties}
                          />
                        ))}
                      </span>
                      <span className="vx-month-label">{col.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          <figcaption>
            <ul className="vx-revenue-legend" id={legendId}>
              {series.map((seriesItem) => (
                <li key={seriesItem.key}>
                  <span className={`vx-dot ${seriesItem.colorClass ?? ''}`} aria-hidden="true" />
                  {seriesItem.label}
                </li>
              ))}
            </ul>
          </figcaption>
        </figure>

        <div
          ref={tooltipRef}
          className="vx-tooltip"
          id={tooltipId}
          role="tooltip"
          hidden={!activeColumn}
          style={{
            insetInlineStart: `${tooltipPos.left}px`,
            insetBlockStart: `${tooltipPos.top}px`,
          }}
        >
          <strong id={tooltipTitleId}>
            {activeColumn ? `${activeColumn.label} · ${activeColumn.totalFormatted}` : ''}
          </strong>
          <dl id={tooltipValuesId}>
            {activeColumn?.segments.map((segment) => (
              <div key={segment.label}>
                <dt>
                  <span className={`vx-dot ${segment.colorClass ?? ''}`} aria-hidden="true" />
                  {segment.label}
                </dt>
                <dd className="vx-num">{segment.formatted}</dd>
              </div>
            ))}
          </dl>
        </div>
      </>
    );
  }

  const safeRadius = clamp(Number(barRadius) || 7.5, 2, 10);

  return (
    <section
      ref={internalCardRef}
      data-eu-id={euId}
      data-month-count={String(effectiveMonths)}
      className="kw-root"
      aria-label={title}
      style={{
        position: 'relative',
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
        ref={internalHeadRef}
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
        {!columnsProp && (
          <div role="group" aria-label="周期切换" style={{ display: 'inline-flex', gap: 4 }}>
            {([6, 12] as const).map((count) => {
              const active = effectiveMonths === count;
              return (
                <button
                  key={count}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLocalMonths(count)}
                  style={{
                    padding: '4px 9px',
                    borderRadius: 999,
                    border: `1px solid ${active ? 'var(--kw-accent)' : 'var(--kw-border)'}`,
                    background: active ? 'var(--kw-accent)' : 'var(--kw-surface-elevated)',
                    color: active ? 'var(--kw-accent-ink)' : 'var(--kw-ink)',
                    fontFamily: 'var(--kw-font-mono)',
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {count}M
                </button>
              );
            })}
          </div>
        )}
      </header>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'max-content minmax(0, 1fr)',
          columnGap: 10,
          minWidth: 0,
        }}
      >
        <div
          aria-hidden="true"
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            paddingBottom: 24,
            fontFamily: 'var(--kw-font-mono)',
            fontSize: 10.5,
            color: 'var(--kw-ink-muted)',
          }}
        >
          {axisTicks.map((tick) => (
            <span key={tick}>{tick}</span>
          ))}
        </div>

        <div style={{ position: 'relative', minWidth: 0, height: compact ? 168 : 210 }}>
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: '6px 0 24px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              pointerEvents: 'none',
            }}
          >
            {axisTicks.map((tick) => (
              <span
                key={tick}
                style={{
                  borderTop: '1px solid var(--kw-border)',
                  opacity: 0.65,
                }}
              />
            ))}
          </div>

          <div
            style={{
              position: 'relative',
              height: '100%',
              display: 'grid',
              gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`,
              columnGap: effectiveMonths === 12 ? 3 : 8,
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setHoveredLabel(null);
                setFocusedLabel(null);
              }
            }}
          >
            {columns.map((col) => {
              const isActive = activeColumn?.label === col.label;
              const dimmed = Boolean(activeColumn && !isActive);
              return (
                <button
                  key={col.label}
                  type="button"
                  aria-label={col.ariaLabel}
                  onPointerEnter={() => setHoveredLabel(col.label)}
                  onPointerLeave={() =>
                    setHoveredLabel((prev) => (prev === col.label ? null : prev))
                  }
                  onFocus={() => setFocusedLabel(col.label)}
                  onBlur={() =>
                    setFocusedLabel((prev) => (prev === col.label ? null : prev))
                  }
                  style={{
                    display: 'grid',
                    gridTemplateRows: 'minmax(0, 1fr) 24px',
                    padding: 0,
                    border: 0,
                    background: 'transparent',
                    cursor: 'pointer',
                    minWidth: 0,
                    opacity: dimmed ? 0.38 : 1,
                    transition: reducedMotion ? 'none' : 'opacity 160ms ease',
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      display: 'flex',
                      flexDirection: 'column-reverse',
                      justifyContent: 'flex-start',
                      alignItems: 'center',
                      gap: 3,
                      height: '100%',
                      width: '100%',
                    }}
                  >
                    {col.segments.map((segment, segIndex) => (
                      <span
                        key={segment.label}
                        ref={
                          segIndex === col.segments.length - 1
                            ? (el) => {
                                topSegmentRefs.current[col.label] = el;
                              }
                            : undefined
                        }
                        style={{
                          width: effectiveMonths === 12 ? '92%' : 'min(86%, 44px)',
                          height: `calc((100% - 9px) * ${segment.ratio})`,
                          borderRadius: effectiveMonths === 12 ? Math.min(safeRadius, 5) : safeRadius,
                          background: segment.color ?? 'var(--kw-accent)',
                          transition: reducedMotion
                            ? 'none'
                            : 'height 340ms var(--kw-ease-standard)',
                        }}
                      />
                    ))}
                  </span>
                  <span
                    style={{
                      alignSelf: 'end',
                      fontFamily: 'var(--kw-font-mono)',
                      fontSize: effectiveMonths === 12 ? 9.5 : 11,
                      color: isActive ? 'var(--kw-ink)' : 'var(--kw-ink-muted)',
                      fontWeight: isActive ? 700 : 500,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {col.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <ul
        style={{
          listStyle: 'none',
          margin: 0,
          padding: 0,
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          gap: '6px 14px',
          fontSize: 11.5,
          color: 'var(--kw-ink-muted)',
        }}
      >
        {series.map((item) => (
          <li key={item.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              aria-hidden="true"
              style={{
                width: 7,
                height: 7,
                borderRadius: 999,
                background: item.color ?? 'var(--kw-accent)',
              }}
            />
            {item.label}
          </li>
        ))}
      </ul>

      <div
        ref={tooltipRef}
        role="tooltip"
        hidden={!activeColumn}
        style={{
          position: 'absolute',
          zIndex: 4,
          left: `${tooltipPos.left}px`,
          top: `${tooltipPos.top}px`,
          width: 'min(176px, calc(100% - 20px))',
          padding: '10px 12px',
          borderRadius: 'var(--kw-radius-md)',
          border: '1px solid var(--kw-border)',
          background: 'var(--kw-surface-elevated)',
          color: 'var(--kw-ink)',
          boxShadow: lowGpu ? 'none' : 'var(--kw-shadow-md)',
          fontSize: 11.5,
          pointerEvents: 'none',
        }}
      >
        <strong style={{ display: 'block', marginBottom: 6 }}>
          {activeColumn ? `${activeColumn.label} · ${activeColumn.totalFormatted}` : ''}
        </strong>
        <dl style={{ margin: 0, display: 'grid', gap: 3 }}>
          {activeColumn?.segments.map((segment) => (
            <div
              key={segment.label}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
            >
              <dt style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--kw-ink-muted)' }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 999,
                    background: segment.color ?? 'var(--kw-accent)',
                  }}
                />
                {segment.label}
              </dt>
              <dd style={{ margin: 0, fontFamily: 'var(--kw-font-mono)', fontWeight: 700 }}>
                {segment.formatted}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export default RoundedStackedBars;
