import React, { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { SlidingSegmentedControl, useGlassSheen } from '../refractive-glass-dock/index.js';
import { RESEND_COPY, RESEND_EVENTS, RESEND_FILES, RESEND_LANGUAGES, RESEND_MODES, RESEND_RECEIPTS, RESEND_SNIPPETS,
  resendTestEnvelope, type ResendEvent, type ResendEventState, type ResendReceipt } from './resend-data.js';
import { RESEND_LAYOUTS, RESEND_PALETTES, RESEND_PALETTE_ORDER } from './resend-theme.js';
import { RESEND_STYLES_CSS } from './styles.js';

type Palette = (typeof RESEND_PALETTE_ORDER)[number];
type Layout = (typeof RESEND_LAYOUTS)[number];
const useDocumentLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const isLayout = (value: unknown): value is Layout => RESEND_LAYOUTS.some((layout) => layout === value);
const isPalette = (value: unknown): value is Palette => RESEND_PALETTE_ORDER.some((id) => id === value);

export interface ResendDevConsoleProps {
  euId?: string;
  theme?: string;
  palette?: string;
  layout?: string;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  semanticContent?: SemanticContentPayload;
}

function useWorkspace(props: ResendDevConsoleProps) {
  const preference = useReducedMotion();
  const still = preference || props.reducedMotion === true || props.lowGpu === true;
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(props.theme) ? props.theme : 'dark');
  const [palette, setPalette] = useState<Palette>(isPalette(props.palette) ? props.palette : RESEND_PALETTE_ORDER[0]);
  const [layout, setLayout] = useState<Layout>(isLayout(props.layout) ? props.layout : RESEND_LAYOUTS[0]);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  const stage = useRef<HTMLElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);
  const lastLayoutProp = useRef(props.layout);

  useInsertionEffect(() => {
    if (document.getElementById('kaiwu-resend-styles')) return;
    const sheet = document.createElement('style');
    sheet.id = 'kaiwu-resend-styles';
    sheet.textContent = RESEND_STYLES_CSS;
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
    if (first) playFlipFromRects(element, first, { durationMs: 460, easingCssVar: '--rs-ease', reducedMotion: still });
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
    const text = props.semanticContent?.narrativeAtoms['rs.narrative.' + key];
    return typeof text === 'string' ? text : fallback;
  }
  return { theme, setTheme, palette, setPalette, layout, changeLayout, stage, modal, opener, open,
    openDialog, restoreFocus, still, notice, message, copy };
}
type Workspace = ReturnType<typeof useWorkspace>;

function Appearance({ ui }: { ui: Workspace }) {
  return <div className="rs-appearance" data-eu-id="eu_L2_rs_appearance">
    <button id="rs-theme-toggle" type="button" className="rs-tool" aria-label={'Switch to ' + (ui.theme === 'dark' ? 'light' : 'dark') + ' mode'}
      aria-pressed={ui.theme === 'dark'} title="Toggle light and dark" onClick={() => ui.setTheme(ui.theme === 'dark' ? 'light' : 'dark')}>
      <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="10" cy="10" r="6.8"/><path d="M10 3.2a6.8 6.8 0 0 1 0 13.6Z" fill="currentColor"/></svg>
    </button>
    <div className="rs-swatches" role="group" aria-label="Color palette">{RESEND_PALETTE_ORDER.map((id) =>
      <button type="button" key={id} className="rs-swatch" data-palette-choice={id} title={RESEND_PALETTES[id].label}
        aria-label={RESEND_PALETTES[id].label} aria-pressed={ui.palette === id} onClick={() => ui.setPalette(id)}>
        <i style={{ backgroundColor: RESEND_PALETTES[id][ui.theme]['--rs-accent'] }} /></button>)}</div>
    <div className="rs-layouts" role="group" aria-label="Workspace layout">{RESEND_LAYOUTS.map((id, index) =>
      <button type="button" key={id} className="rs-tool" data-layout-choice={id} title={id + ' layout'}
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
  return <dialog ref={ui.modal} id="rs-dialog" data-eu-id="eu_L1_rs_dialog" className="rs-dialog" aria-labelledby="rs-dialog-title"
    data-state={ui.open ? 'open' : 'closed'} onKeyDown={trapTab} onClose={ui.restoreFocus}>
    <header><h2 id="rs-dialog-title">{title}</h2><button type="button" id="rs-key-close" className="rs-button" data-initial-focus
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

type Mode = (typeof RESEND_MODES)[number]['id'];
type Language = keyof typeof RESEND_SNIPPETS;
const states = ['all', 'delivered', 'opened', 'clicked', 'bounced'] as const;

function EnvelopeArt() {
  return <svg className="rs-envelope-art" viewBox="0 0 246 112" fill="none" aria-hidden="true">
    {[0,1,2,3,4].map((layer) => <g key={layer} transform={'translate(' + (8 + layer * 7) + ' ' + (3 + layer * 4) + ')'} opacity={.22 + layer * .16}>
      <path d="m26 25 106-21 61 41-107 25z" fill="var(--rs-canvas)" stroke="var(--rs-signal)" strokeWidth="1.4"/>
      <path d="m27 25 91 19 14-40m-46 66 20-28m87 3-58-15" stroke="var(--rs-signal)" strokeWidth="1.25"/></g>)}
  </svg>;
}

function CodeLine({ line }: { line: string }) {
  const pieces = line.split(/('[^']*'|"[^"]*"|\b(?:import|from|const|new|await|let|use|return)\b)/g);
  return <>{pieces.map((part,i) => <span key={i} className={/^['"]/.test(part) ? 'rs-literal' : /^(import|from|const|new|await|let|use|return)$/.test(part) ? 'rs-keyword' : undefined}>{part}</span>)}</>;
}

function EmailPreview({ visible }: { visible: boolean }) {
  const [light, setLight] = useState(true);
  return <section className="rs-panel rs-preview" data-eu-id="eu_L2_rs_preview" hidden={!visible} aria-labelledby="rs-preview-title">
    <div className="rs-panel-head"><h2 id="rs-preview-title">React Email</h2><button type="button" className="rs-button" aria-pressed={!light}
      aria-label="Toggle email preview theme" onClick={() => setLight(!light)}>{light ? 'Dark preview' : 'Light preview'}</button></div>
    <div className="rs-message" data-preview-theme={light ? 'light' : 'dark'}><div className="rs-message-mark" aria-hidden="true">
      <svg viewBox="0 0 26 26" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3" y="6" width="20" height="14" rx="2"/><path d="m3 7 10 7L23 7"/></svg></div>
      <strong>Welcome to Studio.</strong><p>Your workspace is ready. This is the first delivery from your new sender.</p>
      <details><summary>Message details</summary><dl><dt>From</dt><dd>studio@resend.dev</dd><dt>Subject</dt><dd>Welcome to Studio</dd></dl></details></div>
  </section>;
}

export function ResendDevConsole(props: ResendDevConsoleProps = {}) {
  const ui = useWorkspace(props);
  const [mode, setMode] = useState<Mode>('testmode');
  const [language, setLanguage] = useState<Language>('node');
  const [filter, setFilter] = useState<'all' | ResendEventState>('all');
  const [receipts, setReceipts] = useState<readonly ResendReceipt[]>(RESEND_RECEIPTS);
  const [events, setEvents] = useState<readonly ResendEvent[]>(RESEND_EVENTS);
  const [sequence, setSequence] = useState(0);
  const [apiKey, setApiKey] = useState('re_test_sandbox_89f0c21e');
  const latest = receipts[0]!;
  const rows = events.filter((e) => filter === 'all' || e.state === filter);
  const sheen = useGlassSheen(ui.still);

  async function send() {
    const receipt = await resendTestEnvelope('delivered@resend.dev');
    setReceipts((previous) => [receipt, ...previous].slice(0, 12));
    setEvents((previous) => [{ id: 'wh_' + receipt.id.slice(3), recipient: receipt.recipient,
      time: receipt.time, state: 'delivered' }, ...previous]);
    setSequence((n) => n + 1);
    ui.message('Test email accepted · HTTP ' + receipt.status);
  }
  function exportEvents() {
    exportCsv('resend-webhooks-' + filter + '.csv', [
      ['id','event','recipient','state','time_utc'], ...rows.map((e) => [e.id, 'email.' + e.state, e.recipient, e.state, e.time]),
    ]);
    ui.message(rows.length + ' webhook events exported');
  }
  function rotateKey() {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    setApiKey('re_test_' + Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join(''));
    ui.message('Sandbox key rotated');
  }

  return <div className="rs-root" data-eu-id={props.euId ?? 'eu_L0_rs_workspace'} data-reduced-motion={ui.still}>
    <a className="rs-skip" href="#rs-stage">Skip to developer console</a>
    <header className="rs-topbar" data-eu-id="eu_L1_rs_topbar"><div className="rs-brand">
      <svg viewBox="0 0 26 28" width="25" height="27" fill="currentColor" aria-hidden="true"><path d="M3 2h12a8 8 0 0 1 3 15l6 9h-7l-6-9H9v9H3Zm6 5v5h6a2.5 2.5 0 0 0 0-5Z"/></svg>
      <strong>Resend</strong></div>
      <SlidingSegmentedControl euId="eu_L2_rs_modes" className="rs-modes" ariaLabel="Console modes" options={RESEND_MODES} value={mode}
        onChange={setMode} reducedMotion={ui.still} variant="underline"/>
      <Appearance ui={ui}/><button id="rs-key-trigger" className="rs-button" ref={ui.opener} data-eu-id="eu_L2_rs_key_trigger"
        aria-haspopup="dialog" aria-expanded={ui.open} aria-controls="rs-dialog" onClick={ui.openDialog}>API Keys</button></header>
    <main id="rs-stage" className="rs-stage" data-eu-id="eu_L1_rs_stage" data-layout={ui.layout} data-mode={mode} ref={ui.stage} tabIndex={-1} aria-labelledby="rs-hero-title">
      <section className="rs-hero" data-eu-id="eu_L2_rs_hero"><div><p className="rs-environment"><i aria-hidden="true"/>Sandbox / {RESEND_MODES.find((m) => m.id === mode)?.label}</p>
        <h1 id="rs-hero-title">{ui.copy('hero_title', RESEND_COPY.title)}</h1><p>{ui.copy('hero_subtitle', RESEND_COPY.subtitle)}</p></div><EnvelopeArt/></section>
      <section className="rs-console" data-eu-id="eu_L2_rs_console_band" aria-label="Send and inspect a test email" hidden={mode !== 'testmode'}>
        <article className="rs-panel rs-sdk" data-eu-id="eu_L3_rs_sdk_panel" {...sheen}>
          <div className="rs-panel-head"><h2>Send an email</h2><span className="rs-file">{RESEND_FILES[language]}</span></div>
          <SlidingSegmentedControl euId="eu_L4_rs_sdk_tabs" className="rs-languages" options={RESEND_LANGUAGES} value={language}
            onChange={setLanguage} ariaLabel="SDK language" reducedMotion={ui.still}/>
          <div className="rs-code-box" data-eu-id="eu_L4_rs_snippet" data-language={language} tabIndex={0} role="region" aria-label={RESEND_FILES[language] + ' source code'}>
            <pre key={language}><code>{RESEND_SNIPPETS[language].split('\n').map((line,i) =>
              <span className="rs-line" key={i}><i aria-hidden="true">{i + 1}</i><span><CodeLine line={line}/></span>{'\n'}</span>)}</code></pre></div>
        </article>
        <article className="rs-panel rs-stream" data-eu-id="eu_L3_rs_stream" data-sequence={sequence}>
          <div className="rs-panel-head"><h2>Live test console</h2><span className="rs-http">HTTP {latest.status} OK</span></div>
          <div className="rs-response"><div><span>POST</span> /emails</div>
            <button type="button" id="rs-send" data-eu-id="eu_L4_rs_send" className="rs-button rs-primary" onClick={() => void send()}>
              Send Test Email <svg width="15" height="15" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 9h11m-5-5 5 5-5 5"/></svg></button></div>
          <div className="rs-receipts"><ExactGlyphReel euId="eu_L4_rs_latency" value={latest.ms + ' ms'} label="RESPONSE TIME" fontSizePx={29}
            compact tabularMono showControls={false} reducedMotion={ui.still} lowGpu={ui.still}/>
            <ol className="rs-log" aria-label="Request log" aria-live="polite" aria-relevant="additions">{receipts.map((r) =>
              <li key={r.id}><time>{r.time}</time><div><strong>{r.id}</strong><span>{r.recipient}</span></div><b>{r.status}</b></li>)}</ol></div>
        </article>
      </section>
      <section className="rs-panel rs-hooks" data-eu-id="eu_L2_rs_webhooks" hidden={mode === 'reactemail'} aria-label="Modular Webhooks">
        <div className="rs-panel-head"><h2>Modular Webhooks</h2><span className="rs-file">{rows.length} events</span></div>
        <div className="rs-filterbar" data-eu-id="eu_L3_rs_filters"><div className="rs-filter-list" role="group" aria-label="Webhook status">{states.map((s) =>
          <button key={s} id={'rs-filter-' + s} className="rs-button" aria-pressed={filter === s} onClick={() => setFilter(s)}>{s[0]!.toUpperCase() + s.slice(1)}</button>)}</div>
          <button className="rs-button" onClick={exportEvents}>Export CSV</button></div>
        <ul className="rs-webhook-list" data-eu-id="eu_L3_rs_webhook_list" data-filter={filter}>{rows.map((r) =>
          <li key={r.id}><span className="rs-state" data-state={r.state}><i/>email.{r.state}</span><span>{r.recipient}</span><time>{r.time}</time></li>)}</ul>
      </section>
      <EmailPreview visible={mode !== 'webhooks'}/>
    </main>
    <WorkspaceDialog ui={ui} title="Sandbox API Key"><label>Sending key <input aria-label="Sandbox sending key" readOnly value={apiKey}
      onFocus={(e) => e.currentTarget.select()}/></label><p>Scope: sending_access · Endpoint: /emails</p>
      <button className="rs-button rs-primary" onClick={rotateKey}>Rotate sandbox key</button></WorkspaceDialog>
    <div className="rs-toast" data-eu-id="eu_L1_rs_toast" role="status" aria-live="polite" aria-atomic="true">{ui.notice && <span>{ui.notice.text}</span>}</div>
  </div>;
}

export default ResendDevConsole;
