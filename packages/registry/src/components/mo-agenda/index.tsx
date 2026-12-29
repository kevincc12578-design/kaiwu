import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Undo2 } from 'lucide-react';
import { Avatar, Blank, Heading, WorkSurface, type WorkProps } from '../../shared/WorkSurface.js';

export interface AgendaEvent { id: string; time: string; subject: string; team: string; people: readonly string[]; done?: boolean }
export interface MoAgendaProps extends WorkProps {
  events?: readonly AgendaEvent[];
  startHour?: number;
  showPeople?: boolean;
  onDoneChange?: (item: AgendaEvent, done: boolean) => void;
}
const sample: AgendaEvent[] = [
  { id: 'lumen', time: '11:30', subject: 'Lumen 产品演示', team: '项目组', people: ['Elena', 'Alex'] },
  { id: 'atlas', time: '14:00', subject: 'Atlas Freight 回访', team: '采购团队', people: ['Marcus'] },
  { id: 'north', time: '15:30', subject: 'Northwind 续约', team: '定价与法务', people: ['Mia', 'Noah', 'Alex'] },
  { id: 'weekly', time: '17:00', subject: '商机复盘', team: '销售周会', people: ['Clara', 'Elena'] },
];
const styles = `
.kw-piece .mo-event{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;gap:12px;align-items:center;text-align:left;width:100%;padding:14px}
.kw-piece[data-compact=true] .mo-event{padding-block:8px}
.kw-piece .mo-event[aria-expanded=true]{color:var(--wp-base);background:var(--wp-ink)}
.kw-piece .mo-event small{display:block;color:inherit;opacity:.78;font-size:12px;margin-top:2px}
.kw-piece .mo-people{display:flex;align-items:center}
.kw-piece .mo-people .wp-avatar+.wp-avatar{margin-left:-7px}
.kw-piece .mo-agenda-detail{padding:12px 6px 6px;gap:10px}
@container piece(max-width:390px){.kw-piece .mo-event{gap:7px;padding:12px 9px}.kw-piece .mo-people .wp-avatar:not(:first-child){display:none}}
`;
export function MoAgenda({ title = '今日日程', events = sample, showPeople = true, startHour = 9,
  onDoneChange, ...host }: MoAgendaProps) {
  const [open, setOpen] = useState(events[0]?.id ?? '');
  const [states, setStates] = useState<Record<string, boolean>>({});
  const rows = events.filter(row => Number(row.time.split(':')[0]) >= startHour)
    .sort((a,b) => a.time.localeCompare(b.time, 'en', { numeric: true }));
  const isDone = (row: AgendaEvent) => states[row.id] ?? row.done ?? false;
  return <WorkSurface {...host} title={title} kind="mo-agenda" width={488} styles={styles}>
    <Heading title={title}><span className="wp-meta">待办 {rows.filter(row => !isDone(row)).length}</span></Heading>
    {!rows.length ? <Blank>此时段没有日程</Blank> : <div className="wp-list">
      {rows.map(row => {
        const expanded = row.id === open, done = isDone(row);
        return <div key={row.id}>
          <button type="button" className="wp-panel mo-event" aria-expanded={expanded}
            onClick={() => setOpen(expanded ? '' : row.id)}>
            <b>{row.time}</b><span>{row.subject}<small>{done ? '已完成' : row.team}</small></span>
            <span className="mo-people">{done ? <Check size={17} /> : showPeople && row.people.slice(0, 3).map((name,i) =>
              <Avatar name={name} size={25} key={i} />)}</span>
            {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
          {expanded && <div className="wp-row mo-agenda-detail">
            <span className="wp-meta">{showPeople ? row.people.join('、') : row.team}</span>
            <button type="button" className="wp-action" onClick={() => {
              setStates(prev => ({ ...prev, [row.id]: !done })); onDoneChange?.(row, !done);
            }}>{done ? <Undo2 size={14} /> : <Check size={14} />}{done ? '恢复待办' : '标记完成'}</button>
          </div>}
        </div>;
      })}
    </div>}
  </WorkSurface>;
}
