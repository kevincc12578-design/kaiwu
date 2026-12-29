import React, { useState } from 'react';
import { CalendarDays, Folder, House, Inbox, LayoutGrid, Moon, PanelLeft, SlidersHorizontal, Sun, X } from 'lucide-react';
import { WorkSurface, useSetting, type WorkProps } from '../../shared/WorkSurface.js';
import { background } from './media.js';

export interface StudioDestination { id: string; label: string; count?: number; icon?: React.ReactNode }
export interface StudioGlassNavProps extends WorkProps {
  items?: readonly StudioDestination[];
  activeId?: string;
  backdrop?: string;
  blur?: number;
  clearGlass?: boolean;
  focusMode?: boolean;
  onNavigate?: (item: StudioDestination) => void;
  onPreferences?: (next: { focusMode: boolean; clearGlass: boolean }) => void;
}
const destinations: StudioDestination[] = [
  { id: 'overview', label: '概览' }, { id: 'projects', label: '项目' },
  { id: 'inbox', label: '收件箱', count: 3 }, { id: 'files', label: '文件' }, { id: 'calendar', label: '日历' },
];
const icons = [LayoutGrid, Folder, Inbox, PanelLeft, CalendarDays];
const styles = `
.kw-piece[data-part=studio-glass-nav] .wp-body{position:relative;isolation:isolate;overflow:hidden;padding:clamp(14px,5cqi,36px);min-height:490px;color:#fff}
.kw-piece .st-forest{position:absolute;inset:0;z-index:-1;overflow:hidden;pointer-events:none}
.kw-piece .st-forest img{width:100%;height:100%;object-fit:cover;display:block;opacity:.86}
.kw-piece .st-panel{width:min(100%,352px);border-radius:20px;display:flex;min-height:425px;border:1px solid #ffffff28;background:#0c12189c;box-shadow:inset 0 1px #ffffff3b,0 24px 50px #0817124d;overflow:hidden}
.kw-piece .st-panel[data-clear=true]{background:linear-gradient(160deg,#181e2447,#0d171590);text-shadow:0 1px 3px #000b}
.kw-piece .st-rail,.kw-piece .st-nav{display:flex;flex-direction:column;gap:8px}
.kw-piece .st-rail{background:#ffffff0d;border-right:1px solid #ffffff18;align-items:center;padding:14px 10px;gap:14px}
.kw-piece .st-rail button{width:36px;height:36px;display:grid;place-items:center}
.kw-piece .st-rail button:hover,.kw-piece .st-rail button[aria-pressed=true]{background:#ffffff20;box-shadow:inset 0 1px 0 #ffffff3b}
.kw-piece .st-rail button:first-child{background:#fafafa;color:#141718}
.kw-piece .st-nav{padding:18px 14px;min-width:0;flex:1}
.kw-piece .st-nav h2 {padding:0 10px 12px;font-size:16px;font-weight:650}
.kw-piece .st-item{color:inherit;display:flex;align-items:center;gap:10px;min-height:38px;padding:8px 11px}
.kw-piece .st-item:hover{background:#ffffff19}
.kw-piece .st-item[aria-current=page]{background:#f9fafb;color:#121416;box-shadow:0 2px 7px #0002;text-shadow:none}
.kw-piece .st-tail{margin-left:auto;display:grid;place-items:center;min-width:22px;font-size:12px;border-radius:50px;background:#ffffff29}
.kw-piece .st-item[aria-current=page] .st-tail{background:#0001}
.kw-piece .st-switch{display:flex;align-items:center;justify-content:space-between;padding:6px 10px;min-height:36px;gap:12px}
.kw-piece .st-track{border-radius:22px;width:36px;height:21px;display:flex;flex:none;padding:3px;background:#ffffff45}
.kw-piece .st-track>span{display:block;width:15px;height:15px;border-radius:50%;background:#fff;box-shadow:0 2px 4px #0002}
.kw-piece .st-switch[aria-checked=true] .st-track{background:#398af6}
.kw-piece .st-switch[aria-checked=true] .st-track>span{transform:translateX(15px)}
.kw-piece .st-panel[data-focus=true]{width:max-content;min-height:0}
.kw-piece .st-panel[data-focus=true] .st-nav{display:none}
.kw-piece[data-low=true] .st-panel,.kw-piece[data-finish="实色"] .st-panel{background:#202b2a;box-shadow:none;text-shadow:none}
.kw-piece[data-low=true] .st-forest{display:none}
@container piece(max-width:360px){.kw-piece .st-nav{padding:14px 8px}.kw-piece .st-rail{padding:10px 7px}.kw-piece .st-item{padding:8px;gap:8px}}
`;
export function StudioGlassNav({ title = 'Studio', items = destinations, activeId, backdrop = background, blur = 22,
  focusMode = false, clearGlass = false, onNavigate, onPreferences, ...host }: StudioGlassNavProps) {
  const [local, setLocal] = useState('');
  const current = items.find(item => item.id === (activeId ?? local)) ?? items[0];
  const [focus, setFocus] = useSetting(focusMode);
  const [clear, setClear] = useSetting(clearGlass);
  const update = (f: boolean, c: boolean) => {
    setFocus(f); setClear(c); onPreferences?.({ focusMode: f, clearGlass: c });
  };
  const go = (item: StudioDestination) => { setLocal(item.id); onNavigate?.(item); };
  const icon = (item: StudioDestination, i: number) => {
    const Shape = icons[i % icons.length]!;
    return item.icon ?? <Shape aria-hidden="true" size={17} strokeWidth={1.65} />;
  };
  return <WorkSurface {...host} kind="studio-glass-nav" title={title} width={560} styles={styles}>
    {/^data:image\/(webp|png|jpeg);base64,/i.test(backdrop) && !host.lowGpu &&
      <div className="st-forest"><img alt="" src={backdrop} /></div>}
    <div className="st-panel" data-focus={focus} data-clear={clear} style={{ backdropFilter:
      host.lowGpu || host.finish === '实色' ? 'none' : 'blur(' + (clear ? blur / 3 : blur) + 'px) saturate(1.24)' }}>
      <div className="st-rail">
        <button type="button" onClick={() => update(!focus,clear)} title={focus ? '展开导航' : '收起导航'}
          aria-label={focus ? '展开导航' : '收起导航'} aria-expanded={!focus}><PanelLeft size={18} /></button>
        {focus ? items.map((item,i) => <button type="button" key={item.id} onClick={() => go(item)}
          title={item.label} aria-label={item.label} aria-pressed={current === item}>{icon(item,i)}</button>) : <>
          <button type="button" title="首页" aria-label="首页" onClick={() => { if (items[0]) go(items[0]); }} disabled={!items.length}><House size={18} /></button>
          <button type="button" aria-pressed={clear} aria-label="切换玻璃透明度" title="切换玻璃透明度" onClick={() => update(focus,!clear)}><Sun size={18} /></button>
        </>}
        <button type="button" style={{ marginTop: 'auto' }} title={focus ? '退出专注' : '进入专注'}
          aria-label={focus ? '退出专注' : '进入专注'} onClick={() => update(!focus,clear)}>{focus ? <X size={18} /> : <Moon size={17} />}</button>
      </div>
      {!focus && <nav className="st-nav" aria-label={title}>
        <h2>{title}</h2>
        {items.length ? items.map((item,i) => <button type="button" className="st-item" key={item.id}
          aria-current={current === item ? 'page' : undefined} onClick={() => go(item)}>
          {icon(item,i)}<span>{item.label}</span>
          {item.count != null && <span className="st-tail">{item.count}</span>}
        </button>) : <span>暂无导航项目</span>}
        <div style={{ borderTop:'1px solid #ffffff29', marginTop:'auto', paddingTop:10 }}>
          <button style={{ width:'100%' }} className="st-switch" type="button" role="switch" aria-checked={clear}
            onClick={() => update(focus,!clear)}>
            <span className="wp-inline"><SlidersHorizontal size={14} />清透玻璃</span>
            <span className="st-track"><span className="wp-motion" /></span>
          </button>
          <button style={{ width:'100%' }} className="st-switch" type="button" role="switch" aria-checked={focus}
            onClick={() => update(!focus,clear)}>
            <span className="wp-inline"><Moon size={14} />专注模式</span>
            <span className="st-track"><span className="wp-motion" /></span>
          </button>
        </div>
      </nav>}
    </div>
  </WorkSurface>;
}
