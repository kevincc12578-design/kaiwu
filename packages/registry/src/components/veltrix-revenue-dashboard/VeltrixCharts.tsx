import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  VELTRIX_PERIODS,
  VELTRIX_PIPELINE_VIEWS,
  VELTRIX_REVENUE_SERIES,
  computePipelineArcs,
  computeRevenueMixColumns,
  formatPipelineMillions,
  type RevenueMixColumn,
  type VeltrixPipelineViewId,
  type VeltrixRangeId,
} from '../../internal/veltrix-metrics.js';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface VeltrixPipelineCardProps {
  range: VeltrixRangeId;
  pipelineViewIndex: number;
  onSelectPipelineView: (index: number) => void;
  onExportPipeline: () => void;
}

export function VeltrixPipelineCard({
  range,
  pipelineViewIndex,
  onSelectPipelineView,
  onExportPipeline,
}: VeltrixPipelineCardProps): React.ReactElement {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const period = VELTRIX_PERIODS[range];
  const safeIndex =
    pipelineViewIndex >= 0 && pipelineViewIndex < VELTRIX_PIPELINE_VIEWS.length
      ? pipelineViewIndex
      : 0;
  const view = VELTRIX_PIPELINE_VIEWS[safeIndex]!;
  const shares = period.pipelineShares[safeIndex]!;
  const totalAmount = period.pipelineTotals[safeIndex]!;

  const arcs = useMemo(
    () =>
      computePipelineArcs(
        view.labels.map((label, index) => ({ label, share: shares[index] ?? 0 })),
        180,
        6.5,
      ),
    [view.labels, shares],
  );

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const count = VELTRIX_PIPELINE_VIEWS.length;
    let nextIndex: number | null = null;
    if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = count - 1;
    else if (event.key === 'ArrowLeft') nextIndex = (safeIndex - 1 + count) % count;
    else if (event.key === 'ArrowRight') nextIndex = (safeIndex + 1) % count;
    if (nextIndex === null) return;
    event.preventDefault();
    onSelectPipelineView(nextIndex);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <article
      className="vx-card vx-pipeline"
      aria-labelledby="vx-pipeline-title"
      data-eu-id="eu_L2_vx_pipeline"
      data-eu-mutable="LOCKED"
    >
      <header className="vx-card-head">
        <h2 className="vx-chart-title" id="vx-pipeline-title">
          Pipeline breakdown
        </h2>
        <button
          className="vx-icon-button vx-card-action"
          id="vx-pipeline-export"
          type="button"
          aria-label="Export pipeline breakdown"
          onClick={onExportPipeline}
        >
          <svg className="vx-icon" aria-hidden="true">
            <use href="#vx-icon-arrow" />
          </svg>
        </button>
      </header>

      <div
        className="vx-segmented"
        id="vx-pipeline-tabs"
        role="tablist"
        aria-label="Pipeline groups"
        onKeyDown={handleTabKeyDown}
      >
        {VELTRIX_PIPELINE_VIEWS.map((tab, index) => {
          const selected = index === safeIndex;
          return (
            <button
              key={tab.key}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              className="vx-pill"
              id={tab.tabId}
              type="button"
              role="tab"
              data-pipeline={tab.key as VeltrixPipelineViewId}
              aria-controls="vx-pipeline-body"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onSelectPipelineView(index)}
            >
              {tab.tabLabel}
            </button>
          );
        })}
      </div>

      <div
        className="vx-pipeline-body"
        id="vx-pipeline-body"
        role="tabpanel"
        aria-labelledby={view.tabId}
      >
        <figure className="vx-gauge">
          <svg viewBox="0 0 264 142" aria-hidden="true">
            <defs>
              <linearGradient id="vx-gauge-shade" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.11" />
                <stop offset="68%" stopColor="#FFFFFF" stopOpacity="0.03" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
              <path id="vx-gauge-semicircle" d="M 16 130 A 116 116 0 0 1 248 130" />
            </defs>
            <g fill="none" strokeLinecap="round">
              <path
                className="vx-gauge-inner"
                d="M 32 130 A 100 100 0 0 1 232 130"
                strokeWidth="18"
              />
              <use className="vx-gauge-track" href="#vx-gauge-semicircle" strokeWidth="6.5" />
              {arcs.map((arc) => (
                <path
                  key={arc.index}
                  className={`vx-gauge-arc ${arc.toneClass}`}
                  d="M 16 130 A 116 116 0 0 1 248 130"
                  pathLength={180}
                  strokeWidth="6.5"
                  style={{
                    strokeDasharray: arc.dasharray,
                    strokeDashoffset: arc.dashoffset,
                  }}
                />
              ))}
            </g>
          </svg>
          <figcaption className="vx-gauge-readout">
            <span className="vx-kpi-val" id="vx-pipeline-total">
              {formatPipelineMillions(totalAmount)}
            </span>
            <span className="vx-muted" id="vx-pipeline-caption">
              {view.caption}
            </span>
          </figcaption>
        </figure>

        <dl className="vx-pipeline-key" id="vx-pipeline-key">
          {arcs.map((arc) => (
            <div key={arc.label}>
              <dt>
                <span className={`vx-dot ${arc.toneClass}`} aria-hidden="true" />
                {arc.label}
              </dt>
              <dd className="vx-num">{arc.percentageText}</dd>
            </div>
          ))}
        </dl>
      </div>
    </article>
  );
}

export interface VeltrixRevenueMixCardProps {
  range: VeltrixRangeId;
  monthCount: 6 | 12;
  onChangeMonthCount: (months: 6 | 12) => void;
  onExportMix: (columns: readonly RevenueMixColumn[]) => void;
  sixMonthButtonRef?: React.RefObject<HTMLButtonElement | null>;
}

export function VeltrixRevenueMixCard({
  range,
  monthCount,
  onChangeMonthCount,
  onExportMix,
  sixMonthButtonRef,
}: VeltrixRevenueMixCardProps): React.ReactElement {
  const cardRef = useRef<HTMLElement | null>(null);
  const headRef = useRef<HTMLElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const topSegmentRefs = useRef<Record<string, HTMLSpanElement | null>>({});

  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const [focusedLabel, setFocusedLabel] = useState<string | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ left: number; top: number }>({ left: 10, top: 64 });

  const columns = useMemo(
    () => computeRevenueMixColumns(monthCount, range),
    [monthCount, range],
  );

  const activeLabel = hoveredLabel ?? focusedLabel;
  const activeColumn = useMemo(
    () => (activeLabel ? columns.find((col) => col.label === activeLabel) ?? null : null),
    [activeLabel, columns],
  );

  const placeTooltip = useCallback(() => {
    if (!activeColumn) return;
    const card = cardRef.current;
    const head = headRef.current;
    const tooltip = tooltipRef.current;
    const topSeg = topSegmentRefs.current[activeColumn.label];
    if (!card || !head || !tooltip || !topSeg) return;

    const cardRect = card.getBoundingClientRect();
    const headBottom = head.getBoundingClientRect().bottom - cardRect.top;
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
  }, [activeColumn]);

  useIsomorphicLayoutEffect(() => {
    placeTooltip();
  }, [placeTooltip, monthCount, range]);

  useEffect(() => {
    const card = cardRef.current;
    if (!card || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => placeTooltip());
    observer.observe(card);
    return () => observer.disconnect();
  }, [placeTooltip]);

  return (
    <article
      ref={cardRef}
      className="vx-card vx-revenue-mix"
      id="vx-mix"
      aria-labelledby="vx-mix-title"
      data-eu-id="eu_L2_vx_revenue_mix"
      data-eu-mutable="OPEN"
    >
      <header ref={headRef} className="vx-card-head" id="vx-mix-head">
        <h2 className="vx-chart-title" id="vx-mix-title">
          Revenue mix
        </h2>
        <div className="vx-chart-actions">
          <div className="vx-segmented" id="vx-mix-period" role="group" aria-label="Revenue mix duration">
            <button
              ref={sixMonthButtonRef}
              className="vx-pill"
              id="vx-mix-six"
              type="button"
              data-months="6"
              aria-pressed={monthCount === 6}
              onClick={() => onChangeMonthCount(6)}
            >
              6 months
            </button>
            <button
              className="vx-pill"
              type="button"
              data-months="12"
              aria-pressed={monthCount === 12}
              onClick={() => onChangeMonthCount(12)}
            >
              12 months
            </button>
          </div>
          <button
            className="vx-icon-button vx-card-action"
            id="vx-mix-export"
            type="button"
            aria-label="Export revenue mix"
            onClick={() => onExportMix(columns)}
          >
            <svg className="vx-icon" aria-hidden="true">
              <use href="#vx-icon-arrow" />
            </svg>
          </button>
        </div>
      </header>

      <figure className="vx-revenue-figure" aria-labelledby="vx-mix-title">
        <div className="vx-plot">
          <div className="vx-axis vx-mono" aria-hidden="true">
            <span>60k</span>
            <span>40k</span>
            <span>20k</span>
            <span>0</span>
          </div>
          <div className="vx-plot-area">
            <div className="vx-guide-lines" aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
            </div>
            <div
              className="vx-columns"
              id="vx-columns"
              data-count={String(monthCount)}
              data-active={String(Boolean(activeColumn))}
              style={{ '--month-count': monthCount } as React.CSSProperties}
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
                          className={`vx-bar ${segment.colorClass}`}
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
          <ul className="vx-revenue-legend" id="vx-revenue-legend">
            {VELTRIX_REVENUE_SERIES.map((seriesItem) => (
              <li key={seriesItem.key}>
                <span className={`vx-dot ${seriesItem.colorClass}`} aria-hidden="true" />
                {seriesItem.label}
              </li>
            ))}
          </ul>
        </figcaption>
      </figure>

      <div
        ref={tooltipRef}
        className="vx-tooltip"
        id="vx-mix-tooltip"
        role="tooltip"
        hidden={!activeColumn}
        style={{
          insetInlineStart: `${tooltipPos.left}px`,
          insetBlockStart: `${tooltipPos.top}px`,
        }}
      >
        <strong id="vx-tooltip-title">
          {activeColumn ? `${activeColumn.label} · ${activeColumn.totalFormatted}` : ''}
        </strong>
        <dl id="vx-tooltip-values">
          {activeColumn?.segments.map((segment) => (
            <div key={segment.label}>
              <dt>
                <span className={`vx-dot ${segment.colorClass}`} aria-hidden="true" />
                {segment.label}
              </dt>
              <dd className="vx-num">{segment.formatted}</dd>
            </div>
          ))}
        </dl>
      </div>
    </article>
  );
}
