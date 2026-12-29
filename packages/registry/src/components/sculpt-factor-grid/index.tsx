import React, { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Blank, Heading, Track, WorkSurface, type WorkProps } from '../../shared/WorkSurface.js';

export interface CreditFactor {
  id: string; label: string; value: string; detail: string; weight?: number;
}
export interface SculptFactorGridProps extends WorkProps {
  factors?: readonly CreditFactor[];
  columns?: string | number;
  showWeight?: boolean;
  onFactorChange?: (factor: CreditFactor) => void;
}
const sample: CreditFactor[] = [
  { id: 'payment', label: '按时还款', value: '100%', weight: 35, detail: '48 笔还款均在到期日内完成' },
  { id: 'use', label: '额度使用', value: '16%', weight: 30, detail: '已用 $4,820，总额度 $30,000' },
  { id: 'age', label: '账户年限', value: '4 年', weight: 15, detail: '最早的在用账户开立于 4 年前' },
  { id: 'accounts', label: '账户总数', value: '12', weight: 10, detail: '5 个卡账户、4 个分期账户和 3 个其他账户' },
  { id: 'inquiries', label: '查询记录', value: '3', weight: 10, detail: '近 24 个月的申请查询记录' },
  { id: 'marks', label: '异常记录', value: '0', weight: 0, detail: '本期无逾期或催收记录' },
];
const styles = `
.kw-piece .sc-factors{display:grid;gap:9px}
.kw-piece .sc-factors button{display:flex;align-items:flex-start;flex-direction:column;gap:14px;justify-content:space-between}
.kw-piece .sc-factors button[aria-pressed=true]{background:var(--wp-ink);color:var(--wp-base)}
.kw-piece .sc-factors b{font-size:clamp(21px,4.6cqi,28px);font-weight:630}
.kw-piece .sc-factors .wp-row{width:100%;font-size:13px}
.kw-piece[data-compact=true] .sc-factors button{gap:4px;padding:10px}
`;
export function SculptFactorGrid({ factors = sample, title = '信用因素', columns = '3',
  showWeight = true, onFactorChange, ...host }: SculptFactorGridProps) {
  const [chosen, setChosen] = useState('');
  const active = factors.find(f => f.id === chosen) ?? factors[0];
  return <WorkSurface {...host} title={title} kind="sculpt-factor-grid" width={596} styles={styles}>
    <Heading title={title}>{factors === sample && <span className="wp-meta">示例记录</span>}</Heading>
    {!active ? <Blank /> : <>
      <div className="sc-factors" style={{ gridTemplateColumns:
        'repeat(auto-fit,minmax(min(100%,max(120px,calc((100% + 9px) / ' + (Number(columns) === 2 ? 2 : 3) + ' - 9px))),1fr))' }}>
        {factors.map(row => <button type="button" key={row.id} aria-pressed={row === active}
          className="wp-panel wp-rise wp-motion" onClick={() => { setChosen(row.id); onFactorChange?.(row); }}>
          <span className="wp-row">{row.label}<ArrowUpRight size={13} aria-hidden="true" /></span>
          <b>{row.value}</b>
        </button>)}
      </div>
      <div className="wp-panel wp-list" aria-live="polite">
        <div className="wp-row"><span>{active.detail}</span>
          {showWeight && active.weight != null && <span className="wp-meta">权重 {active.weight}%</span>}</div>
        {showWeight && active.weight != null && <Track value={active.weight / 100} />}
      </div>
    </>}
  </WorkSurface>;
}
