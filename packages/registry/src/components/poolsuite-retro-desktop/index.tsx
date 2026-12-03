import React, { useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { RefractiveGlassDock, SlidingSegmentedControl } from '../refractive-glass-dock/index.js';
import { computeSegmentedArcs, SegmentedArcGauge } from '../segmented-arc-gauge/index.js';
import {
  POOLSUITE_CACHE, POOLSUITE_CHANNELS, POOLSUITE_COPY, POOLSUITE_FILTERS, POOLSUITE_GENRES,
  POOLSUITE_PAUSED_SPECTRUM, POOLSUITE_RESOURCES, POOLSUITE_SPECTRUM, POOLSUITE_TREND, type PoolsuiteChannel,
} from './poolsuite-data.js';
import { POOLSUITE_LAYOUTS, POOLSUITE_PALETTES, POOLSUITE_PALETTE_ORDER, POOLSUITE_TRANSITION_MS } from './poolsuite-theme.js';
import { POOLSUITE_STYLES_CSS } from './styles.js';

type Palette = (typeof POOLSUITE_PALETTE_ORDER)[number];
type Layout = (typeof POOLSUITE_LAYOUTS)[number];
const useDocumentLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const isLayout = (value: unknown): value is Layout => POOLSUITE_LAYOUTS.some((layout) => layout === value);
const isPalette = (value: unknown): value is Palette => POOLSUITE_PALETTE_ORDER.some((id) => id === value);
const themes = POOLSUITE_PALETTE_ORDER.map((id) => ({ id, label: POOLSUITE_PALETTES[id].label }));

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
  const theme = isThemeMode(props.theme) ? props.theme : 'light';
  const [palette, setPalette] = useState<Palette>(isPalette(props.palette) ? props.palette : POOLSUITE_PALETTE_ORDER[0]);
  const nextLayout = isLayout(props.layout) ? props.layout : POOLSUITE_LAYOUTS[0];
  const [layout, setLayout] = useState(nextLayout);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  const stage = useRef<HTMLElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);

  useInsertionEffect(() => {
    if (typeof document === 'undefined' || document.getElementById('kaiwu-poolsuite-styles')) return;
    const sheet = document.createElement('style');
    sheet.id = 'kaiwu-poolsuite-styles';
    sheet.textContent = POOLSUITE_STYLES_CSS;
    document.head.prepend(sheet);
  }, []);

  // An inspector update can reassert the same palette after a local theme-tab change.
  useDocumentLayout(() => { if (isPalette(props.palette)) setPalette(props.palette); }, [props]);
  useDocumentLayout(() => {
    if (layout === nextLayout) return;
    const element = stage.current;
    cancelFlipAnimations(element);
    firstRects.current = element && !still ? captureChildRects(element) : null;
    setLayout(nextLayout);
  }, [layout, nextLayout, still]);

  useDocumentLayout(() => {
    applyDocumentThemeState(stage.current?.ownerDocument, { theme, palette, layout });
  }, [theme, palette, layout]);

  useDocumentLayout(() => {
    const element = stage.current;
    const first = firstRects.current;
    firstRects.current = null;
    if (element && first) {
      playFlipFromRects(element, first, { durationMs: POOLSUITE_TRANSITION_MS, easingCssVar: '--ps-ease', reducedMotion: still });
    }
    return () => cancelFlipAnimations(element);
  }, [layout, still]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(timer);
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

  function copy(key: keyof typeof POOLSUITE_COPY) {
    const suffix = key === 'title' ? 'os_title' : 'station_tagline';
    const text = props.semanticContent?.narrativeAtoms['ps.narrative.' + suffix];
    return typeof text === 'string' && text.trim() ? text : POOLSUITE_COPY[key];
  }

  return { theme, palette, setPalette, layout, stage, modal, opener, open, openDialog, restoreFocus, still, notice, copy,
    message: (text: string) => setNotice({ text }) };
}
type Workspace = ReturnType<typeof useWorkspace>;

function trapTab(event: React.KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== 'Tab') return;
  const controls = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled');
  const first = controls[0], last = controls[controls.length - 1];
  if (event.currentTarget.ownerDocument.activeElement === (event.shiftKey ? first : last)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

function WorkspaceDialog({ ui, channel }: { ui: Workspace; channel: PoolsuiteChannel }) {
  function cycleWallpaper() {
    ui.setPalette(POOLSUITE_PALETTE_ORDER[(POOLSUITE_PALETTE_ORDER.indexOf(ui.palette) + 1) % POOLSUITE_PALETTE_ORDER.length]!);
  }
  return <dialog ref={ui.modal} id="ps-dialog" data-eu-id="eu_L1_ps_dialog" className="ps-dialog" aria-labelledby="ps-dialog-title"
    data-state={ui.open ? 'open' : 'closed'} onKeyDown={trapTab} onClose={ui.restoreFocus}>
    <header className="ps-titlebar"><span className="ps-close-box" aria-hidden="true" />
      <h2 id="ps-dialog-title"><span>About {ui.copy('title')}</span></h2></header>
    <div className="ps-dialog-body">
      <p>{ui.copy('tagline')}</p>
      <dl className="ps-menu-readouts">
        <div><dt>Memory</dt><dd>64 MB</dd></div>
        <div><dt>On air</dt><dd>{channel.title}</dd></div>
        <div><dt>Desktop</dt><dd>{POOLSUITE_PALETTES[ui.palette].label}</dd></div>
      </dl>
      <div className="ps-dialog-actions">
        <button type="button" className="ps-button" onClick={cycleWallpaper}>Cycle Wallpaper</button>
        <button type="button" className="ps-button ps-primary" id="ps-about-close" data-initial-focus
          aria-label="Close dialog" onClick={() => ui.modal.current?.close()}>OK</button>
      </div>
    </div>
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

const apps = [
  { id: 'cassette', label: 'FM Deck', icon: '📼' },
  { id: 'stats', label: 'Stats.app', icon: '📈' },
  { id: 'system', label: 'SysInfo', icon: '💾' },
] as const;
type WindowId = (typeof apps)[number]['id'];
const number = new Intl.NumberFormat('en-US');
const listeners = POOLSUITE_CHANNELS.reduce((sum, ch) => sum + ch.listeners, 0);

function Cassette({ channel, index, playing }: { channel: PoolsuiteChannel; index: number; playing: boolean }) {
  const spectrum = playing ? POOLSUITE_SPECTRUM : POOLSUITE_PAUSED_SPECTRUM;
  return <>
    <div className="ps-cassette">
      <div className="ps-track">
        <strong>{channel.title}</strong><span>CH-0{index + 1} · {channel.bpm} BPM · {channel.genre.toUpperCase()}</span>
      </div>
      <div className="ps-reels">
        <i aria-hidden="true" /><span>SIDE {channel.side} · HI-BIAS</span><i aria-hidden="true" />
      </div>
    </div>
    <svg viewBox="0 0 354 84" className="ps-chart" role="img"
      aria-label={playing ? 'Playing, 16-band cassette spectrum' : 'Paused, 16-band cassette spectrum'}>
      <line x1="6" y1="76" x2="348" y2="76" stroke="var(--ps-line)" strokeWidth="2" />
      {spectrum.map((height, i) => <rect key={i} x={10 + i * 21} y={76 - height} width="14" height={height}
        fill={i % 2 === 0 ? 'var(--ps-accent)' : 'var(--ps-tint)'} stroke="var(--ps-line)" strokeWidth="1.5" />)}
    </svg>
  </>;
}

function Frame({ id, title, front, select, children, channel }: {
  id: WindowId; title: string; front: WindowId; select: (id: WindowId) => void; children: React.ReactNode; channel?: string;
}) {
  return <article className="ps-window" data-eu-id={'eu_L3_ps_' + id + '_win'} data-window={id} data-front={id === front} data-channel={channel}
    onFocusCapture={() => select(id)} onClick={() => select(id)} aria-label={title}>
    <header className="ps-titlebar"><span className="ps-close-box" aria-hidden="true" /><h2><span>{title}</span></h2></header>
    <div className="ps-window-body">{children}</div>
  </article>;
}

const donutArcs = computeSegmentedArcs(POOLSUITE_GENRES, 100, 0);

function ListenerStats({ still }: { still: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  return <>
    <div className="ps-stat-head">
      <div className="ps-listeners">
        <ExactGlyphReel euId="eu_L4_ps_listeners" value={number.format(listeners)} label="Listeners tuning in"
          compact showControls={false} reducedMotion={still} /> <strong>Tuning In</strong>
      </div>
      <span className="ps-growth">+18.4% TODAY</span>
    </div>
    <svg viewBox="0 0 356 96" className="ps-chart" role="img" aria-label="Listener trend from 08H to now">
      <rect x="4" y="4" width="348" height="78" fill="var(--ps-panel)" stroke="var(--ps-line)" strokeWidth="1.5" />
      {[30, 56].map((y) => <line key={y} x1="4" y1={y} x2="352" y2={y} stroke="var(--ps-line)" strokeOpacity=".16" strokeDasharray="3 3" />)}
      <polyline points={POOLSUITE_TREND.map((point) => point.join(',')).join(' ')} fill="none" stroke="var(--ps-signal)" strokeWidth="2.5" />
      {POOLSUITE_TREND.map(([x, y]) => <rect key={x} x={x - 3.5} y={y - 3.5} width="7" height="7"
        fill="var(--ps-tint)" stroke="var(--ps-line)" strokeWidth="1.5" />)}
      <g fill="var(--ps-muted)" fontSize="9">
        <text x="14" y="93">08H</text><text x="176" y="93" textAnchor="middle">12H</text><text x="338" y="93" textAnchor="end">NOW</text>
      </g>
    </svg>
    <div className="ps-genre" data-eu-id="eu_L4_ps_genre" aria-label="Genre distribution">
      <svg className="ps-donut" viewBox="0 0 92 92" role="img" aria-label="Genre share by listeners">
        <g transform="rotate(-90 46 46)" fill="none">
          <circle cx="46" cy="46" r="34" stroke="var(--ps-line)" strokeWidth="16" />
          {donutArcs.map((arc) => <circle key={arc.index} cx="46" cy="46" r="34" stroke={arc.color}
            pathLength="100" strokeWidth="13" strokeDasharray={arc.dasharray} strokeDashoffset={arc.dashoffset}
            opacity={active === null || active === arc.index ? 1 : 0.45} />)}
        </g>
      </svg>
      {/* The shared legend manages emphasis for the desktop's circular chart. */}
      <SegmentedArcGauge embedded segments={POOLSUITE_GENRES} activeIndex={active} onActiveIndexChange={setActive} reducedMotion={still}
        figureClassName="ps-legend-gauge" keyListClassName="ps-legend" dotClassName="ps-legend-dot" />
    </div>
    <dl className="ps-mini-list">
      <div><dt>PEAK CONCURRENT</dt><dd>16,410 @ 14:00</dd></div>
      <div><dt>AVG SESSION DEPTH</dt><dd>48m 12s</dd></div>
    </dl>
  </>;
}

function SystemMonitor() {
  return <>
    <svg viewBox="0 0 340 120" className="ps-chart" role="img" aria-label="System 9 resource bars">
      {POOLSUITE_RESOURCES.map(([label, usage, color], index) => {
        const y = 8 + index * 28;
        return <g key={label} fill="var(--ps-ink)" fontSize="10" fontWeight="700">
          <text x="2" y={y + 13}>{label}</text>
          <rect x="86" y={y + 2} width="208" height="14" fill="var(--ps-canvas)" stroke="var(--ps-line)" strokeWidth="1.5" />
          <rect x="86" y={y + 2} width={Math.round(usage / 100 * 208)} height="14" fill={color} stroke="var(--ps-line)" strokeWidth="1.5" />
          <text x="336" y={y + 13} textAnchor="end">{usage}%</text>
        </g>;
      })}
    </svg>
    <div className="ps-cache-heading"><span>TAPE CACHE MATRIX (21 DAYS)</span><strong>99.4%</strong></div>
    <div className="ps-heat" role="img" aria-label="Tape cache activity across 21 days">
      {POOLSUITE_CACHE.map((value, index) =>
        <span key={index} title={'Day ' + (index + 1) + ' · cache level ' + value + '/3'} data-level={value}>{index + 1}</span>)}
    </div>
    <dl className="ps-mini-list">
      <div><dt>MODEM LINK · V.90</dt><dd>56.0 KBPS OK</dd></div>
      <div><dt>DROPPED PACKETS</dt><dd>0 / 124,800</dd></div>
    </dl>
  </>;
}

export function PoolsuiteRetroDesktop(props: PoolsuiteRetroDesktopProps = {}) {
  const ui = useWorkspace(props);
  const [front, setFront] = useState<WindowId>('cassette');
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [filter, setFilter] = useState<(typeof POOLSUITE_FILTERS)[number]>('All');
  const channel = POOLSUITE_CHANNELS[index]!;
  const rows = POOLSUITE_CHANNELS.filter((row) => filter === 'All' || row.genre === filter);

  function tune(next: number) {
    const i = (next + POOLSUITE_CHANNELS.length) % POOLSUITE_CHANNELS.length;
    setIndex(i);
    setFront('cassette');
    ui.message('Tuned to ' + POOLSUITE_CHANNELS[i]!.title);
  }

  function showWindow(id: WindowId) {
    setFront(id);
    if (window.matchMedia('(max-width: 1120px)').matches) {
      ui.stage.current?.querySelector<HTMLElement>('[data-window="' + id + '"]')?.scrollIntoView({ block: 'nearest' });
    }
  }

  function downloadQueue() {
    exportCsv('poolsuite-queue-' + filter.toLowerCase() + '.csv', [
      ['channel', 'genre', 'frequency_mhz', 'bpm', 'listeners'], ...rows.map((r) => [r.title, r.genre, r.frequency, r.bpm, r.listeners]),
    ]);
    ui.message(rows.length + ' channels exported');
  }

  return <div className="ps-root" data-eu-id={props.euId ?? 'eu_L0_ps_workspace'} data-reduced-motion={ui.still}
    data-theme={ui.theme} data-palette={ui.palette} data-layout={ui.layout}>
    <a className="ps-skip" href="#ps-stage">Skip to Desktop</a>
    <div className="ps-desktop">
      <header className="ps-menubar" data-eu-id="eu_L1_ps_menu">
        <div className="ps-menu-left">
          <span className="ps-sun" aria-hidden="true">☀</span><h1 id="ps-os-title">{ui.copy('title')}</h1>
          <span className="ps-menu-item">File</span><span className="ps-menu-item">Radio</span><span className="ps-menu-item">Charts</span>
        </div>
        <SlidingSegmentedControl euId="eu_L2_ps_appearance" className="ps-theme-tabs" options={themes} value={ui.palette}
          onChange={ui.setPalette} ariaLabel="OS Theme" reducedMotion={ui.still} />
        <div className="ps-menu-right">
          <time className="ps-clock" dateTime="14:07">2:07 PM</time>
          <button type="button" className="ps-button" id="ps-about-trigger" data-eu-id="eu_L2_ps_about" ref={ui.opener}
            aria-haspopup="dialog" aria-controls="ps-dialog" aria-expanded={ui.open} onClick={ui.openDialog}>About OS</button>
        </div>
      </header>
      <main className="ps-stage" id="ps-stage" ref={ui.stage} tabIndex={-1} data-eu-id="eu_L1_ps_stage" aria-labelledby="ps-os-title">
        <div className="ps-windows-stage" data-flip-id="windows">
          <RefractiveGlassDock mode="icon-rail" className="ps-dock" euId="eu_L1_ps_nav" navEuId="eu_L2_ps_shortcut_dock"
            ariaLabel="Desktop shortcuts" reducedMotion={ui.still} lowGpu={props.lowGpu} activeRouteId={front}
            physics={{ radiusPx: 96, maxScale: 1.24, kernel: 'smoothstep' }}
            onSelectRoute={(id) => {
              const app = apps.find((item) => item.id === id);
              if (app) showWindow(app.id);
            }}
            groups={[{ id: 'programs', euId: 'eu_L3_ps_shortcuts',
              items: apps.map(({ id, label, icon }) => ({ id, label, icon, euId: 'eu_L4_ps_route_' + id })) }]} />
          <section className="ps-windows" data-eu-id="eu_L2_ps_windows" data-front={front} aria-label="Desktop windows">
            <Frame id="cassette" title="Poolsuite FM — Cassette Deck" front={front} select={setFront} channel={channel.id}>
              <Cassette channel={channel} index={index} playing={playing} />
              <div className="ps-transport" data-eu-id="eu_L4_ps_transport">
                <button type="button" className="ps-button" onClick={() => tune(index - 1)} aria-label="Previous channel">&lt;&lt; Prev</button>
                <button type="button" className="ps-button ps-primary" aria-pressed={playing}
                  onClick={() => setPlaying((value) => !value)}>{playing ? 'Pause' : 'Play'}</button>
                <button type="button" className="ps-button" id="ps-next" onClick={() => tune(index + 1)} aria-label="Next channel">Next &gt;&gt;</button>
              </div>
            </Frame>
            <Frame id="stats" title="HyperStats — Listener Telemetry" front={front} select={setFront}>
              <ListenerStats still={ui.still} />
            </Frame>
            <Frame id="system" title="System 9 — Resource Monitor" front={front} select={setFront}>
              <SystemMonitor />
            </Frame>
          </section>
        </div>
        <section className="ps-queue" data-eu-id="eu_L2_ps_queue" aria-labelledby="ps-queue-title">
          <header className="ps-queue-tools">
            <div className="ps-filters" role="group" aria-label="Filter channels">
              <h2 id="ps-queue-title">Channel Queue</h2>
              {POOLSUITE_FILTERS.map((item) =>
                <button type="button" className="ps-filter" id={'ps-filter-' + item.toLowerCase()} key={item}
                  aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}</button>)}
            </div>
            <button type="button" className="ps-button ps-primary" onClick={downloadQueue}>Export Queue .CSV</button>
          </header>
          <ul className="ps-channels" data-eu-id="eu_L3_ps_channel_list" data-filter={filter}>
            {rows.map((row) => <li key={row.id}>
              <button type="button" className="ps-channel" aria-pressed={channel.id === row.id}
                onClick={() => tune(POOLSUITE_CHANNELS.indexOf(row))}>
                <span className="ps-channel-meta"><span>{row.genre}</span><strong>{row.bpm} BPM</strong></span>
                <strong>{row.title}</strong><span className="ps-channel-listeners">{number.format(row.listeners)} listeners</span>
              </button>
            </li>)}
          </ul>
        </section>
      </main>
    </div>
    <WorkspaceDialog ui={ui} channel={channel} />
    <div data-eu-id="eu_L1_ps_toast" className="ps-toast" role="status" aria-live="polite" aria-atomic="true">
      {ui.notice?.text}
    </div>
  </div>;
}

export default PoolsuiteRetroDesktop;
