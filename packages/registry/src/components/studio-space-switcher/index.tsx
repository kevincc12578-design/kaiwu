import React, { useId, useRef, useState } from 'react';
import { Check, ChevronsUpDown, Search } from 'lucide-react';
import { Avatar, Blank, WorkSurface, useSetting, type WorkProps } from '../../shared/WorkSurface.js';

export interface WorkspaceChoice { id: string; name: string; count: number }
export interface StudioSpaceSwitcherProps extends WorkProps {
  spaces?: readonly WorkspaceChoice[];
  active?: string;
  expanded?: boolean;
  showCounts?: boolean;
  onSpaceChange?: (space: WorkspaceChoice) => void;
}
const sample = [{ id: 'studio', name: 'Studio', count: 12 }, { id: 'nordic', name: 'Nordic Lab', count: 6 },
  { id: 'personal', name: 'Personal', count: 4 }];
const styles = `
.kw-piece .st-toggle-space{display:flex;align-items:center;justify-content:space-between;width:100%;gap:14px}
.kw-piece .st-toggle-space .wp-title{font-size:20px}
.kw-piece .st-space-row{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:12px;padding:12px 10px;text-align:left}
.kw-piece .st-space-row:hover{background:#ffffff1c}
.kw-piece .st-space-row[aria-pressed=true]{background:#ffffffed;color:#1b1e1c}
.kw-piece .st-space-row small{display:block;opacity:.7;font-size:12px}
.kw-piece .st-space-find{display:flex;align-items:center;border:1px solid var(--wp-line);border-radius:10px;gap:8px;padding-left:12px}
.kw-piece .st-space-find input[type=search]{border:0;background:none;padding:8px 6px}
`;
export function StudioSpaceSwitcher({ title = '工作区', spaces = sample, active = 'Studio',
  expanded = true, showCounts = true, onSpaceChange, ...host }: StudioSpaceSwitcherProps) {
  const [current, setCurrent] = useSetting(active);
  const [open, setOpen] = useSetting(expanded);
  const [query, setQuery] = useState('');
  const selected = spaces.find(item => item.id === current || item.name === current) ?? spaces[0];
  const results = spaces.filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase()));
  const trigger = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const close = () => { setOpen(false); setQuery(''); trigger.current?.focus(); };
  return <WorkSurface {...host} title={title} kind="studio-space-switcher" width={422} styles={styles}>
    {!selected ? <Blank>暂无工作区</Blank> : <div className="wp-list" onKeyDown={e => {
      if (open && e.key === 'Escape') { e.stopPropagation(); close(); }
    }}>
      <button type="button" ref={trigger} aria-expanded={open} onClick={() => open ? close() : setOpen(true)}
        className="st-toggle-space" aria-controls={open ? listId : undefined}>
        <span className="wp-inline"><Avatar name={selected.name} size={40} />
          <span><span className="wp-meta">{title}</span><strong className="wp-title" style={{ display:'block' }}>{selected.name}</strong></span>
        </span>
        <ChevronsUpDown size={18} />
      </button>
      {open && <div className="wp-list" id={listId} style={{ marginTop: 12 }}>
        <label className="st-space-find"><Search size={15} />
          <input type="search" aria-label="搜索工作区" placeholder="搜索工作区" value={query}
            onChange={e => setQuery(e.currentTarget.value)} />
        </label>
        {!results.length && <Blank>没有匹配的工作区<button type="button" className="wp-action" onClick={() => setQuery('')}>清除搜索</button></Blank>}
        {results.map(item => <button type="button" key={item.id} className="st-space-row" aria-pressed={item === selected}
          onClick={() => { setCurrent(item.id); onSpaceChange?.(item); close(); }}>
          <Avatar name={item.name} size={28} />
          <span>{item.name}{showCounts && <small>{item.count} 个项目</small>}</span>
          {item === selected && <Check size={17} aria-hidden="true" />}
        </button>)}
      </div>}
    </div>}
  </WorkSurface>;
}
