import { ArrowDownRight, ArrowUpRight, Layers, Minus, ShieldAlert } from 'lucide-react';
import { OrbitProgressGraphic } from '../../shared/OrbitProgressGraphic.js';
import type { MetricCardStripProps, MetricItem, MetricTrendDirection } from '../types.js';
import { cx, useRegisterEu3Component } from './eu3Runtime.js';

const TREND_ICON = {
  up: ArrowUpRight,
  down: ArrowDownRight,
  flat: Minus,
} satisfies Record<MetricTrendDirection, typeof Minus>;

/** The short Veltrix volume bars here compare records, never time or a forecast. */
function RecordVolumes({ samples }: { samples: readonly number[] }) {
  const max = Math.max(...samples);
  if (!(max > 0)) return null;
  return (
    <svg className="kwb-metric-volumes" viewBox={`0 0 ${samples.length * 9} 40`}
      role="img" aria-label={`按原始记录顺序比较数量，${samples.join('、')}`}>
      {samples.map((n, i) => {
        const height = n / max * 40;
        return <rect key={i} x={i * 9 + 1} y={40 - height} width="6" height={height} rx="3"
          fill="currentColor" data-peak={n === max} />;
      })}
    </svg>
  );
}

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
          {(!item.ratio || progressPct === null) && (
            <div className="kwb-metric-value">
              <span>{item.value}</span>
              {item.unit && <span className="kwb-metric-unit">{item.unit}</span>}
            </div>
          )}
          {progressPct === null && item.formula === 'count' && (
            <span className="kwb-metric-icon" aria-hidden="true"><Layers size={19} /></span>
          )}
          {progressPct === null && item.formula === 'blocked_count' && (
            <span className="kwb-metric-icon" aria-hidden="true"><ShieldAlert size={20} /></span>
          )}
          {progressPct === null && item.samples && <RecordVolumes samples={item.samples} />}
          {progressPct !== null && (
            <div
              className={cx('kwb-metric-progress', item.formula && 'kwb-metric-orbit')}
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={item.ratio ? item.label : `${item.label} 进度 ${progressPct}%`}
            >
              <OrbitProgressGraphic percent={progressPct} size={item.formula ? 76 : 40} strokeWidth={item.formula ? 6 : 4}
                className="kwb-progress-graphic" trackColor="var(--kwb-orbit-track, var(--kw-border))"
                valueColor="var(--kwb-orbit-value, var(--kw-accent))" pointColor="var(--kw-accent)" />
              {item.ratio && <span className="kwb-orbit-reading" aria-hidden="true">{progressPct}%</span>}
            </div>
          )}
        </div>
        {item.ratio && (
          <div className="kwb-metric-note kwb-ratio-value">
            {item.ratio.matched} <span>/ {item.ratio.total}</span> <small>{item.ratio.unit}</small>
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
          item.tone && `kwb-metric-card--${item.tone}`,
          onSelectItem && 'kwb-metric-card--interactive',
          item.active && 'kwb-metric-card--active',
        );
        return onSelectItem ? (
          <button
            key={item.id}
            type="button"
            className={cardClass}
            data-formula={item.formula}
            aria-pressed={item.active}
            onClick={() => onSelectItem(item)}
          >
            {renderCardInner(item)}
          </button>
        ) : (
          <div key={item.id} className={cardClass} data-formula={item.formula}>
            {renderCardInner(item)}
          </div>
        );
      })}
    </div>
  );
}

export const EuMetricCardStrip = MetricCardStrip;
