import React from 'react';
import { CircleDollarSign } from 'lucide-react';
import { Blank, Heading, WorkSurface, clamp, money, useSetting, type WorkProps } from '../../shared/WorkSurface.js';

export interface RevenuePoint { label: string; value: number }
export interface MoRevenueTrendProps extends WorkProps {
  points?: readonly RevenuePoint[];
  goal?: number;
  currency?: string;
  days?: number | string;
  showStems?: boolean;
  onPointChange?: (point: RevenuePoint) => void;
}

// The 42 dated observations from the original Mo CRM, in unscaled currency units.
const series: RevenuePoint[] = [
  { label: '10/1', value: 162400 },
  { label: '10/3', value: 166000 },
  { label: '10/5', value: 164200 },
  { label: '10/6', value: 171500 },
  { label: '10/8', value: 179800 },
  { label: '10/10', value: 176400 },
  { label: '10/11', value: 196200 },
  { label: '10/13', value: 216600 },
  { label: '10/14', value: 236500 },
  { label: '10/16', value: 248200 },
  { label: '10/17', value: 244700 },
  { label: '10/18', value: 220900 },
  { label: '10/20', value: 216800 },
  { label: '10/22', value: 204600 },
  { label: '10/24', value: 215000 },
  { label: '10/26', value: 222800 },
  { label: '10/28', value: 226400 },
  { label: '10/30', value: 219900 },
  { label: '11/1', value: 232500 },
  { label: '11/3', value: 256800 },
  { label: '11/5', value: 268200 },
  { label: '11/7', value: 288400 },
  { label: '11/9', value: 306000 },
  { label: '11/11', value: 326600 },
  { label: '11/13', value: 334800 },
  { label: '11/15', value: 339000 },
  { label: '11/17', value: 368200 },
  { label: '11/19', value: 379500 },
  { label: '11/21', value: 364400 },
  { label: '11/23', value: 372000 },
  { label: '11/25', value: 386600 },
  { label: '11/27', value: 378400 },
  { label: '11/29', value: 385200 },
  { label: '12/1', value: 396800 },
  { label: '12/3', value: 412200 },
  { label: '12/5', value: 425600 },
  { label: '12/7', value: 432500 },
  { label: '12/9', value: 441900 },
  { label: '12/11', value: 454200 },
  { label: '12/14', value: 465600 },
  { label: '12/16', value: 474800 },
  { label: '12/18', value: 482400 },
];
const styles = `
.kw-piece .mo-stems {position:relative; color:var(--wp-ink); padding-top:8px}
.kw-piece .mo-stems input[type=range] {position:absolute;inset:0;opacity:0;height:100%;cursor:crosshair}
.kw-piece .mo-stems:focus-within {outline:2px solid var(--wp-ink);outline-offset:4px;border-radius:10px}
.kw-piece .mo-stems svg{width:100%;height:auto;overflow:visible}
.kw-piece .mo-marker {display:block;position:absolute;transform:translateX(-50%);background:var(--wp-ink);color:var(--wp-base);padding:4px 10px;border-radius:24px;font-size:12px;white-space:nowrap;pointer-events:none}
`;

export function MoRevenueTrend({ points = series, goal = 600000, days = '42', currency = 'USD', showStems = true,
  onPointChange, title = '累计营收', ...host }: MoRevenueTrendProps) {
  const rows = points.slice(-Math.max(1, Number(days) || points.length));
  const end = rows.length - 1;
  const [position, setPosition] = useSetting(end);
  const selected = clamp(position, 0, end);
  const current = rows[selected];
  const amounts = rows.map(row => row.value);
  const max = Math.max(...amounts), min = Math.min(...amounts);
  const x = (i: number) => end > 0 ? 8 + i * 544 / end : 280;
  const y = (value: number) => 132 - ((value - min) / (max - min || 1)) * 84;
  const ratio = current && goal > 0 ? Math.round(100 * current.value / goal) : null;
  function choose(i: number) {
    if (rows[i] && i !== selected) {
      setPosition(i);
      onPointChange?.(rows[i]!);
    }
  }
  return <WorkSurface {...host} kind="mo-revenue-trend" styles={styles} width={640} title={title}>
    <Heading title={title}>
      {ratio !== null && <span className="wp-chip">目标进度 {ratio}%</span>}
    </Heading>
    {current ? <>
      <div className="wp-row">
        <div className="wp-inline"><strong className="wp-value">{money(current.value, currency)}</strong></div>
        {goal > 0 && <span className="wp-meta wp-inline"><CircleDollarSign size={15} />目标 {money(goal, currency)}</span>}
      </div>
      <div className="mo-stems">
        <svg viewBox="0 0 560 170" aria-hidden="true">
          {rows.map((p, i) => <g key={i} fill="currentColor">
            {(showStems || selected === i) && <line x1={x(i)} x2={x(i)} y1={y(p.value)} y2="164" stroke="currentColor" opacity={i === selected ? .68 : .11} />}
            {selected === i && <circle cx={x(i)} cy={y(p.value)} r="10" opacity=".1" />}
            <circle cx={x(i)} cy={y(p.value)} r={i === selected ? 5 : 3} />
          </g>)}
        </svg>
        <span className="mo-marker" style={{ left: 'clamp(40px,' + (x(selected) / 5.6) + '%,100% - 40px)',
          top: Math.max(0, (y(current.value) - 46) / 1.7) + '%' }}>{current.label}</span>
        <input aria-label="选择营收日期" aria-valuetext={current.label + ' ' + money(current.value, currency)}
          type="range" min={0} max={end} value={selected} onChange={event => choose(Number(event.currentTarget.value))}
          onPointerMove={event => {
            if (event.pointerType !== 'mouse') return;
            const rect = event.currentTarget.getBoundingClientRect();
            choose(clamp(Math.round(((event.clientX - rect.left) / rect.width) * end), 0, end));
          }} />
      </div>
      <div className="wp-row wp-meta">
        {[...new Set([0, Math.floor(end / 2), end])].map(i => <span key={i}>{rows[i]?.label}</span>)}
      </div>
    </> : <Blank>暂无营收记录</Blank>}
  </WorkSurface>;
}
