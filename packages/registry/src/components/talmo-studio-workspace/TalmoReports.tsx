import React, { useMemo, useState } from 'react';
import {
  TALMO_PEOPLE,
  TALMO_REPORT_RECORDS,
  formatTalmoFees,
  formatTalmoHours,
  formatTalmoPercent,
  type TalmoReportMetricId,
  type TalmoReportRecord,
} from './talmo-data.js';

export interface TalmoReportsPanelProps {
  hidden: boolean;
  metric: TalmoReportMetricId;
  weeks: 6 | 12;
  onChangeMetric: (metric: TalmoReportMetricId) => void;
  onChangeWeeks: (weeks: 6 | 12) => void;
}

interface MetricSpec {
  readonly id: TalmoReportMetricId;
  readonly label: string;
  readonly caption: string;
  readonly rate?: boolean;
  readonly scale: number;
  readonly format: (value: number) => string;
  readonly value: (row: TalmoReportRecord) => number;
  readonly aggregate: (rows: readonly TalmoReportRecord[]) => number;
}

const sumField = (rows: readonly TalmoReportRecord[], field: 'hours' | 'billable' | 'onTime' | 'due' | 'fees'): number =>
  rows.reduce((total, row) => total + row[field], 0);

const METRICS: Readonly<Record<TalmoReportMetricId, MetricSpec>> = {
  hours: {
    id: 'hours',
    label: 'Hours logged',
    caption: 'Recorded studio hours',
    scale: 50,
    format: formatTalmoHours,
    value: (row) => row.hours,
    aggregate: (rows) => sumField(rows, 'hours'),
  },
  billable: {
    id: 'billable',
    label: 'Billable share',
    caption: 'Billable hours as a share of time logged',
    rate: true,
    scale: 25,
    format: formatTalmoPercent,
    value: (row) => (row.billable / row.hours) * 100,
    aggregate: (rows) => (sumField(rows, 'billable') / Math.max(1, sumField(rows, 'hours'))) * 100,
  },
  onTime: {
    id: 'onTime',
    label: 'On-time',
    caption: 'Deliverables completed by their due date',
    rate: true,
    scale: 25,
    format: formatTalmoPercent,
    value: (row) => (row.onTime / row.due) * 100,
    aggregate: (rows) => (sumField(rows, 'onTime') / Math.max(1, sumField(rows, 'due'))) * 100,
  },
  fees: {
    id: 'fees',
    label: 'Fees earned',
    caption: 'Invoiced by week',
    scale: 5000,
    format: formatTalmoFees,
    value: (row) => row.fees,
    aggregate: (rows) => sumField(rows, 'fees'),
  },
};

const METRIC_ORDER: readonly TalmoReportMetricId[] = ['hours', 'billable', 'onTime', 'fees'];

function buildSmoothCurve(points: readonly { x: number; y: number }[]): string {
  return points.reduce((acc, point, index) => {
    if (index === 0) return `M ${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
    const prev = points[index - 1]!;
    const handle = (point.x - prev.x) * 0.43;
    return `${acc} C ${(prev.x + handle).toFixed(1)} ${prev.y.toFixed(1)}, ${(point.x - handle).toFixed(1)} ${point.y.toFixed(1)}, ${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
  }, '');
}

export function TalmoReportsPanel({
  hidden,
  metric,
  weeks,
  onChangeMetric,
  onChangeWeeks,
}: TalmoReportsPanelProps): React.ReactElement {
  const [hoveredAreaIdx, setHoveredAreaIdx] = useState<number | null>(null);
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);

  const spec = METRICS[metric];
  const records = useMemo(() => TALMO_REPORT_RECORDS.slice(-weeks), [weeks]);
  const earlier = useMemo(() => TALMO_REPORT_RECORDS.slice(-weeks * 2, -weeks), [weeks]);

  const summary = useMemo(() => {
    const amount = spec.aggregate(records);
    const baseline = spec.aggregate(earlier);
    const values = records.map(spec.value);
    let bestIndex = 0;
    for (let i = 1; i < values.length; i += 1) {
      if (values[i]! > values[bestIndex]!) bestIndex = i;
    }
    const latest = records[records.length - 1]!;
    const latestVal = values[values.length - 1]!;
    const diff = spec.rate ? amount - baseline : ((amount - baseline) / Math.max(1, baseline)) * 100;
    const rounded = spec.rate ? Number(Math.abs(diff).toFixed(1)) : Math.round(Math.abs(diff));
    const avgPerPerson = sumField(records, 'hours') / Math.max(1, records.length) / TALMO_PEOPLE.length;
    const maxScale = spec.rate
      ? 100
      : Math.ceil((Math.max(...values) * 1.08) / spec.scale) * spec.scale;

    return {
      amountFormatted: spec.format(amount),
      deltaText: `${diff >= 0 ? '+' : '−'}${rounded}${spec.rate ? ' pp' : '%'}`,
      deltaPositive: diff > 0,
      bestFormatted: spec.format(values[bestIndex]!),
      bestDate: `Week of ${records[bestIndex]!.dateLabel}`,
      latestFormatted: spec.format(latestVal),
      latestDate: `Week of ${latest.dateLabel}`,
      avgPerPersonText: `${avgPerPerson.toFixed(1)}h`,
      values,
      maxScale,
    };
  }, [spec, records, earlier]);

  // Fixed logical viewBox coordinates for crisp responsive SVG scaling across SSR and CSR.
  const areaWidth = 560;
  const barWidth = 360;
  const chartHeight = 240;
  const padLeft = 52;
  const padTop = 16;
  const baseLine = chartHeight - 28;
  const areaRight = areaWidth - 14;
  const barRight = barWidth - 12;

  const yAt = (value: number): number =>
    baseLine - (value / Math.max(1, summary.maxScale)) * (baseLine - padTop);

  const areaStep = (areaRight - padLeft) / Math.max(1, records.length - 1);
  const areaPoints = summary.values.map((val, idx) => ({
    x: padLeft + idx * areaStep,
    y: yAt(val),
    label: `${records[idx]!.dateLabel} · ${spec.format(val)}`,
  }));
  const areaCurve = buildSmoothCurve(areaPoints);
  const areaFillPath = `${areaCurve} L ${areaRight} ${baseLine} L ${padLeft} ${baseLine} Z`;

  const barStep = (barRight - padLeft) / Math.max(1, records.length);
  const barW = Math.min(barStep * 0.54, 24);
  const barPoints = summary.values.map((val, idx) => ({
    x: padLeft + (idx + 0.5) * barStep,
    y: yAt(val),
    label: `${records[idx]!.dateLabel} · ${spec.format(val)}`,
  }));

  const gridRows = [0, 1, 2, 3, 4].map((index) => {
    const val = (summary.maxScale * index) / 4;
    return { index, y: yAt(val), text: spec.format(val) };
  });

  return (
    <section
      id="reports-panel"
      aria-label="Studio reports"
      data-eu-id="eu_L2_tm_reports_panel"
      data-eu-mutable="OPEN"
      hidden={hidden}
    >
      <div className="tm-report-controls">
        <div className="tm-segmented" id="metric-picker" role="group" aria-label="Report metric">
          {METRIC_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              data-metric={id}
              aria-pressed={metric === id}
              onClick={() => onChangeMetric(id)}
            >
              {METRICS[id].label}
            </button>
          ))}
        </div>
        <div className="tm-segmented" id="period-picker" role="group" aria-label="Report period">
          {([6, 12] as const).map((period) => (
            <button
              key={period}
              type="button"
              data-period={String(period)}
              aria-pressed={weeks === period}
              onClick={() => onChangeWeeks(period)}
            >
              {period} weeks
            </button>
          ))}
        </div>
      </div>

      <div className="tm-metrics" id="report-metrics" aria-label="Report metrics">
        <article className="tm-metric tm-inverse">
          <p className="tm-metric-label" id="report-total-label">
            {`${spec.rate ? 'Average' : 'Total'} · ${spec.label}`}
          </p>
          <p className="tm-metric-value" id="report-total">
            {summary.amountFormatted}
          </p>
          <p className="tm-metric-foot">
            <span className={`tm-report-delta${summary.deltaPositive ? ' is-up' : ''}`} id="report-delta">
              {summary.deltaText}
            </span>
            <span id="report-baseline">{`vs the prior ${weeks} weeks`}</span>
          </p>
        </article>
        <article className="tm-metric">
          <p className="tm-metric-label">Best week</p>
          <p className="tm-metric-value" id="report-best">
            {summary.bestFormatted}
          </p>
          <p className="tm-metric-foot" id="report-best-date">
            {summary.bestDate}
          </p>
        </article>
        <article className="tm-metric">
          <p className="tm-metric-label">Latest week</p>
          <p className="tm-metric-value" id="report-latest">
            {summary.latestFormatted}
          </p>
          <p className="tm-metric-foot" id="report-latest-date">
            {summary.latestDate}
          </p>
        </article>
        <article className="tm-metric">
          <p className="tm-metric-label">Hours per person</p>
          <p className="tm-metric-value" id="report-average">
            {summary.avgPerPersonText}
          </p>
          <p className="tm-metric-foot">Weekly average</p>
        </article>
      </div>

      <div className="tm-chart-grid">
        <figure className="tm-card tm-chart-card">
          <figcaption>
            <h2 id="area-title">{spec.label}</h2>
            <p className="tm-section-caption" id="area-caption">
              {spec.caption}
            </p>
          </figcaption>
          <div className="tm-chart-shell" id="area-chart" onPointerLeave={() => setHoveredAreaIdx(null)}>
            <svg
              className="tm-report-plot"
              viewBox={`0 0 ${areaWidth} ${chartHeight}`}
              role="img"
              aria-label={`${spec.label} weekly trend`}
            >
              <defs>
                <linearGradient id="tm-trend-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--tm-ink)" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="var(--tm-ink)" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {gridRows.map((row) => (
                <g key={row.index}>
                  <line
                    className={row.index === 0 ? 'tm-plot-base' : 'tm-plot-grid'}
                    x1={padLeft}
                    x2={areaRight}
                    y1={row.y}
                    y2={row.y}
                  />
                  <text x="0" y={row.y + 4}>
                    {row.text}
                  </text>
                </g>
              ))}
              <path d={areaFillPath} fill="url(#tm-trend-fill)" />
              <path className="tm-plot-line" d={areaCurve} />
              {areaPoints.map((pt, idx) => {
                const active = hoveredAreaIdx === idx;
                const hitLeft = Math.max(padLeft, pt.x - areaStep / 2);
                const hitRight = Math.min(areaRight, pt.x + areaStep / 2);
                return (
                  <g
                    key={records[idx]!.dateLabel}
                    className="tm-plot-hit"
                    onPointerEnter={() => setHoveredAreaIdx(idx)}
                  >
                    <rect
                      x={hitLeft}
                      y={padTop}
                      width={Math.max(8, hitRight - hitLeft)}
                      height={baseLine - padTop}
                      fill="transparent"
                    />
                    {active && (
                      <>
                        <line
                          className="tm-plot-crosshair"
                          x1={pt.x}
                          x2={pt.x}
                          y1={padTop}
                          y2={baseLine}
                        />
                        <circle className="tm-plot-point" cx={pt.x} cy={pt.y} r="4" />
                      </>
                    )}
                    {(idx === 0 || idx === areaPoints.length - 1 || idx % 3 === 0) && (
                      <text
                        x={pt.x}
                        y={baseLine + 17}
                        textAnchor={idx === 0 ? 'start' : idx === areaPoints.length - 1 ? 'end' : 'middle'}
                      >
                        {records[idx]!.dateLabel}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
            {hoveredAreaIdx !== null && areaPoints[hoveredAreaIdx] && (
              <output
                className="tm-chart-tip"
                style={{
                  left: `${(areaPoints[hoveredAreaIdx]!.x / areaWidth) * 100}%`,
                  top: `${Math.max(4, areaPoints[hoveredAreaIdx]!.y - 28)}px`,
                }}
              >
                {areaPoints[hoveredAreaIdx]!.label}
              </output>
            )}
          </div>
        </figure>

        <figure className="tm-card tm-chart-card">
          <figcaption>
            <h2>By week</h2>
            <p className="tm-section-caption" id="bar-caption">
              {spec.label}
            </p>
          </figcaption>
          <div className="tm-chart-shell" id="bar-chart" onPointerLeave={() => setHoveredBarIdx(null)}>
            <svg
              className="tm-report-plot"
              viewBox={`0 0 ${barWidth} ${chartHeight}`}
              role="img"
              aria-label={`${spec.label} by week`}
            >
              {gridRows.map((row) => (
                <g key={row.index}>
                  <line
                    className={row.index === 0 ? 'tm-plot-base' : 'tm-plot-grid'}
                    x1={padLeft}
                    x2={barRight}
                    y1={row.y}
                    y2={row.y}
                  />
                  <text x="0" y={row.y + 4}>
                    {row.text}
                  </text>
                </g>
              ))}
              {barPoints.map((pt, idx) => (
                <g
                  key={records[idx]!.dateLabel}
                  className="tm-plot-hit"
                  data-latest={idx === barPoints.length - 1 ? 'true' : 'false'}
                  onPointerEnter={() => setHoveredBarIdx(idx)}
                >
                  <rect
                    className="tm-plot-bar"
                    x={pt.x - barW / 2}
                    y={pt.y}
                    width={barW}
                    height={Math.max(2, baseLine - pt.y)}
                    rx="4"
                  />
                  <text x={pt.x} y={baseLine + 17} textAnchor="middle">
                    {records[idx]!.dayNum}
                  </text>
                </g>
              ))}
            </svg>
            {hoveredBarIdx !== null && barPoints[hoveredBarIdx] && (
              <output
                className="tm-chart-tip"
                style={{
                  left: `${(barPoints[hoveredBarIdx]!.x / barWidth) * 100}%`,
                  top: `${Math.max(4, barPoints[hoveredBarIdx]!.y - 28)}px`,
                }}
              >
                {barPoints[hoveredBarIdx]!.label}
              </output>
            )}
          </div>
        </figure>
      </div>
    </section>
  );
}
