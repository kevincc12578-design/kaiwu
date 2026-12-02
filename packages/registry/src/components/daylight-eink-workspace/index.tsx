import React, { useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { RefractiveGlassDock } from '../refractive-glass-dock/index.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { DAYLIGHT_LAYOUTS, DAYLIGHT_PALETTE_ORDER, DAYLIGHT_PALETTES } from './daylight-theme.js';
import { DAYLIGHT_NARRATIVE, DAYLIGHT_ROUTES, type Route,
  DAYLIGHT_CATEGORIES, DAYLIGHT_FOCUS, DAYLIGHT_HEAT, DAYLIGHT_LEDGER, DAYLIGHT_PAGES, DAYLIGHT_WEEK, downloadDaylightLedger,
  type LedgerEntry, type NoteCategory } from './daylight-data.js';
import { DAYLIGHT_STYLES_CSS } from './styles.js';

const useBrowserLayout = typeof document === 'undefined' ? useEffect : useLayoutEffect;

export interface DaylightEinkWorkspaceProps {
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

function useWorkspace(props: DaylightEinkWorkspaceProps) {
  const stage = useRef<HTMLElement>(null);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);
  const previous = useRef(props);
  const reducedMotion = useReducedMotion(props.reducedMotion || undefined);
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(props.theme) ? props.theme : 'light');
  const [palette, setPalette] = useState(readChoice(DAYLIGHT_PALETTE_ORDER, props.palette) ?? DAYLIGHT_PALETTE_ORDER[0]);
  const [layout, setLayout] = useState(readChoice(DAYLIGHT_LAYOUTS, props.layout) ?? DAYLIGHT_LAYOUTS[0]);

  useInsertionEffect(() => {
    if (typeof document === 'undefined' || document.getElementById('kaiwu-daylight-styles')) return;
    const sheet = document.createElement('style');
    sheet.id = 'kaiwu-daylight-styles';
    sheet.textContent = DAYLIGHT_STYLES_CSS;
    document.head.prepend(sheet);
  }, []);

  function changeLayout(next: typeof layout) {
    if (next === layout) return;
    const element = stage.current;
    cancelFlipAnimations(element);
    firstRects.current = element && !reducedMotion ? captureChildRects(element) : null;
    setLayout(next);
  }

  useBrowserLayout(() => {
    const before = previous.current;
    if (props.theme !== before.theme && isThemeMode(props.theme)) setTheme(props.theme);
    const nextPalette = readChoice(DAYLIGHT_PALETTE_ORDER, props.palette);
    if (props.palette !== before.palette && nextPalette) setPalette(nextPalette);
    const nextLayout = readChoice(DAYLIGHT_LAYOUTS, props.layout);
    if (props.layout !== before.layout && nextLayout) changeLayout(nextLayout);
    previous.current = props;
  }, [props.theme, props.palette, props.layout]);

  useBrowserLayout(() => {
    const element = stage.current;
    applyDocumentThemeState(element?.ownerDocument, { theme, palette, layout });
    const before = firstRects.current;
    firstRects.current = null;
    if (reducedMotion) cancelFlipAnimations(element);
    else if (element && before) playFlipFromRects(element, before, { durationMs: 460, easingCssVar: '--dl-ease', reducedMotion });
  }, [theme, palette, layout, reducedMotion]);

  useEffect(() => {
    const element = stage.current;
    return () => cancelFlipAnimations(element);
  }, []);

  function narrative(key: keyof typeof DAYLIGHT_NARRATIVE) {
    const value = props.semanticContent?.narrativeAtoms['dl.narrative.' + key];
    return typeof value === 'string' && value.trim() ? value : DAYLIGHT_NARRATIVE[key];
  }
  return { stage, theme, setTheme, palette, setPalette, layout, changeLayout, reducedMotion, narrative };
}

function Glyph({ path }: { path: string }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>;
}

function Rail({ route, navigate, reducedMotion, lowGpu }: {
  route: Route; navigate: (route: Route) => void; reducedMotion: boolean; lowGpu?: boolean;
}) {
  return <RefractiveGlassDock className="dl-rail" mode="icon-rail" euId="eu_L1_dl_nav" navEuId="eu_L2_dl_route_dock"
    ariaLabel="Daylight Sol:OS views" activeRouteId={route} reducedMotion={reducedMotion} lowGpu={lowGpu}
    physics={{ radiusPx: 74, maxScale: 1.26 }}
    brandSlot={<span className="dl-brand" aria-label="Daylight Sol:OS">DC</span>}
    groups={[{ id: 'views', euId: 'eu_L3_dl_route_group', items: DAYLIGHT_ROUTES.map(({ id, label, path }) => ({
      id, label, euId: 'eu_L4_dl_route_' + id, icon: <Glyph path={path} />,
    })) }]}
    onSelectRoute={(id) => {
      const next = DAYLIGHT_ROUTES.find((item) => item.id === id);
      if (next) navigate(next.id);
    }} />;
}

const layoutIcons = ['M3 4h18v16H3zM13 4v16', 'M3 4h18v16H3zM3 10h18', 'M3 4h7v6H3zM14 4h7v6h-7zM3 14h7v6H3zM14 14h7v6h-7z'];
function Appearance({ view }: { view: ReturnType<typeof useWorkspace> }) {
  return <div className="dl-appearance">
    <div role="group" aria-label="Workspace layout" className="dl-layouts">
      {DAYLIGHT_LAYOUTS.map((id, i) => <button type="button" key={id} data-layout-choice={id}
        aria-pressed={id === view.layout} aria-label={id + ' layout'} title={id + ' layout'}
        onClick={() => view.changeLayout(id)}><Glyph path={layoutIcons[i]!} /></button>)}
    </div>
    <div role="group" aria-label="Color palette" className="dl-palettes">
      {DAYLIGHT_PALETTE_ORDER.map((id) => <button type="button" key={id} data-palette-choice={id} aria-pressed={id === view.palette}
        title={DAYLIGHT_PALETTES[id].label} aria-label={DAYLIGHT_PALETTES[id].label} onClick={() => view.setPalette(id)}>
        <i style={{ backgroundColor: DAYLIGHT_PALETTES[id].light['--dl-shade'] }} /></button>)}
    </div>
    <button id="dl-theme-toggle" type="button" className="dl-mode" aria-pressed={view.theme === 'dark'}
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
  return <dialog ref={feedback.dialog} id="dl-dialog" data-eu-id="eu_L1_dl_dialog" className="dl-dialog"
    aria-modal="true" aria-labelledby="dl-dialog-title" onClose={feedback.restore}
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
    <div className="dl-card-head"><h2 id="dl-dialog-title">{title}</h2>
      <button id="dl-dialog-close" type="button" onClick={feedback.close}>Close</button></div>
    <form onSubmit={submit}>{children}</form>
  </dialog>;
}

function ReadingCharts({ reducedMotion, lowGpu }: { reducedMotion: boolean; lowGpu?: boolean }) {
  const minutes = DAYLIGHT_WEEK.reduce((sum, day) => sum + day.minutes, 0);
  const activeDays = DAYLIGHT_HEAT.filter((level) => level > 0).length;
  return <>
    <div className="dl-chart dl-week-chart">
      <div className="dl-week-label"><h2>Weekly reading log</h2><span className="dl-caption">Minutes per day</span></div>
      <div className="dl-week-data"><ExactGlyphReel euId="eu_L3_dl_minutes_reel" label="Total minutes"
        value={String(minutes)} compact showControls={false} fontSizePx={30} reducedMotion={reducedMotion} lowGpu={lowGpu} />
        <svg className="dl-bars" viewBox="0 0 308 124" role="img" aria-label="Seven days of reading time in minutes">
          <line x1="2" y1="99" x2="306" y2="99" />
          {DAYLIGHT_WEEK.map(({ day, minutes }, i) => {
            const x = 23 + i * 44;
            return <g key={day}><title>{`${day}: ${minutes} minutes`}</title>
              <rect x={x - 10} y={99 - minutes} width="20" height={minutes} data-peak={minutes === 78} />
              <text x={x} y={92 - minutes}>{minutes}</text><text x={x} y="116">{day}</text>
            </g>;
          })}
        </svg>
      </div>
    </div>
    <figure className="dl-chart dl-focus-chart" data-eu-id="eu_L3_dl_focus_ring">
      <figcaption>Deep Focus</figcaption>
      <svg viewBox="0 0 108 108" role="img" aria-label={DAYLIGHT_FOCUS + '% deep focus'}>
        <circle className="dl-track" cx="54" cy="54" r="40" />
        <circle className="dl-arc" cx="54" cy="54" r="40" pathLength="100" strokeDasharray={DAYLIGHT_FOCUS + ' 100'}
          transform="rotate(-90 54 54)" />
        <text x="54" y="60" textAnchor="middle">{DAYLIGHT_FOCUS}%</text>
      </svg><p>Target ≥ 80%</p>
    </figure>
    <figure className="dl-chart dl-heat-chart" data-eu-id="eu_L3_dl_heat_matrix">
      <figcaption>28-day streak</figcaption><div className="dl-heat" role="img" aria-label={activeDays + ' active reading days out of 28'}>
        {DAYLIGHT_HEAT.map((level, i) => <span key={i} data-level={level} title={`Day ${i + 1}, activity level ${level} of 3`} />)}
      </div><p>{activeDays} active days</p>
    </figure>
  </>;
}

function useFocusTimer() {
  const [seconds, setSeconds] = useState(25 * 60);
  const [deadline, setDeadline] = useState<number | null>(null);
  useEffect(() => {
    if (deadline === null) return;
    function tick() {
      const remaining = Math.max(0, Math.ceil((deadline! - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) setDeadline(null);
    }
    const interval = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [deadline]);
  function toggle() {
    if (deadline !== null) {
      setSeconds(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
      setDeadline(null);
      return;
    }
    const remaining = seconds || 25 * 60;
    setSeconds(remaining);
    setDeadline(Date.now() + remaining * 1000);
  }
  const clock = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
  return { clock, running: deadline !== null, toggle };
}

export function DaylightEinkWorkspace(props: DaylightEinkWorkspaceProps = {}): React.ReactElement {
  const view = useWorkspace(props);
  const feedback = useFeedback();
  const [route, setRoute] = useState<Route>('read');
  const [amber, setAmber] = useState(32);
  const [pageIndex, setPageIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [entries, setEntries] = useState<readonly LedgerEntry[]>(DAYLIGHT_LEDGER);
  const [filter, setFilter] = useState<NoteCategory | 'All'>('All');
  const nextId = useRef(DAYLIGHT_LEDGER.length + 1);
  const refreshAnimation = useRef<Animation | null>(null);
  const timer = useFocusTimer();
  const page = DAYLIGHT_PAGES[pageIndex]!;
  const visible = entries.filter((entry) => filter === 'All' || entry.category === filter);
  const paperStyle = { '--kw-reading-paper': `color-mix(in srgb, var(--dl-surface) ${100 - amber}%, var(--dl-amber) ${amber}%)` } as React.CSSProperties;

  useEffect(() => {
    if (view.reducedMotion) refreshAnimation.current?.cancel();
    return () => refreshAnimation.current?.cancel();
  }, [view.reducedMotion]);

  function refresh() {
    refreshAnimation.current?.cancel();
    if (view.reducedMotion || !view.stage.current) return;
    refreshAnimation.current = view.stage.current.animate([
      { filter: 'contrast(1)' }, { filter: 'contrast(1.6)' }, { filter: 'contrast(1)' },
    ], { duration: 140, easing: 'ease-out' });
  }
  function save(entry: Omit<LedgerEntry, 'id'>) {
    const record = { ...entry, id: nextId.current++ };
    setEntries((current) => [record, ...current]);
    setFilter('All');
    feedback.notify(`${entry.title} saved to the study ledger.`);
  }
  function clip(i: number) {
    const excerpt = page.excerpts[i]!;
    setPicked(i);
    save({ category: excerpt.category, title: excerpt.heading, quote: excerpt.text, source: 'P. ' + page.page, status: 'Clipped' });
  }
  function turnPage(index: number) {
    setPageIndex(index);
    setPicked(null);
  }
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const title = String(fields.get('title') ?? '').trim();
    const category = DAYLIGHT_CATEGORIES.find((c) => c === fields.get('category'));
    const quote = String(fields.get('note') ?? '').trim();
    if (!title || !category) return;
    save({ title, category, quote, source: 'P. ' + page.page, status: 'Verified' });
    setRoute('notes');
    feedback.close();
    form.reset();
  }
  function exportLedger() {
    const doc = view.stage.current?.ownerDocument;
    if (!doc) return;
    downloadDaylightLedger(doc, filter, amber, visible);
    feedback.notify(`Exported ${visible.length} ledger entries.`);
  }

  return <div className="dl-workspace" data-eu-id={props.euId ?? 'eu_L0_dl_workspace'}
    data-theme={view.theme} data-palette={view.palette} data-layout={view.layout}
    data-reduced-motion={view.reducedMotion} data-low-gpu={props.lowGpu ?? false} style={paperStyle}>
    <a className="dl-skip" href="#dl-stage">Skip to workspace</a>
    <Rail route={route} navigate={setRoute} reducedMotion={view.reducedMotion} lowGpu={props.lowGpu} />
    <main className="dl-stage" data-eu-id="eu_L1_dl_stage" id="dl-stage" ref={view.stage}
      data-layout={view.layout} data-route={route} tabIndex={-1} aria-labelledby="dl-workspace-title">
      <header className="dl-topbar" data-eu-id="eu_L2_dl_topbar">
        <div className="dl-heading"><h1 id="dl-workspace-title">{view.narrative('workspace_title')}</h1>
          <p>{view.narrative('study_summary')}</p></div>
        <div className="dl-backlight" data-eu-id="eu_L3_dl_backlight">
          <label htmlFor="dl-amber-range">Amber Backlight <output htmlFor="dl-amber-range">{amber}%</output></label>
          <input id="dl-amber-range" type="range" min="0" max="100" step="1" value={amber}
            aria-valuetext={amber + '% amber'} onChange={(event) => setAmber(event.currentTarget.valueAsNumber)} />
          <button type="button" id="dl-refresh" onClick={refresh}>E-Ink Refresh</button>
        </div>
        <Appearance view={view} />
        <button type="button" className="dl-primary" ref={feedback.trigger} id="dl-annotate-trigger"
          data-eu-id="eu_L3_dl_dialog_trigger" aria-haspopup="dialog" aria-controls="dl-dialog"
          aria-expanded={feedback.open} onClick={feedback.show}>+ Annotate</button>
      </header>
      <section className="dl-reading" data-eu-id="eu_L2_dl_reading" hidden={route !== 'read' && route !== 'focus'}>
        <article className="dl-reader" data-eu-id="eu_L3_dl_reader_card" data-amber={amber} data-page={page.page}>
          <div className="dl-folio"><span>Calm computing · Ch. 04</span><span>P. {page.page}</span></div>
          <div hidden={route === 'focus'}>
            <h2>{page.heading}</h2><p className="dl-passage">{page.passage}</p>
            <div className="dl-excerpts" role="group" aria-label="Clip an excerpt">
              {page.excerpts.map((excerpt, i) => <button type="button" key={excerpt.heading} id={'dl-excerpt-' + (i + 1)}
                aria-pressed={picked === i} onClick={() => clip(i)} title={'Clip ' + excerpt.heading}>
                <strong>{excerpt.heading}</strong><span>{excerpt.text}</span>
                <svg aria-hidden="true" viewBox="0 0 16 20"><path d="M3 2h10v16l-5-4-5 4z" /></svg>
              </button>)}
            </div>
            <div className="dl-pagination"><button type="button" disabled={pageIndex === 0} onClick={() => turnPage(pageIndex - 1)}>← Previous page</button>
              <button type="button" disabled={pageIndex === DAYLIGHT_PAGES.length - 1} onClick={() => turnPage(pageIndex + 1)}>Next page →</button></div>
          </div>
          {route === 'focus' && <h2>Focus session</h2>}
          <div className="dl-timer"><div><span className="dl-caption">Focus timer</span>
            <strong role="timer" aria-live="off">{timer.clock}</strong></div>
            <button type="button" className="dl-primary" id="dl-timer-toggle" aria-pressed={timer.running}
              onClick={timer.toggle}>{timer.running ? 'Pause sprint' : 'Start sprint'}</button>
          </div>
        </article>
      </section>
      <section className="dl-analytics" data-eu-id="eu_L2_dl_analytics" aria-label="Reading analytics" hidden={route === 'notes'}>
        <ReadingCharts reducedMotion={view.reducedMotion} lowGpu={props.lowGpu} />
      </section>
      <section className="dl-ledger" data-eu-id="eu_L2_dl_ledger" hidden={route === 'focus' || route === 'log'}>
        <div className="dl-card-head"><h2>Paper Study Ledger</h2><button type="button" onClick={exportLedger}>Export notes CSV</button></div>
        <div className="dl-filters" role="group" aria-label="Ledger category">
          {(['All', ...DAYLIGHT_CATEGORIES] as const).map((c) => <button type="button" key={c} data-filter={c}
            aria-pressed={c === filter} onClick={() => setFilter(c)}>{c}</button>)}</div>
        <ul className="dl-entries" data-eu-id="eu_L3_dl_ledger_entries" data-filter={filter}>
          {visible.map((entry) => <li key={entry.id}><div><span>{entry.category}</span><span>{entry.status}</span></div>
            <h3>{entry.title}</h3>{entry.quote && <blockquote>{entry.quote}</blockquote>}<p>{entry.source}</p></li>)}
          {!visible.length && <li>No entries in this category.</li>}
        </ul>
      </section>
    </main>
    <Editor feedback={feedback} title="Clip paper annotation" submit={submit}>
      <label>Note headline<input name="title" data-initial-focus required pattern={'.*\\S.*'} maxLength={160} /></label>
      <label>Category<select name="category" defaultValue="Notes">{DAYLIGHT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
      <label>Annotation<textarea name="note" rows={3} maxLength={1200} /></label>
      <button type="submit" className="dl-primary">Save to paper ledger</button>
    </Editor>
    <div data-eu-id="eu_L1_dl_toast" className="dl-toast" role="status" aria-live="polite"
      data-state={feedback.toast ? 'open' : 'closed'}>{feedback.toast?.message}</div>
  </div>;
}

export default DaylightEinkWorkspace;
