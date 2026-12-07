import React from 'react';
import {
  VELTRIX_MONTHLY_TARGET,
  computeMrrChangePercent,
  computeTargetProgressPercent,
  formatDollars,
  formatSignedDollars,
  formatThousands,
  type FilteredMovementsResult,
  type VeltrixMovementFilter,
  type VeltrixPeriodMetrics,
  type VeltrixRangeId,
} from '../../internal/veltrix-metrics.js';

const MOVEMENT_FILTERS: readonly { id: VeltrixMovementFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'growth', label: 'Growth' },
  { id: 'churn', label: 'Churn' },
] as const;

export function VeltrixKpiPair({ period }: { period: VeltrixPeriodMetrics }): React.ReactElement {
  return (
    <div
      className="vx-kpis"
      role="region"
      aria-label="Trials and conversion"
      data-eu-id="eu_L2_vx_kpi_primary"
      data-eu-mutable="OPEN"
    >
      <article className="vx-card vx-metric">
        <header className="vx-card-head">
          <h2>Active signups</h2>
          <span className="vx-pill vx-chip">
            <span className="vx-chip-arrow" aria-label="Up">▲</span>
            <span id="vx-signups-change">{period.signupGrowth}</span>
          </span>
        </header>
        <p className="vx-kpi-val">
          <span id="vx-signups">{period.signups}</span>
          <span className="vx-unit">trials</span>
        </p>
      </article>
      <article className="vx-card vx-metric">
        <header className="vx-card-head">
          <h2>Trial to paid</h2>
          <span className="vx-pill vx-chip">
            <span className="vx-chip-arrow" aria-label="Up">▲</span>
            <span id="vx-conversion-change">{period.conversionGrowth}</span>
          </span>
        </header>
        <p className="vx-kpi-val">
          <span id="vx-conversion">{period.conversion}</span>
          <span className="vx-unit">%</span>
        </p>
      </article>
    </div>
  );
}

export function VeltrixTargetsPair({
  period,
  onInspectTarget,
}: {
  period: VeltrixPeriodMetrics;
  onInspectTarget: () => void;
}): React.ReactElement {
  const targetProgressPct = computeTargetProgressPercent(period);
  return (
    <div
      className="vx-targets"
      role="region"
      aria-label="Targets and expansion"
      data-eu-id="eu_L2_vx_targets"
      data-eu-mutable="OPEN"
    >
      <article
        className="vx-card vx-metric vx-area-target"
        id="vx-target-card"
        style={{ '--target-progress': `${targetProgressPct}%` } as React.CSSProperties}
      >
        <div className="vx-target-fill" aria-hidden="true" />
        <header className="vx-card-head">
          <h2>Monthly target</h2>
          <button
            className="vx-icon-button vx-card-action"
            id="vx-target-action"
            type="button"
            aria-label="Show revenue remaining to target"
            onClick={onInspectTarget}
          >
            <svg className="vx-icon" aria-hidden="true">
              <use href="#vx-icon-arrow" />
            </svg>
          </button>
        </header>
        <p className="vx-kpi-val">
          <span id="vx-target-current">{formatDollars(period.mrr)}</span>
          <span className="vx-target-goal">
            /<span id="vx-target-goal">{formatDollars(VELTRIX_MONTHLY_TARGET)}</span>
          </span>
        </p>
      </article>
      <article className="vx-card vx-metric">
        <header className="vx-card-head">
          <h2>Expansion MRR</h2>
          <span className="vx-pill vx-chip">
            <span className="vx-chip-arrow" aria-label="Up">▲</span>
            <span id="vx-expansion-change">{period.expansionGrowth}</span>
          </span>
        </header>
        <p className="vx-kpi-val">
          <span className="vx-number-pair">
            <span id="vx-expansion">{formatDollars(period.expansion)}</span>
            <span className="vx-fraction">.00</span>
          </span>
        </p>
      </article>
    </div>
  );
}

export function VeltrixMovementsCard({
  movementFilter,
  filteredMovements,
  onSelectFilter,
  onFocusSearch,
}: {
  movementFilter: VeltrixMovementFilter;
  filteredMovements: FilteredMovementsResult;
  onSelectFilter: (filter: VeltrixMovementFilter) => void;
  onFocusSearch: () => void;
}): React.ReactElement {
  return (
    <article
      className="vx-card vx-movements"
      aria-labelledby="vx-feed-title"
      data-state={filteredMovements.isFiltered ? 'filtered' : 'all'}
      data-eu-id="eu_L2_vx_movements"
      data-eu-mutable="OPEN"
    >
      <header className="vx-card-head">
        <h2 className="vx-chart-title" id="vx-feed-title">Recent movements</h2>
        <button
          className="vx-icon-button vx-card-action"
          type="button"
          aria-label="Search recent movements"
          onClick={onFocusSearch}
        >
          <svg className="vx-icon" aria-hidden="true">
            <use href="#vx-icon-arrow" />
          </svg>
        </button>
      </header>
      <div className="vx-feed-controls">
        <div className="vx-segmented" id="vx-feed-filters" role="group" aria-label="Movement type">
          {MOVEMENT_FILTERS.map((item) => (
            <button
              key={item.id}
              className="vx-pill"
              type="button"
              data-filter={item.id}
              aria-pressed={movementFilter === item.id}
              onClick={() => onSelectFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className="vx-live">
          <span className="vx-dot vx-live-dot" aria-hidden="true" />
          Live
        </span>
      </div>
      <ul className="vx-feed-list" id="vx-feed" hidden={filteredMovements.count === 0}>
        {filteredMovements.items.map((item) => (
          <li key={item.id} className="vx-movement">
            <span className="vx-account-icon" aria-hidden="true">{item.initials}</span>
            <div>
              <strong className="vx-movement-name">{item.name}</strong>
              <p className="vx-muted vx-movement-detail">
                {item.action} · <time>{item.time}</time>
              </p>
            </div>
            <span className={`vx-num vx-movement-amount${item.amount < 0 ? ' vx-neg' : ''}`}>
              {formatSignedDollars(item.amount)}
            </span>
          </li>
        ))}
      </ul>
      <p className="vx-feed-empty" id="vx-feed-empty" hidden={filteredMovements.count !== 0}>
        No matching movements
      </p>
      <p className="vx-feed-footer" aria-live="polite">
        <span className="vx-muted" id="vx-feed-count">{filteredMovements.countText}</span>
        <strong
          className={`vx-num${filteredMovements.netTotal < 0 ? ' vx-neg' : ''}`}
          id="vx-feed-net"
        >
          {filteredMovements.netFormatted}
        </strong>
      </p>
    </article>
  );
}

export function VeltrixNrrCard({
  period,
  onInspectCohort,
}: {
  period: VeltrixPeriodMetrics;
  onInspectCohort: () => void;
}): React.ReactElement {
  return (
    <article
      className="vx-card vx-nrr"
      aria-labelledby="vx-nrr-title"
      data-eu-id="eu_L2_vx_nrr"
      data-eu-mutable="OPEN"
    >
      <header className="vx-card-head">
        <h2 id="vx-nrr-title">NRR</h2>
        <button
          className="vx-icon-button vx-card-action"
          id="vx-nrr-action"
          type="button"
          aria-label="Show cohort retention change"
          onClick={onInspectCohort}
        >
          <svg className="vx-icon" aria-hidden="true">
            <use href="#vx-icon-arrow" />
          </svg>
        </button>
      </header>
      <div>
        <p className="vx-nrr-label">Net revenue retention</p>
        <p className="vx-kpi-val">
          <span className="vx-number-pair">
            <span id="vx-retention">{period.nrr.toFixed(1)}</span>
            <span className="vx-fraction">%</span>
          </span>
        </p>
      </div>
      <div className="vx-chip-row">
        <span className="vx-pill vx-chip">
          <span className="vx-chip-arrow" aria-label="Up">▲</span>
          <span id="vx-retention-change">{`${period.retentionGain.toFixed(1)} pts`}</span>
        </span>
        <span className="vx-pill vx-chip" id="vx-cohort">{period.cohort}</span>
      </div>
    </article>
  );
}

export function VeltrixHeroMrrCard({
  range,
  period,
  heroTitle = 'Total net MRR',
  periodInsight,
  mrrTextRef,
  initialMrrLabel,
  spectrumBars,
  onInspectMix,
}: {
  range: VeltrixRangeId;
  period: VeltrixPeriodMetrics;
  heroTitle?: string;
  periodInsight?: string;
  mrrTextRef: React.RefObject<HTMLSpanElement | null>;
  initialMrrLabel: string;
  spectrumBars: ReadonlyArray<{ heightPct: number; title: string }>;
  onInspectMix: () => void;
}): React.ReactElement {
  const mrrChangePercent = computeMrrChangePercent(period);
  return (
    <article
      className="vx-card vx-hero-mrr"
      id="vx-hero"
      aria-labelledby="vx-hero-title"
      data-state={range}
      data-eu-id="eu_L2_vx_hero_mrr"
      data-eu-mutable="LOCKED"
    >
      <header className="vx-card-head">
        <div className="vx-hero-heading">
          <h2 id="vx-hero-title">{heroTitle}</h2>
          <p className="vx-arr">
            ARR <span id="vx-arr">{formatThousands(period.mrr * 12)}</span>
          </p>
          {periodInsight ? (
            <p className="vx-period-insight" id="vx-period-insight">
              {periodInsight}
            </p>
          ) : null}
        </div>
        <button
          className="vx-icon-button vx-card-action"
          type="button"
          aria-label="Inspect revenue mix"
          onClick={onInspectMix}
        >
          <svg className="vx-icon" aria-hidden="true">
            <use href="#vx-icon-arrow" />
          </svg>
        </button>
      </header>
      <div className="vx-hero-body">
        <div>
          <p className="vx-kpi-val">
            <span className="vx-number-pair">
              <span ref={mrrTextRef} id="vx-mrr">{initialMrrLabel}</span>
              <span className="vx-fraction">.00</span>
            </span>
          </p>
          <div className="vx-chip-row vx-hero-chips">
            <span className="vx-pill vx-chip">
              <span className="vx-chip-arrow" aria-label="Up">▲</span>
              <span id="vx-mrr-change">{mrrChangePercent}</span>
            </span>
            <span className="vx-pill vx-chip" id="vx-mrr-delta">
              {`${formatSignedDollars(period.mrrDelta)} vs ${period.comparison}`}
            </span>
          </div>
        </div>
        <div className="vx-spectrum" aria-hidden="true">
          <div className="vx-spectrum-bars" id="vx-spectrum">
            {spectrumBars.map((bar, index) => (
              <span
                key={index}
                title={bar.title}
                style={{ '--bar-height': `${bar.heightPct}%` } as React.CSSProperties}
              />
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}

export function VeltrixPaybackCard({
  period,
  paybackBars,
}: {
  period: VeltrixPeriodMetrics;
  paybackBars: ReadonlyArray<{ heightPct: number }>;
}): React.ReactElement {
  return (
    <article className="vx-card vx-area-payback vx-metric" data-flip-id="vx-payback">
      <header className="vx-card-head">
        <h2>Avg. payback</h2>
        <span className="vx-pill vx-chip vx-neg">
          <span className="vx-chip-arrow" aria-label="Up">▲</span>
          <span id="vx-payback-change">{period.paybackGrowth}</span>
        </span>
      </header>
      <div className="vx-payback-body">
        <p className="vx-kpi-val">
          <span id="vx-payback">{period.payback}</span>
          <span className="vx-unit">days</span>
        </p>
        <div className="vx-payback-bars" id="vx-payback-bars" aria-hidden="true">
          {paybackBars.map((bar, index) => (
            <span key={index} style={{ '--bar-height': `${bar.heightPct}%` } as React.CSSProperties} />
          ))}
        </div>
      </div>
    </article>
  );
}
