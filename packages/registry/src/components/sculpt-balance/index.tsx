import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Heading, WorkSurface, money, useSetting, type WorkProps } from '../../shared/WorkSurface.js';

export interface SculptBalanceProps extends WorkProps {
  assets?: number;
  debt?: number;
  currency?: string;
  hideAmounts?: boolean;
  onPrivacyChange?: (hidden: boolean) => void;
  onInspect?: (key: 'net' | 'debt') => void;
}
const styles = `
.kw-piece .sc-split {display:grid;grid-template-columns:1fr 1fr;gap:12px}
.kw-piece .sc-split button {display:grid;justify-items:start;text-align:left;min-width:0;padding:12px;gap:6px}
.kw-piece .sc-split button[aria-pressed=true]{background:var(--wp-wash);box-shadow:var(--wp-edge)}
.kw-piece .sc-split .wp-value {font-size:clamp(22px,5cqi,30px)}
.kw-piece .sc-scale {display:flex;align-items:center;gap:4px;height:46px;padding:0 8px}
.kw-piece .sc-scale span {display:block;min-width:0;border-radius:2px;height:100%;background:repeating-linear-gradient(90deg,currentColor 0 1px,transparent 1px 4px);opacity:.52}
.kw-piece .sc-scale span:last-child {background:var(--wp-ink);height:48%;opacity:1}
@container piece(max-width:390px){.kw-piece .sc-split{grid-template-columns:1fr;gap:8px}.kw-piece .sc-split button{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap}}
`;
export function SculptBalance({ title = '资产负债', assets = 201136, debt = 64100, currency = 'USD', hideAmounts = false,
  onPrivacyChange, onInspect, ...host }: SculptBalanceProps) {
  const [masked, setMasked] = useSetting(hideAmounts);
  const [part, setPart] = useState<'net' | 'debt'>('net');
  const show = (v: number) => masked ? '••••••' : money(v,currency);
  const net = assets - debt;
  const percent = assets > 0 ? Math.round((part === 'net' ? net : debt) / assets * 1000) / 10 : null;
  return <WorkSurface {...host} title={title} kind="sculpt-balance" width={565} styles={styles}>
    <Heading title={title}>
      <button type="button" className="wp-action" aria-label={masked ? '显示金额' : '隐藏金额'}
        onClick={() => { setMasked(!masked); onPrivacyChange?.(!masked); }}>
        {masked ? <Eye size={17} /> : <EyeOff size={17} />}
      </button>
    </Heading>
    {assets < 0 || debt < 0 ? <p role="alert">总资产和负债须为非负数</p> : <>
      <div className="sc-split">
        {(['net','debt'] as const).map(key => <button key={key} type="button" aria-pressed={part === key}
          onClick={() => { setPart(key); onInspect?.(key); }}>
          <span className="wp-muted">{key === 'net' ? '净资产' : '总负债'}</span>
          <b className="wp-value">{show(key === 'net' ? net : debt)}</b>
        </button>)}
      </div>
      {(assets > 0 || debt > 0) && <div className="sc-scale" aria-hidden="true">
        <span style={{ flex: Math.max(0,net) }} /><span style={{ flex: debt }} />
      </div>}
      <div className="wp-row wp-meta" role="status"><span>总资产 {show(assets)}</span>
        <span>{percent != null ? (part === 'net' ? '净资产占比 ' : '负债占比 ') + percent + '%' : '总资产为零'}</span>
      </div>
    </>}
  </WorkSurface>;
}
