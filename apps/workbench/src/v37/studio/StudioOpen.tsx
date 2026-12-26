import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { WorkbenchApiClient } from '../../lib/api-client.js';
import { useOptionalShellHost } from '../../lib/pending-changeset.js';
import { ProviderPanel } from '../providers/ProviderPanel.js';
import { Editor, type EditorTab } from './authoring/Editor.js';
import { Approval, Intake } from './authoring/Forms.js';
import { PosterDelivery } from './authoring/PosterDelivery.js';
import { explain, load, save, type Input, type Review } from './authoring/poster.js';
import { BatchWorkspace } from './batch/BatchWorkspace.js';
import { StandardStudio } from './standard/index.js';
import './studio-open.css';

type Props = { api: WorkbenchApiClient; initialId: string; close(): void };
type StandaloneTab = 'editor' | 'providers' | 'batches';

export function StudioOpen({ api, initialId, close }: Props) {
  const shellHost = useOptionalShellHost();
  const containerRef = useRef<HTMLElement>(null);
  const [standard, setStandard] = useState(false);
  const [id, setId] = useState(initialId);
  const [current, setCurrent] = useState<Awaited<ReturnType<typeof load>>>();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<Review>();
  const [generation, setGeneration] = useState(0);
  const [editorTab, setEditorTab] = useState<EditorTab>('content');
  const [standaloneTab, setStandaloneTab] = useState<StandaloneTab>('editor');
  const [expandedBoards, setExpandedBoards] = useState<Record<string, boolean>>({});
  const [inlineLeaveConfirm, setInlineLeaveConfirm] = useState<null | (() => void)>(null);
  const dirty = useRef(false);
  const locked = useRef(false);
  const { doc, view } = current ?? {};
  const lockedLayerIds = useMemo(
    () => (doc ? doc.project.layers.filter((l) => l.locked).map((l) => l.id) : undefined),
    [doc],
  );

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current || locked.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, []);

  // 将当前已打开的创作工程同步至单壳治理上下文，供 govern 镜头与 TopBar 联动
  useEffect(() => {
    if (!shellHost || !doc) return;
    shellHost.setActiveGraphicContext({
      projectId: doc.project.identity.projectId,
      baseRev: doc.project.identity.revision,
    });
  }, [shellHost, doc?.project.identity.projectId, doc?.project.identity.revision]);

  const confirmLeave = useCallback(
    async (action: () => void) => {
      if (locked.current) return;
      if (!dirty.current) {
        action();
        return;
      }
      if (shellHost) {
        const confirmed = await shellHost.requestApproval({
          kind: 'commit',
          requireCode: false,
          title: '放弃未保存的修改？',
          projectId: doc?.project.identity.projectId || id.trim() || undefined,
          baseRev: doc?.project.identity.revision,
          summary: '当前创作工程存在未提交的本地草稿变更。确认离开后，未提交草稿将被清空。',
          confirmLabel: '放弃并离开',
          cancelLabel: '继续编辑',
        });
        if (confirmed) {
          dirty.current = false;
          shellHost.pendingChangeset.clear();
          action();
        }
        return;
      }
      // 孤立单测模式（无 ShellHostContext）：使用页面内联确认条，严禁调用 window.confirm
      setInlineLeaveConfirm(() => action);
    },
    [shellHost, doc?.project.identity.projectId, doc?.project.identity.revision, id],
  );

  const reset = useCallback(() => {
    dirty.current = false;
    setCurrent(undefined);
    setCreating(false);
    setError('');
    setEditorTab('content');
    setStandaloneTab('editor');
    setInlineLeaveConfirm(null);
    setGeneration((n) => n + 1);
  }, []);

  const exit = useCallback(() => {
    void confirmLeave(() => close());
  }, [confirmLeave, close]);

  // Escape 安全退回主工作台（不干扰已打开的唯一 BoundaryApprovalSheet 与 StandardStudio）
  useEffect(() => {
    if (standard) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (document.querySelector('dialog[open]')) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      event.preventDefault();
      exit();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [standard, exit]);

  async function transact(input?: Input) {
    if (locked.current) throw Error('正在写入，请稍候。');
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      const next = input
        ? await save(api, id.trim(), input, (r) =>
            setReview({
              ...r,
              answer: (code) => {
                setReview(undefined);
                r.answer(code);
              },
            }),
          )
        : await load(api, id.trim());
      if (input?.type !== 'scene') setGeneration((n) => n + 1);
      setCurrent(next);
      setCreating(false);
      dirty.current = false;
      setInlineLeaveConfirm(null);
      return next;
    } catch (e) {
      setError(explain(e));
      throw Error(explain(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  const run = (input?: Input) => {
    if (input?.type === 'create' && !/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id.trim())) {
      setError('请先填写有效的工程编号。');
      containerRef.current?.querySelector<HTMLInputElement>('input')?.focus();
      return;
    }
    void transact(input).catch(() => {
      /* shown in region */
    });
  };

  // 标准图形工程作为平级单壳子视图展开（彻底消除第 2 层 <dialog> 套娃）
  if (standard) {
    return (
      <StandardStudio
        api={api}
        initialId={id.trim()}
        close={() => setStandard(false)}
      />
    );
  }

  return (
    <section
      ref={containerRef}
      role="region"
      aria-labelledby="kw-studio-heading"
      data-lens-panel="graphic"
      className={'kw-studio-open' + (view ? ' poster-open' : '')}
    >
      <header>
        {view && <span className="studio-brand">开物 v3.7</span>}
        <h2 id="kw-studio-heading">创作工程</h2>
        {view && (
          <strong>
            {view.projectId}　修订 {view.baseRev} ·{' '}
            {doc?.project.unresolved.length ? '内容待确认' : '内容已确认'}
          </strong>
        )}
        {doc && shellHost && (
          <button
            type="button"
            disabled={busy}
            className="kw-btn"
            onClick={() => shellHost.openGovernance('providers')}
          >
            治理中心（外发/批次/错题）
          </button>
        )}
        {doc && !shellHost && (
          <div className="kw-standalone-tabs" role="tablist" aria-label="治理中心切换">
            <button
              type="button"
              role="tab"
              aria-selected={standaloneTab === 'editor'}
              className="kw-btn"
              onClick={() => setStandaloneTab('editor')}
            >
              创作画布
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={standaloneTab === 'providers'}
              className="kw-btn"
              onClick={() => setStandaloneTab('providers')}
            >
              外发与素材
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={standaloneTab === 'batches'}
              className="kw-btn"
              onClick={() => setStandaloneTab('batches')}
            >
              品牌与批次
            </button>
          </div>
        )}
        {(view || creating) && (
          <button
            type="button"
            disabled={busy}
            className="kw-btn"
            onClick={() => void confirmLeave(reset)}
          >
            切换工程
          </button>
        )}
        {view && (
          <button
            type="button"
            disabled={busy}
            className="kw-btn"
            onClick={() => void confirmLeave(() => run())}
          >
            重新读取
          </button>
        )}
        <button disabled={busy} type="button" className="kw-btn" onClick={exit}>
          返回工作台
        </button>
      </header>

      {inlineLeaveConfirm && (
        <div role="alert" className="kw-inline-confirm">
          <span>当前存在未保存的本地草稿修改，确认放弃并继续？</span>
          <button
            type="button"
            className="kw-btn kw-btn-primary"
            onClick={() => {
              const fn = inlineLeaveConfirm;
              setInlineLeaveConfirm(null);
              dirty.current = false;
              fn();
            }}
          >
            放弃未保存修改
          </button>
          <button
            type="button"
            className="kw-btn"
            onClick={() => setInlineLeaveConfirm(null)}
          >
            继续编辑
          </button>
        </div>
      )}

      {!view && (
        <div className="kw-studio-entry">
          <p>
            本机工程编号使用 2–64 位小写字母、数字、下划线或短横线，以字母或数字开头。
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!creating) run();
            }}
          >
            <label>
              工程编号
              <input
                value={id}
                required
                disabled={busy}
                onChange={(e) => {
                  setId(e.target.value);
                  setCurrent(undefined);
                  setError('');
                }}
              />
            </label>
            {!creating && (
              <>
                <button type="submit" className="kw-btn kw-btn-primary" disabled={busy || !id.trim()}>
                  读取快照
                </button>
                <button
                  type="button"
                  className="kw-btn"
                  disabled={busy}
                  onClick={() => {
                    setError('');
                    setCurrent(undefined);
                    setCreating(true);
                  }}
                >
                  新建工程
                </button>
                <button
                  type="button"
                  className="kw-btn"
                  disabled={busy}
                  onClick={() => setStandard(true)}
                >
                  标准图形工程
                </button>
              </>
            )}
          </form>
          {!creating && !doc && (
            <PosterDelivery
              api={api}
              disabled={busy}
              onOpen={(next) => {
                if (locked.current || dirty.current) return;
                setId(next.view.projectId);
                setCurrent(next);
                setError('');
                setEditorTab('content');
                setGeneration((n) => n + 1);
              }}
            />
          )}
        </div>
      )}

      {error && <p role="alert">{error}</p>}
      {busy && !review && <p role="status">正在核对工程修订…</p>}
      {creating && (
        <Intake
          start={run}
          busy={busy}
          dirty={() => {
            dirty.current = true;
          }}
        />
      )}
      {review && <Approval review={review} preservedLockedIds={lockedLayerIds} />}

      {doc && (
        <div className={view ? 'poster-workspace' : 'kw-studio-readonly-wrap'}>
          {view && (shellHost || standaloneTab === 'editor') && (
            <Editor
              key={generation}
              api={api}
              poster={{ doc, view }}
              busy={busy}
              activeTab={editorTab}
              onTabChange={setEditorTab}
              dirty={(v) => {
                dirty.current = v;
              }}
              save={async (input) => {
                const next = await transact(input);
                if (!next.view) throw Error('工程已切换');
                return { doc: next.doc, view: next.view };
              }}
            />
          )}
          {!shellHost && standaloneTab === 'providers' && !busy && (
            <div className="kw-studio-govern-inline">
              <ProviderPanel
                api={api}
                projectId={doc.project.identity.projectId}
                baseRev={doc.project.identity.revision}
              />
            </div>
          )}
          {!shellHost && standaloneTab === 'batches' && (
            <div className="kw-studio-govern-inline">
              <BatchWorkspace
                api={api}
                projectId={doc.project.identity.projectId}
                baseRev={doc.project.identity.revision}
              />
            </div>
          )}
        </div>
      )}

      {doc && !view && (
        <article className="kw-studio-readonly">
          <p role="status">
            只读 · 修订 {doc.project.identity.revision} · {doc.project.boards.length} 块画板 ·{' '}
            {doc.project.layers.length} 个图层
          </p>
          {doc.project.unresolved.length > 0 && (
            <p>待确认字段　{doc.project.unresolved.join('、')}</p>
          )}
          <div className="kw-board-list">
            {doc.project.boards.map((board) => {
              const isOpen = Boolean(expandedBoards[board.id]);
              return (
                <section key={board.id} className="kw-fold-card">
                  <button
                    type="button"
                    className="kw-fold-toggle"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setExpandedBoards((prev) => ({ ...prev, [board.id]: !prev[board.id] }))
                    }
                  >
                    {board.id} · {board.width} × {board.height} {board.unit} · {board.layerIds.length} 层
                  </button>
                  {isOpen && (
                    <ul>
                      {doc.project.layers
                        .filter((layer) => layer.boardId === board.id)
                        .map((layer) => (
                          <li key={layer.id} data-eu-id={layer.euId}>
                            {layer.id} · {layer.kind}
                            {layer.locked && ' · 已锁定'}
                            {!layer.visible && ' · 隐藏'}
                          </li>
                        ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </article>
      )}
    </section>
  );
}
