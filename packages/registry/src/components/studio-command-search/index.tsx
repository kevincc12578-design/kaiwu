import React, { useId, useRef, useState } from 'react';
import { ArrowUpRight, FileText, Folder, Search, Zap } from 'lucide-react';
import { Blank, Heading, WorkSurface, type WorkProps } from '../../shared/WorkSurface.js';

export interface StudioSearchItem {
  id: string;
  label: string;
  kind: 'project' | 'file' | 'command';
  keywords?: string;
}
export interface StudioCommandSearchProps extends WorkProps {
  entries?: readonly StudioSearchItem[];
  includeCommands?: boolean;
  showGroups?: boolean;
  limit?: number;
  onPick?: (item: StudioSearchItem) => void;
}
const demo: StudioSearchItem[] = [
  { id: 'halden', label: 'Halden Dental', kind: 'project', keywords: '牙科' },
  { id: 'spring', label: 'Spring launch', kind: 'project', keywords: '春季' },
  { id: 'brand', label: 'Brand refresh', kind: 'project', keywords: '品牌' },
  { id: 'palette', label: 'Brand v3 · 配色', kind: 'file' },
  { id: 'focus', label: '切换专注模式', kind: 'command', keywords: 'focus' },
  { id: 'workspace', label: '选择工作区', kind: 'command', keywords: 'workspace' },
];
const labels = { project: '项目', file: '文件', command: '操作' };
const icons = { project: Folder, file: FileText, command: Zap };
const styles = `
.kw-piece .st-query {display:flex;align-items:center;gap:10px;border-radius:12px;padding:4px 13px;background:#ffffff13;border:1px solid #ffffff30}
.kw-piece .st-query input[type=search] {border:0;background:none;padding-inline:3px}
.kw-piece .st-query:focus-within {outline:2px solid #b7d4ff;outline-offset:2px}
.kw-piece .st-query input[type=search]:focus-visible{outline:none}
.kw-piece .st-choice {display:flex;align-items:center;gap:10px;border-radius:9px;padding:10px 12px;cursor:pointer}
.kw-piece .st-choice[aria-selected=true]{color:#151817;background:#f9fbfc}
.kw-piece .st-choice:hover:not([aria-selected=true]){background:#ffffff14}
.kw-piece .st-choice svg:last-child{margin-left:auto}
`;
export function StudioCommandSearch({ entries = demo, title = '工作室搜索', limit = 6, showGroups = true,
  includeCommands = true, onPick, ...host }: StudioCommandSearchProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [cursor, move] = useState(0);
  const [selected, setSelected] = useState<StudioSearchItem | null>(null);
  const rows = entries.filter(item => (includeCommands || item.kind !== 'command') &&
    [item.label, labels[item.kind], item.keywords].some(text => text?.toLowerCase().includes(query.trim().toLowerCase()))).slice(0,limit);
  const index = Math.min(cursor, rows.length - 1);
  function edit(value: string) { setQuery(value); move(0); setSelected(null); }
  function pick(item: StudioSearchItem) { setSelected(item); onPick?.(item); input.current?.focus(); }
  return <WorkSurface {...host} title={title} kind="studio-command-search" width={534} styles={styles}>
    <Heading title={title} />
    <label className="st-query"><Search size={17} />
      <input type="search" ref={input} role="combobox" aria-label="搜索项目和文件" value={query} placeholder="输入项目、文件名或操作"
        aria-expanded={!!rows.length} aria-controls={id} aria-autocomplete="list"
        aria-activedescendant={rows.length ? id + '-' + index : undefined}
        onChange={e => edit(e.currentTarget.value)} onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Escape') { e.preventDefault(); edit(''); return; }
          if (!rows.length) return;
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault(); move((index + (e.key === 'ArrowUp' ? -1 : 1) + rows.length) % rows.length);
          }
          if (e.key === 'Enter' && rows[index]) { e.preventDefault(); pick(rows[index]!); }
        }} />
    </label>
    <div className="wp-list" role="listbox" id={id} aria-label="结果" hidden={!rows.length}>
      {rows.map((item,i) => {
        const Icon = icons[item.kind];
        return <div role="option" key={item.id} className="st-choice" id={id + '-' + i} aria-selected={i === index}
          onClick={() => { move(i); pick(item); }}>
          <Icon size={16} aria-hidden="true" />{item.label}
          {showGroups && <small>{labels[item.kind]}</small>}<ArrowUpRight size={15} aria-hidden="true" />
        </div>;
      })}
    </div>
    {!rows.length && <Blank>没有匹配的结果<button type="button" className="wp-action" onClick={() => { edit('');input.current?.focus(); }}>清除搜索</button></Blank>}
    {selected && <div className="wp-meta" role="status">已选择 {selected.label}</div>}
  </WorkSurface>;
}
