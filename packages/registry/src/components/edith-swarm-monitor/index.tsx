import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import {
  cancelFlipAnimations,
  captureChildRects,
  playFlipFromRects,
} from '@kaiwu/layout-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import {
  EDITH_ANOMALY_TEMPLATE,
  EDITH_BENCHMARK_MATRIX,
  EDITH_CHANNELS,
  EDITH_FLAME_SEGMENTS,
  EDITH_INITIAL_TRACES,
  formatEdithCurrency,
  formatEdithInt,
  isEdithVerdictFilter,
  isEdithViewId,
  type EdithChannelKey,
  type EdithTraceRecord,
  type EdithVerdictFilter,
  type EdithViewId,
} from './edith-data.js';
import {
  EDITH_PALETTES,
  EDITH_PALETTE_ORDER,
  applyEdithDocumentTheme,
  isEdithPaletteId,
  isEdithThemeMode,
  type EdithPaletteId,
  type EdithThemeMode,
} from './edith-theme.js';
import { EdithTraceInspector } from './EdithTraceInspector.js';
import { EDITH_STYLES_CSS } from './styles.js';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface EdithSwarmMonitorProps {
  euId?: string;
  theme?: EdithThemeMode | string;
  palette?: EdithPaletteId | string;
  view?: EdithViewId | string;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  semanticContent?: SemanticContentPayload;
}

type TelemetryMetricKey = 'p95' | 'guard' | 'ctx';

function readNarrativeString(
  semanticContent: SemanticContentPayload | undefined,
  key: string,
  fallback: string,
): string {
  const raw = semanticContent?.narrativeAtoms?.[key];
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : fallback;
}

function buildSparklinePoints(values: readonly number[]): string {
  const max = Math.max(...values, 1);
  return values
    .map((val, idx) => {
      const x = ((idx / Math.max(1, values.length - 1)) * 58).toFixed(1);
      const y = (15 - (val / max) * 13).toFixed(1);
      return `${x},${y}`;
    })
    .join(' ');
}

export function EdithSwarmMonitor({
  euId = 'eu_L0_ed_monitor',
  theme: themeProp = 'dark',
  palette: paletteProp = 'obsidian-emerald',
  view: viewProp = 'hall',
  reducedMotion: reducedMotionProp,
  lowGpu = false,
  semanticContent,
}: EdithSwarmMonitorProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);

  const initialTheme: EdithThemeMode = isEdithThemeMode(themeProp) ? themeProp : 'dark';
  const initialPalette: EdithPaletteId = isEdithPaletteId(paletteProp)
    ? paletteProp
    : 'obsidian-emerald';
  const initialView: EdithViewId = isEdithViewId(viewProp) ? viewProp : 'hall';

  const [theme, setTheme] = useState<EdithThemeMode>(initialTheme);
  const [palette, setPalette] = useState<EdithPaletteId>(initialPalette);
  const [view, setView] = useState<EdithViewId>(initialView);
  const [streaming, setStreaming] = useState<boolean>(true);
  const [filter, setFilter] = useState<EdithVerdictFilter>('all');
  const [selectedChannel, setSelectedChannel] = useState<EdithChannelKey | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [traces, setTraces] = useState<readonly EdithTraceRecord[]>(EDITH_INITIAL_TRACES);
  const [selectedTraceId, setSelectedTraceId] = useState<string>(EDITH_INITIAL_TRACES[0]!.id);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(false);
  const [telemetryMetric, setTelemetryMetric] = useState<TelemetryMetricKey>('p95');
  const [stepCounter, setStepCounter] = useState<number>(0);
  const [channelDeltas, setChannelDeltas] = useState<Record<EdithChannelKey, number>>({
    clean: 0,
    agent: 0,
    eval: 0,
    reward: 0,
    sabotage: 0,
    unfair: 0,
    environment: 0,
    custom: 0,
  });

  const stageRef = useRef<HTMLElement | null>(null);
  const inspectBtnRef = useRef<HTMLButtonElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const pendingFlipRectsRef = useRef<Map<string, DOMRect> | null>(null);

  const prevThemePropRef = useRef(themeProp);
  const prevPalettePropRef = useRef(paletteProp);
  const prevViewPropRef = useRef(viewProp);
  const prevAppliedRef = useRef<{
    theme?: EdithThemeMode;
    palette?: EdithPaletteId;
    view?: EdithViewId;
  }>({});

  useEffect(() => {
    if (themeProp !== prevThemePropRef.current) {
      prevThemePropRef.current = themeProp;
      if (isEdithThemeMode(themeProp)) setTheme(themeProp);
    }
  }, [themeProp]);

  useEffect(() => {
    if (paletteProp !== prevPalettePropRef.current) {
      prevPalettePropRef.current = paletteProp;
      if (isEdithPaletteId(paletteProp)) setPalette(paletteProp);
    }
  }, [paletteProp]);

  useEffect(() => {
    if (viewProp !== prevViewPropRef.current) {
      prevViewPropRef.current = viewProp;
      if (isEdithViewId(viewProp)) {
        if (stageRef.current && !reducedMotion) {
          pendingFlipRectsRef.current = captureChildRects(stageRef.current);
        }
        setView(viewProp);
      }
    }
  }, [viewProp, reducedMotion]);

  // Fallback style injection only when mounted standalone without compiler stylesheet.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (
      document.getElementById('kaiwu-edith-styles') ||
      document.querySelector('style[data-edith-styles]')
    ) {
      return;
    }
    const resolvedBg = getComputedStyle(document.documentElement).getPropertyValue('--ed-bg').trim();
    if (resolvedBg) return;
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-edith-styles', 'runtime');
    styleEl.textContent = EDITH_STYLES_CSS;
    document.head.append(styleEl);
  }, []);

  useIsomorphicLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    const prev = prevAppliedRef.current;
    const patch: { theme?: EdithThemeMode; palette?: EdithPaletteId; view?: EdithViewId } = {};
    if (prev.theme !== theme) {
      patch.theme = theme;
      prev.theme = theme;
    }
    if (prev.palette !== palette) {
      patch.palette = palette;
      prev.palette = palette;
    }
    if (prev.view !== view) {
      patch.view = view;
      prev.view = view;
    }
    if (patch.theme || patch.palette || patch.view) {
      applyEdithDocumentTheme(document, patch);
    }

    const stageEl = stageRef.current;
    const firstRects = pendingFlipRectsRef.current;
    if (stageEl && firstRects) {
      pendingFlipRectsRef.current = null;
      playFlipFromRects(stageEl, firstRects, {
        durationMs: 420,
        easingCssVar: '--ed-ease',
        reducedMotion,
      });
    }
  }, [theme, palette, view, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) cancelFlipAnimations(stageRef.current);
    return () => cancelFlipAnimations(stageRef.current);
  }, [reducedMotion]);

  const advanceSingleStep = useCallback(() => {
    setStepCounter((prev) => {
      const nextStep = prev + 1;
      const source = EDITH_INITIAL_TRACES[nextStep % EDITH_INITIAL_TRACES.length]!;
      const seqHex = (0xa915 + nextStep).toString(16).toUpperCase();
      const stepped: EdithTraceRecord = {
        ...source,
        id: `tr-step-${nextStep}`,
        seq: `0x${seqHex}`,
        elapsedMs: Math.max(12, source.elapsedMs + ((nextStep % 5) - 2)),
      };
      setTraces((curr) => [stepped, ...curr.slice(0, 7)]);
      setSelectedTraceId(stepped.id);
      setChannelDeltas((curr) => ({
        ...curr,
        [source.channelKey]: (curr[source.channelKey] ?? 0) + 14 + (nextStep % 9),
      }));
      return nextStep;
    });
  }, []);

  useEffect(() => {
    if (!streaming || reducedMotion || typeof window === 'undefined') return;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      advanceSingleStep();
    }, 3600);
    return () => window.clearInterval(timer);
  }, [streaming, reducedMotion, advanceSingleStep]);

  const handleInjectAnomaly = useCallback(() => {
    setStepCounter((prev) => {
      const nextStep = prev + 1;
      const seqHex = (0xb100 + nextStep).toString(16).toUpperCase();
      const injected: EdithTraceRecord = {
        ...EDITH_ANOMALY_TEMPLATE,
        id: `tr-anom-${nextStep}`,
        seq: `0x${seqHex}`,
      };
      setTraces((curr) => [injected, ...curr.slice(0, 7)]);
      setSelectedTraceId(injected.id);
      setChannelDeltas((curr) => ({
        ...curr,
        sabotage: (curr.sabotage ?? 0) + 1,
      }));
      return nextStep;
    });
  }, []);

  const switchView = useCallback(
    (nextView: EdithViewId) => {
      if (nextView === view) return;
      if (stageRef.current && !reducedMotion) {
        pendingFlipRectsRef.current = captureChildRects(stageRef.current);
      }
      setView(nextView);
    },
    [view, reducedMotion],
  );

  const openInspector = useCallback((traceId: string, trigger?: HTMLElement | null) => {
    returnFocusRef.current = trigger ?? inspectBtnRef.current;
    setSelectedTraceId(traceId);
    setInspectorOpen(true);
  }, []);

  const closeInspector = useCallback(() => {
    setInspectorOpen(false);
    const target = returnFocusRef.current ?? inspectBtnRef.current;
    if (target) {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => target.focus({ preventScroll: true }));
      } else {
        target.focus({ preventScroll: true });
      }
    }
  }, []);

  const query = searchQuery.trim().toLowerCase();

  const visibleChannels = useMemo(
    () =>
      EDITH_CHANNELS.filter((channel) => {
        if (filter !== 'all' && channel.status !== filter) return false;
        if (!query) return true;
        return `${channel.name} ${channel.policy} ${channel.status}`.toLowerCase().includes(query);
      }),
    [filter, query],
  );

  const visibleTraces = useMemo(
    () =>
      traces.filter((item) => {
        if (filter !== 'all' && item.status !== filter) return false;
        if (selectedChannel && item.channelKey !== selectedChannel) return false;
        if (!query) return true;
        return `${item.seq} ${item.kind} ${item.command} ${item.summary} ${item.policy}`
          .toLowerCase()
          .includes(query);
      }),
    [traces, filter, selectedChannel, query],
  );

  const activeTrace = useMemo(
    () => traces.find((item) => item.id === selectedTraceId) ?? visibleTraces[0] ?? traces[0]!,
    [traces, visibleTraces, selectedTraceId],
  );

  const activeTraceIndex = Math.max(
    0,
    traces.findIndex((item) => item.id === activeTrace.id),
  );

  const totals = useMemo(() => {
    let count = 0;
    let cents = 0;
    let blocked = 0;
    for (const ch of EDITH_CHANNELS) {
      const delta = channelDeltas[ch.key] ?? 0;
      const chCount = ch.initialCount + delta;
      count += chCount;
      cents += Math.round((ch.initialCents / ch.initialCount) * chCount);
      if (ch.status === 'blocked') blocked += chCount;
    }
    const p95 = (21.4 + ((stepCounter % 5) - 2) * 0.3).toFixed(1);
    const guardPct = (99.4 - (stepCounter % 2) * 0.1).toFixed(1);
    const activeCtx = 2048 + stepCounter * 12;
    return { count, cents, blocked, p95, guardPct, activeCtx };
  }, [channelDeltas, stepCounter]);

  const reelConfig = useMemo(() => {
    if (telemetryMetric === 'guard') {
      return { label: 'HALLUCINATION GUARD RATE', value: `${totals.guardPct}%` };
    }
    if (telemetryMetric === 'ctx') {
      return { label: 'ACTIVE SWARM CONTEXTS', value: formatEdithInt(totals.activeCtx) };
    }
    return { label: 'P95 GATE LATENCY (MS)', value: `${totals.p95}ms` };
  }, [telemetryMetric, totals]);

  const brandTitle = readNarrativeString(semanticContent, 'ed.narrative.title', 'Edith-1.1');
  const brandSubtitle = readNarrativeString(
    semanticContent,
    'ed.narrative.subtitle',
    'Live Agent Swarm · 1M ctx · multimodal',
  );
  const verdictBanner = readNarrativeString(
    semanticContent,
    'ed.narrative.verdict_banner',
    'All 8 classification gates armed · 0 unscreened trajectories',
  );

  const channelListState = selectedChannel ? `${filter}:${selectedChannel}` : filter;

  return (
    <div className="ed-shell">
      <div
        className="ed-workspace"
        data-eu-id={euId}
        data-eu-role="application"
        data-eu-mutable="SLOT_ONLY"
        data-stream={streaming ? 'live' : 'paused'}
        data-low-gpu={String(Boolean(lowGpu))}
      >
        <header
          className="ed-topbar"
          data-eu-id="eu_L1_ed_topbar"
          data-eu-role="banner"
          data-eu-mutable="OPEN"
        >
          <div className="ed-brand" data-eu-id="eu_L2_ed_brand" data-eu-mutable="OPEN">
            <span className="ed-status-dot" aria-hidden="true" />
            <div style={{ minWidth: 0 }}>
              <div className="ed-brand-title-row">
                <h1 id="ed-brand-title">{brandTitle}</h1>
                <span className="ed-model-pill">v3.6 SWARM</span>
              </div>
              <span className="ed-brand-sub" id="ed-brand-subtitle">
                {brandSubtitle}
              </span>
            </div>
          </div>

          <nav
            className="ed-segmented"
            aria-label="Monitor views"
            data-eu-id="eu_L2_ed_view_tabs"
            data-eu-mutable="OPEN"
          >
            {(
              [
                { id: 'hall', label: 'Hall' },
                { id: 'trace', label: 'Trace' },
                { id: 'matrix', label: 'Matrix' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                data-view-choice={tab.id}
                aria-current={view === tab.id ? 'page' : undefined}
                aria-pressed={view === tab.id}
                onClick={() => switchView(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="ed-topbar-actions">
            <label
              className="ed-search"
              data-eu-id="eu_L2_ed_search"
              data-eu-mutable="OPEN"
              data-state={query ? 'filtered' : 'all'}
            >
              <input
                id="ed-search-input"
                type="search"
                aria-label="Filter channels and traces"
                placeholder="Search traces..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
            </label>

            <button
              id="ed-stream-toggle"
              type="button"
              className="ed-btn"
              data-eu-id="eu_L2_ed_stream_toggle"
              data-eu-mutable="OPEN"
              data-state={streaming ? 'live' : 'paused'}
              aria-pressed={!streaming}
              onClick={() => setStreaming((prev) => !prev)}
            >
              {streaming ? 'Live' : 'Paused'}
            </button>

            <button
              id="ed-step-btn"
              type="button"
              className="ed-btn"
              onClick={advanceSingleStep}
            >
              Step +1
            </button>

            <button
              type="button"
              className="ed-btn"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              aria-pressed={theme === 'light'}
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            >
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>

            <button
              ref={inspectBtnRef}
              id="ed-inspect-btn"
              type="button"
              className="ed-btn is-primary"
              data-eu-id="eu_L2_ed_inspect_btn"
              data-eu-mutable="OPEN"
              data-state={inspectorOpen ? 'open' : 'closed'}
              aria-haspopup="dialog"
              aria-controls="ed-inspector-drawer"
              aria-expanded={inspectorOpen}
              onClick={(event) => openInspector(activeTrace.id, event.currentTarget)}
            >
              Inspect Trace
            </button>
          </div>
        </header>

        <div className="ed-subbar" aria-label="Swarm verdict status and optical palette controls">
          <div className="ed-verdict-banner">
            <span className="ed-verdict-tag">
              {streaming ? 'STREAM ACTIVE' : 'STREAM PAUSED'}
            </span>
            <span id="ed-verdict-banner">{verdictBanner}</span>
          </div>

          <div className="ed-subbar-tools">
            <div className="ed-palette-group" role="group" aria-label="Optical instrument palette">
              {EDITH_PALETTE_ORDER.map((id) => {
                const meta = EDITH_PALETTES[id];
                const active = palette === id;
                return (
                  <button
                    key={id}
                    type="button"
                    className="ed-palette-btn"
                    data-palette-choice={id}
                    aria-pressed={active}
                    onClick={() => setPalette(id)}
                  >
                    <span
                      className="ed-palette-dot"
                      style={{ backgroundColor: theme === 'dark' ? meta.darkAccent : meta.lightAccent }}
                      aria-hidden="true"
                    />
                    {meta.shortLabel}
                  </button>
                );
              })}
            </div>

            <button
              id="ed-inject-anomaly"
              type="button"
              className="ed-btn is-compact is-alert"
              onClick={handleInjectAnomaly}
            >
              Inject Anomaly
            </button>
          </div>
        </div>

        <main
          ref={stageRef}
          id="ed-stage"
          className="ed-stage"
          data-eu-id="eu_L1_ed_stage"
          data-eu-mutable="OPEN"
          data-state={streaming ? 'live' : 'paused'}
          data-view={view}
        >
          <aside
            className="ed-panel ed-channel-panel"
            data-eu-id="eu_L2_ed_channel_panel"
            data-flip-id="ed-channel-panel"
            data-eu-mutable="OPEN"
            aria-label="Swarm channels and verdict filters"
          >
            <div className="ed-panel-head">
              <h2>Classification Gates</h2>
              <span className="ed-mono-meta" id="ed-channel-count">
                {visibleChannels.length} / {EDITH_CHANNELS.length}
              </span>
            </div>

            <div
              className="ed-filter-row"
              role="group"
              aria-label="Verdict status filter"
              data-eu-id="eu_L2_ed_channel_filter"
              data-eu-mutable="OPEN"
              data-state={filter}
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'verified', label: 'Verified' },
                  { id: 'drift', label: 'Drift' },
                  { id: 'blocked', label: 'Blocked' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="ed-filter-pill"
                  data-filter={opt.id}
                  aria-pressed={filter === opt.id}
                  onClick={() => {
                    if (isEdithVerdictFilter(opt.id)) {
                      setFilter(opt.id);
                      setSelectedChannel(null);
                    }
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <ul
              className="ed-channel-grid"
              id="ed-channel-list"
              data-eu-id="eu_L2_ed_channel_list"
              data-eu-mutable="OPEN"
              data-state={channelListState}
            >
              {visibleChannels.map((channel) => {
                const count = channel.initialCount + (channelDeltas[channel.key] ?? 0);
                const active = selectedChannel === channel.key;
                return (
                  <li key={channel.key}>
                    <button
                      type="button"
                      className="ed-channel-btn"
                      data-channel-key={channel.key}
                      aria-pressed={active}
                      onClick={() =>
                        setSelectedChannel((curr) => (curr === channel.key ? null : channel.key))
                      }
                    >
                      <span className="ed-channel-top">
                        <span
                          className="ed-channel-dot"
                          style={{ backgroundColor: channel.toneVar }}
                          aria-hidden="true"
                        />
                        <span className="ed-channel-name">{channel.name}</span>
                      </span>
                      <span className="ed-channel-count">{formatEdithInt(count)}</span>
                      <span className="ed-channel-bottom">
                        <span className="ed-channel-policy">{channel.policy}</span>
                        <svg className="ed-spark" viewBox="0 0 58 16" aria-hidden="true">
                          <polyline
                            fill="none"
                            stroke={channel.toneVar}
                            strokeWidth="1.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            points={buildSparklinePoints(channel.sparkline)}
                          />
                        </svg>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          <section
            className="ed-panel ed-primary-stage"
            data-eu-id="eu_L2_ed_primary_stage"
            data-flip-id="ed-primary-stage"
            data-eu-mutable="LOCKED"
            aria-label="Primary trajectory analysis stage"
          >
            {view === 'hall' && (
              <>
                <div className="ed-panel-head">
                  <h2>Causal DAG Pipeline · {activeTrace.seq}</h2>
                  <span className="ed-mono-meta">
                    {activeTrace.kind} · {activeTrace.elapsedMs}ms · {(activeTrace.confidence * 100).toFixed(0)}% conf
                  </span>
                </div>

                <div className="ed-dag-strip" aria-label="Active multi-agent decision pipeline">
                  {activeTrace.decisionTree.map((step) => (
                    <article key={step.stage} className="ed-dag-node">
                      <div className="ed-dag-head">
                        <span className="ed-dag-stage">{step.stage}</span>
                        <span className="ed-dag-ms">{step.latencyMs}ms</span>
                      </div>
                      <p className="ed-dag-action">{step.action}</p>
                      <div className="ed-dag-bar" aria-hidden="true">
                        <span
                          style={{
                            width: `${Math.round(step.confidence * 100)}%`,
                            backgroundColor:
                              step.status === 'blocked'
                                ? 'var(--ed-alert)'
                                : step.status === 'drift'
                                  ? 'var(--ed-warn)'
                                  : 'var(--ed-clean)',
                          }}
                        />
                      </div>
                      <div className="ed-dag-meta">
                        <span>{step.evidenceRef}</span>
                        <span>{(step.confidence * 100).toFixed(0)}%</span>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}

            {view === 'trace' && (
              <div className="ed-deep-tree">
                <div className="ed-panel-head">
                  <h2>Deep Causal Tree · {activeTrace.seq} ({activeTrace.command})</h2>
                  <button
                    type="button"
                    className="ed-btn is-compact"
                    onClick={(event) => openInspector(activeTrace.id, event.currentTarget)}
                  >
                    Open Drawer
                  </button>
                </div>

                <div className="ed-tree-summary">
                  <div className="ed-panel-head">
                    <span className="ed-status-badge" data-verdict={activeTrace.status}>
                      {activeTrace.status} · {activeTrace.policy}
                    </span>
                    <span className="ed-mono-meta">
                      {activeTrace.totalTokens} tokens · {activeTrace.elapsedMs}ms
                    </span>
                  </div>
                  <p>{activeTrace.summary}</p>
                  <pre className="ed-code-box">{activeTrace.toolPayload}</pre>
                </div>

                <div className="ed-dag-strip">
                  {activeTrace.decisionTree.map((step) => (
                    <article key={step.stage} className="ed-dag-node">
                      <div className="ed-dag-head">
                        <span className="ed-dag-stage">{step.stage}</span>
                        <span className="ed-dag-ms">{step.tokens} tok</span>
                      </div>
                      <p className="ed-dag-action">{step.action}</p>
                      <div className="ed-dag-bar" aria-hidden="true">
                        <span
                          style={{
                            width: `${Math.round(step.confidence * 100)}%`,
                            backgroundColor:
                              step.status === 'blocked'
                                ? 'var(--ed-alert)'
                                : step.status === 'drift'
                                  ? 'var(--ed-warn)'
                                  : 'var(--ed-clean)',
                          }}
                        />
                      </div>
                      <div className="ed-dag-meta">
                        <span>{step.evidenceRef}</span>
                        <span>{(step.confidence * 100).toFixed(0)}%</span>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {view === 'matrix' && (
              <>
                <div className="ed-panel-head">
                  <h2>Swarm Benchmark Evaluation Matrix</h2>
                  <span className="ed-mono-meta">6 production clusters · live SLA scoring</span>
                </div>
                <div className="ed-matrix-wrap">
                  <table className="ed-matrix-table">
                    <thead>
                      <tr>
                        <th>Cluster</th>
                        <th>Modality</th>
                        <th>Pass Rate</th>
                        <th>p95 Latency</th>
                        <th>Drift</th>
                        <th>Cost / 1k</th>
                        <th>Blocked</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {EDITH_BENCHMARK_MATRIX.map((row) => (
                        <tr key={row.clusterId}>
                          <td>
                            <strong>{row.clusterName}</strong>
                          </td>
                          <td>{row.modality}</td>
                          <td>{row.passRate.toFixed(1)}%</td>
                          <td>{row.p95Ms.toFixed(1)}ms</td>
                          <td>{row.driftRate.toFixed(1)}%</td>
                          <td>${row.costPer1k.toFixed(2)}</td>
                          <td>{row.blockedCount}</td>
                          <td>
                            <span className="ed-status-badge" data-verdict={row.status}>
                              {row.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <div className="ed-panel-head">
              <h2>Live Verdict Stream</h2>
              <span className="ed-mono-meta">
                {visibleTraces.length} matching traces · click to inspect
              </span>
            </div>

            <div
              className="ed-trace-list"
              id="ed-trace-feed"
              data-eu-id="eu_L2_ed_trace_feed"
              data-eu-mutable="OPEN"
            >
              {(visibleTraces.length > 0 ? visibleTraces : traces.slice(0, 4)).slice(0, view === 'hall' ? 6 : 4).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="ed-trace-row"
                  data-trace-id={item.id}
                  data-selected={item.id === activeTrace.id ? 'true' : 'false'}
                  onClick={(event) => openInspector(item.id, event.currentTarget)}
                >
                  <span className="ed-trace-seq">{item.seq}</span>
                  <span className="ed-trace-kind">{item.kind}</span>
                  <span className="ed-trace-cmd">{item.command}</span>
                  <span className="ed-status-badge" data-verdict={item.status}>
                    {item.status}
                  </span>
                  <span className="ed-trace-conf">
                    {item.elapsedMs}ms · {(item.confidence * 100).toFixed(0)}%
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section
            className="ed-panel ed-metrics-dock"
            data-eu-id="eu_L2_ed_metrics_dock"
            data-flip-id="ed-metrics-dock"
            data-eu-mutable="LOCKED"
            aria-label="Realtime telemetry readout and flame breakdown"
          >
            <div className="ed-panel-head">
              <h2>Realtime Telemetry</h2>
              <div className="ed-kpi-tabs" role="group" aria-label="Telemetry readout selector">
                {(
                  [
                    { id: 'p95', label: 'p95' },
                    { id: 'guard', label: 'Guard' },
                    { id: 'ctx', label: 'Ctx' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className="ed-filter-pill"
                    aria-pressed={telemetryMetric === tab.id}
                    onClick={() => setTelemetryMetric(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="ed-dock-grid">
              <ExactGlyphReel
                euId="eu_L2_ed_telemetry_reel"
                compact
                showControls={false}
                label={reelConfig.label}
                value={reelConfig.value}
                fontSizePx={34}
                durationMs={520}
                reducedMotion={reducedMotion}
                lowGpu={lowGpu}
              />

              <div className="ed-flame-box" aria-label="Token and tool-call latency flame bar">
                <div className="ed-panel-head">
                  <span className="ed-mono-meta">TOKEN &amp; TOOL-CALL FLAME</span>
                  <span className="ed-mono-meta">24.1ms · 1,500 tok</span>
                </div>
                <div className="ed-flame-track" aria-hidden="true">
                  {EDITH_FLAME_SEGMENTS.map((seg) => (
                    <span
                      key={seg.stage}
                      className="ed-flame-seg"
                      data-tone={seg.tone}
                      title={`${seg.stage}: ${seg.latencyMs}ms (${seg.sharePct}%)`}
                      style={{ width: `${seg.sharePct}%` }}
                    />
                  ))}
                </div>
                <div className="ed-flame-list">
                  {EDITH_FLAME_SEGMENTS.map((seg) => (
                    <div key={seg.stage} className="ed-flame-item">
                      <span>{seg.stage}</span>
                      <strong>
                        {seg.latencyMs}ms · {seg.sharePct}%
                      </strong>
                    </div>
                  ))}
                </div>

                <dl className="ed-mini-stats">
                  <div className="ed-mini-card">
                    <dt>Quarantined</dt>
                    <dd>{formatEdithInt(totals.blocked)}</dd>
                  </div>
                  <div className="ed-mini-card">
                    <dt>Screened Cost</dt>
                    <dd>{formatEdithCurrency(totals.cents)}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>
        </main>

        <footer
          className="ed-footer"
          data-eu-id="eu_L1_ed_footer"
          data-eu-mutable="OPEN"
          aria-label="Cluster screening totals"
        >
          <div className="ed-footer-metrics">
            <span>
              <strong>0</strong> output tokens
            </span>
            <span>
              <strong>250×</strong> cheaper
            </span>
            <span>
              <strong>20×</strong> faster
            </span>
            <span>
              <strong>100%</strong> traces screened live
            </span>
          </div>
          <span>
            <strong>{formatEdithInt(totals.count)}</strong> traces ·{' '}
            <strong>{formatEdithCurrency(totals.cents)}</strong> total
          </span>
        </footer>

        <EdithTraceInspector
          open={inspectorOpen}
          trace={activeTrace}
          traceIndex={activeTraceIndex}
          traceCount={traces.length}
          onClose={closeInspector}
          onStepTrace={(delta) => {
            const nextIdx = (activeTraceIndex + delta + traces.length) % traces.length;
            setSelectedTraceId(traces[nextIdx]!.id);
          }}
        />
      </div>
    </div>
  );
}

export default EdithSwarmMonitor;
