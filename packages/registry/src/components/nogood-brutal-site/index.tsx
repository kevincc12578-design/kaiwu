import React, { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { SlidingSegmentedControl } from '../refractive-glass-dock/index.js';
import { NOGOOD_LAYOUTS, NOGOOD_PALETTES } from './nogood-theme.js';
import { NOGOOD_STYLES_CSS } from './styles.js';
import { BOOK_PRICE, NOGOOD_FILTERS, NOGOOD_LOG, NOGOOD_NARRATIVE, NOGOOD_ROUTES, type NogoodFilter, type NogoodRoute } from './nogood-data.js';

type Layout = keyof typeof NOGOOD_LAYOUTS;
type Palette = keyof typeof NOGOOD_PALETTES;
const layouts = Object.keys(NOGOOD_LAYOUTS) as Layout[];
const palettes = Object.keys(NOGOOD_PALETTES) as Palette[];
const isLayout = (v: unknown): v is Layout => typeof v === 'string' && Object.hasOwn(NOGOOD_LAYOUTS, v);
const isPalette = (v: unknown): v is Palette => typeof v === 'string' && Object.hasOwn(NOGOOD_PALETTES, v);
const useDocumentLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export interface NogoodBrutalSiteProps {
  readonly euId?: string;
  readonly theme?: string;
  readonly palette?: string;
  readonly layout?: string;
  readonly semanticContent?: SemanticContentPayload;
  readonly reducedMotion?: boolean;
  readonly lowGpu?: boolean;
}

function useDisplay(props: NogoodBrutalSiteProps) {
  const stage = useRef<HTMLElement>(null);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);
  const lastLayoutProp = useRef(props.layout);
  const [layout, setLayout] = useState<Layout>(isLayout(props.layout) ? props.layout : 'bento');
  const [palette, setPalette] = useState<Palette>(isPalette(props.palette) ? props.palette : 'acid-signal');
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(props.theme) ? props.theme : 'light');
  const systemReduced = useReducedMotion();
  const reduced = systemReduced || Boolean(props.reducedMotion || props.lowGpu);

  useInsertionEffect(() => {
    if (document.getElementById('kaiwu-nogood-styles') ||
        getComputedStyle(document.documentElement).getPropertyValue('--ng-body-size').trim()) return;
    const style = document.createElement('style');
    style.id = 'kaiwu-nogood-styles';
    style.textContent = NOGOOD_STYLES_CSS;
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
      playFlipFromRects(element, firstRects.current, { durationMs: 460, easingCssVar: '--ng-ease', reducedMotion: reduced });
    }
    firstRects.current = null;
    return () => cancelFlipAnimations(element);
  }, [layout, reduced]);

  function narrative(key: keyof typeof NOGOOD_NARRATIVE) {
    const value = props.semanticContent?.narrativeAtoms[key];
    return typeof value === 'string' ? value : NOGOOD_NARRATIVE[key];
  }
  return { stage, theme, setTheme, palette, setPalette, layout, chooseLayout, reduced, narrative };
}

function Appearance({ display }: { display: ReturnType<typeof useDisplay> }) {
  const light = display.theme === 'light';
  return <div className="ng-appearance" data-eu-id="eu_L2_ng_appearance" role="group" aria-label="Display settings">
    <div className="ng-swatches" role="group" aria-label="Color palette">{palettes.map((id) =>
      <button type="button" key={id} title={NOGOOD_PALETTES[id].label} aria-label={NOGOOD_PALETTES[id].label}
        data-palette-choice={id} aria-pressed={display.palette === id} onClick={() => display.setPalette(id)}>
        <i style={{ backgroundColor: NOGOOD_PALETTES[id].tokens['--ng-accent'] }} />
      </button>)}</div>
    <button type="button" id="ng-theme-toggle" className="ng-theme" aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'}
      onClick={() => display.setTheme(light ? 'dark' : 'light')}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <path d={light ? 'M20 14a8 8 0 0 1-10-10 8.5 8.5 0 1 0 10 10Z' : 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2'}/>
      </svg>
    </button>
    <div className="ng-layouts" role="group" aria-label="Layout">{layouts.map((id) =>
      <button type="button" key={id} data-layout-choice={id} aria-pressed={display.layout === id}
        onClick={() => display.chooseLayout(id)}>{NOGOOD_LAYOUTS[id]}</button>)}</div>
  </div>;
}

function useDialog() {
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
  return { dialog, trigger, open, show, restore, close: () => dialog.current?.close() };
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

// The radio plays its own short synth sequence, so it works in the offline edition.
function useStudioRadio() {
  const [on, setOn] = useState(false);
  const player = useRef<{ context: AudioContext; timer: number } | null>(null);
  const stop = useCallback(() => {
    const playing = player.current;
    player.current = null;
    if (playing) {
      window.clearInterval(playing.timer);
      void playing.context.close().catch(() => {});
    }
  }, []);
  useEffect(() => stop, [stop]);
  function toggle(report: (message: string) => void) {
    if (player.current) {
      stop();
      setOn(false);
      report('Radio on standby.');
      return;
    }
    try {
      const context = new AudioContext();
      const notes = [110, 164.81, 220, 146.83, 130.81, 196, 164.81, 146.83];
      let beat = 0;
      function playNote() {
        if (context.state !== 'running') return;
        const voice = context.createOscillator(), amp = context.createGain();
        const at = context.currentTime;
        voice.type = beat % 2 ? 'sine' : 'triangle';
        voice.frequency.value = notes[beat++ % notes.length]!;
        amp.gain.setValueAtTime(0.0001, at);
        amp.gain.exponentialRampToValueAtTime(0.058, at + 0.015);
        amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.23);
        voice.connect(amp).connect(context.destination);
        voice.start(at);
        voice.stop(at + 0.25);
        voice.onended = () => { voice.disconnect(); amp.disconnect(); };
      }
      player.current = { context, timer: window.setInterval(playNote, 260) };
      setOn(true);
      void context.resume().then(() => {
        if (player.current?.context === context) playNote();
      }).catch(() => {
        if (player.current?.context === context) { stop(); setOn(false); report('Audio output unavailable.'); }
      });
    } catch { report('Audio output unavailable.'); }
  }
  return { on, toggle };
}

function VisorPlate() {
  const bars = Array.from({ length: 18 }, (_, i) => i);
  return <figure className="ng-plate" data-eu-id="eu_L3_ng_visor">
    <svg viewBox="0 0 400 356" role="img" aria-label="Ink and acid-green technical illustration of a chrome cyberpunk visor">
      <defs>
        <pattern id="ng-hatch" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M-1 1 1-1M0 6l6-6m-1 7 2-2" stroke="#282b23" strokeWidth="1"/></pattern>
        <pattern id="ng-dots" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r=".8" fill="#363b2e"/></pattern>
        <clipPath id="ng-glass-cut"><path d="m81 137 23-15 85-20 69 3 53 27-9 28-38 15-34-14-18-1-39 29-54 3-32-16Z"/></clipPath>
      </defs>
      <rect width="400" height="356" fill="var(--ng-paper)"/>
      <g fill="none" stroke="#424438" strokeWidth=".8" opacity=".6">
        <circle cx="201" cy="178" r="143" strokeDasharray="3 6"/><circle cx="201" cy="178" r="118"/>
        <path d="M17 178h366M201 17v318" strokeDasharray="9 5"/>
        <path d="M12 28h22m-11-11v22m343-11h22m-11-11v22M12 328h22m-11-11v22m343-11h22m-11-11v22"/>
      </g>
      <ellipse cx="209" cy="313" rx="105" ry="9" fill="url(#ng-dots)"/>
      <g stroke="#10120f" strokeWidth="3" strokeLinejoin="round">
        <path d="m113 205 24 29 31 16-3 29-45 24 10 13 57-4 66-16 20-18-14-71-28 8-15-79Z" fill="#969c89"/>
        <path d="m160 257 27 16 35-6 23-26 8 31-31 23-49 9-32-3 23-15Z" fill="url(#ng-hatch)"/>
        <path d="m97 168-9-40 12-38 42-33 48-15 62 9 40 21 28 40 2 57-21 21-13 35-37 21-28-7-16 19-22 2-47-20-25-34Z" fill="#b4b8a4"/>
        <path d="m109 109 30-28 63-22 50 5 33 18 16 25-48-24-41-4-58 17Z" fill="url(#ng-hatch)"/>
        <path d="m99 131 40-30 57-16 62 2 38 13 35 27 3 27-23 23-43 19-34-16-23 7-39 29-55-2-29-22-13-30 2-19Z" fill="#242920"/>
        <path d="m80 135 35-24 78-20 65 2 49 16 24 23-8 31-27 22-34 9-33-15-18 4-38 30-55-3-32-23-14-35Z" fill="#a3aa96"/>
        <path d="m81 137 23-15 85-20 69 3 53 27-9 28-38 15-34-14-18-1-39 29-54 3-32-16Z" fill="#151d19"/>
        <g clipPath="url(#ng-glass-cut)" stroke="none">
          <path d="m62 154 60-27 69-16 63 2 73 31-4 14-70-29-57-5-57 12-61 33Z" fill="var(--ng-accent)"/>
          <path d="m104 197 58-89 15-3-58 89Zm29 0 60-96 7-2-58 97Zm117-9 49-73 8 3-46 69Z" fill="var(--ng-paper)" opacity=".82"/>
          {bars.map((i) => <path d={'M74 ' + (132+i*3) + 'q110-48 246-15'} key={i} fill="none" stroke="var(--ng-accent)" strokeWidth=".45" opacity=".72"/>)}
        </g>
        <path d="m94 188 25 15 53 2 45-29 12-5 36 17 21-5-18 32-29 13-16-7-21 14-31 4-41-16Z" fill="#d5d6be"/>
        <path d="m129 213 40 13 30-11-14 13-17 4-29-8Zm94-15 12 6 18-5-17 11-11-3Z" fill="#30362b" strokeWidth="1.7"/>
        <path d="m292 112 23-7 17 12 8 27-9 30-19 5-11-7 13-15 7-21Z" fill="url(#ng-hatch)"/>
        <circle cx="319" cy="137" r="8" fill="#1e271f"/><circle cx="319" cy="137" r="3" fill="var(--ng-accent)" stroke="none"/>
        <path d="m135 296 33 9 42-8 43-19 15-11 27 21-34 24-68 16-63-3-17-14Z" fill="#c92a1b"/>
      </g>
      <g fill="none" stroke="#22251d" strokeWidth="1"><path d="m270 88 29-37h37m-217 135-58 63H29m209 43 40 24h66"/>{bars.map((i)=><path key={i} d={'M'+(24+i*3)+' 48v'+(i%3===0?12:6)}/>)}</g>
    </svg>
    <figcaption><b>VISOR STUDY</b><span>Ink / two spot colors</span></figcaption>
  </figure>;
}

export function NogoodBrutalSite(props: NogoodBrutalSiteProps = {}) {
  const display = useDisplay(props), panel = useDialog(), radio = useStudioRadio();
  const [route, setRoute] = useState<NogoodRoute>('work'), [filter, setFilter] = useState<NogoodFilter>('All');
  const [copies, setCopies] = useState(0), [receipt, setReceipt] = useState('');
  const edition = NOGOOD_ROUTES.find((item) => item.id === route)!;
  const total = '€' + (copies * BOOK_PRICE).toFixed(2);
  const news = 'THE NOGOOD BOOK IS OUT NOW   ✳   SELF-PUBLISHED IN AMSTERDAM   ✳   LIMITED EDITION OF 400   ✳   ';
  function addBook() { setCopies((n) => n + 1); setReceipt('The NoGood Book added to your cart.'); }
  return <div className="ng-surface" data-eu-id={props.euId ?? 'eu_L0_ng_site'} data-reduced-motion={display.reduced} data-low-gpu={Boolean(props.lowGpu)}>
    <a className="ng-skip" href="#ng-stage">Skip to artwork</a>
    <header className="ng-top" data-eu-id="eu_L1_ng_topbar">
      <div className="ng-ticker" role="region" data-eu-id="eu_L2_ng_ticker" aria-label="The NoGood Book is out now. Limited edition of 400.">
        <div className="ng-tape" aria-hidden="true">{[0,1].map((i)=><span key={i}>{news.repeat(2)}</span>)}</div>
      </div>
      <div className="ng-rail"><strong className="ng-brand">NOGOOD<span>®</span></strong>
        <SlidingSegmentedControl euId="eu_L2_ng_routes" className="ng-routes" ariaLabel="Studio sections" options={NOGOOD_ROUTES}
          value={route} onChange={setRoute} variant="underline" reducedMotion={display.reduced}/>
        <button type="button" className="ng-radio" id="ng-radio" data-eu-id="eu_L2_ng_radio" aria-pressed={radio.on}
          onClick={() => radio.toggle(setReceipt)}><i aria-hidden="true">▥</i><span>{radio.on ? 'ON AIR' : display.narrative('ng.narrative.radio_banner')}</span></button>
        <div className="ng-cart" data-eu-id="eu_L2_ng_cart" data-state={panel.open ? 'open' : 'closed'}>
          <button type="button" id="ng-cart-trigger" ref={panel.trigger} aria-haspopup="dialog" aria-expanded={panel.open}
            aria-label={'Cart, ' + total} onClick={panel.show}>Cart</button>
          <div className="ng-reel"><ExactGlyphReel euId="eu_L3_ng_cart_total" value={total} label="Cart total"
            fontSizePx={24} reducedMotion={display.reduced} compact tabularMono showControls={false}/></div>
        </div>
        <Appearance display={display}/>
      </div>
    </header>
    <main className="ng-stage" id="ng-stage" tabIndex={-1} ref={display.stage} data-eu-id="eu_L1_ng_stage" data-layout={display.layout}>
      <section className="ng-art" data-eu-id="eu_L2_ng_artwork_hero" aria-label="Featured studio work">
        <VisorPlate/>
        <div className="ng-manifesto" data-eu-id="eu_L3_ng_manifesto" data-route={route}>
          <div className="ng-mastline"><span>STUDIO NOGOOD</span><span>AMS / NL</span></div>
          <h1 id="ng-hero-title">{route === 'work' ? display.narrative('ng.narrative.hero_title') : edition.title}</h1>
          <p>{edition.copy}</p>
        </div>
      </section>
      <section className="ng-shop" data-eu-id="eu_L2_ng_shop_card" aria-labelledby="ng-shop-title">
        <div className="ng-mastline"><span>SHOP</span><span>EDITION OF 400</span></div>
        <div className="ng-book-row"><div className="ng-book" aria-hidden="true"><i>NG</i><b>VOL. 1</b></div>
          <div><small>MONOGRAPH</small><h2 id="ng-shop-title">The NoGood Book</h2><p>Hardcover / Vol. 1</p></div>
        </div>
        <button id="ng-quick-add" type="button" onClick={addBook}>Add to cart <b>+ €70</b></button>
      </section>
      <section className="ng-log" data-eu-id="eu_L2_ng_system_log" aria-labelledby="ng-log-title">
        <h2 id="ng-log-title">SYSTEM LOG</h2>
        <div className="ng-filters" data-eu-id="eu_L3_ng_log_filters" role="group" aria-label="Filter log">
          {NOGOOD_FILTERS.map((id) => <button type="button" key={id} data-filter={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{id}</button>)}
        </div>
        <ul data-eu-id="eu_L3_ng_log_rows" data-filter={filter}>{NOGOOD_LOG.filter((row)=>filter === 'All' || row.category === filter)
          .map((row)=><li key={row.key}><span>{row.key}</span><b>{row.value}</b></li>)}</ul>
      </section>
    </main>
    <dialog className="ng-dialog" ref={panel.dialog} data-eu-id="eu_L1_ng_dialog" aria-labelledby="ng-cart-title"
      data-state={panel.open ? 'open' : 'closed'} onKeyDown={trapTab} onClose={panel.restore}>
      <div className="ng-dialog-head"><h2 id="ng-cart-title">Shopping cart</h2><button id="ng-dialog-close" type="button" onClick={panel.close}>Close</button></div>
      <p>{copies === 0 ? 'Your bag is empty.' : 'The NoGood Book, Vol. 1 × ' + copies}</p>
      <div className="ng-subtotal"><span>Subtotal</span><b>{total}</b></div>
      <div className="ng-bag-actions"><button type="button" onClick={addBook}>Add a copy · €70</button>
        <button type="button" disabled={!copies} onClick={() => { setCopies(0); setReceipt('Cart cleared.'); }}>Clear cart</button></div>
    </dialog>
    <div data-eu-id="eu_L1_ng_toast" className="ng-toast" role="status" aria-live="polite">{receipt}</div>
  </div>;
}
