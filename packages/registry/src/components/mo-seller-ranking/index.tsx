import React, { useState } from 'react';
import { Award } from 'lucide-react';
import { Avatar, Blank, Heading, Tabs, Track, WorkSurface, money, useSetting, type WorkProps } from '../../shared/WorkSurface.js';

export interface SellerStats { id: string; name: string; amount: number; quota: number }
export interface MoSellerRankingProps extends WorkProps {
  sellers?: readonly SellerStats[];
  order?: string;
  limit?: number;
  currency?: string;
  showAvatar?: boolean;
  onSellerChange?: (seller: SellerStats) => void;
}
const sellersDemo: SellerStats[] = [
  { id: 'elena', name: 'Elena Novak', amount: 268000, quota: 240000 },
  { id: 'daniel', name: 'Daniel Reyes', amount: 225000, quota: 210000 },
  { id: 'clara', name: 'Clara Weiss', amount: 211000, quota: 180000 },
  { id: 'marcus', name: 'Marcus Bell', amount: 170000, quota: 200000 },
  { id: 'noah', name: 'Noah Ferreira', amount: 158000, quota: 177000 },
  { id: 'arjun', name: 'Arjun Mehta', amount: 58000, quota: 150000 },
];
const styles = `
.kw-piece .mo-seller{display:grid;grid-template-columns:16px auto minmax(0,1fr) auto;align-items:center;gap:12px;padding:9px 10px}
.kw-piece .mo-seller:is(:hover,[aria-pressed=true]){background:var(--wp-wash)}
.kw-piece .mo-seller b{font-size:13.5px}
.kw-piece .mo-seller-stats{display:grid;gap:7px}
.kw-piece .mo-seller-medal {display:flex;gap:12px;align-items:center;flex-wrap:wrap}
`;
const ratio = (row: SellerStats) => row.quota > 0 ? row.amount / row.quota : 0;
export function MoSellerRanking({ title = '销售排行', sellers = sellersDemo, order = '业绩', limit = 6,
  showAvatar = true, onSellerChange, currency = 'USD', ...host }: MoSellerRankingProps) {
  const [by, setBy] = useSetting(order);
  const [id, setId] = useState('');
  const metric = (row: SellerStats) => by === '业绩' ? row.amount : ratio(row);
  const list = [...sellers].sort((a,b) => metric(b) - metric(a)).slice(0, limit);
  const active = list.find(row => row.id === id) ?? list[0];
  const percent = (row: SellerStats) => row.quota > 0 ? Math.round(ratio(row) * 100) + '%' : '未设目标';
  return <WorkSurface {...host} title={title} kind="mo-seller-ranking" width={480} styles={styles}>
    <Heading title={title}><Tabs label="排名依据" choices={['业绩','达成率']} value={by} onChange={setBy} /></Heading>
    {!active ? <Blank /> : <>
      <div className="mo-seller-medal wp-panel" role="status">
        {showAvatar && <Avatar name={active.name} size={48} />}
        <div style={{ flex: 1 }}><b>{active.name}</b><p className="wp-meta">目标 {money(active.quota, currency)}</p></div>
        <div><b style={{ fontSize: 20 }}>{money(active.amount, currency)}</b><p className="wp-meta">{percent(active)}</p></div>
      </div>
      <div className="wp-list">{list.map((row,i) =>
        <button key={row.id} type="button" className="mo-seller" aria-pressed={row === active}
          onClick={() => { setId(row.id); onSellerChange?.(row); }}>
          {i === 0 ? <Award size={16} aria-label="第一名" /> : <span className="wp-meta">{i+1}</span>}
          {showAvatar ? <Avatar name={row.name} size={28} /> : <span />}
          <span className="mo-seller-stats">{row.name}
            <Track value={metric(row) / (metric(list[0]!) || 1)} height={4} /></span>
          <b>{by === '业绩' ? money(row.amount, currency) : percent(row)}</b>
        </button>)}</div>
    </>}
  </WorkSurface>;
}
