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
  const prefersReduced = useReducedMotion();
  const reduced = prefersReduced || Boolean(props.reducedMotion || props.lowGpu);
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
    if (el && before.current) playFlipFromRects(el, before.current, { durationMs: 200, easingCssVar: '--rn-ease', reducedMotion: reduced });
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
  return <div className="rn-appearance" data-eu-id="eu_L2_rn_appearance" role="group" aria-label="Appearance">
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

function RadialMenu({ expanded, toggle, announce }: { expanded: boolean; toggle(): void; announce(text: string): void }) {
  const [active, setActive] = useState(0);
  const [pointed, setPointed] = useState<number | null>(null);
  const [beam, setBeam] = useState(-90);
  const current = pointed ?? active;
  const sectorAngle = 360 / RAUNO_SECTORS.length;

  function point(index: number) {
    const target = index * sectorAngle - 90;
    setBeam((previous) => target + 360 * Math.round((previous - target) / 360));
    setPointed(index);
  }
  function clearPreview() {
    setPointed(null);
    const target = active * sectorAngle - 90;
    setBeam((previous) => target + 360 * Math.round((previous - target) / 360));
  }
  function commit(index: number) {
    setActive(index);
    point(index);
    announce('Activated ' + RAUNO_SECTORS[index]);
  }
  function track(event: React.PointerEvent<HTMLDivElement>) {
    if (!expanded) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const dx = event.clientX - rect.left - rect.width / 2, dy = event.clientY - rect.top - rect.height / 2;
    if (Math.hypot(dx, dy) < 28) { clearPreview(); return; }
    const angle = (Math.atan2(dy, dx) * 180 / Math.PI + 450) % 360;
    point(Math.round(angle / sectorAngle) % RAUNO_SECTORS.length);
  }
  return <>
    <div className="rn-panel-head"><div><p className="rn-eyebrow">PROTOTYPE 01</p><h2>Polar Radial Menu</h2></div>
      <div className="rn-actions"><span className="rn-readout">Sector: {RAUNO_SECTORS[current]} / {current * sectorAngle}deg</span>
        <button type="button" className="rn-button rn-accent-button" aria-expanded={expanded}
          onClick={toggle}>{expanded ? 'Close Dial' : 'Open Dial'}</button></div></div>
    <div className="rn-radial-body" data-eu-id="eu_L3_rn_radial_menu" role="group" aria-label="Polar action menu"
      data-sector={RAUNO_SECTORS[active]} data-pointed={RAUNO_SECTORS[current]} data-expanded={expanded}
      onPointerMove={track} onPointerLeave={clearPreview}>
      <div className="rn-ring rn-ring-outer" aria-hidden="true" />
      <div className="rn-ring rn-ring-inner" aria-hidden="true" />
      <div className="rn-beam" aria-hidden="true" style={{ transform: `rotate(${beam}deg)` }} />
      <div className="rn-sectors" inert={!expanded}>{RAUNO_SECTORS.map((label, index) =>
        <button type="button" key={label} data-sector-index={index} data-pointed={current === index}
          aria-pressed={active === index} style={{ '--rn-dial-angle': `${index * sectorAngle - 90}deg` } as React.CSSProperties}
          onFocus={() => point(index)} onBlur={clearPreview} onClick={() => commit(index)} onKeyDown={(event) => {
            if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
            event.preventDefault();
            const count = RAUNO_SECTORS.length;
            const next = (index + (event.key === 'ArrowRight' ? 1 : -1) + count) % count;
            event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-sector-index="${next}"]`)?.focus();
          }}>{label}</button>)}</div>
      <button type="button" className="rn-hub" aria-label={expanded ? 'Close radial menu' : 'Open radial menu'}
        aria-expanded={expanded} onClick={toggle}><span>HOLD / CLICK</span><strong>{RAUNO_SECTORS[current]}</strong></button>
    </div>
    <p className="rn-card-foot">Move pointer or click center hub to sweep across 8 polar actions with spring overshoot damping.</p>
  </>;
}

const startMinute = 780, endMinute = 1020;
function snap(minute: number, step: RaunoStep) {
  return Math.max(startMinute, Math.min(endMinute, Math.round(minute / step) * step));
}

function PrecisionRuler({ minute, step, update, slow, reduced }: {
  minute: number; step: RaunoStep; update(minute: number, step: RaunoStep): void; slow: boolean; reduced: boolean;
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
  const tickCount = step === 1 ? 49 : step === 5 ? 33 : 17;
  const nearest = Math.round(ratio * (tickCount - 1));
  return <div className="rn-ruler" data-eu-id="eu_L3_rn_precision_ruler" data-step={step} data-minute={minute}
    role="group" aria-label="Precision timeline">
    <div className="rn-ruler-header"><span>DRAG HORIZONTALLY · PULL DOWN FOR 1M PRECISION</span>
      <strong>{step === 1 ? 'High Precision' : step === 5 ? 'Normal' : 'Coarse'} ({step}m)</strong></div>
    <div className="rn-track" onPointerDown={(event) => {
      if (event.button !== 0) return;
      drag.current = { id: event.pointerId, y: event.clientY, step };
      event.currentTarget.setPointerCapture(event.pointerId); scrub(event);
    }} onPointerMove={scrub} onLostPointerCapture={() => { drag.current = null; }}>
      <div className="rn-ticks" aria-hidden="true">{Array.from({ length: tickCount }, (_, index) => {
        const distance = Math.abs(index - nearest);
        const major = index % 4 === 0;
        const height = (major ? 58 : 28) + Math.max(0, 24 - distance * 7);
        return <i key={index} data-major={major} data-near={distance <= 1} style={{ height }} />;
      })}</div>
      <div className="rn-needle" style={{ left: ratio * 100 + '%' }}>
        <div className="rn-thumb"><div className="rn-reel"><ExactGlyphReel compact tabularMono showControls={false}
          euId="eu_L4_rn_clock" label="Cursor time" value={raunoTime(minute)} fontSizePx={26}
          durationMs={slow ? 880 : 220} reducedMotion={reduced} /></div></div>
      </div>
    </div>
  </div>;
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
    <header className="rn-topbar" data-eu-id="eu_L1_rn_topbar">
      <div className="rn-brand"><i aria-hidden="true" /><div><strong>CRAFT</strong>
        <span>rauno.me/craft · Motion Experiments</span></div></div>
      <SlidingSegmentedControl euId="eu_L2_rn_modes" options={RAUNO_MODES} value={mode} onChange={chooseMode}
        ariaLabel="Prototype mode" reducedMotion={display.reduced} />
      <div className="rn-actions"><button type="button" className="rn-slow" id="rn-slow-toggle" data-eu-id="eu_L2_rn_slow"
        aria-label={'Toggle Slow Motion · ' + speed} aria-pressed={slow} onClick={() => setSlow(!slow)}>
        <i aria-hidden="true" /><span>Toggle Slow Motion</span><code>{speed}</code></button>
        <button ref={panel.trigger} id="rn-curves-trigger" type="button" className="rn-button"
          data-eu-id="eu_L2_rn_curves" aria-haspopup="dialog" aria-expanded={panel.open}
          aria-controls="rn-dialog" title="Spring Physics" onClick={panel.show}>Curves</button></div>
    </header>
    <main ref={display.stage} className="rn-stage" id="rn-stage" tabIndex={-1} data-eu-id="eu_L1_rn_stage" data-mode={mode}
      data-speed={speed} data-layout={display.layout} aria-labelledby="rn-hero-title">
      <div className="rn-intro" data-eu-id="eu_L2_rn_intro"><div className="rn-title-group">
        <p className="rn-kicker">{display.narrative('rn.narrative.hero_eyebrow')}</p>
        <h1 id="rn-hero-title">{display.narrative('rn.narrative.hero_title')}</h1></div>
        <div className="rn-telemetry" data-eu-id="eu_L3_rn_telemetry" role="group" aria-label="Motion telemetry">
          <div><span>TIMESCALE</span><strong>{slow ? speed : '1.00x'} ({slow ? 1120 : 280}ms)</strong></div>
          <div><span>PRECISION TIER</span><strong>{step} min / step</strong></div>
        </div>
      </div>
      <section className="rn-panel rn-radial" data-eu-id="eu_L2_rn_radial_bench" data-prototype="radial" data-current={mode === 'radial'}>
        <RadialMenu expanded={expanded} toggle={() => setExpanded(!expanded)} announce={setReceipt} />
      </section>
      <section className="rn-panel rn-precision" data-eu-id="eu_L2_rn_precision_bench" data-prototype="precision" data-current={mode === 'precision'}>
        <div className="rn-panel-head"><div><p className="rn-eyebrow">PROTOTYPE 02</p><h2>Adaptive Precision Scrubber</h2></div>
          <span className="rn-readout">{raunoTime(minute)} · {step}m snap</span></div>
        <div className="rn-precision-face">
          <PrecisionRuler minute={minute} step={step} update={adjust} slow={slow} reduced={display.reduced} />
          <div className="rn-tiers" data-eu-id="eu_L3_rn_tier_controls" role="group" aria-label="Precision tier">
            {RAUNO_TIERS.map((tier) => <button key={tier.step} type="button" data-tier={tier.step} aria-pressed={tier.step === step}
              onClick={() => adjust(minute, tier.step)}>{tier.step}m {tier.label}</button>)}</div>
        </div>
        <label className="rn-range">Timeline Scrubbing Position
          <input type="range" aria-label="Timeline position" aria-valuetext={raunoTime(minute)} min={startMinute} max={endMinute}
            step={step} value={minute} onChange={(event) => adjust(Number(event.target.value), step)} /></label>
      </section>
      <section className="rn-panel rn-flashlight" data-eu-id="eu_L2_rn_flashlight_deck" data-prototype="flashlight" data-current={mode === 'flashlight'}>
        <div className="rn-panel-head"><div><p className="rn-eyebrow">PROTOTYPE 03 · FLASHLIGHT TABS</p><h2>Proximity Spotlight Array</h2></div>
          <div className="rn-filters" data-eu-id="eu_L3_rn_category_filters" role="group" aria-label="Spotlight category">
            {RAUNO_CATEGORIES.map((c) => <button type="button" key={c} data-category={c} aria-pressed={c === category}
              onClick={() => setCategory(c)}>{c === 'All' ? 'All Cards' : c}</button>)}</div></div>
        <div className="rn-cards" data-eu-id="eu_L3_rn_spotlight_cards" data-category={category} {...sheen}>
          {RAUNO_CARDS.filter((card) => category === 'All' || category === card.category).map((card) =>
            <article key={card.id} data-specimen={card.id}><div className="rn-card-meta"><span>{card.number}</span><code>{card.type}</code></div>
              <h3>{card.title}</h3><p>{card.detail}</p></article>)}
        </div>
      </section>
      <footer className="rn-footer"><Appearance display={display} /></footer>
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
