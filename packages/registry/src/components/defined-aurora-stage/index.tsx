import React, { useCallback, useEffect, useId, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { AuroraVectorFallback, CompanyPlateDefinitions } from './AuroraVectorFallback.js';
import { CHAPTER_LINKS, COMPANIES, FOUNDERS, INSIGHTS, PRINCIPLES, SECTORS, auroraNarrative, type FieldNote, type Sector } from './aurora-data.js';
import { AURORA_LAYOUTS, SPECTRA, applyAuroraTheme, layoutFor, spectrumFor, type AuroraLayout, type AuroraPalette, type AuroraSpectrum } from './aurora-theme.js';
import { mountAuroraField, type AuroraFieldSettings } from './aurora-webgl.js';
import { AURORA_STYLES_CSS } from './styles.js';

const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
type View = { kind: 'lab' | 'manifesto' } | { kind: 'detail'; note: FieldNote };
type OpenView = (view: View, trigger: HTMLButtonElement) => void;
export interface DefinedAuroraStageProps {
  euId?: string;
  theme?: string;
  palette?: string;
  layout?: string;
  lowGpu?: boolean;
  reducedMotion?: boolean;
  semanticContent?: SemanticContentPayload;
}

function Brand() {
  const id = useId();
  return <a className="df-brand" data-eu-id="eu_L2_df_brand" href="#df-cover" aria-label="Defined, back to the frontier">
    <svg className="df-duet" viewBox="0 0 14 33" aria-hidden="true"><circle cx="7" cy="7" r="5.2" fill="currentColor"/>
      <circle cx="7" cy="25" r="5.1" fill="none" stroke="currentColor" strokeWidth="1.35"/></svg>
    <svg className="df-word" viewBox="0 0 1400 280" aria-hidden="true" fill="currentColor">
      <defs>
        <path id={id+'d'} fillRule="evenodd" d="M171 0h50v275h-50v-29c-14 22-38 34-67 34C45 280 0 235 0 172S45 65 104 65c29 0 53 12 67 34zm-56 105c-37 0-62 27-62 67s25 68 62 68 58-29 58-68-22-67-58-67z"/>
        <path id={id+'e'} fillRule="evenodd" d="M220 178v9H52c5 33 28 53 62 53 25 0 44-10 55-27h49c-14 43-52 67-105 67C49 280 0 237 0 172 0 107 48 65 112 65c68 0 108 45 108 113zM52 154h117c-5-31-26-50-57-50s-54 19-60 50z"/>
      </defs>
      <use href={'#'+id+'d'}/><use href={'#'+id+'e'} x="237"/>
      <path d="M507 275V107h-34V70h34V55c0-40 25-55 75-55h36v38h-24c-27 0-37 7-37 26v6h118v205h-50V107h-68v168z"/>
      <circle cx="650" cy="23" r="23"/><path d="M717 275V70h50v28c17-23 38-33 68-33 54 0 89 37 89 96v114h-50V169c0-42-18-63-51-63-34 0-56 24-56 63v106z"/>
      <use href={'#'+id+'e'} x="942"/><use href={'#'+id+'d'} x="1179"/>
    </svg>
  </a>;
}

function RollingMetric({ id, value, label, still }: { id: string; value: string; label: string; still: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const [starting, setStarting] = useState(false);
  const played = useRef(false);
  useEffect(() => {
    if (still || played.current || !host.current) return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      played.current = true;
      observer.disconnect();
      setStarting(true);
    }, { threshold: .5 });
    observer.observe(host.current);
    return () => observer.disconnect();
  }, [still]);
  useEffect(() => {
    if (!starting) return;
    const frame = requestAnimationFrame(() => setStarting(false));
    return () => cancelAnimationFrame(frame);
  }, [starting]);
  return <div ref={host} className="df-metric">
    <ExactGlyphReel euId={id} value={starting && !still ? value.replace(/\d/g,'0') : value}
      label={label} fontSizePx={56} compact showControls={false} reducedMotion={still} lowGpu={still}/>
    <p>{label}</p>
  </div>;
}

function Portfolio({ prefix, still, open }: { prefix: string; still: boolean; open: OpenView }) {
  const [sector, setSector] = useState<Sector>('all');
  const companies = sector === 'all' ? COMPANIES : COMPANIES.filter(company => company.sectors.includes(sector));
  return <section className="df-section df-portfolio" id="df-portfolio" data-eu-id="eu_L2_df_portfolio"
    data-scroll-chapter="ch-outliers" data-scroll-progress="0" aria-labelledby="df-outliers">
    <div className="df-heading"><div><p className="df-kicker">Selected portfolio</p><h2 id="df-outliers">We build outliers.</h2></div></div>
    <div className="df-filters" data-eu-id="eu_L3_df_sectors" role="group" aria-label="Filter by industry">
      {(Object.keys(SECTORS) as Sector[]).map(id => <button type="button" key={id} data-sector={id}
        aria-controls="df-wall" aria-pressed={sector===id} onClick={() => setSector(id)}>{SECTORS[id]}</button>)}
      <output className="df-count" aria-live="polite">{companies.length} companies</output>
    </div>
    <ul id="df-wall" className="df-wall" data-eu-id="eu_L3_df_wall" data-active-sector={sector} data-visible-count={companies.length}>
      {companies.map(company => <li key={company.id} data-industries={company.sectors.join(' ')}>
        <button type="button" className="df-company" data-detail={company.id} aria-haspopup="dialog" aria-label={'Read the '+company.title+' dossier'}
          onClick={event => open({ kind:'detail', note:company },event.currentTarget)}>
          <svg className="df-art" viewBox="0 100 640 434" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <use href={'#'+prefix+'-art-'+company.id} width="640" height="704"/>
          </svg>
          <span className="df-company-line">{company.title}<b aria-hidden="true">↗</b></span><small>{company.caption}</small>
        </button>
      </li>)}
    </ul>
    <RollingMetric id="eu_L3_df_milestone" value="40+" label="companies shaping the frontier together" still={still}/>
  </section>;
}

function Builders({ still }: { still: boolean }) {
  const [quote, setQuote] = useState(0);
  const founder = FOUNDERS[quote]!;
  return <section className="df-section df-builders" data-eu-id="eu_L2_df_builders" aria-labelledby="df-builders-title">
    <div className="df-builder-grid">
      <div><p className="df-kicker">From our founders</p><h2 id="df-builders-title">Frontier First Builders</h2>
        <RollingMetric id="eu_L3_df_value" value="$20B+" label="enterprise value created by companies backed" still={still}/></div>
      <figure className="df-quotes" data-eu-id="eu_L3_df_quotes">
        <blockquote id="df-quotation" aria-live="polite">“{founder.quote}”</blockquote>
        <figcaption><span><strong>{founder.name}</strong><small>{founder.role}</small></span>
          <span className="df-quote-nav">{([-1,1] as const).map(step =>
            <button type="button" key={step} data-quote-step={step} aria-controls="df-quotation"
              aria-label={step < 0 ? 'Previous founder' : 'Next founder'}
              onClick={() => setQuote(n => (n+step+FOUNDERS.length)%FOUNDERS.length)}>{step < 0 ? '←' : '→'}</button>)}</span>
        </figcaption>
      </figure>
    </div>
  </section>;
}

function Principles() {
  const [active, setActive] = useState(0);
  const principle = PRINCIPLES[active]!;
  return <section className="df-section df-principles" id="df-approach" data-eu-id="eu_L2_df_principles"
    data-scroll-chapter="ch-compass" data-scroll-progress="0" aria-labelledby="df-principles-title">
    <div className="df-heading"><div><p className="df-kicker">Investment approach</p><h2 id="df-principles-title">Our compass</h2></div></div>
    <div className="df-approach-grid"><div className="df-bearing-list" role="group" aria-label="Investment principles">
      {PRINCIPLES.map((p,i) => <button type="button" key={p.id} data-principle={p.id} aria-pressed={active===i} aria-controls="df-bearing"
        onClick={() => setActive(i)}><span aria-hidden="true">{p.bearing[0]}</span>{p.title}</button>)}
    </div>
      <article className="df-bearing" id="df-bearing" data-eu-id="eu_L3_df_principle_detail" data-principle-active={principle.id} aria-live="polite">
        <svg viewBox="0 0 100 100" fill="none" aria-hidden="true"><circle cx="50" cy="50" r="46" stroke="currentColor" strokeDasharray="1 4"/>
          <g transform={`rotate(${90*active} 50 50)`}><path d="m50 7 9 43-9 7-9-7z" fill="currentColor"/><path d="m50 92 9-42-9 7-9-7z" stroke="currentColor"/></g></svg>
        <p className="df-kicker">{principle.bearing}</p><h3>{principle.title}</h3><p>{principle.body}</p>
      </article>
    </div>
  </section>;
}

const EMAIL_KEY = 'defined-aurora.newsletter';
function Insights({ open, notify }: { open: OpenView; notify: (value: string) => void }) {
  const [email, setEmail] = useState('');
  const [saved, setSaved] = useState('');
  useEffect(() => {
    try {
      const value = window.localStorage.getItem(EMAIL_KEY) ?? '';
      setEmail(value); setSaved(value);
    } catch { /* The form remains editable in storage-restricted previews. */ }
  }, []);
  return <div className="df-insights" data-eu-id="eu_L3_df_insights" id="df-insights">
    <div><p className="df-kicker">Insights</p><h2>Field notes</h2>
      <ul className="df-news">{INSIGHTS.map(note => <li key={note.title}>
        <button type="button" aria-haspopup="dialog" onClick={event => open({ kind:'detail', note },event.currentTarget)}>
          <span><small>{note.label}</small><strong>{note.title}</strong></span><span aria-hidden="true">↗</span>
        </button></li>)}</ul></div>
    <form className="df-email" onSubmit={event => {
      event.preventDefault();
      const value = email.trim();
      try {
        window.localStorage.setItem(EMAIL_KEY,value);
        setSaved(value); setEmail(value); notify('Newsletter preference saved on this device.');
      } catch { notify('This browser could not save your newsletter preference.'); }
    }}>
      <h3>Stay close to the edge</h3><label htmlFor="df-email">Email address</label>
      <div className="df-email-row"><input id="df-email" type="email" name="email" autoComplete="email" required
        value={email} onChange={event => setEmail(event.currentTarget.value)}/>
        <button type="submit">{saved ? 'Update preference' : 'Subscribe'}</button></div>
    </form>
  </div>;
}

const TUNING = [
  { key:'viscosity', label:'Viscosity', min:.2, max:1.8, step:.01 },
  { key:'dotPitch', label:'Dot pitch', min:.55, max:1.8, step:.01 },
  { key:'spectrum', label:'Spectrum', min:-180, max:180, step:1 },
] as const;
type Tuning = Pick<AuroraFieldSettings, 'viscosity' | 'dotPitch' | 'spectrum'>;

function useAuroraStyles() {
  useInsertionEffect(() => {
    if (document.getElementById('kaiwu-aurora-styles') || getComputedStyle(document.documentElement).getPropertyValue('--df-cut').trim()) return;
    const el = document.createElement('style');
    el.id = 'kaiwu-aurora-styles'; el.textContent = AURORA_STYLES_CSS;
    document.head.append(el);
    return () => el.remove();
  }, []);
}

function swatchStyle(preset: AuroraSpectrum): React.CSSProperties {
  return { '--swatch': `linear-gradient(135deg,${preset.inks[1]},${preset.inks[2]} 48%,${preset.inks[3]})` } as React.CSSProperties;
}

export function DefinedAuroraStage({ euId='eu_L0_df_site', theme: themeProp='dark', palette: paletteProp='magnetic-aurora',
  layout: layoutProp='editorial', reducedMotion: requestedMotion, lowGpu=false, semanticContent }: DefinedAuroraStageProps) {
  useAuroraStyles();
  const mediaReduced = useReducedMotion();
  const still = Boolean(requestedMotion || mediaReduced);
  const [theme, setTheme] = useState<'dark'|'light'>(themeProp==='light'?'light':'dark');
  const [palette, setPalette] = useState<AuroraPalette>(spectrumFor(paletteProp).id);
  const [layout, setLayout] = useState<AuroraLayout>(layoutFor(layoutProp));
  const [tuning, setTuning] = useState<Tuning>({ viscosity:.75, dotPitch:1, spectrum:0 });
  const [vector, setVector] = useState(true);
  const [documentLowGpu, setDocumentLowGpu] = useState(false);
  const [view, setView] = useState<View|null>(null);
  const [toast, setToast] = useState('');
  const root = useRef<HTMLDivElement>(null), host = useRef<HTMLDivElement>(null), stage = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null), opener = useRef<HTMLButtonElement|null>(null);
  const previousRects = useRef<Map<string,DOMRect>|null>(null);
  const field = useRef<ReturnType<typeof mountAuroraField>|null>(null);
  const bindingId = useId(), plates = useId();
  const preset = spectrumFor(palette);
  const art = { preset, ...tuning };
  const narrative = auroraNarrative(semanticContent);
  const settings = useRef<AuroraFieldSettings>({ palette, light:theme==='light', reducedMotion:still, lowGpu, ...tuning });
  const changeLayout = useCallback((next: AuroraLayout) => {
    if (stage.current && stage.current.dataset.layout !== next) {
      previousRects.current = captureChildRects(stage.current);
      setLayout(next);
    }
  }, []);

  useEffect(() => setTheme(themeProp==='light'?'light':'dark'), [themeProp]);
  useEffect(() => setPalette(spectrumFor(paletteProp).id), [paletteProp]);
  useEffect(() => changeLayout(layoutFor(layoutProp)), [layoutProp,changeLayout]);
  useLayout(() => {
    applyAuroraTheme(document,theme,palette,layout);
    document.documentElement.style.colorScheme = theme;
  }, [theme,palette,layout]);
  useEffect(() => {
    const html = document.documentElement;
    setDocumentLowGpu(html.dataset.lowGpu === 'true');
    const observer = new MutationObserver(() => {
      if (html.dataset.theme==='light' || html.dataset.theme==='dark') setTheme(html.dataset.theme);
      setPalette(spectrumFor(html.dataset.palette).id);
      changeLayout(layoutFor(html.dataset.layout));
      setDocumentLowGpu(html.dataset.lowGpu === 'true');
    });
    observer.observe(html,{ attributes:true, attributeFilter:['data-theme','data-palette','data-layout','data-low-gpu'] });
    return () => observer.disconnect();
  }, [changeLayout]);
  useLayout(() => {
    settings.current = { palette, light:theme==='light', reducedMotion:still, lowGpu, ...tuning };
    field.current?.update();
  }, [theme,palette,still,lowGpu,tuning]);
  useLayout(() => {
    field.current = mountAuroraField(bindingId,root.current!,host.current!,() => settings.current,setVector);
    return () => { field.current?.dispose(); field.current = null; };
  }, [bindingId]);
  useLayout(() => {
    const container = stage.current;
    if (!container) return;
    const before = previousRects.current;
    previousRects.current = null;
    const moving = before && playFlipFromRects(container,before,{ durationMs:460, easingCssVar:'--df-ease', reducedMotion:still });
    field.current?.refresh();
    let frame = 0;
    if (moving) {
      field.current?.setReflowing(true);
      const animations = Array.from(container.children).flatMap(child => child.getAnimations());
      function syncFlip() {
        if (root.current?.dataset.gpuFallback === 'true') field.current?.refresh();
        if (animations.some(animation => animation.playState === 'running' || animation.pending)) {
          frame = requestAnimationFrame(syncFlip);
        } else {
          field.current?.setReflowing(false);
          field.current?.refresh();
        }
      }
      syncFlip();
    }
    return () => { cancelAnimationFrame(frame); field.current?.setReflowing(false); cancelFlipAnimations(container); };
  }, [layout,still]);

  const open: OpenView = (next, trigger) => {
    opener.current = trigger;
    trigger.removeAttribute('data-focus-returned');
    setView(next);
  };
  const close = useCallback((restore = true) => {
    if (dialog.current?.open) dialog.current.close();
    setView(null);
    const trigger = opener.current;
    if (restore && trigger?.isConnected) {
      trigger.focus({ preventScroll:true });
      trigger.dataset.focusReturned = String(document.activeElement===trigger);
    }
    opener.current = null;
  }, []);
  useLayout(() => {
    if (!view || !dialog.current) return;
    if (!dialog.current.open) dialog.current.showModal();
    dialog.current.querySelector<HTMLButtonElement>('#df-dialog-close')?.focus({ preventScroll:true });
  }, [view]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''),5000);
    return () => clearTimeout(timer);
  }, [toast]);

  return <div className="df-site" ref={root} data-eu-id={euId} data-eu-role="document" data-gpu-fallback="true" data-reduced-motion={still}>
    <CompanyPlateDefinitions prefix={plates}/>
    <div className="df-host" ref={host} aria-hidden="true" data-eu-role="3d_stage"/>
    <a className="df-skip" href="#df-cover">Skip to content</a>
    <header className="df-mast" data-eu-id="eu_L1_df_masthead"><Brand/>
      <div className="df-controls" data-eu-id="eu_L2_df_controls">
        <button id="df-theme-toggle" type="button" className="df-mode" aria-label={'Switch to '+(theme==='dark'?'light':'dark')+' theme'}
          title={'Switch to '+(theme==='dark'?'light':'dark')+' theme'} onClick={() => setTheme(theme==='dark'?'light':'dark')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor"/></svg>
        </button>
        <div className="df-toolgroup df-swatches" role="group" aria-label="Field spectrum">
          {SPECTRA.map(p => <button type="button" key={p.id} data-palette-choice={p.id} aria-label={p.label} title={p.label} aria-pressed={palette===p.id}
            onClick={() => setPalette(p.id)}><i aria-hidden="true" style={swatchStyle(p)}/></button>)}</div>
        <div className="df-toolgroup df-layouts" role="group" aria-label="Page layout">
          {AURORA_LAYOUTS.map(mode => <button type="button" key={mode} data-layout-choice={mode} aria-pressed={layout===mode}
            onClick={() => changeLayout(mode)}>{mode}</button>)}</div>
      </div>
      <button type="button" className="df-lab-trigger" id="df-lab-trigger" data-eu-id="eu_L2_df_lab_trigger"
        aria-haspopup="dialog" aria-controls="df-dialog" aria-expanded={view?.kind==='lab'} onClick={e => open({kind:'lab'},e.currentTarget)}>
        Field Lab <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="6" cy="6" r="4"/><circle cx="18" cy="6" r="4"/><circle cx="6" cy="18" r="4"/><circle cx="18" cy="18" r="4"/></svg>
      </button>
    </header>

    <main className="df-stage" ref={stage} data-eu-id="eu_L1_df_stage" data-layout={layout}>
      <section className="df-cover" id="df-cover" tabIndex={-1} data-eu-id="eu_L2_df_hero" data-eu-mutable="LOCKED"
        data-scroll-chapter="ch-frontier" data-scroll-progress="0" aria-labelledby="df-hero-title">
        <div className="df-hero-frame">
          <div className="df-hero-port" data-field-window="hero" role="img" aria-label="Iridescent magnetic fluid and suspended droplets"
            data-eu-id="eu_L3_df_ferro_stage" data-eu-role="3d_stage" data-render-budget-tier="shader_single_pass" data-gpu-fallback="true">
            <AuroraVectorFallback plate="hero" {...art}/></div>
          <div className="df-hero-card"><p className="df-kicker">Frontier investing since 2014</p>
            <h1 id="df-hero-title">{narrative.title}</h1><p className="df-hero-summary">{narrative.summary}</p>
            <div className="df-actions"><button type="button" className="df-cta" aria-haspopup="dialog" onClick={e => open({kind:'manifesto'},e.currentTarget)}>
              Read our manifesto <span aria-hidden="true">↗</span></button><a href="#df-portfolio">Explore the portfolio ↓</a></div>
          </div>
        </div>
        <div className="df-caption"><span><i aria-hidden="true" style={swatchStyle(preset)}/>{preset.label}</span><span>Ferrofluid study · Defined</span></div>
      </section>
      <section className="df-statement" id="df-manifesto" data-eu-id="eu_L2_df_manifesto" data-scroll-chapter="ch-intelligence"
        data-scroll-progress="0" aria-labelledby="df-intelligence"><div className="df-dot-port" data-field-window="dots" aria-hidden="true">
          <AuroraVectorFallback plate="dots" {...art}/></div>
        <div className="df-statement-copy"><p className="df-kicker">Our thesis</p><h2 id="df-intelligence">The era defined by intelligence.</h2>
          <p>We map it. We back what’s next.</p></div></section>
      <Portfolio prefix={plates} still={still || lowGpu || documentLowGpu} open={open}/><Builders still={still || lowGpu || documentLowGpu}/><Principles/>
      <section className="df-section df-network" id="df-network" data-eu-id="eu_L2_df_network" data-eu-mutable="LOCKED"
        data-scroll-chapter="ch-network" data-scroll-progress="0" aria-labelledby="df-network-title">
        <div className="df-heading"><div><p className="df-kicker">The Defined network</p><h2 id="df-network-title">Connected by conviction.</h2></div></div>
        <div className="df-network-grid">{(['sphere','compass'] as const).map(plate => {
          const sphere = plate==='sphere';
          const id = sphere?'eu_L3_df_network_sphere':'eu_L3_df_frontier_compass';
          return <figure key={plate} className="df-exhibit"><div role="img" className="df-proxy" data-field-window={plate}
            data-eu-id={id} data-eu-3d-proxy={id} data-render-budget-tier="shader_single_pass" data-gpu-fallback="true"
            aria-label={sphere?'Neural connections on a rotating sphere':'An eight-point compass within twin rings'}>
            <AuroraVectorFallback plate={plate} {...art}/></div><figcaption><h3>{sphere?'500+ members':'Build the AI Frontier'}</h3>
              <p>{sphere?'Researchers and operators across North America and Europe.':'Founders, research partners and the teams who turn a first proof into a company.'}</p></figcaption></figure>;
        })}</div><Insights open={open} notify={setToast}/>
      </section>
    </main>

    <dialog ref={dialog} id="df-dialog" className="df-dialog" data-eu-id="eu_L1_df_dialog" data-state={view?'open':'closed'}
      aria-labelledby="df-dialog-title" onCancel={event => { event.preventDefault(); close(); }}
      onClose={() => { if (opener.current && !dialog.current?.open) close(); }}
      onKeyDown={event => {
        if (event.key==='Escape') { event.preventDefault(); close(); return; }
        if (event.key!=='Tab') return;
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), a[href]'));
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && document.activeElement===first) { event.preventDefault(); last?.focus(); }
        if (!event.shiftKey && document.activeElement===last) { event.preventDefault(); first?.focus(); }
      }}>
      <div className="df-dialog-head"><span className="df-kicker">{view?.kind==='detail'?view.note.label:view?.kind==='manifesto'?'Manifesto':'Defined'}</span>
        <button type="button" className="df-close" id="df-dialog-close" aria-label="Close dialog" onClick={() => close()}>×</button></div>
      <h2 id="df-dialog-title">{view?.kind==='detail'?view.note.title:view?.kind==='manifesto'?narrative.title:'Field Lab'}</h2>
      {view?.kind==='lab' && <>
        <AuroraVectorFallback plate="hero" preview {...art}/>
        <div className="df-presets" role="group" aria-label="Spectrum presets">{SPECTRA.map(p =>
          <button type="button" key={p.id} data-preset={p.id} aria-pressed={p.id===palette} onClick={() => setPalette(p.id)}>{p.label}</button>)}</div>
        <div className="df-sliders">{TUNING.map(({ key,label,min,max,step }) => <label htmlFor={key} key={key}>{label}
          <input id={key} type="range" min={min} max={max} step={step} value={tuning[key]}
            onChange={e => { const v = e.currentTarget.valueAsNumber; setTuning(old => ({...old,[key]:v})); }}/>
          <output htmlFor={key}>{key==='spectrum'?tuning[key]+'°':tuning[key].toFixed(2)}</output></label>)}</div>
        <div className="df-lab-renderer"><span className="df-kicker">{vector?'Vector field · SVG':'WebGL 2 · single pass'}</span>
          <button id="df-gpu-toggle" type="button" className="df-small-button" aria-pressed={vector} disabled={lowGpu || documentLowGpu}
            onClick={() => field.current?.setVector(!vector)}>{vector?'Restore GPU':'Simulate GPU loss'}</button></div>
        <nav className="df-lab-nav" aria-label="Chapter navigation">{CHAPTER_LINKS.map(([href,label]) =>
          <a href={'#'+href} key={href} onClick={() => close(false)}>{label}</a>)}</nav>
      </>}
      {view?.kind==='manifesto' && <article>
        <p>Intelligence is becoming a general-purpose resource. Its effects will reach far beyond software, from the machines that make things to the experiments that uncover new medicines.</p>
        <h3>Back the work before it looks inevitable</h3><p>We look for founders who can work backward from a first principle, build the first useful proof, and change direction when evidence demands it.</p>
        <h3>Keep moving with the evidence</h3><p>Patient conviction makes room for faster learning, candid conversations, and ambitious changes of course.</p>
        <a className="df-text-link" href="#df-approach" onClick={() => close(false)}>Explore our approach ↓</a></article>}
      {view?.kind==='detail' && <article><p>{view.note.body}</p></article>}
    </dialog>
    <div className="df-toast" role="status" aria-live="polite" data-eu-id="eu_L1_df_toast">{toast}</div>
  </div>;
}

export default DefinedAuroraStage;
