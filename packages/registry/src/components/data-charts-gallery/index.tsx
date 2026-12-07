import React, { memo, useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { SlidingSegmentedControl } from '../refractive-glass-dock/index.js';
import { CHART_SLOW_FACTOR, CHART_TRANSITION_MS, isLayout, isPalette } from './data-charts-theme.js';
import {
  AUTO_INTERVAL_MS, CHARTS, FAMILY_IDS, FAMILIES, FILTERS, HOURS, NARRATIVE, PEAK, TOTAL,
  chartSpec, thousands, type Category, type Chart,
} from './data-charts-data.js';
import { AREA_PATH, FRAMES, LINE_PATH, PLOT, alignFrame, contourPath, interpolateFrame, type Frame } from './charts-geometry.js';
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
  const still = useReducedMotion() || props.reducedMotion === true;
  const theme = isThemeMode(props.theme) ? props.theme : 'dark';
  const palette = isPalette(props.palette) ? props.palette : 'midnight-spectrum';
  const nextLayout = isLayout(props.layout) ? props.layout : 'gallery';
  const [layout, setLayout] = useState(nextLayout);
  const first = useRef<Map<string, DOMRect> | null>(null);

  useInsertionEffect(() => {
    if (typeof document === 'undefined' || document.getElementById('kaiwu-data-charts-styles')) return;
    const sheet = document.createElement('style');
    sheet.id = 'kaiwu-data-charts-styles';
    sheet.textContent = DATA_CHARTS_STYLES_CSS;
    document.head.prepend(sheet);
  }, []);

  browserLayout(() => {
    if (layout === nextLayout) return;
    const el = stage.current;
    cancelFlipAnimations(el);
    first.current = el && !still ? captureChildRects(el) : null;
    setLayout(nextLayout);
  }, [layout, nextLayout, still]);

  browserLayout(() => {
    applyDocumentThemeState(stage.current?.ownerDocument, { theme, palette, layout });
  }, [theme, palette, layout]);

  browserLayout(() => {
    const el = stage.current;
    const before = first.current;
    first.current = null;
    if (el && before) {
      playFlipFromRects(el, before, { durationMs: CHART_TRANSITION_MS, easingCssVar: '--dc-ease', reducedMotion: still });
    }
    return () => cancelFlipAnimations(el);
  }, [layout, still]);

  function narrative(key: keyof typeof NARRATIVE) {
    const text = props.semanticContent?.narrativeAtoms[key];
    return typeof text === 'string' && text.trim() ? text : NARRATIVE[key];
  }

  return { stage, still, theme, palette, layout, narrative };
}

function useInspector(initial: Chart) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [item, setItem] = useState(initial);
  const [open, setOpen] = useState(false);
  function show(next: Chart, trigger: HTMLElement) {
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

function trapTab(event: React.KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== 'Tab') return;
  const stops = event.currentTarget.querySelectorAll<HTMLElement>('button:enabled, [tabindex="0"]');
  const first = stops[0], last = stops[stops.length - 1];
  if (event.currentTarget.ownerDocument.activeElement === (event.shiftKey ? first : last)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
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
  const csv = rows.map((row) => row.map((value) => '"' + String(value).replaceAll('"', '""') + '"').join(',')).join('\r\n');
  download(filename, 'text/csv;charset=utf-8', csv + '\r\n');
}

function useReceipt() {
  const [receipt, setReceipt] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!receipt) return;
    const timer = setTimeout(() => setReceipt(null), 3200);
    return () => clearTimeout(timer);
  }, [receipt]);
  return { receipt, notify: (text: string) => setReceipt({ text }) };
}

const VIEWBOX = '0 0 ' + PLOT.width + ' ' + PLOT.height;
const middleX = PLOT.width / 2, middleY = PLOT.height / 2;
const plotWidth = PLOT.right - PLOT.left, plotHeight = PLOT.bottom - PLOT.top;

const Guides = memo(function Guides({ chart }: { chart: Chart }) {
  const { left, right, bottom } = PLOT;
  if (chart.key === 'rose' || chart.key === 'radial') {
    return <g className="dc-guide" aria-hidden="true">
      {[87, 148].map((radius) => <circle key={radius} cx={middleX} cy={middleY + 4} r={radius} />)}
      <text x={middleX} y={29} textAnchor="middle">00</text>
      <text x={middleX + 166} y={middleY + 7} textAnchor="middle">06</text>
      <text x={middleX} y={middleY + 173} textAnchor="middle">12</text>
      <text x={middleX - 166} y={middleY + 7} textAnchor="middle">18</text>
    </g>;
  }
  if (chart.family === 'cartesian' || chart.key === 'waterfall') {
    const waterfall = chart.key === 'waterfall';
    const max = waterfall ? 125 : 10;
    const ticks = waterfall ? [0, 60, 120] : [0, 5, 10];
    return <g className="dc-guide" aria-hidden="true">
      {ticks.map((value) => {
        const y = bottom - plotHeight * value / max;
        return <g key={value}><path d={'M' + left + ' ' + y + 'H' + right} />
          <text x={left - 10} y={y + 4} textAnchor="end">{value === 0 ? value : value + 'k'}</text></g>;
      })}
      {[0, 6, 12, 18, 23].map((hour) => <text key={hour} textAnchor="middle"
        x={left + (hour + .5) / 24 * plotWidth} y={PLOT.height - 12}>{HOURS[hour]!.time.slice(0, 2)}</text>)}
    </g>;
  }
  if (chart.key === 'beeswarm') {
    return <g className="dc-guide" aria-hidden="true">
      <path d={'M' + left + ' ' + (middleY + 68) + 'H' + right} />
      {[0, 2.5, 5, 7.5, 10].map((value) => <text key={value} textAnchor="middle"
        x={left + 12 + value / 10 * (plotWidth - 24)} y={middleY + 88}>{value === 0 ? value : value + 'k'}</text>)}
    </g>;
  }
  return null;
});

function ChartLabels({ chart }: { chart: Chart }) {
  if (chart.key === 'donut') {
    return <g className="dc-donut-label" textAnchor="middle">
      <text x={middleX} y={middleY + 5}>{thousands(TOTAL)}</text>
      <text x={middleX} y={middleY + 25}>VISITORS TODAY</text>
    </g>;
  }
  if (chart.key === 'ranked') {
    const shapes = FRAMES.ranked;
    return <g className="dc-guide">
      {HOURS.map(({ hour, time, visitors }) => {
        const [x, y] = shapes[hour]!.anchor;
        return <g key={hour}>
          <text x={PLOT.left - 8} y={y + 8} textAnchor="end">{time.slice(0, 2)}</text>
          <text x={2 * x - PLOT.left + 7} y={y + 8}>{(visitors / 1000).toFixed(1)}</text>
        </g>;
      })}
    </g>;
  }
  return null;
}

function PlotGradient({ id }: { id: string }) {
  return <linearGradient id={id}>
    <stop offset="0%" stopColor="var(--dc-blue)" /><stop offset="28%" stopColor="var(--dc-pink)" />
    <stop offset="52%" stopColor="var(--dc-gold)" /><stop offset="82%" stopColor="var(--dc-violet)" />
    <stop offset="100%" stopColor="var(--dc-blue)" />
  </linearGradient>;
}

function LineOverlays({ chart, gradient }: { chart: Chart; gradient: string }) {
  if (chart.key !== 'line' && chart.key !== 'area') return null;
  const paint = 'url(#' + gradient + ')';
  return <>
    {chart.key === 'area' && <path d={AREA_PATH} fill={paint} opacity=".28" />}
    <path d={LINE_PATH} fill="none" stroke={paint} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
  </>;
}

const miniaturePaths = Object.fromEntries(CHARTS.map((chart) => [chart.key, FRAMES[chart.key].map((mark) => contourPath(mark.points))]));
const MiniChart = memo(function MiniChart({ chart }: { chart: Chart }) {
  const gradient = 'dc-mini-gradient-' + chart.id;
  return <svg className="dc-mini" data-chart={chart.key} viewBox="0 0 280 154" aria-hidden="true">
    <defs><PlotGradient id={gradient} /></defs>
    <g transform="scale(0.3889 0.4052)">
      <LineOverlays chart={chart} gradient={gradient} />
      {FRAMES[chart.key].map((mark, hour) => <path key={hour} data-hour={hour} fill={HOURS[hour]!.color}
        opacity={mark.opacity} d={miniaturePaths[chart.key]![hour]} />)}
      {chart.key === 'donut' && <text className="dc-mini-total" x={middleX} y={middleY + 8} textAnchor="middle">{thousands(TOTAL)}</text>}
    </g>
  </svg>;
});

function useChartFrame(chart: Chart, still: boolean, slow: boolean) {
  const target = FRAMES[chart.key];
  const pose = useRef<Frame>(target);
  const [frame, setFrame] = useState<Frame>(target);
  browserLayout(() => {
    const from = pose.current;
    if (from === target) return;
    if (still) {
      pose.current = target;
      setFrame(target);
      return;
    }
    const aligned = alignFrame(from, target);
    const start = performance.now();
    const duration = CHART_TRANSITION_MS * (slow ? CHART_SLOW_FACTOR : 1);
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
  const tx = Math.max(78, Math.min(PLOT.width - 78, x + (x > PLOT.width * .62 ? -52 : 52)));
  const ty = Math.max(24, Math.min(PLOT.height - 36, y - 34));
  return <>
    <svg className="dc-plot" viewBox={VIEWBOX} data-eu-id="eu_L3_dc_plot" data-eu-mutable="OPEN"
      role="img" tabIndex={0} aria-label={chart.name + ', ' + datum.time + ', ' + thousands(datum.visitors) + ' visitors. Use arrow keys to inspect hours.'}
      onPointerLeave={() => setHour(PEAK.hour)} onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        setHour((current) => (current + (event.key === 'ArrowRight' ? 1 : 23)) % 24);
      }}>
      <defs>
        <filter id="heroGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3.4" result="glow" />
          <feMerge><feMergeNode in="glow" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <PlotGradient id="dc-hero-gradient" />
      </defs>
      <Guides chart={chart} />
      <LineOverlays chart={chart} gradient="dc-hero-gradient" />
      <g className="dc-hero-marks" filter="url(#heroGlow)">
        {frame.map((mark, currentHour) => <path key={currentHour} className="dc-datum" data-hour={currentHour}
          d={contourPath(mark.points)} fill={HOURS[currentHour]!.color} fillOpacity={mark.opacity}
          onPointerEnter={() => setHour(currentHour)} onPointerDown={() => setHour(currentHour)} />)}
      </g>
      <ChartLabels chart={chart} />
      <g className="dc-callout" pointerEvents="none" aria-hidden="true">
        <path d={'M' + x + ' ' + y + 'L' + tx + ' ' + ty} fill="none" />
        <circle cx={x} cy={y} r="4.2" />
      </g>
    </svg>
    <output className="dc-tooltip" style={{ left: tx / PLOT.width * 100 + '%', top: ty / PLOT.height * 100 + '%' }}>
      <span>{datum.time}</span><i aria-hidden="true" /><strong>{thousands(datum.visitors)}</strong>
    </output>
  </>;
}

export function DataChartsGallery(props: DataChartsGalleryProps): React.ReactElement {
  const display = useDisplay(props);
  const [category, setCategory] = useState<Category>('all');
  const [chart, setChart] = useState<Chart>(CHARTS[0]);
  const [auto, setAuto] = useState(true);
  const [slow, setSlow] = useState(false);
  const [readingPlot, setReadingPlot] = useState(false);
  const [plotFocused, setPlotFocused] = useState(false);
  const panel = useInspector(CHARTS[0]);
  const { receipt, notify } = useReceipt();
  const scope = CHARTS.filter((item) => category === 'all' || item.family === category);
  const speed = slow ? '0.25x' : '1.0x';
  const cycleMs = AUTO_INTERVAL_MS * (slow ? CHART_SLOW_FACTOR : 1);
  const touring = auto && !display.still && !panel.open && !readingPlot && !plotFocused;

  function filter(next: Category) {
    setCategory(next);
    if (next !== 'all' && next !== chart.family) setChart(CHARTS.find((item) => item.family === next)!);
  }
  function step(direction: number) {
    setChart((current) => scope[(scope.indexOf(current) + direction + scope.length) % scope.length]!);
  }
  useEffect(() => {
    if (!touring) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      const charts = CHARTS.filter((item) => category === 'all' || item.family === category);
      setChart((current) => charts[(charts.indexOf(current) + 1) % charts.length]!);
    }, cycleMs);
    return () => window.clearInterval(timer);
  }, [chart, category, touring, cycleMs]);

  const specText = JSON.stringify(chartSpec(panel.item), null, 2);
  const title = display.narrative('dc.narrative.gallery_title');
  const total = thousands(TOTAL);
  return <main className="dc-root" data-eu-id={props.euId ?? 'eu_L0_dc_gallery'} data-eu-mutable="SLOT_ONLY" data-eu-role="application"
    data-theme={display.theme} data-palette={display.palette} data-layout={display.layout} data-reduced-motion={display.still}
    data-low-gpu={!!props.lowGpu} data-slow={slow}>
    <a className="dc-skip" href="#dc-stage">Skip to 12 Dynamic Charts</a>
    <div className="dc-container">
      <header className="dc-topbar" data-eu-id="eu_L1_dc_header" data-eu-mutable="OPEN">
        <div className="dc-mast" data-eu-id="eu_L2_dc_masthead" data-eu-mutable="OPEN">
          <h1 id="dc-gallery-title">{title}</h1>
          <div className="dc-summary">
            {display.narrative('dc.narrative.dataset_summary')} ·
            <ExactGlyphReel euId="eu_L3_dc_total" label="Daily visitors" value={total} compact showControls={false}
              reducedMotion={display.still} lowGpu={props.lowGpu} />
            <span>TOTAL</span>
          </div>
        </div>
        <div className="dc-controls" data-eu-id="eu_L2_dc_controls" data-eu-mutable="OPEN">
          <SlidingSegmentedControl<Category> euId="eu_L3_dc_filters" className="dc-filter" options={FILTERS}
            value={category} onChange={filter} ariaLabel="Chart Family Filter" reducedMotion={display.still} />
          <div className="dc-actions">
            <div className="dc-clock" data-eu-id="eu_L3_dc_clock" data-eu-mutable="OPEN" role="group" aria-label="Morph timing">
              <button type="button" className="dc-button" id="dc-auto-morph" aria-pressed={auto && !display.still} disabled={display.still}
                onClick={() => setAuto((current) => !current)}><i className="dc-led" aria-hidden="true" />Auto Morph</button>
              <button type="button" className="dc-button" id="dc-slow-toggle" aria-pressed={slow} onClick={() => setSlow((current) => !current)}>
                Slow Mo <code>{speed}</code>
              </button>
            </div>
            <button type="button" id="dc-specs-trigger" className="dc-button" data-eu-id="eu_L3_dc_specs" data-eu-mutable="OPEN"
              aria-haspopup="dialog" aria-controls="dc-specs-dialog" aria-expanded={panel.open && panel.opener.current?.id === 'dc-specs-trigger'}
              onClick={(event) => panel.show(chart, event.currentTarget)}>Specs</button>
          </div>
        </div>
      </header>
      <section className="dc-stage" id="dc-stage" ref={display.stage} tabIndex={-1} aria-label="Hourly visitor charts"
        data-eu-id="eu_L1_dc_stage" data-eu-mutable="OPEN" data-category={category} data-count={scope.length} data-speed={speed}>
        <section className="dc-hero" aria-label="Chart spotlight" data-eu-id="eu_L2_dc_hero_morph" data-eu-mutable="LOCKED"
          data-chart-id={chart.id}>
          <div className="dc-hero-canvas-wrap" onPointerEnter={() => setReadingPlot(true)} onPointerLeave={() => setReadingPlot(false)}
            onFocus={() => setPlotFocused(true)} onBlur={() => setPlotFocused(false)}>
            <HeroPlot chart={chart} still={display.still} slow={slow} />
          </div>
          <div className="dc-hero-meta">
            <div className="dc-hero-caption"><h2>{chart.name}</h2><p>{chart.purpose}</p></div>
            <div className="dc-pager">
              <button type="button" className="dc-step" aria-label="Previous chart" onClick={() => step(-1)}>←</button>
              <div className="dc-counter">
                <ExactGlyphReel euId="eu_L3_dc_counter" label="Chart number" value={chart.id}
                  compact showControls={false} durationMs={CHART_TRANSITION_MS} reducedMotion={display.still} lowGpu={props.lowGpu} />
                <span> / 12</span>
              </div>
              <button type="button" className="dc-step" aria-label="Next chart" onClick={() => step(1)}>→</button>
            </div>
          </div>
          <div className="dc-timeline" role="group" aria-label="Chart timeline"
            style={{ '--dc-cycle-interval': AUTO_INTERVAL_MS + 'ms' } as React.CSSProperties}>
            {CHARTS.map((item) =>
              <button type="button" key={item.id} aria-label={'Show ' + item.name} aria-pressed={chart.id === item.id} disabled={!scope.includes(item)}
                title={item.id + ' · ' + item.name} onClick={() => setChart(item)}>
                <i>{chart.id === item.id &&
                  <span key={category + speed} className="dc-time-fill" data-touring={touring} />}
                </i>
              </button>)}
          </div>
        </section>
        <section className="dc-gallery-band" aria-label="Chart matrix" data-eu-id="eu_L2_dc_matrix_band" data-eu-mutable="LOCKED">
          {scope.map((item) => <article key={item.id} className="dc-card" data-chart-id={item.id} data-family={item.family}
            data-active={chart.id === item.id}>
            <button type="button" className="dc-pick" id={'dc-select-' + item.id} aria-label={'Select ' + item.name}
              aria-pressed={chart.id === item.id} onClick={() => setChart(item)}>
              <span className="dc-card-no">{item.id}</span>
              <span className="dc-mini-wrap"><MiniChart chart={item} /></span>
              <span className="dc-card-caption"><strong>{item.name}</strong><span>{item.shortPurpose}</span></span>
            </button>
            <button type="button" className="dc-inspect" aria-label={'Inspect ' + item.name} aria-haspopup="dialog"
              aria-controls="dc-specs-dialog" onClick={(event) => {
                setChart(item);
                panel.show(item, event.currentTarget);
              }}>↗</button>
          </article>)}
        </section>
      </section>
      <footer className="dc-index" data-eu-id="eu_L1_dc_index" data-eu-mutable="OPEN">
        <div className="dc-index-head">
          <h2>Visualization Families</h2>
          <button type="button" className="dc-button" data-eu-id="eu_L2_dc_export" data-eu-mutable="OPEN" onClick={() => {
            exportRows('data-charts-' + category + '.csv', [['chart_id', 'name', 'family', 'encoding', 'total_visitors', 'peak_hour', 'peak_visitors'],
              ...scope.map((item) => [item.id, item.name, item.family, item.encoding, TOTAL, PEAK.time, PEAK.visitors])]);
            notify(scope.length + ' chart specifications exported');
          }}>Export CSV</button>
        </div>
        <div className="dc-families" data-eu-id="eu_L2_dc_families" data-eu-mutable="OPEN">
          {FAMILY_IDS.map((id) => <button type="button" className="dc-family" key={id} aria-pressed={category === id}
            onClick={() => filter(category === id ? 'all' : id)}>
            <strong>{FAMILIES[id].label}</strong><span>{FAMILIES[id].question}</span>
          </button>)}
        </div>
      </footer>
    </div>
    <dialog id="dc-specs-dialog" ref={panel.dialog} className="dc-dialog" data-eu-id="eu_L1_dc_dialog" data-eu-mutable="OPEN"
      data-state={panel.open ? 'open' : 'closed'} aria-labelledby="dc-dialog-name" onClose={panel.restore} onKeyDown={trapTab}
      onCancel={(event) => { event.preventDefault(); panel.dialog.current?.close(); }}>
      <header className="dc-dialog-head">
        <div><span>CHART {panel.item.id} / 12</span><h2 id="dc-dialog-name">{panel.item.name}</h2></div>
        <button type="button" className="dc-button" id="dc-dialog-close" onClick={() => panel.dialog.current?.close()}>Close</button>
      </header>
      <dl className="dc-dialog-stats">
        <div><dt>Family</dt><dd>{FAMILIES[panel.item.family].label}</dd></div>
        <div><dt>Purpose</dt><dd>{panel.item.encoding}</dd></div>
        <div><dt>Timescale</dt><dd>{speed}</dd></div>
        <div><dt>Dataset</dt><dd>24 hours · {total} total · peak {PEAK.time} ({thousands(PEAK.visitors)})</dd></div>
      </dl>
      <pre tabIndex={0} aria-label="Chart JSON specification"><code>{specText}</code></pre>
      <div className="dc-dialog-actions">
        <button type="button" className="dc-button" onClick={() => download(panel.item.key + '.json', 'application/json', specText)}>Download JSON</button>
        <button type="button" className="dc-button" onClick={() => {
          setSlow((current) => !current);
          panel.dialog.current?.close();
        }}>Toggle Slow Mo</button>
      </div>
    </dialog>
    <div className="dc-toast" role="status" data-eu-id="eu_L1_dc_toast" data-eu-mutable="OPEN">{receipt?.text}</div>
  </main>;
}

export default DataChartsGallery;
