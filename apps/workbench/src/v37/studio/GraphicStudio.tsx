import {
  EU3_META_SLOT_LABELS,
  EU3_VISUAL_BUCKET_META,
  projectGraphicToEu3,
  toEu3VisualBucket,
  type Eu3Unit,
} from '@kaiwu/core-contracts';
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import {
  edit,
  marquee,
  scene,
  snap,
  type Box,
  type Edit,
  type GraphicProject,
  type Layer,
  type SceneNode,
  type TextPayload,
  type TextSource,
} from '@kaiwu/graphic-engine';
import { useOptionalShellHost } from '../../lib/pending-changeset.js';
import { openTexts, SvgText, TextInspector, type StudioText } from './TextInspector.js';
import './graphic.css';
import { EvidenceInspector } from './EvidenceInspector.js';
import type { EvidenceHost } from './evidence.js';

export interface SceneChange {
  base: GraphicProject;
  candidate: GraphicProject;
  boardId: string;
  operation: Edit | { type: 'undo'; revision: number };
}

export interface GraphicStudioProps {
  doc: GraphicProject;
  bounds: (layer: Layer) => Box | undefined;
  renderLayer: (layer: Layer) => ReactNode;
  groupPayloadRef: string;
  // Republish the accepted snapshot as doc. Reject on denial, conflict or pending approval.
  onCommit: (change: SceneChange) => Promise<GraphicProject>;
  /**
   * 可选草稿通道（G-FLOW-01 草稿低摩擦）：
   * 传入时画布拖拽与方向键微移写入本地草稿队列并实时预览，不中断弹窗；
   * 返回 false 时透传给 onCommit 交由后端权威裁决（如 LOCKED_TARGET 硬校验）；
   * 省略时保持原 onCommit 语义以完全兼容独立测试。
   */
  onDraftChange?: (change: SceneChange) => boolean | void;
  onSelection?: (boardId: string, ids: string[]) => void;
  /** 点击画布来源微点时触发（用于跳转右侧来源/错题区） */
  onProvenanceClick?: (layerId: string, euId: string) => void;
  /** 是否自动将本画布投影上报给单壳 graphic 镜头（默认 true） */
  publishEu3Projection?: boolean;
  assets?: ReactNode;
  stageHeaderExtra?: ReactNode;
  inspectorBanner?: ReactNode;
  inspector?: ReactNode;
  evidence?: EvidenceHost;
  text?: StudioText;
  timeline?: ReactNode;
}

type View = { ids: string[]; zoom: number; x: number; y: number };
const initial: View = { ids: [], zoom: 1, x: 0, y: 0 };
type Gesture = {
  pointer: number;
  start: DOMPoint;
  inverse: DOMMatrix;
  view: View;
  mode: 'move' | 'pan' | 'box';
  base: GraphicProject;
  boardId: string;
};
type History = { before: GraphicProject; boardId: string; ids: string[]; revision: number };
type Panel = 'layers' | 'inspector' | null;

export function GraphicStudio(props: GraphicStudioProps) {
  return <Editor key={props.doc.project.identity.projectId} {...props} />;
}

function Editor({
  doc,
  bounds: objectBounds,
  renderLayer,
  groupPayloadRef,
  onCommit,
  onDraftChange,
  onSelection,
  onProvenanceClick,
  publishEu3Projection = true,
  assets,
  inspector,
  stageHeaderExtra,
  inspectorBanner,
  evidence,
  text,
  timeline,
}: GraphicStudioProps) {
  const shellHost = useOptionalShellHost();
  const { boards, identity } = doc.project;
  const [active, setActive] = useState(boards[0]?.id);
  const board = boards.find((b) => b.id === active) ?? boards[0];
  const [views, setViews] = useState(new Map<string, View>());
  const [panel, setPanel] = useState<Panel>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [lockNotice, setLockNotice] = useState<string>('');
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width:899px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width:899px)');
    const resize = () => {
      setCompact(media.matches);
      setPanel(null);
    };
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);
  const layersOpen = compact ? panel === 'layers' : panel !== 'inspector';
  const [pan, setPan] = useState(false);
  const [magnet, setMagnet] = useState(true);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [history, setHistory] = useState<History[]>([]);
  const [box, setBox] = useState<Box>();
  const [preview, setPreview] = useState<GraphicProject>();
  const svg = useRef<SVGSVGElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const frame = useRef(0);
  const busy = useRef(false);
  const { texts, errors } = useMemo(() => openTexts(doc, text), [doc, text]);
  const drafts = useRef(new Map<string, { ref: string; stack: TextSource[] }>());
  useEffect(() => {
    const current = new Map(doc.project.layers.map((l) => [l.id, l.payloadRef]));
    for (const [id, entry] of drafts.current) {
      if (current.get(id) !== entry.ref) drafts.current.delete(id);
    }
  }, [doc]);
  const [draft, setDraft] = useState<TextPayload>();
  const view = views.get(board?.id ?? '') ?? initial;
  const draftId = view.ids.length === 1 ? view.ids[0] : undefined;
  const bounds = useMemo(
    () => (layer: Layer) => {
      if (!text || layer.kind !== 'text') return objectBounds(layer);
      const s = (layer.id === draftId && draft ? draft : texts.get(layer.payloadRef))?.source;
      return s && { x: 0, y: 0, width: s.width, height: s.height };
    },
    [objectBounds, text, texts, draftId, draft],
  );
  const tree = useMemo(() => board && scene(doc, board.id, bounds), [doc, board, bounds]);
  const display = useMemo(
    () =>
      preview && preview.project.identity === identity && board
        ? scene(preview, board.id, bounds)
        : tree,
    [preview, identity, tree, board, bounds],
  );
  const ids = useMemo(() => view.ids.filter((id) => tree?.nodes.has(id)), [view.ids, tree]);
  const last = history.at(-1);
  const undoable = last?.revision === identity.revision;
  const selectionCallback = useRef(onSelection);
  selectionCallback.current = onSelection;
  const selectionKey = JSON.stringify(ids);

  // EU 3.0 投影：将 GraphicProject 无损投影为 6 元槽 + Traits + 5 态证据
  const eu3Projection = useMemo(() => projectGraphicToEu3(doc), [doc]);

  const eu3UnitByLayerId = useMemo(() => {
    const map = new Map<string, Eu3Unit>();
    for (const unit of eu3Projection.units) {
      const oidParts = unit.identity.oid.split('/');
      const layerId = oidParts[oidParts.length - 1];
      if (layerId) map.set(layerId, unit);
    }
    return map;
  }, [eu3Projection]);

  // 上报给单壳 LeftExplorer / RightInspector
  useEffect(() => {
    if (!publishEu3Projection || !shellHost) return;
    shellHost.registerLensEu3Projection('graphic', eu3Projection);
    return () => {
      shellHost.registerLensEu3Projection('graphic', null);
    };
  }, [publishEu3Projection, shellHost, eu3Projection]);

  useEffect(() => {
    if (!board) return;
    const parsedIds: string[] = JSON.parse(selectionKey);
    selectionCallback.current?.(board.id, parsedIds);
    if (publishEu3Projection && shellHost) {
      const firstId = parsedIds[0];
      const unit = firstId ? eu3UnitByLayerId.get(firstId) : undefined;
      shellHost.setSelectedEu3Eid(unit?.identity.eid ?? eu3Projection.rootEid);
    }
  }, [board?.id, selectionKey, publishEu3Projection, shellHost, eu3UnitByLayerId, eu3Projection.rootEid]);

  function cancel() {
    cancelAnimationFrame(frame.current);
    gesture.current = null;
    setPreview(undefined);
    setBox(undefined);
  }
  useEffect(() => {
    cancel();
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('blur', cancel);
      cancelAnimationFrame(frame.current);
    };
  }, [board?.id, identity.revision]);

  if (!board || !tree || !display) return <p role="status">暂无画板，请先在工程中添加画板。</p>;
  const boardId = board.id;
  const selected = ids.length === 1 ? tree.nodes.get(ids[0]!) : undefined;
  const target = text && selected?.layer.kind === 'text' ? selected : undefined;
  const saved = target && texts.get(target.layer.payloadRef);
  const showInspector = !!(inspectorBanner || inspector || text || evidence);
  function update(patch: Partial<View>, targetBoard = boardId) {
    setViews((old) => new Map(old).set(targetBoard, { ...(old.get(targetBoard) ?? initial), ...patch }));
  }
  function select(id: string, extend: boolean) {
    const next = extend ? (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]) : [id];
    update({ ids: next });
    setLockNotice('');
    return next;
  }
  async function submit(op: Edit | { type: 'undo' }) {
    if (busy.current || !tree) return;
    cancel();
    setError('');
    setLockNotice('');
    try {
      if (op.type === 'undo' && (!last || !undoable)) throw Error('STALE_BASE');
      const undo = op.type === 'undo' ? last : undefined;
      const candidate = undo
        ? {
            ...doc,
            project: {
              ...doc.project,
              boards: undo.before.project.boards,
              layers: undo.before.project.layers,
            },
          }
        : edit(tree, op as Edit);

      // 草稿低摩擦通道：拖拽位移/方向键微移优先缓冲到 PendingChangeset，0 弹窗实时更新；返回 false 时透传后端权威裁决
      if (
        onDraftChange &&
        op.type === 'move' &&
        onDraftChange({ base: doc, candidate, boardId, operation: op }) !== false
      ) {
        return;
      }

      busy.current = true;
      setPending(true);
      const accepted = await onCommit({
        base: doc,
        candidate,
        boardId: undo?.boardId ?? boardId,
        operation: op.type === 'undo' ? { type: 'undo', revision: identity.revision } : op,
      });
      const next = accepted.project.identity;
      if (
        next.projectId !== identity.projectId ||
        !Number.isSafeInteger(next.revision) ||
        next.revision <= identity.revision
      ) {
        throw Error('STALE_BASE');
      }
      // An accepted transaction containing other scene changes cannot safely use this inverse.
      if (
        JSON.stringify([accepted.project.boards, accepted.project.layers]) !==
        JSON.stringify([candidate.project.boards, candidate.project.layers])
      ) {
        setHistory([]);
        setError('服务端调整了场景，请从工程历史撤销。');
        return;
      }
      if (undo) {
        const prior = history.slice(0, -1);
        if (prior.length) prior[prior.length - 1] = { ...prior.at(-1)!, revision: next.revision };
        setHistory(prior);
        setActive(undo.boardId);
        update({ ids: undo.ids }, undo.boardId);
      } else {
        setHistory([
          ...(undoable ? history.slice(-49) : []),
          { before: doc, boardId, ids, revision: next.revision },
        ]);
        if (op.type === 'group') update({ ids: [op.id] });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '提交失败，请重新读取工程。');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function describeLockReason(node: SceneNode): string {
    const unit = eu3UnitByLayerId.get(node.layer.id);
    const rationale = unit?.traits.lockGuard?.rationale;
    if (rationale) return `${node.layer.id} 受锁区保护：${rationale}`;
    return `${node.layer.id} 或子层已锁定，如需修改请在图层栏显式解锁。`;
  }

  function start(e: PointerEvent<SVGSVGElement>) {
    const ctm = svg.current?.getScreenCTM();
    if (!ctm || busy.current || gesture.current || e.button !== 0) return;
    svg.current?.focus();
    const hit = (e.target as Element).closest('[data-layer]')?.getAttribute('data-layer');
    let next = ids;
    if (!pan && hit) {
      let n = tree!.nodes.get(hit)!;
      while (n.parent && !ids.includes(n.layer.id)) n = n.parent;
      if (n.locked || n.protectedChild) {
        select(n.layer.id, false);
        setLockNotice(describeLockReason(n));
        setError('');
        return;
      }
      if (e.shiftKey || !ids.includes(n.layer.id)) next = select(n.layer.id, e.shiftKey);
      if (!next.includes(n.layer.id)) return;
    }
    const inverse = ctm.inverse();
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = {
      pointer: e.pointerId,
      inverse,
      start: new DOMPoint(e.clientX, e.clientY).matrixTransform(inverse),
      view: { ...view, ids: next },
      mode: pan ? 'pan' : hit ? 'move' : 'box',
      base: doc,
      boardId,
    };
    setError('');
    setLockNotice('');
  }

  function drag(g: Gesture, x: number, y: number, end: boolean) {
    if (!tree || g.base.project.identity.revision !== identity.revision || g.boardId !== boardId) {
      return cancel();
    }
    const p = new DOMPoint(x, y).matrixTransform(g.inverse);
    const dx = p.x - g.start.x;
    const dy = p.y - g.start.y;
    if (g.mode === 'pan') return update({ x: g.view.x - dx, y: g.view.y - dy });
    if (g.mode === 'box') {
      const rect = {
        x: Math.min(p.x, g.start.x),
        y: Math.min(p.y, g.start.y),
        width: Math.abs(dx),
        height: Math.abs(dy),
      };
      return end ? update({ ids: marquee(tree, rect) }) : setBox(rect);
    }
    const moving = g.view.ids;
    const delta = magnet ? snap(tree, moving, dx, dy, 5 * g.inverse.a) : { dx, dy };
    const op: Edit = { type: 'move', ids: moving, ...delta };
    if (end) {
      if (delta.dx || delta.dy) void submit(op);
    } else {
      try {
        setPreview(edit(tree, op));
      } catch (e) {
        cancel();
        setError(String(e));
      }
    }
  }

  function pointer(e: PointerEvent<SVGSVGElement>, end: boolean) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) {
      if (!end) {
        const hit = (e.target as Element).closest('[data-layer]')?.getAttribute('data-layer') ?? null;
        if (hit !== hoveredId) setHoveredId(hit);
      }
      return;
    }
    const { clientX: x, clientY: y } = e;
    cancelAnimationFrame(frame.current);
    if (end) {
      cancel();
      drag(g, x, y, true);
    } else {
      frame.current = requestAnimationFrame(() => drag(g, x, y, false));
    }
  }

  function artwork(n: SceneNode): ReactNode {
    const l = n.layer;
    const content =
      text && l.kind === 'text'
        ? (l.id === target?.layer.id && draft) || texts.get(l.payloadRef)
        : undefined;
    return (
      n.visible && (
        <g
          key={l.id}
          data-layer={l.id}
          data-eu-id={l.euId}
          transform={`matrix(${l.matrix.join(' ')})`}
          opacity={l.opacity}
        >
          {content ? (
            <SvgText payload={content} />
          ) : (
            l.kind !== 'group' && !(text && l.kind === 'text') && renderLayer(l)
          )}
          {n.children.map(artwork)}
        </g>
      )
    );
  }

  function rows(siblings: SceneNode[], depth = 0): ReactNode {
    return [...siblings].reverse().map((n) => {
      const l = n.layer;
      const unit = eu3UnitByLayerId.get(l.id);
      const bucket = unit ? toEu3VisualBucket(unit.guard.status) : 'unevaluated';
      const bucketMeta = EU3_VISUAL_BUCKET_META[bucket];
      const slotLabel = unit ? EU3_META_SLOT_LABELS[unit.metaSlot] : '';
      return (
        <div key={l.id}>
          <div
            className={`gs-row${n.locked || n.protectedChild ? ' gs-row--locked' : ''}`}
            data-eu-mutable={n.locked || n.protectedChild ? 'LOCKED' : 'OPEN'}
            style={{ paddingInlineStart: Math.min(depth, 7) * 12 }}
            onPointerEnter={() => setHoveredId(l.id)}
            onPointerLeave={() => setHoveredId((prev) => (prev === l.id ? null : prev))}
          >
            <button
              aria-pressed={ids.includes(l.id)}
              data-eu-id={l.euId}
              data-row={l.id}
              title={
                unit
                  ? `${unit.displayName} · ${unit.level} ${slotLabel} · ${bucketMeta.labelZh}`
                  : l.id
              }
              onClick={(e) => select(l.id, e.shiftKey)}
            >
              <span
                className="gs-state-dot"
                aria-hidden="true"
                style={{ background: `var(${bucketMeta.cssVar})` }}
              />
              {l.kind === 'group' ? '▾ ' : ''}
              {l.id}
              {!n.visible ? ' · 隐藏' : ''}
              {l.kind === 'text' && !!texts.get(l.payloadRef)?.issues.length && ' · 排版待核对'}
            </button>
            <button
              aria-label={`${l.id} ${n.locked ? '解锁' : '锁定'}`}
              disabled={pending || n.parent?.locked}
              onClick={() => submit({ type: 'lock', id: l.id })}
            >
              {n.locked ? '解锁' : '锁定'}
            </button>
          </div>
          {rows(n.children, depth + 1)}
        </div>
      );
    });
  }

  // 计算画布内联平静护栏：1) 悬停/选中锁区琥珀虚线框；2) 绑定来源层 8px 五态微点
  const activeLockOverlays = useMemo(() => {
    const targetIds = new Set<string>(ids);
    if (hoveredId) targetIds.add(hoveredId);
    const items: Array<{ id: string; box: Box; rationale: string }> = [];
    for (const layerId of targetIds) {
      const node = display.nodes.get(layerId);
      if (!node || !node.visible || !node.box) continue;
      if (!node.locked && !node.protectedChild) continue;
      const unit = eu3UnitByLayerId.get(layerId);
      const rationale = unit?.traits.lockGuard?.rationale || '受保护锁区';
      items.push({ id: layerId, box: node.box, rationale });
    }
    return items;
  }, [display, ids, hoveredId, eu3UnitByLayerId]);

  const provenancePins = useMemo(() => {
    const items: Array<{
      id: string;
      euId: string;
      cx: number;
      cy: number;
      cssVar: string;
      label: string;
    }> = [];
    for (const [layerId, node] of display.nodes) {
      if (!node.visible || !node.box) continue;
      const unit = eu3UnitByLayerId.get(layerId);
      const prov = unit?.traits.provenance;
      const hasBoundSource =
        (prov?.sourceRefs.length ?? 0) > 0 ||
        (prov?.findingRefs?.length ?? 0) > 0 ||
        (prov?.assetIds?.length ?? 0) > 0;
      if (!hasBoundSource || !unit) continue;
      const bucket = toEu3VisualBucket(unit.guard.status);
      const meta = EU3_VISUAL_BUCKET_META[bucket];
      items.push({
        id: layerId,
        euId: unit.identity.eid,
        cx: node.box.x + node.box.width - 8,
        cy: node.box.y + 8,
        cssVar: meta.cssVar,
        label: `${layerId} · ${meta.labelZh}（点击查看来源）`,
      });
    }
    return items;
  }, [display, eu3UnitByLayerId]);

  const width = board.width / view.zoom;
  const height = board.height / view.zoom;
  const x = view.x + (board.width - width) / 2;
  const y = view.y + (board.height - height) / 2;
  return (
    <section
      className="gs"
      data-testid="kw37-studio"
      data-panel={panel}
      data-inspector={showInspector}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          cancel();
          setPanel(null);
        }
        if (e.target !== svg.current) return;
        if ((e.ctrlKey || e.metaKey) && e.key === 'z' && undoable) {
          e.preventDefault();
          void submit({ type: 'undo' });
        }
        const delta = new Map([
          ['ArrowUp', [0, -1]],
          ['ArrowDown', [0, 1]],
          ['ArrowLeft', [-1, 0]],
          ['ArrowRight', [1, 0]],
        ]).get(e.key);
        if (!delta) return;
        e.preventDefault();
        const [dx, dy] = delta as [number, number];
        if (pan) update({ x: view.x + dx * 10, y: view.y + dy * 10 });
        else if (ids.length) void submit({ type: 'move', ids, dx, dy });
      }}
    >
      <div className="gs-tools">
        <button
          className="gs-toggle"
          aria-expanded={layersOpen}
          disabled={!compact && layersOpen}
          onClick={() => setPanel(layersOpen ? null : 'layers')}
        >
          图层
        </button>
        {showInspector && (
          <button
            className="gs-toggle"
            aria-expanded={panel === 'inspector'}
            onClick={() => setPanel(panel === 'inspector' ? null : 'inspector')}
          >
            属性
          </button>
        )}
        <select
          aria-label="画板"
          value={board.id}
          onChange={(e) => {
            cancel();
            setActive(e.target.value);
            setError('');
          }}
        >
          {boards.map((b) => (
            <option key={b.id} value={b.id}>
              {b.id} · {b.width} × {b.height} {b.unit}
            </option>
          ))}
        </select>
        <div className="gs-zoom">
          <button
            aria-label="缩小"
            disabled={view.zoom <= 0.25}
            onClick={() => update({ zoom: view.zoom / 2 })}
          >
            −
          </button>
          <button aria-label="重置视图" onClick={() => update({ zoom: 1, x: 0, y: 0 })}>
            {view.zoom * 100}%
          </button>
          <button
            aria-label="放大"
            disabled={view.zoom >= 16}
            onClick={() => update({ zoom: view.zoom * 2 })}
          >
            ＋
          </button>
        </div>
        <button aria-pressed={pan} onClick={() => setPan(!pan)}>
          平移
        </button>
        <button aria-pressed={magnet} onClick={() => setMagnet(!magnet)}>
          吸附
        </button>
        <button
          disabled={pending || ids.length < 2}
          onClick={() =>
            submit({ type: 'group', ids, id: crypto.randomUUID(), payloadRef: groupPayloadRef })
          }
        >
          分组
        </button>
        <button
          disabled={pending || ids.length !== 1}
          onClick={() => submit({ type: 'raise', id: ids[0]! })}
        >
          上移
        </button>
        <button
          disabled={pending || ids.length !== 1}
          onClick={() => submit({ type: 'lower', id: ids[0]! })}
        >
          下移
        </button>
        <button disabled={pending || !undoable} onClick={() => submit({ type: 'undo' })}>
          撤销
        </button>
        {stageHeaderExtra && <div className="gs-extra">{stageHeaderExtra}</div>}
      </div>
      <div className="gs-layout">
        <aside className="gs-layers" aria-label="图层列表">
          {assets}
          <strong>图层 · {tree.nodes.size}</strong>
          <p>按住 Shift 多选，方向键微移</p>
          {rows(tree.roots)}
        </aside>
        <div className="gs-stage">
          {lockNotice && (
            <div className="gs-lock-banner" role="status">
              {lockNotice}
            </div>
          )}
          <svg
            data-testid="kw37-board"
            aria-label="编辑画板"
            tabIndex={0}
            ref={svg}
            viewBox={`${x} ${y} ${width} ${height}`}
            style={{ cursor: pan ? 'grab' : 'crosshair' }}
            onPointerDown={start}
            onPointerMove={(e) => pointer(e, false)}
            onPointerUp={(e) => pointer(e, true)}
            onPointerLeave={() => setHoveredId(null)}
            onPointerCancel={cancel}
            onLostPointerCapture={cancel}
          >
            <rect width={board.width} height={board.height} fill="white" />
            {display.roots.map(artwork)}

            {/* 唯一辅助护栏与选框叠层（严守 export.ts 导出契约：svg.children.length === visible.length + 2 且末子 pointer-events="none"） */}
            <g pointerEvents="none">
              {/* 平静琥珀锁区护栏（悬停或选中受保护层时浮现，不污染 [data-layer]） */}
              {activeLockOverlays.length > 0 && (
                <g className="gs-guard-overlay">
                  {activeLockOverlays.map((item) => (
                    <g key={`lock-${item.id}`} data-lock-guard={item.id}>
                      <rect
                        x={item.box.x}
                        y={item.box.y}
                        width={item.box.width}
                        height={item.box.height}
                        fill="var(--kw-lock-bg)"
                        stroke="var(--kw-lock-ink)"
                        strokeWidth={1.5}
                        strokeDasharray="6 4"
                        vectorEffect="non-scaling-stroke"
                      />
                      <text
                        x={item.box.x + 6}
                        y={Math.max(14, item.box.y + 14)}
                        fontSize={12}
                        fontWeight={600}
                        fill="var(--kw-lock-ink)"
                      >
                        🔒 {item.rationale}
                      </text>
                    </g>
                  ))}
                </g>
              )}

              {/* 绑定来源层 8px 五态微点（圆点自身启用 pointerEvents="auto" 保持点击直达来源） */}
              {provenancePins.length > 0 && (
                <g className="gs-provenance-pins">
                  {provenancePins.map((pin) => (
                    <circle
                      key={`pin-${pin.id}`}
                      cx={pin.cx}
                      cy={pin.cy}
                      r={4}
                      fill={`var(${pin.cssVar})`}
                      stroke="var(--kw-surface)"
                      strokeWidth={1.5}
                      pointerEvents="auto"
                      style={{ cursor: 'pointer' }}
                      data-provenance-pin={pin.id}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        select(pin.id, false);
                        onProvenanceClick?.(pin.id, pin.euId);
                      }}
                    >
                      <title>{pin.label}</title>
                    </circle>
                  ))}
                </g>
              )}

              {/* 画布选框辅助线（统一使用 --kw-focus-guide） */}
              <g fill="none" stroke="var(--kw-focus-guide)" strokeWidth="2">
                {ids.map((id) => {
                  const n = display.nodes.get(id);
                  if (!n?.visible || !n.box || n.locked || n.protectedChild) return null;
                  return <rect key={id} {...n.box} vectorEffect="non-scaling-stroke" />;
                })}
                {box && (
                  <rect
                    {...box}
                    fill="color-mix(in srgb, var(--kw-focus-guide) 12%, transparent)"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </g>
            </g>
          </svg>
        </div>
        {showInspector && (
          <aside className="gs-inspector">
            {inspectorBanner}
            {evidence && (
              <EvidenceInspector
                doc={doc}
                host={evidence}
                ids={ids}
                pending={pending}
                select={(targetBoard, id) => {
                  cancel();
                  setActive(targetBoard);
                  update({ ids: [id] }, targetBoard);
                }}
              />
            )}
            {text &&
              (target && saved ? (
                target.locked || target.protectedChild || !target.visible ? (
                  <p>此文字层已锁定或隐藏，请先检查图层。</p>
                ) : (
                  <TextInspector
                    key={JSON.stringify([target.layer.id, target.layer.payloadRef])}
                    id={target.layer.id}
                    fonts={text.fonts}
                    saved={saved}
                    pending={pending}
                    drafts={drafts.current}
                    payloadRef={target.layer.payloadRef}
                    preview={setDraft}
                    commit={(payload) => void submit({ type: 'text', id: target.layer.id, payload })}
                    undoSaved={
                      undoable &&
                      last.before.project.layers.find((l) => l.id === target.layer.id)
                        ?.payloadRef !== target.layer.payloadRef
                        ? () => void submit({ type: 'undo' })
                        : undefined
                    }
                  />
                )
              ) : (
                <p>单选一个文字层以编辑文字。</p>
              ))}
            {inspector}
          </aside>
        )}
      </div>
      {(error || errors.size > 0) && (
        <div className="gs-errors">
          {error && <div role="alert">{error}</div>}
          {[...errors].map(([id, message]) => (
            <div role="alert" key={id}>
              {id} · {message}
            </div>
          ))}
        </div>
      )}
      <div role="status">
        {pending
          ? '等待工程回执…'
          : !tree.nodes.size
            ? '画板为空，请先导入素材。'
            : `已选 ${ids.length} 层 · ${pan ? '拖动画板平移' : '拖动空白处框选'} · 修订 ${identity.revision}`}
      </div>
      {timeline && (
        <details data-testid="kw37-timeline">
          <summary>时间线</summary>
          {timeline}
        </details>
      )}
    </section>
  );
}
