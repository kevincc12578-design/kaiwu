import React, { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Landmark } from 'lucide-react';
import { Blank, Heading, Tabs, WorkSurface, money, useSetting, type WorkProps } from '../../shared/WorkSurface.js';

export interface CreditOffer {
  id: string; name: string; rate: number; months: number; minimum: number; maximum: number;
}
export interface SculptOffersProps extends WorkProps {
  offers?: readonly CreditOffer[];
  order?: string;
  maxMonths?: number;
  currency?: string;
  onOfferChange?: (offer: CreditOffer | null) => void;
}
const sample = [
  { id: 'solvane', name: 'Solvane Bank', rate: 14, months: 18, minimum: 5000, maximum: 50000 },
  { id: 'tidora', name: 'Tidora Bank', rate: 8, months: 36, minimum: 8000, maximum: 80000 },
  { id: 'archwell', name: 'Archwell Bank', rate: 12, months: 12, minimum: 3000, maximum: 40000 },
];
const styles = `
.kw-piece .sc-offer{display:grid;grid-template-columns:34px 1fr minmax(52px,auto) minmax(64px,auto) 28px;align-items:center;text-align:left;gap:12px;width:100%;padding:18px 16px;border-radius:24px;box-shadow:var(--wp-edge);background:var(--wp-wash)}
.kw-piece .sc-offer[data-metal=gold]{background:linear-gradient(122deg,#e8c78e66,var(--wp-wash),#ceb38472)}
.kw-piece .sc-offer[data-metal=obsidian]{background:linear-gradient(124deg,#181819,#4c4b4e 50%,#1e1d20);color:#fff}
.kw-piece .sc-offer b {display:block;font-size:15px}
.kw-piece .sc-offer small {font-size:11px;opacity:.78}
.kw-piece .sc-offer-icon{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:#fffb;color:#25262a}
.kw-piece .sc-offer-info {padding:10px 16px;display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between}
.kw-piece[data-compact=true] .sc-offer{padding-block:10px}
@container piece(max-width:432px){.kw-piece .sc-offer{grid-template-columns:auto minmax(0,1fr) auto;gap:8px 13px;padding:14px}.kw-piece .sc-offer-name{grid-column:2}.kw-piece .sc-offer-rate{grid-area:2/2}.kw-piece .sc-offer-term{grid-area:2/3}.kw-piece .sc-offer>svg{grid-area:1/3;justify-self:end}.kw-piece .sc-offer b{display:inline;margin-left:6px}}
`;
export function SculptOffers({ title = '方案比较', offers = sample, currency = 'USD',
  order = '默认', maxMonths = 36, onOfferChange, ...host }: SculptOffersProps) {
  const [sort, setSort] = useSetting(order);
  const [open, setOpen] = useState('');
  const list = offers.filter(row => row.months <= maxMonths);
  if (sort === '利率') list.sort((a,b) => a.rate - b.rate);
  if (sort === '期限') list.sort((a,b) => a.months - b.months);
  return <WorkSurface {...host} kind="sculpt-offers" title={title} styles={styles} width={580}>
    <Heading title={title}><Tabs label="方案排序" choices={['默认','利率','期限']} value={sort} onChange={setSort}/></Heading>
    <div className="wp-row wp-meta"><span>期限不超过 {maxMonths} 个月</span>{offers === sample && <span>示例方案</span>}</div>
    {!list.length ? <Blank>没有符合期限的方案</Blank> : <div className="wp-list">
      {list.map(offer => {
        const expanded = open === offer.id;
        return <div key={offer.id}>
          <button className="sc-offer wp-motion wp-rise" type="button" aria-expanded={expanded}
            data-metal={['gold','silver','obsidian'][offers.indexOf(offer) % 3]}
            onClick={() => { setOpen(expanded ? '' : offer.id); onOfferChange?.(expanded ? null : offer); }}>
            <span className="sc-offer-icon"><Landmark size={16}/></span>
            <span className="sc-offer-name">{offer.name}</span>
            <span className="sc-offer-rate"><small>年利率</small><b>{offer.rate}%</b></span>
            <span className="sc-offer-term"><small>期限</small><b>{offer.months} 月</b></span>
            {expanded ? <ArrowDownRight size={18}/> : <ArrowUpRight size={18}/>}
          </button>
          {expanded && <div className="sc-offer-info" role="status"><span>额度区间</span>
            <b>{money(offer.minimum, currency)} – {money(offer.maximum, currency)}</b></div>}
        </div>;
      })}
    </div>}
  </WorkSurface>;
}
