import React, { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { SlidingSegmentedControl } from '../refractive-glass-dock/index.js';
import { KNOB_LAYOUTS, KNOB_PALETTES } from './knob-theme.js';
import { KNOB_STYLES_CSS } from './styles.js';
import { KNOB_FILTERS, KNOB_KEYS, KNOB_LINES, KNOB_NARRATIVE, KNOB_SPECS, type KnobFilter, type KnobLine } from './knob-data.js';

type Layout = keyof typeof KNOB_LAYOUTS;
type Palette = keyof typeof KNOB_PALETTES;
const layouts = Object.keys(KNOB_LAYOUTS) as Layout[];
const palettes = Object.keys(KNOB_PALETTES) as Palette[];
const isLayout = (v: unknown): v is Layout => typeof v === 'string' && Object.hasOwn(KNOB_LAYOUTS, v);
const isPalette = (v: unknown): v is Palette => typeof v === 'string' && Object.hasOwn(KNOB_PALETTES, v);
const useDocumentLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export interface KnobHardwareShowcaseProps {
  readonly euId?: string;
  readonly theme?: string;
  readonly palette?: string;
  readonly layout?: string;
  readonly semanticContent?: SemanticContentPayload;
  readonly reducedMotion?: boolean;
  readonly lowGpu?: boolean;
}

function useDisplay(props: KnobHardwareShowcaseProps) {
  const stage = useRef<HTMLElement>(null);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);
  const lastLayoutProp = useRef(props.layout);
  const [layout, setLayout] = useState<Layout>(isLayout(props.layout) ? props.layout : 'showcase');
  const [palette, setPalette] = useState<Palette>(isPalette(props.palette) ? props.palette : 'anodized-volt');
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(props.theme) ? props.theme : 'dark');
  const systemReduced = useReducedMotion();
  const reduced = systemReduced || Boolean(props.reducedMotion || props.lowGpu);

  useInsertionEffect(() => {
    if (document.getElementById('kaiwu-knob-styles') ||
        getComputedStyle(document.documentElement).getPropertyValue('--kb-body-size').trim()) return;
    const style = document.createElement('style');
    style.id = 'kaiwu-knob-styles';
    style.textContent = KNOB_STYLES_CSS;
    document.head.prepend(style);
  }, []);

  const chooseLayout = useCallback((next: Layout) => {
    if (next === layout) return;
    cancelFlipAnimations(stage.current);
    firstRects.current = stage.current && !reduced ? captureChildRects(stage.current) : null;
    setLayout(next);
  }, [layout, reduced]);

  useDocumentLayout(() => { if (isThemeMode(props.theme)) setTheme(props.theme); }, [props.theme]);
  useDocumentLayout(() => { if (isPalette(props.palette)) setPalette(props.palette); }, [props.palette]);
  useDocumentLayout(() => {
    if (lastLayoutProp.current !== props.layout && isLayout(props.layout)) chooseLayout(props.layout);
    lastLayoutProp.current = props.layout;
  }, [props.layout, chooseLayout]);
  useDocumentLayout(() => {
    applyDocumentThemeState(stage.current?.ownerDocument, { theme, palette, layout });
  }, [theme, palette, layout]);
  useDocumentLayout(() => {
    const element = stage.current;
    if (element && firstRects.current) {
      playFlipFromRects(element, firstRects.current, { durationMs: 460, easingCssVar: '--kb-ease', reducedMotion: reduced });
    }
    firstRects.current = null;
    return () => cancelFlipAnimations(element);
  }, [layout, reduced]);

  function narrative(key: keyof typeof KNOB_NARRATIVE) {
    const value = props.semanticContent?.narrativeAtoms[key];
    return typeof value === 'string' ? value : KNOB_NARRATIVE[key];
  }
  return { stage, theme, setTheme, palette, setPalette, layout, chooseLayout, reduced, narrative };
}

function Appearance({ display }: { display: ReturnType<typeof useDisplay> }) {
  const light = display.theme === 'light';
  return <div className="kb-appearance" data-eu-id="eu_L2_kb_appearance" role="group" aria-label="Display settings">
    <div className="kb-swatches" role="group" aria-label="Color palette">{palettes.map((id) =>
      <button type="button" key={id} title={KNOB_PALETTES[id].label} aria-label={KNOB_PALETTES[id].label}
        data-palette-choice={id} aria-pressed={display.palette === id} onClick={() => display.setPalette(id)}>
        <i style={{ backgroundColor: KNOB_PALETTES[id].tokens['--kb-accent'] }} />
      </button>)}</div>
    <button type="button" id="kb-theme-toggle" className="kb-theme" aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'}
      onClick={() => display.setTheme(light ? 'dark' : 'light')}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <path d={light ? 'M20 14a8 8 0 0 1-10-10 8.5 8.5 0 1 0 10 10Z' : 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2'}/>
      </svg>
    </button>
    <div className="kb-layouts" role="group" aria-label="Layout">{layouts.map((id) =>
      <button type="button" key={id} data-layout-choice={id} aria-pressed={display.layout === id}
        onClick={() => display.chooseLayout(id)}>{KNOB_LAYOUTS[id]}</button>)}</div>
  </div>;
}

function useDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<'order' | 'updates'>('order');
  function show(next: typeof kind, opener: HTMLButtonElement | null) {
    if (!dialog.current || dialog.current.open) return;
    trigger.current = opener;
    setKind(next);
    dialog.current.showModal();
    setOpen(true);
    dialog.current.querySelector('button')?.focus();
  }
  function restore() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  return { dialog, kind, open, show, restore, close: () => dialog.current?.close() };
}

function trapTab(event: React.KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== 'Tab') return;
  const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled)'));
  const first = controls[0], last = controls[controls.length - 1];
  if ((event.shiftKey ? first : last) === event.currentTarget.ownerDocument.activeElement) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

function Encoder({ label, value, min, max, step, onChange }: {
  label: 'LUX' | 'BPM'; value: number; min: number; max: number; step: number;
  onChange: React.Dispatch<React.SetStateAction<number>>;
}) {
  const control = useRef<HTMLButtonElement>(null);
  const adjust = useCallback((direction: number) => {
    onChange((old) => Math.min(max, Math.max(min, old + step * direction)));
  }, [max, min, onChange, step]);
  useEffect(() => {
    const button = control.current;
    if (!button) return;
    function wheel(event: WheelEvent) {
      if (!event.deltaY) return;
      event.preventDefault();
      adjust(event.deltaY < 0 ? 1 : -1);
    }
    button.addEventListener('wheel', wheel, { passive: false });
    return () => button.removeEventListener('wheel', wheel);
  }, [adjust]);
  return <div className="kb-dial-unit">
    <button ref={control} type="button" role="slider" id={'kb-' + label.toLowerCase() + '-dial'}
      className="kb-dial" aria-label={label === 'LUX' ? 'Display brightness' : 'Tempo'}
      aria-valuenow={value} aria-valuemin={min} aria-valuemax={max} aria-valuetext={value + (label === 'LUX' ? '%' : ' BPM')}
      title="Click to increase. Scroll or use arrow keys to adjust." onClick={() => adjust(1)}
      onKeyDown={(e) => {
        if (['ArrowUp','ArrowRight','ArrowDown','ArrowLeft','Home','End'].includes(e.key)) {
          e.preventDefault();
          if (e.key === 'Home' || e.key === 'End') onChange(e.key === 'Home' ? min : max);
          else adjust(e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : -1);
        }
      }}><i style={{ transform: 'rotate(' + (-135 + (value - min) * 270 / (max - min)) + 'deg)' }} /></button>
  </div>;
}

function HardwareRig({ line, reduced }: { line: KnobLine; reduced: boolean }) {
  const chassis = useRef<HTMLDivElement>(null);
  const [lastKey, setLastKey] = useState('READY');
  const [lux, setLux] = useState(78), [bpm, setBpm] = useState(124);
  function resetTilt() { chassis.current?.style.removeProperty('transform'); }
  useDocumentLayout(() => { if (reduced) resetTilt(); }, [reduced]);
  function tilt(e: React.PointerEvent<HTMLElement>) {
    if (reduced || e.pointerType === 'touch' || !chassis.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5, y = (e.clientY - rect.top) / rect.height - 0.5;
    chassis.current.style.transform = 'rotateZ(-10deg) rotateY(' + (-21 + x * 8) + 'deg) rotateX(' + (21 - y * 6) + 'deg)';
  }
  return <section className="kb-rig" data-eu-id="eu_L2_kb_hardware_rig" aria-label="Interactive k.no.b.1 keyboard"
    onPointerMove={tilt} onPointerLeave={resetTilt} onPointerCancel={resetTilt}>
    <div className="kb-pedestal"><div className="kb-chassis" ref={chassis}>
      <div className="kb-nameplate" aria-hidden="true"><span>k.no.b.1</span><i /></div>
      <div className="kb-keys" data-eu-id="eu_L3_kb_key_matrix" role="group" aria-label="Keyboard switches">
        {KNOB_KEYS.map((key) => <button key={key} type="button" data-k={key} data-rust={['ESC','TAB','FN'].includes(key)}
          className={key === 'SHIFT' ? 'kb-wide' : undefined} onClick={() => setLastKey(key)}><span>{key}</span></button>)}
      </div>
      <div className="kb-console">
        <div className="kb-lcd" data-eu-id="eu_L3_kb_lcd" data-key={lastKey} data-mode={line} role="status" aria-live="polite">
          <div className="kb-lcd-mode"><span>MODE: {line.toUpperCase()}</span><span>KEY: {lastKey}</span></div>
          <div className="kb-readings">{(['LUX','BPM'] as const).map((label) =>
            <div className="kb-reading" key={label}>
              {label === 'LUX' && <small>LUX</small>}<div className="kb-reel">
              <ExactGlyphReel euId={label === 'LUX' ? 'eu_L4_kb_lux' : 'eu_L4_kb_bpm'} label={label}
                value={label === 'LUX' ? lux + '%' : String(bpm)} fontSizePx={17} compact tabularMono showControls={false} reducedMotion={reduced}/>
              </div>{label === 'BPM' && <small>BPM</small>}
            </div>)}</div>
        </div>
        <div className="kb-dials" data-eu-id="eu_L3_kb_encoders" role="group" aria-label="Rotary encoders">
          <Encoder label="LUX" value={lux} min={10} max={100} step={6} onChange={setLux}/>
          <Encoder label="BPM" value={bpm} min={60} max={180} step={4} onChange={setBpm}/>
        </div>
      </div>
    </div></div>
  </section>;
}

function saveText(filename: string, lines: string[]) {
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function KnobHardwareShowcase(props: KnobHardwareShowcaseProps = {}) {
  const display = useDisplay(props), panel = useDialog();
  const [line, setLine] = useState<KnobLine>('keyboard');
  const [filter, setFilter] = useState<KnobFilter>('All');
  const [quantity, setQuantity] = useState(1), [toast, setToast] = useState('');
  const [email, setEmail] = useState('');
  const updatesTrigger = useRef<HTMLButtonElement>(null);
  const active = KNOB_LINES.find((item) => item.id === line)!;
  const specs = KNOB_SPECS.filter((spec) => filter === 'All' || spec.group === filter);
  const ordering = panel.kind === 'order';
  function saveSelection() {
    if (ordering) {
      saveText('knob-preorder.txt', ['KNOB / Work Louder', 'k.no.b.1 pre-order selection', 'Quantity: ' + quantity,
        'Unit price: USD 439', 'Total: USD ' + quantity * 439]);
      setToast('Pre-order sheet saved · ' + quantity + ' × k.no.b.1');
    } else {
      saveText('knob-updates.txt', ['KNOB / Work Louder', 'Firmware & restock updates', 'Email: ' + email]);
      setToast('Update request saved');
    }
    panel.close();
  }
  return <div className="kb-surface" data-eu-id={props.euId ?? 'eu_L0_kb_site'} data-reduced-motion={display.reduced} data-low-gpu={Boolean(props.lowGpu)}>
    <a href="#kb-stage" className="kb-skip">Skip to hardware</a>
    <header className="kb-top" data-eu-id="eu_L1_kb_topbar"><div className="kb-rail">
      <div className="kb-brand"><strong>KNOB</strong><small>by work louder</small></div>
      <nav className="kb-nav" aria-label="Products">
        <SlidingSegmentedControl euId="eu_L2_kb_product_lines" className="kb-lines" options={KNOB_LINES}
          value={line} onChange={setLine} ariaLabel="Hardware lines" variant="underline" reducedMotion={display.reduced}/>
        <span className="kb-new" aria-hidden="true">NEW</span>
      </nav>
      <form className="kb-updates" onSubmit={event => {
        event.preventDefault();
        panel.show('updates', updatesTrigger.current);
      }}>
        <input type="email" aria-label="Email address" placeholder="your email address" autoComplete="email"
          required value={email} onChange={event => setEmail(event.target.value)}/>
        <button type="submit" ref={updatesTrigger} aria-haspopup="dialog" aria-expanded={panel.open && !ordering}>Get Updates</button>
      </form>
    </div></header>
    <main id="kb-stage" tabIndex={-1} ref={display.stage} data-eu-id="eu_L1_kb_stage" data-layout={display.layout} className="kb-stage">
      <HardwareRig line={line} reduced={display.reduced}/>
      <section className="kb-hero" data-eu-id="eu_L2_kb_hero" data-line={line} aria-labelledby="kb-hero-title">
        <h1 id="kb-hero-title">{line === 'keyboard' ? display.narrative('kb.narrative.hero_title') : active.title}</h1>
        <p>{line === 'keyboard' ? display.narrative('kb.narrative.hardware_tagline') : active.lead}</p>
      </section>
      <div className="kb-purchase">
        <button type="button" className="kb-order" id="kb-order-trigger" data-eu-id="eu_L2_kb_order_trigger"
          aria-haspopup="dialog" aria-expanded={panel.open && ordering} onClick={event => panel.show('order', event.currentTarget)}>Order Today for $439 USD</button>
        <span>In stock, ships in 1-3 business days</span>
      </div>
      <section className="kb-specs" data-eu-id="eu_L2_kb_specs_band" aria-labelledby="kb-spec-title">
        <div className="kb-spec-head"><h2 id="kb-spec-title">Engineered Modules &amp; Tactile Details</h2>
          <div className="kb-filters" role="group" aria-label="Hardware specification category" data-eu-id="eu_L3_kb_spec_filters">
            {KNOB_FILTERS.map((name) => <button type="button" data-filter={name} aria-pressed={name === filter} key={name} onClick={() => setFilter(name)}>{name}</button>)}
          </div>
        </div>
        <ul className="kb-cards" data-eu-id="eu_L3_kb_spec_cards" data-filter={filter}>
          {specs.map((spec) => <li key={spec.label}>
            <div className="kb-card-id"><span>{spec.label}</span><svg viewBox="0 0 50 40" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.2"><path d={spec.drawing}/></svg></div>
            <h3>{spec.name}</h3><strong>{spec.measure}</strong><p>{spec.detail}</p>
          </li>)}
        </ul>
      </section>
      <Appearance display={display}/>
    </main>
    <dialog ref={panel.dialog} data-eu-id="eu_L1_kb_dialog" data-state={panel.open ? 'open' : 'closed'} aria-labelledby="kb-dialog-title"
      className="kb-dialog" onClose={panel.restore} onKeyDown={trapTab}>
      <div className="kb-dialog-head"><h2 id="kb-dialog-title">{ordering ? 'Pre-order k.no.b.1' : 'Firmware & restock updates'}</h2>
        <button id="kb-dialog-close" type="button" onClick={panel.close}>Close</button></div>
      {ordering ? <><p>Low-profile aluminum keyboard · $439 USD each</p><div className="kb-order-detail">
        <label>Quantity <select value={quantity} onChange={(e) => setQuantity(Number(e.target.value))}>{[1,2,3,4].map((n) => <option key={n}>{n}</option>)}</select></label>
        <strong>${quantity * 439} USD</strong>
      </div></> : <p>{email}</p>}
      <button type="button" className="kb-save" onClick={saveSelection}>{ordering ? 'Save pre-order sheet' : 'Save update request'}</button>
    </dialog>
    <div className="kb-toast" data-eu-id="eu_L1_kb_toast" role="status" aria-live="polite">{toast}</div>
  </div>;
}
