import React, { useEffect, useInsertionEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import {
  BOOKMARKS, CLAYS, CYLINDER, EXHIBITS, FOLDERS, PORTRAITS, PRINTS, createExhibitSource, dialReading, type Exhibit,
} from './scrolltide-data.js';
import {
  isStudioLayout, isStudioPalette, SCROLLTIDE_LAYOUTS, SCROLLTIDE_PALETTES, type StudioLayout, type StudioPalette,
} from './scrolltide-theme.js';
import { SCROLLTIDE_STYLES_CSS } from './styles.js';

const paths = {
  source: 'm8 7-5 5 5 5m8-10 5 5-5 5m-3-14-2 18',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  moon: 'M20 14.2A8.5 8.5 0 0 1 9.8 4 8.6 8.6 0 1 0 20 14.2Z',
  dials: 'M3 6h5m4 0h9M3 17h10m4 0h4M12 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm5 11a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  reset: 'M4 4v6h6M5 9a8 8 0 1 1-.5 6',
  replay: 'm7 4 13 8-13 8Z',
  prev: 'm14 6-6 6 6 6', next: 'm10 6 6 6-6 6',
  close: 'm6 6 12 12M18 6 6 18',
};
function Icon({ name }: { name: keyof typeof paths }) {
  return <svg className="st-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
function StudioMark() {
  return <svg className="st-mark" viewBox="0 0 44 48" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
    <path fill="currentColor" fillOpacity=".12" d="m3 14 20-10 18 9-20 11Z" />
    <path d="m3 14 18 10 20-11M3 20l18 10 20-11M3 26l18 10 20-11M3 32l18 10 20-11M21 24v18" />
    <path d="m9 13 14-6 8 4-14 7Z" fill="currentColor" stroke="none" />
  </svg>;
}

const pigment = [['#14284c','#8edfff'], ['#46212a','#ffb797'], ['#39214c','#e7acff']] as const;
function WavePrint({ index }: { index: number }) {
  const wave = BOOKMARKS[index]!;
  const [paper, ink] = pigment[index]!;
  return <svg viewBox="0 0 130 70" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="130" height="70" fill={paper} />
    {Array.from({ length: 22 }, (_, line) => <path key={line} d={wave.wavePath}
      transform={`translate(${line * .32 - 4} ${line * 1.7 - 18})`} fill="none" stroke={ink}
      strokeWidth={line % 4 === 0 ? 1.15 : .62} opacity={.40 + (line % 9) * .065} />)}
    <path d="M7 7h7M7 7v5m110 47v4h-7" fill="none" stroke={ink} strokeWidth=".8" />
  </svg>;
}

const clayColors = [['#e0c6a8','#876748'],['#ead7b9','#9e8060'],['#eddbc0','#846549'],
  ['#d9c19b','#75583f'],['#e0c5a0','#947352'],['#d4ba93','#7b6044'],['#d9bc9b','#795a47']] as const;
function ClayPrint({ index }: { index: number }) {
  const [light, dark] = clayColors[index]!;
  return <svg viewBox="0 0 66 90" preserveAspectRatio="none" aria-hidden="true">
    <rect width="66" height="90" fill={light} />
    <g fill="none" stroke={dark} strokeWidth=".85" transform={`rotate(${index * 8 - 17} 33 48)`}>
      {Array.from({length: 13}, (_, line) => <path key={line} d={`M${-36 + line * 4} 99 Q${13 + line * 4} 86 ${1 + line * 4} 46 T${28 + line * 4} -15`} />)}
    </g>
    <path d="M6 7h14m-14 4h7" stroke={dark} strokeWidth="2" />
  </svg>;
}
const portraitInks = [
  ['#b49b9f','#e9c7b4','#382c3e','#5d414e'], ['#a4c7c3','#f3c9a7','#23383e','#37636a'],
  ['#caa18f','#e9ae92','#3f2a37','#844a42'], ['#a8a5c5','#e4bba7','#383344','#656085'],
  ['#c3bf99','#edc6a3','#323e34','#52634e'],
] as const;
const haircuts = [
  'M25 57q-9-26 2-39 17-13 34 1l2 15-13-9-5 12-10-5-4 23Z',
  'M24 48q-6-13 0-26l6-8 8 2 5-8 7 4 7-2 2 8 8 5-4 11-12-5-5-9-3 8-12 6-3 16Z',
  'M23 62q-10-25 2-46 10-10 25-5 20 7 19 42l-9-8-6-18-10-7-7 12-10 2Z',
  'M24 42q-5-22 13-27 10-7 22 2 9 6 6 20l-10-4-8-11-7 8-12 3Z',
  'M23 56q-9-11-4-25-2-13 13-17 13-10 25 2 10 0 12 14l-8 14-7-13-5-9-8 9-11 2-4 21Z',
];
function Portrait({ index }: { index: number }) {
  const [paper,skin,hair,cloth] = portraitInks[index]!;
  return <svg viewBox="0 0 84 115" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="84" height="115" fill={paper} />
    <path d="m-3 64 57-70h22L5 99Z" fill="#ffefcc" opacity=".38" />
    <g transform={index % 2 ? undefined : 'translate(84 0) scale(-1 1)'}>
      <path d="M-5 119q8-30 26-38l12-6 18-1 17 7q11 7 22 38Z" fill={cloth}/>
      <path d="m30 77 5-10 1-15 15 3 1 17 7 5-14 12Z" fill={skin}/>
      <path d="M29 34q0-17 16-18 18 1 17 19l-2 12 3 6-6 3-2 6q-3 7-11 6-13-3-17-22-6-3-4-10 1-5 6-2Z" fill={skin}/>
      <path d={haircuts[index]} fill={hair}/>
      <path d="m45 39 7-1m-3 4 2 0m6 3-2 6 3 1m-11 7 6-1" stroke={hair} strokeLinecap="round" fill="none" strokeWidth="1.1"/>
      <path d="m22 82 12-8 9 13-4 19Zm23 5 9-14 9 6-12 22Z" fill={hair} opacity=".64"/>
    </g>
    <path d="M6 8h10M6 8v8m62 81h9v-8" fill="none" stroke="#f8f3df" opacity=".7"/>
  </svg>;
}
function GalleryPrint({ index }: { index: number }) {
  const [,paper, ink] = PRINTS[index]!;
  const series = index % 3;
  return <svg viewBox="0 0 52 68" preserveAspectRatio="none" aria-hidden="true">
    <rect width="52" height="68" fill={paper}/>
    <circle cx={index % 2 ? 35 : 17} cy={13 + (index % 4) * 3} r={8 + index % 5} fill={ink}/>
    <g fill="none" stroke={ink} strokeWidth="1.6" transform={`rotate(${index % 4 * 5 - 8} 26 34)`}>
      {Array.from({length: 8}, (_, line) => {
        const y = 36 + line * 3;
        const contours = [`M-7 ${y}q16 -19 31 -5t36 -3`, `M-5 ${y + 6}l23 -18 9 9 12 -6 20 17`,
          `M${-6 + line * 4} 73v-24a18 18 0 0 1 36 0v27`];
        return <path key={line} d={contours[series]} />;
      })}
    </g>
  </svg>;
}

function CardFace({ exhibit, index }: { exhibit: Exhibit; index: number }) {
  switch (exhibit.id) {
    case 'folder': {
      const folder = FOLDERS[index]!;
      return <><span className="st-folder-paper" /><span className="st-folder-insert" /><span className="st-folder-cover">
        <span className="st-serial">{folder.num}</span>
        <span className="st-folder-caption"><strong>{folder.title}</strong><small>{folder.description}</small></span>
      </span></>;
    }
    case 'bookmark': return <><span className="st-bookmark-tab">{BOOKMARKS[index]!.brand}</span>
      <span className="st-bookmark-photo"><WavePrint index={index}/></span><strong>{BOOKMARKS[index]!.headline}</strong></>;
    case 'arc': return <span className="st-ceramic"><ClayPrint index={index}/></span>;
    case 'slider': return <><svg className="st-ledger" viewBox="0 0 90 36" aria-hidden="true" fill="none" stroke="currentColor">
      <path d="M1 35h88M1 26h88M1 17h88M1 8h88" strokeWidth=".6" opacity=".32"/>
      <path d={index % 2 ? 'm1 30 13-9 11 2 11-11 13 5 12-10 12 3 15-7' : 'm1 29 11-12 13 6 15-15 12 2 12-6 13 2 12-4'} strokeWidth="1.8"/>
      </svg><strong className="st-ledger-title">{CYLINDER[index]!.title}</strong>
      <span className="st-ledger-subtitle">{CYLINDER[index]!.subtitle}</span><small className="st-ledger-credit">{CYLINDER[index]!.meta}</small></>;
    case 'spotlight': return <span className="st-portrait"><Portrait index={index}/><span className="st-plate-label">{PORTRAITS[index]}</span></span>;
    case 'ring': return <><span className="st-gallery-print"><GalleryPrint index={index}/></span><span className="st-print-no">{String(index + 1).padStart(2,'0')}</span></>;
  }
}

type Variables = CSSProperties & Record<`--${string}`, number | string>;
const wrap = (value: number, length: number) => ((value % length) + length) % length;
const useDocumentLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

interface ExhibitViewProps {
  exhibit: Exhibit;
  inspect: (button: HTMLButtonElement, exhibit?: Exhibit) => void;
  announce: (message: string) => void;
}

function ExhibitView({ exhibit, inspect, announce }: ExhibitViewProps) {
  const { id, dials, titles, initialIndex } = exhibit;
  const [values, setValues] = useState(() => dials.map(dial => dial.initial));
  const [active, setActive] = useState(initialIndex);
  const [open, setOpen] = useState(id === 'folder');
  const [shift, setShift] = useState(0);
  const pointer = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const viewport = useRef<HTMLDivElement>(null);
  const linear = id === 'folder' || id === 'bookmark';
  const variables: Variables = { '--focus': active + shift };
  dials.forEach((dial, index) => { variables[`--${dial.key}`] = values[index]!; });

  function select(index: number, expanded = id === 'folder') {
    setActive(wrap(index, titles.length));
    setOpen(expanded);
  }
  function reset() {
    setValues(dials.map(dial => dial.initial));
    select(initialIndex);
    setShift(0);
    announce(exhibit.title + ' 的参数与姿态已复位');
  }
  function step(direction: number, focusCard = false) {
    const next = wrap(active + direction, titles.length);
    select(next);
    if (focusCard) viewport.current?.querySelector<HTMLElement>(`[data-card-index="${next}"]`)?.focus({ preventScroll: true });
  }
  function endDrag(event: React.PointerEvent, commit: boolean) {
    const start = pointer.current;
    if (start?.id !== event.pointerId) return;
    pointer.current = null;
    setShift(0);
    if (!start.moved) return;
    suppressClick.current = true;
    const dx = event.clientX - start.x;
    if (commit && Math.abs(dx) >= 24) step(dx < 0 ? 1 : -1);
  }
  const deckId = ['folder','bookmark','arc'].includes(id) ? `eu_L3_st_${id}_deck` : undefined;
  return <article id={`st-exhibit-${id}`} data-eu-id={`eu_L2_st_${id}`} data-eu-mutable={id === 'folder' || id === 'slider' ? 'LOCKED' : 'OPEN'} data-stage={id} data-active-index={active}
    data-expanded={open} data-radius={id === 'slider' ? values[0] : undefined} className={`st-cell ${exhibit.material}`} aria-labelledby={`st-title-${id}`}>
    <div className="st-cell-grid">
      <div className="st-display">
        <header className="st-head"><span className="st-num">{exhibit.number}</span><h2 id={`st-title-${id}`}>{exhibit.title}</h2>
          <span className="st-cue" id={`st-cue-${id}`}>{exhibit.cue}</span></header>
        <div ref={viewport} className="st-viewport" role="group" data-eu-id={deckId} data-carousel={!linear} data-dragging={shift !== 0}
          aria-labelledby={`st-title-${id}`} aria-describedby={`st-cue-${id}`} style={variables}
          onKeyDown={event => {
            if (event.altKey || event.metaKey || event.ctrlKey || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
            event.preventDefault();
            step(event.key === 'ArrowLeft' ? -1 : 1, true);
          }}
          onPointerDown={event => {
            suppressClick.current = false;
            if (!linear && event.isPrimary && event.button === 0) pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
          }}
          onPointerMove={event => {
            const start = pointer.current;
            if (start?.id !== event.pointerId) return;
            const dx = event.clientX - start.x;
            if (!start.moved) {
              if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(event.clientY - start.y)) return;
              start.moved = true;
              event.currentTarget.setPointerCapture(event.pointerId);
            }
            setShift(Math.max(-1, Math.min(1, -dx / 105)));
          }}
          onPointerUp={event => endDrag(event, true)} onPointerCancel={event => endDrag(event, false)}
          onPointerLeave={event => { if (pointer.current?.id === event.pointerId && !pointer.current.moved) pointer.current = null; }}
          onLostPointerCapture={event => endDrag(event, false)}
          onClickCapture={event => {
            if (suppressClick.current && event.detail !== 0) { suppressClick.current = false; event.stopPropagation(); }
          }}>
          <span className="st-floor" aria-hidden="true" />
          {id === 'spotlight' && <span className="st-beam" aria-hidden="true" />}
          <div className="st-deck">
            {titles.map((title, index) => {
              const distance = wrap(index - active + Math.floor(titles.length / 2), titles.length) - Math.floor(titles.length / 2) - shift;
              const depth = Math.cos(distance * Math.PI * 2 / titles.length);
              const selected = active === index;
              const raised = selected && open;
              const order = id === 'ring' || id === 'slider' ? 30 + Math.round(depth * 14) : 25 - Math.round(Math.abs(distance) * 3);
              return <button type="button" key={title} id={`st-${id}-card-${index}`} className={`st-card st-${id} st-color-${index}`}
                data-card-index={index} data-active={selected} data-open={raised} data-back={depth < -.1}
                aria-label={title} aria-pressed={id === 'folder' || id === 'ring' ? raised : selected}
                tabIndex={selected ? 0 : -1} style={{ '--i': index, '--d': distance, zIndex: raised ? 55 : order } as Variables}
                onPointerEnter={event => { if (linear && event.pointerType === 'mouse' && index !== active) select(index); }}
                onClick={() => select(index, id === 'folder' || id === 'ring' ? !raised : false)}>
                <CardFace exhibit={exhibit} index={index}/>
              </button>;
            })}
          </div>
        </div>
        {id === 'arc' && <p className="st-arc-caption" aria-live="polite"><strong>{titles[active]}</strong><span>{CLAYS[active]![1]}</span></p>}
        <div className="st-floorbar">
          <div className="st-presets" role="group" aria-label={exhibit.title + ' 预设'}>
            {exhibit.presets.map(preset => <button type="button" className="st-preset" key={preset.label}
              aria-pressed={active === preset.index && (id === 'ring' ? open === Boolean(preset.zoom) : id !== 'folder' || open)}
              onClick={() => select(preset.index, id === 'folder' || Boolean(preset.zoom))}>{preset.label}</button>)}
          </div>
          {!linear && <div className="st-sample-nav"><button type="button" className="st-arrow" aria-label={exhibit.title + ' 上一张'} onClick={() => step(-1)}><Icon name="prev"/></button>
            <button type="button" id={`st-${id}-next`} className="st-arrow" aria-label={exhibit.title + ' 下一张'} onClick={() => step(1)}><Icon name="next"/></button></div>}
        </div>
      </div>
      <aside className="st-dials" data-eu-id={id === 'slider' ? 'eu_L3_st_slider_params' : undefined} aria-label={exhibit.title + ' 物理参数'}>
        <h3><Icon name="dials"/>物理参数</h3>
        <div className="st-dial-list">
          {dials.map((dial, index) => {
            const reading = dialReading(values[index]!, dial.unit);
            const inputId = `st-${id}-${dial.key}`;
            return <label className="st-dial" key={dial.key} htmlFor={inputId}>
              <span className="st-dial-line"><span id={inputId + '-label'}>{dial.label}</span><output className="st-reading" htmlFor={inputId}>{reading}</output></span>
              <input type="range" id={inputId} name={dial.key} min={dial.min} max={dial.max} step={dial.step} value={values[index]}
                aria-labelledby={inputId + '-label'} aria-valuetext={reading} onChange={event => {
                  const next = event.currentTarget.valueAsNumber;
                  setValues(current => current.map((v, slot) => slot === index ? next : v));
                }}/>
            </label>;
          })}
        </div>
        <div className="st-actions"><button type="button" className="st-action" data-reset="" id={`st-${id}-reset`} onClick={reset}><Icon name="reset"/>Reset</button>
          <button type="button" className="st-action" data-replay="" onClick={() => { step(id === 'ring' ? 3 : 1); announce(exhibit.title + ' 已回放'); }}><Icon name="replay"/>Replay</button>
          <button type="button" className="st-action st-copy" data-jsx={id} aria-haspopup="dialog" aria-controls="st-source-dialog"
            onClick={event => inspect(event.currentTarget, exhibit)}><Icon name="source"/>Copy JSX</button></div>
      </aside>
    </div>
  </article>;
}

export interface ScrolltideTactileStudioProps {
  euId?: string;
  theme?: string;
  palette?: string;
  layout?: string;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  semanticContent?: SemanticContentPayload;
}

export function ScrolltideTactileStudio({ euId = 'eu_L0_st_studio', theme: themeProp, palette: paletteProp,
  layout: layoutProp, reducedMotion: motionProp, lowGpu = false, semanticContent }: ScrolltideTactileStudioProps = {}) {
  const reducedMotion = useReducedMotion(motionProp || undefined);
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(themeProp) ? themeProp : 'dark');
  const [palette, setPalette] = useState<StudioPalette>(isStudioPalette(paletteProp) ? paletteProp : 'studio-slate');
  const [layout, setLayout] = useState<StudioLayout>(isStudioLayout(layoutProp) ? layoutProp : 'gallery');
  const [source, setSource] = useState<{ title: string; code: string } | null>(null);
  const [receipt, setReceipt] = useState<{ message: string } | null>(null);
  const [copyStatus, setCopyStatus] = useState('');
  const stage = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const copyButton = useRef<HTMLButtonElement>(null);
  const code = useRef<HTMLElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const before = useRef<Map<string, DOMRect> | null>(null);

  useInsertionEffect(() => {
    if (document.getElementById('kaiwu-scrolltide-styles') ||
        getComputedStyle(document.documentElement).getPropertyValue('--st-bg').trim()) return;
    const style = document.createElement('style');
    style.id = 'kaiwu-scrolltide-styles';
    style.textContent = SCROLLTIDE_STYLES_CSS;
    document.head.prepend(style);
  }, []);
  function chooseLayout(next: StudioLayout) {
    if (next === layout) return;
    before.current = stage.current && !reducedMotion ? captureChildRects(stage.current) : null;
    setLayout(next);
  }
  useDocumentLayout(() => { if (isThemeMode(themeProp)) setTheme(themeProp); }, [themeProp]);
  useDocumentLayout(() => { if (isStudioPalette(paletteProp)) setPalette(paletteProp); }, [paletteProp]);
  useDocumentLayout(() => { if (isStudioLayout(layoutProp)) chooseLayout(layoutProp); }, [layoutProp]);
  useDocumentLayout(() => {
    const doc = stage.current?.ownerDocument;
    if (doc) {
      applyDocumentThemeState(doc, { theme, palette, layout });
      doc.documentElement.style.colorScheme = theme;
    }
  }, [theme, palette, layout]);
  useDocumentLayout(() => {
    const container = stage.current;
    if (!container) return;
    if (before.current) playFlipFromRects(container, before.current, { durationMs: 460, easingCssVar: '--st-ease', reducedMotion });
    before.current = null;
    return () => cancelFlipAnimations(container);
  }, [layout, reducedMotion]);
  useEffect(() => {
    if (!receipt) return;
    const timer = setTimeout(() => setReceipt(null), 2600);
    return () => clearTimeout(timer);
  }, [receipt]);

  function inspect(button: HTMLButtonElement, exhibit?: Exhibit) {
    if (!stage.current) return;
    opener.current = button;
    setCopyStatus('');
    setSource({ title: exhibit ? exhibit.title + ' · JSX' : '全套 React JSX', code: createExhibitSource(
      stage.current, exhibit ? [exhibit] : EXHIBITS, SCROLLTIDE_STYLES_CSS,
    ) });
  }
  useDocumentLayout(() => {
    const modal = dialog.current;
    if (!modal) return;
    if (source) {
      if (!modal.open) modal.showModal();
      closeButton.current?.focus({ preventScroll: true });
    } else if (modal.open) {
      modal.close();
      opener.current?.focus({ preventScroll: true });
    }
  }, [source]);
  async function copySource() {
    if (!source) return;
    const copiedSource = source;
    let copied = false;
    try {
      await navigator.clipboard.writeText(source.code);
      copied = true;
    } catch {
      const content = code.current;
      const selection = content?.ownerDocument.getSelection();
      if (content && selection) {
        const range = content.ownerDocument.createRange();
        range.selectNodeContents(content);
        selection.removeAllRanges();
        selection.addRange(range);
        try { copied = content.ownerDocument.execCommand('copy'); } catch { /* The selection supports manual copying. */ }
        if (copied) selection.removeAllRanges();
      }
    }
    if (!dialog.current?.open || code.current?.textContent !== copiedSource.code) return;
    const message = copied ? 'JSX 源码已复制' : '源码已选中，请按 Ctrl+C 或 ⌘C 复制';
    setCopyStatus(message);
    setReceipt({ message });
  }
  const title = semanticContent?.narrativeAtoms['st.narrative.studio_title'];
  const summary = semanticContent?.narrativeAtoms['st.narrative.craft_summary'];
  return <div className="st-studio" data-eu-id={euId} data-eu-mutable="SLOT_ONLY" data-low-gpu={lowGpu} data-reduced-motion={reducedMotion}>
    <header className="st-topbar" data-eu-id="eu_L1_st_topbar">
      <div className="st-identity" data-eu-id="eu_L2_st_identity"><StudioMark/><div>
        <h1 id="st-studio-title">{typeof title === 'string' ? title : 'Scrolltide 触感交互'}</h1>
        <p>{typeof summary === 'string' ? summary : '六个 CSS 3D 舞台，十八个实时物理参数。'}</p>
      </div></div>
      <div className="st-tools">
        <div className="st-tools" data-eu-id="eu_L2_st_controls" role="group" aria-label="展厅外观">
          <button id="st-theme-toggle" className="st-tool st-theme" type="button" aria-label={theme === 'dark' ? '切换至浅色' : '切换至深色'}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><Icon name={theme === 'dark' ? 'sun' : 'moon'}/></button>
          <div className="st-group" role="group" aria-label="材质色板">
            {Object.entries(SCROLLTIDE_PALETTES).map(([key, item]) => <button type="button" key={key} className="st-tool st-palette"
              data-palette-choice={key} aria-label={item.label} title={item.label} aria-pressed={palette === key} style={{ '--chip': item.chip } as Variables}
              onClick={() => setPalette(key as StudioPalette)}><span aria-hidden="true"/></button>)}
          </div>
          <div className="st-group" role="group" aria-label="展陈布局">
            {Object.entries(SCROLLTIDE_LAYOUTS).map(([key, name]) => <button type="button" key={key} data-layout-choice={key} className="st-tool"
              aria-pressed={layout === key} onClick={() => chooseLayout(key as StudioLayout)}>{name}</button>)}
          </div>
        </div>
        <button type="button" id="st-jsx-trigger" className="st-tool st-source-trigger" data-eu-id="eu_L2_st_jsx_trigger"
          aria-controls="st-source-dialog" aria-haspopup="dialog" aria-expanded={Boolean(source) && opener.current?.id === 'st-jsx-trigger'}
          onClick={event => inspect(event.currentTarget)}><Icon name="source"/>全套 JSX</button>
      </div>
    </header>
    <main ref={stage} className="st-gallery" data-eu-id="eu_L1_st_stage" data-layout={layout} aria-label="六个 CSS 3D 触感舞台">
      {EXHIBITS.map(exhibit => <ExhibitView key={exhibit.id} exhibit={exhibit} inspect={inspect} announce={message => setReceipt({ message })}/>)}
    </main>
    <dialog ref={dialog} id="st-source-dialog" className="st-dialog" data-eu-id="eu_L1_st_dialog" data-state={source ? 'open' : 'closed'}
      aria-labelledby="st-source-title" onCancel={event => { event.preventDefault(); setSource(null); }}
      onClose={event => { if (!event.currentTarget.open) { setSource(null); opener.current?.focus({ preventScroll: true }); } }}
      onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); setSource(null); }
        if (event.key !== 'Tab') return;
        const first = closeButton.current, last = copyButton.current;
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }}>
      <div className="st-dialog-head"><h2 id="st-source-title">{source?.title ?? 'React JSX 源码'}</h2>
        <button id="st-source-close" ref={closeButton} type="button" className="st-action" onClick={() => setSource(null)}><Icon name="close"/>关闭</button></div>
      <pre tabIndex={0} aria-label="JSX 源码"><code ref={code}>{source?.code}</code></pre>
      <div className="st-source-foot"><span role="status">{copyStatus}</span><button ref={copyButton} type="button" className="st-action"
        onClick={copySource}><Icon name="source"/>复制 JSX 源码</button></div>
    </dialog>
    <div className="st-toast" role="status" aria-live="polite" data-eu-id="eu_L1_st_toast">{receipt?.message}</div>
  </div>;
}

export default ScrolltideTactileStudio;
