import React, { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { SlidingSegmentedControl, useGlassSheen } from '../refractive-glass-dock/index.js';
import { RAUNO_LAYOUTS, RAUNO_PALETTES, type RaunoLayout, type RaunoPalette } from './rauno-theme.js';
import { RAUNO_STYLES_CSS } from './styles.js';
import { RAUNO_CARDS, RAUNO_CATEGORIES, RAUNO_MODES, RAUNO_NARRATIVE, RAUNO_SECTORS, RAUNO_TIERS,
  raunoTime, type RaunoCategory, type RaunoMode, type RaunoStep } from './rauno-data.js';

const documentLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const paletteIds = Object.keys(RAUNO_PALETTES) as RaunoPalette[];
const layoutIds = Object.keys(RAUNO_LAYOUTS) as RaunoLayout[];
const isPalette = (value: unknown): value is RaunoPalette => typeof value === 'string' && Object.hasOwn(RAUNO_PALETTES, value);
const isLayout = (value: unknown): value is RaunoLayout => typeof value === 'string' && Object.hasOwn(RAUNO_LAYOUTS, value);

export interface RaunoCraftLabProps {
  readonly euId?: string;
  readonly theme?: string;
  readonly palette?: string;
  readonly layout?: string;
  readonly semanticContent?: SemanticContentPayload;
  readonly reducedMotion?: boolean;
  readonly lowGpu?: boolean;
}

function useDisplay(props: RaunoCraftLabProps) {
  const stage = useRef<HTMLElement>(null);
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(props.theme) ? props.theme : 'dark');
  const [palette, setPalette] = useState<RaunoPalette>(isPalette(props.palette) ? props.palette : 'amber-craft');
  const [layout, setLayout] = useState<RaunoLayout>(isLayout(props.layout) ? props.layout : 'lab');
  const reduced = useReducedMotion(props.reducedMotion) || Boolean(props.lowGpu);
  const before = useRef<Map<string, DOMRect> | null>(null);
  const previousLayoutProp = useRef(props.layout);

  useInsertionEffect(() => {
    if (document.getElementById('kaiwu-rauno-styles') ||
        getComputedStyle(document.documentElement).getPropertyValue('--rn-panel').trim()) return;
    const sheet = document.createElement('style');
    sheet.id = 'kaiwu-rauno-styles';
    sheet.textContent = RAUNO_STYLES_CSS;
    document.head.prepend(sheet);
  }, []);

  const chooseLayout = useCallback((next: RaunoLayout) => {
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
    if (el && before.current) playFlipFromRects(el, before.current, { durationMs: 460, easingCssVar: '--rn-ease', reducedMotion: reduced });
    before.current = null;
    return () => cancelFlipAnimations(el);
  }, [layout, reduced]);

  const narrative = (key: keyof typeof RAUNO_NARRATIVE) => {
    const text = props.semanticContent?.narrativeAtoms[key];
    return typeof text === 'string' ? text : RAUNO_NARRATIVE[key];
  };
  return { stage, reduced, theme, setTheme, palette, setPalette, layout, chooseLayout, narrative };
}

function Appearance({ display }: { display: ReturnType<typeof useDisplay> }) {
  const nextTheme = display.theme === 'dark' ? 'light' : 'dark';
  return <div className="rn-appearance" data-eu-id="eu_L3_rn_appearance" role="group" aria-label="Appearance">
    <div className="rn-swatches" role="group" aria-label="Color palette">{paletteIds.map((id) =>
      <button type="button" key={id} data-palette-choice={id} title={RAUNO_PALETTES[id].label}
        aria-label={RAUNO_PALETTES[id].label} aria-pressed={display.palette === id} onClick={() => display.setPalette(id)}>
        <i style={{ backgroundColor: RAUNO_PALETTES[id].tokens['--rn-accent'] }} /></button>)}</div>
    <button type="button" id="rn-theme-toggle" className="rn-theme" aria-label={'Switch to ' + nextTheme + ' theme'}
      title={'Switch to ' + nextTheme + ' theme'} onClick={() => display.setTheme(nextTheme)}>
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d={display.theme === 'dark' ? 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2' : 'M20 15A8.5 8.5 0 0 1 9 4a8.5 8.5 0 1 0 11 11Z'} /></svg>
    </button>
    <div className="rn-layouts" role="group" aria-label="Stage layout">{layoutIds.map((id) =>
      <button type="button" key={id} data-layout-choice={id} aria-pressed={display.layout === id}
        onClick={() => display.chooseLayout(id)}>{RAUNO_LAYOUTS[id]}</button>)}</div>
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

function polar(degrees: number, radius: number) {
  const angle = (degrees - 90) * Math.PI / 180;
  return { x: 100 + Math.cos(angle) * radius, y: 100 + Math.sin(angle) * radius };
}
function wedge(index: number) {
  const start = index * 45 - 21, end = index * 45 + 21;
  const a = polar(start, 88), b = polar(end, 88), c = polar(end, 45), d = polar(start, 45);
  return `M${a.x} ${a.y} A88 88 0 0 1 ${b.x} ${b.y} L${c.x} ${c.y} A45 45 0 0 0 ${d.x} ${d.y} Z`;
}
function RadialMenu({ expanded, toggle, announce }: { expanded: boolean; toggle(): void; announce(text: string): void }) {
  const [active, setActive] = useState(0);
  const [pointed, setPointed] = useState<number | null>(null);
  const current = pointed ?? active;
  function commit(index: number) {
    setActive(index); setPointed(index); announce('Activated ' + RAUNO_SECTORS[index]!.label);
  }
  function track(event: React.PointerEvent<SVGSVGElement>) {
    if (!expanded) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const dx = event.clientX - rect.left - rect.width / 2, dy = event.clientY - rect.top - rect.height / 2;
    const distance = Math.hypot(dx, dy) / (rect.width / 2);
    if (distance < .43 || distance > .94) { setPointed(null); return; }
    const angle = (Math.atan2(dy, dx) * 180 / Math.PI + 450) % 360;
    setPointed(Math.round(angle / 45) % 8);
  }
  return <div className="rn-radial-body" data-eu-id="eu_L3_rn_radial_menu" role="group" aria-label="Polar action menu"
    data-sector={RAUNO_SECTORS[active]!.label} data-pointed={RAUNO_SECTORS[current]!.label} data-expanded={expanded}>
    <div className="rn-dial"><svg viewBox="0 0 200 200" onPointerMove={track} onPointerLeave={() => setPointed(null)}>
      <circle cx="100" cy="100" r="97" fill="none" stroke="var(--rn-line)" strokeDasharray="1 5" />
      <g className="rn-wedges">{RAUNO_SECTORS.map((item, i) => {
        const center = polar(i * 45, 68);
        return <g key={item.label} data-sector-index={i} role="button" aria-label={item.label} tabIndex={expanded ? 0 : -1}
          aria-pressed={active === i} data-pointed={current === i} onFocus={() => setPointed(i)} onBlur={() => setPointed(null)}
          onClick={() => commit(i)} onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); commit(i); }
            if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
              event.preventDefault();
              const next = (i + (event.key === 'ArrowRight' ? 1 : -1) + 8) % 8;
              event.currentTarget.parentElement?.querySelector<SVGElement>('[data-sector-index="' + next + '"]')?.focus();
            }
          }}><title>{item.label}</title><path className="rn-wedge" d={wedge(i)} />
          <g transform={`translate(${center.x - 9},${center.y - 9}) scale(.75)`}>
            <path className="rn-action-glyph" d={item.path} fill="none" stroke="currentColor" strokeWidth="1.8"
              strokeLinecap="round" strokeLinejoin="round" /></g></g>;
      })}</g>
    </svg><button type="button" className="rn-hub" aria-label={expanded ? 'Close radial menu' : 'Open radial menu'}
      aria-expanded={expanded} onClick={toggle}>{expanded ? '−' : '+'}</button></div>
    <div className="rn-dial-readout"><span className="rn-eyebrow">POLAR ANGLE</span><strong>{String(current * 45).padStart(3, '0')}°</strong>
      <span>{RAUNO_SECTORS[current]!.label}</span><small>Active · {RAUNO_SECTORS[active]!.label}</small></div>
  </div>;
}

const startMinute = 780, endMinute = 1020;
function snap(minute: number, step: RaunoStep) {
  return Math.max(startMinute, Math.min(endMinute, Math.round(minute / step) * step));
}

function PrecisionRuler({ minute, step, update }: {
  minute: number; step: RaunoStep; update(minute: number, step: RaunoStep): void;
}) {
  const drag = useRef<{ id: number; y: number; step: RaunoStep } | null>(null);
  const ratio = (minute - startMinute) / (endMinute - startMinute);
  function scrub(event: React.PointerEvent<HTMLDivElement>) {
    const origin = drag.current;
    if (!origin || origin.id !== event.pointerId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const delta = event.clientY - origin.y;
    const gear = delta >= 36 ? 1 : delta <= -24 ? 15 : delta >= 16 && origin.step === 15 ? 5 : origin.step;
    update(startMinute + (event.clientX - bounds.left) / bounds.width * (endMinute - startMinute), gear);
  }
  const ticks = Array.from({ length: (endMinute - startMinute) / step + 1 }, (_, i) => startMinute + i * step);
  return <div className="rn-ruler" data-eu-id="eu_L3_rn_precision_ruler" data-step={step} data-minute={minute}
    role="group" aria-label="Precision timeline">
    <div className="rn-timeline-label"><strong>{raunoTime(minute)}</strong><span>{step}m snap</span></div>
    <div className="rn-track" onPointerDown={(event) => {
      if (event.button !== 0) return;
      drag.current = { id: event.pointerId, y: event.clientY, step };
      event.currentTarget.setPointerCapture(event.pointerId); scrub(event);
    }} onPointerMove={scrub} onLostPointerCapture={() => { drag.current = null; }}>
      <svg viewBox="0 0 480 66" preserveAspectRatio="none" aria-hidden="true">
        {ticks.map((tick) => {
          const x = (tick - startMinute) * 2;
          const proximity = Math.max(0, 13 - Math.abs(minute - tick));
          const h = (tick % 60 === 0 ? 43 : tick % 15 === 0 ? 29 : 14) + proximity;
          return <path key={tick} d={'M' + x + ' 65v-' + h} stroke={Math.abs(tick - minute) < 12 ? 'var(--rn-signal)' : 'var(--rn-muted)'}
            vectorEffect="non-scaling-stroke" />;
        })}</svg><i className="rn-needle" style={{ left: ratio * 100 + '%' }} />
    </div>
    <div className="rn-time-axis">{['13:00', '14:00', '15:00', '16:00', '17:00'].map((time) => <span key={time}>{time}</span>)}</div>
    <input type="range" aria-label="Timeline position" aria-valuetext={raunoTime(minute)} min={startMinute} max={endMinute}
      step={step} value={minute} onChange={(event) => update(Number(event.target.value), step)} />
  </div>;
}

function Specimen({ id }: { id: typeof RAUNO_CARDS[number]['id'] }) {
  return <svg className="rn-specimen" viewBox="0 0 168 48" fill="none" stroke="currentColor" aria-hidden="true">
    {id === 'combobox' && <><rect x="35" y="7" width="98" height="16" rx="4" /><path d="M44 15h33m40-2 3 3 3-3M42 29h83m-83 6h62m-62 6h39" /></>}
    {id === 'wheel' && <>{Array.from({ length: 17 }, (_, i) => {
      const h = 6 + 24 * Math.cos((i - 8) * Math.PI / 20);
      return <path key={i} d={'M' + (20 + i * 8) + ' ' + (23 - h / 2) + 'v' + h} strokeWidth={i === 8 ? 3 : 1}
        stroke={i === 8 ? 'var(--rn-signal)' : 'currentColor'} />;
    })}</>}
    {id === 'curve' && <><path d="M18 38h132M34 37V8m100 30V8" strokeDasharray="2 4" />
      <path d="M21 37C77 38 67 8 146 8" stroke="var(--rn-signal)" strokeWidth="2" /><circle cx="82" cy="21" r="4" fill="var(--rn-panel)" /></>}
    {id === 'fraction' && <><path d="M18 24h132" /><path d="M18 24h76" stroke="var(--rn-signal)" strokeWidth="3" />
      {[24, 44, 64, 84, 104, 124, 144].map((x) => <path key={x} d={'M' + x + ' 32v4'} />)}
      <rect x="92" y="12" width="7" height="24" rx="3" fill="var(--rn-signal)" stroke="var(--rn-panel)" /></>}
  </svg>;
}

export function RaunoCraftLab(props: RaunoCraftLabProps = {}) {
  const display = useDisplay(props), panel = usePanel();
  const [mode, setMode] = useState<RaunoMode>('radial');
  const [slow, setSlow] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [step, setStep] = useState<RaunoStep>(5);
  const [minute, setMinute] = useState(865);
  const [category, setCategory] = useState<RaunoCategory>('All');
  const [receipt, setReceipt] = useState('');
  const sheen = useGlassSheen(display.reduced);
  const speed = slow ? '0.25x' : '1.0x';
  documentLayout(() => {
    const html = display.stage.current?.ownerDocument.documentElement;
    if (!html) return;
    html.dataset.rnSlow = String(slow);
    return () => { delete html.dataset.rnSlow; };
  }, [slow, display.stage]);
  documentLayout(() => {
    for (const animation of display.stage.current?.getAnimations({ subtree: true }) ?? []) {
      if (animation.effect?.getTiming().duration === 460) animation.playbackRate = slow ? .25 : 1;
    }
  }, [slow, display.layout, display.stage]);

  function adjust(value: number, gear: RaunoStep) {
    setStep(gear); setMinute(snap(value, gear));
  }
  function chooseMode(next: RaunoMode) {
    setMode(next);
    if (next === 'radial') setExpanded(true);
    if (next === 'precision') adjust(minute, 1);
    display.stage.current?.querySelector('[data-prototype="' + next + '"]')?.scrollIntoView({ block: 'nearest' });
  }
  return <div className="rn-workspace" data-eu-id={props.euId ?? 'eu_L0_rn_workspace'} data-reduced-motion={display.reduced}
    data-low-gpu={Boolean(props.lowGpu)}>
    <a className="rn-skip" href="#rn-stage">Skip to prototypes</a>
    <header className="rn-topbar" data-eu-id="eu_L1_rn_topbar"><div className="rn-rail">
      <div className="rn-brand"><svg viewBox="0 0 28 26" fill="none" stroke="currentColor" strokeWidth="2.8" aria-hidden="true">
        <path d="m3 20 10-16m-2 18L21 6m-3 16 7-11" /></svg>Craft</div>
      <SlidingSegmentedControl euId="eu_L2_rn_modes" options={RAUNO_MODES} value={mode} onChange={chooseMode}
        ariaLabel="Prototype mode" reducedMotion={display.reduced} variant="underline" />
      <div className="rn-actions"><button type="button" className="rn-slow" id="rn-slow-toggle" data-eu-id="eu_L2_rn_slow"
        aria-label={'Slow motion · ' + speed} aria-pressed={slow} onClick={() => setSlow(!slow)}>
        <i aria-hidden="true" />{speed}</button><button ref={panel.trigger} id="rn-curves-trigger" type="button" className="rn-primary"
          data-eu-id="eu_L2_rn_curves" aria-haspopup="dialog" aria-expanded={panel.open}
          aria-controls="rn-dialog" onClick={panel.show}>Curves <span aria-hidden="true">↗</span></button></div>
    </div></header>
    <main ref={display.stage} className="rn-stage" id="rn-stage" tabIndex={-1} data-eu-id="eu_L1_rn_stage" data-mode={mode}
      data-speed={speed} data-layout={display.layout} aria-labelledby="rn-hero-title">
      <div className="rn-intro" data-eu-id="eu_L2_rn_intro"><div className="rn-title-group">
        <p className="rn-kicker">{display.narrative('rn.narrative.hero_eyebrow')}</p>
        <h1 id="rn-hero-title">{display.narrative('rn.narrative.hero_title')}</h1></div><Appearance display={display} />
        <div className="rn-telemetry" data-eu-id="eu_L3_rn_telemetry" role="group" aria-label="Motion telemetry">
          <div><span>TIMESCALE</span><strong>{speed} <small>/ {slow ? 1120 : 280}ms</small></strong></div>
          <div><span>PRECISION TIER</span><strong>{step} min <small>/ step</small></strong></div>
          <div className="rn-clock"><span>CURSOR TIME</span><div className="rn-reel"><ExactGlyphReel compact showControls={false}
            euId="eu_L4_rn_clock" label="Cursor time" value={raunoTime(minute)} fontSizePx={26}
            durationMs={slow ? 880 : 220} reducedMotion={display.reduced} /></div></div>
        </div>
      </div>
      <section className="rn-panel rn-radial" data-eu-id="eu_L2_rn_radial_bench" data-prototype="radial" data-current={mode === 'radial'}>
        <div className="rn-panel-head"><div><p className="rn-eyebrow">PROTOTYPE 01</p><h2>Polar radial menu</h2></div>
          <button type="button" className="rn-button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Close dial' : 'Open dial'}</button></div>
        <RadialMenu expanded={expanded} toggle={() => setExpanded(!expanded)} announce={setReceipt} />
      </section>
      <section className="rn-panel rn-precision" data-eu-id="eu_L2_rn_precision_bench" data-prototype="precision" data-current={mode === 'precision'}>
        <div className="rn-panel-head"><div><p className="rn-eyebrow">PROTOTYPE 02</p><h2>Adaptive precision</h2></div></div>
        <PrecisionRuler minute={minute} step={step} update={adjust} />
        <div className="rn-tier-row" data-eu-id="eu_L3_rn_tier_controls"><p>Pull down for 1m precision</p>
          <div className="rn-filters" role="group" aria-label="Precision tier">{RAUNO_TIERS.map((tier) =>
            <button key={tier.step} type="button" data-tier={tier.step} title={tier.label} aria-pressed={tier.step === step}
              onClick={() => adjust(minute, tier.step)}>{tier.step}m</button>)}</div></div>
      </section>
      <section className="rn-flashlight" data-eu-id="eu_L2_rn_flashlight_deck" data-prototype="flashlight" data-current={mode === 'flashlight'}>
        <div className="rn-panel-head"><div><p className="rn-eyebrow">PROTOTYPE 03</p><h2>Proximity spotlight</h2></div>
          <div className="rn-filters" data-eu-id="eu_L3_rn_category_filters" role="group" aria-label="Spotlight category">
            {RAUNO_CATEGORIES.map((c) => <button type="button" key={c} data-category={c} aria-pressed={c === category}
              onClick={() => setCategory(c)}>{c}</button>)}</div></div>
        <div className="rn-cards" data-eu-id="eu_L3_rn_spotlight_cards" data-category={category} {...sheen}>
          {RAUNO_CARDS.filter((card) => category === 'All' || category === card.category).map((card) =>
            <article key={card.id} data-specimen={card.id}><Specimen id={card.id} /><h3>{card.title}</h3><p>{card.detail}</p></article>)}
        </div>
      </section>
    </main>
    <dialog ref={panel.dialog} id="rn-dialog" className="rn-dialog" data-eu-id="eu_L1_rn_dialog"
      data-state={panel.open ? 'open' : 'closed'} aria-labelledby="rn-dialog-title" aria-modal="true"
      onKeyDown={trapTab} onCancel={(event) => { event.preventDefault(); panel.close(); }} onClose={panel.restore}>
      <div className="rn-dialog-head"><h2 id="rn-dialog-title">Spring Physics Parameters</h2><button type="button" id="rn-dialog-close"
        onClick={panel.close}>Close</button></div>
      <dl className="rn-parameters"><div><dt>Timing curve</dt><dd>cubic-bezier(0.22, 1, 0.36, 1)</dd></div>
        <div><dt>Motion duration</dt><dd>{slow ? 1120 : 280}ms</dd></div><div><dt>Polar sectors</dt><dd>8 × 45°</dd></div>
        <div><dt>Precision</dt><dd>{step} min / step</dd></div></dl>
      <button type="button" className="rn-primary" onClick={() => {
        setSlow(!slow); setReceipt(slow ? 'Standard speed applied' : 'Quarter speed applied'); panel.close();
      }}>{slow ? 'Apply standard speed' : 'Apply slow motion'}</button>
    </dialog>
    <div className="rn-toast" data-eu-id="eu_L1_rn_toast" role="status">{receipt}</div>
  </div>;
}
export default RaunoCraftLab;
