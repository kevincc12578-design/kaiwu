import { projectGraphicToEu3 } from '@kaiwu/core-contracts';
import { edit, scene, type Edit, type GraphicProject, type Layer } from '@kaiwu/graphic-engine';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TraitCardStack } from '../../../components/TraitCardStack.js';
import type { WorkbenchApiClient } from '../../../lib/api-client.js';
import {
  useOptionalShellHost,
  usePendingChangeset,
} from '../../../lib/pending-changeset.js';
import { incidentList } from '../../knowledge/client.js';
import { Rehearsal } from '../../motion/rehearsal/index.js';
import { GraphicStudio, type SceneChange } from '../GraphicStudio.js';
import { VerificationPanel } from '../verification/index.js';
import { PosterDelivery } from './PosterDelivery.js';
import { PosterReview } from './PosterReview.js';
import type { Input, Poster } from './poster.js';

export type EditorTab = 'content' | 'notebook' | 'verify' | 'delivery';

type Props = {
  api: WorkbenchApiClient;
  poster: Poster;
  busy: boolean;
  save: (input: Input) => Promise<Poster>;
  dirty: (changed: boolean) => void;
  activeTab?: EditorTab;
  onTabChange?: (tab: EditorTab) => void;
};

type PosterValues = { title: string; date: string; color: string };
type PendingMove = { boardId: string; ids: string[]; dx: number; dy: number };
type DraftSnapshot = {
  coalesceKey: string;
  values: PosterValues;
  confirm: string[];
  pendingMove: PendingMove | null;
};

const SIZES: Record<string, [number, number]> = {
  accent: [170, 12],
  'event.title': [546, 92],
  'event.date': [546, 64],
  'product.hero': [374, 470],
  'brand.mark': [540, 40],
  'event.booth': [540, 45],
};

export function Editor({
  api,
  poster: { doc, view },
  save,
  busy,
  dirty,
  activeTab: controlledTab,
  onTabChange,
}: Props) {
  const shellHost = useOptionalShellHost();
  const localChangeset = usePendingChangeset(`r${view.baseRev}`);
  const changeset = shellHost?.pendingChangeset ?? localChangeset;

  const { baseRev, mark, booth } = view;
  const [internalTab, setInternalTab] = useState<EditorTab>('content');
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = useCallback(
    (next: EditorTab) => {
      if (onTabChange) onTabChange(next);
      else setInternalTab(next);
    },
    [onTabChange],
  );
  const [values, setValues] = useState<PosterValues>({
    title: view.title,
    date: view.date,
    color: view.color,
  });
  const [confirm, setConfirm] = useState<string[]>([]);
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);
  const [undoStack, setUndoStack] = useState<DraftSnapshot[]>([]);
  const [focus, setFocus] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [counts, setCounts] = useState<{ total: number; pending: number }>();
  const [draftNotice, setDraftNotice] = useState('');

  const valuesRef = useRef(values);
  valuesRef.current = values;
  const confirmRef = useRef(confirm);
  confirmRef.current = confirm;
  const pendingMoveRef = useRef(pendingMove);
  pendingMoveRef.current = pendingMove;

  const textOrColorChanged =
    values.title !== view.title ||
    values.date !== view.date ||
    values.color !== view.color ||
    confirm.length > 0;
  const hasMoveDraft =
    pendingMove !== null && (pendingMove.dx !== 0 || pendingMove.dy !== 0);
  const changed = textOrColorChanged || hasMoveDraft;

  useEffect(() => {
    dirty(changed);
  }, [changed, dirty]);

  // 修订切换或卸载时重置草稿基线
  useEffect(() => {
    changeset.clear(`r${baseRev}`);
    setUndoStack([]);
    setPendingMove(null);
    setDraftNotice('');
  }, [view.projectId, baseRev, changeset.clear]);

  const bounds = useCallback((l: Layer) => {
    const size = SIZES[l.id];
    return size && { x: 0, y: 0, width: size[0], height: size[1] };
  }, []);

  // 根据本地未提交位移草稿实时预览画布（0 弹窗）
  const effectiveDoc = useMemo<GraphicProject>(() => {
    if (!pendingMove || (pendingMove.dx === 0 && pendingMove.dy === 0)) return doc;
    try {
      const op: Edit = {
        type: 'move',
        ids: pendingMove.ids,
        dx: pendingMove.dx,
        dy: pendingMove.dy,
      };
      return edit(scene(doc, pendingMove.boardId, bounds), op);
    } catch {
      return doc;
    }
  }, [doc, pendingMove, bounds]);

  const eu3Projection = useMemo(() => projectGraphicToEu3(effectiveDoc), [effectiveDoc]);

  const selectedEuId = useMemo(() => {
    const first = selectedIds[0];
    if (!first) return eu3Projection.rootEid;
    const layer = effectiveDoc.project.layers.find((l) => l.id === first);
    return layer?.euId ?? eu3Projection.rootEid;
  }, [selectedIds, effectiveDoc.project.layers, eu3Projection.rootEid]);

  const image = useMemo(() => {
    const s = view.pngHex;
    let bytes = '';
    for (let i = 0; i < s.length; i += 2) {
      bytes += String.fromCharCode(parseInt(s.slice(i, i + 2), 16));
    }
    return 'data:image/png;base64,' + btoa(bytes);
  }, [view.pngHex]);

  const labels: Record<string, string> = {
    'event.title': values.title,
    'event.date': values.date,
    'brand.mark': mark,
    'event.booth': booth,
  };

  // 轻量预取错题计数（无需强制滚动或打开错题本 Tab）
  useEffect(() => {
    let active = true;
    incidentList({ projectId: view.projectId, baseRev }, 'event')
      .then((list) => {
        if (active) {
          setCounts({
            total: list.length,
            pending: list.filter((i) => i.state !== 'CLOSED').length,
          });
        }
      })
      .catch(() => {
        // 计数查询失败时不阻断主编辑流
      });
    return () => {
      active = false;
    };
  }, [view.projectId, baseRev]);

  const commit = useCallback(
    (input: Input) => {
      void save(input).catch(() => {
        /* shared error banner */
      });
    },
    [save],
  );

  // 同步当前创作工程与错题本节点至全局治理中心 (govern 镜头)
  const notebookNode = useMemo(
    () => (
      <PosterReview
        onCounts={setCounts}
        api={api}
        poster={{ doc, view }}
        focus={setFocus}
        disabled={busy || changed || !!view.pending.length}
        commit={commit}
      />
    ),
    [api, doc, view, busy, changed, commit],
  );

  useEffect(() => {
    if (!shellHost) return;
    shellHost.setActiveGraphicContext({
      projectId: view.projectId,
      baseRev,
      incidentCount: counts?.pending ?? 0,
      notebookNode,
    });
  }, [shellHost, view.projectId, baseRev, counts?.pending, notebookNode]);

  // 推入一步本地草稿并同步入队 PendingChangeset（支持同字段 coalesce 与单步撤销）
  const recordDraftStep = useCallback(
    (
      coalesceKey: string,
      targetId: string,
      targetLabel: string,
      field: string,
      summary: string,
      before: unknown,
      after: unknown,
      prevSnapshot: Omit<DraftSnapshot, 'coalesceKey'>,
    ) => {
      setUndoStack((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.coalesceKey === coalesceKey) {
          return prev;
        }
        return [...prev, { coalesceKey, ...prevSnapshot }];
      });
      changeset.enqueue({
        source: 'graphic',
        targetId,
        targetLabel,
        field,
        summary,
        before,
        after,
        coalesceKey,
      });
      setDraftNotice('');
    },
    [changeset],
  );

  const handleUndoDraft = useCallback(() => {
    const popped = undoStack[undoStack.length - 1];
    if (!popped) return;
    setUndoStack((prev) => prev.slice(0, -1));
    setValues(popped.values);
    setConfirm(popped.confirm);
    setPendingMove(popped.pendingMove);
    changeset.undo();
    setDraftNotice('已撤销最近一步本地草稿。');
  }, [undoStack, changeset]);

  const handleDiscardAllDrafts = useCallback(() => {
    setValues({ title: view.title, date: view.date, color: view.color });
    setConfirm([]);
    setPendingMove(null);
    setUndoStack([]);
    changeset.clear(`r${baseRev}`);
    dirty(false);
    setDraftNotice('');
  }, [view.title, view.date, view.color, baseRev, changeset, dirty]);

  // 统一的边界原子提交入口（点「审阅并保存」或画布顶条「审阅并提交」均走此路径，拉起唯一 BoundaryApprovalSheet）
  const handleReviewAndCommit = useCallback(async () => {
    if (busy || view.pending.length > 0) return;
    const curValues = valuesRef.current;
    const curConfirm = confirmRef.current;
    const curMove = pendingMoveRef.current;
    const hasEdit =
      curValues.title !== view.title ||
      curValues.date !== view.date ||
      curValues.color !== view.color ||
      curConfirm.length > 0;
    const hasMove = curMove !== null && (curMove.dx !== 0 || curMove.dy !== 0);
    if (!hasEdit && !hasMove) return;

    try {
      let latestPoster: Poster = { doc, view };
      if (hasEdit) {
        latestPoster = await save({
          type: 'edit',
          baseRev: latestPoster.view.baseRev,
          change: { type: 'revise', ...curValues, confirm: curConfirm },
        });
      }
      if (hasMove && curMove) {
        const op: Edit = {
          type: 'move',
          ids: curMove.ids,
          dx: curMove.dx,
          dy: curMove.dy,
        };
        const candidate = edit(scene(latestPoster.doc, curMove.boardId, bounds), op);
        latestPoster = await save({
          type: 'scene',
          baseRev: latestPoster.view.baseRev,
          sceneChange: {
            base: latestPoster.doc,
            candidate,
            boardId: curMove.boardId,
            operation: op,
          },
        });
      }
      setPendingMove(null);
      setUndoStack([]);
      changeset.clear(`r${latestPoster.view.baseRev}`);
    } catch {
      /* 错误由 StudioOpen 共享告警条呈现，草稿保持不丢 */
    }
  }, [busy, view, doc, save, bounds, changeset]);

  // 注册单壳画布提交回调（允许外部顶条/快捷键触发）
  useEffect(() => {
    if (!shellHost) return;
    shellHost.registerCommitHandler('graphic', handleReviewAndCommit);
    return () => shellHost.registerCommitHandler('graphic', null);
  }, [shellHost, handleReviewAndCommit]);

  const handleCanvasDraftChange = useCallback(
    (sceneChange: SceneChange): boolean => {
      if (sceneChange.operation.type !== 'move') return false;
      const moveOp = sceneChange.operation;
      // 非装饰条图层位移不静默前端拦截，返回 false 透传给 onCommit 走后端真实 LOCKED_TARGET 裁决
      if (moveOp.ids.some((id) => id !== 'accent')) {
        return false;
      }
      const prevMove = pendingMoveRef.current;
      const nextMove: PendingMove = {
        boardId: sceneChange.boardId,
        ids: moveOp.ids,
        dx: (prevMove?.dx ?? 0) + moveOp.dx,
        dy: (prevMove?.dy ?? 0) + moveOp.dy,
      };
      recordDraftStep(
        `graphic:move:${moveOp.ids.join(',')}`,
        moveOp.ids.join(','),
        '装饰条位置',
        'geometry.matrix',
        `平移 Δ(${Math.round(nextMove.dx)}, ${Math.round(nextMove.dy)})`,
        prevMove ? `Δ(${Math.round(prevMove.dx)}, ${Math.round(prevMove.dy)})` : '原始坐标',
        `Δ(${Math.round(nextMove.dx)}, ${Math.round(nextMove.dy)})`,
        {
          values: valuesRef.current,
          confirm: confirmRef.current,
          pendingMove: prevMove,
        },
      );
      setPendingMove(nextMove);
      return true;
    },
    [recordDraftStep],
  );

  const notes = (['title', 'date'] as const).map((field) => {
    const key = 'event.' + field;
    const label = field === 'title' ? '标题' : '日期';
    const source = doc.project.findings.find((f) => f.id === 'note.' + key);
    const pending = doc.project.unresolved.includes(key) || values[field] !== view[field];
    return (
      <section key={key}>
        <strong>人工意见 · {label}</strong>
        <p>{source?.value}</p>
        <button
          type="button"
          title={source?.sourceIds[0]}
          onClick={() => setFocus(focus === key ? '' : key)}
        >
          {focus === key ? '取消高亮' : '定位' + label} · {key}
        </button>
        <label>
          {label}
          <input
            required
            maxLength={20}
            value={values[field]}
            onChange={(e) => {
              const nextVal = e.target.value;
              const prevSnapshot = {
                values: valuesRef.current,
                confirm: confirmRef.current,
                pendingMove: pendingMoveRef.current,
              };
              const nextValues = { ...valuesRef.current, [field]: nextVal };
              const nextConfirm = confirmRef.current.filter((k) => k !== key);
              setValues(nextValues);
              setConfirm(nextConfirm);
              recordDraftStep(
                `graphic:${field}`,
                key,
                label,
                field,
                `${label} → ${nextVal}`,
                prevSnapshot.values[field],
                nextVal,
                prevSnapshot,
              );
            }}
          />
        </label>
        {pending ? (
          <label>
            <input
              type="checkbox"
              checked={confirm.includes(key)}
              onChange={(e) => {
                const checked = e.target.checked;
                const prevSnapshot = {
                  values: valuesRef.current,
                  confirm: confirmRef.current,
                  pendingMove: pendingMoveRef.current,
                };
                const nextConfirm = checked
                  ? [...confirmRef.current, key]
                  : confirmRef.current.filter((k) => k !== key);
                setConfirm(nextConfirm);
                recordDraftStep(
                  `graphic:confirm:${key}`,
                  key,
                  `确认${label}`,
                  'confirm',
                  checked ? `勾选确认${label}` : `取消确认${label}`,
                  !checked,
                  checked,
                  prevSnapshot,
                );
              }}
            />
            确认{label}内容
          </label>
        ) : (
          <span>已人工确认</span>
        )}
      </section>
    );
  });

  const titleX = effectiveDoc.project.layers.find((l) => l.id === 'event.title')?.matrix[4];
  const pendingCount = changeset.count;

  const stageHeaderExtra = (
    <div className="kw-draft-bar" aria-label="草稿变更与护栏条">
      {pendingCount > 0 && (
        <>
          <span className="kw-draft-pill" data-testid="kw-pending-changeset-count">
            待提交变更 ({pendingCount} 项)
          </span>
          <button
            type="button"
            disabled={busy || undoStack.length === 0}
            onClick={handleUndoDraft}
          >
            撤销
          </button>
          <button
            type="button"
            className="poster-primary"
            disabled={busy || !!view.pending.length}
            onClick={() => void handleReviewAndCommit()}
          >
            审阅并提交
          </button>
        </>
      )}
      {!!counts?.pending && (
        <button
          type="button"
          className="kw-incident-pill"
          onClick={() => setActiveTab('notebook')}
          title="点击查看本工程关联错题，或前往治理中心"
        >
          {counts.pending} 条相关错题
        </button>
      )}
    </div>
  );

  // 分段 Tab 导航（彻底废弃正则 /kb|notebook/i 强制滚动）
  const banner = (
    <nav className="poster-nav" role="tablist" aria-label="检查器导航">
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'content'}
        onClick={() => setActiveTab('content')}
      >
        内容
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'notebook'}
        onClick={() => setActiveTab('notebook')}
      >
        错题本{counts?.pending ? ` (${counts.pending})` : ''}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'verify'}
        onClick={() => setActiveTab('verify')}
      >
        核验
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'delivery'}
        onClick={() => setActiveTab('delivery')}
      >
        交付
      </button>
      {!!counts?.total && (
        <button
          type="button"
          className="poster-count"
          onClick={() =>
            shellHost ? shellHost.openGovernance('notebook') : setActiveTab('notebook')
          }
        >
          错题本 · {counts.pending} 条待复核{shellHost ? ' · 前往治理中心' : ''}
        </button>
      )}
    </nav>
  );

  const inspector = (
    <>
      {activeTab === 'content' && (
        <>
          <TraitCardStack
            projection={eu3Projection}
            selectedEid={selectedEuId}
            compact
            maxExpanded={2}
          />
          <fieldset id="poster-content" className="poster-edit" disabled={busy}>
            <legend>内容与来源</legend>
            {draftNotice && (
              <div role="status" className="kw-draft-notice">
                {draftNotice}
              </div>
            )}
            {view.pending.length > 0 && (
              <div role="alert">
                检测到未完成的核准。请先重新读取，确认没有其他窗口正在保存。
                <button disabled={changed} onClick={() => commit({ type: 'discard', baseRev })}>
                  撤回未完成核准
                </button>
              </div>
            )}
            {notes}
            <label>
              装饰条颜色
              <input
                type="color"
                value={values.color}
                onChange={(e) => {
                  const nextColor = e.target.value;
                  const prevSnapshot = {
                    values: valuesRef.current,
                    confirm: confirmRef.current,
                    pendingMove: pendingMoveRef.current,
                  };
                  setValues({ ...valuesRef.current, color: nextColor });
                  recordDraftStep(
                    'graphic:color',
                    'accent',
                    '装饰条颜色',
                    'appearance.color',
                    `装饰条颜色 → ${nextColor}`,
                    prevSnapshot.values.color,
                    nextColor,
                    prevSnapshot,
                  );
                }}
              />
            </label>
            {hasMoveDraft && pendingMove && (
              <p className="kw-draft-move-note">
                画布位移草稿：装饰条 Δ({Math.round(pendingMove.dx)}, {Math.round(pendingMove.dy)}) px（尚未提交）
              </p>
            )}
            <div className="poster-actions">
              {titleX !== undefined && titleX < 0 && (
                <button
                  disabled={busy || changed || !!view.pending.length}
                  onClick={() => {
                    const operation: Edit = {
                      type: 'move',
                      ids: ['event.title'],
                      dx: 54 - titleX,
                      dy: 0,
                    };
                    const candidate = edit(scene(doc, 'poster', bounds), operation);
                    commit({
                      type: 'scene',
                      baseRev,
                      sceneChange: { base: doc, candidate, boardId: 'poster', operation },
                    });
                  }}
                >
                  还原标题锚点
                </button>
              )}
              <button
                type="button"
                className="poster-primary"
                disabled={!changed || !!view.pending.length}
                onClick={() => void handleReviewAndCommit()}
              >
                审阅并保存
              </button>
              <button
                type="button"
                disabled={changed || baseRev === 1 || !!view.pending.length}
                onClick={() => commit({ type: 'edit', baseRev, change: { type: 'undo' } })}
              >
                撤销上次保存
              </button>
              {changed && (
                <button type="button" onClick={handleDiscardAllDrafts}>
                  放弃草稿
                </button>
              )}
            </div>
          </fieldset>
        </>
      )}

      {activeTab === 'notebook' && (
        <div id="poster-notebook" className="space-y-2">
          {shellHost && (
            <div className="flex items-center justify-between gap-2 pb-1 border-b border-[var(--kw-border)]">
              <span className="text-xs text-[var(--kw-ink-muted)]">交稿检查与错题本</span>
              <button
                type="button"
                className="kw-btn"
                onClick={() => shellHost.openGovernance('notebook')}
              >
                在治理中心展开
              </button>
            </div>
          )}
          <PosterReview
            onCounts={setCounts}
            api={api}
            poster={{ doc, view }}
            focus={setFocus}
            disabled={busy || changed || !!view.pending.length}
            commit={commit}
          />
        </div>
      )}

      {activeTab === 'verify' && (
        <div id="poster-verify" className="space-y-2">
          {!changed && !busy && <Rehearsal api={api} poster={{ doc, view }} />}
          {!busy && !changed && !view.pending.length ? (
            <VerificationPanel api={api} projectId={view.projectId} baseRev={baseRev} />
          ) : (
            <p>完成保存与核准后可核验。</p>
          )}
        </div>
      )}

      {activeTab === 'delivery' && (
        <div id="poster-delivery">
          <PosterDelivery
            api={api}
            poster={{ doc, view }}
            disabled={busy || changed || !!view.pending.length}
          />
        </div>
      )}
    </>
  );

  return (
    <GraphicStudio
      doc={effectiveDoc}
      stageHeaderExtra={stageHeaderExtra}
      inspectorBanner={banner}
      inspector={inspector}
      groupPayloadRef="44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a"
      assets={
        <div className="poster-assets" data-testid="kw37-assets">
          <strong>本机授权素材</strong>
          <span>已锁定</span>
          <img src={image} alt="产品原图" />
          <p>商标、产品与展位已锁定。可水平拖动标题上方的装饰条，草稿实时预览且零弹窗。</p>
          <p>当前图层　{selectedIds.join('、') || '尚未选择'}</p>
        </div>
      }
      onSelection={(_, ids) => setSelectedIds(ids)}
      onProvenanceClick={(layerId) => {
        setFocus(layerId);
        setActiveTab('content');
      }}
      bounds={bounds}
      renderLayer={(l) => {
        const [width, height] = SIZES[l.id]!;
        if (l.id === 'product.hero') {
          return (
            <image
              href={image}
              width={width}
              height={height}
              preserveAspectRatio="xMidYMid meet"
            />
          );
        }
        if (l.id === 'accent') {
          return <rect width={width} height={height} rx={6} fill={values.color} />;
        }
        const content = labels[l.id]!;
        const font = Math.min(height * 0.72, width / Math.max(1, Array.from(content).length));
        return (
          <>
            {focus === l.id && (
              <rect
                width={width}
                height={height}
                fill="color-mix(in srgb, var(--kw-focus-guide) 14%, transparent)"
                stroke="var(--kw-focus-guide)"
                strokeWidth={3}
              />
            )}
            <text
              y={height * 0.76}
              fontSize={font}
              fontFamily="system-ui,sans-serif"
              fontWeight={l.id === 'event.title' ? 800 : 550}
              fill={l.id === 'event.date' ? '#365570' : '#172338'}
            >
              {content}
            </text>
          </>
        );
      }}
      onDraftChange={handleCanvasDraftChange}
      onCommit={async (sceneChange) => {
        if (changed) throw Error('请先保存或放弃右侧草稿。');
        if (!['move', 'undo'].includes(sceneChange.operation.type)) {
          throw Error('此工程只开放装饰条移动。');
        }
        return (await save({ type: 'scene', baseRev, sceneChange })).doc;
      }}
    />
  );
}
