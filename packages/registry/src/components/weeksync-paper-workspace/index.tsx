import React, { useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { RefractiveGlassDock, SlidingSegmentedControl } from '../refractive-glass-dock/index.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { WEEKSYNC_LAYOUTS, WEEKSYNC_PALETTE_ORDER, WEEKSYNC_PALETTES } from './weeksync-theme.js';
import { WEEKSYNC_NARRATIVE, WEEKSYNC_ROUTES, type Route,
  WEEKLY_LIMIT, WEEKSYNC_BLOCKS, WEEKSYNC_DAYS, WEEKSYNC_MEMBERS, WEEKSYNC_PROJECTS, scheduledHours, downloadWeeksyncSchedule,
  type MemberId, type Project, type TimeBlock } from './weeksync-data.js';
import { WEEKSYNC_STYLES_CSS } from './styles.js';

const useBrowserLayout = typeof document === 'undefined' ? useEffect : useLayoutEffect;

export interface WeeksyncPaperWorkspaceProps {
  readonly euId?: string;
  readonly theme?: string;
  readonly palette?: string;
  readonly layout?: string;
  readonly semanticContent?: SemanticContentPayload;
  readonly reducedMotion?: boolean;
  readonly lowGpu?: boolean;
}

function readChoice<T extends string>(choices: readonly T[], value: unknown): T | undefined {
  return choices.find((choice) => choice === value);
}

function useWorkspace(props: WeeksyncPaperWorkspaceProps) {
  const stage = useRef<HTMLElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);
  const previous = useRef(props);
  const reducedMotion = useReducedMotion(props.reducedMotion || undefined);
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(props.theme) ? props.theme : 'light');
  const [palette, setPalette] = useState(readChoice(WEEKSYNC_PALETTE_ORDER, props.palette) ?? WEEKSYNC_PALETTE_ORDER[0]);
  const [layout, setLayout] = useState(readChoice(WEEKSYNC_LAYOUTS, props.layout) ?? WEEKSYNC_LAYOUTS[0]);

  useInsertionEffect(() => {
    if (typeof document === 'undefined' || document.getElementById('kaiwu-weeksync-styles')) return;
    const sheet = document.createElement('style');
    sheet.id = 'kaiwu-weeksync-styles';
    sheet.textContent = WEEKSYNC_STYLES_CSS;
    document.head.prepend(sheet);
  }, []);

  function changeLayout(next: typeof layout) {
    if (next === layout) return;
    const element = board.current;
    cancelFlipAnimations(element);
    firstRects.current = element && !reducedMotion ? captureChildRects(element) : null;
    setLayout(next);
  }

  useBrowserLayout(() => {
    const before = previous.current;
    if (props.theme !== before.theme && isThemeMode(props.theme)) setTheme(props.theme);
    const nextPalette = readChoice(WEEKSYNC_PALETTE_ORDER, props.palette);
    if (props.palette !== before.palette && nextPalette) setPalette(nextPalette);
    const nextLayout = readChoice(WEEKSYNC_LAYOUTS, props.layout);
    if (props.layout !== before.layout && nextLayout) changeLayout(nextLayout);
    previous.current = props;
  }, [props.theme, props.palette, props.layout]);

  useBrowserLayout(() => {
    const element = board.current;
    applyDocumentThemeState(stage.current?.ownerDocument, { theme, palette, layout });
    const before = firstRects.current;
    firstRects.current = null;
    if (reducedMotion) cancelFlipAnimations(element);
    else if (element && before) playFlipFromRects(element, before, { durationMs: 200, easingCssVar: '--ws-ease', reducedMotion });
  }, [theme, palette, layout, reducedMotion]);

  useEffect(() => {
    const element = board.current;
    return () => cancelFlipAnimations(element);
  }, []);

  function narrative(key: keyof typeof WEEKSYNC_NARRATIVE) {
    const value = props.semanticContent?.narrativeAtoms['ws.narrative.' + key];
    return typeof value === 'string' && value.trim() ? value : WEEKSYNC_NARRATIVE[key];
  }
  return { stage, board, theme, setTheme, palette, setPalette, layout, changeLayout, reducedMotion, narrative };
}

function Glyph({ path }: { path: string }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>;
}

function Rail({ route, navigate, reducedMotion, lowGpu, hours }: {
  route: Route; navigate: (route: Route) => void; reducedMotion: boolean; lowGpu?: boolean; hours: number;
}) {
  return <RefractiveGlassDock className="ws-rail" mode="icon-rail" euId="eu_L1_ws_nav" navEuId="eu_L2_ws_route_dock"
    ariaLabel="WeekSync Studio views" activeRouteId={route} reducedMotion={reducedMotion} lowGpu={lowGpu}
    physics={{ radiusPx: 74, maxScale: 1.26 }}
    brandSlot={<span className="ws-brand" aria-label="WeekSync Studio">WS</span>}
    footerSlot={<span className="ws-rail-load">{hours}h</span>}
    groups={[{ id: 'views', euId: 'eu_L3_ws_route_group', items: WEEKSYNC_ROUTES.map(({ id, label, tag }) => ({
      id, label, euId: 'eu_L4_ws_route_' + id, icon: tag,
    })) }]}
    onSelectRoute={(id) => {
      const next = WEEKSYNC_ROUTES.find((item) => item.id === id);
      if (next) navigate(next.id);
    }} />;
}

const layoutIcons = ['M3 4h18v16H3zM13 4v16', 'M3 4h18v16H3zM3 10h18', 'M3 4h7v6H3zM14 4h7v6h-7zM3 14h7v6H3zM14 14h7v6h-7z'];
function Appearance({ view }: { view: ReturnType<typeof useWorkspace> }) {
  return <div className="ws-appearance">
    <div role="group" aria-label="Workspace layout" className="ws-layouts">
      {WEEKSYNC_LAYOUTS.map((id, i) => <button type="button" key={id} data-layout-choice={id}
        aria-pressed={id === view.layout} aria-label={id + ' layout'} title={id + ' layout'}
        onClick={() => view.changeLayout(id)}><Glyph path={layoutIcons[i]!} /></button>)}
    </div>
    <div role="group" aria-label="Color palette" className="ws-palettes">
      {WEEKSYNC_PALETTE_ORDER.map((id) => <button type="button" key={id} data-palette-choice={id} aria-pressed={id === view.palette}
        title={WEEKSYNC_PALETTES[id].label} aria-label={WEEKSYNC_PALETTES[id].label} onClick={() => view.setPalette(id)}>
        <i style={{ backgroundColor: WEEKSYNC_PALETTES[id].light['--ws-accent'] }} /></button>)}
    </div>
    <button id="ws-theme-toggle" type="button" className="ws-mode" aria-pressed={view.theme === 'dark'}
      aria-label={view.theme === 'light' ? 'Use dark theme' : 'Use light theme'}
      onClick={() => view.setTheme(view.theme === 'light' ? 'dark' : 'light')}>
      <Glyph path={view.theme === 'light' ? 'M20 14a8 8 0 0 1-10-10 9 9 0 1 0 10 10Z' :
        'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0-5v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2'} />
    </button>
  </div>;
}

function useFeedback() {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);
  function show() {
    if (!dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    setOpen(true);
    dialog.current.querySelector<HTMLElement>('[data-initial-focus]')?.focus();
  }
  function restore() {
    if (dialog.current?.open) return;
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  function close() {
    dialog.current?.close();
    restore();
  }
  return { dialog, trigger, open, show, close, restore, toast, notify: (message: string) => setToast({ message }) };
}

function Editor({ feedback, title, children, submit }: {
  feedback: ReturnType<typeof useFeedback>; title: string; children: React.ReactNode;
  submit: (event: React.FormEvent<HTMLFormElement>) => void;
}) {
  return <dialog ref={feedback.dialog} id="ws-dialog" data-eu-id="eu_L1_ws_dialog" className="ws-dialog"
    aria-modal="true" aria-labelledby="ws-dialog-title" onClose={feedback.restore}
    onCancel={(event) => { event.preventDefault(); feedback.close(); }}
    onKeyDown={(event) => {
      if (event.key !== 'Tab') return;
      const panel = event.currentTarget;
      const items = panel.querySelectorAll<HTMLElement>('button:enabled, input:enabled, select:enabled, textarea:enabled');
      const first = items[0], last = items[items.length - 1];
      if (panel.ownerDocument.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }}>
    <div className="ws-card-head"><h2 id="ws-dialog-title">{title}</h2>
      <button id="ws-dialog-close" type="button" onClick={feedback.close}>Close</button></div>
    <form onSubmit={submit}>{children}</form>
  </dialog>;
}

function LoadMeter({ hours, member }: { hours: number; member: string }) {
  const difference = WEEKLY_LIMIT - hours;
  return <div className="ws-load" data-overload={difference < 0}>
    <strong>{hours}h of {WEEKLY_LIMIT}h</strong>
    <progress max={WEEKLY_LIMIT} value={Math.min(hours, WEEKLY_LIMIT)} aria-label={member + ' weekly load'} />
    <span>{Math.abs(difference)}h {difference < 0 ? 'over' : 'open'}</span>
  </div>;
}

function ScheduleGrid({ blocks, filter, day, add, remove }: {
  blocks: readonly TimeBlock[]; filter: Project | 'All'; day: number | null;
  add: (member: MemberId, day: number) => void; remove: (block: TimeBlock) => void;
}) {
  const days = WEEKSYNC_DAYS.map((label, index) => ({ index, label })).filter((d) => day === null || d.index === day);
  return <div className="ws-grid" role="group" aria-label="Member schedule" data-eu-id="eu_L3_ws_planner_grid" data-daily={day !== null}>
    <div className="ws-grid-head"><span>Studio Member</span>{days.map((d) => <span key={d.index}>{d.label}</span>)}<span>Weekly Load</span></div>
    <div className="ws-rows" data-eu-id="eu_L4_ws_schedule_rows" data-filter={filter}>
      {WEEKSYNC_MEMBERS.map((member) => {
        const assigned = blocks.filter((block) => block.member === member.id);
        return <section key={member.id} className="ws-row" data-member={member.id} aria-label={member.name}>
          <div className="ws-member"><h3>{member.name}</h3><p>{member.role} · {WEEKLY_LIMIT}h</p></div>
          {days.map(({ index, label }) => <div className="ws-day" key={index} data-day={index} aria-label={label}>
            <span className="ws-day-label">{label}</span>
            {assigned.filter((block) => block.day === index && (filter === 'All' || block.project === filter)).map((block) =>
              <div key={block.id} className="ws-block" data-project={block.project}>
                <div><strong>{block.title}</strong><span>{block.project} · {block.hours}h</span></div>
                <button type="button" data-del-id={block.id} aria-label={'Remove ' + block.title} onClick={() => remove(block)}>×</button>
              </div>)}
            <button type="button" className="ws-add" data-add-member={member.id} data-add-day={index}
              aria-label={'Add 4h for ' + member.name + ' on ' + label} onClick={() => add(member.id, index)}>+ 4h</button>
          </div>)}
          <LoadMeter hours={scheduledHours(assigned)} member={member.name} />
        </section>;
      })}
    </div>
  </div>;
}

export function WeeksyncPaperWorkspace(props: WeeksyncPaperWorkspaceProps = {}): React.ReactElement {
  const view = useWorkspace(props);
  const feedback = useFeedback();
  const [route, setRoute] = useState<Route>(props.layout === 'days' ? 'days' : 'weeks');
  const [blocks, setBlocks] = useState<readonly TimeBlock[]>(WEEKSYNC_BLOCKS);
  const [filter, setFilter] = useState<Project | 'All'>('All');
  const [day, setDay] = useState(0);
  const nextId = useRef(WEEKSYNC_BLOCKS.length + 1);
  const scoped = blocks.filter((block) => filter === 'All' || block.project === filter);
  const committed = scheduledHours(scoped);
  const capacity = WEEKSYNC_MEMBERS.length * WEEKLY_LIMIT;
  const daily = route === 'days';
  const inPlanner = route === 'weeks' || daily;

  useBrowserLayout(() => {
    setRoute((current) => current === 'weeks' || current === 'days'
      ? view.layout === 'days' ? 'days' : 'weeks'
      : current);
  }, [view.layout]);

  function navigate(next: Route) {
    if (next === 'days') view.changeLayout('days');
    if (next === 'weeks' && view.layout === 'days') view.changeLayout('weeks');
    setRoute(next);
  }
  function schedule(block: Omit<TimeBlock, 'id'>) {
    const record = { ...block, id: nextId.current++ };
    setBlocks((current) => [...current, record]);
    const name = WEEKSYNC_MEMBERS.find((m) => m.id === block.member)!.name;
    feedback.notify(`${block.hours}h scheduled for ${name} on ${WEEKSYNC_DAYS[block.day]}.`);
  }
  function remove(block: TimeBlock) {
    setBlocks((current) => current.filter((item) => item.id !== block.id));
    feedback.notify(`Removed ${block.title} · ${block.hours}h.`);
  }
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const member = WEEKSYNC_MEMBERS.find((m) => m.id === fields.get('member'));
    const project = WEEKSYNC_PROJECTS.find((p) => p === fields.get('project'));
    const selectedDay = Number(fields.get('day'));
    const title = String(fields.get('title') ?? '').trim();
    const hours = Number(fields.get('hours'));
    if (!member || !project || !title || !WEEKSYNC_DAYS[selectedDay] || !Number.isInteger(hours) || hours < 1 || hours > 12) return;
    schedule({ member: member.id, project, day: selectedDay, title, hours });
    if (filter !== 'All' && filter !== project) setFilter(project);
    setDay(selectedDay);
    if (!inPlanner) navigate('weeks');
    feedback.close();
    form.reset();
  }
  function exportRows() {
    const doc = view.stage.current?.ownerDocument;
    if (!doc) return;
    const records = daily ? scoped.filter((block) => block.day === day) : scoped;
    downloadWeeksyncSchedule(doc, filter, records);
    feedback.notify(`Exported ${records.length} scheduled blocks.`);
  }

  return <div className="ws-workspace" data-eu-id={props.euId ?? 'eu_L0_ws_workspace'}
    data-theme={view.theme} data-palette={view.palette} data-layout={view.layout}
    data-reduced-motion={view.reducedMotion} data-low-gpu={props.lowGpu ?? false}>
    <a className="ws-skip" href="#ws-stage">Skip to workspace</a>
    <Rail route={route} navigate={navigate} reducedMotion={view.reducedMotion} lowGpu={props.lowGpu} hours={committed} />
    <main className="ws-stage" data-eu-id="eu_L1_ws_stage" id="ws-stage" ref={view.stage}
      data-layout={view.layout} data-route={route} tabIndex={-1} aria-labelledby="ws-workspace-title">
      <div className="ws-content">
        <div className="ws-hero">
          <div className="ws-heading"><div className="ws-caption">Calm resource planning · 23–29 Nov</div>
            <h1 id="ws-workspace-title">{view.narrative('workspace_title')}</h1>
            <p>{view.narrative('week_summary')}</p></div>
          <div className="ws-collaborators" aria-label="Active collaborators">
            <span>Mia · editing Tue</span><span>Leo · reviewing Core</span><span>Sofia · synced</span>
          </div>
        </div>
        <div className="ws-board" ref={view.board}>
          <header className="ws-topbar" data-eu-id="eu_L2_ws_topbar">
            <div className="ws-week-title"><span className="ws-try">Try It</span>
              <h2>{daily ? WEEKSYNC_DAYS[day] + ' · Week 48' : 'Week 48 · 23–29 Nov'}</h2>
              <span className="ws-week-hint">Interactive paper sandbox</span>
            </div>
            <button type="button" className="ws-primary" ref={feedback.trigger} id="ws-schedule-trigger"
              data-eu-id="eu_L3_ws_dialog_trigger" aria-haspopup="dialog" aria-controls="ws-dialog"
              aria-expanded={feedback.open} onClick={feedback.show}>+ Schedule task</button>
          </header>
          <section className="ws-paper ws-planner" data-eu-id="eu_L2_ws_planner" hidden={!inPlanner}>
            <div className="ws-switch">
              <SlidingSegmentedControl euId="eu_L3_ws_view_switch" ariaLabel="Schedule granularity"
                options={[{ id: 'days', label: 'Days' }, { id: 'weeks', label: 'Weeks' }]} value={daily ? 'days' : 'weeks'}
                onChange={navigate} reducedMotion={view.reducedMotion} />
            </div>
            {daily && <div className="ws-day-picker" role="group" aria-label="Working day">
              {WEEKSYNC_DAYS.map((label, index) => <button type="button" key={label} aria-pressed={day === index}
                onClick={() => setDay(index)}>{label}</button>)}</div>}
            <ScheduleGrid blocks={blocks} filter={filter} day={daily ? day : null}
              add={(member, index) => schedule({ member, day: index, title: 'Focus sprint', hours: 4, project: filter === 'All' ? 'Brand' : filter })}
              remove={remove} />
            <div className="ws-toolbar" data-eu-id="eu_L3_ws_project_filter">
              <div className="ws-filters" role="group" aria-label="Project filter">
                {(['All', ...WEEKSYNC_PROJECTS] as const).map((p) => <button type="button" key={p} id={'ws-filter-' + p.toLowerCase()}
                  data-filter={p} aria-pressed={p === filter} onClick={() => setFilter(p)}>{p === 'All' ? 'All Projects' : p}</button>)}
              </div><button type="button" onClick={exportRows}>Export {daily ? 'Day' : 'Schedule'} CSV</button>
            </div>
          </section>

          <section className="ws-capacity" data-eu-id="eu_L2_ws_capacity" aria-label="Weekly capacity" hidden={route === 'notes'}>
            <div className="ws-kpi ws-committed" style={{ '--ws-capacity-label': JSON.stringify(' / ' + capacity + 'h') } as React.CSSProperties}>
              <ExactGlyphReel euId="eu_L3_ws_hours_reel" label="Committed hours" value={committed + 'h'}
                compact showControls={false} fontSizePx={24} reducedMotion={view.reducedMotion} lowGpu={props.lowGpu} />
              <p>{(100 * committed / capacity).toFixed(1)}% studio utilization</p>
            </div>
            <article className="ws-kpi" data-eu-id="eu_L3_ws_buffer_card"><h3>Open buffer</h3>
              <strong>{Math.max(0, capacity - committed)}h available</strong><p>{committed > capacity ? (committed - capacity) + 'h over capacity' : 'Across 3 studio members'}</p></article>
            <article className="ws-kpi" data-eu-id="eu_L3_ws_blocks_card"><h3>Active blocks</h3>
              <strong>{scoped.length} scheduled</strong><p>{filter === 'All' ? 'Click + on any cell to add 4h' : filter + ' · Week 48'}</p></article>
          </section>
          {route === 'team' && <section className="ws-paper ws-route-sheet"><span className="ws-caption">Week 48</span><h2>Team capacity</h2>
            <ul className="ws-team-list">{WEEKSYNC_MEMBERS.map((m) => <li key={m.id}><div><h3>{m.name}</h3><p>{m.role}</p></div>
              <LoadMeter hours={scheduledHours(blocks.filter((b) => b.member === m.id))} member={m.name} /></li>)}</ul>
          </section>}
          {route === 'notes' && <section className="ws-paper ws-route-sheet"><span className="ws-caption">Week 48</span><h2>Project handoffs</h2>
            {WEEKSYNC_PROJECTS.map((project) => {
              const plan = blocks.filter((b) => b.project === project).sort((a, b) => a.day - b.day || a.id - b.id);
              return <details key={project} open><summary>{project} · {scheduledHours(plan)}h</summary>
                <ul>{plan.map((b) => <li key={b.id}><span>{WEEKSYNC_DAYS[b.day]}</span> {b.title} · {WEEKSYNC_MEMBERS.find((m) => m.id === b.member)!.name}</li>)}</ul>
              </details>;
            })}
          </section>}
        </div>
      </div>
      <footer className="ws-page-footer"><Appearance view={view} /></footer>
    </main>
    <Editor feedback={feedback} title="Schedule a time block" submit={submit}>
      <label>Task title<input name="title" data-initial-focus required pattern={'.*\\S.*'} maxLength={160} /></label>
      <div className="ws-form-row"><label>Member<select name="member">{WEEKSYNC_MEMBERS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <label>Day<select name="day" key={day} defaultValue={day}>{WEEKSYNC_DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label></div>
      <div className="ws-form-row"><label>Project<select name="project" key={filter} defaultValue={filter === 'All' ? 'Brand' : filter}>
        {WEEKSYNC_PROJECTS.map((p) => <option key={p}>{p}</option>)}</select></label>
        <label>Hours<input name="hours" type="number" min="1" max="12" defaultValue="4" required /></label></div>
      <button type="submit" className="ws-primary">Schedule block</button>
    </Editor>
    <div data-eu-id="eu_L1_ws_toast" className="ws-toast" role="status" aria-live="polite"
      data-state={feedback.toast ? 'open' : 'closed'}>{feedback.toast?.message}</div>
  </div>;
}

export default WeeksyncPaperWorkspace;
