import React, { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { SlidingSegmentedControl } from '../refractive-glass-dock/index.js';
import { LAYOUTS, PALETTES, PALETTE_IDS, isLayout, isPalette, type Layout, type Palette } from './data-charts-theme.js';
import { AUTO_INTERVAL_MS, CHARTS, FAMILY_IDS, FAMILIES, FILTERS, HOURS, NARRATIVE, PEAK, TOTAL, chartSpec, thousands, type Category, type Chart } from './data-charts-data.js';
import { FRAMES, PLOT, alignFrame, contourPath, interpolateFrame, type Frame } from './charts-geometry.js';
import { DATA_CHARTS_STYLES_CSS } from './styles.js';

const browserLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export interface DataChartsGalleryProps {
  euId?: string;
  theme?: string;
  palette?: string;
  layout?: string;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  semanticContent?: SemanticContentPayload;
}

function useDisplay(props: DataChartsGalleryProps) {
  const stage = useRef<HTMLElement>(null);
  const preferred = useReducedMotion();
  const root = typeof document === 'undefined' ? undefined : document.documentElement;
  const still = Boolean(props.reducedMotion || preferred || root?.dataset.reducedMotion === 'true' || root?.dataset.kwReducedMotion === 'true');
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(props.theme) ? props.theme : 'dark');
  const [palette, setPalette] = useState<Palette>(isPalette(props.palette) ? props.palette : 'midnight-spectrum');
  const [layout, setLayout] = useState<Layout>(isLayout(props.layout) ? props.layout : 'gallery');
  const first = useRef<Map<string, DOMRect> | null>(null);
  const previousLayoutProp = useRef(props.layout);
  React.useInsertionEffect(() => {
    if (document.getElementById('kaiwu-data-charts-styles') || getComputedStyle(document.documentElement).getPropertyValue('--dc-panel').trim()) return;
    const sheet = document.createElement('style');
    sheet.id = 'kaiwu-data-charts-styles';
    sheet.textContent = DATA_CHARTS_STYLES_CSS;
    document.head.prepend(sheet);
  }, []);
  const chooseLayout = useCallback((next: Layout) => {
    if (next === layout) return;
    const el = stage.current;
    first.current = el && !still ? captureChildRects(el) : null;
    cancelFlipAnimations(el);
    setLayout(next);
  }, [layout, still]);
  browserLayout(() => { if (isThemeMode(props.theme)) setTheme(props.theme); }, [props.theme]);
  browserLayout(() => { if (isPalette(props.palette)) setPalette(props.palette); }, [props.palette]);
  browserLayout(() => {
    if (props.layout !== previousLayoutProp.current && isLayout(props.layout)) chooseLayout(props.layout);
    previousLayoutProp.current = props.layout;
  }, [props.layout, chooseLayout]);
  browserLayout(() => {
    applyDocumentThemeState(stage.current?.ownerDocument, { theme, palette, layout });
  }, [theme, palette, layout]);
  browserLayout(() => {
    const el = stage.current;
    if (el && first.current) playFlipFromRects(el, first.current, { durationMs: 460, easingCssVar: '--dc-ease', reducedMotion: still });
    first.current = null;
    return () => cancelFlipAnimations(el);
  }, [layout, still]);
  function narrative(key: keyof typeof NARRATIVE) {
    const text = props.semanticContent?.narrativeAtoms[key];
    return typeof text === 'string' && text.trim() ? text : NARRATIVE[key];
  }
  return { stage, still, theme, setTheme, palette, setPalette, layout, chooseLayout, narrative };
}

function Appearance({ display }: { display: ReturnType<typeof useDisplay> }) {
  const next = display.theme === 'dark' ? 'light' : 'dark';
  return <div className="dc-appearance" role="group" aria-label="Display settings">
    <select aria-label="Color palette" value={display.palette} onChange={e => {
      if (isPalette(e.target.value)) display.setPalette(e.target.value);
    }}>{PALETTE_IDS.map(id => <option key={id} value={id}>{PALETTES[id].label}</option>)}</select>
    <button type="button" id="dc-theme-toggle" data-state={display.theme} aria-label={'Switch to ' + next + ' theme'}
      onClick={() => display.setTheme(next)}><span aria-hidden="true">{display.theme === 'dark' ? '◑' : '◐'}</span> {display.theme}</button>
    <div className="dc-layouts" role="group" aria-label="Stage layout">{LAYOUTS.map(id =>
      <button type="button" key={id} data-layout-choice={id} aria-pressed={id === display.layout}
        onClick={() => display.chooseLayout(id)}>{id}</button>)}</div>
  </div>;
}

function useInspector<T>(initial: T) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [item, setItem] = useState<T>(initial);
  const [open, setOpen] = useState(false);
  function show(next: T, trigger: HTMLElement) {
    if (!dialog.current || dialog.current.open) return;
    opener.current = trigger;
    setItem(next);
    dialog.current.showModal();
    setOpen(true);
    dialog.current.querySelector('button')?.focus();
  }
  function restore() {
    setOpen(false);
    opener.current?.focus({ preventScroll: true });
  }
  return { dialog, item, open, opener, show, restore };
}

function trapTab(e: React.KeyboardEvent<HTMLDialogElement>) {
  if (e.key !== 'Tab') return;
  const stops = e.currentTarget.querySelectorAll<HTMLElement>('button, [tabindex="0"]');
  const first = stops[0], last = stops[stops.length - 1];
  if (e.currentTarget.ownerDocument.activeElement === (e.shiftKey ? first : last)) {
    e.preventDefault();
    (e.shiftKey ? last : first)?.focus();
  }
}

function download(filename: string, mime: string, text: string) {
  const href = URL.createObjectURL(new Blob([text], { type: mime }));
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
}

function exportRows(filename: string, rows: (string | number)[][]) {
  const csv = rows.map(row => row.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(',')).join('\r\n');
  download(filename, 'text/csv;charset=utf-8', csv + '\r\n');
}

function useReceipt() {
  const [receipt, setReceipt] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!receipt) return;
    const timer = window.setTimeout(() => setReceipt(null), 3200);
    return () => window.clearTimeout(timer);
  }, [receipt]);
  return { receipt, notify: (text: string) => setReceipt({ text }) };
}

const VIEWBOX = `0 0 ${PLOT.width} ${PLOT.height}`;
const middleX = (PLOT.left + PLOT.right) / 2, middleY = (PLOT.top + PLOT.bottom) / 2;

const Guides = memo(function Guides({ chart, small = false }: { chart: Chart; small?: boolean }) {
  const { left, right, top, bottom } = PLOT;
  if (chart.family === 'polar') {
    return <g className="dc-guide" aria-hidden="true">{[40, 83, 125].map(r =>
      <circle key={r} cx={middleX} cy={middleY} r={r} />)}
      <path d={`M${middleX} ${top}V${bottom}M${middleX - 130} ${middleY}h260`} />
      {!small && <g className="dc-axis"><text x={middleX} y={top - 7} textAnchor="middle">00h</text>
        <text x={middleX + 139} y={middleY + 4}>06h</text><text x={middleX} y={bottom + 18} textAnchor="middle">12h</text>
        <text x={middleX - 138} y={middleY + 4} textAnchor="end">18h</text></g>}</g>;
  }
  if (chart.family === 'cartesian' || chart.key === 'waterfall') {
    const max = chart.key === 'waterfall' ? 125 : 10;
    return <g className="dc-guide" aria-hidden="true">{[0, .5, 1].map(f => {
      const y = bottom - (bottom - top) * f;
      return <g key={f}><path d={`M${left} ${y}H${right}`} />
        {!small && <text className="dc-axis" x={left - 6} y={y + 4} textAnchor="end">{max * f}k</text>}</g>;
    })}{!small && [0, 6, 12, 18, 23].map(h => <text className="dc-axis" key={h} textAnchor="middle"
      x={left + (h + .5) / 24 * (right - left)} y={bottom + 22}>{HOURS[h]!.time}</text>)}</g>;
  }
  if (chart.key === 'beeswarm' || chart.key === 'ranked') {
    return <g className="dc-guide" aria-hidden="true">{[0, 2, 4, 6, 8, 10].map(v => {
      const inset = chart.key === 'beeswarm' ? 12 : 0;
      const x = left + inset + v / 10 * (right - left - 2 * inset);
      return <g key={v}><path d={`M${x} ${top}V${bottom}`} />
        {!small && <text className="dc-axis" x={x} y={bottom + 22} textAnchor="middle">{v}k</text>}</g>;
    })}</g>;
  }
  return null;
});

const miniaturePaths = Object.fromEntries(CHARTS.map(c => [c.key, FRAMES[c.key].map(mark => contourPath(mark.points))]));
const MiniChart = memo(function MiniChart({ chart }: { chart: Chart }) {
  return <svg className="dc-mini" data-chart={chart.key} viewBox={VIEWBOX} aria-hidden="true">
    <Guides chart={chart} small />
    {FRAMES[chart.key].map((mark, h) => <path key={h} data-hour={h} fill={HOURS[h]!.color}
      opacity={mark.opacity} d={miniaturePaths[chart.key]![h]} />)}
  </svg>;
});

function useChartFrame(chart: Chart, still: boolean, slow: boolean) {
  const target = FRAMES[chart.key];
  const pose = useRef<Frame>(target);
  const [frame, setFrame] = useState<Frame>(target);
  browserLayout(() => {
    const from = pose.current;
    if (from === target) return;
    if (still) { pose.current = target; setFrame(target); return; }
    const aligned = alignFrame(from, target);
    const start = performance.now();
    const duration = 880 * (slow ? 4 : 1);
    let handle: number;
    function tick(now: number) {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      pose.current = t === 1 ? target : interpolateFrame(from, aligned, t);
      setFrame(pose.current);
      if (t < 1) handle = requestAnimationFrame(tick);
    }
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [target, still, slow]);
  return frame;
}

function HeroPlot({ chart, still, slow }: { chart: Chart; still: boolean; slow: boolean }) {
  const frame = useChartFrame(chart, still, slow);
  const [hour, setHour] = useState(PEAK.hour);
  const datum = HOURS[hour]!, [x, y] = frame[hour]!.anchor;
  const tx = Math.max(65, Math.min(PLOT.width - 65, x + (x > middleX ? -64 : 64)));
  const ty = Math.max(17, Math.min(PLOT.height - 17, y < 52 ? y + 36 : y - 35));
  return <svg className="dc-plot" viewBox={VIEWBOX} data-eu-id="eu_L3_dc_plot" data-eu-mutable="OPEN"
    role="img" tabIndex={0} aria-label={chart.name + ', ' + datum.time + ', ' + thousands(datum.visitors) + ' visitors. Use arrow keys to inspect hours.'}
    onPointerLeave={() => setHour(PEAK.hour)} onKeyDown={event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      setHour(h => (h + (event.key === 'ArrowRight' ? 1 : 23)) % 24);
    }}>
    <Guides chart={chart} />
    {frame.map((mark, h) => <path key={h} className="dc-datum" data-hour={h}
      d={contourPath(mark.points)} fill={HOURS[h]!.color} fillOpacity={mark.opacity}
      onPointerEnter={() => setHour(h)} onPointerDown={() => setHour(h)} />)}
    <g className="dc-callout" pointerEvents="none" aria-hidden="true">
      <path d={`M${x} ${y}L${tx} ${ty}`} fill="none" />
      <circle cx={x} cy={y} r="3.5" fill={datum.color} />
      <rect x={tx - 54} y={ty - 13} width="108" height="26" rx="13" />
      <text x={tx} y={ty + 4.2} textAnchor="middle">{datum.time} · {thousands(datum.visitors)}</text>
    </g>
  </svg>;
}

export function DataChartsGallery(props: DataChartsGalleryProps): React.ReactElement {
  const d = useDisplay(props);
  const [category, setCategory] = useState<Category>('all');
  const [chart, setChart] = useState<Chart>(CHARTS[0]);
  const [auto, setAuto] = useState(true);
  const [slow, setSlow] = useState(false);
  const [readingPlot, setReadingPlot] = useState(false);
  const [plotFocused, setPlotFocused] = useState(false);
  const panel = useInspector<Chart>(CHARTS[0]);
  const { receipt, notify } = useReceipt();
  const scope = CHARTS.filter(c => category === 'all' || c.family === category);
  const speed = slow ? '0.25x' : '1.0x';
  const cycleMs = AUTO_INTERVAL_MS * (slow ? 4 : 1);
  const touring = auto && !d.still && !panel.open && !readingPlot && !plotFocused;
  function filter(next: Category) {
    setCategory(next);
    if (next !== 'all' && next !== chart.family) setChart(CHARTS.find(c => c.family === next)!);
  }
  function step(direction: number) {
    const at = scope.indexOf(chart);
    setChart(scope[(at + direction + scope.length) % scope.length]!);
  }
  useEffect(() => {
    if (!touring) return;
    const interval = window.setInterval(() => {
      if (document.hidden) return;
      const charts = CHARTS.filter(c => category === 'all' || c.family === category);
      setChart(current => charts[(charts.indexOf(current) + 1) % charts.length]!);
    }, cycleMs);
    return () => window.clearInterval(interval);
  }, [chart, category, touring, cycleMs]);
  const specText = JSON.stringify(chartSpec(panel.item), null, 2);
  const title = d.narrative('dc.narrative.gallery_title');
  return <main className="dc-root" data-eu-id={props.euId ?? 'eu_L0_dc_gallery'} data-eu-mutable="SLOT_ONLY" data-eu-role="application"
    data-still={d.still} data-low-gpu={!!props.lowGpu} data-slow={slow}>
    <a className="dc-skip" href="#dc-stage">Skip to charts</a>
    <header className="dc-head" data-eu-id="eu_L1_dc_header" data-eu-mutable="OPEN">
      <div className="dc-mast" data-eu-id="eu_L2_dc_masthead" data-eu-mutable="OPEN">
        <div className="dc-heading"><h1 id="dc-gallery-title">{title}</h1><p>{d.narrative('dc.narrative.dataset_summary')}</p></div>
        <Appearance display={d} />
      </div>
      <div className="dc-controls" data-eu-id="eu_L2_dc_controls" data-eu-mutable="OPEN">
        <SlidingSegmentedControl<Category> euId="eu_L3_dc_filters" className="dc-filter" options={FILTERS}
          value={category} onChange={filter} ariaLabel="Chart families" reducedMotion={d.still} />
        <div className="dc-clock" data-eu-id="eu_L3_dc_clock" data-eu-mutable="OPEN" role="group" aria-label="Morph timing">
          <button type="button" id="dc-auto-morph" aria-pressed={auto && !d.still} disabled={d.still} onClick={() => setAuto(!auto)}>
            <span className="dc-led" />Auto Morph</button>
          <button type="button" id="dc-slow-toggle" aria-pressed={slow} onClick={() => setSlow(!slow)}>Slow Mo <b>{speed}</b></button>
        </div>
        <button type="button" id="dc-specs-trigger" className="dc-specs" data-eu-id="eu_L3_dc_specs" data-eu-mutable="OPEN"
          aria-haspopup="dialog" aria-controls="dc-specs-dialog" aria-expanded={panel.open && panel.opener.current?.id === 'dc-specs-trigger'}
          onClick={e => panel.show(chart, e.currentTarget)}>Specs ↗</button>
      </div>
    </header>
    <section className="dc-stage" id="dc-stage" ref={d.stage} tabIndex={-1} aria-label="Hourly visitor charts"
      data-eu-id="eu_L1_dc_stage" data-eu-mutable="OPEN" data-layout={d.layout} data-category={category} data-count={scope.length} data-speed={speed}>
      <section className="dc-hero" aria-label="Chart spotlight" data-eu-id="eu_L2_dc_hero_morph" data-eu-mutable="LOCKED"
        data-chart-id={chart.id}>
        <div className="dc-hero-info">
          <div><span className="dc-meta">Daily visitors</span>
            <div className="dc-reel dc-total"><ExactGlyphReel euId="eu_L3_dc_total" label="Daily visitors" value={thousands(TOTAL)}
              compact showControls={false} fontSizePx={54} reducedMotion={d.still} lowGpu={props.lowGpu} /></div>
            <p className="dc-peak">Peak <strong>{PEAK.time} · {thousands(PEAK.visitors)}</strong></p></div>
          <div className="dc-encoding"><span className="dc-meta">{FAMILIES[chart.family].label}</span>
            <h2>{chart.name}</h2><p>{chart.encoding}</p></div>
          <div className="dc-pager"><button type="button" aria-label="Previous chart" onClick={() => step(-1)}>←</button>
            <div className="dc-reel dc-position"><ExactGlyphReel euId="eu_L3_dc_counter" label="Chart number" value={chart.id + ' / 12'}
              compact showControls={false} fontSizePx={24} durationMs={slow ? 720 : 240} reducedMotion={d.still} lowGpu={props.lowGpu} /></div>
            <button type="button" aria-label="Next chart" onClick={() => step(1)}>→</button></div>
        </div>
        <div className="dc-canvas" onPointerEnter={() => setReadingPlot(true)} onPointerLeave={() => setReadingPlot(false)}
          onFocus={() => setPlotFocused(true)} onBlur={() => setPlotFocused(false)}>
          <HeroPlot chart={chart} still={d.still} slow={slow} />
          <div className="dc-timeline" role="group" aria-label="Chart timeline">{CHARTS.map((c, i) =>
            <button type="button" key={c.id} aria-label={'Show ' + c.name} aria-pressed={chart.id === c.id} disabled={!scope.includes(c)}
              title={c.id + ' · ' + c.name} onClick={() => setChart(c)}>
              <i style={{ backgroundColor: HOURS[i * 2]!.color }}>{chart.id === c.id && touring &&
                <span key={category + speed} className="dc-time-fill" style={{ animationDuration: cycleMs + 'ms' }} />}</i></button>)}</div>
        </div>
      </section>
      <section className="dc-gallery-band" aria-label="Chart matrix" data-eu-id="eu_L2_dc_matrix_band" data-eu-mutable="LOCKED">
        <div className="dc-band-head"><h2>Chart index</h2><span>{scope.length} charts</span></div>
        <div className="dc-matrix">{scope.map(c => <article key={c.id} className="dc-card" data-chart-id={c.id} data-family={c.family}
          data-active={chart.id === c.id}>
          <button type="button" className="dc-pick" id={'dc-select-' + c.id} aria-label={'Select ' + c.name} aria-pressed={chart.id === c.id}
            onClick={() => setChart(c)}>
            <span className="dc-card-no">{c.id} <span>/ {FAMILIES[c.family].label}</span></span><MiniChart chart={c} /><strong>{c.name}</strong>
          </button>
          <button type="button" className="dc-inspect" aria-label={'Inspect ' + c.name} aria-haspopup="dialog" aria-controls="dc-specs-dialog"
            onClick={e => panel.show(c, e.currentTarget)}>↗</button>
        </article>)}</div>
      </section>
    </section>
    <footer className="dc-index" data-eu-id="eu_L1_dc_index" data-eu-mutable="OPEN">
      <div className="dc-index-head"><h2>Four ways to read a day</h2>
        <button type="button" data-eu-id="eu_L2_dc_export" data-eu-mutable="OPEN" onClick={() => {
          exportRows('data-charts-' + category + '.csv', [['chart_id', 'name', 'family', 'encoding', 'total_visitors', 'peak_hour', 'peak_visitors'],
            ...scope.map(c => [c.id, c.name, c.family, c.encoding, TOTAL, PEAK.time, PEAK.visitors])]);
          notify(scope.length + ' chart specifications exported');
        }}>Export CSV ↓</button></div>
      <div className="dc-families" data-eu-id="eu_L2_dc_families" data-eu-mutable="OPEN">{FAMILY_IDS.map(id =>
        <button type="button" className="dc-family" key={id} aria-pressed={category === id} onClick={() => filter(id)}>
          <strong>{FAMILIES[id].label}</strong><span>{FAMILIES[id].question}</span></button>)}</div>
    </footer>
    <dialog id="dc-specs-dialog" ref={panel.dialog} className="dc-dialog" data-eu-id="eu_L1_dc_dialog" data-eu-mutable="OPEN"
      data-state={panel.open ? 'open' : 'closed'} aria-labelledby="dc-dialog-name" onClose={panel.restore} onKeyDown={trapTab}
      onCancel={e => { e.preventDefault(); panel.dialog.current?.close(); }}>
      <header className="dc-dialog-head"><h2 id="dc-dialog-name">{panel.item.id} · {panel.item.name}</h2>
        <button type="button" id="dc-dialog-close" onClick={() => panel.dialog.current?.close()}>Close ×</button></header>
      <p>{panel.item.encoding}</p><pre tabIndex={0} aria-label="Chart JSON specification"><code>{specText}</code></pre>
      <button type="button" onClick={() => download(panel.item.key + '.json', 'application/json', specText)}>Download JSON ↓</button>
    </dialog>
    <div className="dc-toast" role="status" data-eu-id="eu_L1_dc_toast" data-eu-mutable="OPEN">{receipt?.text}</div>
  </main>;
}
export default DataChartsGallery;
