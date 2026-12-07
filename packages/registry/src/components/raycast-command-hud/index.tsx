import React, { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { SlidingSegmentedControl } from '../refractive-glass-dock/index.js';
import { RAYCAST_LAYOUTS, RAYCAST_PALETTES, type RaycastLayout, type RaycastPalette } from './raycast-theme.js';
import { RAYCAST_STYLES_CSS } from './styles.js';
import { RAYCAST_CATEGORIES, RAYCAST_CHORDS, RAYCAST_CLIPS, RAYCAST_EXTENSIONS, RAYCAST_KEYS,
  RAYCAST_NARRATIVE, RAYCAST_VIEWS, type RaycastCategory, type RaycastKey, type RaycastView } from './raycast-data.js';

const documentLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const paletteIds = Object.keys(RAYCAST_PALETTES) as RaycastPalette[];
const layoutIds = Object.keys(RAYCAST_LAYOUTS) as RaycastLayout[];
const isPalette = (value: unknown): value is RaycastPalette => typeof value === 'string' && Object.hasOwn(RAYCAST_PALETTES, value);
const isLayout = (value: unknown): value is RaycastLayout => typeof value === 'string' && Object.hasOwn(RAYCAST_LAYOUTS, value);

export interface RaycastCommandHudProps {
  readonly euId?: string;
  readonly theme?: string;
  readonly palette?: string;
  readonly layout?: string;
  readonly semanticContent?: SemanticContentPayload;
  readonly reducedMotion?: boolean;
  readonly lowGpu?: boolean;
}

function useDisplay(props: RaycastCommandHudProps) {
  const stage = useRef<HTMLElement>(null);
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(props.theme) ? props.theme : 'dark');
  const [palette, setPalette] = useState<RaycastPalette>(isPalette(props.palette) ? props.palette : 'flame-obsidian');
  const [layout, setLayout] = useState<RaycastLayout>(isLayout(props.layout) ? props.layout : 'command');
  const prefersReduced = useReducedMotion();
  const reduced = prefersReduced || Boolean(props.reducedMotion || props.lowGpu);
  const before = useRef<Map<string, DOMRect> | null>(null);
  const previousLayoutProp = useRef(props.layout);

  useInsertionEffect(() => {
    if (document.getElementById('kaiwu-raycast-styles') ||
        getComputedStyle(document.documentElement).getPropertyValue('--ry-panel').trim()) return;
    const sheet = document.createElement('style');
    sheet.id = 'kaiwu-raycast-styles';
    sheet.textContent = RAYCAST_STYLES_CSS;
    document.head.prepend(sheet);
  }, []);

  const chooseLayout = useCallback((next: RaycastLayout) => {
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
    if (el && before.current) playFlipFromRects(el, before.current, { durationMs: 200, easingCssVar: '--ry-ease', reducedMotion: reduced });
    before.current = null;
    return () => cancelFlipAnimations(el);
  }, [layout, reduced]);

  const narrative = (key: keyof typeof RAYCAST_NARRATIVE) => {
    const text = props.semanticContent?.narrativeAtoms[key];
    return typeof text === 'string' ? text : RAYCAST_NARRATIVE[key];
  };
  return { stage, reduced, theme, setTheme, palette, setPalette, layout, chooseLayout, narrative };
}

function Appearance({ display }: { display: ReturnType<typeof useDisplay> }) {
  const nextTheme = display.theme === 'dark' ? 'light' : 'dark';
  return <div className="ry-appearance" data-eu-id="eu_L2_ry_appearance" role="group" aria-label="Appearance">
    <div className="ry-swatches" role="group" aria-label="Color palette">{paletteIds.map((id) =>
      <button type="button" key={id} data-palette-choice={id} title={RAYCAST_PALETTES[id].label}
        aria-label={RAYCAST_PALETTES[id].label} aria-pressed={display.palette === id} onClick={() => display.setPalette(id)}>
        <i style={{ backgroundColor: RAYCAST_PALETTES[id].tokens['--ry-accent'] }} /></button>)}</div>
    <button type="button" id="ry-theme-toggle" className="ry-theme" aria-label={'Switch to ' + nextTheme + ' theme'}
      title={'Switch to ' + nextTheme + ' theme'} onClick={() => display.setTheme(nextTheme)}>
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d={display.theme === 'dark' ? 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2' : 'M20 15A8.5 8.5 0 0 1 9 4a8.5 8.5 0 1 0 11 11Z'} /></svg>
    </button>
    <div className="ry-layouts" role="group" aria-label="Stage layout">{layoutIds.map((id) =>
      <button type="button" key={id} data-layout-choice={id} aria-pressed={display.layout === id}
        onClick={() => display.chooseLayout(id)}>{RAYCAST_LAYOUTS[id]}</button>)}</div>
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

function downloadCsv(rows: readonly (readonly string[])[], category: RaycastCategory) {
  const csv = rows.map((row) => row.map((field) => '"' + field.replaceAll('"', '""') + '"').join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'raycast-shortcuts-' + (category === 'All' ? 'all' : category) + '.csv';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const paths = {
  code: 'm8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16',
  terminal: 'm4 7 5 5-5 5m8 0h7',
} as const;
function Icon({ name }: { name: keyof typeof paths }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"
    strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function Sparkles() {
  return <svg className="ry-sparkles" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
    {Array.from({ length: 48 }, (_, index) => <circle key={index} cx={(index * 197) % 1440} cy={(index * 89) % 900}
      r={(index % 3) + .8} opacity={.11 + (index % 5) * .054} />)}
  </svg>;
}

export function RaycastCommandHud(props: RaycastCommandHudProps = {}) {
  const display = useDisplay(props), panel = usePanel();
  const [view, setView] = useState<RaycastView>('clipboard');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('flame');
  const [category, setCategory] = useState<RaycastCategory>('All');
  const [binding, setBinding] = useState(0);
  const [preset, setPreset] = useState(0);
  const [keys, setKeys] = useState<readonly RaycastKey[]>(RAYCAST_CHORDS[0]!.keys);
  const [receipt, setReceipt] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const clips = RAYCAST_CLIPS.filter((clip) =>
    [clip.title, clip.type, clip.source, clip.code].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const active = clips.find((clip) => clip.id === selected) ?? clips[0];
  const extensions = RAYCAST_EXTENSIONS.filter((extension) => category === 'All' || extension.category === category);
  function lightChord(index: number) {
    setPreset(index);
    setKeys(RAYCAST_CHORDS[index]!.keys);
  }
  function focusPalette() {
    setView('clipboard');
    lightChord(1);
    input.current?.focus();
  }
  const chooseView = (next: RaycastView) => {
    setView(next);
    if (next === 'keyboard') lightChord(1);
    display.stage.current?.querySelector('[data-view-panel="' + next + '"]')?.scrollIntoView({ block: 'nearest' });
  };

  useEffect(() => {
    const doc = input.current?.ownerDocument;
    if (!doc) return;
    const focusSearch = (event: KeyboardEvent) => {
      if (panel.dialog.current?.open || event.repeat) return;
      const command = (event.metaKey || event.ctrlKey) && !event.altKey;
      const commandK = command && !event.shiftKey && event.code === 'KeyK';
      const bound = binding === 0 ? command && event.shiftKey && event.code === 'KeyV'
        : binding === 1 ? commandK : event.altKey && !event.shiftKey && !event.ctrlKey && !event.metaKey && event.code === 'Space';
      if (!commandK && !bound) return;
      event.preventDefault();
      setView('clipboard');
      input.current?.focus();
      input.current?.select();
    };
    doc.addEventListener('keydown', focusSearch);
    return () => doc.removeEventListener('keydown', focusSearch);
  }, [binding, panel.dialog]);

  function moveSelection(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!clips.length || !['ArrowUp', 'ArrowDown', 'Enter'].includes(event.key)) return;
    event.preventDefault();
    const index = clips.findIndex((item) => item.id === active?.id);
    if (event.key === 'Enter') {
      display.stage.current?.querySelector<HTMLButtonElement>('[data-clip="' + active?.id + '"]')?.focus();
    } else setSelected(clips[(index + (event.key === 'ArrowDown' ? 1 : -1) + clips.length) % clips.length]!.id);
  }

  return <div className="ry-workspace" data-eu-id={props.euId ?? 'eu_L0_ry_workspace'}
    data-reduced-motion={display.reduced} data-low-gpu={Boolean(props.lowGpu)}>
    <Sparkles />
    <a href="#ry-query" className="ry-skip">Skip to command search</a>
    <header className="ry-topbar" data-eu-id="eu_L1_ry_topbar">
      <div className="ry-brand"><i aria-hidden="true" />Raycast</div>
      <SlidingSegmentedControl options={RAYCAST_VIEWS} value={view} onChange={chooseView} ariaLabel="Command view"
        euId="eu_L2_ry_views" reducedMotion={display.reduced} />
      <div className="ry-actions"><button type="button" className="ry-button" onClick={focusPalette}>Focus Cmd+K</button>
        <button ref={panel.trigger} id="ry-hotkey-trigger" type="button" className="ry-button ry-primary"
          data-eu-id="eu_L2_ry_hotkey" aria-haspopup="dialog" aria-expanded={panel.open}
          aria-controls="ry-dialog" onClick={panel.show}>Bind Hotkey</button></div>
    </header>
    <main className="ry-stage" ref={display.stage} data-eu-id="eu_L1_ry_stage" data-layout={display.layout}
      data-view={view} aria-labelledby="ry-hero-title">
      <div className="ry-intro" data-eu-id="eu_L2_ry_intro"><p className="ry-kicker">{display.narrative('ry.narrative.hero_kicker')}</p>
        <h1 id="ry-hero-title">{display.narrative('ry.narrative.hero_title')}</h1></div>

      <section className="ry-panel ry-palette" data-eu-id="eu_L2_ry_palette_hud" data-view-panel="clipboard"
        data-current={view === 'clipboard'} aria-label="Clipboard history">
        <div className="ry-search" role="search" data-eu-id="eu_L3_ry_search">
          <button type="button" className="ry-keyhint" aria-label="Focus command search" onClick={focusPalette}>⌘ K</button>
          <input ref={input} id="ry-query" type="search" autoComplete="off" aria-label="Search clipboard history"
            aria-controls="ry-results" placeholder="Search Clipboard History, Color Tokens or Snippets…" value={query}
            onChange={(event) => setQuery(event.target.value)} onKeyDown={moveSelection} />
          <div className="ry-count"><div className="ry-reel"><ExactGlyphReel euId="eu_L4_ry_match_count" compact showControls={false}
            label="Matching records" value={String(clips.length)} fontSizePx={24} reducedMotion={display.reduced} /></div><span>items</span></div>
        </div>
        <div className="ry-command-columns">
          <div id="ry-results" className="ry-results" data-eu-id="eu_L3_ry_results" role="group" aria-label="Matching records">
            {clips.map((clip) => <button key={clip.id} type="button" data-clip={clip.id}
              aria-pressed={active?.id === clip.id} onClick={() => setSelected(clip.id)}>
              <strong>{clip.title}</strong><span>{clip.type}</span></button>)}
            {!clips.length && <p className="ry-empty" role="status">No matching records</p>}
          </div>
          <div className="ry-preview" data-eu-id="eu_L3_ry_preview" data-selection={active?.id ?? 'none'} aria-label="Selected record">
            {active ? <>{'swatch' in active ? <div className="ry-sample" style={{ backgroundColor: active.swatch }} /> :
              <div className="ry-code-sample" aria-hidden="true"><Icon name={active.type === 'Shell' ? 'terminal' : 'code'} /></div>}
              <code>{active.code}</code><span className="ry-meta">Copied {active.time} ago · {active.source}</span></> :
              <p className="ry-empty">Select a record to preview</p>}
          </div>
        </div>
      </section>

      <section className="ry-panel ry-keyboard" data-eu-id="eu_L2_ry_keyboard" data-view-panel="keyboard"
        data-current={view === 'keyboard'} aria-labelledby="ry-keyboard-title">
        <div className="ry-panel-head" data-eu-id="eu_L3_ry_chord_controls"><div>
          <h2 id="ry-keyboard-title">Hotkey Lighting Matrix</h2>
          <p className="ry-key-status" aria-live="polite">Active Chord: {keys.join(' + ') || 'None'}</p>
        </div><button type="button" className="ry-button" id="ry-flash"
            onClick={() => lightChord((preset + 1) % RAYCAST_CHORDS.length)}>Flash Chord</button></div>
        <div className="ry-keybed" data-eu-id="eu_L3_ry_keycap_matrix" data-chord={keys.join('+')} role="group" aria-label="Backlit key matrix">
          {RAYCAST_KEYS.map((key) => <button type="button" key={key} data-key={key} aria-label={key} aria-pressed={keys.includes(key)}
            onClick={() => setKeys((lit) => lit.includes(key) ? lit.filter((item) => item !== key) : [...lit, key])}>
            {key}</button>)}
        </div>
      </section>

      <section className="ry-panel ry-extensions" data-eu-id="eu_L2_ry_extensions" data-view-panel="extensions"
        data-current={view === 'extensions'} aria-labelledby="ry-extensions-title">
        <div className="ry-directory-tools" data-eu-id="eu_L3_ry_extension_filters" role="group" aria-label="Extension categories">
            <div className="ry-filters"><h2 id="ry-extensions-title">Extension Commands</h2>
              {RAYCAST_CATEGORIES.map((c) => <button type="button" key={c} data-category={c}
              aria-pressed={c === category} onClick={() => setCategory(c)}>{c}</button>)}</div>
            <button type="button" className="ry-button" onClick={() => {
              downloadCsv([['name', 'category', 'hotkey', 'command'], ...extensions.map((e) => [e.name, e.category, e.chord, e.action])], category);
              setReceipt('Exported ' + extensions.length + ' shortcuts');
            }}>Export Shortcuts CSV</button>
        </div>
        <ul className="ry-cards" data-eu-id="eu_L3_ry_extension_cards" data-category={category}>{extensions.map((ext) =>
          <li key={ext.name}><span>{ext.category}</span><h3>{ext.name}</h3><p>{ext.action}</p><kbd>{ext.chord}</kbd></li>)}</ul>
      </section>
      <footer className="ry-footer"><Appearance display={display} /></footer>
    </main>
    <dialog ref={panel.dialog} id="ry-dialog" className="ry-dialog" data-eu-id="eu_L1_ry_dialog"
      data-state={panel.open ? 'open' : 'closed'} aria-labelledby="ry-dialog-title" aria-modal="true"
      onKeyDown={trapTab} onCancel={(event) => { event.preventDefault(); panel.close(); }} onClose={panel.restore}>
      <div className="ry-dialog-head"><h2 id="ry-dialog-title">Assign Global Hotkey</h2>
        <button type="button" id="ry-dialog-close" onClick={panel.close}>Close</button></div>
      <div className="ry-bindings">{RAYCAST_CHORDS.map((item, i) =>
        <button type="button" key={item.name} aria-pressed={binding === i} onClick={() => {
          setBinding(i); lightChord(i); setReceipt('Bound ' + item.label + ' · ' + item.name); panel.close();
        }}><span>{item.name}</span><kbd>{item.label}</kbd></button>)}</div>
    </dialog>
    <div className="ry-toast" data-eu-id="eu_L1_ry_toast" role="status">{receipt}</div>
  </div>;
}

export default RaycastCommandHud;
