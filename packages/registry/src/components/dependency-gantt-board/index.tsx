import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from '../../shared/hooks.js';
import {
  GANTT_DAY_SPAN,
  GANTT_DAY_START,
  GANTT_QUARTER,
  applyCascadingShift,
  collectRelatedChain,
  computeGanttLayout,
  createGanttHistory,
  formatSessionRange,
  formatTimeMinutes,
  positionRatio,
  pushGanttHistory,
  redoGanttHistory,
  undoGanttHistory,
  type GanttHistoryStack,
  type GanttMember,
  type GanttSession,
} from './gantt-engine.js';

export * from './gantt-engine.js';

export interface DependencyGanttBoardProps {
  euId?: string;
  title?: string;
  subtitle?: string;
  mode?: 'timeline' | 'agenda' | string;
  expanded?: boolean;
  showDependencies?: boolean;
  members?: readonly GanttMember[];
  sessions?: readonly GanttSession[];
  allDaySessions?: readonly GanttSession[];
  nowMinutes?: number | null;
  emptyMessage?: string;
  boardState?: string;
  embedded?: boolean;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  headerActions?: React.ReactNode;
  onShiftSession?: (taskId: string, deltaMinutes: number) => void;
  onSelectSession?: (session: GanttSession, trigger: HTMLButtonElement | null) => void;
}

const DEFAULT_MEMBERS: readonly GanttMember[] = [
  { id: 'maren', name: 'Maren', initials: 'MH', discipline: 'Architecture' },
  { id: 'kofi', name: 'Kofi', initials: 'KA', discipline: 'Architecture' },
  { id: 'lucia', name: 'Lucia', initials: 'LO', discipline: 'Interiors' },
  { id: 'theo', name: 'Theo', initials: 'TB', discipline: 'Landscape' },
];

const DEFAULT_SESSIONS: readonly GanttSession[] = [
  {
    id: 'library-review',
    day: 1,
    person: 'maren',
    start: 11 * 60,
    duration: 90,
    title: 'Library massing review',
    project: 'Larkhill school library',
    status: 'booked',
    kind: 'review',
    follows: null,
  },
  {
    id: 'avonvale-call',
    day: 1,
    person: 'maren',
    start: 14 * 60,
    duration: 60,
    title: 'Client call · Avonvale',
    project: 'Avonvale housing',
    status: 'booked',
    kind: 'meeting',
    follows: null,
  },
  {
    id: 'section-drawings',
    day: 1,
    person: 'kofi',
    start: 15 * 60 + 15,
    duration: 180,
    title: 'Section drawings',
    project: 'Avonvale housing',
    status: 'booked',
    kind: 'work',
    follows: 'avonvale-call',
  },
  {
    id: 'joinery',
    day: 1,
    person: 'lucia',
    start: 8 * 60 + 30,
    duration: 135,
    title: 'Joinery details',
    project: 'Wren Street atelier',
    status: 'done',
    kind: 'work',
    follows: null,
  },
  {
    id: 'materials',
    day: 1,
    person: 'lucia',
    start: 13 * 60 + 30,
    duration: 180,
    title: 'Material palette',
    project: 'Wren Street atelier',
    status: 'penciled',
    kind: 'work',
    follows: 'joinery',
  },
  {
    id: 'site-survey',
    day: 1,
    person: 'theo',
    start: 9 * 60 + 30,
    duration: 180,
    title: 'Saltmarsh site survey',
    project: 'Saltmarsh reserve',
    status: 'booked',
    kind: 'site',
    follows: null,
  },
  {
    id: 'planting-plan',
    day: 1,
    person: 'theo',
    start: 14 * 60,
    duration: 180,
    title: 'Planting plan',
    project: 'Saltmarsh reserve',
    status: 'booked',
    kind: 'work',
    follows: 'site-survey',
  },
];

const HOURS_TICKS = Array.from({ length: 12 }, (_, index) => ({
  pct: (index / 11) * 100,
  label: formatTimeMinutes(GANTT_DAY_START + index * 60),
}));

const STATUS_LABELS = { booked: 'Booked', penciled: 'Penciled', done: 'Done' } as const;

function renderKindGlyph(status: GanttSession['status'], kind: GanttSession['kind']): React.ReactElement {
  if (status === 'done') {
    return (
      <svg className="tm-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m5 12 4.5 4.5L19 7" />
      </svg>
    );
  }
  if (kind === 'review') {
    return (
      <svg className="tm-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2.9 12s3.6-6 9.1-6 9.1 6 9.1 6-3.6 6-9.1 6-9.1-6-9.1-6Z" />
        <circle cx="12" cy="12" r="2.5" />
      </svg>
    );
  }
  if (kind === 'site') {
    return (
      <svg className="tm-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M18.8 10.2c0 5.1-6.8 10-6.8 10s-6.8-4.9-6.8-10a6.8 6.8 0 1 1 13.6 0Z" />
        <circle cx="12" cy="10.1" r="2.1" />
      </svg>
    );
  }
  if (kind === 'meeting') {
    return (
      <svg className="tm-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="9" cy="8" r="3" />
        <path d="M3 19v-1.5a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4V19" />
      </svg>
    );
  }
  return (
    <svg className="tm-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 14.8 9.8-9.7 3.6 3.6-9.8 9.8-4.8.9 1.2-4.6Z" />
    </svg>
  );
}

interface DragState {
  taskId: string;
  pointerId: number;
  startX: number;
  startScrollLeft: number;
  moved: boolean;
  deltaMinutes: number;
}

export function DependencyGanttBoard({
  euId = 'eu_dependency_gantt_board',
  title = 'Today on the floor',
  subtitle,
  mode: modeProp = 'timeline',
  expanded = false,
  showDependencies = true,
  members: membersProp,
  sessions: sessionsProp,
  allDaySessions,
  nowMinutes = 10 * 60 + 24,
  emptyMessage = 'No sessions scheduled.',
  boardState = 'all',
  embedded = false,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
  headerActions,
  onShiftSession,
  onSelectSession,
}: DependencyGanttBoardProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const members = membersProp ?? DEFAULT_MEMBERS;
  const isControlledSessions = sessionsProp !== undefined;

  const [internalSessions, setInternalSessions] = useState<readonly GanttSession[]>(DEFAULT_SESSIONS);
  const [history, setHistory] = useState<GanttHistoryStack>(() => createGanttHistory());
  const [localMode, setLocalMode] = useState<'timeline' | 'agenda'>(
    modeProp === 'agenda' ? 'agenda' : 'timeline',
  );
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [statusNote, setStatusNote] = useState<string>('');

  const plotRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const suppressClickRef = useRef<boolean>(false);

  const prevModePropRef = useRef<string>(modeProp);
  useEffect(() => {
    if (modeProp !== prevModePropRef.current) {
      prevModePropRef.current = modeProp;
      setLocalMode(modeProp === 'agenda' ? 'agenda' : 'timeline');
    }
  }, [modeProp]);

  const baseSessions = isControlledSessions ? sessionsProp! : internalSessions;
  const effectiveMode = embedded ? (modeProp === 'agenda' ? 'agenda' : 'timeline') : localMode;

  // Apply live drag preview delta without mutating persisted state until pointerup.
  const displayedSessions = useMemo(() => {
    if (!dragState || !dragState.moved || dragState.deltaMinutes === 0) {
      return baseSessions;
    }
    return applyCascadingShift(baseSessions, dragState.taskId, dragState.deltaMinutes).sessions;
  }, [baseSessions, dragState]);

  const layout = useMemo(
    () =>
      computeGanttLayout(members, displayedSessions, {
        expanded,
        allDaySessions: allDaySessions ?? displayedSessions,
      }),
    [members, displayedSessions, expanded, allDaySessions],
  );

  const activeId = dragState?.taskId ?? hoveredId ?? focusedId;
  const relatedIds = useMemo(() => {
    const chain = collectRelatedChain(displayedSessions, activeId);
    if (chain.size <= 1 && !dragState?.moved) {
      return new Set<string>();
    }
    return chain;
  }, [displayedSessions, activeId, dragState?.moved]);

  const commitShift = useCallback(
    (taskId: string, deltaMinutes: number) => {
      if (deltaMinutes === 0) return;
      if (onShiftSession) {
        onShiftSession(taskId, deltaMinutes);
        return;
      }
      const res = applyCascadingShift(baseSessions, taskId, deltaMinutes);
      if (res.delta === 0) return;
      setHistory((prev) =>
        pushGanttHistory(prev, {
          label: res.rootTitle,
          sessions: baseSessions,
        }),
      );
      setInternalSessions(res.sessions);
      const linkedCount = res.changes.length - 1;
      setStatusNote(
        `${res.rootTitle} → ${formatTimeMinutes(res.changes[0]!.to)}${linkedCount > 0 ? ` (+${linkedCount} linked)` : ''}`,
      );
    },
    [baseSessions, onShiftSession],
  );

  const handleUndo = useCallback(() => {
    const { stack, restored } = undoGanttHistory(history, baseSessions);
    if (!restored) return;
    setHistory(stack);
    setInternalSessions(restored.sessions);
    setStatusNote(`Undone · ${restored.label}`);
  }, [history, baseSessions]);

  const handleRedo = useCallback(() => {
    const { stack, restored } = redoGanttHistory(history, baseSessions);
    if (!restored) return;
    setHistory(stack);
    setInternalSessions(restored.sessions);
    setStatusNote(`Redone · ${restored.label}`);
  }, [history, baseSessions]);

  const handleBoardKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (isControlledSessions) return;
    const mod = event.ctrlKey || event.metaKey;
    if (mod && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault();
      handleUndo();
    } else if (
      (mod && event.key.toLowerCase() === 'y') ||
      (mod && event.shiftKey && event.key.toLowerCase() === 'z')
    ) {
      event.preventDefault();
      handleRedo();
    }
  };

  const handleSessionPointerDown = (
    event: React.PointerEvent<HTMLButtonElement>,
    sessionId: string,
  ) => {
    if (event.button !== 0 || !event.isPrimary) return;
    suppressClickRef.current = false;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture.
    }
    setDragState({
      taskId: sessionId,
      pointerId: event.pointerId,
      startX: event.clientX,
      startScrollLeft: scrollRef.current?.scrollLeft ?? 0,
      moved: false,
      deltaMinutes: 0,
    });
  };

  const handleSessionPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragState || dragState.pointerId !== event.pointerId) return;
    const plotWidth = plotRef.current?.clientWidth || 1;
    const scrollOffset = (scrollRef.current?.scrollLeft ?? 0) - dragState.startScrollLeft;
    const distancePx = event.clientX - dragState.startX + scrollOffset;
    if (!dragState.moved && Math.abs(distancePx) < 4) return;
    const rawMinutes = (distancePx / plotWidth) * GANTT_DAY_SPAN;
    const snapped = Math.round(rawMinutes / GANTT_QUARTER) * GANTT_QUARTER;
    setDragState((prev) =>
      prev ? { ...prev, moved: true, deltaMinutes: snapped } : null,
    );
  };

  const finishDrag = (commit: boolean) => {
    if (!dragState) return;
    const current = dragState;
    setDragState(null);
    suppressClickRef.current = current.moved;
    if (commit && current.moved && current.deltaMinutes !== 0) {
      commitShift(current.taskId, current.deltaMinutes);
    }
  };

  const handleSessionKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    sessionId: string,
  ) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      commitShift(sessionId, -GANTT_QUARTER);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      commitShift(sessionId, GANTT_QUARTER);
    } else if (event.key === 'Escape' && dragState) {
      event.preventDefault();
      finishDrag(false);
    }
  };

  const sortedAgenda = useMemo(
    () => [...displayedSessions].sort((a, b) => a.start - b.start || a.id.localeCompare(b.id)),
    [displayedSessions],
  );
  const memberById = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members],
  );

  const countLabel = `${displayedSessions.length} ${displayedSessions.length === 1 ? 'session' : 'sessions'}`;
  const showNowLine =
    typeof nowMinutes === 'number' &&
    nowMinutes >= GANTT_DAY_START &&
    nowMinutes <= GANTT_DAY_START + GANTT_DAY_SPAN;
  const nowPct = showNowLine ? `${(positionRatio(nowMinutes!) * 100).toFixed(3)}%` : '0%';

  if (embedded) {
    return (
      <section
        className="tm-card tm-board"
        id="planner-board"
        aria-labelledby="board-title"
        data-eu-id={euId}
        data-eu-mutable="OPEN"
        data-state={boardState}
      >
        <header className="tm-board-head">
          <div>
            <h2 id="board-title">{title}</h2>
            <p className="tm-board-meta">
              <span id="session-count" aria-live="polite">
                {countLabel}
              </span>
              <span id="board-hint">
                {subtitle ?? (effectiveMode === 'timeline' ? ' · Drag or ←/→ to shift' : '')}
              </span>
            </p>
          </div>
          {headerActions}
        </header>

        {displayedSessions.length === 0 && (
          <p className="tm-empty-board" id="empty-board">
            {emptyMessage}
          </p>
        )}

        {effectiveMode === 'timeline' ? (
          <>
            <div
              ref={scrollRef}
              className="tm-timeline-scroll"
              id="timeline-scroll"
              tabIndex={0}
              aria-label="Timeline schedule grid"
            >
              <div className="tm-timeline">
                <div className="tm-timeline-names" id="timeline-names">
                  <div className="tm-timeline-name-heading">Team</div>
                  {layout.rows.map((row) => (
                    <div
                      key={row.member.id}
                      className="tm-lane-name"
                      style={{ height: `${row.heightPx}px` }}
                    >
                      <span
                        className={`tm-avatar ${row.member.discipline.toLowerCase()}`}
                        aria-hidden="true"
                      >
                        {row.member.initials}
                      </span>
                      <div>
                        <strong>{row.member.name}</strong>
                        {expanded && (
                          <small>{`${Number(row.bookedHours.toFixed(1))}h booked`}</small>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="tm-timeline-track">
                  <div className="tm-timeline-axis" id="timeline-axis">
                    {HOURS_TICKS.map((tick) => (
                      <span
                        key={tick.label}
                        className="tm-timeline-tick"
                        style={{ left: `${tick.pct}%` }}
                      >
                        {tick.label}
                      </span>
                    ))}
                    {showNowLine && (
                      <div className="tm-now-badge" style={{ left: nowPct }}>
                        {formatTimeMinutes(nowMinutes!)}
                      </div>
                    )}
                  </div>

                  <div
                    ref={plotRef}
                    className="tm-timeline-plot"
                    id="timeline-plot"
                    style={{ height: `${layout.totalHeightPx}px` }}
                  >
                    <div className="tm-plot-lanes" id="plot-lanes">
                      {layout.rows.map((row) => (
                        <div
                          key={row.member.id}
                          className="tm-lane-grid"
                          style={{ height: `${row.heightPx}px` }}
                        />
                      ))}
                    </div>

                    {showNowLine && (
                      <div className="tm-now-line" id="now-line" style={{ left: nowPct }} />
                    )}

                    {showDependencies && (
                      <svg
                        className="tm-links"
                        id="dependency-links"
                        viewBox={`0 0 1000 ${layout.totalHeightPx}`}
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        {layout.curves.map((curve) => {
                          const linked =
                            relatedIds.has(curve.fromId) && relatedIds.has(curve.toId);
                          const faded = relatedIds.size > 0 && !linked;
                          return (
                            <g
                              key={`${curve.fromId}-${curve.toId}`}
                              className={`tm-dependency${linked ? ' is-linked' : ''}${faded ? ' is-dimmed' : ''}`}
                              data-from={curve.fromId}
                              data-to={curve.toId}
                            >
                              <path
                                className="tm-dependency-line"
                                vectorEffect="non-scaling-stroke"
                                d={curve.curvePath}
                              />
                              <path className="tm-dependency-arrow" d={curve.arrowPath} />
                            </g>
                          );
                        })}
                      </svg>
                    )}

                    {layout.placed.map((item) => {
                      const s = item.session;
                      const isLinked = relatedIds.has(s.id);
                      const isDimmed = relatedIds.size > 0 && !isLinked;
                      const isDragging = Boolean(dragState?.moved && dragState.taskId === s.id);
                      const isCompact = s.duration <= 45;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          className={`tm-session${isCompact ? ' is-compact' : ''}${isLinked ? ' is-linked' : ''}${isDimmed ? ' is-dimmed' : ''}${isDragging ? ' is-dragging' : ''}`}
                          data-session-id={s.id}
                          data-status={s.status}
                          data-start={formatTimeMinutes(s.start)}
                          aria-haspopup="dialog"
                          aria-keyshortcuts="ArrowLeft ArrowRight"
                          aria-label={`${s.title}, ${item.memberName}, ${formatSessionRange(s)}, ${STATUS_LABELS[s.status]}`}
                          title={`${s.title} · ${formatSessionRange(s)}`}
                          style={{
                            left: `${item.leftPct}%`,
                            width: `calc(${item.widthPct}% - 4px)`,
                            top: `${item.topPx}px`,
                          }}
                          onPointerDown={(event) => handleSessionPointerDown(event, s.id)}
                          onPointerMove={handleSessionPointerMove}
                          onPointerUp={() => finishDrag(true)}
                          onPointerCancel={() => finishDrag(false)}
                          onPointerEnter={() => setHoveredId(s.id)}
                          onPointerLeave={() =>
                            setHoveredId((prev) => (prev === s.id ? null : prev))
                          }
                          onFocus={() => setFocusedId(s.id)}
                          onBlur={() =>
                            setFocusedId((prev) => (prev === s.id ? null : prev))
                          }
                          onKeyDown={(event) => handleSessionKeyDown(event, s.id)}
                          onClick={(event) => {
                            if (suppressClickRef.current && event.detail > 0) {
                              suppressClickRef.current = false;
                              return;
                            }
                            onSelectSession?.(s, event.currentTarget);
                          }}
                        >
                          <span className="tm-session-icon">
                            {renderKindGlyph(s.status, s.kind)}
                          </span>
                          <span className="tm-session-text">
                            <span className="tm-session-title">{s.title}</span>
                            <span className="tm-session-time">{formatSessionRange(s)}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="tm-legend" id="timeline-legend">
              <span>
                <i /> Booked
              </span>
              <span>
                <i className="penciled" /> Penciled
              </span>
              <span>
                <i className="done" /> Done
              </span>
              <span>
                <i className="follows" /> Linked dependency
              </span>
            </div>
          </>
        ) : (
          <div className="tm-agenda-list" id="agenda-list">
            {sortedAgenda.map((session) => {
              const owner = memberById.get(session.person);
              return (
                <button
                  key={session.id}
                  type="button"
                  className="tm-agenda-entry"
                  data-detail={session.id}
                  aria-haspopup="dialog"
                  onClick={(event) => onSelectSession?.(session, event.currentTarget)}
                >
                  <time>{formatTimeMinutes(session.start)}</time>
                  <span>
                    <strong>{session.title}</strong>
                    <small>
                      {`${owner?.name ?? session.person} · ${Number((session.duration / 60).toFixed(2))}h · ${STATUS_LABELS[session.status]}`}
                    </small>
                  </span>
                  <svg className="tm-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                </button>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  // Standalone primitive presentation using --kw-* tokens with 390px zero-overflow guarantee.
  return (
    <section
      data-eu-id={euId}
      data-board-mode={effectiveMode}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="依赖甘特排程板"
      onKeyDown={handleBoardKeyDown}
      style={{
        width: '100%',
        maxWidth: '100%',
        overflow: 'hidden',
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        boxShadow: lowGpu ? 'none' : 'var(--kw-shadow-sm)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
          padding: '14px 16px',
          borderBottom: '1px solid var(--kw-border)',
        }}
      >
        <div style={{ minWidth: 0 }}>
          <strong style={{ display: 'block', fontSize: 15, fontWeight: 700, color: 'var(--kw-ink)' }}>
            {title}
          </strong>
          <span
            style={{
              display: 'block',
              marginTop: 2,
              fontFamily: 'var(--kw-font-mono)',
              fontSize: 11,
              color: 'var(--kw-ink-muted)',
            }}
          >
            {countLabel} · 08:00–19:00 · ←/→ ±15m
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div role="group" aria-label="排程模式" style={{ display: 'inline-flex', gap: 4 }}>
            {(['timeline', 'agenda'] as const).map((item) => {
              const active = effectiveMode === item;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLocalMode(item)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 999,
                    border: `1px solid ${active ? 'var(--kw-accent)' : 'var(--kw-border)'}`,
                    background: active ? 'var(--kw-accent)' : 'var(--kw-surface-elevated)',
                    color: active ? 'var(--kw-accent-ink)' : 'var(--kw-ink)',
                    fontFamily: 'var(--kw-font-mono)',
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {item === 'timeline' ? 'Timeline' : 'Agenda'}
                </button>
              );
            })}
          </div>
          {!isControlledSessions && (
            <>
              <button
                type="button"
                disabled={history.past.length === 0}
                onClick={handleUndo}
                style={{
                  padding: '4px 9px',
                  borderRadius: 'var(--kw-radius-sm)',
                  border: '1px solid var(--kw-border)',
                  background: 'var(--kw-surface-elevated)',
                  color: 'var(--kw-ink)',
                  fontFamily: 'var(--kw-font-mono)',
                  fontSize: 11,
                  cursor: history.past.length === 0 ? 'default' : 'pointer',
                  opacity: history.past.length === 0 ? 0.45 : 1,
                }}
              >
                Undo
              </button>
              <button
                type="button"
                disabled={history.future.length === 0}
                onClick={handleRedo}
                style={{
                  padding: '4px 9px',
                  borderRadius: 'var(--kw-radius-sm)',
                  border: '1px solid var(--kw-border)',
                  background: 'var(--kw-surface-elevated)',
                  color: 'var(--kw-ink)',
                  fontFamily: 'var(--kw-font-mono)',
                  fontSize: 11,
                  cursor: history.future.length === 0 ? 'default' : 'pointer',
                  opacity: history.future.length === 0 ? 0.45 : 1,
                }}
              >
                Redo
              </button>
            </>
          )}
        </div>
      </header>

      {effectiveMode === 'timeline' ? (
        <div
          ref={scrollRef}
          style={{
            width: '100%',
            maxWidth: '100%',
            overflowX: 'auto',
          }}
        >
          <div
            style={{
              minWidth: 640,
              display: 'grid',
              gridTemplateColumns: '104px minmax(0, 1fr)',
            }}
          >
            <div style={{ background: 'var(--kw-surface)', borderRight: '1px solid var(--kw-border)' }}>
              <div
                style={{
                  height: 36,
                  display: 'flex',
                  alignItems: 'flex-end',
                  padding: '0 10px 6px',
                  fontFamily: 'var(--kw-font-mono)',
                  fontSize: 10,
                  color: 'var(--kw-ink-muted)',
                }}
              >
                Team
              </div>
              {layout.rows.map((row) => (
                <div
                  key={row.member.id}
                  style={{
                    height: row.heightPx,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '0 8px 0 10px',
                    borderTop: '1px solid var(--kw-border)',
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 999,
                      display: 'grid',
                      placeItems: 'center',
                      background: 'var(--kw-surface-elevated)',
                      border: '1px solid var(--kw-border)',
                      fontFamily: 'var(--kw-font-mono)',
                      fontSize: 9.5,
                      fontWeight: 700,
                      flexShrink: 0,
                    }}
                  >
                    {row.member.initials}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ display: 'block', fontSize: 12, color: 'var(--kw-ink)' }}>
                      {row.member.name}
                    </strong>
                    {expanded && (
                      <small style={{ display: 'block', fontSize: 9.5, color: 'var(--kw-ink-muted)' }}>
                        {Number(row.bookedHours.toFixed(1))}h
                      </small>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ paddingRight: 12, minWidth: 0 }}>
              <div
                style={{
                  position: 'relative',
                  height: 36,
                  fontFamily: 'var(--kw-font-mono)',
                  fontSize: 10,
                  color: 'var(--kw-ink-muted)',
                }}
              >
                {HOURS_TICKS.map((tick, idx) => (
                  <span
                    key={tick.label}
                    style={{
                      position: 'absolute',
                      bottom: 6,
                      left: `${tick.pct}%`,
                      transform:
                        idx === 0
                          ? 'none'
                          : idx === HOURS_TICKS.length - 1
                            ? 'translateX(-100%)'
                            : 'translateX(-50%)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {tick.label}
                  </span>
                ))}
              </div>

              <div
                ref={plotRef}
                style={{
                  position: 'relative',
                  height: layout.totalHeightPx,
                  background:
                    'repeating-linear-gradient(to right, var(--kw-border) 0 1px, transparent 1px calc(100% / 11))',
                  borderRight: '1px solid var(--kw-border)',
                }}
              >
                {layout.rows.map((row) => (
                  <div
                    key={row.member.id}
                    style={{
                      height: row.heightPx,
                      borderTop: '1px solid var(--kw-border)',
                    }}
                  />
                ))}

                {showDependencies && (
                  <svg
                    viewBox={`0 0 1000 ${layout.totalHeightPx}`}
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      width: '100%',
                      height: '100%',
                      overflow: 'visible',
                      pointerEvents: 'none',
                    }}
                  >
                    {layout.curves.map((curve) => {
                      const linked = relatedIds.has(curve.fromId) && relatedIds.has(curve.toId);
                      const dimmed = relatedIds.size > 0 && !linked;
                      return (
                        <g key={`${curve.fromId}-${curve.toId}`} opacity={dimmed ? 0.25 : 1}>
                          <path
                            d={curve.curvePath}
                            fill="none"
                            stroke={linked ? 'var(--kw-accent)' : 'var(--kw-ink-muted)'}
                            strokeWidth={linked ? 2 : 1.25}
                            vectorEffect="non-scaling-stroke"
                          />
                          <circle
                            cx={curve.endX}
                            cy={curve.endY}
                            r="3"
                            fill={linked ? 'var(--kw-accent)' : 'var(--kw-ink-muted)'}
                          />
                        </g>
                      );
                    })}
                  </svg>
                )}

                {layout.placed.map((item) => {
                  const s = item.session;
                  const linked = relatedIds.has(s.id);
                  const dimmed = relatedIds.size > 0 && !linked;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      data-session-id={s.id}
                      aria-keyshortcuts="ArrowLeft ArrowRight"
                      aria-label={`${s.title}, ${item.memberName}, ${formatSessionRange(s)}`}
                      onPointerDown={(event) => handleSessionPointerDown(event, s.id)}
                      onPointerMove={handleSessionPointerMove}
                      onPointerUp={() => finishDrag(true)}
                      onPointerCancel={() => finishDrag(false)}
                      onPointerEnter={() => setHoveredId(s.id)}
                      onPointerLeave={() => setHoveredId((prev) => (prev === s.id ? null : prev))}
                      onFocus={() => setFocusedId(s.id)}
                      onBlur={() => setFocusedId((prev) => (prev === s.id ? null : prev))}
                      onKeyDown={(event) => handleSessionKeyDown(event, s.id)}
                      style={{
                        position: 'absolute',
                        left: `${item.leftPct}%`,
                        width: `calc(${item.widthPct}% - 4px)`,
                        top: `${item.topPx}px`,
                        height: expanded ? 39 : 34,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '0 8px',
                        borderRadius: 999,
                        border:
                          s.status === 'penciled'
                            ? '1px dashed var(--kw-ink-muted)'
                            : linked
                              ? '1.5px solid var(--kw-accent)'
                              : '1px solid transparent',
                        background:
                          s.status === 'penciled'
                            ? 'var(--kw-surface)'
                            : s.status === 'done'
                              ? 'var(--kw-surface-elevated)'
                              : 'var(--kw-ink)',
                        color:
                          s.status === 'penciled' || s.status === 'done'
                            ? 'var(--kw-ink)'
                            : 'var(--kw-bg)',
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: 'grab',
                        opacity: dimmed ? 0.35 : 1,
                        transition: reducedMotion ? 'none' : 'opacity 160ms ease',
                      }}
                    >
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {s.title}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ padding: '6px 14px 12px', display: 'grid', gap: 6 }}>
          {sortedAgenda.map((session) => (
            <div
              key={session.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '8px 10px',
                borderRadius: 'var(--kw-radius-sm)',
                border: '1px solid var(--kw-border)',
                background: 'var(--kw-bg)',
                fontSize: 12,
              }}
            >
              <span style={{ fontFamily: 'var(--kw-font-mono)', fontSize: 11, color: 'var(--kw-ink-muted)' }}>
                {formatSessionRange(session)}
              </span>
              <strong style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {session.title}
              </strong>
              <span style={{ fontFamily: 'var(--kw-font-mono)', fontSize: 10.5, color: 'var(--kw-ink-muted)' }}>
                {memberById.get(session.person)?.name ?? session.person}
              </span>
            </div>
          ))}
        </div>
      )}

      {statusNote && (
        <footer
          role="status"
          style={{
            padding: '8px 14px',
            borderTop: '1px solid var(--kw-border)',
            fontFamily: 'var(--kw-font-mono)',
            fontSize: 11,
            color: 'var(--kw-ink-muted)',
          }}
        >
          {statusNote}
        </footer>
      )}
    </section>
  );
}

export default DependencyGanttBoard;
