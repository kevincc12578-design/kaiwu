import React, { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { Blank, Heading, Spark, WorkSurface, clamp, type WorkProps } from '../../shared/WorkSurface.js';

export interface SalesMetric {
  id: string;
  name: string;
  display: string;
  delta: string;
  history: readonly number[];
  note?: string;
}
export interface MoMetricGridProps extends WorkProps {
  metrics?: readonly SalesMetric[];
  columns?: number | string;
  showSpark?: boolean;
  onMetricChange?: (metric: SalesMetric) => void;
}
const sample: SalesMetric[] = [
  { id: 'pipeline', name: '商机金额', display: '$1.28M', delta: '+9%', history: [22, 25, 23, 28, 34, 32, 38, 42, 36, 46, 48, 57], note: '按销售阶段汇总' },
  { id: 'rate', name: '赢单率', display: '32.4%', delta: '+3.1 pp', history: [18, 14, 24, 21, 32, 29, 22, 28, 25, 33, 30, 34], note: '已赢商机占已关闭商机的比例' },
  { id: 'cycle', name: '销售周期', display: '21 天', delta: '−4 天', history: [28, 29, 27, 24, 29, 27, 25, 24, 24, 23, 21, 21], note: '从首触达到赢单的平均时长' },
  { id: 'accounts', name: '活跃客户', display: '1,248', delta: '+64', history: [86, 75, 64, 76, 83, 82, 85, 79, 87, 99, 97, 108], note: '本期有业务往来的客户数' },
];
const styles = `
.kw-piece .mo-tiles{display:grid;gap:10px}
.kw-piece .mo-tiles button{display:grid;align-content:space-between;gap:24px;background:linear-gradient(135deg,var(--wp-wash),var(--tile));padding:16px}
.kw-piece .mo-tiles button[aria-pressed=true]{outline:1.5px solid var(--wp-ink);outline-offset:-1px}
.kw-piece .mo-tiles .wp-value{font-size:clamp(22px,4.5cqi,30px)}
.kw-piece .mo-tiles .wp-chip{padding:3px 7px;font-weight:620;gap:3px}
@container piece (max-width:500px){.kw-piece .mo-tiles button{gap:16px;padding:12px}.kw-piece .mo-tiles .wp-chip{font-size:11px}}
`;
export function MoMetricGrid({ title = '销售指标', metrics = sample, columns = '2', showSpark = true,
  onMetricChange, ...host }: MoMetricGridProps) {
  const [active, setActive] = useState('');
  const selected = metrics.find(row => row.id === active);
  const col = clamp(Number(columns) || 2, 1, 4);
  const colors = ['#ffa47b40','#ffb3ad3b','#ffddba44','#8377ef27'];
  return <WorkSurface {...host} kind="mo-metric-grid" title={title} styles={styles} width={col === 4 ? 1100 : 600}>
    <Heading title={title} />
    {!metrics.length ? <Blank /> : <div className="mo-tiles" style={{
      gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,max(136px,calc((100% + 10px) / ' + col + ' - 10px))),1fr))',
    }}>
      {metrics.map((m, i) => {
        const Direction = /^[−-]/.test(m.delta) ? ArrowDownRight : m.delta.startsWith('+') ? ArrowUpRight : Minus;
        return <button key={m.id} type="button" className="wp-panel wp-rise wp-motion" aria-pressed={active === m.id}
          style={{ '--tile': colors[i % colors.length] } as React.CSSProperties}
          onClick={() => { setActive(m.id === active ? '' : m.id); onMetricChange?.(m); }}>
          <span className="wp-row"><span>{m.name}</span>
            {m.delta && <span className="wp-chip"><Direction size={13} />{m.delta}</span>}
          </span>
          <span className="wp-row"><b className="wp-value">{m.display}</b>
            {showSpark && <Spark values={m.history} bars={i % 3 !== 2} width={82} height={38} />}
          </span>
        </button>;
      })}
    </div>}
    {selected && <div role="status" className="wp-row"><span>{selected.name}</span>
      <span className="wp-meta">{selected.note ?? selected.display}</span></div>}
  </WorkSurface>;
}
