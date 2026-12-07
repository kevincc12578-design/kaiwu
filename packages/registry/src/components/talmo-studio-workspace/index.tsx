import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import {
  cancelFlipAnimations,
  captureChildRects,
  playFlipFromRects,
} from '@kaiwu/layout-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import {
  DependencyGanttBoard,
  GANTT_DAY_START,
  GANTT_QUARTER,
  applyCascadingShift,
  collectDescendants,
  computeShiftBounds,
  createGanttHistory,
  formatSessionRange,
  formatTimeMinutes,
  pushGanttHistory,
  undoGanttHistory,
  type GanttHistoryStack,
  type GanttSession,
} from '../dependency-gantt-board/index.js';
import { TALMO_STYLES_CSS } from './styles.js';
import { TalmoBookDialog } from './TalmoBookDialog.js';
import { TalmoSvgSprites } from './TalmoIcons.js';
import { TalmoReportsPanel } from './TalmoReports.js';
import {
  TALMO_DAYS,
  TALMO_DAY_CAPACITY,
  TALMO_INITIAL_SESSIONS,
  TALMO_KIND_LABELS,
  TALMO_PEOPLE,
  TALMO_REPORT_RECORDS,
  TALMO_STATUS_LABELS,
  TALMO_STUDIO_DAY,
  TALMO_STUDIO_TIME,
  TALMO_WEEK_CAPACITY,
  findEarliestGap,
  formatTalmoFees,
  formatTalmoHours,
  isTalmoBoardMode,
  isTalmoViewId,
  sumSessionHours,
  type TalmoBoardMode,
  type TalmoReportMetricId,
  type TalmoViewId,
} from './talmo-data.js';
import {
  TALMO_PALETTES,
  TALMO_PALETTE_ORDER,
  applyTalmoDocumentTheme,
  isTalmoPaletteId,
  isTalmoThemeMode,
  type TalmoPaletteId,
  type TalmoThemeMode,
} from './talmo-theme.js';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface TalmoStudioWorkspaceProps {
  euId?: string;
  theme?: TalmoThemeMode | string;
  palette?: TalmoPaletteId | string;
  view?: TalmoViewId | string;
  boardMode?: TalmoBoardMode | string;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  semanticContent?: SemanticContentPayload;
}

function readNarrativeString(
  semanticContent: SemanticContentPayload | undefined,
  key: string,
  fallback: string,
): string {
  const raw = semanticContent?.narrativeAtoms?.[key];
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : fallback;
}

const PEOPLE_BY_ID = new Map(TALMO_PEOPLE.map((person) => [person.id, person]));
const DISCIPLINES = ['all', 'Architecture', 'Interiors', 'Landscape'] as const;

export function TalmoStudioWorkspace({
  euId = 'eu_L0_tm_workspace',
  theme: themeProp = 'light',
  palette: paletteProp = 'studio-sage',
  view: viewProp = 'studio',
  boardMode: boardModeProp = 'timeline',
  reducedMotion: reducedMotionProp,
  lowGpu = false,
  semanticContent,
}: TalmoStudioWorkspaceProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const studioName = readNarrativeString(semanticContent, 'tm.narrative.studio_name', 'Talmo');
  const studioCaption = readNarrativeString(
    semanticContent,
    'tm.narrative.studio_caption',
    'Architecture Studio',
  );
  const plannerTagline = readNarrativeString(
    semanticContent,
    'tm.narrative.planner_tagline',
    'Week of 16 November · Linked sessions move together',
  );
  const reportsTagline = readNarrativeString(
    semanticContent,
    'tm.narrative.reports_tagline',
    'Hours, delivery and fees across the studio',
  );

  const initialTheme: TalmoThemeMode = isTalmoThemeMode(themeProp) ? themeProp : 'light';
  const initialPalette: TalmoPaletteId = isTalmoPaletteId(paletteProp) ? paletteProp : 'studio-sage';
  const initialView: TalmoViewId = isTalmoViewId(viewProp) ? viewProp : 'studio';
  const initialBoardMode: TalmoBoardMode = isTalmoBoardMode(boardModeProp) ? boardModeProp : 'timeline';

  const [theme, setTheme] = useState<TalmoThemeMode>(initialTheme);
  const [palette, setPalette] = useState<TalmoPaletteId>(initialPalette);
  const [view, setView] = useState<TalmoViewId>(initialView);
  const [boardMode, setBoardMode] = useState<TalmoBoardMode>(initialBoardMode);
  const [selectedDay, setSelectedDay] = useState<number>(TALMO_STUDIO_DAY);
  const [scope, setScope] = useState<'all' | 'mine'>('all');
  const [discipline, setDiscipline] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [reportMetric, setReportMetric] = useState<TalmoReportMetricId>('fees');
  const [reportWeeks, setReportWeeks] = useState<6 | 12>(12);

  const [sessions, setSessions] = useState<readonly GanttSession[]>(TALMO_INITIAL_SESSIONS);
  const [history, setHistory] = useState<GanttHistoryStack>(() => createGanttHistory());
  const [bookDialogOpen, setBookDialogOpen] = useState<boolean>(false);
  const [detailSession, setDetailSession] = useState<GanttSession | null>(null);
  const [toastMessage, setToastMessage] = useState<string>('');
  const [toastVisible, setToastVisible] = useState<boolean>(false);

  const stageRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const bookTriggerRef = useRef<HTMLButtonElement | null>(null);
  const detailDialogRef = useRef<HTMLDialogElement | null>(null);
  const detailReturnRef = useRef<HTMLButtonElement | null>(null);
  const pendingFlipRectsRef = useRef<Map<string, DOMRect> | null>(null);

  // Sync only when external props genuinely change (prevents controlled prop snap-back).
  const prevThemePropRef = useRef(themeProp);
  const prevPalettePropRef = useRef(paletteProp);
  const prevViewPropRef = useRef(viewProp);
  const prevBoardModePropRef = useRef(boardModeProp);
  const prevAppliedRef = useRef<{
    theme?: TalmoThemeMode;
    palette?: TalmoPaletteId;
    view?: TalmoViewId;
    boardMode?: TalmoBoardMode;
  }>({});

  useEffect(() => {
    if (themeProp !== prevThemePropRef.current) {
      prevThemePropRef.current = themeProp;
      if (isTalmoThemeMode(themeProp)) setTheme(themeProp);
    }
  }, [themeProp]);

  useEffect(() => {
    if (paletteProp !== prevPalettePropRef.current) {
      prevPalettePropRef.current = paletteProp;
      if (isTalmoPaletteId(paletteProp)) setPalette(paletteProp);
    }
  }, [paletteProp]);

  useEffect(() => {
    if (viewProp !== prevViewPropRef.current) {
      prevViewPropRef.current = viewProp;
      if (isTalmoViewId(viewProp)) {
        if (stageRef.current && !reducedMotion) {
          pendingFlipRectsRef.current = captureChildRects(stageRef.current);
        }
        setView(viewProp);
      }
    }
  }, [viewProp, reducedMotion]);

  useEffect(() => {
    if (boardModeProp !== prevBoardModePropRef.current) {
      prevBoardModePropRef.current = boardModeProp;
      if (isTalmoBoardMode(boardModeProp)) {
        if (stageRef.current && !reducedMotion) {
          pendingFlipRectsRef.current = captureChildRects(stageRef.current);
        }
        setBoardMode(boardModeProp);
      }
    }
  }, [boardModeProp, reducedMotion]);

  // Fallback style injection only when mounted standalone without compiler stylesheet.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (
      document.getElementById('kaiwu-talmo-styles') ||
      document.querySelector('style[data-talmo-styles]')
    ) {
      return;
    }
    const resolvedBg = getComputedStyle(document.documentElement).getPropertyValue('--tm-bg').trim();
    if (resolvedBg) return;
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-talmo-styles', 'runtime');
    styleEl.textContent = TALMO_STYLES_CSS;
    document.head.append(styleEl);
  }, []);

  useIsomorphicLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    const prev = prevAppliedRef.current;
    const patch: {
      theme?: TalmoThemeMode;
      palette?: TalmoPaletteId;
      view?: TalmoViewId;
      boardMode?: TalmoBoardMode;
    } = {};

    if (prev.theme !== theme) {
      patch.theme = theme;
      prev.theme = theme;
    }
    if (prev.palette !== palette) {
      patch.palette = palette;
      prev.palette = palette;
    }
    if (prev.view !== view) {
      patch.view = view;
      prev.view = view;
    }
    if (prev.boardMode !== boardMode) {
      patch.boardMode = boardMode;
      prev.boardMode = boardMode;
    }
    if (patch.theme || patch.palette || patch.view || patch.boardMode) {
      applyTalmoDocumentTheme(document, patch);
    }

    const stageEl = stageRef.current;
    const firstRects = pendingFlipRectsRef.current;
    if (stageEl && firstRects) {
      pendingFlipRectsRef.current = null;
      playFlipFromRects(stageEl, firstRects, {
        durationMs: 380,
        easingCssVar: '--tm-ease',
        reducedMotion,
      });
    }
  }, [theme, palette, view, boardMode, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) cancelFlipAnimations(stageRef.current);
    return () => cancelFlipAnimations(stageRef.current);
  }, [reducedMotion]);

  // Keyboard shortcut '/' or Ctrl/Cmd+K focuses search when no dialog is open.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (bookDialogOpen || detailSession) return;
      const target = event.target as HTMLElement | null;
      if (target && target.matches('input, select, textarea, [contenteditable="true"]')) return;
      if (event.key === '/' || (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey))) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [bookDialogOpen, detailSession]);

  // Sync secondary detail dialog modal state.
  useEffect(() => {
    const dialog = detailDialogRef.current;
    if (!dialog) return;
    if (detailSession) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute('open', '');
          }
        } else {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        try {
          dialog.close();
        } catch {
          dialog.removeAttribute('open');
        }
      } else {
        dialog.removeAttribute('open');
      }
      detailReturnRef.current?.focus({ preventScroll: true });
      detailReturnRef.current = null;
    }
  }, [detailSession]);

  const switchView = useCallback(
    (nextView: TalmoViewId) => {
      if (nextView === view) return;
      if (stageRef.current && !reducedMotion) {
        pendingFlipRectsRef.current = captureChildRects(stageRef.current);
      }
      setView(nextView);
    },
    [view, reducedMotion],
  );

  const switchBoardMode = useCallback(
    (nextMode: TalmoBoardMode) => {
      if (nextMode === boardMode) return;
      if (stageRef.current && !reducedMotion) {
        pendingFlipRectsRef.current = captureChildRects(stageRef.current);
      }
      setBoardMode(nextMode);
    },
    [boardMode, reducedMotion],
  );

  const activeDay = view === 'studio' ? TALMO_STUDIO_DAY : selectedDay;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const daySessions = useMemo(
    () => sessions.filter((item) => item.day === activeDay),
    [sessions, activeDay],
  );

  const visibleStaff = useMemo(
    () =>
      TALMO_PEOPLE.filter((person) =>
        view === 'studio'
          ? scope === 'all' || person.id === 'maren'
          : discipline === 'all' || person.discipline === discipline,
      ),
    [view, scope, discipline],
  );

  const visibleSessions = useMemo(() => {
    const allowedIds = new Set(visibleStaff.map((p) => p.id));
    return daySessions.filter((session) => {
      if (!allowedIds.has(session.person)) return false;
      if (!normalizedQuery) return true;
      const owner = PEOPLE_BY_ID.get(session.person);
      const hay = [
        session.title,
        session.project ?? '',
        owner?.name ?? '',
        TALMO_KIND_LABELS[session.kind],
        TALMO_STATUS_LABELS[session.status],
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [daySessions, visibleStaff, normalizedQuery]);

  const marenUpcoming = useMemo(
    () =>
      sessions
        .filter(
          (s) =>
            s.day === TALMO_STUDIO_DAY &&
            s.person === 'maren' &&
            s.start >= TALMO_STUDIO_TIME &&
            s.status !== 'done',
        )
        .sort((a, b) => a.start - b.start),
    [sessions],
  );

  const bookedWeekHours = useMemo(() => sumSessionHours(sessions), [sessions]);
  const weekCapacityPct = Math.round((bookedWeekHours / TALMO_WEEK_CAPACITY) * 100);
  const lastThreeWeeksFees = useMemo(
    () =>
      formatTalmoFees(
        TALMO_REPORT_RECORDS.slice(-3).reduce((total, row) => total + row.fees, 0),
      ),
    [],
  );

  const handleShiftSession = useCallback(
    (taskId: string, deltaMinutes: number) => {
      const result = applyCascadingShift(sessions, taskId, deltaMinutes);
      if (result.delta === 0) return;
      setHistory((prev) => pushGanttHistory(prev, { label: result.rootTitle, sessions }));
      setSessions(result.sessions);
      const linkedCount = result.changes.length - 1;
      const msg = `${result.rootTitle} → ${formatTimeMinutes(result.changes[0]!.to)}${
        linkedCount > 0 ? ` · ${linkedCount} linked ${linkedCount === 1 ? 'session' : 'sessions'} moved` : ''
      }`;
      setToastMessage(msg);
      setToastVisible(true);
    },
    [sessions],
  );

  const handleBookSubmit = useCallback(
    (newSession: GanttSession) => {
      setHistory((prev) => pushGanttHistory(prev, { label: newSession.title, sessions }));
      setSessions((prev) => [...prev, newSession]);
      setBookDialogOpen(false);
      setSearchQuery('');
      setScope('all');
      setDiscipline('all');
      setSelectedDay(newSession.day);
      if (view === 'reports' || newSession.day !== TALMO_STUDIO_DAY) {
        switchView('planner');
      }
      const dayShort = TALMO_DAYS[newSession.day]?.[0] ?? 'Tue';
      setToastMessage(`${newSession.title} booked · ${dayShort} ${formatTimeMinutes(newSession.start)}`);
      setToastVisible(true);
    },
    [sessions, view, switchView],
  );

  const handleUndo = useCallback(() => {
    const { stack, restored } = undoGanttHistory(history, sessions);
    if (!restored) return;
    setHistory(stack);
    setSessions(restored.sessions);
    setToastMessage(`Undone · ${restored.label}`);
    if (stack.past.length === 0) {
      setToastVisible(false);
    }
  }, [history, sessions]);

  const upcomingPrimary = marenUpcoming[0] ?? null;
  const upcomingLater = marenUpcoming.slice(1);
  const upcomingDelayDisabled = upcomingPrimary
    ? computeShiftBounds(sessions, upcomingPrimary.id).latest < GANTT_QUARTER
    : true;

  const dayMeta = TALMO_DAYS[selectedDay] ?? TALMO_DAYS[1]!;
  const dayBookedHours = sumSessionHours(daySessions);
  const dayAvailability = useMemo(() => {
    const earliest =
      selectedDay === TALMO_STUDIO_DAY
        ? Math.ceil(TALMO_STUDIO_TIME / GANTT_QUARTER) * GANTT_QUARTER
        : GANTT_DAY_START;
    return TALMO_PEOPLE.map((person) => {
      const assigned = daySessions.filter((s) => s.person === person.id);
      const remaining = 480 - sumSessionHours(assigned) * 60;
      const gap =
        remaining < 60 ? null : findEarliestGap(sessions, selectedDay, person.id, earliest, 60);
      return { person, remaining, gap };
    })
      .filter((item): item is { person: (typeof TALMO_PEOPLE)[number]; remaining: number; gap: readonly [number, number] } => Boolean(item.gap))
      .sort((a, b) => b.remaining - a.remaining)
      .slice(0, 3);
  }, [daySessions, sessions, selectedDay]);

  const pageTitle = view === 'studio' ? 'Studio' : view === 'planner' ? 'Planner' : 'Reports';
  const pageDescription =
    view === 'studio'
      ? `Tuesday, 17 November · ${marenUpcoming.length} ${marenUpcoming.length === 1 ? 'session' : 'sessions'} left for Maren`
      : view === 'planner'
        ? plannerTagline
        : reportsTagline;

  const weekStampText = useMemo(() => {
    if (view !== 'reports') return '16–20 November 2026';
    const slice = TALMO_REPORT_RECORDS.slice(-reportWeeks);
    return `${slice[0]!.dateLabel}–${slice[slice.length - 1]!.dateLabel} 2026`;
  }, [view, reportWeeks]);

  const effectiveBoardMode: TalmoBoardMode = view === 'studio' ? 'timeline' : boardMode;

  return (
    <div className="tm-shell">
      <TalmoSvgSprites />
      <div
        className="tm-workspace"
        data-eu-id={euId}
        data-eu-role="application"
        data-eu-mutable="SLOT_ONLY"
        data-low-gpu={String(Boolean(lowGpu))}
      >
        <header className="tm-header" data-eu-id="eu_L1_tm_header" data-eu-mutable="OPEN">
          <div className="tm-brand" data-eu-id="eu_L2_tm_brand" data-eu-mutable="OPEN">
            <span className="tm-brand-mark">
              <svg className="tm-icon" aria-hidden="true">
                <use href="#tm-icon-mark" />
              </svg>
            </span>
            <span>
              <span className="tm-brand-word">{studioName}</span>
              <span className="tm-brand-caption">{studioCaption}</span>
            </span>
          </div>

          <nav
            className="tm-segmented tm-view-tabs"
            id="view-tabs"
            aria-label="Workspace views"
            data-eu-id="eu_L2_tm_view_tabs"
            data-eu-mutable="OPEN"
          >
            {(
              [
                { id: 'studio', label: 'Studio', icon: '#tm-icon-grid' },
                { id: 'planner', label: 'Planner', icon: '#tm-icon-clock' },
                { id: 'reports', label: 'Reports', icon: '#tm-icon-chart' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                data-view={tab.id}
                data-view-choice={tab.id}
                aria-current={view === tab.id ? 'page' : undefined}
                onClick={() => switchView(tab.id)}
              >
                <svg className="tm-icon" aria-hidden="true">
                  <use href={tab.icon} />
                </svg>
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="tm-header-actions">
            <label
              className="tm-search"
              data-eu-id="eu_L2_tm_search"
              data-eu-mutable="OPEN"
              data-state={normalizedQuery ? 'filtered' : 'all'}
              data-filled={searchQuery ? 'true' : 'false'}
            >
              <svg className="tm-icon" aria-hidden="true">
                <use href="#tm-icon-search" />
              </svg>
              <span className="tm-sr-only">Search sessions</span>
              <input
                ref={searchInputRef}
                id="tm-session-search"
                type="search"
                autoComplete="off"
                aria-controls="planner-board"
                value={searchQuery}
                onChange={(event) => {
                  const next = event.target.value;
                  setSearchQuery(next);
                  if (view === 'reports' && next.trim()) {
                    switchView('planner');
                  }
                }}
              />
              <span className="tm-search-cue" aria-hidden="true">
                Search sessions
              </span>
              <kbd className="tm-kbd" aria-hidden="true">
                /
              </kbd>
            </label>

            <button
              className="tm-icon-button tm-theme-toggle"
              id="tm-theme-toggle"
              type="button"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              aria-pressed={theme === 'dark'}
              data-state={theme}
              data-fsm-state={theme}
              data-eu-id="eu_L2_tm_theme_toggle"
              data-eu-mutable="OPEN"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            >
              <svg className="tm-icon tm-theme-night" aria-hidden="true">
                <use href="#tm-icon-moon" />
              </svg>
              <svg className="tm-icon tm-theme-day" aria-hidden="true">
                <use href="#tm-icon-sun" />
              </svg>
            </button>

            <button
              ref={bookTriggerRef}
              className="tm-button primary tm-book-trigger"
              id="tm-book-trigger"
              type="button"
              aria-haspopup="dialog"
              aria-controls="tm-book-dialog"
              aria-expanded={bookDialogOpen}
              data-state={bookDialogOpen ? 'open' : 'closed'}
              data-eu-id="eu_L2_tm_book_trigger"
              data-eu-mutable="OPEN"
              onClick={() => setBookDialogOpen(true)}
            >
              <svg className="tm-icon" aria-hidden="true">
                <use href="#tm-icon-plus" />
              </svg>
              Book session
            </button>
          </div>
        </header>

        <main
          ref={stageRef}
          className="tm-stage"
          id="stage"
          data-eu-id="eu_L1_tm_stage"
          data-eu-mutable="OPEN"
          data-state={theme}
          data-fsm-state={theme}
          data-view={view}
        >
          <div className="tm-page-head">
            <div>
              <h1 id="page-title">{pageTitle}</h1>
              <p className="tm-page-description" id="page-description">
                {pageDescription}
              </p>
            </div>

            <div className="tm-page-meta">
              <div className="tm-palette-pills" role="group" aria-label="Studio color palette">
                {TALMO_PALETTE_ORDER.map((id) => {
                  const meta = TALMO_PALETTES[id];
                  const active = palette === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      className="tm-palette-btn"
                      data-palette-choice={id}
                      aria-pressed={active}
                      onClick={() => setPalette(id)}
                    >
                      <span
                        className="tm-palette-swatch"
                        style={{ backgroundColor: theme === 'dark' ? meta.darkAccent : meta.lightAccent }}
                        aria-hidden="true"
                      />
                      {meta.label.split(' ')[0]}
                    </button>
                  );
                })}
              </div>

              <span className="tm-week-stamp">
                <svg className="tm-icon" aria-hidden="true">
                  <use href="#tm-icon-calendar" />
                </svg>
                <span id="week-stamp">{weekStampText}</span>
              </span>
            </div>
          </div>

          <section
            className="tm-metrics"
            id="studio-metrics"
            aria-label="Studio metrics"
            data-eu-id="eu_L2_tm_kpi_strip"
            data-eu-mutable="LOCKED"
            hidden={view !== 'studio'}
          >
            <article className="tm-metric tm-inverse">
              <p className="tm-metric-label">
                Booked this week
                <svg className="tm-icon" aria-hidden="true">
                  <use href="#tm-icon-clock" />
                </svg>
              </p>
              <p className="tm-metric-value">
                <span id="booked-hours">{Number(bookedWeekHours.toFixed(1))}</span>
                <small> / 240h</small>
              </p>
              <div className="tm-metric-foot tm-capacity-line">
                <div className="tm-capacity-track" aria-hidden="true">
                  <span
                    className="tm-capacity-fill"
                    style={{ width: `${Math.min(100, weekCapacityPct)}%` }}
                  />
                </div>
                <span id="capacity-share">{`${weekCapacityPct}%`}</span>
              </div>
            </article>
            <article className="tm-metric">
              <p className="tm-metric-label">
                Open tasks
                <svg className="tm-icon" aria-hidden="true">
                  <use href="#tm-icon-layers" />
                </svg>
              </p>
              <p className="tm-metric-value">17</p>
              <p className="tm-metric-foot">
                <span className="tm-status-dot" />5 for review · 0 late
              </p>
            </article>
            <article className="tm-metric">
              <p className="tm-metric-label">
                Files this week
                <svg className="tm-icon" aria-hidden="true">
                  <use href="#tm-icon-file" />
                </svg>
              </p>
              <p className="tm-metric-value">14</p>
              <p className="tm-metric-foot">145.6 MB uploaded</p>
            </article>
            <article className="tm-metric">
              <p className="tm-metric-label">
                Fees, last 3 weeks
                <svg className="tm-icon" aria-hidden="true">
                  <use href="#tm-icon-fees" />
                </svg>
              </p>
              <p className="tm-metric-value" id="studio-fees">
                {lastThreeWeeksFees}
              </p>
              <p className="tm-metric-foot">Invoiced across the studio</p>
            </article>
          </section>

          <div className="tm-planner-tools" id="planner-tools" hidden={view !== 'planner'}>
            <div className="tm-segmented tm-day-picker" id="week-days" role="group" aria-label="Workweek">
              {TALMO_DAYS.map(([short, full, dateNum], idx) => {
                const dayHrs = sumSessionHours(sessions.filter((s) => s.day === idx));
                const fillPct = Math.min(100, (dayHrs / TALMO_DAY_CAPACITY) * 100);
                return (
                  <button
                    key={short}
                    type="button"
                    data-day={String(idx)}
                    aria-label={`${full} ${dateNum} November`}
                    aria-pressed={selectedDay === idx}
                    onClick={() => setSelectedDay(idx)}
                  >
                    <span>{short}</span>
                    <strong>{dateNum}</strong>
                    <span className="tm-day-meter" aria-hidden="true">
                      <span style={{ width: `${fillPct.toFixed(1)}%` }} />
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="tm-planner-filters">
              <div className="tm-filter-pills" id="discipline-filter" role="group" aria-label="Disciplines">
                {DISCIPLINES.map((item) => (
                  <button
                    key={item}
                    className="tm-button"
                    type="button"
                    data-discipline={item}
                    aria-pressed={discipline === item}
                    onClick={() => setDiscipline(item)}
                  >
                    {item === 'all' ? 'Everyone' : item}
                  </button>
                ))}
              </div>
              <div className="tm-segmented tm-plan-mode" id="plan-mode" role="group" aria-label="Schedule layout">
                <button
                  type="button"
                  data-mode="timeline"
                  aria-pressed={boardMode === 'timeline'}
                  onClick={() => switchBoardMode('timeline')}
                >
                  <svg className="tm-icon" aria-hidden="true">
                    <use href="#tm-icon-timeline" />
                  </svg>
                  Timeline
                </button>
                <button
                  type="button"
                  data-mode="agenda"
                  aria-pressed={boardMode === 'agenda'}
                  onClick={() => switchBoardMode('agenda')}
                >
                  <svg className="tm-icon" aria-hidden="true">
                    <use href="#tm-icon-list" />
                  </svg>
                  Agenda
                </button>
              </div>
            </div>
          </div>

          <div className="tm-schedule-grid" id="schedule-grid" hidden={view === 'reports'}>
            <DependencyGanttBoard
              embedded
              euId="eu_L2_tm_planner_board"
              title={view === 'studio' ? 'Today on the floor' : `${dayMeta[1]} schedule`}
              mode={effectiveBoardMode}
              expanded={view === 'planner'}
              showDependencies
              members={visibleStaff}
              sessions={visibleSessions}
              allDaySessions={daySessions}
              nowMinutes={activeDay === TALMO_STUDIO_DAY ? TALMO_STUDIO_TIME : null}
              emptyMessage={normalizedQuery ? 'No sessions match this search.' : 'No sessions scheduled.'}
              boardState={normalizedQuery ? 'filtered' : 'all'}
              reducedMotion={reducedMotion}
              lowGpu={lowGpu}
              onShiftSession={handleShiftSession}
              onSelectSession={(session, trigger) => {
                detailReturnRef.current = trigger;
                setDetailSession(session);
              }}
              headerActions={
                view === 'studio' ? (
                  <div className="tm-board-actions" id="studio-board-actions">
                    <div className="tm-segmented" id="studio-filter" role="group" aria-label="Studio schedule">
                      <button
                        type="button"
                        data-studio-filter="all"
                        aria-pressed={scope === 'all'}
                        onClick={() => setScope('all')}
                      >
                        Everyone
                      </button>
                      <button
                        type="button"
                        data-studio-filter="mine"
                        aria-pressed={scope === 'mine'}
                        onClick={() => setScope('mine')}
                      >
                        Mine
                      </button>
                    </div>
                    <button
                      className="tm-icon-button"
                      id="open-planner"
                      type="button"
                      aria-label="Open full planner"
                      onClick={() => {
                        setSelectedDay(TALMO_STUDIO_DAY);
                        switchView('planner');
                      }}
                    >
                      <svg className="tm-icon" aria-hidden="true">
                        <use href="#tm-icon-arrow" />
                      </svg>
                    </button>
                  </div>
                ) : null
              }
            />

            <aside
              className="tm-right-panel"
              id="right-panel"
              aria-label="Studio agenda and availability"
              data-eu-id="eu_L2_tm_next_up"
              data-eu-mutable="LOCKED"
            >
              <section
                className="tm-card tm-inverse tm-next-card"
                id="next-card"
                aria-labelledby="next-heading"
                hidden={view !== 'studio'}
              >
                <header className="tm-next-heading">
                  <div>
                    <h2 id="next-heading">Next up</h2>
                    <p className="tm-section-caption">Your day, Maren</p>
                  </div>
                  <span className="tm-live-dot" aria-hidden="true" />
                </header>

                {upcomingPrimary ? (
                  <div className="tm-next-feature" id="next-feature">
                    <span className="tm-next-countdown" id="next-countdown">
                      {(() => {
                        const wait = upcomingPrimary.start - TALMO_STUDIO_TIME;
                        if (wait <= 0) return 'Starting now';
                        return wait < 60
                          ? `In ${wait} min`
                          : `In ${Math.floor(wait / 60)}h ${wait % 60}m`;
                      })()}
                    </span>
                    <h3 className="tm-next-title" id="next-title">
                      {upcomingPrimary.title}
                    </h3>
                    <p className="tm-next-meta">
                      <svg className="tm-icon" aria-hidden="true">
                        <use href="#tm-icon-clock" />
                      </svg>
                      <time id="next-time">{formatSessionRange(upcomingPrimary)}</time>
                      {upcomingPrimary.project && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span id="next-project">{upcomingPrimary.project}</span>
                        </>
                      )}
                    </p>
                    <div className="tm-next-actions">
                      <div className="tm-attendees" id="next-attendees" aria-label="Attendees">
                        {(upcomingPrimary.id === 'library-review'
                          ? ['maren', 'kira', 'theo']
                          : [upcomingPrimary.person]
                        ).map((memberId) => {
                          const p = PEOPLE_BY_ID.get(memberId);
                          return (
                            <span key={memberId} className="tm-avatar" aria-hidden="true">
                              {p?.initials ?? 'TM'}
                            </span>
                          );
                        })}
                      </div>
                      <div className="tm-next-buttons">
                        <button
                          className="tm-button quiet-action"
                          id="delay-next"
                          type="button"
                          disabled={upcomingDelayDisabled}
                          onClick={() => handleShiftSession(upcomingPrimary.id, GANTT_QUARTER)}
                        >
                          +15 min
                        </button>
                        <button
                          className="tm-button light-action"
                          id="open-next"
                          type="button"
                          aria-haspopup="dialog"
                          onClick={(event) => {
                            detailReturnRef.current = event.currentTarget;
                            setDetailSession(upcomingPrimary);
                          }}
                        >
                          Open
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="tm-section-caption" id="next-empty">
                    No more sessions today.
                  </p>
                )}

                {upcomingLater.length > 0 && (
                  <div id="later-agenda">
                    <h3 className="tm-later-heading">After that</h3>
                    <div id="later-list">
                      {upcomingLater.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className="tm-later-item"
                          aria-haspopup="dialog"
                          onClick={(event) => {
                            detailReturnRef.current = event.currentTarget;
                            setDetailSession(item);
                          }}
                        >
                          <time>{formatTimeMinutes(item.start)}</time>
                          <span>
                            <strong className="tm-later-title">{item.title}</strong>
                            <small className="tm-later-project">
                              {item.project ?? PEOPLE_BY_ID.get(item.person)?.discipline ?? 'Studio'}
                            </small>
                          </span>
                          <svg className="tm-icon" aria-hidden="true">
                            <use href="#tm-icon-chevron" />
                          </svg>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              <section
                className="tm-card tm-summary-card"
                id="summary-card"
                aria-labelledby="summary-heading"
                hidden={view !== 'planner'}
              >
                <h2 id="summary-heading">{`${dayMeta[0]} in numbers`}</h2>
                <p className="tm-section-caption" id="summary-date">
                  {`${dayMeta[2]} November`}
                </p>
                <div className="tm-stats-total">
                  <dl>
                    <dt>Hours booked</dt>
                    <dd id="summary-hours">{formatTalmoHours(dayBookedHours)}</dd>
                  </dl>
                  <p id="summary-capacity">
                    {`of ${TALMO_DAY_CAPACITY}h capacity (${Math.round((dayBookedHours / TALMO_DAY_CAPACITY) * 100)}%)`}
                  </p>
                </div>
                <dl className="tm-stats-grid">
                  <div className="tm-stat">
                    <dt>Sessions</dt>
                    <dd>{daySessions.length}</dd>
                  </div>
                  <div className="tm-stat">
                    <dt>Site visits</dt>
                    <dd>{daySessions.filter((s) => s.kind === 'site').length}</dd>
                  </div>
                  <div className="tm-stat">
                    <dt>Reviews</dt>
                    <dd>{daySessions.filter((s) => s.kind === 'review').length}</dd>
                  </div>
                  <div className="tm-stat">
                    <dt>Penciled</dt>
                    <dd>{daySessions.filter((s) => s.status === 'penciled').length}</dd>
                  </div>
                </dl>
              </section>

              <section
                className="tm-card tm-summary-card"
                id="availability-card"
                aria-labelledby="availability-heading"
                hidden={view !== 'planner'}
              >
                <h2 id="availability-heading">Still has room</h2>
                <p className="tm-section-caption">{`Open slots on ${dayMeta[1]}`}</p>
                <ul className="tm-availability">
                  {dayAvailability.length > 0 ? (
                    dayAvailability.map(({ person, remaining, gap }) => (
                      <li key={person.id}>
                        <span
                          className={`tm-avatar ${person.discipline.toLowerCase()}`}
                          aria-hidden="true"
                        >
                          {person.initials}
                        </span>
                        <span>
                          <strong>{person.name}</strong>
                          <small>
                            {`${formatTimeMinutes(gap[0])}–${formatTimeMinutes(Math.min(gap[1], gap[0] + remaining))}`}
                          </small>
                        </span>
                      </li>
                    ))
                  ) : (
                    <li>No open blocks of an hour or more.</li>
                  )}
                </ul>
              </section>
            </aside>
          </div>

          <TalmoReportsPanel
            hidden={view !== 'reports'}
            metric={reportMetric}
            weeks={reportWeeks}
            onChangeMetric={setReportMetric}
            onChangeWeeks={setReportWeeks}
          />
        </main>

        <footer className="tm-status-strip" data-eu-id="eu_L1_tm_toast" data-eu-mutable="OPEN">
          <span>6 studio members</span>
          <span>London · GMT</span>
          <span className="tm-sr-only" role="status">
            {toastMessage}
          </span>
          {toastVisible && (
            <div className="tm-toast-bar" id="toast-bar">
              <svg className="tm-icon" aria-hidden="true">
                <use href="#tm-icon-check" />
              </svg>
              <strong id="toast-message">{toastMessage}</strong>
              {history.past.length > 0 && (
                <button className="tm-button" id="undo-button" type="button" onClick={handleUndo}>
                  Undo
                </button>
              )}
            </div>
          )}
        </footer>

        <TalmoBookDialog
          open={bookDialogOpen}
          defaultDay={activeDay}
          sessions={sessions}
          triggerRef={bookTriggerRef}
          onClose={() => setBookDialogOpen(false)}
          onSubmitSession={handleBookSubmit}
        />

        <dialog
          ref={detailDialogRef}
          id="tm-detail-dialog"
          className="tm-dialog"
          aria-labelledby="tm-detail-title"
          onCancel={(event) => {
            event.preventDefault();
            setDetailSession(null);
          }}
        >
          <header className="tm-modal-head">
            <h2 className="tm-modal-title" id="tm-detail-title">
              {detailSession?.title ?? ''}
            </h2>
            <button
              className="tm-icon-button"
              type="button"
              aria-label="Close session details"
              onClick={() => setDetailSession(null)}
            >
              <svg className="tm-icon" aria-hidden="true">
                <use href="#tm-icon-close" />
              </svg>
            </button>
          </header>
          {detailSession && (
            <dl className="tm-detail-list">
              <dt>Member</dt>
              <dd>{PEOPLE_BY_ID.get(detailSession.person)?.name ?? detailSession.person}</dd>
              <dt>Day</dt>
              <dd>{`${TALMO_DAYS[detailSession.day]?.[1] ?? 'Tuesday'} ${TALMO_DAYS[detailSession.day]?.[2] ?? 17} November`}</dd>
              <dt>Time</dt>
              <dd>{formatSessionRange(detailSession)}</dd>
              <dt>Status</dt>
              <dd>{TALMO_STATUS_LABELS[detailSession.status]}</dd>
              <dt>Activity</dt>
              <dd>{TALMO_KIND_LABELS[detailSession.kind]}</dd>
              {detailSession.project && (
                <>
                  <dt>Project</dt>
                  <dd>{detailSession.project}</dd>
                </>
              )}
              {detailSession.follows && (
                <>
                  <dt>Follows</dt>
                  <dd>{sessions.find((s) => s.id === detailSession.follows)?.title ?? detailSession.follows}</dd>
                </>
              )}
              {(() => {
                const followers = collectDescendants(sessions, detailSession.id).slice(1);
                return followers.length > 0 ? (
                  <>
                    <dt>Linked sessions</dt>
                    <dd>{followers.map((s) => s.title).join(', ')}</dd>
                  </>
                ) : null;
              })()}
            </dl>
          )}
        </dialog>
      </div>
    </div>
  );
}

export default TalmoStudioWorkspace;
