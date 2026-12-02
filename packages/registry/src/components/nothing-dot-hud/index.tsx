import React, { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { SlidingSegmentedControl, OrbitProgressArc } from '../refractive-glass-dock/index.js';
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
    if (el && before.current) playFlipFromRects(el, before.current, { durationMs: 460, easingCssVar: '--nd-ease', reducedMotion: reduced });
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
  return <div className="nd-appearance" data-eu-id="eu_L3_nd_appearance" role="group" aria-label="Appearance">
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
const nodes = Array.from({ length: 28 }, (_, i) => i);
const stepDots = Array.from({ length: 24 }, (_, i) => i);

function DotClock({ minute }: { minute: number }) {
  const time = [Math.floor(minute / 60) % 24, minute % 60].map((n) => String(n).padStart(2, '0')).join(':');
  return <svg className="nd-clock" viewBox="0 0 140 48" role="img" aria-label={'Clock ' + time}>
    {Array.from(time, (digit, i) => {
      const width = digit === ':' ? 1 : 3;
      const offset = [4, 36, 68, 84, 116][i]!;
      return <g key={i}>{Array.from(NOTHING_DIGITS[digit]!, (bit, index) =>
        <circle key={index} cx={offset + (index % width) * 9} cy={5 + Math.floor(index / width) * 9} r="3.3"
          fill={bit === '0' ? 'var(--nd-grid)' : digit === ':' ? 'var(--nd-accent)' : 'var(--nd-ink)'} />)}</g>;
    })}
  </svg>;
}

function GlyphRing({ zones }: { zones: readonly boolean[] }) {
  return <svg className="nd-ring" viewBox="0 0 104 104" role="img" aria-label={zones.filter(Boolean).length + ' of 4 zones lit'}>
    <circle cx="52" cy="52" r="46" fill="none" stroke="var(--nd-grid)" strokeDasharray="1 5" />
    {zones.map((active, i) => <circle key={i} cx="52" cy="52" r="36" pathLength="100" fill="none"
      stroke={active ? i === 1 ? 'var(--nd-accent)' : 'var(--nd-ink)' : 'var(--nd-grid)'} strokeWidth="7.5"
      strokeDasharray="20 80" strokeLinecap="round" transform={'rotate(' + (-83 + i * 90) + ' 52 52)'} />)}
    <circle cx="52" cy="52" r="5" fill="var(--nd-accent)" />
  </svg>;
}

function Wave({ wave }: { wave: readonly number[] }) {
  const points = wave.map((v, i) => ({ x: 6 + i * 278 / (wave.length - 1), y: 82 - v * .68 }));
  const peak = wave.indexOf(Math.max(...wave));
  return <svg className="nd-wave" viewBox="0 0 290 90" role="img" aria-label={'NPU waveform, peak ' + wave[peak] + ' percent'}>
    {[16, 46, 76].map((y) => <path key={y} d={'M0 ' + y + 'h290'} stroke="var(--nd-line)" strokeDasharray="2 5" />)}
    <polyline points={points.map(({ x, y }) => x + ',' + y).join(' ')} fill="none" strokeWidth="1.7" />
    {points.map(({ x, y }, i) => <circle key={i} cx={x} cy={y} r={i === peak ? 4.9 : 2.6}
      fill={i === peak ? '#d71921' : 'var(--nd-ink)'} />)}
  </svg>;
}

function Spectrum({ bands, sample }: { bands: readonly number[]; sample: number }) {
  return <svg className="nd-spectrum" viewBox="0 0 224 80" role="img" aria-label={'16-band spectrum, sample ' + (sample + 1)}>
    {columns.map((i) => {
      const band = bands[(i + sample) % bands.length]!;
      const lit = Math.max(1, Math.round(band * 8 / 100));
      return <g key={i}>{levels.map((row) => <circle key={row} cx={7 + i * 14} cy={73 - row * 9.5} r="3.25"
        fill={row >= lit ? 'var(--nd-grid)' : row >= 6 ? 'var(--nd-accent)' : 'var(--nd-ink)'} />)}</g>;
    })}
  </svg>;
}

function StepRing({ steps }: { steps: number }) {
  const pct = Math.round(steps / 100), lit = Math.round(steps * 24 / 10000);
  return <div className="nd-step-gauge">
    <OrbitProgressArc label="Daily step goal" percent={pct} size={72} strokeWidth={2} trackColor="var(--nd-grid)"
      valueColor="var(--nd-trace)" pointColor="var(--nd-accent)" />
    <svg viewBox="0 0 100 100" aria-hidden="true">{stepDots.map((i) => {
      const angle = i * Math.PI / 12 - Math.PI / 2;
      const fill = i >= lit ? 'var(--nd-grid)' : i >= lit - 3 ? 'var(--nd-accent)' : 'var(--nd-ink)';
      return <circle key={i} cx={50 + 44 * Math.cos(angle)} cy={50 + 44 * Math.sin(angle)} r="2.6" fill={fill} />;
    })}</svg>
  </div>;
}

function HeatMatrix({ seed }: { seed: number }) {
  const colors = ['var(--nd-grid)', 'var(--nd-line)', 'var(--nd-muted)', 'var(--nd-ink)', 'var(--nd-accent)'];
  return <svg className="nd-heat" viewBox="0 0 210 92" role="img" aria-label="28 packet nodes, five intensity levels">
    {nodes.map((i) => {
      const intensity = (i * i + seed * (i + 1) + Math.floor(i / 7)) % 5;
      return <rect key={i} data-level={intensity} x={4 + (i % 7) * 29} y={3 + Math.floor(i / 7) * 23}
        width="23" height="17" rx="2" fill={colors[intensity]} />;
    })}
  </svg>;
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
      <div className="nd-brand"><svg viewBox="0 0 30 28" fill="currentColor" aria-hidden="true">
        {[0, 1, 2, 3, 4].flatMap((row) => [0, 1, 2, 3, 4].filter((col) => col === 0 || col === 4 || row === col)
          .map((col) => <circle key={row * 5 + col} cx={4 + col * 5} cy={4 + row * 5} r="1.8" />))}</svg>NOTHING</div>
      <SlidingSegmentedControl euId="eu_L2_nd_modes" options={NOTHING_MODES} value={mode}
        onChange={changeMode} ariaLabel="Hardware mode" reducedMotion={display.reduced} variant="underline" />
      <button ref={panel.trigger} id="nd-diag-trigger" type="button" className="nd-primary"
          data-eu-id="eu_L2_nd_diag_trigger" aria-haspopup="dialog" aria-expanded={panel.open}
          aria-controls="nd-dialog" onClick={panel.show}>[+] Diagnostics</button>
    </div></header>
    <main className="nd-stage" ref={display.stage} data-eu-id="eu_L1_nd_stage" data-layout={display.layout} data-mode={mode}
      aria-labelledby="nd-os-header">
      <div className="nd-intro" data-eu-id="eu_L2_nd_intro"><div>
        <p className="nd-kicker">{display.narrative('nd.narrative.node_subtitle')}</p>
        <h1 id="nd-os-header">{display.narrative('nd.narrative.os_header')}</h1></div><Appearance display={display} /></div>
      <section className="nd-matrix" data-eu-id="eu_L2_nd_matrix" id="nd-matrix" tabIndex={-1} aria-label="Hardware telemetry">
        <article className="nd-card" data-eu-id="eu_L3_nd_dot_chrono"><div className="nd-card-head"><h2>Dot chrono</h2><b>CLK</b></div>
          <div className="nd-plot"><DotClock minute={profile.minute + elapsed} /></div>
          <div className="nd-foot"><span>LOCAL SYNC</span><strong>{profile.freq} kHz</strong></div></article>
        <article className="nd-card" data-eu-id="eu_L3_nd_glyph_ring" data-zones={zones.map(Number).join('')} data-pulse={pulse}>
          <div className="nd-card-head"><h2>Glyph ring bus</h2><b>LED</b></div>
          <div className="nd-glyph-body"><GlyphRing zones={zones} />
            <div className="nd-zone-controls" data-eu-id="eu_L4_nd_zones" role="group" aria-label="Glyph zones">
              {NOTHING_ZONES.map((label, i) => <button type="button" key={label} data-zone={i + 1} aria-label={'Z' + (i + 1) + ' ' + label}
                title={label} aria-pressed={zones[i]} onClick={() => setZones((previous) => previous.map((on, n) => i === n ? !on : on))}>
                <i /> Z{i + 1}</button>)}</div></div>
          <div className="nd-foot"><span>{lit}/4 ACTIVE</span><button type="button" id="nd-pulse" onClick={testPulse}>{pulse ? 'PULSING' : 'PULSE'}</button></div>
        </article>
        <article className="nd-card" data-eu-id="eu_L3_nd_npu_wave"><div className="nd-card-head"><h2>NPU waveform</h2><b>NPU</b></div>
          <div className="nd-plot"><Wave wave={profile.wave} /></div><div className="nd-foot"><span>LOAD {profile.load}%</span><strong>{profile.temp}°C</strong></div>
        </article>
        <article className="nd-card" data-eu-id="eu_L3_nd_spectrum" data-sample={sample}>
          <div className="nd-card-head"><h2>Audio spectrum</h2><b>FFT</b></div><div className="nd-plot"><Spectrum bands={profile.spectrum} sample={sample} /></div>
          <div className="nd-foot"><span>16 BANDS · {profile.threshold} dB</span>
            <button type="button" id="nd-resample" onClick={() => setSample((n) => n + 1)}>RESAMPLE</button></div></article>
        <article className="nd-card" data-eu-id="eu_L3_nd_step_ring"><div className="nd-card-head"><h2>Step ring</h2><b>PED</b></div>
          <div className="nd-steps-body"><StepRing steps={profile.steps} /><div><div className="nd-reel">
            <ExactGlyphReel euId="eu_L4_nd_step_count" value={profile.steps.toLocaleString('en-US')} label="Steps today"
              fontSizePx={32} compact showControls={false} reducedMotion={display.reduced} /></div><span>STEPS TODAY</span></div></div>
          <div className="nd-foot"><span>DAILY GOAL</span><strong>10,000</strong></div>
        </article>
        <article className="nd-card" data-eu-id="eu_L3_nd_heat_matrix"><div className="nd-card-head"><h2>Packet heat matrix</h2><b>NET</b></div>
          <div className="nd-plot"><HeatMatrix seed={profile.heatSeed} /></div>
          <div className="nd-foot"><span>28 NODES</span><strong>5 LEVELS</strong></div></article>
      </section>

      <section className="nd-bus" data-eu-id="eu_L2_nd_bus" aria-labelledby="nd-bus-title"><div className="nd-bus-head">
        <h2 id="nd-bus-title">Widget bus</h2><div className="nd-bus-tools">
          <div className="nd-filters" data-eu-id="eu_L3_nd_bus_filters" role="group" aria-label="Widget category">
            {NOTHING_CATEGORIES.map((c) => <button type="button" key={c} data-category={c} aria-pressed={c === category}
              onClick={() => setCategory(c)}>{c}</button>)}</div>
          <button type="button" className="nd-export" data-eu-id="eu_L3_nd_export" onClick={() => {
            downloadCsv([['mode', 'category', 'widget', 'metric', 'status'], ...widgets.map((w) =>
              [mode, w.category, w.title, metric(w.id), armed.has(w.id) ? 'ARMED' : 'IDLE'])], mode, category);
            setReceipt('Exported ' + widgets.length + ' telemetry channels');
          }}>↓ Export CSV</button></div></div>
        <div className="nd-widgets" data-eu-id="eu_L3_nd_widgets" data-category={category}>
          {widgets.map((w) => <button type="button" key={w.id} data-widget={w.id} aria-pressed={armed.has(w.id)}
            onClick={() => setArmed((previous) => {
              const next = new Set(previous);
              if (next.has(w.id)) next.delete(w.id); else next.add(w.id);
              return next;
            })}><span className="nd-widget-meta"><span>{w.category}</span><b>{armed.has(w.id) ? 'ARMED' : 'IDLE'}</b></span>
              <strong>{w.title}</strong><span className="nd-widget-readout">{w.description} · {metric(w.id)}</span></button>)}</div>
      </section>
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
