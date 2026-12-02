import React, { useMemo, useRef } from 'react';
import {
  VELTRIX_PERIODS,
  VELTRIX_PIPELINE_VIEWS,
  VELTRIX_REVENUE_SERIES,
  computeRevenueMixColumns,
  formatPipelineMillions,
  type RevenueMixColumn,
  type VeltrixPipelineViewId,
  type VeltrixRangeId,
} from '../../internal/veltrix-metrics.js';
import { SegmentedArcGauge } from '../segmented-arc-gauge/index.js';
import { RoundedStackedBars } from '../rounded-stacked-bars/index.js';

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

  const segments = useMemo(
    () =>
      view.labels.map((label, index) => ({
        label,
        share: shares[index] ?? 0,
        toneClass: `vx-gauge-tone-${index}`,
      })),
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
        <SegmentedArcGauge
          embedded
          segments={segments}
          centerValue={formatPipelineMillions(totalAmount)}
          totalLabel={view.caption}
          pathLength={180}
          gap={6.5}
          strokeWidth={6.5}
          innerStrokeWidth={18}
          svgShadeId="vx-gauge-shade"
          semicircleId="vx-gauge-semicircle"
          totalId="vx-pipeline-total"
          captionId="vx-pipeline-caption"
          keyListId="vx-pipeline-key"
        />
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

  const columns = useMemo(
    () => computeRevenueMixColumns(monthCount, range),
    [monthCount, range],
  );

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

      <RoundedStackedBars
        embedded
        monthCount={monthCount}
        columns={columns}
        seriesLabels={VELTRIX_REVENUE_SERIES}
        hostCardRef={cardRef}
        hostHeadRef={headRef}
        figureLabelledBy="vx-mix-title"
        columnsId="vx-columns"
        legendId="vx-revenue-legend"
        tooltipId="vx-mix-tooltip"
        tooltipTitleId="vx-tooltip-title"
        tooltipValuesId="vx-tooltip-values"
      />
    </article>
  );
}
