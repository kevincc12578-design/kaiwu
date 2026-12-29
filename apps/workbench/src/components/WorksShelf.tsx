import { ArrowUpRight, Check, CheckSquare, FileCode2, FolderOpen, LayoutTemplate, RotateCcw, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ProjectSummaryDto } from '../lib/api-client.js';
import './works.css';

interface ShelfProps {
  projects: ProjectSummaryDto[];
  hidden: ReadonlySet<string>;
  onSave: (ids: string[], remove: boolean) => void;
  onOpen: (id: string) => void;
  onOpenParts: (entry: ProjectSummaryDto) => void;
  busy: boolean;
}
const isOriginal = (item: ProjectSummaryDto) => item.format === 'standalone-html';
const label = (item: ProjectSummaryDto) => isOriginal(item) ? 'HTML 原作'
  : item.format === 'eu3-assembly' ? 'EU 装配' : item.format === 'legacy-html' ? 'HTML 模板' : '工作台模板';

function Cover({ item }: { item: ProjectSummaryDto }) {
  const [failed, setFailed] = useState(false);
  if (failed || item.sortOrder == null || !/^[a-z0-9-]+$/.test(item.projectId)) {
    return <span className="kw-work-placeholder" aria-hidden="true"><LayoutTemplate size={38} /></span>;
  }
  return <img alt="" draggable="false" loading="lazy" src={`/works/${item.projectId}.jpg`} onError={() => setFailed(true)} />;
}

export function WorksShelf({ projects, hidden, onSave, onOpen, onOpenParts, busy }: ShelfProps) {
  const [filter, setFilter] = useState<'all' | 'html' | 'editable' | 'hidden'>('all');
  const [query, setQuery] = useState('');
  const shelf = useRef<HTMLElement>(null);
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const visible = projects.filter(item => !hidden.has(item.projectId));
  const originals = visible.filter(isOriginal);
  const rest = visible.filter(item => !isOriginal(item));
  const removed = projects.filter(item => hidden.has(item.projectId));
  const restoring = filter === 'hidden';
  const groups = [
    ['all', '全部', [...originals, ...rest]],
    ['html', 'HTML 原作', originals],
    ['editable', rest.some(p => p.format !== 'v36-dual') ? '工作台项目' : '工作台模板', rest],
    ['hidden', '已移出', removed],
  ] as const;
  const term = query.trim().toLocaleLowerCase();
  const entries = groups.find(([id]) => id === filter)![2];
  const matches = entries.filter(item =>
    [item.title, item.aliases, item.projectId, item.group, label(item)].some(s => s?.toLocaleLowerCase().includes(term)));
  const selected = (restoring ? removed : visible).filter(item => picked?.has(item.projectId)).map(item => item.projectId);
  const cancel = () => { setPicked(null); setError(''); };
  useEffect(() => {
    if (!picked) return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') cancel(); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [picked]);
  function save() {
    if (!selected.length) return;
    // Surface either the confirmation or the recoverable error even after a long scroll.
    shelf.current?.scrollTo({ top: 0 });
    try {
      onSave(selected, !restoring);
      setNote(restoring ? `已重新加入 ${selected.length} 项` : `已移出 ${selected.length} 项，可在「已移出」里重新加入。`);
      cancel();
    } catch {
      setError('当前浏览器无法保存。请允许本机存储后重试。');
    }
  }
  function choose(id: string) {
    if (!picked && !restoring) { onOpen(id); return; }
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
    setNote('');
  }
  return (
    <section ref={shelf} className="kw-works kw-scroll" aria-label="整页作品库" aria-busy={busy}>
      <div className="kw-works-inner">
        <header className="kw-works-head" data-managing={Boolean(picked)}>
          <h1>整页作品</h1>
          <label className="kw-works-search">
            <Search size={16} aria-hidden="true" />
            <input className="kw-input" type="search" placeholder="搜索作品、风格或编号" aria-label="搜索整页作品"
              value={query} onChange={event => { setQuery(event.target.value); setNote(''); }} />
          </label>
          {picked ? <>
            <button type="button" className="kw-btn" onClick={cancel}>取消</button>
            <button type="button" className="kw-btn kw-btn-primary" disabled={!selected.length || busy} onClick={save}>
              {restoring ? <RotateCcw size={15} /> : <Check size={15} />}
              {restoring ? '重新加入并保存' : '移出所选并保存'}{selected.length > 0 && ` (${selected.length})`}
            </button>
          </> :
            <button className="kw-btn" type="button" disabled={!entries.length || busy}
              onClick={() => { setPicked(new Set()); setNote(''); }}>
              {restoring ? <RotateCcw size={15} /> : <CheckSquare size={15} />}
              {restoring ? '重新加入' : '整理'}
            </button>}
        </header>
        <nav className="kw-works-filters" aria-label="作品分类">
          {groups.map(([id, name, rows]) => (
            <button type="button" key={id} aria-pressed={filter === id}
              disabled={Boolean(selected.length) && (restoring !== (id === 'hidden'))}
              onClick={() => { if (restoring !== (id === 'hidden')) cancel(); setFilter(id); setNote(''); }}>
              {name}<span>{rows.length}</span>
            </button>
          ))}
        </nav>
        {picked && <p className="kw-works-note" role="status">
          {restoring ? '选择要重新加入的作品。' : '选择要移出的作品。'}只更新当前浏览器的清单，保留原件。
        </p>}
        {note && <div className="kw-works-note" role="status">{note}
          <button type="button" aria-label="关闭提示" onClick={() => setNote('')}><X size={14} /></button>
        </div>}
        {error && <div className="kw-works-note" role="alert">{error}</div>}
        <div className="kw-works-grid">
          {matches.map(item => {
            const isPicked = picked?.has(item.projectId) ?? false;
            const Icon = isOriginal(item) ? FileCode2 : LayoutTemplate;
            return <div className="kw-work-item" key={item.projectId}>
              <button className="kw-work-card" type="button" disabled={busy}
                aria-pressed={picked || restoring ? isPicked : undefined} data-project={item.projectId}
                aria-label={`${picked || restoring ? '选择' : '打开'}${item.title}`}
                onClick={() => choose(item.projectId)}>
                <span className="kw-work-cover">
                  <Cover item={item} />
                  {(picked || restoring) && <span className="kw-work-check">{isPicked && <Check size={17} />}</span>}
                </span>
                <span className="kw-work-caption">
                  <strong>{item.title}</strong>
                  <span className="kw-work-type"><Icon size={14} aria-hidden="true" />{label(item)}</span>
                  {!picked && !restoring && <ArrowUpRight size={17} aria-hidden="true" />}
                </span>
              </button>
              {!picked && !restoring && item.componentIds?.length ? (
                <button type="button" className="kw-work-parts" disabled={busy}
                  title={`查看「${item.title}」的组件`} aria-label={`查看${item.title}的 ${item.componentIds.length} 个组件`}
                  onClick={() => onOpenParts(item)}>
                  <LayoutTemplate size={14} aria-hidden="true" />{item.componentIds.length} 个组件
                </button>
              ) : null}
            </div>;
          })}
        </div>
        {!matches.length && <div className="kw-works-empty" role="status">
          <FolderOpen size={30} strokeWidth={1.5} />
          <span>{busy ? '正在读取作品…' : term ? '没有匹配的作品' : restoring ? '还没有移出的作品' : '此分类暂无作品'}</span>
          {term && <button type="button" className="kw-btn" onClick={() => setQuery('')}>清除搜索</button>}
        </div>}
      </div>
    </section>
  );
}
