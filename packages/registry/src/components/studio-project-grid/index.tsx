import React, { useState } from 'react';
import { LayoutGrid, List, Search } from 'lucide-react';
import { Blank, Heading, Track, WorkSurface, clamp, useSetting, type WorkProps } from '../../shared/WorkSurface.js';
import { covers } from './media.js';

export interface StudioProject {
  id: string; title: string; category: string; progress?: number;
  /** A local inline WebP, JPEG or PNG. Network images are deliberately not loaded. */
  cover?: string;
}
export interface StudioProjectGridProps extends WorkProps {
  projects?: readonly StudioProject[];
  view?: string;
  showProgress?: boolean;
  columns?: number | string;
  onProjectChange?: (project: StudioProject) => void;
}
const demo: StudioProject[] = [
  { id:'halden', title:'Halden Dental', category:'网站', progress:84, cover:covers[0] },
  { id:'spring', title:'Spring launch', category:'动效', progress:68, cover:covers[1] },
  { id:'brand', title:'Brand refresh', category:'品牌', progress:92, cover:covers[2] },
  { id:'lowtide', title:'Lowtide', category:'专辑封面', progress:54, cover:covers[3] },
];
const styles = `
.kw-piece .st-grid-find{position:relative;display:block}
.kw-piece .st-grid-find svg{position:absolute;left:12px;top:50%;transform:translateY(-50%);opacity:.72}
.kw-piece .st-grid-find input[type=search]{padding-left:36px;background:#ffffff0e}
.kw-piece .st-projects {display:grid;gap:12px}
.kw-piece .st-project {display:grid;align-content:start;gap:10px;min-width:0;padding:8px;text-align:left;border:1px solid transparent}
.kw-piece .st-project[aria-pressed=true]{background:#ffffff16;border-color:#ffffffa1}
.kw-piece .st-cover{display:block;width:100%;aspect-ratio:1.8;background:linear-gradient(130deg,#748382,#253740);border-radius:7px;overflow:hidden}
.kw-piece .st-cover img{display:block;width:100%;height:100%;object-fit:cover}
.kw-piece .st-project-text{display:grid;align-content:center;gap:5px}
.kw-piece .st-projects[data-view="列表"] .st-project{grid-template-columns:88px 1fr;align-items:center}
.kw-piece .st-project-text b{font-size:14px;font-weight:580}
.kw-piece .st-project:hover .st-cover img{transform:scale(1.035)}
.kw-piece[data-reduced=true] .st-project:hover .st-cover img{transform:none}
.kw-piece .st-show {min-width:34px;padding:7px;display:grid;place-items:center}
.kw-piece .st-show[aria-pressed=true]{background:#f0f1f3;color:#171a1e}
@container piece (max-width:412px){.kw-piece .st-projects{gap:7px}.kw-piece .st-project{padding:6px;gap:6px}.kw-piece .st-project-text b{font-size:13px}}
`;
export function StudioProjectGrid({ projects = demo, title = '项目', view = '网格', showProgress = true,
  columns = '2', onProjectChange, ...host }: StudioProjectGridProps) {
  const [layout, setLayout] = useSetting(view);
  const [query, setQuery] = useState('');
  const [choice, setChoice] = useState('');
  const list = projects.filter(p => (p.title + ' ' + p.category).toLowerCase().includes(query.trim().toLowerCase()));
  const count = Number(columns) === 3 ? 3 : 2;
  return <WorkSurface {...host} kind="studio-project-grid" title={title} width={690} styles={styles}>
    <Heading title={title}>
      <div role="group" aria-label="项目视图" className="wp-inline">
        {['网格','列表'].map((option,i) => <button className="st-show" key={option} type="button" title={option}
          aria-label={option} aria-pressed={option === layout} onClick={() => setLayout(option)}>
          {i === 0 ? <LayoutGrid size={17} /> : <List size={17} />}</button>)}
      </div>
    </Heading>
    <label className="st-grid-find"><Search size={15} aria-hidden="true" />
      <input type="search" value={query} onChange={e => setQuery(e.currentTarget.value)}
        aria-label="查找项目" placeholder="搜索项目或类型" /></label>
    {!list.length && <Blank>{projects.length ? '没有匹配的项目' : '暂无项目'}
      {query && <button className="wp-action" type="button" onClick={() => setQuery('')}>清除搜索</button>}</Blank>}
    <div className="st-projects" data-view={layout} style={{ gridTemplateColumns: layout === '列表' ? 'minmax(0,1fr)' :
      'repeat(auto-fill,minmax(min(100%,max(130px,calc((100% + 12px) / ' + count + ' - 12px))),1fr))' }}>
      {list.map(p => <button className="st-project wp-motion wp-rise" type="button" key={p.id}
        aria-pressed={p.id === choice} onClick={() => { setChoice(p.id); onProjectChange?.(p); }}>
        <span className="st-cover">{p.cover && /^data:image\/(webp|png|jpeg);base64,/i.test(p.cover) &&
          <img alt="" className="wp-motion" src={p.cover} />}</span>
        <span className="st-project-text">
          <span className="wp-row"><b>{p.title}</b>
            {showProgress && p.progress != null && <span className="wp-meta">{clamp(p.progress,0,100)}%</span>}
          </span>
          <span className="wp-meta">{p.category}</span>
          {showProgress && p.progress != null && <Track height={3} value={p.progress / 100} />}
        </span>
      </button>)}
    </div>
  </WorkSurface>;
}
