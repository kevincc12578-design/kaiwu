import React, { useCallback, useEffect, useId, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import {
  OrbitProgressArc,
  RefractiveGlassDock,
  SlidingSegmentedControl,
  useGlassSheen,
  type DockRouteGroup,
} from '../refractive-glass-dock/index.js';
import {
  REFRACT_CALENDAR,
  REFRACT_CONTACTS,
  REFRACT_DEAL_STAGES,
  REFRACT_INITIAL_DEALS,
  REFRACT_LEADS,
  REFRACT_QUOTA_SUMMARY,
  REFRACT_REVENUE,
  REFRACT_REVENUE_RANGES,
  REFRACT_ROUTE_GROUPS,
  REFRACT_STAGE_SUBTITLE,
  REFRACT_STAGE_TITLE,
  REFRACT_TASKS,
  formatRefractAmount,
  formatRefractCompactAmount,
  isRefractRoute,
  summarizeRefractRevenue,
  type RefractDeal,
  type RefractDealStage,
  type RefractRevenueRange,
  type RefractRevenueSeries,
  type RefractRoute,
} from './refract-data.js';
import {
  REFRACT_MOTION_MS,
  applyRefractDocumentTheme,
  isRefractLayoutId,
  isRefractPaletteId,
  isRefractThemeMode,
  type RefractLayoutId,
} from './refract-theme.js';
import { REFRACT_STYLE_ID, REFRACT_STYLES_CSS } from './styles.js';

const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export interface RefractCrmWorkspaceProps {
  euId?: string;
  theme?: string;
  palette?: string;
  layout?: string;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  semanticContent?: SemanticContentPayload;
}

const ICON_PATHS = {
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  mail: 'M3 5h18v14H3z M3 6l9 7 9-7',
  calendar: 'M3 5h18v16H3z M7 3v4m10-4v4M3 10h18',
  check: 'm9 11 3 3 8-9m1 7v7H4V5h10',
  pipeline: 'M4 5h4v14H4z M10 5h4v10h-4z M16 5h4v7h-4z',
  filter: 'M3 5h18l-7 8v6l-4-2v-4z',
  users: 'M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM2 20a7 7 0 0 1 14 0m0-14a3 3 0 1 1 0 6m3 3a5 5 0 0 1 3 5',
  file: 'M6 3h9l5 5v13H6z M15 3v5h5M9 13h8m-8 4h8',
  chart: 'M4 5v14h16M8 15l4-5 3 3 5-7',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 5 5',
  download: 'M12 3v12m-4-4 4 4 4-4M4 18v2h16v-2',
  left: 'm15 6-6 6 6 6',
  right: 'm9 6 6 6-6 6',
  previous: 'm11 17-5-5 5-5m7 10-5-5 5-5',
  next: 'm13 17 5-5-5-5M6 17l5-5-5-5',
  phone: 'M8 3H4c0 9 7 16 16 16v-4l-4-2-2 2a13 13 0 0 1-5-5l2-2-3-5Z',
  hangup: 'M3 14v-3c5-5 13-5 18 0v3h-5v-3H8v3z',
  replay: 'M3 12a9 9 0 1 1 2.6 6.4M3 5v7h7',
} as const;

function Icon({ name, size = 18, solid = false }: { name: keyof typeof ICON_PATHS; size?: number; solid?: boolean }): React.ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={solid ? 'currentColor' : 'none'} stroke={solid ? 'none' : 'currentColor'} strokeWidth="1.65"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

function Avatar({ initials }: { initials: string }): React.ReactElement {
  return (
    <svg className="rf-avatar" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <text x="24" y="25" textAnchor="middle" dominantBaseline="central" fill="currentColor">{initials}</text>
    </svg>
  );
}

function Sparkline({ points, tone }: { points: readonly number[]; tone: 'coral' | 'cyan' | 'violet' }): React.ReactElement {
  const min = Math.min(...points);
  const range = Math.max(...points) - min || 1;
  const coordinates = points.map((value, index) => [2 + 64 * index / (points.length - 1), 24 - 20 * (value - min) / range] as const);
  const [lastX, lastY] = coordinates.at(-1)!;
  return (
    <svg className="rf-sparkline" viewBox="0 0 68 28" data-tone={tone} aria-hidden="true" focusable="false">
      <polyline points={coordinates.map(([x, y]) => `${x},${y}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lastX} cy={lastY} r="2.3" fill="#fff" stroke="currentColor" />
    </svg>
  );
}

function KpiStrip({ pipelineValue, reducedMotion, lowGpu }: {
  pipelineValue: number; reducedMotion: boolean; lowGpu: boolean;
}): React.ReactElement {
  const sheen = useGlassSheen(reducedMotion || lowGpu);
  const metrics = [
    { label: 'Won this month', value: '$229k', delta: '+12.2%', points: [18, 21, 19, 25, 29, 27, 34], tone: 'coral' },
    { label: 'Open pipeline', value: formatRefractCompactAmount(pipelineValue), delta: '+8.2%', points: [42, 46, 44, 51, 56, 58, 63], tone: 'cyan' },
    { label: 'Win rate', delta: '+3.3%' },
    { label: 'Leads this week', value: '14', delta: '+27.3%', points: [4, 9, 6, 11, 8, 12, 14], tone: 'violet' },
  ] as const;
  return (
    <section className="rf-kpis" data-eu-id="eu_L2_rf_kpi_strip" aria-label="Sales KPIs">
      {metrics.map((metric) => (
        <article key={metric.label} className="rf-kpi rf-glass" {...sheen}>
          <h2 className="rf-kpi-head">
            <span>{metric.label}</span>
            <span className="rf-chip" data-tone="positive">{metric.delta}</span>
          </h2>
          {'points' in metric ? <div className="rf-kpi-reading">
            <span className="rf-sr-only">{metric.value}</span>
            <div className="rf-reel" aria-hidden="true">
              {/* A null ID omits the primitive's standalone EU binding inside the KPI strip. */}
              <ExactGlyphReel euId={null!} value={metric.value} label={metric.label} fontSizePx={38}
                compact showControls={false} durationMs={180}
                reducedMotion={reducedMotion || metric.value.replace(/\D/g, '').length > 5} lowGpu={lowGpu} />
            </div>
            <Sparkline points={metric.points} tone={metric.tone} />
          </div> : <div className="rf-win-reading">
            <OrbitProgressArc className="rf-win-orbit" percent={36} size={68} strokeWidth={7}
              label="Win rate" valueColor="var(--rf-coral)" pointColor="#FFE1C8" />
            <p><strong>4</strong> deals won this quarter, <strong>18</strong> still open.</p>
          </div>}
        </article>
      ))}
    </section>
  );
}

function RevenueArea({ rows }: { rows: RefractRevenueSeries['rows'] }): React.ReactElement {
  const fillId = useId();
  const width = 600;
  const height = 170;
  const values = rows.flatMap(([, revenue, target]) => [revenue, target]);
  const top = Math.max(...values) * 1.12;
  const bottom = Math.min(...values) * .85;
  const x = (index: number) => index * width / (rows.length - 1);
  const y = (value: number) => (1 - (value - bottom) / (top - bottom)) * height;
  const path = (column: 1 | 2) => rows.map((row, index) => `${index === 0 ? 'M' : 'L'}${x(index)},${y(row[column])}`).join(' ');
  const actualPath = path(1);

  return (
    <figure className="rf-chart" aria-label="Closed-won revenue and target in thousands of dollars">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={fillId} x2="0" y2="1">
            <stop offset="0%" stopColor="var(--rf-coral)" stopOpacity="0.31" />
            <stop offset="100%" stopColor="var(--rf-coral)" stopOpacity="0.03" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((step) => (
          <path key={step} d={`M0 ${height * step / 3}h${width}`}
            stroke="var(--rf-border)" strokeOpacity=".58" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
        ))}
        <path d={`${actualPath} L${width},${height} L0,${height} Z`} fill={`url(#${fillId})`} />
        <path d={path(2)} fill="none" stroke="var(--rf-muted)" strokeOpacity=".72" strokeWidth="1.6" strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <path d={actualPath} fill="none" stroke="var(--rf-coral)" strokeWidth="2.7" vectorEffect="non-scaling-stroke"
          strokeLinecap="round" strokeLinejoin="round" />
        {rows.map(([period, revenue], index) => <circle key={period} cx={x(index)} cy={y(revenue)} r={index === rows.length - 1 ? 4.5 : 3.5}
          fill="var(--rf-coral)" stroke="#fff" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />)}
      </svg>
      <div className="rf-chart-periods">{rows.map(([period]) => <span key={period}>{period}</span>)}</div>
    </figure>
  );
}

function RevenueCard({ range, setRange, exportCsv, reducedMotion, overview = false }: {
  range: RefractRevenueRange; setRange: (range: RefractRevenueRange) => void;
  exportCsv: () => void; reducedMotion: boolean; overview?: boolean;
}): React.ReactElement {
  const sheen = useGlassSheen(reducedMotion);
  const series = REFRACT_REVENUE[range];
  const { revenueK, targetK } = summarizeRefractRevenue(series);
  const delta = 100 * (revenueK - targetK) / targetK;
  return (
    <article className="rf-panel rf-glass rf-revenue" data-eu-id={overview ? 'eu_L3_rf_revenue_chart' : undefined}
      data-eu-mutable={overview ? 'LOCKED' : undefined} data-range={range} {...sheen}>
      <header className="rf-card-head">
        <div>
          <h2>Revenue</h2>
          <p className="rf-caption">Closed-won against target</p>
        </div>
        <div className="rf-revenue-controls" id="rf-revenue-filters" data-eu-id={overview ? 'eu_L4_rf_rev_filter' : undefined}>
          <SlidingSegmentedControl options={REFRACT_REVENUE_RANGES} value={range} onChange={setRange}
            ariaLabel="Revenue period" reducedMotion={reducedMotion} />
          <button type="button" className="rf-button" onClick={exportCsv}><Icon name="download" size={15} /> CSV</button>
        </div>
      </header>
      <div className="rf-revenue-figure">
        <strong>{formatRefractCompactAmount(revenueK * 1000)}</strong>
        <span className="rf-chip" data-tone="positive">+{delta.toFixed(1)}%</span>
        <span className="rf-caption">vs. {formatRefractCompactAmount(targetK * 1000)} target</span>
      </div>
      <RevenueArea rows={series.rows} />
      <ul className="rf-series-legend" aria-label="Revenue chart legend"><li>Closed-won</li><li>Target</li></ul>
    </article>
  );
}

function TaskList({ limit, done, onToggle }: {
  limit?: number; done: ReadonlySet<string>; onToggle: (id: string) => void;
}): React.ReactElement {
  return (
    <ul className="rf-list">
      {REFRACT_TASKS.slice(0, limit ?? REFRACT_TASKS.length).map(({ id, label }) => (
        <li className="rf-list-item" key={id}>
          <label className="rf-task">
            <input type="checkbox" data-task={id} checked={done.has(id)} onChange={() => onToggle(id)} />
            <span>{label}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}

function toggleMembership(current: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(current);
  if (!next.delete(id)) next.add(id);
  return next;
}

const overviewOrder = {
  pipeline: ['kpi', 'middle', 'bottom'],
  focus: ['middle', 'kpi', 'bottom'],
  compact: ['kpi', 'bottom', 'middle'],
} as const;

const routeTitles: Record<RefractRoute, string> = {
  overview: 'Overview', inbox: 'Inbox', calendar: 'Calendar', tasks: 'Tasks', pipeline: 'Sales Pipeline',
  leads: 'Leads', contacts: 'Contacts', quotes: 'Quotes', reports: 'Reports',
};

const tabletRailQuery = '(min-width: 741px) and (max-width: 880px)';
const tabStops = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]';

type DialogMode = 'cmd' | 'deal';

const commands = [
  ...REFRACT_ROUTE_GROUPS.flatMap(({ label, routes }) => routes.map((item) => ({ ...item, group: label }))),
  { id: 'call', label: 'Open call desk', group: 'CALLS' },
  { id: 'range12', label: 'Switch revenue to 12M', group: 'REPORTS' },
  { id: 'csv', label: 'Download active revenue CSV', group: 'REPORTS' },
] as const;

export function RefractCrmWorkspace({
  euId = 'eu_L0_rf_workspace', theme: themeProp, palette: paletteProp, layout: layoutProp,
  reducedMotion: reducedMotionProp, lowGpu = false, semanticContent,
}: RefractCrmWorkspaceProps): React.ReactElement {
  const prefersReducedMotion = useReducedMotion();
  const reducedMotion = Boolean(reducedMotionProp) || prefersReducedMotion;
  const sheen = useGlassSheen(reducedMotion || lowGpu);
  const instanceId = useId();
  const theme = isRefractThemeMode(themeProp) ? themeProp : 'dark';
  const palette = isRefractPaletteId(paletteProp) ? paletteProp : 'prism-amber';
  const [layout, setLayout] = useState<RefractLayoutId>(isRefractLayoutId(layoutProp) ? layoutProp : 'pipeline');
  const [replay, setReplay] = useState(0);
  const [tabletRail, setTabletRail] = useState(false);
  const [collapsePreference, setCollapsePreference] = useState<boolean>();
  const [route, setRoute] = useState<RefractRoute>('overview');
  const [range, setRange] = useState<RefractRevenueRange>('12M');
  const [deals, setDeals] = useState(REFRACT_INITIAL_DEALS);
  const [doneTasks, setDoneTasks] = useState<ReadonlySet<string>>(() => new Set(['t1']));
  const [unread, setUnread] = useState<ReadonlySet<string>>(() => new Set(REFRACT_CONTACTS.map(({ id }) => id)));
  const [selectedMessage, setSelectedMessage] = useState<string>();
  const [calendarIndex, setCalendarIndex] = useState(0);
  const [qualified, setQualified] = useState<ReadonlySet<string>>(() => new Set());
  const [sentQuotes, setSentQuotes] = useState<ReadonlySet<string>>(() => new Set(['sofia']));
  const [contactIndex, setContactIndex] = useState(0);
  const [call, setCall] = useState({ active: false, completed: 0 });
  const [dialogMode, setDialogMode] = useState<DialogMode | null>(null);
  const [query, setQuery] = useState('');
  const [commandFocused, setCommandFocused] = useState(false);
  const [toast, setToast] = useState<{ message: string }>();

  const stageRef = useRef<HTMLElement>(null);
  const flipRectsRef = useRef<Map<string, DOMRect> | null>(null);
  const commandRef = useRef<HTMLButtonElement>(null);
  const callButtonRef = useRef<HTMLButtonElement>(null);
  const focusCallRef = useRef(false);
  const focusStageRef = useRef(false);
  const nextDealId = useRef(1);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogInputRef = useRef<HTMLInputElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const collapsed = collapsePreference ?? tabletRail;
  const taskSummary = `${doneTasks.size} of ${REFRACT_TASKS.length} done`;
  const awaitingLeads = REFRACT_LEADS.length - qualified.size;
  const contact = REFRACT_CONTACTS[contactIndex] ?? REFRACT_CONTACTS[0];
  const calendar = REFRACT_CALENDAR[calendarIndex] ?? REFRACT_CALENDAR[0];
  const message = REFRACT_CONTACTS.find(({ id }) => id === selectedMessage);
  const titleAtom = semanticContent?.narrativeAtoms?.['rf.narrative.stage_title'];
  const quotaAtom = semanticContent?.narrativeAtoms?.['rf.narrative.quota_summary'];
  const stageTitle = typeof titleAtom === 'string' && titleAtom.trim() ? titleAtom : REFRACT_STAGE_TITLE;
  const quotaSummary = typeof quotaAtom === 'string' && quotaAtom.trim() ? quotaAtom : REFRACT_QUOTA_SUMMARY;
  const matchingCommands = commands.filter(({ label, group }) => `${label} ${group}`.toLowerCase().includes(query.trim().toLowerCase()));

  useInsertionEffect(() => {
    if (typeof document === 'undefined' || document.getElementById(REFRACT_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = REFRACT_STYLE_ID;
    style.textContent = REFRACT_STYLES_CSS;
    document.head.prepend(style);
  }, []);

  useBrowserLayoutEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(tabletRailQuery);
    const sync = () => setTabletRail(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  const switchLayout = useCallback((next: RefractLayoutId) => {
    if (next === layout) return;
    const stage = stageRef.current;
    flipRectsRef.current = stage && !reducedMotion ? captureChildRects(stage) : null;
    setLayout(next);
  }, [layout, reducedMotion]);

  const lastLayoutProp = useRef(layoutProp);
  useEffect(() => {
    if (layoutProp === lastLayoutProp.current) return;
    lastLayoutProp.current = layoutProp;
    if (isRefractLayoutId(layoutProp)) switchLayout(layoutProp);
  }, [layoutProp, switchLayout]);

  useBrowserLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    applyRefractDocumentTheme(stage.ownerDocument, { theme, palette, layout });
    const first = flipRectsRef.current;
    flipRectsRef.current = null;
    if (!first) return;
    playFlipFromRects(stage, first, {
      durationMs: REFRACT_MOTION_MS,
      easingCssVar: '--rf-ease',
      reducedMotion,
    });
  }, [theme, palette, layout, reducedMotion]);

  useEffect(() => {
    const stage = stageRef.current;
    if (reducedMotion) cancelFlipAnimations(stage);
    return () => cancelFlipAnimations(stage);
  }, [reducedMotion, route]);

  useEffect(() => {
    if (!toast || typeof window === 'undefined') return;
    const timer = window.setTimeout(() => setToast(undefined), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const openDialog = useCallback((mode: DialogMode, trigger: HTMLElement | null) => {
    if (dialogRef.current?.open) return;
    returnFocusRef.current = trigger;
    setQuery('');
    setDialogMode(mode);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleShortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      const active = document.activeElement;
      openDialog('cmd', active instanceof HTMLElement && stageRef.current?.parentElement?.contains(active)
        ? active : commandRef.current);
    };
    document.addEventListener('keydown', handleShortcut);
    return () => document.removeEventListener('keydown', handleShortcut);
  }, [openDialog]);

  useBrowserLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (dialogMode && !dialog.open) {
      dialog.showModal();
      dialogInputRef.current?.focus();
    } else if (!dialogMode && dialog.open) {
      dialog.close();
      const trigger = returnFocusRef.current;
      returnFocusRef.current = null;
      (trigger?.isConnected ? trigger : commandRef.current)?.focus({ preventScroll: true });
    }
  }, [dialogMode]);

  useBrowserLayoutEffect(() => {
    if (route === 'overview' && focusCallRef.current) {
      focusCallRef.current = false;
      callButtonRef.current?.focus();
    }
    if (focusStageRef.current) {
      focusStageRef.current = false;
      stageRef.current?.focus({ preventScroll: true });
    }
  }, [route, dialogMode]);

  function handleDialogKey(event: React.KeyboardEvent<HTMLDialogElement>): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      setDialogMode(null);
      return;
    }
    if (event.key !== 'Tab') return;
    const dialog = event.currentTarget;
    const candidates = Array.from(dialog.querySelectorAll<HTMLElement>(tabStops)).filter(
      (element) => element.tabIndex >= 0 && element.getClientRects().length > 0,
    );
    const first = candidates[0];
    const last = candidates.at(-1);
    if (dialog.ownerDocument.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }

  function exportCsv(): void {
    const doc = stageRef.current?.ownerDocument;
    const view = doc?.defaultView;
    if (!doc || !view) return;
    const rows = ['Period,Revenue ($k),Target ($k)', ...REFRACT_REVENUE[range].rows.map((row) => row.join(','))];
    const href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }));
    const link = doc.createElement('a');
    link.href = href;
    link.download = `refract-revenue-${range.toLowerCase()}.csv`;
    doc.body.append(link);
    link.click();
    link.remove();
    view.setTimeout(() => URL.revokeObjectURL(href), 1000);
    setToast({ message: `Exported ${range} revenue CSV` });
  }

  function openCallDesk(index: number): void {
    setContactIndex(index);
    focusCallRef.current = true;
    setRoute('overview');
  }

  function executeCommand(id: (typeof commands)[number]['id']): void {
    setDialogMode(null);
    if (id === 'call') openCallDesk(contactIndex);
    else if (id === 'range12') { setRange('12M'); setRoute('reports'); }
    else if (id === 'csv') exportCsv();
    else setRoute(id);
  }

  function addDeal(event: React.FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get('deal') ?? '').trim();
    const amount = Number(data.get('amount'));
    if (!name || !Number.isFinite(amount) || amount <= 0) return;
    const newDeal: RefractDeal = { id: `new-${nextDealId.current++}`, name, amount, stage: 'Qualified', probability: 65 };
    setDeals((current) => [newDeal, ...current]);
    if (route !== 'overview') setRoute('pipeline');
    setDialogMode(null);
    setToast({ message: `${name} added to the pipeline` });
  }

  function moveDeal(id: string, nextStage: RefractDealStage): void {
    setDeals((current) => current.map((deal) => deal.id === id ? { ...deal, stage: nextStage } : deal));
  }

  function toggleTask(id: string): void {
    setDoneTasks((current) => toggleMembership(current, id));
  }

  const badges: Partial<Record<RefractRoute, number>> = {
    inbox: unread.size, tasks: REFRACT_TASKS.length - doneTasks.size, leads: awaitingLeads,
  };
  const groups: readonly DockRouteGroup[] = REFRACT_ROUTE_GROUPS.map(({ id, label, euId: groupEuId, routes }) => ({
    id, label, euId: groupEuId,
    items: routes.map(({ id: routeId, label: routeLabel, icon, euId: routeEuId }) => ({
      id: routeId, label: routeLabel, euId: routeEuId, icon: <Icon name={icon} />,
      badge: badges[routeId] || undefined, badgeTone: routeId === 'inbox' || routeId === 'tasks' ? 'hot' : 'neutral',
    })),
  }));

  const routeSummaries: Record<RefractRoute, string> = {
    overview: REFRACT_STAGE_SUBTITLE,
    inbox: `${unread.size} unread conversations`,
    calendar: 'Sales schedule · November 23–27, 2026',
    tasks: taskSummary,
    pipeline: `${deals.length} open deals`,
    leads: `${awaitingLeads} awaiting qualification`,
    contacts: `${REFRACT_CONTACTS.length} account contacts`,
    quotes: `${REFRACT_CONTACTS.length - sentQuotes.size} drafts · ${sentQuotes.size} sent`,
    reports: 'Revenue and target by period',
  };

  // The seeded opportunities are a subset of the opening pipeline total.
  const openingDealsValue = REFRACT_INITIAL_DEALS.reduce((total, deal) => total + deal.amount, 0);
  const pipelineValue = 846000 - openingDealsValue + deals.reduce((total, deal) => total + deal.amount, 0);
  const revenueProps = { range, setRange, exportCsv, reducedMotion };

  let routeView: React.ReactNode;
  switch (route) {
    case 'overview': {
      const bands = {
        kpi: <KpiStrip key="kpi" pipelineValue={pipelineValue} reducedMotion={reducedMotion} lowGpu={lowGpu} />,
        middle: (
          <section key="middle" className="rf-mid-band" data-eu-id="eu_L2_rf_mid_band" aria-label="Revenue and call desk">
            <RevenueCard {...revenueProps} overview />
            <article className="rf-panel rf-glass rf-dial" data-eu-id="eu_L3_rf_call_desk"
              data-state={call.active ? 'calling' : 'ready'} aria-label="Call desk" {...sheen}>
              <header className="rf-contact-name rf-dial-heading">
                <Avatar initials={contact.initials} />
                <div><h2>{contact.name}</h2><p>{contact.title}</p></div>
              </header>
              <p className="rf-dial-subject">{contact.subject}</p>
              <p className="rf-dial-context">{contact.deal}</p>
              <p className="rf-dial-next">{call.active ? 'In call' : `Up next · ${contactIndex + 1} of ${REFRACT_CONTACTS.length}`}</p>
              <div className="rf-dialer-controls" data-eu-id="eu_L4_rf_dialer_ctrl">
                <div className="rf-dialer-meta">
                  <span><strong>{Math.min(5, call.completed)}</strong> of 5 done</span><span>{contact.phone}</span>
                </div>
                <div className="rf-dial-buttons">
                  <button type="button" className="rf-button rf-icon-button" aria-label="Previous contact" disabled={call.active}
                    onClick={() => setContactIndex((index) => (index + REFRACT_CONTACTS.length - 1) % REFRACT_CONTACTS.length)}>
                    <Icon name="previous" />
                  </button>
                  <button type="button" className="rf-button rf-call" ref={callButtonRef} aria-pressed={call.active} aria-label={call.active ? 'End call' : 'Start call'}
                    onClick={() => {
                      setCall((current) => ({ active: !current.active, completed: current.completed + Number(current.active) }));
                      if (call.active) setToast({ message: `Call logged for ${contact.name}` });
                    }}>
                    <Icon name={call.active ? 'hangup' : 'phone'} size={20} solid />
                  </button>
                  <button type="button" className="rf-button rf-icon-button" aria-label="Next contact" disabled={call.active}
                    onClick={() => setContactIndex((index) => (index + 1) % REFRACT_CONTACTS.length)}>
                    <Icon name="next" />
                  </button>
                </div>
              </div>
            </article>
          </section>
        ),
        bottom: (
          <section key="bottom" className="rf-bottom-band" data-eu-id="eu_L2_rf_bottom_band" aria-label="Deals and tasks">
            <article className="rf-panel rf-glass" data-eu-id="eu_L3_rf_hot_deals" {...sheen}>
              <header className="rf-card-head">
                <div><h2>Hot deals</h2><p className="rf-caption">Highest win probability</p></div>
                <button type="button" className="rf-button" data-eu-id="eu_L4_rf_pipeline_route" onClick={() => {
                  focusStageRef.current = true;
                  setRoute('pipeline');
                }}>Pipeline <span aria-hidden="true">›</span></button>
              </header>
              <ul className="rf-list">
                {[...deals].sort((first, second) => second.probability - first.probability).slice(0, 3).map((deal) => (
                  <li key={deal.id} className="rf-list-item">
                    <div><strong>{deal.name}</strong><small>{deal.stage} · {deal.probability}%</small></div>
                    <data value={deal.amount}>{formatRefractAmount(deal.amount)}</data>
                  </li>
                ))}
              </ul>
            </article>
            <article className="rf-panel rf-glass" data-eu-id="eu_L3_rf_today_tasks" {...sheen}>
              <header className="rf-card-head">
                <div><h2>Today</h2><p className="rf-caption" aria-live="polite">{taskSummary}</p></div>
                <OrbitProgressArc percent={Math.round(100 * doneTasks.size / REFRACT_TASKS.length)} size={48} strokeWidth={4}
                  label="Tasks completed" valueColor="var(--rf-coral)" />
              </header>
              <TaskList limit={3} done={doneTasks} onToggle={toggleTask} />
            </article>
          </section>
        ),
      };
      routeView = overviewOrder[layout].map((band) => bands[band]);
      break;
    }
    case 'inbox':
      routeView = (
        <div className="rf-inbox">
          <section className="rf-panel rf-glass" {...sheen}>
            <h2>Conversations</h2>
            <div className="rf-list">
              {REFRACT_CONTACTS.map(({ id, name, subject }) => (
                <button key={id} type="button" className="rf-list-item" data-message={id} aria-pressed={selectedMessage === id}
                  onClick={() => {
                    setSelectedMessage(id);
                    setUnread((current) => new Set([...current].filter((unreadId) => unreadId !== id)));
                  }}>
                  <span><strong>{name}</strong><small>{subject}</small></span>
                  {unread.has(id) && <span className="rf-chip">Unread</span>}
                </button>
              ))}
            </div>
          </section>
          <section className="rf-panel rf-glass" aria-live="polite" {...sheen}>
            <h2>{message?.subject ?? 'Message'}</h2>
            {message ? <><p>{message.message}</p><p>{message.name} · {message.title}</p></> : <p>Select a conversation.</p>}
          </section>
        </div>
      );
      break;
    case 'calendar':
      routeView = (
        <section className="rf-panel rf-glass" {...sheen}>
          <h2>{calendar.day} · {calendar.sessions.length} scheduled</h2>
          <div className="rf-calendar-days" role="group" aria-label="Day of week">
            {REFRACT_CALENDAR.map(({ day, date }, index) => (
              <button key={date} type="button" className="rf-button" aria-pressed={calendarIndex === index}
                onClick={() => setCalendarIndex(index)}>{day}</button>
            ))}
          </div>
          <ul className="rf-list">
            {calendar.sessions.map(([time, title, account]) => (
              <li key={title} className="rf-list-item">
                <div><strong>{title}</strong><small>{account}</small></div>
                <time dateTime={`${calendar.date}T${time}`}>{time}</time>
              </li>
            ))}
          </ul>
        </section>
      );
      break;
    case 'tasks':
      routeView = <section className="rf-panel rf-glass" {...sheen}><h2>Sales follow-ups</h2><TaskList done={doneTasks} onToggle={toggleTask} /></section>;
      break;
    case 'pipeline':
      routeView = (
        <div className="rf-board" aria-label="Opportunity stages">
          {REFRACT_DEAL_STAGES.map((dealStage) => {
            const stageDeals = deals.filter((deal) => deal.stage === dealStage);
            return (
              <section className="rf-panel rf-glass" key={dealStage} data-deal-stage={dealStage} {...sheen}>
                <header className="rf-card-head"><h2>{dealStage}</h2><span className="rf-chip">{stageDeals.length}</span></header>
                {stageDeals.length ? (
                  <ul className="rf-list">
                    {stageDeals.map((deal) => (
                      <li key={deal.id} className="rf-list-item">
                        <div><strong>{deal.name}</strong><small>{formatRefractAmount(deal.amount)} · {deal.probability}% win probability</small></div>
                        <select className="rf-select" value={deal.stage} aria-label={`Stage for ${deal.name}`}
                          onChange={(event) => {
                            const next = REFRACT_DEAL_STAGES.find((stage) => stage === event.currentTarget.value);
                            if (next) moveDeal(deal.id, next);
                          }}>
                          {REFRACT_DEAL_STAGES.map((stage) => <option key={stage}>{stage}</option>)}
                        </select>
                      </li>
                    ))}
                  </ul>
                ) : <p className="rf-caption">No open deals</p>}
              </section>
            );
          })}
        </div>
      );
      break;
    case 'leads':
      routeView = (
        <section className="rf-panel rf-glass" {...sheen}>
          <h2>Lead queue</h2>
          <ul className="rf-list">
            {REFRACT_LEADS.map(({ id, name, opportunity }) => {
              const isQualified = qualified.has(id);
              const action = isQualified ? 'Reopen' : 'Qualify';
              return (
                <li key={id} className="rf-list-item">
                  <div><strong>{name}</strong><small>{opportunity} · {isQualified ? 'Qualified' : 'New'}</small></div>
                  <button type="button" className="rf-button" aria-label={`${action} ${name}`}
                    onClick={() => setQualified((current) => toggleMembership(current, id))}>{action}</button>
                </li>
              );
            })}
          </ul>
        </section>
      );
      break;
    case 'contacts':
      routeView = (
        <section className="rf-panel rf-glass" {...sheen}>
          <h2>Account directory</h2>
          <ul className="rf-list">
            {REFRACT_CONTACTS.map(({ id, initials, name, title, phone }, index) => (
              <li key={id} className="rf-list-item">
                <div className="rf-contact-name">
                  <Avatar initials={initials} /><div><strong>{name}</strong><small>{title}</small><small>{phone}</small></div>
                </div>
                <button type="button" className="rf-button" aria-label={`Open call desk for ${name}`}
                  disabled={call.active && index !== contactIndex} onClick={() => openCallDesk(index)}>
                  <Icon name="phone" size={15} /> Call desk
                </button>
              </li>
            ))}
          </ul>
        </section>
      );
      break;
    case 'quotes':
      routeView = (
        <section className="rf-panel rf-glass" {...sheen}>
          <h2>Account quotes</h2>
          <ul className="rf-list">
            {REFRACT_CONTACTS.map(({ id, name, subject, deal }) => {
              const sent = sentQuotes.has(id);
              const action = sent ? 'Reopen' : 'Mark sent';
              return (
                <li key={id} className="rf-list-item">
                  <div><strong>{subject}</strong><small>{name} · {deal}</small><small>{sent ? 'Sent' : 'Draft'}</small></div>
                  <button type="button" className="rf-button" aria-label={`${action} quote for ${name}`}
                    onClick={() => setSentQuotes((current) => toggleMembership(current, id))}>{action}</button>
                </li>
              );
            })}
          </ul>
        </section>
      );
      break;
    case 'reports':
      routeView = (
        <>
          <RevenueCard {...revenueProps} />
          <section className="rf-panel rf-glass" {...sheen}>
            <h2 id="rf-report-title">{range} breakdown</h2>
            <table className="rf-report-table" aria-labelledby="rf-report-title">
              <thead><tr><th scope="col">Period</th><th scope="col">Closed-won ($k)</th><th scope="col">Target ($k)</th></tr></thead>
              <tbody>{REFRACT_REVENUE[range].rows.map(([period, actual, target]) => (
                <tr key={period}><th scope="row">{period}</th><td>{actual}</td><td>{target}</td></tr>
              ))}</tbody>
            </table>
          </section>
        </>
      );
      break;
  }

  const dialogOpen = dialogMode !== null;
  const collapseLabel = collapsed ? 'Expand navigation' : 'Collapse navigation';

  return (
    <div className="rf-shell" data-eu-id={euId} data-theme={theme} data-palette={palette} data-reduced-motion={reducedMotion} data-low-gpu={lowGpu}>
      <a className="rf-sr-only rf-skip" href="#rf-stage">Skip to workspace</a>
      <div className="rf-room">
        <RefractiveGlassDock euId="eu_L1_rf_nav_dock" navEuId="eu_L2_rf_route_dock" className="rf-dock"
          groups={groups} activeRouteId={route} onSelectRoute={(id) => { if (isRefractRoute(id)) setRoute(id); }}
          mode="collapsible-sidebar" collapsed={collapsed} physics={{ kernel: 'gaussian', radiusPx: 40, maxScale: 1.36 }}
          reducedMotion={reducedMotion} lowGpu={lowGpu} ariaLabel="Sales routes"
          brandEuId="eu_L2_rf_brand_head" brandSlot={(
            <div className="rf-brand-head">
              <div className="rf-brand" data-eu-id="eu_L3_rf_brand_prism" title="Refract CRM">
                <svg className="rf-prism" viewBox="0 0 36 36" aria-hidden="true" focusable="false">
                  <path d="m18 10 7.5 13h-15Z" fill="color-mix(in srgb, currentColor 28%, transparent)"
                    stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                </svg>
                <span className="rf-brand-copy"><strong>Refract</strong></span>
                <span className="rf-brand-tag">CRM</span>
              </div>
              <button type="button" className="kw-rg-dock-action kw-rg-dock-toggle rf-collapse"
                data-eu-id="eu_L3_rf_rail_collapse" data-state={collapsed ? 'collapsed' : 'expanded'} aria-expanded={!collapsed}
                aria-label={collapseLabel} title={collapseLabel} onClick={() => setCollapsePreference(!collapsed)}>
                <Icon name={collapsed ? 'right' : 'left'} />
              </button>
            </div>
          )}
          footerEuId="eu_L2_rf_sidebar_footer" footerSlot={(
            <div className="rf-rail-meta">
              <div className="rf-quota" data-eu-id="eu_L3_rf_quota_card">
                <div className="rf-quota-title"><span className="rf-quota-label">Q4 quota</span><strong>92%</strong></div>
                <progress value={92} max={100} aria-label="Q4 sales quota" />
                <small className="rf-quota-caption">{quotaSummary}</small>
              </div>
              <div className="rf-profile" data-eu-id="eu_L3_rf_profile_row" role="group" aria-label="Leah Moreno, Head of Sales" title="Leah Moreno">
                <Avatar initials="LM" /><span className="rf-profile-copy"><strong>Leah Moreno</strong><small>Head of Sales</small></span>
              </div>
            </div>
          )} />

        <main ref={stageRef} id="rf-stage" className="rf-stage" data-eu-id="eu_L1_rf_stage" data-state={route}
          data-layout={layout} aria-labelledby="rf-stage-title" tabIndex={-1}>
          <header className="rf-topbar rf-glass" data-eu-id="eu_L2_rf_topbar" {...sheen}>
            <div className="rf-greeting" data-eu-id="eu_L3_rf_greeting">
              <h1 id="rf-stage-title">{route === 'overview' ? stageTitle : routeTitles[route]}</h1>
              <p>{routeSummaries[route]}</p>
            </div>
            <div className="rf-top-tools">
              <button type="button" id="rf-cmd-trigger" className="rf-button rf-command" ref={commandRef}
                data-eu-id="eu_L3_rf_cmd_trigger" data-focused={commandFocused} aria-haspopup="dialog"
                aria-expanded={dialogMode === 'cmd'} aria-controls={`${instanceId}-dialog`}
                aria-keyshortcuts="Control+K Meta+K" onFocus={() => setCommandFocused(true)} onBlur={() => setCommandFocused(false)}
                onClick={(event) => openDialog('cmd', event.currentTarget)}>
                <span><Icon name="search" size={14} /> Search or jump to...</span><kbd aria-hidden="true">⌘K</kbd>
              </button>
              <div className="rf-actions" data-eu-id="eu_L3_rf_top_actions">
                <button type="button" className="rf-button rf-replay" onClick={() => setReplay((value) => value + 1)}><Icon name="replay" size={15} />Replay</button>
                <button type="button" className="rf-button rf-primary" aria-haspopup="dialog" aria-controls={`${instanceId}-dialog`}
                  aria-expanded={dialogMode === 'deal'} onClick={(event) => openDialog('deal', event.currentTarget)}>+ New deal</button>
              </div>
            </div>
          </header>
          {route === 'overview' ? routeView : <div className="rf-route-view" data-flip-id="route-view">{routeView}</div>}
        </main>
      </div>

      {replay > 0 && !reducedMotion && !lowGpu && <span key={replay} className="rf-replay-light" aria-hidden="true" />}
      <dialog ref={dialogRef} id={`${instanceId}-dialog`} className="rf-dialog" data-eu-id="eu_L1_rf_dialog"
        data-state={dialogOpen ? 'open' : 'closed'} data-mode={dialogMode ?? undefined} aria-labelledby={`${instanceId}-dialog-title`}
        onKeyDown={handleDialogKey} onCancel={(event) => { event.preventDefault(); setDialogMode(null); }}>
        <header className="rf-card-head">
          <h2 id={`${instanceId}-dialog-title`}>{dialogMode === 'deal' ? 'Create a deal' : 'Command & Quick Jump'}</h2>
          <button type="button" className="rf-button" onClick={() => setDialogMode(null)}>Close</button>
        </header>
        {dialogMode === 'cmd' && (
          <div className="rf-dialog-body">
            <label>
              Search commands
              <input type="search" id="rf-command-input" ref={dialogInputRef} value={query} onChange={(event) => setQuery(event.currentTarget.value)}
                onKeyDown={(event) => {
                  const first = matchingCommands[0];
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing && first) {
                    event.preventDefault();
                    executeCommand(first.id);
                  }
                }} />
            </label>
            {matchingCommands.length ? (
              <ul className="rf-command-list">
                {matchingCommands.map(({ id, label, group }) => (
                  <li key={id}>
                    <button type="button" className="rf-list-item" onClick={() => executeCommand(id)}>
                      <span>{label}</span><small>{group}</small>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p role="status">No matching commands</p>}
          </div>
        )}
        {dialogMode === 'deal' && (
          <form className="rf-dialog-body" onSubmit={addDeal}>
            <label>Account & opportunity<input name="deal" ref={dialogInputRef} required maxLength={100} pattern={'.*\\S.*'} /></label>
            <label>Amount (USD)<input type="number" name="amount" required min="0.01" step="0.01" /></label>
            <button type="submit" className="rf-button rf-primary">Add to pipeline</button>
          </form>
        )}
      </dialog>
      <div className="rf-toast" data-eu-id="eu_L1_rf_toast" data-state={toast ? 'open' : 'closed'} role="status" aria-live="polite" aria-atomic="true">
        {toast && <span>{toast.message}</span>}
      </div>
    </div>
  );
}

export default RefractCrmWorkspace;
