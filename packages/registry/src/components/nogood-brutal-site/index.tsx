import React, { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { SlidingSegmentedControl } from '../refractive-glass-dock/index.js';
import { NOGOOD_LAYOUTS, NOGOOD_PALETTES } from './nogood-theme.js';
import { NOGOOD_STYLES_CSS } from './styles.js';
import { VisorArt } from './visor-art.js';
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

export function NogoodBrutalSite(props: NogoodBrutalSiteProps = {}) {
  const display = useDisplay(props), panel = useDialog(), radio = useStudioRadio();
  const [route, setRoute] = useState<NogoodRoute>('work'), [filter, setFilter] = useState<NogoodFilter>('All');
  const [copies, setCopies] = useState(0), [receipt, setReceipt] = useState('');
  const edition = NOGOOD_ROUTES.find((item) => item.id === route)!;
  const total = '€' + (copies * BOOK_PRICE).toFixed(2);
  function addBook() { setCopies((n) => n + 1); setReceipt('The NoGood Book added to your cart.'); }
  useEffect(() => {
    if (!receipt) return;
    const timer = window.setTimeout(() => setReceipt(''), 2400);
    return () => window.clearTimeout(timer);
  }, [receipt]);
  return <div className="ng-surface" data-eu-id={props.euId ?? 'eu_L0_ng_site'} data-reduced-motion={display.reduced} data-low-gpu={Boolean(props.lowGpu)}>
    <a className="ng-skip" href="#ng-stage">Skip to artwork</a>
    <header className="ng-top" data-eu-id="eu_L1_ng_topbar">
      <div className="ng-ticker" role="region" data-eu-id="eu_L2_ng_ticker" aria-label="The NoGood Book is out now. Limited edition of 400.">
        <div className="ng-tape" aria-hidden="true">{[0,1,2,3].map(i => <span key={i}>
          THE NOGOOD BOOK IS OUT NOW <b>— ORDER YOUR COPY</b> &nbsp;&nbsp; A SELF-PUBLISHED MONOGRAPH — LIMITED EDITION OF 400
        </span>)}</div>
      </div>
      <div className="ng-rail"><div className="ng-brand"><strong>NOGOOD</strong></div>
        <SlidingSegmentedControl euId="eu_L2_ng_routes" className="ng-routes" ariaLabel="Studio sections" options={NOGOOD_ROUTES}
          value={route} onChange={setRoute} variant="underline" reducedMotion={display.reduced}/>
        <div className="ng-radio-cell"><button type="button" className="ng-radio" id="ng-radio" data-eu-id="eu_L2_ng_radio" aria-pressed={radio.on}
          onClick={() => radio.toggle(setReceipt)}><i aria-hidden="true">▥</i>{radio.on ? 'ON AIR' : display.narrative('ng.narrative.radio_banner')}</button></div>
        <div className="ng-cart" data-eu-id="eu_L2_ng_cart" data-state={panel.open ? 'open' : 'closed'}>
          <button type="button" id="ng-cart-trigger" ref={panel.trigger} aria-haspopup="dialog" aria-expanded={panel.open}
            aria-label={'Cart, ' + total} onClick={panel.show}>Cart</button>
          <div className="ng-reel"><ExactGlyphReel euId="eu_L3_ng_cart_total" value={total} label="Cart total"
            fontSizePx={15} reducedMotion={display.reduced} compact tabularMono showControls={false}/></div>
        </div>
      </div>
    </header>
    <main className="ng-stage" id="ng-stage" tabIndex={-1} ref={display.stage} data-eu-id="eu_L1_ng_stage" data-layout={display.layout}>
      <section className="ng-art" data-eu-id="eu_L2_ng_artwork_hero" aria-label="Featured studio work">
        <figure className="ng-plate" data-eu-id="eu_L3_ng_visor">
          <VisorArt/>
          <figcaption className="ng-radio-bar">
            <span>CHANNEL: {radio.on ? 'ON AIR' : 'STANDBY'}</span>
            <button type="button" aria-pressed={radio.on} onClick={() => radio.toggle(setReceipt)}>
              {radio.on ? 'STOP STREAM' : 'PLAY STREAM'}
            </button>
          </figcaption>
        </figure>
        <div className="ng-manifesto" data-eu-id="eu_L3_ng_manifesto" data-route={route}>
          <h1 id="ng-hero-title">{route === 'work' ? display.narrative('ng.narrative.hero_title') : edition.title}</h1>
          <p>{edition.copy}</p>
        </div>
      </section>
      <section className="ng-now" aria-labelledby="ng-now-title">
        <h2 id="ng-now-title">NOW</h2>
        <p>I’m preparing the next print drop and shipping <u>The NoGood Book</u> from Amsterdam.</p>
      </section>
      <section className="ng-shop" data-eu-id="eu_L2_ng_shop_card" aria-labelledby="ng-shop-title">
        <p className="ng-shop-label">SHOP &gt; LATEST</p>
        <div className="ng-shop-card">
          <svg className="ng-book-mark" viewBox="0 0 128 106" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="m35 7 76 20-22 72-76-21Zm0 0-6 5L8 82l76 21 5-4M41 14l62 17-17 58-63-17Z"/>
            <path d="m34 57 17-27 12 7-9 30m5-19 17 5m-8 18 12-32 12 3q8 2 5 12l-3 12q-3 8-10 6Z"/>
          </svg>
          <div><small>MONOGRAPH</small><h2 id="ng-shop-title">NOGOOD VOL. 1</h2></div>
          <button id="ng-quick-add" type="button" aria-label="Add the monograph for €70" onClick={addBook}>+ €70</button>
        </div>
      </section>
      <section className="ng-log" data-eu-id="eu_L2_ng_system_log" aria-labelledby="ng-log-title">
        <h2 id="ng-log-title">SYSTEM LOG</h2>
        <div className="ng-filters" data-eu-id="eu_L3_ng_log_filters" role="group" aria-label="Filter log">
          {NOGOOD_FILTERS.map((id) => <button type="button" key={id} data-filter={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{id}</button>)}
        </div>
        <ul data-eu-id="eu_L3_ng_log_rows" data-filter={filter}>{NOGOOD_LOG.filter((row)=>filter === 'All' || row.category === filter)
          .map((row)=><li key={row.key}><span>{row.key}</span><b>{row.value}</b></li>)}</ul>
      </section>
      <Appearance display={display}/>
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
