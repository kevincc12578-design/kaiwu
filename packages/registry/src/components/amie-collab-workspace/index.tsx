import React, { useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { RefractiveGlassDock } from '../refractive-glass-dock/index.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { AMIE_LAYOUTS, AMIE_PALETTE_ORDER, AMIE_PALETTES } from './amie-theme.js';
import { AMIE_NARRATIVE, AMIE_ROUTES, type Route,
  AMIE_BLOCKS, AMIE_CATEGORIES, AMIE_DAYS, AMIE_ONBOARDING, AMIE_TRANSCRIPT, downloadAmieSchedule,
  type BlockCategory, type ScheduleBlock } from './amie-data.js';
import { AMIE_STYLES_CSS } from './styles.js';

const useBrowserLayout = typeof document === 'undefined' ? useEffect : useLayoutEffect;

export interface AmieCollabWorkspaceProps {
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

function useWorkspace(props: AmieCollabWorkspaceProps) {
  const stage = useRef<HTMLElement>(null);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);
  const previous = useRef(props);
  const reducedMotion = useReducedMotion(props.reducedMotion || undefined);
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(props.theme) ? props.theme : 'light');
  const [palette, setPalette] = useState(readChoice(AMIE_PALETTE_ORDER, props.palette) ?? AMIE_PALETTE_ORDER[0]);
  const [layout, setLayout] = useState(readChoice(AMIE_LAYOUTS, props.layout) ?? AMIE_LAYOUTS[0]);

  useInsertionEffect(() => {
    if (typeof document === 'undefined' || document.getElementById('kaiwu-amie-styles')) return;
    const sheet = document.createElement('style');
    sheet.id = 'kaiwu-amie-styles';
    sheet.textContent = AMIE_STYLES_CSS;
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
    const nextPalette = readChoice(AMIE_PALETTE_ORDER, props.palette);
    if (props.palette !== before.palette && nextPalette) setPalette(nextPalette);
    const nextLayout = readChoice(AMIE_LAYOUTS, props.layout);
    if (props.layout !== before.layout && nextLayout) changeLayout(nextLayout);
    previous.current = props;
  }, [props.theme, props.palette, props.layout]);

  useBrowserLayout(() => {
    const element = stage.current;
    applyDocumentThemeState(element?.ownerDocument, { theme, palette, layout });
    const before = firstRects.current;
    firstRects.current = null;
    if (reducedMotion) cancelFlipAnimations(element);
    else if (element && before) playFlipFromRects(element, before, { durationMs: 200, easingCssVar: '--am-ease', reducedMotion });
  }, [theme, palette, layout, reducedMotion]);

  useEffect(() => {
    const element = stage.current;
    return () => cancelFlipAnimations(element);
  }, []);

  function narrative(key: keyof typeof AMIE_NARRATIVE) {
    const value = props.semanticContent?.narrativeAtoms['am.narrative.' + key];
    return typeof value === 'string' && value.trim() ? value : AMIE_NARRATIVE[key];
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
  return <RefractiveGlassDock className="am-rail" mode="icon-rail" euId="eu_L1_am_nav" navEuId="eu_L2_am_route_dock"
    ariaLabel="Amie views" activeRouteId={route} reducedMotion={reducedMotion} lowGpu={lowGpu}
    physics={{ radiusPx: 74, maxScale: 1.26 }}
    brandSlot={<span className="am-brand" aria-label="Amie">A</span>}
    groups={[{ id: 'views', euId: 'eu_L3_am_route_group', items: AMIE_ROUTES.map(({ id, label, railLabel }) => ({
      id, label, euId: 'eu_L4_am_route_' + id, icon: railLabel,
    })) }]}
    onSelectRoute={(id) => {
      const next = AMIE_ROUTES.find((item) => item.id === id);
      if (next) navigate(next.id);
    }} />;
}

const layoutIcons = ['M3 4h18v16H3zM13 4v16', 'M3 4h18v16H3zM3 10h18', 'M3 4h7v6H3zM14 4h7v6h-7zM3 14h7v6H3zM14 14h7v6h-7z'];
function Appearance({ view }: { view: ReturnType<typeof useWorkspace> }) {
  return <footer className="am-appearance" aria-label="Appearance">
    <div role="group" aria-label="Workspace layout" className="am-layouts">
      {AMIE_LAYOUTS.map((id, i) => <button type="button" key={id} data-layout-choice={id}
        aria-pressed={id === view.layout} aria-label={id + ' layout'} title={id + ' layout'}
        onClick={() => view.changeLayout(id)}><Glyph path={layoutIcons[i]!} /></button>)}
    </div>
    <div role="group" aria-label="Color palette" className="am-palettes">
      {AMIE_PALETTE_ORDER.map((id) => <button type="button" key={id} data-palette-choice={id} aria-pressed={id === view.palette}
        title={AMIE_PALETTES[id].label} aria-label={AMIE_PALETTES[id].label} onClick={() => view.setPalette(id)}>
        <i style={{ backgroundColor: AMIE_PALETTES[id].light['--am-accent'] }} /></button>)}
    </div>
    <button id="am-theme-toggle" type="button" className="am-mode" aria-pressed={view.theme === 'dark'}
      aria-label={view.theme === 'light' ? 'Use dark theme' : 'Use light theme'}
      onClick={() => view.setTheme(view.theme === 'light' ? 'dark' : 'light')}>
      <Glyph path={view.theme === 'light' ? 'M20 14a8 8 0 0 1-10-10 9 9 0 1 0 10 10Z' :
        'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0-5v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2'} />
    </button>
  </footer>;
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
  return <dialog ref={feedback.dialog} id="am-dialog" data-eu-id="eu_L1_am_dialog" className="am-dialog"
    aria-modal="true" aria-labelledby="am-dialog-title" onClose={feedback.restore}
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
    <div className="am-card-head"><h2 id="am-dialog-title">{title}</h2>
      <button id="am-dialog-close" type="button" onClick={feedback.close}>Close</button></div>
    <form onSubmit={submit}>{children}</form>
  </dialog>;
}

function Transcript({ active, advance, schedule }: {
  active: number; advance: () => void; schedule: (index: number) => void;
}) {
  const timestamp = AMIE_TRANSCRIPT[active]!.time;
  return <article className="am-transcript am-card" data-eu-id="eu_L3_am_transcript_card">
    <div className="am-card-head"><h2>Weekly Design Sync — AI Transcript</h2>
      <button type="button" onClick={advance}>Advance Highlight</button>
    </div>
    <div className="am-transcript-lines" data-eu-id="eu_L4_am_transcript_lines" data-timestamp={timestamp} role="group" aria-label="Meeting transcript">
      {AMIE_TRANSCRIPT.map((line, i) => <button key={line.time} type="button" id={'am-line-' + line.time.replace(':', '')}
        className="am-line" data-time={line.time} aria-pressed={active === i} onClick={() => schedule(i)}>
        <time>{line.time}</time><span>{line.quote}</span><span className="am-line-add">+ Add Block</span>
      </button>)}
    </div>
  </article>;
}

function Onboarding() {
  const [checked, setChecked] = useState<string[]>([]);
  return <article className="am-card am-guide"><span className="am-caption">Getting started</span><h2>7-day onboarding</h2>
    <p>{checked.length} of 7 completed</p>
    <ol>{AMIE_ONBOARDING.map((step, i) => <li key={step}><label>
      <input type="checkbox" checked={checked.includes(step)} onChange={(event) => {
        const selected = event.currentTarget.checked;
        setChecked((items) => selected ? [...items, step] : items.filter((item) => item !== step));
      }} /><span>Day {i + 1}</span>{step}</label></li>)}</ol></article>;
}

export function AmieCollabWorkspace(props: AmieCollabWorkspaceProps = {}): React.ReactElement {
  const view = useWorkspace(props);
  const feedback = useFeedback();
  const [route, setRoute] = useState<Route>('notes');
  const [blocks, setBlocks] = useState<readonly ScheduleBlock[]>(AMIE_BLOCKS);
  const nextId = useRef(AMIE_BLOCKS.length + 1);
  const [filter, setFilter] = useState<BlockCategory | 'All'>('All');
  const [highlight, setHighlight] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [reply, setReply] = useState('Ready to organize your 47-second call notes into Week 47 schedule blocks.');
  const visible = blocks.filter((block) => filter === 'All' || block.category === filter);
  const hours = blocks.reduce((sum, block) => sum + block.hours, 0);

  function addBlock(block: Omit<ScheduleBlock, 'id'>) {
    const record = { ...block, id: nextId.current++ };
    setBlocks((current) => [...current, record]);
    setFilter('All');
    feedback.notify(`${block.title} scheduled for ${block.day} · ${block.hours}h.`);
  }

  function scheduleLine(index: number) {
    const line = AMIE_TRANSCRIPT[index]!;
    setHighlight(index);
    addBlock({ day: 'Fri 28', category: line.category, title: line.task, hours: line.hours });
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get('title') ?? '').trim();
    const day = AMIE_DAYS.find((item) => item === data.get('day'));
    const category = AMIE_CATEGORIES.find((item) => item === data.get('category'));
    const hours = Number(data.get('hours'));
    if (!title || !day || !category || !Number.isInteger(hours) || hours < 1 || hours > 24) return;
    addBlock({ title, day, category, hours });
    setRoute('week');
    form.reset();
    feedback.close();
  }

  function exportWeek() {
    const doc = view.stage.current?.ownerDocument;
    if (!doc) return;
    downloadAmieSchedule(doc, filter, visible);
    feedback.notify(`Exported ${visible.length} schedule blocks.`);
  }

  return <div className="am-workspace" data-eu-id={props.euId ?? 'eu_L0_am_workspace'}
    data-theme={view.theme} data-palette={view.palette} data-layout={view.layout}
    data-reduced-motion={view.reducedMotion} data-low-gpu={props.lowGpu ?? false}>
    <a className="am-skip" href="#am-stage">Skip to workspace</a>
    <Rail route={route} navigate={setRoute} reducedMotion={view.reducedMotion} lowGpu={props.lowGpu} />
    <main className="am-stage" data-eu-id="eu_L1_am_stage" id="am-stage" ref={view.stage}
      data-layout={view.layout} data-route={route} tabIndex={-1} aria-labelledby="am-workspace-title">
      <header className="am-topbar" data-eu-id="eu_L2_am_topbar">
        <div className="am-heading"><h1 id="am-workspace-title">{view.narrative('workspace_title')}</h1>
          <p>{view.narrative('sync_summary')}</p></div>
        <nav className="am-routes" aria-label="Planner views">
          {AMIE_ROUTES.filter(({ id }) => id !== 'faq').map(({ id, label }) =>
            <button type="button" key={id} aria-current={route === id ? 'page' : undefined} onClick={() => setRoute(id)}>{label}</button>)}
        </nav>
        <div className="am-top-actions">
          <button type="button" aria-expanded={expanded && (route === 'notes' || route === 'week')} aria-controls="am-prompts" onClick={() => {
            if (route !== 'notes' && route !== 'week') setRoute('notes');
            setExpanded(true);
          }}>Ask Amie</button>
          <button type="button" className="am-primary" ref={feedback.trigger} id="am-new-block-trigger"
            data-eu-id="eu_L3_am_dialog_trigger" aria-haspopup="dialog" aria-controls="am-dialog"
            aria-expanded={feedback.open} onClick={feedback.show}>+ New Block</button>
        </div>
      </header>
      <div className="am-hero" hidden={route !== 'notes'}>
        <span className="am-runtime">WITHIN 47 SECONDS</span>
        <h2>Turn every voice sync into joyful, scheduled momentum.</h2>
      </div>
      <section className="am-notes" data-eu-id="eu_L2_am_notes" aria-label="Meeting notes" hidden={route !== 'notes'}>
        <Transcript active={highlight} advance={() => setHighlight((i) => (i + 1) % AMIE_TRANSCRIPT.length)} schedule={scheduleLine} />
      </section>
      <aside className="am-assistant" data-eu-id="eu_L2_am_assistant" hidden={route !== 'notes' && route !== 'week'}>
        <div className="am-card am-capsule" data-eu-id="eu_L3_am_ask_capsule" data-expanded={expanded}>
          <div className="am-card-head"><span className="am-ask-dot" aria-hidden="true" /><h2>Ask Amie Capsule</h2>
            <button type="button" id="am-ask-toggle" aria-expanded={expanded}
              aria-controls="am-prompts" onClick={() => setExpanded(!expanded)}>{expanded ? 'Collapse' : 'Expand'}</button></div>
          <div className="am-reply"><p aria-live="polite">{reply}</p>
            <div id="am-prompts" className="am-prompts" hidden={!expanded}>
              <button type="button" onClick={() => {
                const focus = blocks.filter((block) => block.category === 'Focus');
                const total = focus.reduce((sum, block) => sum + block.hours, 0);
                setReply(`${total}h of Focus across ${focus.length} ${focus.length === 1 ? 'block' : 'blocks'} this week.`);
              }}>Summarize Focus</button>
              <button type="button" onClick={() => {
                addBlock({ title: 'Friday deep work', day: 'Fri 28', category: 'Deep Work', hours: 2 });
                setReply('Friday deep work is on your calendar for 2h.');
              }}>Book Friday 2h</button>
            </div>
          </div>
          <div className="am-marquee" aria-hidden="true">LINEAR · VERCEL · RAYCAST · STRIPE · FIGMA · LOOM ·</div>
        </div>
      </aside>
      <section className="am-card am-schedule" data-eu-id="eu_L2_am_schedule" aria-label="Week 47 schedule" hidden={route !== 'notes' && route !== 'week'}>
        <div className="am-reel"><ExactGlyphReel euId="eu_L3_am_hours_reel" value={hours + 'h'} label="Committed hours"
          compact showControls={false} fontSizePx={24} reducedMotion={view.reducedMotion} lowGpu={props.lowGpu} /></div>
        <div className="am-toolbar" data-eu-id="eu_L3_am_filter_export">
          <div className="am-schedule-filters"><h2>Week 47 Schedule Matrix</h2>
            <div role="group" aria-label="Schedule category" className="am-filters">
              {(['All', ...AMIE_CATEGORIES] as const).map((item) => <button key={item} type="button"
                id={'am-filter-' + item.toLowerCase().replaceAll(' ', '-')} aria-pressed={item === filter}
                onClick={() => setFilter(item)}>{item}</button>)}
            </div>
          </div>
          <button type="button" onClick={exportWeek}>Export Schedule CSV</button>
        </div>
        <ul className="am-blocks" data-eu-id="eu_L3_am_schedule_cards" data-filter={filter}>
          {visible.map((block) => <li key={block.id} data-category={block.category}>
            <span className="am-block-day">{block.day} · {block.category}</span><h3>{block.title}</h3>
            <span className="am-block-meta">{block.hours}h committed</span>
          </li>)}
          {visible.length === 0 && <li>No blocks in this category.</li>}
        </ul>
        <details className="am-schedule-faq" open>
          <summary>Day 1–7 Onboarding Rhythm · How Ask Amie adapts to calendar velocity</summary>
          <p>Select a timestamp to add its action and owner’s time estimate to the schedule, or create a block manually.</p>
        </details>
      </section>
      <div className="am-guide-wrap" hidden={route !== 'onboarding'}><Onboarding /></div>
      {route === 'faq' && <article className="am-card am-guide"><h2>Frequently asked questions</h2>
        <details open><summary>How do I schedule a meeting action?</summary><p>Select a timestamped sentence. Its action, category and hours are added to Friday.</p></details>
        <details><summary>Which blocks are in my CSV?</summary><p>The export includes the dates, categories, titles and hours matching your selected filter.</p></details>
        <details><summary>How are committed hours calculated?</summary><p>Committed hours include every block scheduled in Week 47.</p></details>
      </article>}
    </main>
    <Appearance view={view} />
    <Editor feedback={feedback} title="Schedule new block" submit={submit}>
      <label>Block title<input name="title" data-initial-focus required pattern={'.*\\S.*'} maxLength={160} /></label>
      <div className="am-form-row"><label>Day<select name="day">{AMIE_DAYS.map((d) => <option key={d}>{d}</option>)}</select></label>
        <label>Hours<input type="number" name="hours" min="1" max="24" defaultValue="3" required /></label></div>
      <label>Category<select name="category">{AMIE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
      <button type="submit" className="am-primary">Add to week</button>
    </Editor>
    <div data-eu-id="eu_L1_am_toast" className="am-toast" role="status" aria-live="polite"
      data-state={feedback.toast ? 'open' : 'closed'}>{feedback.toast?.message}</div>
  </div>;
}

export default AmieCollabWorkspace;
