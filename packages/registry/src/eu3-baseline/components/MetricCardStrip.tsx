import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { MetricCardStripProps, MetricItem, MetricTrendDirection } from '../types.js';
import { cx, useRegisterEu3Component } from './eu3Runtime.js';

const TREND_ICON = {
  up: ArrowUpRight,
  down: ArrowDownRight,
  flat: Minus,
} satisfies Record<MetricTrendDirection, typeof Minus>;

export function MetricCardStrip({
  items,
  columns,
  onSelectItem,
  euId,
  euLabel,
  euEvidence,
  euMutability,
  euLevel,
  euMetaSlot,
}: MetricCardStripProps) {
  const euAttrs = useRegisterEu3Component(
    'MetricCardStrip',
    { euId, euLabel: euLabel ?? 'KPI 指标卡带', euEvidence, euMutability, euLevel, euMetaSlot },
    'KPI 指标卡带',
  );

  const renderCardInner = (item: MetricItem) => {
    const trend = item.trend ?? 'flat';
    const TrendIcon = TREND_ICON[trend];
    const progressPct =
      item.progress !== undefined && Number.isFinite(item.progress)
        ? Math.max(0, Math.min(100, item.progress))
        : null;

    return (
      <>
        <div className="kwb-metric-header">
          <span className="kwb-metric-label">{item.label}</span>
          {item.delta && (
            <span className={`kwb-metric-trend kwb-metric-trend--${trend}`}>
              <TrendIcon size={12} aria-hidden="true" />
              <span>{item.delta}</span>
            </span>
          )}
        </div>
        <div className="kwb-metric-value-row">
          <div className="kwb-metric-value">
            <span>{item.value}</span>
            {item.unit && <span className="kwb-metric-unit">{item.unit}</span>}
          </div>
        </div>
        {progressPct !== null && (
          <div
            className="kwb-metric-progress"
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${item.label} 进度 ${progressPct}%`}
          >
            <div
              className={cx('kwb-metric-progress-fill', item.tone && `kwb-metric-progress-fill--${item.tone}`)}
              style={{ transform: `scaleX(${progressPct / 100})` }}
            />
          </div>
        )}
        {item.caption && <div className="kwb-metric-note">{item.caption}</div>}
      </>
    );
  };

  return (
    <div {...euAttrs} className={cx('kwb-metric-strip', columns && `kwb-metric-strip--cols-${columns}`)}>
      {items.map((item) => {
        const cardClass = cx(
          'kwb-metric-card',
          onSelectItem && 'kwb-metric-card--interactive',
          item.active && 'kwb-metric-card--active',
        );
        return onSelectItem ? (
          <button
            key={item.id}
            type="button"
            className={cardClass}
            aria-pressed={item.active}
            onClick={() => onSelectItem(item)}
          >
            {renderCardInner(item)}
          </button>
        ) : (
          <div key={item.id} className={cardClass}>
            {renderCardInner(item)}
          </div>
        );
      })}
    </div>
  );
}

export const EuMetricCardStrip = MetricCardStrip;
