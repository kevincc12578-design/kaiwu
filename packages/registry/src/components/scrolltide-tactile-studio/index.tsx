import React, { useEffect, useInsertionEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { applyDocumentThemeState, isThemeMode } from '@kaiwu/theme-engine';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import {
  BOOKMARKS, CLAYS, CYLINDER, EXHIBITS, FOLDERS, PORTRAITS, createExhibitSource, dialReading, type Exhibit,
} from './scrolltide-data.js';
import {
  isStudioLayout, isStudioPalette, type StudioLayout,
} from './scrolltide-theme.js';
import { SCROLLTIDE_STYLES_CSS } from './styles.js';

function CardFace({ exhibit, index }: { exhibit: Exhibit; index: number }) {
  const serial = String(index + 1).padStart(2, '0');
  switch (exhibit.id) {
    case 'folder': {
      const folder = FOLDERS[index]!;
      return <><span className="st-folder-paper" /><span className="st-folder-insert" /><span className="st-folder-cover">
        <strong className="st-serial">{folder.num}</strong>
        <span className="st-folder-caption"><strong>{folder.title}</strong><small>{folder.description}</small></span>
      </span></>;
    }
    case 'bookmark': {
      const bookmark = BOOKMARKS[index]!;
      return <><span className="st-bookmark-tab">{bookmark.brand}</span>
        <span className="st-bookmark-photo">
          <span className="st-bookmark-image">
            <img src={bookmark.image} alt="" draggable={false} data-eu-role="photo_content" />
          </span>
          <span className="st-bookmark-caption">{bookmark.caption}</span>
        </span>
        <strong className="st-bookmark-headline">{bookmark.headline}</strong><span className="st-bookmark-indicator" /></>;
    }
    case 'arc': return <span className="st-print-no">{serial}</span>;
    case 'slider': {
      const slide = CYLINDER[index]!;
      return <><strong className="st-ledger-title">{slide.title}</strong>
        <span className="st-ledger-subtitle">{slide.subtitle}</span><small className="st-ledger-credit">{slide.meta}</small></>;
    }
    case 'spotlight': {
      const portrait = PORTRAITS[index]!;
      return <><img src={portrait.image} alt="" draggable={false} data-eu-role="photo_content" />
        <span className="st-spot-caption"><strong>{portrait.title}</strong><span>{portrait.detail}</span></span></>;
    }
    case 'ring': return <><span className="st-ring-swatch" /><span className="st-print-no">#{serial}</span></>;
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
  const [rotation, setRotation] = useState(0);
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
    setRotation(0);
    announce(exhibit.title + ' 的参数与姿态已复位');
  }
  function step(direction: number, focusCard = false) {
    const nextRotation = wrap(rotation + direction, titles.length);
    const next = wrap(id === 'ring' ? initialIndex - nextRotation : active + direction, titles.length);
    if (id === 'ring') setRotation(nextRotation);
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
    if (commit && Math.abs(dx) >= 24) step((dx < 0 ? 1 : -1) * (id === 'ring' ? 2 : 1));
  }
  const deckId = ['folder','bookmark','arc'].includes(id) ? `eu_L3_st_${id}_deck` : undefined;
  return <article id={`st-exhibit-${id}`} data-eu-id={`eu_L2_st_${id}`} data-eu-mutable={id === 'folder' || id === 'slider' ? 'LOCKED' : 'OPEN'} data-stage={id} data-active-index={active}
    data-expanded={open} data-rotation={id === 'ring' ? rotation : undefined} data-radius={id === 'slider' ? values[0] : undefined} className={`st-cell ${exhibit.material}`} aria-labelledby={`st-title-${id}`}>
    <div className="st-cell-grid">
      <div className="st-display">
        <header className="st-head"><span className="st-num">{exhibit.number}</span><h2 id={`st-title-${id}`}>{exhibit.title}</h2>
          <span className="st-cue" id={`st-cue-${id}`}>{exhibit.cue}</span></header>
        <div ref={viewport} className="st-viewport" role="group" data-eu-id={deckId} data-carousel={!linear} data-dragging={shift !== 0}
          aria-labelledby={`st-title-${id}`} aria-describedby={`st-cue-${id}`} style={variables}
          onKeyDown={event => {
            if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
            event.preventDefault();
            step(event.key === 'ArrowLeft' ? -1 : 1, (event.target as Element).matches('.st-card'));
          }}
          onPointerDown={event => {
            suppressClick.current = false;
            if (!linear && event.isPrimary && event.button === 0 && !(event.target as Element).closest('.st-arc-caption')) pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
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
          {id === 'spotlight' && <span className="st-beam" aria-hidden="true" />}
          <div className="st-deck">
            {titles.map((title, index) => {
              const offset = index - active;
              const distance = id === 'slider' ? wrap(offset + 3, titles.length) - 3 : offset;
              const angle = (index + rotation + shift * 2) * 20;
              const depth = id === 'ring' ? Math.sin(angle * Math.PI / 180) : Math.cos((distance - shift) * Math.PI / 4);
              const selected = active === index;
              const raised = selected && open;
              const order = id === 'slider' || id === 'ring' ? Math.round((depth + 1) * 18) : 30 - Math.abs(distance) * 4;
              const style = { '--i': index, '--d': distance - shift, '--ring-angle': `${angle}deg`, zIndex: raised ? 55 : selected ? 42 : order } as Variables;
              return <button type="button" key={title} id={`st-${id}-card-${index}`} className={`st-card st-${id} st-color-${index}`}
                data-card-index={index} data-active={selected} data-open={raised} data-back={depth < (id === 'ring' ? 0 : -.1)}
                data-distance={Math.abs(distance)} data-skin={id === 'slider' ? CYLINDER[index]?.skin : undefined}
                aria-label={title} aria-pressed={id === 'folder' || id === 'ring' ? raised : selected}
                tabIndex={selected ? 0 : -1} style={style}
                onPointerEnter={event => { if (linear && event.pointerType === 'mouse' && index !== active) select(index); }}
                onClick={() => {
                  if (id === 'ring' && raised) select(initialIndex - rotation);
                  else select(index, (id === 'folder' || id === 'ring') && !raised);
                }}>
                <CardFace exhibit={exhibit} index={index}/>
              </button>;
            })}
          </div>
          {id === 'arc' && <div className="st-arc-caption">
            <button type="button" className="st-arrow" aria-label="上一张" onClick={() => step(-1)}>‹</button>
            <p aria-live="polite"><strong>{titles[active]}</strong><span>{CLAYS[active]![1]}</span></p>
            <button type="button" id="st-arc-next" className="st-arrow" aria-label="下一张" onClick={() => step(1)}>›</button>
          </div>}
        </div>
        <div className="st-floorbar">
          <div className="st-presets" role="group" aria-label={exhibit.title + ' 预设'}>
            {exhibit.presets.map(preset => <button type="button" className="st-preset" key={preset.label}
              aria-pressed={active === preset.index && (id === 'ring' ? preset.rotation === rotation && open === Boolean(preset.zoom) : id !== 'folder' || open)}
              onClick={() => {
                if (preset.rotation !== undefined) setRotation(preset.rotation);
                select(preset.index, id === 'folder' || Boolean(preset.zoom));
              }}>{preset.label}</button>)}
          </div>
        </div>
      </div>
      <aside className="st-dials" data-eu-id={id === 'slider' ? 'eu_L3_st_slider_params' : undefined} aria-label={exhibit.title + ' 物理参数'}>
        <h3>物理参数</h3>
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
        <div className="st-actions"><button type="button" className="st-action" data-reset="" id={`st-${id}-reset`} onClick={reset}>Reset</button>
          <button type="button" className="st-action" data-replay="" onClick={() => { step(id === 'ring' ? 3 : 1); announce(exhibit.title + ' 已回放'); }}>Replay</button>
          <button type="button" className="st-action st-copy" data-jsx={id} aria-haspopup="dialog" aria-controls="st-source-dialog"
            onClick={event => inspect(event.currentTarget, exhibit)}>Copy JSX</button></div>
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
  const motionPreference = useReducedMotion();
  const reducedMotion = Boolean(motionProp) || motionPreference;
  const theme = isThemeMode(themeProp) ? themeProp : 'dark';
  const palette = isStudioPalette(paletteProp) ? paletteProp : 'studio-slate';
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
  useDocumentLayout(() => {
    if (!isStudioLayout(layoutProp) || layout === layoutProp) return;
    before.current = stage.current && !reducedMotion ? captureChildRects(stage.current) : null;
    setLayout(layoutProp);
  }, [layoutProp, layout, reducedMotion]);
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
    if (before.current) playFlipFromRects(container, before.current, { durationMs: 200, easingCssVar: '--st-ease', reducedMotion });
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
    <header className="top-bar" data-eu-id="eu_L1_st_topbar">
      <div>
        <div className="st-identity" data-eu-id="eu_L2_st_identity">
          <h1 id="st-studio-title">{typeof title === 'string' ? title : 'Scrolltide 触感交互'}</h1>
          <span className="st-badge">CSS 3D</span>
        </div>
        <p data-eu-id="eu_L2_st_controls">{typeof summary === 'string' ? summary : '六个舞台，十八个实时物理参数'}</p>
      </div>
      <button type="button" id="st-jsx-trigger" className="st-source-trigger" data-eu-id="eu_L2_st_jsx_trigger"
        aria-controls="st-source-dialog" aria-haspopup="dialog" aria-expanded={Boolean(source) && opener.current?.id === 'st-jsx-trigger'}
        onClick={event => inspect(event.currentTarget)}>全套 React JSX</button>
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
        <button id="st-source-close" ref={closeButton} type="button" className="st-action" onClick={() => setSource(null)}>关闭</button></div>
      <pre tabIndex={0} aria-label="JSX 源码"><code ref={code}>{source?.code}</code></pre>
      <div className="st-source-foot"><span role="status">{copyStatus}</span><button ref={copyButton} type="button" className="st-action"
        onClick={copySource}>复制 JSX 源码</button></div>
    </dialog>
    <div className="st-toast" role="status" aria-live="polite" data-eu-id="eu_L1_st_toast">{receipt?.message}</div>
  </div>;
}

export default ScrolltideTactileStudio;
