import React, { useEffect, useId, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { clamp, useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { OrbitProgressArc, RefractiveGlassDock, SlidingSegmentedControl, useGlassSheen } from '../refractive-glass-dock/index.js';
import {
  ANALYTICS_RANGES, APPROVALS, CUSTOMERS, DISCOVERY_AUDIO_SRC, DISCOVERY_TRANSCRIPT, DISCOVERY_WAVEFORM,
  DOMAINS, DOMAIN_METRICS, HAVEN_COPY, KPI_METRICS, MODULES, ORDERS, ORDER_STATUSES, PRODUCTS, RAIL_GROUPS,
  REVENUE_RANGES, SALES_RANGES, SHIFTS, TEAM, THREADS, WEEKDAYS,
  type HavenDomain, type HavenRoute, type OrderStatus, type Shift,
} from './haven-data.js';
import {
  applyHavenDocumentTheme, HAVEN_LAYOUTS, HAVEN_PALETTES, HAVEN_PALETTE_ORDER,
  isHavenLayoutId, isHavenPaletteId, isHavenThemeMode,
  type HavenLayoutId, type HavenPaletteId, type HavenThemeMode,
} from './haven-theme.js';
import { HAVEN_STYLES_CSS } from './styles.js';

type SheenHandlers = ReturnType<typeof useGlassSheen>;
type Decision = 'approved' | 'rejected';
type WorkRoute = Exclude<HavenRoute, 'overview'>;
type RouteRecord = { route: WorkRoute; id: string; name: string; detail: string };
type DialogPanel = { kind: 'target' } | { kind: 'order'; id: string } | { kind: 'shift'; draft: Shift };

export interface HavenAdminWorkspaceProps {
  euId?: string;
  theme?: HavenThemeMode;
  palette?: HavenPaletteId;
  layout?: HavenLayoutId;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  semanticContent?: SemanticContentPayload;
}

const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const RAIL_ITEMS = RAIL_GROUPS.flatMap<{ id: HavenRoute; label: string; glyph: string }>(({ items }) => items);
const DEFAULT_THEME = 'dark';
const DEFAULT_PALETTE = 'glacier-glass';
const DEFAULT_LAYOUT = 'bento';
const FOCUS_START = '09:00';
const FOCUS_END = '11:00';
const PLAYBACK_SPEEDS = [1, 1.5, 2] as const;
const ICONS = {
  haven: 'M4 19V5m16 14V5M4 12h16m-12-3 4-4 4 4m-8 6 4 4 4-4',
  settings: 'M4 6h16M4 12h16M4 18h16M9 4v4m6 2v4m-6 2v4',
  reset: 'M3 11a9 9 0 1 1 2 6.5M3 5v6h6',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2m10-10h-2M4 12H2m17-7-1.5 1.5M6.5 17.5 5 19m14 0-1.5-1.5M6.5 6.5 5 5',
  moon: 'M20.4 15.3A9 9 0 0 1 8.7 3.6 9 9 0 1 0 20.4 15.3Z',
  play: 'm9 5 10 7-10 7Z', pause: 'M9 5v14m6-14v14',
  prev: 'm15 6-6 6 6 6', next: 'm9 6 6 6-6 6', close: 'm6 6 12 12M18 6 6 18',
} as const;

function createSession() {
  return {
    targets: {} as Partial<Record<HavenDomain, number>>,
    decisions: {} as Partial<Record<HavenDomain, Record<string, Decision>>>,
    orders: {} as Partial<Record<string, OrderStatus>>,
    enabled: {} as Partial<Record<string, boolean>>,
    unread: new Set<string>(THREADS.map(({ id }) => id)),
    shifts: SHIFTS,
    focusShield: false,
  };
}

type Session = ReturnType<typeof createSession>;

function narrative(payload: SemanticContentPayload | undefined, key: string, fallback: string): string {
  const value = payload?.narrativeAtoms?.[key];
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function Icon({ path }: { path: string }): React.ReactElement {
  return <svg className="hv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={path} /></svg>;
}

function Card({ sheen, className, ...props }: React.ComponentPropsWithoutRef<'section'> & { sheen: SheenHandlers }) {
  return <section {...props} {...sheen} className={`hv-card ${className ?? ''}`} />;
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return <button type="button" className="hv-switch" role="switch" aria-label={label} aria-checked={checked} onClick={onChange} />;
}

function TrendChart({ values, label, small = false }: { values: readonly number[]; label?: string; small?: boolean }) {
  const gradient = useId();
  const height = small ? 32 : 112;
  const min = Math.min(...values) * 0.7;
  const spread = Math.max(...values) - min;
  const points = values.map((value, index) => ({
    x: 3 + 354 * index / Math.max(1, values.length - 1),
    y: height - 4 - (height - 9) * (value - min) / Math.max(1, spread),
  }));
  const path = points.map(({ x, y }, index) => {
    const previous = points[index - 1];
    if (!previous) return `M${x},${y}`;
    const middle = (x + previous.x) / 2;
    return `C${middle},${previous.y} ${middle},${y} ${x},${y}`;
  }).join(' ');
  const last = points.at(-1);

  return <svg className="hv-trend" viewBox={`0 0 360 ${height}`} preserveAspectRatio="none"
    role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
    <defs>
      <linearGradient id={gradient} x2="0%" y2="100%">
        <stop offset="0" stopColor="var(--hv-accent)" stopOpacity=".4" />
        <stop offset="1" stopColor="var(--hv-accent)" stopOpacity=".03" />
      </linearGradient>
    </defs>
    {!small && [0.27, 0.56, 0.85].map((line) => <path key={line} d={`M0 ${height * line}h360`} stroke="var(--hv-border)" strokeDasharray="3 5" />)}
    <path d={`${path} L357,${height} H3 Z`} fill={`url(#${gradient})`} />
    <path d={path} fill="none" stroke="var(--hv-accent)" strokeWidth={small ? 1.35 : 2.15} vectorEffect="non-scaling-stroke" />
    {last && !small && <circle cx={last.x} cy={last.y} r="3.2" fill="var(--hv-accent)" stroke="var(--hv-ink)" />}
  </svg>;
}

function Bars({ values, height, labels }: { values: readonly number[]; height: number; labels?: readonly string[] }) {
  const max = Math.max(1, ...values);
  return <div className="hv-bars" aria-hidden={!labels || undefined}>
    {values.map((value, index) => <span key={index} title={labels ? `${labels[index]} · $${value.toFixed(1)}k` : undefined}>
      <i className={value === max ? 'hv-bar-highlight' : undefined} style={{ height: height * value / max }} />
      {labels && <small>{labels[index]}</small>}
    </span>)}
  </div>;
}

function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

function CallPlayer({ active, sheen, notify }: { active: boolean; sheen: SheenHandlers; notify: (text: string) => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof PLAYBACK_SPEEDS)[number]>(1);

  useEffect(() => {
    if (!active) audio.current?.pause();
  }, [active]);

  function seek(seconds: number) {
    if (!audio.current || !duration) return;
    const next = clamp(seconds, 0, duration);
    audio.current.currentTime = next;
    setPosition(next);
  }

  function seekPointer(event: React.PointerEvent<HTMLDivElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    if (width > 0) seek(duration * (event.clientX - left) / width);
  }

  function togglePlayback() {
    const media = audio.current;
    if (!media) return;
    if (media.paused) {
      if (media.ended) seek(0);
      void media.play().catch((error: unknown) => {
        if (!(error instanceof Error) || error.name !== 'AbortError') notify('Unable to play the call recap.');
      });
    } else {
      media.pause();
    }
  }

  const elapsed = duration ? position / duration : 0;
  return <Card sheen={sheen} className="hv-player" data-eu-id="eu_L3_hv_call_player">
    <div className="hv-row">
      <div><h2>Discovery Call</h2><p className="hv-muted">Northwind Co. · Call recap</p></div>
      <button type="button" className="hv-chip" aria-label={`Playback speed ${speed}x`} onClick={() => {
        const next = PLAYBACK_SPEEDS[(PLAYBACK_SPEEDS.indexOf(speed) + 1) % PLAYBACK_SPEEDS.length]!;
        if (audio.current) audio.current.playbackRate = next;
        setSpeed(next);
      }}>{speed}x</button>
    </div>
    <audio ref={audio} src={DISCOVERY_AUDIO_SRC} preload="metadata"
      onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
      onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
    <div className="hv-playback" data-eu-id="eu_L4_hv_wave_playback">
      <div className="hv-wave" role="slider" tabIndex={0} aria-label="Playback position"
        aria-valuemin={0} aria-valuemax={duration} aria-valuenow={position}
        aria-valuetext={`${formatTime(position)} of ${formatTime(duration)}`}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId);
          seekPointer(event);
        }}
        onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) seekPointer(event); }}
        onKeyDown={(event) => {
          const values: Record<string, number> = { ArrowLeft: position - 0.5, ArrowRight: position + 0.5, Home: 0, End: duration };
          const next = Object.hasOwn(values, event.key) ? values[event.key] : undefined;
          if (next === undefined) return;
          event.preventDefault();
          seek(next);
        }}>
        {DISCOVERY_WAVEFORM.map((height, index) => <span key={index} aria-hidden="true"
          data-played={(index + 1) / DISCOVERY_WAVEFORM.length <= elapsed} style={{ height: `${height}%` }} />)}
      </div>
      <div className="hv-row hv-transport-time"><span>{formatTime(position)}</span><span>{formatTime(duration)}</span></div>
      <div className="hv-inline hv-player-controls">
        <button type="button" className="hv-chip hv-chip--icon" aria-label="Back 1 second" onClick={() => seek(position - 1)}><Icon path={ICONS.prev} /></button>
        <button type="button" className="hv-chip hv-chip--primary" aria-label={playing ? 'Pause recap' : 'Play recap'} onClick={togglePlayback}>
          <Icon path={playing ? ICONS.pause : ICONS.play} />
        </button>
        <button type="button" className="hv-chip hv-chip--icon" aria-label="Forward 1 second" onClick={() => seek(position + 1)}><Icon path={ICONS.next} /></button>
      </div>
    </div>
    <details className="hv-transcript"><summary>Transcript</summary><p>{DISCOVERY_TRANSCRIPT}</p></details>
  </Card>;
}

function Overview({ boardRef, active, sheen, domain, target, setTarget, decisions, decide, reducedMotion, lowGpu, notify }: {
  boardRef: React.Ref<HTMLDivElement>; active: boolean; sheen: SheenHandlers; domain: HavenDomain;
  target: number; setTarget: (value: number) => void; decisions: Readonly<Record<string, Decision>>;
  decide: (id: string, decision: Decision) => void; reducedMotion: boolean; lowGpu: boolean; notify: (text: string) => void;
}) {
  const data = DOMAIN_METRICS[domain];
  const domainLabel = DOMAINS.find(({ id }) => id === domain)!.label;
  const [revenueRange, setRevenueRange] = useState<(typeof REVENUE_RANGES)[number]['id']>('today');
  const [salesRange, setSalesRange] = useState<(typeof SALES_RANGES)[number]['id']>('week');
  const [forecast, setForecast] = useState(true);
  const [pausedKpis, setPausedKpis] = useState<ReadonlySet<string>>(new Set());
  const period = REVENUE_RANGES.find(({ id }) => id === revenueRange)!;
  const multipliers = SALES_RANGES.find(({ id }) => id === salesRange)!.multipliers;
  const sales = data.sales.map((value, index) => value * (multipliers[index] ?? 1));
  const pending = APPROVALS[domain].filter(({ id }) => !decisions[id]);
  const current = pending[0];
  const projection = Math.min(100, target + 18);

  return <div className="hv-board" ref={boardRef} hidden={!active}>
    <div className="hv-target-column" data-eu-id="eu_L2_hv_col_target" data-flip-id="col-target">
      <Card sheen={sheen} className="hv-team" data-eu-id="eu_L3_hv_team_card">
        <div className="hv-row"><h2>Team</h2><span className="hv-badge"><i className="hv-dot" aria-hidden="true" />{TEAM.length} online</span></div>
        <ul className="hv-people" aria-label="Online team members">
          {TEAM.map(({ initials, name, role, color }) => <li key={name} title={`${name} · ${role}`}>
            <svg className="hv-avatar" viewBox="0 0 40 40" role="img" aria-label={`${name}, ${role}`} focusable="false">
              <circle cx="20" cy="20" r="19" fill={color} stroke="#FFFFFF52" />
              <text x="20" y="24" textAnchor="middle">{initials}</text>
            </svg>
            <span className="hv-muted" aria-hidden="true">{name.split(' ')[0]}</span>
          </li>)}
        </ul>
      </Card>
      <Card sheen={sheen} className="hv-target-card" data-eu-id="eu_L3_hv_target_dial" data-state={domain}>
        <div className="hv-row"><div><h2>Quarterly Target</h2><p className="hv-muted">Q4 2026 · {domainLabel}</p></div></div>
        <div className="hv-gauge">
          <svg viewBox="0 0 224 224" fill="none" aria-hidden="true" focusable="false">
            <g className="hv-gauge-ticks" stroke="currentColor" strokeLinecap="round">
              {Array.from({ length: 36 }, (_, index) => <line key={index} x1="112" y1="12" x2="112" y2={index % 3 === 0 ? 19 : 16}
                transform={`rotate(${index * 10} 112 112)`} />)}
            </g>
            {forecast && <circle className="hv-gauge-forecast" cx="112" cy="112" r="90" pathLength="100"
              stroke="currentColor" strokeWidth="2.5" strokeDasharray={`${projection} 100`} opacity=".72" transform="rotate(-90 112 112)" />}
          </svg>
          <OrbitProgressArc className="hv-orbit" size={184} strokeWidth={10} percent={target} label="Quarterly attainment"
            caption={forecast ? `${projection}% forecast` : undefined} pointColor="var(--hv-ink)" />
          <div className="hv-gauge-readout" aria-hidden="true">
            <ExactGlyphReel euId="eu_L4_hv_dial_gauge" value={`${target}%`} compact showControls={false} fontSizePx={46}
              tabularMono={false} durationMs={380} reducedMotion={reducedMotion} lowGpu={lowGpu} />
            <span className="hv-gauge-caption">{forecast ? `${projection}% forecast` : 'Achieved'}</span>
          </div>
        </div>
        <div className="hv-dial-controls" data-eu-id="eu_L4_hv_dial_controls">
          <button type="button" className="hv-chip hv-chip--icon" aria-label="Decrease target by 4 percentage points" onClick={() => setTarget(target - 4)}>−</button>
          <span className="hv-muted"><strong>${Math.round(6.4 * target)}k</strong> of $640k</span>
          <button type="button" className="hv-chip hv-chip--icon" aria-label="Increase target by 4 percentage points" onClick={() => setTarget(target + 4)}>+</button>
          <span className="hv-inline hv-muted">Forecast <Toggle label="Forecast" checked={forecast} onChange={() => setForecast(!forecast)} /></span>
        </div>
      </Card>
    </div>
    <div className="hv-commercial" data-eu-id="eu_L2_hv_col_commercial" data-flip-id="col-commercial">
      <Card sheen={sheen} className="hv-revenue" data-eu-id="eu_L3_hv_revenue_area" data-state={domain}>
        <div className="hv-row"><h2>Revenue</h2>
          <SlidingSegmentedControl className="hv-range" euId="eu_L4_hv_rev_range" ariaLabel="Revenue period"
            options={REVENUE_RANGES} value={revenueRange} onChange={setRevenueRange} reducedMotion={reducedMotion} />
        </div>
        <div><strong className="hv-amount">${(data.revenue * period.multiplier).toFixed(1)}k</strong>{' '}
          <span className="hv-muted">/ ${data.revenueGoal * period.multiplier}k</span>
          <p className="hv-positive">{data.revenueDelta} {period.comparison}</p>
        </div>
        <TrendChart label={`${domainLabel} revenue, ${period.label}`} values={period.values.map((value, index) => value + (data.sales[index % data.sales.length] ?? 0) / 3)} />
        <div className="hv-axis"><span>{revenueRange === 'today' ? '08:00' : period.label === 'Week' ? 'Mon' : 'Day 1'}</span><span>{revenueRange === 'today' ? 'Now' : period.label === 'Week' ? 'Sun' : 'Day 28'}</span></div>
      </Card>
      <Card sheen={sheen} className="hv-leads" data-eu-id="eu_L3_hv_new_leads">
        <div><h2>New Leads</h2><p className="hv-muted">This week</p></div>
        <div><strong className="hv-amount">{data.leads}</strong><p className="hv-positive">{data.leadsDelta}</p></div>
        <Bars values={[28, 38, 46, 55, 72, 92]} height={40} />
      </Card>
      <Card sheen={sheen} className="hv-approvals" data-eu-id="eu_L3_hv_approvals" data-pending={pending.length}>
        <div className="hv-row"><h2>Approvals</h2><span className="hv-badge" aria-live="polite">{pending.length} pending</span></div>
        <div className="hv-approval-detail">
          {current ? <><strong>{current.amount}</strong><span>{current.account}</span><span className="hv-muted">{current.request}</span></>
            : <span className="hv-muted">All requests reviewed</span>}
        </div>
        <div className="hv-inline" data-eu-id="eu_L4_hv_approve_action">
          <button id="hv-approve" type="button" className="hv-chip hv-chip--primary" disabled={!current} onClick={() => current && decide(current.id, 'approved')}>Approve</button>
          <button type="button" className="hv-chip" disabled={!current} onClick={() => current && decide(current.id, 'rejected')}>Reject</button>
        </div>
      </Card>
      <Card sheen={sheen} className="hv-sales" data-eu-id="eu_L3_hv_sales_bars">
        <div className="hv-row"><div><h2>Sales</h2><p className="hv-muted">By weekday · USD</p></div>
          <SlidingSegmentedControl className="hv-range" euId="eu_L4_hv_sales_filter" ariaLabel="Sales period"
            options={SALES_RANGES} value={salesRange} onChange={setSalesRange} reducedMotion={reducedMotion} />
        </div>
        <Bars values={sales} labels={WEEKDAYS} height={72} />
      </Card>
    </div>
    <div className="hv-telemetry" data-eu-id="eu_L2_hv_col_telemetry" data-flip-id="col-telemetry">
      <section className="hv-kpis" data-eu-id="eu_L3_hv_live_kpis" aria-label="Live KPIs">
        {KPI_METRICS.map(({ id, label, trend, values }) => {
          const checked = !pausedKpis.has(id);
          return <Card key={id} sheen={sheen} className="hv-kpi">
            <div className="hv-row"><h3>{label}</h3><Toggle label={label} checked={checked} onChange={() => setPausedKpis((previous) => {
              const next = new Set(previous);
              if (!next.delete(id)) next.add(id);
              return next;
            })} /></div>
            {checked ? <><div className="hv-inline"><strong className="hv-amount">{data[id]}</strong><span className="hv-positive">{trend}</span></div>
              <TrendChart small values={values} /></> : <p className="hv-muted">Paused</p>}
          </Card>;
        })}
      </section>
      <CallPlayer active={active} sheen={sheen} notify={notify} />
    </div>
  </div>;
}

const SEARCH_RECORDS: readonly RouteRecord[] = [
  ...ORDERS.map(({ id, name, plan }) => ({ route: 'orders' as const, id, name, detail: `${id} · ${plan}` })),
  ...PRODUCTS.map((item) => ({ route: 'products' as const, ...item })),
  ...CUSTOMERS.map(({ id, name, tier }) => ({ route: 'customers' as const, id, name, detail: tier })),
  ...MODULES.map((item) => ({ route: 'apps' as const, ...item })),
  ...THREADS.map(({ id, name, subject }) => ({ route: 'messages' as const, id, name, detail: subject })),
];

function SearchView({ onResult }: { onResult: (record: RouteRecord) => void }) {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState('all');
  const words = query.trim().toLowerCase().split(/\s+/);
  const results = SEARCH_RECORDS.filter(({ route, name, detail }) =>
    (scope === 'all' || scope === route) && words.every((word) => `${name} ${detail}`.toLowerCase().includes(word)),
  );
  return <>
    <div className="hv-search-fields">
      <label className="hv-field">Search records<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <label className="hv-field">Record type<select value={scope} onChange={(event) => setScope(event.target.value)}>
        <option value="all">All records</option>
        {RAIL_ITEMS.filter(({ id }) => SEARCH_RECORDS.some(({ route }) => id === route)).map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </select></label>
    </div>
    <p className="hv-muted" aria-live="polite">{results.length === 1 ? '1 matching record' : `${results.length} matching records`}</p>
    <ul className="hv-records">{results.map((record) => <li key={`${record.route}:${record.id}`}>
      <button type="button" className="hv-record" onClick={() => onResult(record)}><strong>{record.name}</strong><span className="hv-muted">{record.detail}</span></button>
    </li>)}</ul>
  </>;
}

function OrdersView({ session, selected, edit }: {
  session: Session; selected?: string; edit: (panel: DialogPanel, trigger: HTMLElement) => void;
}) {
  const [status, setStatus] = useState('all');
  const orders = ORDERS.filter((order) => status === 'all' || (session.orders[order.id] ?? order.status) === status);
  return <>
    <div className="hv-row"><p className="hv-muted">{orders.length} orders</p>
      <label className="hv-inline">Order status<select className="hv-select" value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="all">All statuses</option>{ORDER_STATUSES.map((value) => <option key={value}>{value}</option>)}
      </select></label>
    </div>
    <ul className="hv-records">{orders.map((order) => <li key={order.id} className="hv-record" tabIndex={-1}
      data-record={order.id} data-selected={selected === order.id}>
      <div><h3>{order.name}</h3><p className="hv-muted">{order.id} · {order.plan}</p></div>
      <div className="hv-inline"><strong>{order.amount}</strong><span className="hv-badge">{session.orders[order.id] ?? order.status}</span>
        <button type="button" className="hv-chip" aria-label={`Edit ${order.id}`} onClick={(event) => edit({ kind: 'order', id: order.id }, event.currentTarget)}>Edit order</button>
      </div>
    </li>)}</ul>
  </>;
}

function CatalogView({ records, selected, enabled, toggle, identifier }: {
  records: readonly { id: string; name: string; detail: string; enabled: boolean }[];
  selected?: string; enabled: Session['enabled']; toggle: (id: string, next: boolean) => void; identifier: 'SKU' | 'Module';
}) {
  return <ul className="hv-records">{records.map((record) => {
    const active = enabled[record.id] ?? record.enabled;
    return <li key={record.id} className="hv-record" tabIndex={-1} data-record={record.id} data-selected={selected === record.id}>
      <div><h3>{record.name}</h3><p className="hv-muted">{identifier === 'SKU' && `${record.id} · `}{record.detail}</p></div>
      <div className="hv-inline"><span className="hv-muted">{active ? 'Active' : 'Paused'}</span>
        <Toggle label={record.name} checked={active} onChange={() => toggle(record.id, !active)} /></div>
    </li>;
  })}</ul>;
}

function CustomersView({ selected }: { selected?: string }) {
  const [filter, setFilter] = useState('all');
  return <>
    <label className="hv-inline">Customer health<select className="hv-select" value={filter} onChange={(event) => setFilter(event.target.value)}>
      <option value="all">All accounts</option><option value="healthy">Healthy</option><option value="risk">At risk</option>
    </select></label>
    <ul className="hv-records">{CUSTOMERS.filter(({ health }) => filter === 'all' || (filter === 'healthy' ? health >= 80 : health < 80))
      .map(({ id, name, tier, health, arr, note }) => <li key={id} tabIndex={-1} data-record={id} data-selected={id === selected} className="hv-record">
        <div><h3>{name}</h3><p className="hv-muted">{tier} · {arr} ARR</p></div>
        <div className="hv-inline"><meter min={0} max={100} value={health} aria-label={`${name} health`} /><strong>{health}%</strong></div>
        <details open={id === selected || undefined}><summary>Account activity</summary><p className="hv-muted">{note}</p></details>
      </li>)}</ul>
  </>;
}

function MessagesView({ selected, unread, read, markAll }: {
  selected?: string; unread: ReadonlySet<string>; read: (id: string) => void; markAll: () => void;
}) {
  const thread = THREADS.find(({ id }) => id === selected);
  return <>
    <div className="hv-row"><p className="hv-muted" aria-live="polite">{unread.size} unread</p>
      <button type="button" className="hv-chip" disabled={!unread.size} onClick={markAll}>Mark all read</button>
    </div>
    <div className="hv-message-view">
      <ul className="hv-records" aria-label="Threads">{THREADS.map(({ id, name, subject }) => <li key={id}>
        <button type="button" className="hv-record" data-record={id} aria-current={thread?.id === id} onClick={() => read(id)}>
          <span><strong>{name}</strong><br /><span className="hv-muted">{subject}</span></span>
          {unread.has(id) && <span className="hv-badge">Unread</span>}
        </button>
      </li>)}</ul>
      <section className="hv-thread" aria-label="Conversation">
        {thread ? <><h3>{thread.subject}</h3><p className="hv-muted">{thread.account}</p>
          <ul>{thread.messages.map(({ from, time, text }) => <li key={time}>
            <strong>{from}</strong><time>{time}</time><p>{text}</p>
          </li>)}</ul></> : <p className="hv-muted">Select a conversation</p>}
      </section>
    </div>
  </>;
}

const weekDate = (week: number, day: number) => new Date(Date.UTC(2026, 10, 23 + week * 7 + day));
const calendarDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

function CalendarView({ shifts, shield, toggleShield, edit }: {
  shifts: readonly Shift[]; shield: boolean; toggleShield: () => void; edit: (panel: DialogPanel, trigger: HTMLElement) => void;
}) {
  const [week, setWeek] = useState(0);
  return <>
    <div className="hv-row">
      <div className="hv-inline">
        <button type="button" className="hv-chip hv-chip--icon" aria-label="Previous week" onClick={() => setWeek(week - 1)}><Icon path={ICONS.prev} /></button>
        <strong>{calendarDay.format(weekDate(week, 0))} – {calendarDay.format(weekDate(week, 6))}, {weekDate(week, 6).getUTCFullYear()}</strong>
        <button type="button" className="hv-chip hv-chip--icon" aria-label="Next week" onClick={() => setWeek(week + 1)}><Icon path={ICONS.next} /></button>
      </div>
      <div className="hv-inline">
        <span>Focus Shield</span><Toggle label="Focus Shield" checked={shield} onChange={toggleShield} />
        <button type="button" className="hv-chip hv-chip--primary" onClick={(event) => edit({ kind: 'shift',
          draft: { id: '', week, day: 0, time: '13:00', owner: TEAM[0].name, title: '' },
        }, event.currentTarget)}>Schedule shift</button>
      </div>
    </div>
    <div className="hv-week">{WEEKDAYS.map((label, day) => <section className="hv-day" key={label} aria-label={label}>
      <h3>{label} <span className="hv-muted">{weekDate(week, day).getUTCDate()}</span></h3>
      <ul>
        {shield && day < 5 && <li className="hv-focus-block">09:00–11:00<br />Focus time</li>}
        {shifts.filter((shift) => shift.week === week && shift.day === day).sort((a, b) => a.time.localeCompare(b.time))
          .map((shift) => <li key={shift.id}><button type="button" className="hv-record" onClick={(event) => edit({ kind: 'shift', draft: shift }, event.currentTarget)}>
            <time className="hv-muted">{shift.time}</time><strong>{shift.title}</strong><span className="hv-muted">{shift.owner}</span>
          </button></li>)}
      </ul>
    </section>)}</div>
  </>;
}

function AnalyticsView({ reducedMotion }: { reducedMotion: boolean }) {
  const [range, setRange] = useState<(typeof ANALYTICS_RANGES)[number]['id']>('week');
  const series = ANALYTICS_RANGES.find(({ id }) => id === range)!;
  return <>
    <div className="hv-row"><h3>Commercial performance</h3>
      <SlidingSegmentedControl options={ANALYTICS_RANGES} value={range} onChange={setRange} ariaLabel="Analytics period" reducedMotion={reducedMotion} />
    </div>
    <dl className="hv-analysis-metrics">{[
      ['Revenue', series.revenue], ['Net retention', series.retention], ['CAC payback', series.payback], ['Win rate', series.winRate],
    ].map(([label, value]) => <div key={label}><dt className="hv-muted">{label}</dt><dd>{value}</dd></div>)}</dl>
    <TrendChart values={series.values} label={`${series.label} revenue trend`} />
  </>;
}

function useHavenStyles() {
  useInsertionEffect(() => {
    if (typeof document === 'undefined' || document.getElementById('kaiwu-haven-styles')) return;
    // The extracted stylesheet in the React export already supplies these tokens.
    if (document.defaultView?.getComputedStyle(document.documentElement).getPropertyValue('--hv-room-from').trim()) return;
    const style = document.createElement('style');
    style.id = 'kaiwu-haven-styles';
    style.textContent = HAVEN_STYLES_CSS;
    document.head.append(style);
  }, []);
}

export function HavenAdminWorkspace({
  euId = 'eu_L0_hv_workspace', theme: themeProp = DEFAULT_THEME, palette: paletteProp = DEFAULT_PALETTE,
  layout: layoutProp = DEFAULT_LAYOUT, reducedMotion: reducedMotionProp, lowGpu = false, semanticContent,
}: HavenAdminWorkspaceProps = {}): React.ReactElement {
  useHavenStyles();
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const sheen = useGlassSheen(reducedMotion);
  const [theme, setTheme] = useState(isHavenThemeMode(themeProp) ? themeProp : DEFAULT_THEME);
  const [palette, setPalette] = useState(isHavenPaletteId(paletteProp) ? paletteProp : DEFAULT_PALETTE);
  const [layout, setLayout] = useState(isHavenLayoutId(layoutProp) ? layoutProp : DEFAULT_LAYOUT);
  const [route, setRoute] = useState<HavenRoute>('overview');
  const [domain, setDomain] = useState<HavenDomain>('overview');
  const [selectedRecord, setSelectedRecord] = useState<string>();
  const [session, setSession] = useState(createSession);
  const [resetKey, setResetKey] = useState(0);
  const [toast, setToast] = useState<{ text: string } | null>(null);
  const [dialog, setDialog] = useState<DialogPanel | null>(null);
  const [editorError, setEditorError] = useState('');
  const stageRef = useRef<HTMLElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement>(null);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);
  const overviewLayout = useRef<HavenLayoutId | null>(null);
  const previousLayoutProp = useRef(layoutProp);

  useEffect(() => { if (isHavenThemeMode(themeProp)) setTheme(themeProp); }, [themeProp]);
  useEffect(() => { if (isHavenPaletteId(paletteProp)) setPalette(paletteProp); }, [paletteProp]);
  useEffect(() => {
    if (previousLayoutProp.current === layoutProp) return;
    previousLayoutProp.current = layoutProp;
    if (!isHavenLayoutId(layoutProp) || layoutProp === layout) return;
    if (boardRef.current && route === 'overview' && !reducedMotion) firstRects.current = captureChildRects(boardRef.current);
    setLayout(layoutProp);
  }, [layoutProp, layout, route, reducedMotion]);

  useBrowserLayoutEffect(() => {
    applyHavenDocumentTheme(stageRef.current?.ownerDocument, { theme, palette, layout });
  }, [theme, palette, layout]);

  useBrowserLayoutEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    if (reducedMotion || route !== 'overview') cancelFlipAnimations(board);
    if (route !== 'overview') return;
    const next = overviewLayout.current;
    overviewLayout.current = null;
    if (next && next !== layout) {
      firstRects.current = reducedMotion ? null : captureChildRects(board);
      setLayout(next);
      return;
    }
    if (firstRects.current) {
      playFlipFromRects(board, firstRects.current, { reducedMotion, durationMs: 420, easingCssVar: '--hv-ease' });
      firstRects.current = null;
    }
  }, [layout, route, reducedMotion, resetKey]);

  useEffect(() => {
    const board = boardRef.current;
    return () => cancelFlipAnimations(board);
  }, [resetKey]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2900);
    return () => clearTimeout(timer);
  }, [toast]);

  useBrowserLayoutEffect(() => {
    const element = dialogRef.current;
    if (!element) return;
    if (dialog && !element.open) {
      element.showModal();
      element.querySelector<HTMLElement>('[data-initial-focus]')?.focus();
    } else if (!dialog && element.open) {
      element.close();
      returnFocus.current?.focus();
      returnFocus.current = null;
    }
  }, [dialog]);

  useBrowserLayoutEffect(() => {
    if (!selectedRecord) return;
    const record = Array.from(stageRef.current?.querySelectorAll<HTMLElement>('[data-record]') ?? [])
      .find((item) => item.dataset.record === selectedRecord);
    if (record && route !== 'messages') record.focus({ preventScroll: false });
  }, [selectedRecord, route]);

  const target = session.targets[domain] ?? DOMAIN_METRICS[domain].target;
  const notify = (text: string) => setToast({ text });
  const setTarget = (value: number) => setSession((state) => ({ ...state, targets: { ...state.targets, [domain]: clamp(value, 0, 100) } }));

  function openEditor(panel: DialogPanel, trigger: HTMLElement) {
    returnFocus.current = trigger;
    setEditorError('');
    setDialog(panel);
  }

  function chooseLayout(next: HavenLayoutId) {
    if (route !== 'overview') {
      overviewLayout.current = next;
      setRoute('overview');
      setSelectedRecord(undefined);
    } else if (next !== layout) {
      firstRects.current = boardRef.current && !reducedMotion ? captureChildRects(boardRef.current) : null;
      setLayout(next);
    }
  }

  function resetSession() {
    setSession(createSession());
    setDomain('overview');
    setSelectedRecord(undefined);
    setTheme(isHavenThemeMode(themeProp) ? themeProp : DEFAULT_THEME);
    setPalette(isHavenPaletteId(paletteProp) ? paletteProp : DEFAULT_PALETTE);
    chooseLayout(isHavenLayoutId(layoutProp) ? layoutProp : DEFAULT_LAYOUT);
    setResetKey((key) => key + 1);
    notify('Session reset');
  }

  function readThread(id: string) {
    setSelectedRecord(id);
    setSession((state) => {
      if (!state.unread.has(id)) return state;
      const unread = new Set(state.unread);
      unread.delete(id);
      return { ...state, unread };
    });
  }

  function submitEditor(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialog) return;
    const data = new FormData(event.currentTarget);
    if (dialog.kind === 'target') {
      setTarget(Number(data.get('target')));
      notify('Quarterly target updated');
    } else if (dialog.kind === 'order') {
      const status = ORDER_STATUSES.find((value) => value === data.get('status'));
      if (!status) return;
      setSession((state) => ({ ...state, orders: { ...state.orders, [dialog.id]: status } }));
      notify(`${dialog.id} moved to ${status}`);
    } else {
      const title = String(data.get('title') ?? '').trim();
      const time = String(data.get('time') ?? '');
      const day = Number(data.get('day'));
      const { draft } = dialog;
      if (!title) { setEditorError('Enter a shift title.'); return; }
      if (session.focusShield && day < 5 && time >= FOCUS_START && time < FOCUS_END && (day !== draft.day || time !== draft.time || !draft.id)) {
        setEditorError('Focus Shield protects 09:00–11:00 on weekdays. Choose another start time.');
        return;
      }
      setSession((state) => {
        const shift = { ...draft, title, day, time, owner: String(data.get('owner')), id: draft.id || `shift-${state.shifts.length + 1}` };
        const shifts = draft.id ? state.shifts.map((item) => item.id === draft.id ? shift : item) : [...state.shifts, shift];
        return { ...state, shifts };
      });
      notify(draft.id ? 'Shift updated' : 'Shift scheduled');
    }
    setDialog(null);
  }

  const groups = RAIL_GROUPS.map(({ id, label, items }) => ({
    id, label, euId: `eu_L3_hv_grp_${id}`, showHeader: false,
    items: items.map((item) => ({
      id: item.id, label: item.label, euId: `eu_L4_hv_route_${item.id}`, icon: <Icon path={item.glyph} />,
      badge: item.id === 'messages' && session.unread.size ? session.unread.size : undefined,
      badgeTone: 'accent' as const,
    })),
  }));
  const account = ORDERS.find(({ id }) => dialog?.kind === 'order' && dialog.id === id);
  const dialogTitle = dialog?.kind === 'order' ? `Edit ${dialog.id}` : dialog?.kind === 'shift' ? (dialog.draft.id ? 'Edit shift' : 'Schedule shift') : 'Edit quarterly target';

  return <div className="hv-shell" data-eu-id={euId} data-theme={theme} data-palette={palette} data-layout={layout}
    data-reduced-motion={reducedMotion} data-low-gpu={lowGpu}>
    <RefractiveGlassDock euId="eu_L1_hv_nav_rail" navEuId="eu_L2_hv_route_dock" className="hv-rail" mode="icon-rail"
      groups={groups} activeRouteId={route} ariaLabel="Haven navigation" reducedMotion={reducedMotion} lowGpu={lowGpu}
      physics={{ kernel: 'gaussian', radiusPx: 46, maxScale: 1.34 }}
      brandSlot={<div className="hv-brand" role="img" aria-label="Haven"><Icon path={ICONS.haven} /></div>}
      footerEuId="eu_L2_hv_rail_utilities" footerSlot={<>
        <button id="hv-settings-btn" type="button" className="hv-chip hv-chip--icon" data-eu-id="eu_L3_hv_settings_btn"
          title="Edit quarterly target" aria-label="Edit quarterly target" aria-haspopup="dialog" aria-controls="hv-dialog"
          aria-expanded={dialog?.kind === 'target'} onClick={(event) => openEditor({ kind: 'target' }, event.currentTarget)}><Icon path={ICONS.settings} /></button>
        <button type="button" className="hv-chip hv-chip--icon" data-eu-id="eu_L3_hv_reset_btn" title="Reset session" aria-label="Reset session" onClick={resetSession}><Icon path={ICONS.reset} /></button>
      </>}
      onSelectRoute={(id) => {
        const match = RAIL_ITEMS.find((item) => item.id === id);
        if (!match) return;
        setSelectedRecord(undefined);
        setRoute(match.id);
      }} />
    <main ref={stageRef} className="hv-stage" data-eu-id="eu_L1_hv_stage" data-layout={layout} data-route={route} data-domain={domain}>
      <header className="hv-topbar" data-eu-id="eu_L2_hv_topbar">
        <div className="hv-stage-title">
          <h1 id="hv-stage-title">{narrative(semanticContent, 'hv.narrative.stage_title', HAVEN_COPY.stageTitle)}</h1>
          <p id="hv-target-summary" className="hv-muted">{narrative(semanticContent, 'hv.narrative.target_summary', HAVEN_COPY.targetSummary)}</p>
        </div>
        <SlidingSegmentedControl options={DOMAINS} value={domain} ariaLabel="Business domain" className="hv-domain-tabs"
          euId="eu_L3_hv_domain_tabs" reducedMotion={reducedMotion} onChange={(next) => { setDomain(next); setRoute('overview'); setSelectedRecord(undefined); }} />
        <div className="hv-actions" data-eu-id="eu_L3_hv_top_actions">
          <button type="button" id="hv-theme-toggle" className="hv-chip hv-chip--icon" aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><Icon path={theme === 'dark' ? ICONS.sun : ICONS.moon} /></button>
          <div className="hv-palette" role="group" aria-label="Color palette">
            {HAVEN_PALETTE_ORDER.map((id) => <button type="button" key={id} title={HAVEN_PALETTES[id].label}
              aria-label={HAVEN_PALETTES[id].label} data-palette-choice={id} aria-pressed={palette === id} onClick={() => setPalette(id)}>
              <span aria-hidden="true" style={{ '--swatch': HAVEN_PALETTES[id].dark['--hv-accent'] } as React.CSSProperties} />
            </button>)}
          </div>
          <div className="hv-layouts" role="group" aria-label="Workspace layout">
            {HAVEN_LAYOUTS.map(({ id, label }) => <button type="button" key={id} data-layout-choice={id} aria-pressed={layout === id} onClick={() => chooseLayout(id)}>{label}</button>)}
          </div>
          <div className="hv-account" role="img" aria-label="Sarah Chen, Head of Operations" title="Sarah Chen · Head of Operations">SC</div>
        </div>
      </header>

      <Overview key={resetKey} boardRef={boardRef} active={route === 'overview'} sheen={sheen} domain={domain}
        target={target} setTarget={setTarget} decisions={session.decisions[domain] ?? {}} reducedMotion={reducedMotion} lowGpu={lowGpu} notify={notify}
        decide={(id, decision) => {
          setSession((state) => ({ ...state, decisions: { ...state.decisions, [domain]: { ...state.decisions[domain], [id]: decision } } }));
          notify(decision === 'approved' ? 'Request approved' : 'Request rejected');
        }} />

      {route !== 'overview' && <Card key={route} sheen={sheen} className="hv-route">
        <header><h2>{route === 'apps' ? 'Integration modules' : RAIL_ITEMS.find(({ id }) => id === route)?.label}</h2></header>
        {route === 'search' && <SearchView onResult={(item) => {
          setRoute(item.route);
          if (item.route === 'messages') readThread(item.id);
          else setSelectedRecord(item.id);
        }} />}
        {route === 'orders' && <OrdersView session={session} selected={selectedRecord} edit={openEditor} />}
        {route === 'customers' && <CustomersView selected={selectedRecord} />}
        {(route === 'products' || route === 'apps') && <CatalogView
          records={route === 'products' ? PRODUCTS : MODULES} identifier={route === 'products' ? 'SKU' : 'Module'}
          selected={selectedRecord} enabled={session.enabled}
          toggle={(id, next) => setSession((state) => ({ ...state, enabled: { ...state.enabled, [id]: next } }))} />}
        {route === 'messages' && <MessagesView selected={selectedRecord} unread={session.unread} read={readThread}
          markAll={() => setSession((state) => ({ ...state, unread: new Set<string>() }))} />}
        {route === 'calendar' && <CalendarView shifts={session.shifts} shield={session.focusShield} edit={openEditor}
          toggleShield={() => setSession((state) => ({ ...state, focusShield: !state.focusShield }))} />}
        {route === 'analytics' && <AnalyticsView reducedMotion={reducedMotion} />}
      </Card>}
    </main>

    <dialog ref={dialogRef} id="hv-dialog" className="hv-dialog" data-eu-id="eu_L1_hv_dialog"
      data-state={dialog ? 'open' : 'closed'} aria-labelledby="hv-dialog-title"
      onCancel={(event) => { event.preventDefault(); setDialog(null); }}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)'));
        const first = controls[0];
        const last = controls.at(-1);
        const active = event.currentTarget.ownerDocument.activeElement;
        if (event.shiftKey && active === first) { event.preventDefault(); last?.focus(); }
        if (!event.shiftKey && active === last) { event.preventDefault(); first?.focus(); }
      }}>
      <div className="hv-row"><h2 id="hv-dialog-title">{dialogTitle}</h2>
        <button type="button" id="hv-dialog-close" className="hv-chip hv-chip--icon" aria-label="Close editor" onClick={() => setDialog(null)}><Icon path={ICONS.close} /></button>
      </div>
      {dialog && <form onSubmit={submitEditor}>
        {dialog.kind === 'target' && <label className="hv-field">Target attainment (%)
          <input data-initial-focus name="target" type="number" min="0" max="100" step="1" required defaultValue={target} />
        </label>}
        {dialog.kind === 'order' && account && <>
          <p>{account.name} · {account.owner}</p>
          <label className="hv-field">Order status<select data-initial-focus name="status" defaultValue={session.orders[account.id] ?? account.status}>
            {ORDER_STATUSES.map((status) => <option key={status}>{status}</option>)}
          </select></label>
        </>}
        {dialog.kind === 'shift' && <>
          <label className="hv-field">Shift title<input data-initial-focus name="title" required maxLength={80} defaultValue={dialog.draft.title} /></label>
          <label className="hv-field">Day<select name="day" defaultValue={dialog.draft.day}>
            {WEEKDAYS.map((day, index) => <option key={day} value={index}>{day}</option>)}
          </select></label>
          <label className="hv-field">Start time<input name="time" type="time" required defaultValue={dialog.draft.time} /></label>
          <label className="hv-field">Assignee<select name="owner" defaultValue={dialog.draft.owner}>
            {TEAM.map(({ name }) => <option key={name}>{name}</option>)}
          </select></label>
        </>}
        {editorError && <p role="alert" style={{ color: 'var(--hv-danger)' }}>{editorError}</p>}
        <div className="hv-inline">
          <button type="submit" className="hv-chip hv-chip--primary">Save changes</button>
          <button type="button" className="hv-chip" onClick={() => setDialog(null)}>Cancel</button>
        </div>
      </form>}
    </dialog>
    <div className="hv-toast" data-eu-id="eu_L1_hv_toast" role="status" aria-live="polite" data-state={toast ? 'open' : 'closed'}>{toast?.text}</div>
  </div>;
}
