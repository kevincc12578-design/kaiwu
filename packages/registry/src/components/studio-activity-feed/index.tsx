import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { Avatar, Blank, Heading, Tabs, WorkSurface, useSetting, type WorkProps } from '../../shared/WorkSurface.js';

export interface WorkspaceEvent {
  id: string; author: string; summary: string; project: string; time: string; detail: string; unread?: boolean;
}
export interface StudioActivityFeedProps extends WorkProps {
  events?: readonly WorkspaceEvent[];
  unreadOnly?: boolean;
  showTime?: boolean;
  onReadChange?: (event: WorkspaceEvent, read: boolean) => void;
}
const recent: WorkspaceEvent[] = [
  { id:'a', author:'Mia', summary:'上传 12 帧画面', project:'Halden Dental', time:'14 分钟前',
    detail:'已更新首页首屏的 12 张分镜，最新版本采用晨雾色调。', unread:true },
  { id:'b', author:'Leo', summary:'评论', project:'Spring launch', time:'1 小时前',
    detail:'第二个镜头的节奏更合适，可以保留原来的转场。', unread:true },
  { id:'c', author:'Ana', summary:'通过评审', project:'Brand refresh', time:'2 小时前',
    detail:'第三版配色和傍晚摄影参考已确认。' },
];
const styles = `
.kw-piece .st-news{display:grid;gap:2px}
.kw-piece .st-news-row{border-bottom:1px solid var(--wp-line)}
.kw-piece .st-news-row:last-child{border-bottom:0}
.kw-piece button.st-event{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;align-items:center;gap:13px;padding:14px 8px;width:100%;text-align:left}
.kw-piece .st-event:hover {background:#ffffff0d}
.kw-piece .st-event-content {display:grid;gap:6px}
.kw-piece .st-event-content b{font-weight:625}
.kw-piece .st-event .st-state {font-size:11px;color:#b7dabf;margin-left:8px}
.kw-piece[data-compact=true] button.st-event{padding-block:7px}
.kw-piece .st-event-info {display:grid;gap:15px;justify-items:start;line-height:1.75}
@container piece (max-width:440px) {
  .kw-piece button.st-event{grid-template-columns:auto minmax(0,1fr) auto;gap:8px}
  .kw-piece .st-event time{grid-column:2}.kw-piece .st-event>svg {grid-area:1/3}
}
`;
export function StudioActivityFeed({ title = '协作动态', events = recent, unreadOnly = false,
  showTime = true, onReadChange, ...host }: StudioActivityFeedProps) {
  const [mode, setMode] = useSetting(unreadOnly ? '未读' : '全部');
  const [selected, setSelected] = useState('');
  const [states, setStates] = useState<Record<string,boolean>>({});
  const isUnread = (item: WorkspaceEvent) => states[item.id] ?? !!item.unread;
  const items = mode === '未读' ? events.filter(isUnread) : events;
  return <WorkSurface {...host} kind="studio-activity-feed" title={title} styles={styles} width={614}>
    <Heading title={title}><Tabs label="动态范围" choices={['全部','未读']} value={mode} onChange={setMode}/></Heading>
    {!items.length ? <Blank>{mode === '未读' ? '没有未读动态' : '暂无动态'}</Blank> : <div className="st-news">
      {items.map(item => {
        const open = item.id === selected, unread = isUnread(item);
        return <div key={item.id} className="st-news-row">
          <button type="button" className="st-event" aria-expanded={open}
            onClick={() => setSelected(open ? '' : item.id)}>
            <Avatar name={item.author} />
            <span className="st-event-content">
              <span><b>{item.author}</b> {item.summary}{unread && <span className="st-state">未读</span>}</span>
              <span className="wp-meta">{item.project}</span>
            </span>
            {showTime && <time className="wp-meta">{item.time}</time>}
            {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
          {open && <div className="wp-panel st-event-info">
            <p>{item.detail}</p>
            <button className="wp-action" type="button" onClick={() => {
              setStates(previous => ({ ...previous, [item.id]: !unread }));
              if (mode === '未读') setSelected('');
              onReadChange?.(item, unread);
            }}>{unread && <Check size={14} />}{unread ? '标记已读' : '标记未读'}</button>
          </div>}
        </div>;
      })}
    </div>}
  </WorkSurface>;
}
