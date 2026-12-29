import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Nfc, Layers3 } from 'lucide-react';
import { Blank, Heading, WorkSurface, clamp, money, type WorkProps } from '../../shared/WorkSurface.js';

export interface WalletCard {
  id: string;
  name: string;
  type: string;
  last4: string;
  limit?: number;
  metal?: 'silver' | 'pearl' | 'champagne' | 'lilac' | 'slate';
}
export interface SculptCardStackProps extends WorkProps {
  cards?: readonly WalletCard[];
  selectedId?: string;
  currency?: string;
  spread?: number;
  lift?: number;
  showDigits?: boolean;
  onCardChange?: (card: WalletCard) => void;
}
const cardsDemo: WalletCard[] = [
  { id: 'debit', name: 'Kaiwu Everyday', type: 'Debit Card', last4: '1924', limit: 12500, metal: 'silver' },
  { id: 'pearl', name: 'Aura Pearl', type: 'Credit Card', last4: '6018', limit: 10000, metal: 'pearl' },
  { id: 'silk', name: 'Platinum Silk', type: 'Credit Card', last4: '4856', limit: 18000, metal: 'champagne' },
  { id: 'mist', name: 'Sapphire Mist', type: 'Reserve Card', last4: '8302', limit: 8500, metal: 'lilac' },
  { id: 'metal', name: 'Silver Metal', type: 'Silver Card', last4: '7741', limit: 6000, metal: 'slate' },
];
const alloy = { silver: '#bcc5d3', pearl: '#b6d8f1', champagne: '#d5af6c', lilac: '#bfb3fd', slate: '#9da1a8' };
const styles = `
.kw-piece .sc-deck {position:relative; min-height:160px; height:38cqi; perspective:950px; isolation:isolate}
.kw-piece .sc-deck button {
  position:absolute; bottom:0; display:flex; flex-direction:column; justify-content:space-between;
  width:44%; height:auto; aspect-ratio:1.57; padding:clamp(9px,2.6cqi,19px); border-radius:clamp(10px,2.5cqi,18px);
  color:#303039; overflow:hidden; border:1px solid #ffffffb8;
  background:linear-gradient(140deg,#fff8 0%,transparent 54%,#fff9),radial-gradient(ellipse at 85% 95%,var(--alloy),transparent 71%),linear-gradient(126deg,#fdfdfd 10%,#e9e9ed 64%,#fefefd);
  box-shadow:inset 2px 2px 4px #fffc,inset -1px -1px 1px #ffffffaa,0 8px 18px #1d273426,0 1px 4px #272a3b12;
  transform:translate(-50%,var(--lift)) rotateY(var(--turn));transform-origin:center bottom;
}
.kw-piece .sc-deck button::before,.kw-piece .sc-deck button::after {
  content:"";position:absolute;border-radius:50%;width:180%;height:135%;left:-65%;top:-83%;pointer-events:none;
  transform:rotate(-20deg); box-shadow:0 14px 21px #fff9, 0 30px 35px #ffffff76;
  background:linear-gradient(180deg,transparent 64%,#fffc 98%);opacity:.62;z-index:-1;
}
.kw-piece .sc-deck button::after {transform:rotate(-24deg);left:-46%;top:-61%;opacity:.53}
.kw-piece .sc-deck button[aria-pressed=true]{box-shadow:0 10px 26px #1c243838,inset 0 1px 2px #fff}
.kw-piece .sc-deck button {z-index:var(--sc-depth)}
.kw-piece .sc-deck button:focus-visible {z-index:10}
.kw-piece .sc-card-top{display:flex;width:100%;justify-content:space-between;align-items:center;font-weight:600;font-size:clamp(10px,2.6cqi,15px);gap:5px}
.kw-piece .sc-deck .sc-chip{display:block;width:15%;aspect-ratio:1.28;border-radius:4px;border:1px solid #7a63385c;background:linear-gradient(90deg,transparent 27%,#786b533b 28%,transparent 32% 68%,#786b533b 70%,transparent 74%),repeating-linear-gradient(0deg,transparent 0 28%,#786b5355 32% 34%),linear-gradient(145deg,#fdf8e7,#cdb993 55%,#fff5dd)}
.kw-piece .sc-card-digits{font-family:var(--kw-font-mono,monospace);letter-spacing:.12em;font-size:clamp(10px,2.3cqi,14px)}
.kw-piece .sc-stepper{display:grid;grid-template-columns:auto 1fr auto;text-align:center;gap:10px;align-items:center}
.kw-piece .sc-stepper button{width:36px;padding:0}
.kw-piece[data-low=true] .sc-deck button {box-shadow:none;border:1px solid #929aa4}
`;
export function SculptCardStack({ cards = cardsDemo, title = '我的卡包', selectedId, currency = 'USD',
  spread = 82, lift = 20, showDigits = true, onCardChange, ...host }: SculptCardStackProps) {
  const [local, setLocal] = useState('');
  const found = cards.findIndex(c => c.id === (selectedId ?? local));
  const active = found < 0 ? Math.floor(cards.length / 2) : found;
  const current = cards[active];
  const first = clamp(active - 2, 0, Math.max(0, cards.length - 5));
  const windowCards = cards.slice(first, first + 5);
  function select(i: number) {
    const item = cards[(i + cards.length) % cards.length];
    if (item) { setLocal(item.id); onCardChange?.(item); }
  }
  return <WorkSurface {...host} title={title} kind="sculpt-card-stack" styles={styles} width={678}>
    <Heading title={title}><span className="wp-inline wp-meta"><Layers3 size={16} />{cards.length} 张</span></Heading>
    {!current ? <Blank>暂无卡片</Blank> : <>
      <div className="sc-deck" role="group" aria-label="卡片选择">
        {windowCards.map((card,i) => {
          const offset = i - (windowCards.length - 1) / 2;
          const distance = Math.abs(i + first - active);
          return <button type="button" key={card.id} className="wp-motion"
            aria-label={card.name} title={card.name} aria-pressed={!distance}
            onClick={() => select(i + first)} style={{
              '--alloy': alloy[card.metal ?? 'silver'], '--turn': offset * -5 + 'deg',
              '--lift': -lift * Math.max(0, 1.7 - .85 * distance) + 'px',
              left: 50 + offset * Math.min(13.7, spread / 6.6) + '%', '--sc-depth': 6 - distance,
            } as React.CSSProperties}>
            <span className="sc-card-top">{card.type}<Nfc size={15} /></span>
            <span className="sc-chip" aria-hidden="true" />
            <span className="sc-card-digits">{showDigits ? '•••• ' + card.last4.slice(-4) : '•••• ••••'}</span>
          </button>;
        })}
      </div>
      <div className="wp-panel sc-stepper">
        <button type="button" className="wp-action" aria-label="上一张卡" disabled={cards.length < 2}
          onClick={() => select(active - 1)}><ChevronLeft size={18} /></button>
        <div aria-live="polite"><b>{current.name}</b>
          {current.limit !== undefined && <p className="wp-meta">额度 {money(current.limit, currency)}</p>}</div>
        <button type="button" className="wp-action" aria-label="下一张卡" disabled={cards.length < 2}
          onClick={() => select(active + 1)}><ChevronRight size={18} /></button>
      </div>
    </>}
  </WorkSurface>;
}
