import React, { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { SlidingSegmentedControl } from '../refractive-glass-dock/index.js';
import { NOTHING_LAYOUTS, NOTHING_PALETTES, type NothingLayout, type NothingPalette } from './nothing-theme.js';
import { NOTHING_STYLES_CSS } from './styles.js';
import { NOTHING_CATEGORIES, NOTHING_DIGITS, NOTHING_MODES, NOTHING_NARRATIVE, NOTHING_PROFILES,
  NOTHING_WIDGETS, NOTHING_ZONES, type NothingCategory, type NothingMode } from './nothing-data.js';

const documentLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const paletteIds = Object.keys(NOTHING_PALETTES) as NothingPalette[];
const layoutIds = Object.keys(NOTHING_LAYOUTS) as NothingLayout[];
const isPalette = (value: unknown): value is NothingPalette => typeof value === 'string' && Object.hasOwn(NOTHING_PALETTES, value);
const isLayout = (value: unknown): value is NothingLayout => typeof value === 'string' && Object.hasOwn(NOTHING_LAYOUTS, value);

export interface NothingDotHudProps {
  readonly euId?: string;
  readonly theme?: string;
  readonly palette?: string;
  readonly layout?: string;
  readonly semanticContent?: SemanticContentPayload;
  readonly reducedMotion?: boolean;
  readonly lowGpu?: boolean;
}

function useDisplay(props: NothingDotHudProps) {
  const stage = useRef<HTMLElement>(null);
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(props.theme) ? props.theme : 'dark');
  const [palette, setPalette] = useState<NothingPalette>(isPalette(props.palette) ? props.palette : 'nothing-red');
  const [layout, setLayout] = useState<NothingLayout>(isLayout(props.layout) ? props.layout : 'matrix');
  const reduced = useReducedMotion(props.reducedMotion) || Boolean(props.lowGpu);
  const before = useRef<Map<string, DOMRect> | null>(null);
  const previousLayoutProp = useRef(props.layout);

  useInsertionEffect(() => {
    if (document.getElementById('kaiwu-nothing-styles') ||
        getComputedStyle(document.documentElement).getPropertyValue('--nd-panel').trim()) return;
    const sheet = document.createElement('style');
    sheet.id = 'kaiwu-nothing-styles';
    sheet.textContent = NOTHING_STYLES_CSS;
    document.head.prepend(sheet);
  }, []);

  const chooseLayout = useCallback((next: NothingLayout) => {
    if (next === layout) return;
    cancelFlipAnimations(stage.current);
    before.current = stage.current && !reduced ? captureChildRects(stage.current) : null;
    setLayout(next);
  }, [layout, reduced]);

  documentLayout(() => { if (isThemeMode(props.theme)) setTheme(props.theme); }, [props.theme]);
  documentLayout(() => { if (isPalette(props.palette)) setPalette(props.palette); }, [props.palette]);
  documentLayout(() => {
    if (props.layout !== previousLayoutProp.current && isLayout(props.layout)) chooseLayout(props.layout);
    previousLayoutProp.current = props.layout;
  }, [props.layout, chooseLayout]);
  documentLayout(() => {
    applyDocumentThemeState(stage.current?.ownerDocument, { theme, palette, layout });
  }, [theme, palette, layout]);
  documentLayout(() => {
    const el = stage.current;
    if (el && before.current) playFlipFromRects(el, before.current, { durationMs: 200, easingCssVar: '--nd-ease', reducedMotion: reduced });
    before.current = null;
    return () => cancelFlipAnimations(el);
  }, [layout, reduced]);

  const narrative = (key: keyof typeof NOTHING_NARRATIVE) => {
    const text = props.semanticContent?.narrativeAtoms[key];
    return typeof text === 'string' ? text : NOTHING_NARRATIVE[key];
  };
  return { stage, reduced, theme, setTheme, palette, setPalette, layout, chooseLayout, narrative };
}

function Appearance({ display }: { display: ReturnType<typeof useDisplay> }) {
  const nextTheme = display.theme === 'dark' ? 'light' : 'dark';
  return <div className="nd-appearance" data-eu-id="eu_L2_nd_appearance" role="group" aria-label="Appearance">
    <div className="nd-swatches" role="group" aria-label="Color palette">{paletteIds.map((id) =>
      <button type="button" key={id} data-palette-choice={id} title={NOTHING_PALETTES[id].label}
        aria-label={NOTHING_PALETTES[id].label} aria-pressed={display.palette === id} onClick={() => display.setPalette(id)}>
        <i style={{ backgroundColor: NOTHING_PALETTES[id].tokens['--nd-accent'] }} /></button>)}</div>
    <button type="button" id="nd-theme-toggle" className="nd-theme" aria-label={'Switch to ' + nextTheme + ' theme'}
      title={'Switch to ' + nextTheme + ' theme'} onClick={() => display.setTheme(nextTheme)}>
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d={display.theme === 'dark' ? 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2' : 'M20 15A8.5 8.5 0 0 1 9 4a8.5 8.5 0 1 0 11 11Z'} /></svg>
    </button>
    <div className="nd-layouts" role="group" aria-label="Stage layout">{layoutIds.map((id) =>
      <button type="button" key={id} data-layout-choice={id} aria-pressed={display.layout === id}
        onClick={() => display.chooseLayout(id)}>{NOTHING_LAYOUTS[id]}</button>)}</div>
  </div>;
}

function usePanel() {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  function show() {
    if (!dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    setOpen(true);
    dialog.current.querySelector('button')?.focus();
  }
  function restore() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  return { dialog, trigger, open, show, close: () => dialog.current?.close(), restore };
}

function trapTab(event: React.KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== 'Tab') return;
  const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
  const first = buttons[0], last = buttons[buttons.length - 1];
  const boundary = event.shiftKey ? first : last;
  if (boundary && event.currentTarget.ownerDocument.activeElement === boundary) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

function downloadCsv(rows: readonly (readonly string[])[], mode: NothingMode, category: NothingCategory) {
  const csv = rows.map((row) => row.map((field) => '"' + field.replaceAll('"', '""') + '"').join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'nothing-telemetry-' + mode + '-' + (category === 'ALL' ? 'all' : category) + '.csv';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const columns = Array.from({ length: 16 }, (_, i) => i);
const levels = Array.from({ length: 8 }, (_, i) => i);
const stepDots = Array.from({ length: 24 }, (_, i) => i);

function DotClock({ minute }: { minute: number }) {
  const time = [Math.floor(minute / 60) % 24, minute % 60].map((n) => String(n).padStart(2, '0')).join(':');
  return <svg className="nd-clock" viewBox="0 0 264 84" role="img" aria-label={'Clock ' + time}>
    {Array.from(time, (digit, i) => {
      const width = digit === ':' ? 1 : 3;
      const offset = [8, 64, 120, 148, 204][i]!;
      return <g key={i}>{Array.from(NOTHING_DIGITS[digit]!, (bit, index) =>
        <circle key={index} cx={offset + (index % width) * 14} cy={12 + Math.floor(index / width) * 14} r="4.8"
          fill={bit === '0' ? 'var(--nd-raised)' : digit === ':' ? 'var(--nd-accent)' : 'var(--nd-ink)'} />)}</g>;
    })}
  </svg>;
}

function GlyphRing({ zones }: { zones: readonly boolean[] }) {
  return <svg className="nd-ring" viewBox="0 0 104 104" role="img" aria-label={zones.filter(Boolean).length + ' of 4 zones lit'}>
    <circle cx="52" cy="52" r="24" fill="none" stroke="var(--nd-line)" strokeDasharray="1 4" />
    {zones.map((active, i) => <circle key={i} cx="52" cy="52" r="39" pathLength="100" fill="none"
      stroke={active ? i === 1 ? 'var(--nd-accent)' : 'var(--nd-ink)' : 'var(--nd-line)'} strokeWidth="5"
      strokeDasharray="20 80" strokeLinecap="round" transform={'rotate(' + (-83 + i * 90) + ' 52 52)'} />)}
    <text x="52" y="50" textAnchor="middle" fill="var(--nd-ink)" fontSize="12" fontWeight="700">{zones.filter(Boolean).length}/4</text>
    <text x="52" y="63" textAnchor="middle" fill="var(--nd-muted)" fontSize="8">ZONES</text>
  </svg>;
}

function Wave({ wave }: { wave: readonly number[] }) {
  const points = wave.map((v, i) => ({ x: 16 + i * 368 / (wave.length - 1), y: 98 - v * .82 }));
  const peak = wave.indexOf(Math.max(...wave));
  return <svg className="nd-wave" viewBox="0 0 400 122" role="img" aria-label={'NPU waveform, peak ' + wave[peak] + ' percent'}>
    {columns.flatMap((col) => levels.slice(0, 5).map((row) =>
      <circle key={col * 5 + row} cx={16 + col * 24} cy={16 + row * 18} r="1.3" fill="var(--nd-line)" />))}
    <polyline points={points.map(({ x, y }) => x + ',' + y).join(' ')} fill="none" strokeWidth="2.2" strokeLinejoin="round" />
    {points.map(({ x, y }, i) => <circle key={i} cx={x} cy={y} r={i === peak ? 4.5 : 2.8}
      fill={i === peak ? 'var(--nd-accent)' : 'var(--nd-ink)'} />)}
    {['T–11', 'T–9', 'T–7', 'T–5', 'T–3', 'NOW'].map((label, i) =>
      <text key={label} x={16 + i * 368 / 5} y="118" fill="var(--nd-muted)" fontSize="9.5" textAnchor="middle">{label}</text>)}
  </svg>;
}

function Spectrum({ bands, sample }: { bands: readonly number[]; sample: number }) {
  return <svg className="nd-spectrum" viewBox="0 0 400 124" role="img" aria-label={'16-band spectrum, sample ' + (sample + 1)}>
    {columns.map((i) => {
      const band = bands[(i + sample) % bands.length]!;
      const lit = Math.max(2, Math.round(band * 8 / 100));
      return <g key={i}>{levels.map((row) => <circle key={row} cx={14 + i * 24.5} cy={100 - row * 11} r="3.8"
        fill={row >= lit ? 'var(--nd-raised)' : row >= 6 ? 'var(--nd-accent)' : 'var(--nd-ink)'} />)}</g>;
    })}
    <text x="14" y="120" fill="var(--nd-muted)" fontSize="9.5">60HZ</text>
    <text x="195" y="120" fill="var(--nd-muted)" fontSize="9.5" textAnchor="middle">1.2KHZ</text>
    <text x="386" y="120" fill="var(--nd-muted)" fontSize="9.5" textAnchor="end">16KHZ</text>
  </svg>;
}

function StepRing({ steps }: { steps: number }) {
  const pct = Math.round(steps / 100), lit = Math.round(steps * stepDots.length / 10000);
  return <svg className="nd-step-gauge" viewBox="0 0 112 112" role="img" aria-label={'Daily step goal, ' + pct + '%'}>
    {stepDots.map((i) => {
      const angle = i * 2 * Math.PI / stepDots.length - Math.PI / 2;
      const fill = i >= lit ? 'var(--nd-line)' : i >= lit - 3 ? 'var(--nd-accent)' : 'var(--nd-ink)';
      return <circle key={i} cx={56 + 42 * Math.cos(angle)} cy={56 + 42 * Math.sin(angle)} r="3.4" fill={fill} />;
    })}
    <text x="56" y="60" textAnchor="middle" fill="var(--nd-ink)" fontSize="14" fontWeight="700">{pct}%</text>
  </svg>;
}

function HeatMatrix({ heat }: { heat: readonly number[] }) {
  return <div className="nd-heat" role="img" aria-label="28 packet nodes, five intensity levels">
    {heat.map((intensity, i) => <span key={i} data-level={intensity}>N{String(i + 1).padStart(2, '0')}</span>)}
  </div>;
}

export function NothingDotHud(props: NothingDotHudProps = {}) {
  const display = useDisplay(props), panel = usePanel();
  const [mode, setMode] = useState<NothingMode>('glyph');
  const profile = NOTHING_PROFILES[mode];
  const [zones, setZones] = useState<readonly boolean[]>(NOTHING_PROFILES.glyph.zones);
  const [sample, setSample] = useState(0);
  const [pulse, setPulse] = useState(false);
  const pulseTimer = useRef<number | undefined>(undefined);
  const [elapsed, setElapsed] = useState(0);
  const [category, setCategory] = useState<NothingCategory>('ALL');
  const [armed, setArmed] = useState<ReadonlySet<string>>(() => new Set(NOTHING_WIDGETS.filter((w) => w.armed).map((w) => w.id)));
  const [receipt, setReceipt] = useState('');
  const widgets = NOTHING_WIDGETS.filter((w) => category === 'ALL' || category === w.category);
  const lit = zones.filter(Boolean).length;

  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 60000)), 60000);
    return () => window.clearInterval(timer);
  }, [mode]);
  useEffect(() => () => window.clearTimeout(pulseTimer.current), []);

  function changeMode(next: NothingMode) {
    window.clearTimeout(pulseTimer.current);
    setPulse(false); setElapsed(0); setSample(0);
    setMode(next); setZones(NOTHING_PROFILES[next].zones);
  }
  function testPulse() {
    window.clearTimeout(pulseTimer.current);
    setPulse(true);
    setReceipt('Pulse sent to ' + lit + ' active channels');
    pulseTimer.current = window.setTimeout(() => setPulse(false), 650);
  }
  function diagnose(on: boolean) {
    setZones(NOTHING_ZONES.map(() => on));
    setReceipt(on ? 'All four zones ignited' : 'All four zones idle');
    panel.close();
  }
  function metric(id: string) {
    if (id === 'core') return profile.load + '% NPU';
    if (id === 'dac') return profile.freq + ' kHz';
    if (id === 'bus') return lit + '/4 zones';
    return profile.temp + '°C';
  }

  return <div className="nd-workspace" data-eu-id={props.euId ?? 'eu_L0_nd_workspace'} data-reduced-motion={display.reduced}
    data-low-gpu={Boolean(props.lowGpu)}>
    <a className="nd-skip" href="#nd-matrix">Skip to telemetry matrix</a>
    <header className="nd-topbar" data-eu-id="eu_L1_nd_topbar"><div className="nd-rail">
      <div className="nd-brand" data-eu-id="eu_L2_nd_intro">
        <span className="nd-brand-dot" aria-hidden="true" />
        <div><h1 id="nd-os-header">{display.narrative('nd.narrative.os_header')}</h1>
          <p>{display.narrative('nd.narrative.node_subtitle')}</p></div>
      </div>
      <SlidingSegmentedControl euId="eu_L2_nd_modes" options={NOTHING_MODES} value={mode}
        onChange={changeMode} ariaLabel="Hardware mode" reducedMotion={display.reduced} />
      <button ref={panel.trigger} id="nd-diag-trigger" type="button" className="nd-primary"
          data-eu-id="eu_L2_nd_diag_trigger" aria-haspopup="dialog" aria-expanded={panel.open}
          aria-controls="nd-dialog" onClick={panel.show}>[+] Diagnostics</button>
    </div></header>
    <main className="nd-stage" ref={display.stage} data-eu-id="eu_L1_nd_stage" data-layout={display.layout} data-mode={mode}
      aria-labelledby="nd-os-header">
      <section className="nd-matrix" data-eu-id="eu_L2_nd_matrix" id="nd-matrix" tabIndex={-1} aria-label="Hardware telemetry">
        <div className="nd-column">
        <article className="nd-card" data-eu-id="eu_L3_nd_dot_chrono"><div className="nd-card-head"><h2>[01] Dot chrono</h2><b className="nd-badge">{mode.toUpperCase()}</b></div>
          <div className="nd-plot"><DotClock minute={profile.minute + elapsed} /></div>
          <div className="nd-foot"><span>SYNC: NTP-LOCAL</span><strong>{profile.freq} KHZ</strong></div></article>
        <article className="nd-card" data-eu-id="eu_L3_nd_glyph_ring" data-zones={zones.map(Number).join('')} data-pulse={pulse}>
          <div className="nd-card-head"><h2>[02] Glyph ring bus</h2><button type="button" className="nd-button" id="nd-pulse" onClick={testPulse}>{pulse ? 'PULSING' : 'PULSE'}</button></div>
          <div className="nd-glyph-body"><GlyphRing zones={zones} />
            <div className="nd-zone-controls" data-eu-id="eu_L4_nd_zones" role="group" aria-label="Glyph zones">
              {NOTHING_ZONES.map((label, i) => <button type="button" key={label} data-zone={i + 1} aria-label={'Z' + (i + 1) + ' ' + label}
                title={label} aria-pressed={zones[i]} onClick={() => setZones((previous) => previous.map((on, n) => i === n ? !on : on))}>
                <span>Z{i + 1} · {label.toUpperCase()}</span><strong>{zones[i] ? 'ON' : 'OFF'}</strong></button>)}</div></div>
        </article></div>
        <div className="nd-column">
        <article className="nd-card" data-eu-id="eu_L3_nd_npu_wave"><div className="nd-card-head"><h2>[03] NPU / CPU dot waveform</h2><strong>LOAD {profile.load}% · {profile.temp}°C</strong></div>
          <div className="nd-plot"><Wave wave={profile.wave} /></div><div className="nd-foot"><span>PEAK SPIKE</span><span>WINDOW: {profile.wave.length} SAMPLES</span></div>
        </article>
        <article className="nd-card" data-eu-id="eu_L3_nd_spectrum" data-sample={sample}>
          <div className="nd-card-head"><h2>[04] Audio glyph spectrum</h2><b>[16 BANDS · LIVE]</b></div><div className="nd-plot"><Spectrum bands={profile.spectrum} sample={sample} /></div>
          <div className="nd-foot"><span>THRESHOLD: {profile.threshold.toFixed(1)} DB</span>
            <button type="button" id="nd-resample" onClick={() => setSample((n) => n + 1)}>RESAMPLE</button></div></article></div>
        <div className="nd-column">
        <article className="nd-card" data-eu-id="eu_L3_nd_step_ring"><div className="nd-card-head"><h2>[05] Step dot ring</h2><b>[GOAL 10K]</b></div>
          <div className="nd-steps-body"><StepRing steps={profile.steps} /><div><div className="nd-reel">
            <ExactGlyphReel euId="eu_L4_nd_step_count" value={profile.steps.toLocaleString('en-US')} label="Steps today"
              fontSizePx={28} compact showControls={false} reducedMotion={display.reduced} /></div><span>STEPS TODAY</span></div></div>
        </article>
        <article className="nd-card" data-eu-id="eu_L3_nd_heat_matrix"><div className="nd-card-head"><h2>[06] Packet heat matrix</h2><b>28 NODES</b></div>
          <div className="nd-plot"><HeatMatrix heat={profile.heat} /></div>
          <div className="nd-foot"><span>PACKET ACTIVITY</span><span>5 LEVELS</span></div></article></div>
      </section>

      <section className="nd-bus" data-eu-id="eu_L2_nd_bus" aria-labelledby="nd-bus-title"><div className="nd-bus-head">
        <div className="nd-bus-tools"><h2 id="nd-bus-title">[WIDGET BUS]</h2>
          <div className="nd-filters" data-eu-id="eu_L3_nd_bus_filters" role="group" aria-label="Widget category">
            {NOTHING_CATEGORIES.map((c) => <button type="button" key={c} data-category={c} aria-pressed={c === category}
              onClick={() => setCategory(c)}>{c}</button>)}</div>
        </div><button type="button" className="nd-export" data-eu-id="eu_L3_nd_export" onClick={() => {
            downloadCsv([['mode', 'category', 'widget', 'metric', 'status'], ...widgets.map((w) =>
              [mode, w.category, w.title, metric(w.id), armed.has(w.id) ? 'ARMED' : 'IDLE'])], mode, category);
            setReceipt('Exported ' + widgets.length + ' telemetry channels');
          }}>[↓] EXPORT TELEMETRY .CSV</button></div>
        <div className="nd-widgets" data-eu-id="eu_L3_nd_widgets" data-category={category}>
          {widgets.map((w) => <button type="button" key={w.id} data-widget={w.id} aria-pressed={armed.has(w.id)}
            onClick={() => setArmed((previous) => {
              const next = new Set(previous);
              if (next.has(w.id)) next.delete(w.id); else next.add(w.id);
              return next;
            })}><span className="nd-widget-meta"><span>[{w.category}]</span><b>{armed.has(w.id) ? 'ARMED' : 'IDLE'}</b></span>
              <strong>{w.title} · {metric(w.id)}</strong><span className="nd-widget-readout">{w.description}</span></button>)}</div>
      </section>
      <footer className="nd-footer"><Appearance display={display} /></footer>
    </main>
    <dialog ref={panel.dialog} id="nd-dialog" className="nd-dialog" data-eu-id="eu_L1_nd_dialog"
      data-state={panel.open ? 'open' : 'closed'} aria-labelledby="nd-dialog-title" aria-modal="true"
      onKeyDown={trapTab} onCancel={(event) => { event.preventDefault(); panel.close(); }} onClose={panel.restore}>
      <div className="nd-dialog-head"><h2 id="nd-dialog-title">GLYPH DIAGNOSTICS</h2><button type="button" id="nd-dialog-close" onClick={panel.close}>Close</button></div>
      <div className="nd-diag-state"><GlyphRing zones={zones} /><div><strong>{lit} / 4</strong><p>CHANNELS ACTIVE</p></div></div>
      <div className="nd-diag-actions"><button type="button" className="nd-primary" onClick={() => diagnose(true)}>IGNITE ALL</button>
        <button type="button" onClick={() => diagnose(false)}>STEALTH ZERO</button></div>
    </dialog>
    <div className="nd-toast" role="status" data-eu-id="eu_L1_nd_toast">{receipt}</div>
  </div>;
}

export default NothingDotHud;
