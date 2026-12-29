import React from 'react';
import { Blank, Heading, Tabs, WorkSurface, clamp, useSetting, type WorkProps } from '../../shared/WorkSurface.js';

export interface ScoreObservation { label: string; score: number }
export interface SculptScoreGrowthProps extends WorkProps {
  data?: readonly ScoreObservation[];
  months?: number | string;
  stripe?: boolean;
  grid?: boolean;
  onMonthChange?: (point: ScoreObservation) => void;
}
const history = [362,388,422,460,472,520,538,506,526,558,612,680].map((score,i) => ({ score, label: i + 1 + '月' }));
const styles = `
.kw-piece .sc-history {height:235px;display:flex;align-items:stretch;gap:clamp(4px,2cqi,14px);position:relative;isolation:isolate;justify-content:space-around}
.kw-piece .sc-history::before {content:"";position:absolute;inset:0 0 26px;z-index:-1}
.kw-piece .sc-history[data-grid=true]::before {background:repeating-linear-gradient(0deg,var(--wp-line) 0 1px,transparent 1px 25%)}
.kw-piece .sc-history button {flex:1;max-width:60px;display:flex;flex-direction:column;text-align:center;gap:8px;align-items:stretch}
.kw-piece .sc-history-column {flex:1;display:flex;flex-direction:column;justify-content:flex-end;gap:6px;min-height:0}
.kw-piece .sc-history-fill{background:currentColor;opacity:.27;border-radius:3px 3px 1px 1px;display:block}
.kw-piece .sc-history[data-stripe=true] .sc-history-fill {background:repeating-linear-gradient(90deg,currentColor 0 2px,transparent 2px 4px)}
.kw-piece .sc-history button[aria-pressed=true] .sc-history-fill {opacity:1}
.kw-piece .sc-history button:not([aria-pressed=true]):hover .sc-history-fill{opacity:.55}
.kw-piece .sc-history small {line-height:18px;font-size:11px;white-space:nowrap;display:flex;justify-content:center}
.kw-piece .sc-history button[aria-pressed=true] small {font-weight:760}
.kw-piece .sc-history-bubble{display:flex;white-space:nowrap;min-width:max-content;align-self:center;align-items:center;min-height:22px;border-radius:20px;background:var(--wp-ink);color:var(--wp-base);padding:2px 8px;font-size:11px}
@container piece (max-width:444px){.kw-piece .sc-history[data-long=true] button:nth-child(even):not([aria-pressed=true]) small{visibility:hidden}}
`;
export function SculptScoreGrowth({ title = '分数走势', data = history, months = '12', stripe = true, grid = true,
  onMonthChange, ...host }: SculptScoreGrowthProps) {
  const [period, setPeriod] = useSetting(String(months) + ' 个月');
  const points = data.slice(-parseInt(period, 10));
  const n = points.length;
  const [cursor, setCursor] = useSetting(n - 1);
  const index = clamp(cursor, 0, Math.max(0, n - 1));
  const active = points[index];
  const previous = points[index - 1];
  const baseline = Math.min(300, ...points.map(p => p.score));
  const span = Math.max(1, ...points.map(p => p.score - baseline));
  const delta = active && previous ? active.score - previous.score : null;
  return <WorkSurface {...host} title={title} kind="sculpt-score-growth" styles={styles} width={582}>
    <Heading title={title}>
      <Tabs label="显示月份" choices={['3 个月', '6 个月', '12 个月']} value={period} onChange={setPeriod} />
    </Heading>
    {!active ? <Blank>暂无分数记录</Blank> : <>
      <div className="wp-row" role="status">
        <b className="wp-value">{active.label} · {active.score} 分</b>
        {delta !== null && <span className="wp-meta">较上期 {delta > 0 ? '+' : ''}{delta} 分</span>}
      </div>
      <div className="sc-history" role="group" aria-label="月份读数" data-long={n > 8} data-grid={grid} data-stripe={stripe}>
        {points.map((point,i) =>
          <button type="button" key={i} aria-pressed={i === index} aria-label={point.label + ' ' + point.score + ' 分'}
            title={point.label + ' ' + point.score} onClick={() => { setCursor(i); onMonthChange?.(point); }}>
            <span className="sc-history-column">
              {i === index && <span className="sc-history-bubble">{point.score}</span>}
              <span className="sc-history-fill" style={{ height: 3 + (point.score - baseline) / span * 78 + '%' }} />
            </span>
            <small>{point.label}</small>
          </button>)}
      </div>
    </>}
  </WorkSurface>;
}
