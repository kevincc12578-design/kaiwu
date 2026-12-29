import React from 'react';
import { CreditCard } from 'lucide-react';
import { Heading, Track, WorkSurface, clamp, money, useSetting, type WorkProps } from '../../shared/WorkSurface.js';

export interface SculptUtilizationProps extends WorkProps {
  used?: number;
  limit?: number;
  showCards?: boolean;
  currency?: string;
  onAmountChange?: (value: number) => void;
}
const styles = `
.kw-piece .sc-credit-main {display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.kw-piece .sc-mini-deck{height:128px;width:160px;position:relative;margin:10px auto;flex-shrink:0;display:grid;place-items:center}
.kw-piece .sc-mini-deck span{display:block;position:absolute;aspect-ratio:.68;width:82px;border:1px solid #ffffffdb;border-radius:10px;box-shadow:inset 1px 1px 2px #fff,0 6px 11px #1b193229;background:linear-gradient(138deg,#f3f2f1,#fdf5de 48%,#d9bb84 100%);transform:translateX(-16px) rotate(-10deg);color:#483d2e;padding:10px}
.kw-piece .sc-mini-deck span:first-child{transform:translateX(18px) rotate(13deg);background:linear-gradient(135deg,#ffffff,#ece7ff 56%,#b9b5ce)}
.kw-piece .sc-mini-deck span::after{content:"";position:absolute;inset:0;clip-path:polygon(0 58%,100% 28%,100% 50%,0 85%);background:linear-gradient(65deg,#fff8,#fff0)}
.kw-piece .sc-credit-figure{font-size:clamp(40px,12cqi,64px);line-height:1.1;letter-spacing:-.05em;display:block;margin-bottom:8px}
`;
export function SculptUtilization({ title = '额度使用', used = 4820, limit = 30000, showCards = true,
  currency = 'USD', onAmountChange, ...host }: SculptUtilizationProps) {
  const [amount, setAmount] = useSetting(used);
  const current = clamp(amount, 0, Math.max(limit, used));
  return <WorkSurface {...host} kind="sculpt-utilization" title={title} width={452} styles={styles}>
    <Heading title={title}><span className="wp-meta">总额度 {money(limit, currency)}</span></Heading>
    {limit <= 0 || used < 0 ? <p role="alert">请核对额度和使用金额</p> : <>
      <div className="sc-credit-main">
        <div><b className="sc-credit-figure">{Math.round(100 * current / limit)}%</b>
          <span className="wp-meta">{current > limit ? '超出额度 ' : '剩余可用 '}{money(Math.abs(limit - current),currency)}</span></div>
        {showCards && <div className="sc-mini-deck" aria-hidden="true"><span /><span><CreditCard size={17}/></span></div>}
      </div>
      <Track value={current / limit} height={8} />
      <div className="wp-panel wp-list">
        <div className="wp-row"><span className="wp-muted">{onAmountChange ? '已用金额' : '模拟使用金额'}</span>
          <strong role="status">{money(current,currency)}</strong></div>
        <input aria-label="调整使用金额" aria-valuetext={money(current,currency)}
          type="range" min={0} max={Math.max(limit, used)} step={1} value={current}
          onChange={event => { const next = Number(event.currentTarget.value); setAmount(next); onAmountChange?.(next); }} />
        {current !== used && <button type="button" className="wp-action" onClick={() => { setAmount(used); onAmountChange?.(used); }}>恢复原值</button>}
      </div>
    </>}
  </WorkSurface>;
}
