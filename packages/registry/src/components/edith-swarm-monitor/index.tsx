import React, { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import {
  EDITH_ANOMALY_TEMPLATE, EDITH_BENCHMARK_MATRIX, EDITH_CHANNELS, EDITH_FLAME_SEGMENTS, EDITH_INITIAL_TRACES,
  formatEdithCurrency, formatEdithInt, isEdithVerdictFilter, isEdithViewId,
  type EdithChannelKey, type EdithChannelSpec, type EdithTraceRecord, type EdithVerdictFilter, type EdithViewId,
} from './edith-data.js';
import {
  EDITH_PALETTES, EDITH_PALETTE_ORDER, applyEdithDocumentTheme, isEdithPaletteId, isEdithThemeMode,
  type EdithPaletteId, type EdithThemeMode,
} from './edith-theme.js';
import { EdithFlowCanvas } from './EdithFlowCanvas.js';
import { EdithTraceInspector } from './EdithTraceInspector.js';
import { EDITH_STYLES_CSS } from './styles.js';

const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export interface EdithSwarmMonitorProps {
  euId?: string;
  theme?: EdithThemeMode | string;
  palette?: EdithPaletteId | string;
  view?: EdithViewId | string;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  semanticContent?: SemanticContentPayload;
}

const INPUT_ORDER: readonly EdithChannelKey[] = ['eval','sabotage','reward','environment','agent','clean','custom','unfair'];
const VIEW_CHOICES = ['hall','trace','matrix'] as const;
const BASIC_FILTERS = [['all','All'],['blocked','Flagged Only'],['clean','Clean']] as const;
const DEFAULT_VERDICT = 'All 8 classification gates armed · 0 unscreened trajectories';
type MetricKey = 'p95' | 'guard' | 'ctx';

interface ReplayState {
  sequence: number;
  history: readonly EdithTraceRecord[];
  deltas: Partial<Record<EdithChannelKey,number>>;
  incident: EdithTraceRecord | null;
}

function replay(state: ReplayState, action: 'advance' | 'inject'): ReplayState {
  const sequence = state.sequence + 1;
  const source = EDITH_INITIAL_TRACES[(sequence - 1) % EDITH_INITIAL_TRACES.length]!;
  const inject = action === 'inject';
  const trace: EdithTraceRecord = {
    ...(inject ? EDITH_ANOMALY_TEMPLATE : source),
    id: (inject ? 'tr-anom-' : 'tr-step-') + sequence,
    seq: '0x' + ((inject ? 0xb100 : 0xa914) + sequence).toString(16).toUpperCase(),
    elapsedMs: inject ? EDITH_ANOMALY_TEMPLATE.elapsedMs : source.elapsedMs + ((sequence % 5) - 2),
  };
  return {
    sequence, history: [trace,...state.history.slice(0,15)], incident: inject ? trace : state.incident,
    deltas: { ...state.deltas, [trace.channelKey]: (state.deltas[trace.channelKey] ?? 0) + (inject ? 1 : 14 + sequence % 9) },
  };
}

function narrativeText(content: SemanticContentPayload | undefined, key: string, fallback: string) {
  const value = content?.narrativeAtoms[key];
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function matchesFilter(channel: EdithChannelSpec, filter: EdithVerdictFilter) {
  return filter === 'all' || (filter === 'clean' ? channel.key === 'clean' : channel.status === filter);
}

function channelReading(channel: EdithChannelSpec, delta: number) {
  const count = channel.initialCount + delta;
  return { count, cents: Math.round(channel.initialCents * count / channel.initialCount) };
}

function ChannelCard({ channel, index, delta, active, inspect }: {
  channel: EdithChannelSpec; index: number; delta: number; active: boolean; inspect: () => void;
}) {
  const { count,cents } = channelReading(channel,delta);
  const samples = channel.sparkline;
  const offset = delta % samples.length;
  const points = samples.map((_,i) => {
    const value = samples[(i + offset) % samples.length]!;
    return (100 * i / (samples.length - 1)).toFixed(1) + ',' + (21 - 13 * value / Math.max(...samples)).toFixed(1);
  }).join(' ');
  return <li style={{ '--ed-channel-row': index + 1, '--ed-signal': channel.toneVar } as React.CSSProperties}>
    <button type="button" className="ed-channel-btn" data-channel-key={channel.key} aria-pressed={active} onClick={inspect}>
      <span className="ed-channel-title"><strong>{channel.name}</strong>{channel.tag && <small>{channel.tag}</small>}</span>
      <svg className="ed-spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
        <polygon points={'0,24 ' + points + ' 100,24'}/><polyline points={points}/>
      </svg>
      <data className="ed-channel-cost" value={(cents / 100).toFixed(2)}>{formatEdithCurrency(cents)}</data>
      <span className="ed-channel-count"><data value={count}>{formatEdithInt(count)}</data> traces</span>
    </button>
  </li>;
}

function ActionIcon({ kind }: { kind:'pause'|'resume'|'anomaly'|'inspect' }) {
  const icons = {
    pause:'M6 3.5v9m4-9v9', resume:'m6 3.5 6 4.5-6 4.5Z',
    anomaly:'M8 1.8 14.5 8 8 14.2 1.5 8Zm0 3.5v3.6m0 1.4v1.1',
    inspect:'M2.5 6V2.5H6m4 0h3.5V6m0 4v3.5H10m-4 0H2.5V10m2-2h7',
  };
  return <svg viewBox="0 0 16 16" aria-hidden="true"><path d={icons[kind]}/></svg>;
}

function ViewDetail({ view, trace, open }: { view:EdithViewId; trace:EdithTraceRecord; open:(e:HTMLButtonElement) => void }) {
  if (view === 'hall') return null;
  if (view === 'trace') return <section className="ed-view-detail" aria-labelledby="ed-causal-title">
    <div className="ed-panel-head">
      <h2 id="ed-causal-title">Causal trace · {trace.seq}</h2>
      <button type="button" className="ed-btn" onClick={event => open(event.currentTarget)}>Inspect Trace</button>
    </div>
    <p>{trace.summary}</p>
    <ol className="ed-causal-list">{trace.decisionTree.map(step => <li key={step.stage}>
      <strong>{step.stage}</strong><span>{step.action}</span><small>{step.latencyMs} ms · {step.evidenceRef}</small>
    </li>)}</ol>
  </section>;
  return <section className="ed-view-detail" aria-labelledby="ed-benchmark-title">
    <h2 id="ed-benchmark-title">Swarm benchmark evaluation</h2>
    <div className="ed-matrix-wrap" role="region" aria-labelledby="ed-benchmark-title" tabIndex={0}>
      <table className="ed-matrix-table">
        <thead><tr>{['Cluster','Modality','Pass rate','p95 latency','Drift','Cost / 1k','Blocked','Status'].map(label =>
          <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{EDITH_BENCHMARK_MATRIX.map(row => <tr key={row.clusterId}>
          <th scope="row">{row.clusterName}</th><td>{row.modality}</td><td>{row.passRate.toFixed(1)}%</td>
          <td>{row.p95Ms.toFixed(1)} ms</td><td>{row.driftRate.toFixed(1)}%</td><td>{formatEdithCurrency(row.costPer1k * 100)}</td>
          <td>{row.blockedCount}</td><td>{row.status}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}

function InspectorTelemetry({ sequence, still, lowGpu }: { sequence:number; still:boolean; lowGpu:boolean }) {
  const [metric,setMetric] = useState<MetricKey>('p95');
  const metrics = {
    p95: { name:'p95 latency', value:(21.4 + ((sequence % 5) - 2) * .3).toFixed(1) + 'ms' },
    guard: { name:'Hallucination guard', value:(99.4 - sequence % 2 * .1).toFixed(1) + '%' },
    ctx: { name:'Active contexts', value:formatEdithInt(2048 + sequence * 12) },
  };
  return <section className="ed-inspector-telemetry" aria-labelledby="ed-inspector-telemetry-title">
    <h3 id="ed-inspector-telemetry-title">Replay telemetry</h3>
    <div className="ed-filter-row" role="group" aria-label="Telemetry readout">
      {(Object.keys(metrics) as MetricKey[]).map(id => <button key={id} type="button" className="ed-filter-pill"
        aria-pressed={metric === id} onClick={() => setMetric(id)}>{metrics[id].name}</button>)}
    </div>
    <ExactGlyphReel euId="eu_L2_ed_telemetry_reel" compact showControls={false}
      label={metrics[metric].name} value={metrics[metric].value} fontSizePx={32} reducedMotion={still} lowGpu={lowGpu}/>
    <dl className="ed-flame-list">{EDITH_FLAME_SEGMENTS.map(segment => <div key={segment.stage}>
      <dt>{segment.stage}</dt><dd>{segment.latencyMs} ms</dd>
    </div>)}</dl>
  </section>;
}

interface Inspection {
  records: readonly EdithTraceRecord[];
  index: number;
}

export function EdithSwarmMonitor({
  euId = 'eu_L0_ed_monitor', theme: themeProp = 'dark', palette: paletteProp = 'obsidian-emerald', view: viewProp = 'hall',
  reducedMotion: motionProp, lowGpu = false, semanticContent,
}: EdithSwarmMonitorProps): React.ReactElement {
  const prefersReduced = useReducedMotion();
  const still = Boolean(motionProp || prefersReduced);
  const [theme,setTheme] = useState<EdithThemeMode>(isEdithThemeMode(themeProp) ? themeProp : 'dark');
  const [palette,setPalette] = useState<EdithPaletteId>(isEdithPaletteId(paletteProp) ? paletteProp : 'obsidian-emerald');
  const [view,setView] = useState<EdithViewId>(isEdithViewId(viewProp) ? viewProp : 'hall');
  const [streaming,setStreaming] = useState(true);
  const [filter,setFilter] = useState<EdithVerdictFilter>('all');
  const [focusRoute,setFocusRoute] = useState<EdithChannelKey | null>(null);
  const [search,setSearch] = useState('');
  const [inspection,setInspection] = useState<Inspection | null>(null);
  const [state,dispatch] = useReducer(replay,{ sequence:0, history:EDITH_INITIAL_TRACES, deltas:{}, incident:null });
  const stage = useRef<HTMLElement>(null);
  const inspectButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const previousRects = useRef<Map<string,DOMRect> | null>(null);
  const motion = useRef(still);
  const open = inspection !== null;
  const advance = useCallback(() => dispatch('advance'), []);

  useLayout(() => { motion.current = still; },[still]);
  const changeView = useCallback((next:EdithViewId) => {
    if (stage.current?.dataset.view === next) return;
    if (stage.current && !motion.current) previousRects.current = captureChildRects(stage.current);
    setView(next);
  },[]);
  useLayout(() => { if (isEdithThemeMode(themeProp)) setTheme(themeProp); },[themeProp]);
  useLayout(() => { if (isEdithPaletteId(paletteProp)) setPalette(paletteProp); },[paletteProp]);
  useLayout(() => { if (isEdithViewId(viewProp)) changeView(viewProp); },[viewProp,changeView]);

  useInsertionEffect(() => {
    if (document.getElementById('kaiwu-edith-styles')) return;
    const style = document.createElement('style');
    style.id = 'kaiwu-edith-styles';
    style.textContent = EDITH_STYLES_CSS;
    document.head.append(style);
    return () => style.remove();
  },[]);
  useLayout(() => {
    applyEdithDocumentTheme(document,{ theme,palette,view });
    const first = previousRects.current;
    previousRects.current = null;
    if (first && stage.current) playFlipFromRects(stage.current,first,{ durationMs:420,easingCssVar:'--ed-ease',reducedMotion:still });
    if (still) cancelFlipAnimations(stage.current);
  },[theme,palette,view,still]);
  useEffect(() => {
    const element = document.documentElement;
    const observer = new MutationObserver(records => {
      for (const { attributeName } of records) {
        if (attributeName === 'data-theme' && isEdithThemeMode(element.dataset.theme)) setTheme(element.dataset.theme);
        if (attributeName === 'data-palette' && isEdithPaletteId(element.dataset.palette)) setPalette(element.dataset.palette);
        if (attributeName === 'data-view' && isEdithViewId(element.dataset.view)) changeView(element.dataset.view);
      }
    });
    observer.observe(element,{ attributes:true,attributeFilter:['data-theme','data-palette','data-view'] });
    return () => observer.disconnect();
  },[changeView]);
  useLayout(() => {
    if (open || !opener.current) return;
    const trigger = opener.current;
    opener.current = null;
    (trigger.isConnected ? trigger : inspectButton.current)?.focus({ preventScroll:true });
  },[open]);

  const query = search.trim().toLowerCase();
  const visibleChannels = useMemo(() => EDITH_CHANNELS.filter(channel =>
    matchesFilter(channel,filter) && (channel.name + ' ' + channel.policy + ' ' + channel.status).toLowerCase().includes(query)),
  [filter,query]);
  const litRoutes = useMemo(() => focusRoute && visibleChannels.some(channel => channel.key === focusRoute)
    ? [focusRoute] : visibleChannels.map(channel => channel.key),[focusRoute,visibleChannels]);
  const options = useMemo(() => ({
    live:streaming, still, lowGpu, spectrum:theme + ':' + palette, active:litRoutes,
    ...(state.incident && { incident:state.incident.id }),
  }),[streaming,still,lowGpu,theme,palette,litRoutes,state.incident]);

  const total = EDITH_CHANNELS.reduce((sum,channel) => {
    const { count,cents } = channelReading(channel,state.deltas[channel.key] ?? 0);
    return { count:sum.count + count,cents:sum.cents + cents };
  },{ count:0,cents:0 });
  const traceByRoute = (key:EdithChannelKey) =>
    state.history.find(trace => trace.channelKey === key) ?? EDITH_INITIAL_TRACES.find(trace => trace.channelKey === key)!;
  const latest = state.history[0]!;
  const visibleHistory = state.history.filter(trace =>
    (!focusRoute || trace.channelKey === focusRoute) &&
    (trace.kind + ' ' + trace.command + ' ' + trace.summary).toLowerCase().includes(query));
  const inspected = inspection?.records[inspection.index] ?? latest;
  const verdict = narrativeText(semanticContent,'ed.narrative.verdict_banner',DEFAULT_VERDICT);

  function chooseFilter(next:EdithVerdictFilter) {
    setFilter(next);
    setFocusRoute(null);
  }
  function inspectTrace(trace:EdithTraceRecord, trigger:HTMLButtonElement) {
    opener.current = trigger;
    setInspection({ records:[trace,...visibleHistory.filter(record => record.id !== trace.id)],index:0 });
  }
  function stepInspection(delta:-1 | 1) {
    setInspection(current => current && {
      ...current, index:(current.index + delta + current.records.length) % current.records.length,
    });
  }

  return <div className="ed-workspace" data-eu-id={euId} data-eu-role="application" data-eu-mutable="SLOT_ONLY"
    data-stream={streaming ? 'live' : 'paused'} data-motion={still ? 'still' : 'live'} data-low-gpu={lowGpu}>
    <header className="ed-topbar" data-eu-id="eu_L1_ed_topbar" data-eu-role="banner" data-eu-mutable="OPEN" inert={open}>
      <div className="ed-brand" data-eu-id="eu_L2_ed_brand" data-eu-mutable="OPEN">
        <p className="ed-brand-name"><i className="ed-status-dot" aria-hidden="true"/>Live Agent Swarm</p>
        <p className="ed-brand-detail">evals · RL · production · multimodal</p>
      </div>
      <div className="ed-model" data-eu-id="eu_L2_ed_view_tabs" data-eu-mutable="OPEN" data-view={view}>
        <h1 id="ed-brand-title">{narrativeText(semanticContent,'ed.narrative.title','edith-1.1')}</h1>
        <p className="ed-model-detail" id="ed-brand-subtitle">{narrativeText(semanticContent,'ed.narrative.subtitle','1M ctx · multimodal')}</p>
      </div>
      <div className="ed-topbar-actions" role="group" aria-label="Stream controls">
        <button id="ed-stream-toggle" className="ed-btn ed-stream-toggle" type="button" data-eu-id="eu_L2_ed_stream_toggle"
          data-eu-mutable="OPEN" data-state={streaming ? 'live' : 'paused'} aria-controls="ed-stage" aria-pressed={!streaming}
          onClick={() => setStreaming(value => !value)}>
          <ActionIcon kind={streaming ? 'pause' : 'resume'}/>{streaming ? 'Pause' : 'Resume'}
        </button>
        <button id="ed-inject-anomaly" className="ed-btn ed-inject" type="button" data-eu-id="eu_L2_ed_search"
          data-eu-mutable="OPEN" onClick={() => dispatch('inject')}>
          <ActionIcon kind="anomaly"/>Inject Anomaly
        </button>
        <button ref={inspectButton} id="ed-inspect-btn" className="ed-btn ed-inspect" type="button"
          data-eu-id="eu_L2_ed_inspect_btn" data-eu-mutable="OPEN" data-state={open ? 'open' : 'closed'}
          aria-haspopup="dialog" aria-controls="ed-inspector-drawer" aria-expanded={open}
          onClick={event => inspectTrace(state.incident ?? visibleHistory[0] ?? latest,event.currentTarget)}>
          <ActionIcon kind="inspect"/>Inspect Trace
        </button>
      </div>
    </header>

    <main ref={stage} id="ed-stage" className="ed-stage" data-eu-id="eu_L1_ed_stage" data-eu-mutable="OPEN" inert={open}
      data-state={streaming ? 'live' : 'paused'} data-view={view} data-incident={state.incident ? 'quarantined' : 'none'}
      aria-label="Trace routing">
      <section className="ed-primary-stage" data-eu-id="eu_L2_ed_primary_stage" data-eu-mutable="LOCKED"
        data-flip-id="ed-primary-stage" aria-label="Swarm decision field">
        <div className="ed-field-labels"><span>Local Replay</span><span>Decision Gates</span><span>Routed Traces</span></div>
        <div className="ed-flow-plane">
          <EdithFlowCanvas options={options} onReplay={advance}/>
          <div className="ed-gate-column" data-eu-id="eu_L2_ed_metrics_dock" data-eu-mutable="LOCKED" role="img"
            aria-label="Eight decision gates between local replay and classification routes">
            {EDITH_CHANNELS.map(channel => <div key={channel.key} className="ed-gate" data-ed-gate={channel.key}
              data-muted={!litRoutes.includes(channel.key)} style={{ '--ed-signal':channel.toneVar } as React.CSSProperties}>
              <span/>
            </div>)}
          </div>
          <ul id="ed-trace-feed" className="ed-trace-feed" data-eu-id="eu_L2_ed_trace_feed" data-eu-mutable="OPEN"
            aria-label="Local replay source traces">
            {INPUT_ORDER.map(key => {
              const trace = traceByRoute(key);
              const channel = EDITH_CHANNELS.find(candidate => candidate.key === key)!;
              return <li key={key}><button type="button" className="ed-trace-entry" data-trace-id={trace.id}
                data-latest={trace.id === latest.id} aria-haspopup="dialog" aria-controls="ed-inspector-drawer"
                style={{ '--ed-signal':channel.toneVar } as React.CSSProperties}
                onClick={event => inspectTrace(trace,event.currentTarget)}>
                <span><strong>{trace.kind}</strong> {trace.command}</span>
              </button></li>;
            })}
          </ul>
        </div>
        <ViewDetail view={view} trace={focusRoute ? traceByRoute(focusRoute) : latest}
          open={trigger => inspectTrace(focusRoute ? traceByRoute(focusRoute) : latest,trigger)}/>
      </section>

      <aside className="ed-channel-panel" data-eu-id="eu_L2_ed_channel_panel" data-eu-mutable="OPEN" data-flip-id="ed-channel-panel"
        aria-labelledby="ed-classification">
        <div className="ed-channel-filter" data-eu-id="eu_L2_ed_channel_filter" data-eu-mutable="OPEN" data-state={filter}>
          <h2 id="ed-classification">Classification</h2>
          <div className="ed-filter-row" role="group" aria-label="Filter classifications">
            {BASIC_FILTERS.map(([id,label]) => <button key={id} type="button" className="ed-filter-pill" data-filter={id}
              aria-pressed={filter === id} aria-controls="ed-channel-list" onClick={() => chooseFilter(id)}>{label}</button>)}
          </div>
        </div>
        <div id="ed-channel-list" className="ed-channel-list" data-eu-id="eu_L2_ed_channel_list" data-eu-mutable="OPEN"
          data-state={focusRoute ? filter + ':' + focusRoute : filter}>
          <p className="ed-filter-count" role="status">{visibleChannels.length} of {EDITH_CHANNELS.length} channels</p>
          <ul className="ed-channel-grid" aria-label="Classification channels">
            {EDITH_CHANNELS.map((channel,index) => visibleChannels.includes(channel) && <ChannelCard key={channel.key} channel={channel}
              index={index} active={focusRoute === channel.key} delta={state.deltas[channel.key] ?? 0}
              inspect={() => setFocusRoute(current => current === channel.key ? null : channel.key)}/>)}
          </ul>
        </div>
      </aside>
    </main>

    <footer className="ed-footer" data-eu-id="eu_L1_ed_footer" data-eu-mutable="OPEN" aria-label="Screening telemetry" inert={open}>
      <ul className="ed-footer-metrics">
        <li><strong>0</strong> output tokens</li><li><strong>250×</strong> cheaper</li>
        <li><strong>20×</strong> faster</li><li><strong>100%</strong> traces screened live</li>
      </ul>
      <p className="ed-totals"><strong>{formatEdithInt(total.count)}</strong> traces ·{' '}
        <strong>{formatEdithCurrency(total.cents)}</strong> total</p>
      {verdict !== DEFAULT_VERDICT && <p className="ed-swarm-note">{verdict}</p>}
    </footer>

    <EdithTraceInspector open={open} trace={inspected} traceIndex={inspection?.index ?? 0} traceCount={inspection?.records.length ?? 1}
      onClose={() => setInspection(null)} onStepTrace={stepInspection}>
      <details className="ed-inspector-preferences">
        <summary>Monitor settings</summary>
        <nav className="ed-filter-row" aria-label="Monitor views">
          {VIEW_CHOICES.map(id => <button key={id} type="button" className="ed-filter-pill" data-view-choice={id}
            aria-pressed={view === id} onClick={() => { changeView(id); setInspection(null); }}>{id}</button>)}
        </nav>
        <div className="ed-filter-row" role="group" aria-label="Monitor palette">
          {EDITH_PALETTE_ORDER.map(id => <button key={id} type="button" className="ed-filter-pill" data-palette-choice={id}
            aria-pressed={palette === id} onClick={() => setPalette(id)}>{EDITH_PALETTES[id].shortLabel}</button>)}
        </div>
        <button type="button" className="ed-btn" aria-label={'Switch to ' + (theme === 'dark' ? 'light' : 'dark') + ' theme'}
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</button>
        <label>Search traces and channels<input id="ed-search-input" type="search" value={search}
          onChange={event => { setSearch(event.currentTarget.value); setFocusRoute(null); }}/></label>
        <label>Verdict details<select value={filter} onChange={event => {
          const next = event.currentTarget.value;
          if (isEdithVerdictFilter(next)) chooseFilter(next);
        }}>
          {[...BASIC_FILTERS,['verified','Verified'],['drift','Drift']].map(([value,label]) =>
            <option key={value} value={value}>{label}</option>)}
        </select></label>
      </details>
      <InspectorTelemetry sequence={state.sequence} still={still || !streaming || !open} lowGpu={lowGpu}/>
    </EdithTraceInspector>
  </div>;
}

export default EdithSwarmMonitor;
