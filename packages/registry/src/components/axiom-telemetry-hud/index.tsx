import React, { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { SlidingSegmentedControl, useGlassSheen } from '../refractive-glass-dock/index.js';
import { AXIOM_COLUMNS, AXIOM_COPY, AXIOM_INITIAL_QUERY, AXIOM_SERVICES, AXIOM_VIEWS, AXIOM_WINDOWS,
  axiomClock, axiomExecute, axiomHistogram, axiomScan, type AxiomEvent, type AxiomView, type AxiomWindow } from './axiom-data.js';
import { AXIOM_LAYOUTS, AXIOM_PALETTES, AXIOM_PALETTE_ORDER } from './axiom-theme.js';
import { AXIOM_STYLES_CSS } from './styles.js';

type Palette = (typeof AXIOM_PALETTE_ORDER)[number];
type Layout = (typeof AXIOM_LAYOUTS)[number];
const useDocumentLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const isLayout = (value: unknown): value is Layout => AXIOM_LAYOUTS.some((layout) => layout === value);
const isPalette = (value: unknown): value is Palette => AXIOM_PALETTE_ORDER.some((id) => id === value);

export interface AxiomTelemetryHudProps {
  euId?: string;
  theme?: string;
  palette?: string;
  layout?: string;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  semanticContent?: SemanticContentPayload;
}

function useWorkspace(props: AxiomTelemetryHudProps) {
  const preference = useReducedMotion();
  const still = preference || props.reducedMotion === true || props.lowGpu === true;
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(props.theme) ? props.theme : 'dark');
  const [palette, setPalette] = useState<Palette>(isPalette(props.palette) ? props.palette : AXIOM_PALETTE_ORDER[0]);
  const [layout, setLayout] = useState<Layout>(isLayout(props.layout) ? props.layout : AXIOM_LAYOUTS[0]);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  const stage = useRef<HTMLElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);
  const lastLayoutProp = useRef(props.layout);

  useInsertionEffect(() => {
    if (document.getElementById('kaiwu-axiom-styles')) return;
    const sheet = document.createElement('style');
    sheet.id = 'kaiwu-axiom-styles';
    sheet.textContent = AXIOM_STYLES_CSS;
    document.head.prepend(sheet);
  }, []);

  const changeLayout = useCallback((next: Layout) => {
    if (next === layout) return;
    const element = stage.current;
    firstRects.current = element && !still ? captureChildRects(element) : null;
    setLayout(next);
  }, [layout, still]);

  useDocumentLayout(() => { if (isThemeMode(props.theme)) setTheme(props.theme); }, [props.theme]);
  useDocumentLayout(() => { if (isPalette(props.palette)) setPalette(props.palette); }, [props.palette]);
  useDocumentLayout(() => {
    if (props.layout !== lastLayoutProp.current && isLayout(props.layout)) changeLayout(props.layout);
    lastLayoutProp.current = props.layout;
  }, [props.layout, changeLayout]);

  useDocumentLayout(() => {
    const doc = stage.current?.ownerDocument;
    if (doc) applyDocumentThemeState(doc, { theme, palette, layout });
  }, [theme, palette, layout]);
  useDocumentLayout(() => {
    const element = stage.current;
    const first = firstRects.current;
    firstRects.current = null;
    if (!element) return;
    if (first) playFlipFromRects(element, first, { durationMs: 460, easingCssVar: '--ax-ease', reducedMotion: still });
    return () => cancelFlipAnimations(element);
  }, [layout, still]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function openDialog() {
    const dialog = modal.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    setOpen(true);
    dialog.querySelector<HTMLElement>('[data-initial-focus]')?.focus();
  }
  function restoreFocus() {
    if (modal.current?.open) return;
    setOpen(false);
    opener.current?.focus({ preventScroll: true });
  }
  function message(text: string) { setNotice({ text }); }
  function copy(key: string, fallback: string) {
    const text = props.semanticContent?.narrativeAtoms['ax.narrative.' + key];
    return typeof text === 'string' ? text : fallback;
  }
  return { theme, setTheme, palette, setPalette, layout, changeLayout, stage, modal, opener, open,
    openDialog, restoreFocus, still, notice, message, copy };
}
type Workspace = ReturnType<typeof useWorkspace>;

function Appearance({ ui }: { ui: Workspace }) {
  return <div className="ax-appearance" data-eu-id="eu_L2_ax_appearance">
    <button id="ax-theme-toggle" type="button" className="ax-tool" aria-label={'Switch to ' + (ui.theme === 'dark' ? 'light' : 'dark') + ' mode'}
      aria-pressed={ui.theme === 'dark'} title="Toggle light and dark" onClick={() => ui.setTheme(ui.theme === 'dark' ? 'light' : 'dark')}>
      <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="10" cy="10" r="6.8"/><path d="M10 3.2a6.8 6.8 0 0 1 0 13.6Z" fill="currentColor"/></svg>
    </button>
    <div className="ax-swatches" role="group" aria-label="Color palette">{AXIOM_PALETTE_ORDER.map((id) =>
      <button type="button" key={id} className="ax-swatch" data-palette-choice={id} title={AXIOM_PALETTES[id].label}
        aria-label={AXIOM_PALETTES[id].label} aria-pressed={ui.palette === id} onClick={() => ui.setPalette(id)}>
        <i style={{ backgroundColor: AXIOM_PALETTES[id][ui.theme]['--ax-accent'] }} /></button>)}</div>
    <div className="ax-layouts" role="group" aria-label="Workspace layout">{AXIOM_LAYOUTS.map((id, index) =>
      <button type="button" key={id} className="ax-tool" data-layout-choice={id} title={id + ' layout'}
        aria-label={id + ' layout'} aria-pressed={ui.layout === id} onClick={() => ui.changeLayout(id)}>
        <svg viewBox="0 0 18 18" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <rect x="2" y="3" width="14" height="12" rx="1"/>
          <path d={['M8 3v12M8 9h8','M2 8h14M11 8v7','M2 7h14M2 11h14'][index]}/></svg></button>)}</div>
  </div>;
}

function trapTab(event: React.KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== 'Tab') return;
  const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:enabled,input:enabled,select:enabled,textarea:enabled'))
    .filter((el) => el.tabIndex >= 0 && el.getClientRects().length);
  const first = controls[0], last = controls.at(-1), active = event.currentTarget.ownerDocument.activeElement;
  if (event.shiftKey ? active === first : active === last) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

function WorkspaceDialog({ ui, title, children }: { ui: Workspace; title: string; children: React.ReactNode }) {
  return <dialog ref={ui.modal} id="ax-dialog" data-eu-id="eu_L1_ax_dialog" className="ax-dialog" aria-labelledby="ax-dialog-title"
    data-state={ui.open ? 'open' : 'closed'} onKeyDown={trapTab} onClose={ui.restoreFocus}>
    <header><h2 id="ax-dialog-title">{title}</h2><button type="button" id="ax-token-close" className="ax-button" data-initial-focus
      aria-label="Close dialog" onClick={() => ui.modal.current?.close()}>Close</button></header>{children}
  </dialog>;
}

function exportCsv(filename: string, rows: readonly (readonly (string | number)[])[]) {
  const quote = (value: string | number) => '"' + String(value).replaceAll('"', '""') + '"';
  const text = rows.map((row) => row.map(quote).join(',')).join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const overview = {
  query: ['Query workspace', 'Write APL and inspect matching events.'],
  stream: ['Event stream', 'Tail the latest events from the telemetry capture.'],
  dashboards: ['Service dashboards', 'Compare throughput and p95 duration across services.'],
  monitors: ['Service monitors', 'Inspect error counts against a 25% error-rate threshold.'],
  datasets: ['Dataset catalog', 'Open a service partition in the query editor.'],
} as const;
const number = new Intl.NumberFormat('en-US');
const pageSize = 6;

function builderQuery(service: string, status: string) {
  return ["['telemetry']", service === 'all' ? '' : '| where service == "' + service + '"',
    '| where status >= ' + status, '| sort by _time desc'].filter(Boolean).join('\n');
}

function ServiceViews({ view, rows, select }: { view: AxiomView; rows: readonly AxiomEvent[]; select: (service: string) => void }) {
  if (view === 'query' || view === 'stream') return null;
  return <div className="ax-service-grid">{AXIOM_SERVICES.map((id) => {
    const serviceRows = rows.filter((row) => row.service === id);
    const errors = serviceRows.filter((row) => row.status >= 400).length;
    const sorted = serviceRows.map((row) => row.duration).sort((a, b) => a - b);
    const p95 = sorted[Math.max(0, Math.ceil(sorted.length * .95) - 1)] ?? 0;
    const percent = Math.round(100 * errors / Math.max(1, serviceRows.length));
    return <button className="ax-service" key={id} onClick={() => select(id)}><strong>{id}</strong>
      {view === 'dashboards' ? <span>{p95.toFixed(1)} ms p95 · {serviceRows.length} events</span> :
        view === 'monitors' ? <span>{percent >= 25 ? 'Alert' : 'Healthy'} · {percent}% errors</span> :
        <span>telemetry / {number.format(serviceRows.length)} records</span>}</button>;
  })}</div>;
}

export function AxiomTelemetryHud(props: AxiomTelemetryHudProps = {}) {
  const ui = useWorkspace(props);
  const [view, setView] = useState<AxiomView>('query');
  const [mode, setMode] = useState<'editor' | 'builder'>('editor');
  const [windowId, setWindowId] = useState<AxiomWindow>('30m');
  const [draft, setDraft] = useState(AXIOM_INITIAL_QUERY);
  const [applied, setApplied] = useState(AXIOM_INITIAL_QUERY);
  const [builderService, setBuilderService] = useState('all');
  const [builderStatus, setBuilderStatus] = useState('400');
  const [service, setService] = useState('all');
  const [page, setPage] = useState(0);
  const [run, setRun] = useState(0);
  const [error, setError] = useState('');
  const [token, setToken] = useState('');
  const [scope, setScope] = useState('query');
  const numbers = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const sheen = useGlassSheen(ui.still);
  const scan = React.useMemo(() => axiomScan(windowId, run), [windowId, run]);
  const matches = React.useMemo(() => axiomExecute(applied, scan.events), [applied, scan]);
  const series = React.useMemo(() => axiomHistogram(matches, scan.start, scan.end), [matches, scan]);
  const source = view === 'stream' ? scan.events : matches;
  const rows = source.filter((r) => service === 'all' || service === r.service);
  const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const maximum = Math.max(1, ...series);
  const builder = builderQuery(builderService, builderStatus);

  function execute(text = mode === 'builder' ? builder : draft) {
    try {
      axiomExecute(text, scan.events);
      setApplied(text);
      setDraft(text);
      setRun((n) => n + 1);
      setPage(0);
      setError('');
      ui.message('Query completed · ' + windowId + ' window');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Invalid query.');
      editor.current?.focus();
    }
  }
  function openPartition(id: string) {
    const query = builderQuery(id, '200');
    setBuilderService(id); setBuilderStatus('200'); setService('all'); setMode('editor'); setView('query');
    execute(query);
  }
  function exportRows() {
    exportCsv('axiom-' + service + '-' + windowId + '.csv', [AXIOM_COLUMNS, ...rows.map((r) =>
      [axiomClock(r.time), r.service, r.reason, r.status, r.duration.toFixed(1), r.trace])]);
    ui.message(number.format(rows.length) + ' events exported');
  }
  function provision() {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    setToken('xaat_sandbox_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''));
    ui.message('Workspace token provisioned');
  }
  return <div className="ax-root" data-eu-id={props.euId ?? 'eu_L0_ax_workspace'} data-reduced-motion={ui.still}>
    <a className="ax-skip" href="#ax-stage">Skip to query workspace</a>
    <header className="ax-topbar" data-eu-id="eu_L1_ax_topbar"><div className="ax-brand">
      <svg width="28" height="27" viewBox="0 0 30 29" fill="none" aria-hidden="true"><path d="M2 25 13.5 4l6 11H13l-5 10zM17 18h6l4 7h-6Z" fill="currentColor"/></svg>
      <strong>Axiom</strong></div>
      <SlidingSegmentedControl euId="eu_L2_ax_views" className="ax-views" options={AXIOM_VIEWS} value={view}
        onChange={(id) => { setView(id); setPage(0); }} ariaLabel="Workspace view" variant="underline" reducedMotion={ui.still}/>
      <Appearance ui={ui}/><button className="ax-button" type="button" id="ax-token-trigger" data-eu-id="eu_L2_ax_token_trigger" ref={ui.opener}
        aria-expanded={ui.open} aria-haspopup="dialog" aria-controls="ax-dialog" aria-label="Workspace token" onClick={ui.openDialog}><span className="ax-token-prefix">Workspace</span> Token</button></header>
    <main id="ax-stage" className="ax-stage" data-eu-id="eu_L1_ax_stage" data-layout={ui.layout} data-view={view} ref={ui.stage} tabIndex={-1} aria-labelledby="ax-hero-title">
      <section className="ax-overview" data-eu-id="eu_L2_ax_overview"><div className="ax-heading"><div className="ax-path"><i/>Telemetry / {overview[view][0]}</div>
        <h1 id="ax-hero-title">{ui.copy('hero_title', AXIOM_COPY.title)}</h1><p>{view === 'query' ? ui.copy('hero_lead', AXIOM_COPY.lead) : overview[view][1]}</p></div>
        <svg className="ax-raster" viewBox="0 0 240 90" aria-hidden="true">
          {Array.from({ length: 31 }, (_, i) => <path key={i} d={'M' + (5 + i * 7) + ' 82v-' + (9 + Math.abs(Math.sin(i * .37) * Math.cos(i * .12)) * 70)}
            stroke={i % 4 ? 'var(--ax-line)' : 'var(--ax-signal)'} strokeWidth="3" strokeDasharray="2 3"/>)}</svg>
        <ServiceViews view={view} rows={scan.events} select={openPartition}/></section>
      <section className="ax-panel ax-hud" data-eu-id="eu_L2_ax_query_hud" aria-label="APL query workspace" hidden={view !== 'query'}>
        <div className="ax-panel-head"><h2><span aria-hidden="true">⌘</span> Query console</h2><span className="ax-meta">telemetry.apl</span></div>
        <div className="ax-query-tools" data-eu-id="eu_L3_ax_query_controls"><div className="ax-modes" role="group" aria-label="Query mode">
          <button className="ax-button" id="ax-builder" aria-pressed={mode === 'builder'} onClick={() => setMode('builder')}>Builder</button>
          <button className="ax-button" aria-pressed={mode === 'editor'} onClick={() => setMode('editor')}>{'</> Editor'}</button></div>
          <select aria-label="Time window" value={windowId} onChange={(e) => { setWindowId(e.target.value as AxiomWindow); setPage(0); }}>
            {Object.keys(AXIOM_WINDOWS).map((id) => <option key={id} value={id}>Last {id}</option>)}</select>
          <button type="button" className="ax-button ax-primary" id="ax-run" data-eu-id="eu_L4_ax_run" onClick={() => execute()}>
            <svg width="11" height="13" viewBox="0 0 10 12" fill="currentColor" aria-hidden="true"><path d="M1 1 9 6 1 11Z"/></svg>Run</button></div>
        <div className="ax-editor" data-eu-id="eu_L3_ax_apl_editor" data-mode={mode}>
          {mode === 'builder' && <div className="ax-builder"><label>Service <select value={builderService} onChange={(e) => setBuilderService(e.target.value)}>
            <option value="all">All services</option>{AXIOM_SERVICES.map((s) => <option key={s}>{s}</option>)}</select></label>
            <label>Minimum HTTP status <select value={builderStatus} onChange={(e) => setBuilderStatus(e.target.value)}>
              {['200','400','500'].map((s) => <option key={s}>{s}</option>)}</select></label></div>}
          <div className="ax-editor-lines"><div className="ax-line-numbers" ref={numbers} aria-hidden="true">{(mode === 'builder' ? builder : draft).split('\n').map((_, i) => <div key={i}>{i + 1}</div>)}</div>
            <textarea ref={editor} data-eu-id="eu_L4_ax_query_input" aria-label="APL query" autoCapitalize="off" spellCheck={false} wrap="off"
              readOnly={mode === 'builder'} value={mode === 'builder' ? builder : draft} onChange={(e) => setDraft(e.target.value)}
              onScroll={(e) => { if (numbers.current) numbers.current.scrollTop = e.currentTarget.scrollTop; }}
              onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); execute(); } }}/></div>
          {error && <p className="ax-error" role="alert">{error}</p>}</div>
        <div className="ax-foot"><span>{mode === 'editor' ? 'APL editor' : 'Generated APL'}</span><kbd>Ctrl + Enter</kbd></div>
      </section>
      <section className="ax-panel ax-distribution" data-run={run} data-eu-id="eu_L2_ax_distribution" {...sheen}>
        <div className="ax-panel-head"><h2>Event distribution</h2><span className="ax-meta">{windowId} / UTC</span></div>
        <div className="ax-chart-body"><figure className="ax-buckets" data-eu-id="eu_L3_ax_buckets"><div className="ax-bars" role="img"
          aria-label={'16 buckets containing ' + matches.length + ' matching events'}>{series.map((count, i) =>
            <i key={i} data-bucket={i} data-count={count} title={'Bucket ' + (i + 1) + ' · ' + count + ' events'}
              style={{ height: (count / maximum * 100) + '%' }}/>)}</div>
          <figcaption><span>{axiomClock(scan.start).slice(0, 5)}</span><span>{axiomClock(scan.end).slice(0, 5)}</span></figcaption></figure>
          <ExactGlyphReel euId="eu_L3_ax_scanned" value={number.format(scan.events.length)} label="EVENTS SCANNED" fontSizePx={30}
            tabularMono compact showControls={false} reducedMotion={ui.still} lowGpu={ui.still}/></div>
        <div className="ax-foot"><span>{number.format(matches.length)} matched</span><span>16 time buckets</span></div>
      </section>
      <section className="ax-panel ax-events" data-eu-id="eu_L2_ax_events" aria-label="Telemetry events">
        <div className="ax-panel-head"><h2>{view === 'stream' ? 'Event stream' : 'Telemetry logs'}</h2><span className="ax-meta">{number.format(rows.length)} events</span></div>
        <div className="ax-filters" data-eu-id="eu_L3_ax_filters"><div className="ax-filter-list" role="group" aria-label="Filter service">{['all', ...AXIOM_SERVICES].map((s) =>
          <button key={s} className="ax-button" id={'ax-filter-' + s} aria-pressed={s === service} onClick={() => { setService(s); setPage(0); }}>{s === 'all' ? 'All services' : s}</button>)}</div>
          <button className="ax-button" onClick={exportRows}>Export CSV</button></div>
        <div className="ax-table-wrap" tabIndex={0} role="region" aria-label="Scrollable event records">
          <table data-eu-id="eu_L3_ax_log_table" data-service={service}><thead><tr>{AXIOM_COLUMNS.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
            <tbody>{rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map((r) => <tr key={r.trace}>
              <td>{axiomClock(r.time)}</td><td>{r.service}</td><td>{r.reason}</td><td><span className="ax-http" data-error={r.status >= 400}>{r.status}</span></td><td>{r.duration.toFixed(1)}</td><td>{r.trace}</td></tr>)}
              {!rows.length && <tr><td colSpan={6}>No matching events.</td></tr>}</tbody></table></div>
        <div className="ax-foot"><span>Page {currentPage + 1} / {lastPage + 1}</span><div>
          {view === 'stream' && <button className="ax-button" onClick={() => { setRun((n) => n + 1); setPage(0); }}>Read latest</button>}
          <button className="ax-button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button>
          <button className="ax-button" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Next</button></div></div>
      </section>
    </main>
    <WorkspaceDialog ui={ui} title="Provision Workspace Token"><label>Sandbox scope <select value={scope} onChange={(e) => { setScope(e.target.value); setToken(''); }}>
      <option value="query">Query events</option><option value="ingest">Ingest events</option></select></label>
      {token && <label>Workspace token <input aria-label="Generated token" value={token} readOnly onFocus={(e) => e.currentTarget.select()}/></label>}
      <button className="ax-button ax-primary" onClick={provision}>{token ? 'Rotate token' : 'Generate token'}</button>
    </WorkspaceDialog>
    <div className="ax-toast" data-eu-id="eu_L1_ax_toast" role="status" aria-live="polite" aria-atomic="true">{ui.notice && <span>{ui.notice.text}</span>}</div>
  </div>;
}

export default AxiomTelemetryHud;
