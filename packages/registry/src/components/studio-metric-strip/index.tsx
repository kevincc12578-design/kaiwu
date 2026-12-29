import React, { useState } from 'react';
import { Blank, Heading, Spark, Tabs, WorkSurface, useSetting, type WorkProps } from '../../shared/WorkSurface.js';

export interface StudioMeasure {
  id: string; label: string; days: readonly number[]; unit?: string; aggregation?: 'last' | 'sum';
}
export interface StudioMetricStripProps extends WorkProps {
  items?: readonly StudioMeasure[];
  days?: number | string;
  showLine?: boolean;
  onMeasureChange?: (item: StudioMeasure) => void;
}
const metrics: StudioMeasure[] = [
  { id:'active', label:'活跃项目', days:[5,7,7,8,7,9,10,10,11,10,10,12,11,12] },
  { id:'unread', label:'未读消息', days:[3,7,2,8,5,9,5,2,4,2,5,4,3,3] },
  { id:'hours', label:'投入工时', days:[3,4,6,5,5,1,1.5,4,5,7,6,5,3,2.5], unit:'小时', aggregation:'sum' },
];
const styles = `
.kw-piece .st-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,142px),1fr));gap:12px}
.kw-piece button.st-metric{display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;gap:18px;padding:18px 16px;background:#ffffff08;border:1px solid #ffffff12;text-align:left;border-radius:15px;overflow:hidden}
.kw-piece button.st-metric[aria-pressed=true]{border-color:#cddbd3a3;background:#ffffff15}
.kw-piece .st-metric svg{height:auto;width:100%;opacity:.72}
.kw-piece .st-metric .wp-inline {flex-wrap:wrap}
.kw-piece[data-compact=true] .st-metric {gap:10px;padding:14px}
@container piece (max-width:500px) {
  .kw-piece .st-metrics{grid-template-columns:1fr}
  .kw-piece button.st-metric{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .kw-piece .st-metric svg{grid-area:1/2/3/3;align-self:center}
}
`;
export function StudioMetricStrip({ title = '工作室概览', items = metrics, days = '7', showLine = true,
  onMeasureChange, ...host }: StudioMetricStripProps) {
  const [windowText, setWindow] = useSetting(String(days) + ' 天');
  const [active, setActive] = useState('');
  const selected = items.find(item => item.id === active);
  const sample = (item: StudioMeasure) => item.days.slice(-parseInt(windowText, 10));
  const values = selected ? sample(selected) : [];
  return <WorkSurface {...host} kind="studio-metric-strip" title={title} styles={styles} width={718}>
    <Heading title={title}><Tabs label="统计窗口" choices={['7 天','14 天']} value={windowText} onChange={setWindow} /></Heading>
    {items.length ? <div className="st-metrics">
      {items.map(item => {
        const series = sample(item);
        const value = item.aggregation === 'sum' ? series.reduce((sum,x) => sum + x, 0) : series.at(-1);
        return <button key={item.id} type="button" className="st-metric wp-motion wp-rise" aria-pressed={active === item.id}
          onClick={() => { setActive(active === item.id ? '' : item.id); onMeasureChange?.(item); }}>
          <span className="wp-muted">{item.label}</span>
          <span className="wp-inline"><strong className="wp-value">{series.length ? value?.toLocaleString('zh-CN') : '—'}</strong>
            {item.unit && <span className="wp-meta">{item.unit}</span>}</span>
          {showLine && series.length > 1 && <Spark values={series} width={168} height={38} />}
        </button>;
      })}
    </div> : <Blank />}
    {selected && <div role="status" className="wp-row"><span>{selected.label}</span>
      <span className="wp-meta">{values.length ? '日最低 ' + Math.min(...values) + ' · 日最高 ' + Math.max(...values) + (selected.unit ?? '') : '暂无记录'}</span>
    </div>}
  </WorkSurface>;
}
