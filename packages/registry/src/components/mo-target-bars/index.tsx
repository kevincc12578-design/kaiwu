import React from 'react';
import { Blank, Heading, Tabs, WorkSurface, clamp, money, useSetting, type WorkProps } from '../../shared/WorkSurface.js';

export interface TargetPeriod { label: string; amount: number; goal?: number }
export interface MoTargetBarsProps extends WorkProps {
  monthly?: readonly TargetPeriod[];
  weekly?: readonly TargetPeriod[];
  period?: string;
  target?: number;
  weeklyTarget?: number;
  barRadius?: number;
  currency?: string;
  onSelectPeriod?: (period: string, row: TargetPeriod) => void;
}
const months = [62400,71200,58100,79600,74000,88400,69500,92800,84000,96400,101200,46800]
  .map((amount,i) => ({ amount, label: i + 1 + '月' }));
const weeks = [18200,21400,15800,19600,20500,24800,16400,26200,23100,23900,28400,14200]
  .map((amount,i) => ({ amount, label: 'W' + (i + 1) }));
const styles = `
.kw-piece .mo-target-plot {display:flex;align-items:stretch;position:relative;isolation:isolate;gap:clamp(3px,1cqi,9px);height:208px}
.kw-piece .mo-target-mark {position:absolute;inset:0;pointer-events:none;border-top:1px dashed var(--wp-dim);z-index:1}
.kw-piece .mo-target-plot button{display:flex;flex:1;align-items:stretch;justify-content:flex-end;flex-direction:column;text-align:center;gap:9px;min-width:0}
.kw-piece .mo-target-bar{display:flex;flex-direction:column;justify-content:flex-end;min-height:0;flex:1}
.kw-piece .mo-target-fill{background:var(--wp-ink);opacity:.18;display:block}
.kw-piece .mo-target-plot button[aria-pressed=true] .mo-target-fill{opacity:1}
.kw-piece .mo-target-plot button:hover .mo-target-fill{opacity:.72}
.kw-piece .mo-target-plot small{font-size:11px;line-height:18px;white-space:nowrap}
@container piece (max-width:452px){.kw-piece .mo-target-plot button:nth-of-type(even) small{visibility:hidden}}
`;
export function MoTargetBars({ monthly = months, weekly = weeks, period = '月', target = 95000,
  weeklyTarget, barRadius = 6, currency = 'USD', title = '业绩目标', onSelectPeriod, ...host }: MoTargetBarsProps) {
  const [view, setView] = useSetting(period);
  const [index, setIndex] = useSetting(view === '周' ? weekly.length - 1 : monthly.length === 12 ? 10 : monthly.length - 1);
  const rows = view === '周' ? weekly : monthly;
  const selected = clamp(index, 0, Math.max(0, rows.length - 1));
  const current = rows[selected];
  const goal = current?.goal ?? (view === '周' ? weeklyTarget ?? target * 12 / 52 : target);
  const top = Math.max(1, goal, ...rows.map(row => row.amount)) * 1.14;
  const diff = (current?.amount ?? 0) - goal;
  return <WorkSurface {...host} title={title} kind="mo-target-bars" width={654} styles={styles}>
    <Heading title={title}><Tabs label="统计周期" choices={['月','周']} value={view} onChange={setView} /></Heading>
    {current ? <>
      <div className="wp-row">
        <div><div className="wp-meta">{current.label} · 实际</div><b className="wp-value">{money(current.amount, currency)}</b></div>
        <div><div className="wp-meta">目标</div><b>{money(goal, currency)}</b></div>
        <div><div className="wp-meta">{diff >= 0 ? '超出' : '还差'}</div><b>{money(Math.abs(diff), currency)}</b></div>
      </div>
      <div className="mo-target-plot" role="group" aria-label="选择统计期间">
        <span className="mo-target-mark" style={{ top: 'calc((100% - 27px) * ' + (1 - goal / top) + ')' }} />
        {rows.map((row,i) => <button key={i} type="button" aria-pressed={selected === i}
          aria-label={row.label + ' ' + money(row.amount, currency)} title={row.label + ' ' + money(row.amount, currency)}
          onClick={() => { setIndex(i); onSelectPeriod?.(view, row); }}>
          <span className="mo-target-bar"><span className="mo-target-fill"
            style={{ height: Math.max(0, row.amount / top * 100) + '%', borderRadius: barRadius + 'px ' + barRadius + 'px 2px 2px' }}/>
          </span>
          <small>{row.label}</small>
        </button>)}
      </div>
    </> : <Blank>该周期暂无业绩记录</Blank>}
  </WorkSurface>;
}
