import React, { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { RefractiveGlassDock, useGlassSheen } from '../refractive-glass-dock/index.js';
import { SegmentedArcGauge } from '../segmented-arc-gauge/index.js';
import {
  POOLSUITE_CACHE, POOLSUITE_CHANNELS, POOLSUITE_COPY, POOLSUITE_FILTERS, POOLSUITE_GENRES,
  POOLSUITE_RESOURCES, POOLSUITE_SPECTRUM, POOLSUITE_TREND, type PoolsuiteChannel,
} from './poolsuite-data.js';
import { POOLSUITE_LAYOUTS, POOLSUITE_PALETTES, POOLSUITE_PALETTE_ORDER } from './poolsuite-theme.js';
import { POOLSUITE_STYLES_CSS } from './styles.js';

type Palette = (typeof POOLSUITE_PALETTE_ORDER)[number];
type Layout = (typeof POOLSUITE_LAYOUTS)[number];
const useDocumentLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const isLayout = (value: unknown): value is Layout => POOLSUITE_LAYOUTS.some((layout) => layout === value);
const isPalette = (value: unknown): value is Palette => POOLSUITE_PALETTE_ORDER.some((id) => id === value);

export interface PoolsuiteRetroDesktopProps {
  euId?: string;
  theme?: string;
  palette?: string;
  layout?: string;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  semanticContent?: SemanticContentPayload;
}

function useWorkspace(props: PoolsuiteRetroDesktopProps) {
  const preference = useReducedMotion();
  const still = preference || props.reducedMotion === true || props.lowGpu === true;
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(props.theme) ? props.theme : 'light');
  const [palette, setPalette] = useState<Palette>(isPalette(props.palette) ? props.palette : POOLSUITE_PALETTE_ORDER[0]);
  const [layout, setLayout] = useState<Layout>(isLayout(props.layout) ? props.layout : POOLSUITE_LAYOUTS[0]);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  const stage = useRef<HTMLElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);
  const lastLayoutProp = useRef(props.layout);

  useInsertionEffect(() => {
    if (document.getElementById('kaiwu-poolsuite-styles')) return;
    const sheet = document.createElement('style');
    sheet.id = 'kaiwu-poolsuite-styles';
    sheet.textContent = POOLSUITE_STYLES_CSS;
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
    if (first) playFlipFromRects(element, first, { durationMs: 460, easingCssVar: '--ps-ease', reducedMotion: still });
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
    const text = props.semanticContent?.narrativeAtoms['ps.narrative.' + key];
    return typeof text === 'string' ? text : fallback;
  }
  return { theme, setTheme, palette, setPalette, layout, changeLayout, stage, modal, opener, open,
    openDialog, restoreFocus, still, notice, message, copy };
}
type Workspace = ReturnType<typeof useWorkspace>;

function Appearance({ ui }: { ui: Workspace }) {
  return <div className="ps-appearance" data-eu-id="eu_L2_ps_appearance">
    <button id="ps-theme-toggle" type="button" className="ps-tool" aria-label={'Switch to ' + (ui.theme === 'dark' ? 'light' : 'dark') + ' mode'}
      aria-pressed={ui.theme === 'dark'} title="Toggle light and dark" onClick={() => ui.setTheme(ui.theme === 'dark' ? 'light' : 'dark')}>
      <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="10" cy="10" r="6.8"/><path d="M10 3.2a6.8 6.8 0 0 1 0 13.6Z" fill="currentColor"/></svg>
    </button>
    <div className="ps-swatches" role="group" aria-label="Color palette">{POOLSUITE_PALETTE_ORDER.map((id) =>
      <button type="button" key={id} className="ps-swatch" data-palette-choice={id} title={POOLSUITE_PALETTES[id].label}
        aria-label={POOLSUITE_PALETTES[id].label} aria-pressed={ui.palette === id} onClick={() => ui.setPalette(id)}>
        <i style={{ backgroundColor: POOLSUITE_PALETTES[id][ui.theme]['--ps-accent'] }} /></button>)}</div>
    <div className="ps-layouts" role="group" aria-label="Workspace layout">{POOLSUITE_LAYOUTS.map((id, index) =>
      <button type="button" key={id} className="ps-tool" data-layout-choice={id} title={id + ' layout'}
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
  return <dialog ref={ui.modal} id="ps-dialog" data-eu-id="eu_L1_ps_dialog" className="ps-dialog" aria-labelledby="ps-dialog-title"
    data-state={ui.open ? 'open' : 'closed'} onKeyDown={trapTab} onClose={ui.restoreFocus}>
    <header><h2 id="ps-dialog-title">{title}</h2><button type="button" id="ps-about-close" className="ps-button" data-initial-focus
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

type WindowId = 'cassette' | 'stats' | 'system';
const windowNames = { cassette: 'FM Deck', stats: 'HyperStats', system: 'System 9' } as const;
const number = new Intl.NumberFormat('en-US');
const listeners = POOLSUITE_CHANNELS.reduce((sum, ch) => sum + ch.listeners, 0);

function ShortcutIcon({ name }: { name: WindowId }) {
  return <svg viewBox="0 0 30 28" width="28" height="27" fill="var(--ps-panel)" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    {name === 'cassette' ? <><rect x="2" y="5" width="26" height="18" rx="2" fill="var(--ps-tint)"/>
      <rect x="6" y="9" width="18" height="7" rx="3.5"/><circle cx="10" cy="12.5" r="1.6"/><circle cx="20" cy="12.5" r="1.6"/>
      <path d="m7 23 2-5h12l2 5"/></> : name === 'stats' ? <><rect x="3" y="3" width="24" height="19" rx="1"/>
      <path d="M3 7h24M6 18l5-4 4 2 8-6" fill="none"/><path d="M11 22v3h9v-3"/></> :
      <><path d="M4 2h20l3 3v20H4Z" fill="var(--ps-tint)"/><path d="M8 2h13v8H8zM8 16h15v9H8z"/><path d="M17 3v5M11 20h9"/></>}
  </svg>;
}

function CassetteArt({ channel, playing }: { channel: PoolsuiteChannel; playing: boolean }) {
  return <svg className="ps-tape" viewBox="0 0 320 153" role="img" aria-label={channel.title + ', side ' + channel.side}>
    <rect x="5" y="7" width="311" height="141" rx="10" fill="var(--ps-line)"/>
    <rect x="2" y="2" width="312" height="141" rx="9" fill="var(--ps-tint)" stroke="var(--ps-line)" strokeWidth="3"/>
    <rect x="16" y="14" width="285" height="89" rx="5" fill="var(--ps-panel)" stroke="var(--ps-line)" strokeWidth="2"/>
    <path d="M17 26h282m-282 5h282m-282 5h282" stroke="var(--ps-accent)" strokeWidth="2"/>
    <rect x="47" y="48" width="222" height="42" rx="21" fill="var(--ps-line)"/>
    {[71, 245].map((x) => <g key={x} className="ps-spool" data-turning={playing}>
      <circle cx={x} cy="69" r="16" fill="var(--ps-panel)"/>
      {[0,60,120,180,240,300].map((angle) => <path key={angle} d={'M' + x + ' 56v5'} stroke="var(--ps-line)" strokeWidth="4" transform={'rotate(' + angle + ' ' + x + ' 69)'}/>)}
      <circle cx={x} cy="69" r="5" fill="var(--ps-line)"/></g>)}
    <rect x="114" y="57" width="88" height="24" rx="3" fill="var(--ps-raised)"/><path d="M116 74q40-13 84 0v5h-84z" fill="var(--ps-signal)"/>
    <path d="m61 142 10-31h172l12 31Z" fill="var(--ps-raised)" stroke="var(--ps-line)" strokeWidth="2"/>
    {[86,230].map((x) => <circle key={x} cx={x} cy="132" r="4" fill="var(--ps-line)"/>)}
    {[[10,10],[306,10],[10,135],[306,135]].map(([x,y]) => <circle key={x + '-' + y} cx={x} cy={y} r="2.5" fill="var(--ps-line)"/>)}
    <text x="157" y="127" textAnchor="middle" fill="var(--ps-ink)" fontSize="9" fontWeight="700" letterSpacing="2">TYPE II · SIDE {channel.side}</text>
  </svg>;
}

function Frame({ id, title, front, select, children, channel }: {
  id: WindowId; title: string; front: WindowId; select: (id: WindowId) => void; children: React.ReactNode; channel?: string;
}) {
  return <article className="ps-window" data-eu-id={'eu_L3_ps_' + id + '_win'} data-window={id} data-front={id === front} data-channel={channel}
    onFocusCapture={() => select(id)} onClick={() => select(id)} aria-label={title}>
    <div className="ps-titlebar"><i aria-hidden="true"/><h2>{title}</h2><i aria-hidden="true"/></div>
    <div className="ps-window-body">{children}</div>
  </article>;
}

function ListenerStats({ still }: { still: boolean }) {
  const points = POOLSUITE_TREND.map((n, i) => [11 + i * 38, 61 - (n - 8500) / 125]);
  return <><ExactGlyphReel euId="eu_L4_ps_listeners" value={number.format(listeners)} label="LISTENERS TUNING IN" compact showControls={false}
    tabularMono fontSizePx={31} reducedMotion={still} lowGpu={still}/>
    <figure className="ps-trend"><svg viewBox="0 0 288 74" role="img" aria-label="Listeners climbed from 8,960 to 14,820">
      {[16,36,56].map((y) => <path key={y} d={'M5 ' + y + 'h278'} stroke="var(--ps-line)" strokeOpacity=".25" strokeDasharray="3 4"/>)}
      <polyline points={points.map((pt) => pt.join(',')).join(' ')} fill="none" stroke="var(--ps-signal)" strokeWidth="2.8"/>
      {points.map(([x,y]) => <rect key={x} x={x! - 2.5} y={y! - 2.5} width="5" height="5" fill="var(--ps-tint)" stroke="var(--ps-line)"/>)}</svg>
      <figcaption><span>08:00</span><span>Audience today</span><span>Now</span></figcaption></figure>
    <div className="ps-genre" data-eu-id="eu_L4_ps_genre" aria-label="Genre distribution">
      <SegmentedArcGauge embedded segments={POOLSUITE_GENRES} centerValue="FM" totalLabel="Genre mix" reducedMotion={still}
        figureClassName="ps-gauge" keyListClassName="ps-legend" readoutClassName="ps-gauge-label" />
    </div></>;
}

export function PoolsuiteRetroDesktop(props: PoolsuiteRetroDesktopProps = {}) {
  const ui = useWorkspace(props);
  const [front, setFront] = useState<WindowId>('cassette');
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [filter, setFilter] = useState<(typeof POOLSUITE_FILTERS)[number]>('All');
  const channel = POOLSUITE_CHANNELS[index]!;
  const rows = POOLSUITE_CHANNELS.filter((row) => filter === 'All' || row.genre === filter);
  const sheen = useGlassSheen(ui.still);
  function tune(next: number) {
    const i = (next + POOLSUITE_CHANNELS.length) % POOLSUITE_CHANNELS.length;
    setIndex(i);
    setFront('cassette');
    ui.message('Tuned to ' + POOLSUITE_CHANNELS[i]!.title);
  }
  function showWindow(id: WindowId) {
    setFront(id);
    if (window.matchMedia('(max-width: 720px)').matches) {
      ui.stage.current?.querySelector<HTMLElement>('[data-window="' + id + '"]')?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }
  function downloadQueue() {
    exportCsv('poolsuite-queue-' + filter.toLowerCase() + '.csv', [
      ['channel','genre','frequency_mhz','bpm','listeners'], ...rows.map((r) => [r.title, r.genre, r.frequency, r.bpm, r.listeners]),
    ]);
    ui.message(rows.length + ' channels exported');
  }
  return <div className="ps-root" data-eu-id={props.euId ?? 'eu_L0_ps_workspace'} data-reduced-motion={ui.still}>
    <a className="ps-skip" href="#ps-stage">Skip to desktop</a>
    <header className="ps-topbar" data-eu-id="eu_L1_ps_menu">
      <div className="ps-brand"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7">
        <circle cx="12" cy="12" r="4.5"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3"/></svg><strong>Poolsuite</strong><span>Finder</span></div>
      <Appearance ui={ui}/><button type="button" className="ps-button" id="ps-about-trigger" data-eu-id="eu_L2_ps_about" ref={ui.opener}
        aria-haspopup="dialog" aria-controls="ps-dialog" aria-expanded={ui.open} onClick={ui.openDialog}>About OS</button></header>
    <div className="ps-desktop">
      <RefractiveGlassDock mode="icon-rail" className="ps-dock" euId="eu_L1_ps_nav" navEuId="eu_L2_ps_shortcut_dock" ariaLabel="Desktop shortcuts"
        reducedMotion={ui.still} lowGpu={props.lowGpu} activeRouteId={front} onSelectRoute={(id) => showWindow(id as WindowId)}
        groups={[{ id: 'programs', euId: 'eu_L3_ps_shortcuts', label: 'Desktop applications', showHeader: false,
          items: (Object.keys(windowNames) as WindowId[]).map((id) => ({
            id, euId: 'eu_L4_ps_route_' + id, label: windowNames[id], icon: <ShortcutIcon name={id}/>,
          })) }]}/>
      <main className="ps-stage" id="ps-stage" ref={ui.stage} tabIndex={-1} data-eu-id="eu_L1_ps_stage" data-layout={ui.layout} aria-labelledby="ps-os-title">
        <div className="ps-intro" data-flip-id="station"><div><h1 id="ps-os-title">{ui.copy('os_title', POOLSUITE_COPY.title)}</h1>
          <p>{ui.copy('station_tagline', POOLSUITE_COPY.tagline)}</p></div><div className="ps-frequency"><i aria-hidden="true"/>{channel.frequency} FM</div></div>
        <section className="ps-windows" data-eu-id="eu_L2_ps_windows" data-front={front} aria-label="Desktop windows">
          <Frame id="cassette" title="Poolsuite FM — Cassette Deck" front={front} select={setFront} channel={channel.id}>
            <div className="ps-deck-art" {...sheen}><CassetteArt channel={channel} playing={playing}/></div>
            <div className="ps-track"><h3>{channel.title}</h3><p>CH–0{index + 1} · {channel.bpm} BPM · 192 KBPS</p></div>
            <svg viewBox="0 0 320 51" className="ps-eq" role="img" aria-label={playing ? 'Playing, 16-band spectrum' : 'Paused, 16-band spectrum'}>
              {POOLSUITE_SPECTRUM.map((_, i) => {
                const h = playing ? POOLSUITE_SPECTRUM[(i + index * 3) % 16]! * 0.6 : 3 + (i % 3) * 2;
                return <rect key={i} x={i * 20 + 3} y={47 - h} width="14" height={h} fill={i % 3 ? 'var(--ps-accent)' : 'var(--ps-tint)'} stroke="var(--ps-line)" strokeWidth="1.4"/>;
              })}</svg>
            <div className="ps-transport" data-eu-id="eu_L4_ps_transport">
              <button className="ps-button" onClick={() => tune(index - 1)} aria-label="Previous channel">Prev</button>
              <button className="ps-button ps-primary" aria-pressed={playing} onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
              <button className="ps-button" id="ps-next" onClick={() => tune(index + 1)} aria-label="Next channel">Next</button></div>
          </Frame>
          <Frame id="stats" title="HyperStats" front={front} select={setFront}><ListenerStats still={ui.still}/></Frame>
          <Frame id="system" title="System 9" front={front} select={setFront}>
            <h3 className="ps-caption">Resource monitor</h3><dl className="ps-resources">{POOLSUITE_RESOURCES.map(([label, value]) =>
              <div key={label}><dt>{label}</dt><dd><span><i style={{ width: value + '%' }}/></span><b>{value}%</b></dd></div>)}</dl>
            <h3 className="ps-caption">Tape cache · 21 days</h3><div className="ps-heat" role="img" aria-label="Tape cache activity across 21 days">{POOLSUITE_CACHE.map((v,i) =>
              <i key={i} title={'Day ' + (i + 1) + ' · cache level ' + v + '/4'} data-level={v}/>)}</div>
            <div className="ps-system-foot"><span>Modem link</span><strong>56.0 kbps</strong></div></Frame>
        </section>
        <section className="ps-queue ps-window" data-eu-id="eu_L2_ps_queue" aria-labelledby="ps-queue-title">
          <div className="ps-titlebar"><i aria-hidden="true"/><h2 id="ps-queue-title">Channel Queue</h2><i aria-hidden="true"/></div>
          <div className="ps-queue-tools"><div className="ps-filters" role="group" aria-label="Filter channels">{POOLSUITE_FILTERS.map((item) =>
            <button className="ps-button" id={'ps-filter-' + item.toLowerCase()} key={item} aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}</button>)}</div>
            <button className="ps-button" onClick={downloadQueue}>Export CSV</button></div>
          <ul className="ps-channels" data-eu-id="eu_L3_ps_channel_list" data-filter={filter}>{rows.map((r) =>
            <li key={r.id}><button className="ps-channel" aria-pressed={channel.id === r.id} onClick={() => tune(POOLSUITE_CHANNELS.indexOf(r))}>
              <b className="ps-station-id">FM {r.frequency}</b><strong>{r.title}</strong><span>{r.genre}</span><span>{r.bpm} BPM</span>
              <span>{number.format(r.listeners)} listeners</span></button></li>)}</ul>
        </section>
      </main></div>
    <WorkspaceDialog ui={ui} title="About Poolsuite OS"><p>System 9.2 · Summer radio workstation</p>
      <dl className="ps-about-specs"><div><dt>Memory</dt><dd>64 MB</dd></div><div><dt>On air</dt><dd>{channel.title}</dd></div>
        <div><dt>Desktop</dt><dd>{POOLSUITE_PALETTES[ui.palette].label}</dd></div></dl>
      <button className="ps-button" onClick={() => ui.setPalette(POOLSUITE_PALETTE_ORDER[(POOLSUITE_PALETTE_ORDER.indexOf(ui.palette) + 1) % 3]!)}>Cycle wallpaper</button>
    </WorkspaceDialog>
    <div data-eu-id="eu_L1_ps_toast" className="ps-toast" role="status" aria-live="polite" aria-atomic="true">{ui.notice && <span>{ui.notice.text}</span>}</div>
  </div>;
}

export default PoolsuiteRetroDesktop;
