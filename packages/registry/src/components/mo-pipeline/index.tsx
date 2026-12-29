import React, { useState } from 'react';
import { Blank, Heading, Tabs, Track, WorkSurface, money, useSetting, type WorkProps } from '../../shared/WorkSurface.js';

export interface PipelineStage { id: string; name: string; count: number; amount: number; probability: number }
export interface MoPipelineProps extends WorkProps {
  stages?: readonly PipelineStage[];
  view?: string;
  showForecast?: boolean;
  barHeight?: number;
  currency?: string;
  onStageChange?: (stage: PipelineStage) => void;
}
const sample: PipelineStage[] = [
  { id: 'lead', name: '意向', count: 58, amount: 412000, probability: .1 },
  { id: 'qualified', name: '确认', count: 37, amount: 356000, probability: .3 },
  { id: 'proposal', name: '提案', count: 24, amount: 268000, probability: .5 },
  { id: 'negotiation', name: '谈判', count: 15, amount: 164000, probability: .7 },
  { id: 'closed', name: '赢单', count: 8, amount: 82000, probability: 1 },
];
const styles = `
.kw-piece button.mo-stage{padding:10px 12px;display:grid;gap:8px}
.kw-piece button.mo-stage:is(:hover,[aria-pressed=true]){background:var(--wp-wash);box-shadow:var(--wp-edge)}
.kw-piece button.mo-stage:not([aria-pressed=true]) .wp-track > span {opacity:.5}
.kw-piece .mo-forecast{display:grid;grid-template-columns:repeat(auto-fit,minmax(108px,1fr));gap:12px}
`;
export function MoPipeline({ title = '商机漏斗', stages = sample, view = '金额', showForecast = true,
  barHeight = 7, currency = 'USD', onStageChange, ...host }: MoPipelineProps) {
  const [mode, setMode] = useSetting(view);
  const [selected, setSelected] = useState('');
  const active = stages.find(s => s.id === selected) ?? stages[0];
  const value = (s: PipelineStage) => mode === '数量' ? s.count : s.amount;
  const format = (v: number) => mode === '数量' ? v.toLocaleString('zh-CN') + ' 单' : money(v, currency);
  const sum = stages.reduce((total, s) => total + value(s), 0);
  const max = Math.max(1, ...stages.map(value));
  return <WorkSurface {...host} title={title} kind="mo-pipeline" width={490} styles={styles}>
    <Heading title={title}><Tabs label="商机统计口径" choices={['金额','数量']} value={mode} onChange={setMode} /></Heading>
    {active ? <>
      <div className="wp-row"><strong className="wp-value">{format(sum)}</strong>
        <span className="wp-meta">{mode === '数量' ? '全部商机' : '各阶段总额'}</span></div>
      <div className="wp-list">
        {stages.map(s => <button key={s.id} type="button" className="mo-stage" aria-pressed={s === active}
          onClick={() => { setSelected(s.id); onStageChange?.(s); }}>
          <span className="wp-row"><span className="wp-inline">{s.name}
            {mode === '金额' && <span className="wp-meta">{s.count} 单</span>}</span>
            <b>{format(value(s))}</b></span>
          <Track value={value(s) / max} height={barHeight} />
        </button>)}
      </div>
      {showForecast && <div className="wp-panel mo-forecast" role="status">
        <div><p className="wp-meta">{active.name} · 赢单概率</p><b>{Math.round(active.probability * 100)}%</b></div>
        <div><p className="wp-meta">加权金额</p><b>{money(active.amount * active.probability, currency)}</b></div>
      </div>}
    </> : <Blank>暂无商机</Blank>}
  </WorkSurface>;
}
