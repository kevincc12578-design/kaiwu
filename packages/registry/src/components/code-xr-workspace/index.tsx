import React, { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { OrbitProgressArc, RefractiveGlassDock, SlidingSegmentedControl } from '../refractive-glass-dock/index.js';
import {
  CODE_XR_ACTIVITY,
  CODE_XR_CHANNELS,
  CODE_XR_EVENTS,
  CODE_XR_GLYPHS,
  CODE_XR_MESSAGES,
  CODE_XR_NARRATIVE,
  CODE_XR_NOTICES,
  CODE_XR_QUICK_ACTIONS,
  CODE_XR_RANGES,
  CODE_XR_ROSTER,
  CODE_XR_ROUTE_GROUPS,
  CODE_XR_ROUTES,
  CODE_XR_SPRINT,
  CODE_XR_WEEK,
  codeXrRevenueSeries,
  formatCodeXrCompactUsd,
  formatCodeXrUsd,
  type CodeXrDeal,
  type CodeXrEvent,
  type CodeXrGlyph,
  type CodeXrMonth,
  type CodeXrPerson,
  type CodeXrQuickActionId,
  type CodeXrRangeId,
  type CodeXrRouteId,
} from './code-xr-data.js';
import {
  CODE_XR_LAYOUTS,
  CODE_XR_PALETTES,
  CODE_XR_PALETTE_ORDER,
  applyCodeXrDocumentTheme,
  isCodeXrLayoutId,
  isCodeXrPaletteId,
  isCodeXrThemeMode,
  type CodeXrLayoutId,
  type CodeXrPaletteId,
  type CodeXrThemeMode,
} from './code-xr-theme.js';
import { CODE_XR_STYLES_CSS } from './styles.js';

const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const SEARCH_SELECTOR = '[data-eu-id="eu_L2_cx_search_orb"]';
const STORAGE_KEY = 'code-xr-glass-workspace-v1';
const LAYOUT_IDS = Object.keys(CODE_XR_LAYOUTS).filter(isCodeXrLayoutId);

export interface CodeXrWorkspaceProps {
  readonly euId?: string;
  readonly theme?: string;
  readonly palette?: string;
  readonly layout?: string;
  readonly reducedMotion?: boolean;
  readonly lowGpu?: boolean;
  readonly semanticContent?: SemanticContentPayload;
}

interface WorkspaceRecords {
  readonly deals: readonly CodeXrDeal[];
  readonly invites: readonly string[];
  readonly readNotices: boolean;
  readonly readInbox: readonly string[];
}

const INITIAL_RECORDS: WorkspaceRecords = { deals: [], invites: [], readNotices: false, readInbox: [] };

type DialogPanel =
  | { kind: 'search' | 'deal' | 'invite' }
  | { kind: 'detail'; title: string; content: React.ReactNode };

function readRecords(storage: Storage): WorkspaceRecords {
  const source: Partial<WorkspaceRecords> | null = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null');
  if (!source) return INITIAL_RECORDS;
  return {
    deals: Array.isArray(source.deals) ? source.deals.filter((deal) =>
      deal && typeof deal.name === 'string' && Number.isFinite(deal.amount) && deal.amount > 0) : [],
    invites: Array.isArray(source.invites) ? source.invites.filter((entry) => typeof entry === 'string') : [],
    readNotices: source.readNotices === true,
    readInbox: Array.isArray(source.readInbox) ? source.readInbox.filter((entry) => typeof entry === 'string') : [],
  };
}

function narrativeText(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function Glyph({ name, size = 17 }: { name: CodeXrGlyph; size?: number }): React.ReactElement {
  return (
    <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={CODE_XR_GLYPHS[name]} />
    </svg>
  );
}

function Avatar({ initials, color }: Pick<CodeXrPerson, 'initials' | 'color'>): React.ReactElement {
  return (
    <svg className="cx-avatar" aria-hidden="true" focusable="false" viewBox="0 0 36 36">
      <circle cx="18" cy="18" r="18" fill={color} />
      <path d="M0 30 36 9v27H0Z" fill="#ffffff18" />
      <text x="18" y="19" textAnchor="middle" dominantBaseline="middle">{initials}</text>
    </svg>
  );
}

function ActionButton({
  icon, variant = 'soft', children, ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: CodeXrGlyph;
  variant?: 'soft' | 'primary' | 'outline';
}): React.ReactElement {
  return (
    <button type="button" className={`cx-button cx-button--${variant}`} {...props}>
      {icon && <Glyph name={icon} size={15} />}{children}
    </button>
  );
}

function DetailList({ items }: { items: readonly { title: string; detail: string }[] }): React.ReactElement {
  return (
    <ul className="cx-list">
      {items.map(({ title, detail }) => (
        <li className="cx-list-row" key={title}><div><strong>{title}</strong><small>{detail}</small></div></li>
      ))}
    </ul>
  );
}

function SprintCard({ showSprint, invite, showPerson }: {
  showSprint: React.MouseEventHandler<HTMLButtonElement>;
  invite: React.MouseEventHandler<HTMLButtonElement>;
  showPerson: (person: CodeXrPerson, trigger: HTMLElement) => void;
}): React.ReactElement {
  const sprint = CODE_XR_SPRINT;
  return (
    <article className="cx-card cx-sprint" data-eu-id="eu_L3_cx_sprint_hero" aria-labelledby="cx-sprint-title">
      <div>
        <div className="cx-sprint-tag"><strong>{sprint.title}</strong><span>{sprint.onlineCount} 位成员在线</span></div>
        <h2 id="cx-sprint-title">团队本周交付进展</h2>
        <p>本期已交付 {sprint.progress}%，{sprint.releaseCount} 个版本待发布。</p>
        <dl className="cx-sprint-stats" data-eu-id="eu_L4_cx_sprint_stats">
          {sprint.stats.map(({ value, label }) => <div key={label}><dt>{value}</dt><dd>{label}</dd></div>)}
        </dl>
        <div className="cx-sprint-actions">
          <ActionButton icon="arrow" onClick={showSprint}>查看冲刺</ActionButton>
          <ActionButton icon="plus" variant="outline" onClick={invite}>添加成员</ActionButton>
        </div>
      </div>
      <div className="cx-orbit-wrap">
        <OrbitProgressArc
          euId="eu_L4_cx_orbit_wheel" percent={sprint.progress} size={152} strokeWidth={7}
          label="冲刺交付进度" caption="已交付"
          trackColor="color-mix(in srgb, var(--cx-accent-ink) 26%, transparent)"
          valueColor="var(--cx-accent-ink)"
        />
        {CODE_XR_ROSTER.slice(0, sprint.onlineCount).map((person) => (
          <button key={person.name} type="button" className="cx-orbit-person" title={person.name}
            aria-label={`${person.name}，${person.role}`} onClick={(event) => showPerson(person, event.currentTarget)}>
            <Avatar {...person} />
          </button>
        ))}
      </div>
    </article>
  );
}

function CalendarCard({ day, selectDay, showEvent, calendarAction, onSchedule }: {
  day: number;
  selectDay: (day: number) => void;
  showEvent: (event: CodeXrEvent, trigger: HTMLElement) => void;
  calendarAction: () => void;
  onSchedule: boolean;
}): React.ReactElement {
  const events = CODE_XR_EVENTS.filter((event) => event.day === day);
  const actionLabel = onSchedule ? '回到 11 月 9 日' : '打开完整日程';
  return (
    <article className="cx-card cx-calendar" data-eu-id="eu_L3_cx_studio_calendar">
      <div className="cx-calendar-heading">
        <time className="cx-calendar-date" dateTime={`2026-11-${String(day).padStart(2, '0')}`}>
          {String(day).padStart(2, '0')}
        </time>
        <div><h2>工作室周历</h2><p className="cx-meta">2026 年 11 月 · {events.length} 项日程</p></div>
        <button type="button" className="cx-icon-button" aria-label={actionLabel} title={actionLabel} onClick={calendarAction}>
          <Glyph name="calendar" />
        </button>
      </div>
      <div className="cx-week-picker" data-eu-id="eu_L4_cx_week_picker" role="group" aria-label="11 月 9 日当周">
        {CODE_XR_WEEK.map(({ day: date, label }) => (
          <button type="button" className="cx-day" key={date} aria-label={`11 月 ${date} 日`} aria-pressed={date === day}
            data-has-event={CODE_XR_EVENTS.some((event) => event.day === date)} onClick={() => selectDay(date)}>
            <span>{label}</span><b>{date}</b>
          </button>
        ))}
      </div>
      <div className="cx-event-list" aria-live="polite" data-eu-id="eu_L4_cx_event_list">
        {events.length === 0 && <p className="cx-meta">当日暂无安排。</p>}
        {events.map((event) => (
          <button type="button" className="cx-event" key={event.title} onClick={(click) => showEvent(event, click.currentTarget)}>
            <time dateTime={event.time}>{event.time}</time>
            <span><strong>{event.title}</strong><small>{event.location}</small></span>
          </button>
        ))}
      </div>
    </article>
  );
}

function KpiStrip({ deals, revenue, reducedMotion, lowGpu }: {
  deals: number;
  revenue: number;
  reducedMotion: boolean;
  lowGpu: boolean;
}): React.ReactElement {
  const metrics = [
    { icon: 'people', label: '活跃成员', value: '128', detail: '24 人在线', delta: '↑ 12%' },
    { icon: 'briefcase', label: '跟进中商机', value: String(49 + deals), detail: '管线总额 $4.8M', delta: '↑ 8%' },
    {
      icon: 'coin', label: '本月营收', value: revenue >= 1_000_000 ? formatCodeXrCompactUsd(revenue) : formatCodeXrUsd(revenue),
      detail: '上月营收 $44.7K', delta: `${revenue < 44_700 ? '↓' : '↑'} ${Math.abs((revenue / 44_700 - 1) * 100).toFixed(0)}%`,
    },
    { icon: 'server', label: '系统可用性', value: '99.96%', detail: '近 30 天', delta: '↑ 0.4%' },
  ] as const;

  return (
    <section className="cx-kpi-strip" data-eu-id="eu_L2_cx_kpi_strip" aria-label="核心经营指标">
      {metrics.map(({ icon, label, value, detail, delta }) => (
        <article className="cx-card" key={label}>
          <div className="cx-kpi-head"><span className="cx-icon-tile"><Glyph name={icon} /></span><strong>{label}</strong></div>
          <div className="cx-kpi-reel">
            {/* A null DOM attribute leaves selection on the containing KPI EU. */}
            <ExactGlyphReel euId={null!} value={value} label={label} compact showControls={false}
              fontSizePx={30} reducedMotion={reducedMotion} lowGpu={lowGpu} />
          </div>
          <div className="cx-kpi-foot"><span className="cx-meta">{detail}</span><b>{delta}</b></div>
        </article>
      ))}
    </section>
  );
}

function RevenueChart({ series, range, setRange, reducedMotion, addDeal, showMonth }: {
  series: readonly CodeXrMonth[];
  range: CodeXrRangeId;
  setRange: (next: CodeXrRangeId) => void;
  reducedMotion: boolean;
  addDeal: React.MouseEventHandler<HTMLButtonElement>;
  showMonth: (month: CodeXrMonth, trigger: HTMLElement) => void;
}): React.ReactElement {
  const totalProfit = series.reduce((total, { profit }) => total + profit, 0);
  const ceiling = Math.max(60_000, Math.ceil(Math.max(...series.map(({ profit }) => profit)) / 20_000) * 20_000);
  return (
    <article className="cx-card cx-revenue-chart" data-eu-id="eu_L3_cx_revenue_chart">
      <div className="cx-chart-header">
        <div><h2>营收趋势</h2><p className="cx-meta">近 {range.slice(0, -1)} 个月累计利润 {formatCodeXrCompactUsd(totalProfit)}</p></div>
        <div className="cx-chart-controls">
          <SlidingSegmentedControl options={CODE_XR_RANGES} value={range} onChange={setRange}
            euId="eu_L4_cx_range_segments" ariaLabel="统计周期" reducedMotion={reducedMotion} />
          <ActionButton variant="primary" icon="plus" onClick={addDeal}>录入商机</ActionButton>
        </div>
      </div>
      <div className="cx-chart-legend"><span><i className="cx-key" />利润</span><span><i className="cx-key cx-key--cost" />成本</span></div>
      <div className="cx-bars" data-eu-id="eu_L4_cx_dual_bars" data-range={range} aria-label="各月利润与成本">
        <div className="cx-bar-axis" aria-hidden="true">
          {[1, 0.75, 0.5, 0.25, 0].map((tick) => <span key={tick}>{formatCodeXrCompactUsd(ceiling * tick)}</span>)}
        </div>
        <div className="cx-bar-list">
          {series.map((month) => {
            const { label, profit, cost } = month;
            return (
              <button type="button" className="cx-bar-group" key={label}
                aria-label={`${label} 月利润 ${formatCodeXrUsd(profit)}，成本 ${formatCodeXrUsd(cost)}`}
                title={`${label} 月 · 利润 ${formatCodeXrCompactUsd(profit)} · 成本 ${formatCodeXrCompactUsd(cost)}`}
                onClick={(event) => showMonth(month, event.currentTarget)}>
                <span className="cx-bar-pair" aria-hidden="true">
                  <i style={{ height: `${100 * profit / ceiling}%` }} /><i style={{ height: `${100 * cost / ceiling}%` }} />
                </span>
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </article>
  );
}

function ChannelDonut(): React.ReactElement {
  const total = CODE_XR_CHANNELS.reduce((sum, { value }) => sum + value, 0);
  let cumulative = 0;
  const stops = CODE_XR_CHANNELS.map(({ value, color }) => {
    const start = cumulative;
    cumulative += value;
    return `${color} ${100 * start / total}% ${100 * cumulative / total}%`;
  });
  return (
    <article className="cx-card cx-donut-card" data-eu-id="eu_L3_cx_channel_donut">
      <h2>各渠道营收分布</h2><p className="cx-meta">近 6 个月 · 美元</p>
      <div className="cx-donut-body">
        <div className="cx-donut" style={{ backgroundImage: `conic-gradient(${stops.join(', ')})` }}>
          <div><b>{formatCodeXrCompactUsd(total)}</b><span className="cx-meta">总营收</span></div>
        </div>
        <ul className="cx-donut-keys">
          {CODE_XR_CHANNELS.map(({ label, value, color }) => (
            <li key={label}><i className="cx-key" style={{ backgroundColor: color }} /><span>{label}</span><strong>{formatCodeXrCompactUsd(value)}</strong></li>
          ))}
        </ul>
      </div>
    </article>
  );
}

export function CodeXrWorkspace({
  euId = 'eu_L0_cx_workspace',
  theme: themeProp = 'light',
  palette: paletteProp = 'terracotta-glass',
  layout: layoutProp = 'studio',
  reducedMotion: reducedMotionProp,
  lowGpu = false,
  semanticContent,
}: CodeXrWorkspaceProps = {}): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const [theme, setTheme] = useState<CodeXrThemeMode>(isCodeXrThemeMode(themeProp) ? themeProp : 'light');
  const [palette, setPalette] = useState<CodeXrPaletteId>(isCodeXrPaletteId(paletteProp) ? paletteProp : 'terracotta-glass');
  const [layout, setLayout] = useState<CodeXrLayoutId>(isCodeXrLayoutId(layoutProp) ? layoutProp : 'studio');
  const [route, setRoute] = useState<CodeXrRouteId>('dashboard');
  const [tablet, setTablet] = useState(false);
  const [collapsePreference, setCollapsePreference] = useState<boolean>();
  const [day, setDay] = useState(9);
  const [range, setRange] = useState<CodeXrRangeId>('6M');
  const [records, setRecords] = useState(INITIAL_RECORDS);
  const [dialog, setDialog] = useState<DialogPanel | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<{ text: string } | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogCloseRef = useRef<HTMLButtonElement>(null);
  const collapseRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const firstRectsRef = useRef<Map<string, DOMRect> | null>(null);
  const previousProps = useRef({ themeProp, paletteProp, layoutProp });

  const collapsed = collapsePreference ?? tablet;
  const collapseLabel = collapsed ? '展开侧栏' : '收起侧栏';
  const dialogOpen = dialog !== null;
  const notices = records.readNotices ? 0 : CODE_XR_NOTICES.length;
  const unread = CODE_XR_MESSAGES.filter(({ id }) => !records.readInbox.includes(id)).length;
  const series = codeXrRevenueSeries(range, records.deals);
  const revenue = series.at(-1)!.profit;

  useInsertionEffect(() => {
    if (typeof document === 'undefined' || document.getElementById('kaiwu-code-xr-styles')) return;
    if (document.defaultView?.getComputedStyle(document.documentElement).getPropertyValue('--cx-bg').trim()) return;
    const style = document.createElement('style');
    style.id = 'kaiwu-code-xr-styles';
    style.textContent = CODE_XR_STYLES_CSS;
    document.head.prepend(style);
  }, []);

  useBrowserLayoutEffect(() => {
    const view = rootRef.current?.ownerDocument.defaultView;
    if (typeof view?.matchMedia !== 'function') return;
    const media = view.matchMedia('(min-width: 741px) and (max-width: 900px)');
    const sync = () => setTablet(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    try {
      const storage = rootRef.current?.ownerDocument.defaultView?.localStorage;
      if (storage) setRecords(readRecords(storage));
    } catch {
      // Browser policy can deny storage in an embedded or offline document.
    }
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  const switchLayout = useCallback((next: CodeXrLayoutId) => {
    if (next === layout) return;
    const stage = stageRef.current;
    firstRectsRef.current = stage && !reducedMotion ? captureChildRects(stage) : null;
    setLayout(next);
  }, [layout, reducedMotion]);

  useBrowserLayoutEffect(() => {
    const previous = previousProps.current;
    if (themeProp !== previous.themeProp && isCodeXrThemeMode(themeProp)) setTheme(themeProp);
    if (paletteProp !== previous.paletteProp && isCodeXrPaletteId(paletteProp)) setPalette(paletteProp);
    if (layoutProp !== previous.layoutProp && isCodeXrLayoutId(layoutProp)) switchLayout(layoutProp);
    previousProps.current = { themeProp, paletteProp, layoutProp };
  }, [themeProp, paletteProp, layoutProp, switchLayout]);

  useBrowserLayoutEffect(() => {
    const stage = stageRef.current;
    if (stage) applyCodeXrDocumentTheme(stage.ownerDocument, { theme, palette, layout });
  }, [theme, palette, layout]);

  useBrowserLayoutEffect(() => {
    const stage = stageRef.current;
    const firstRects = firstRectsRef.current;
    firstRectsRef.current = null;
    if (reducedMotion) cancelFlipAnimations(stage);
    if (stage && firstRects) {
      playFlipFromRects(stage, firstRects, { durationMs: 420, easingCssVar: '--cx-ease', reducedMotion });
    }
  }, [layout, reducedMotion]);

  useEffect(() => {
    const stage = stageRef.current;
    return () => cancelFlipAnimations(stage);
  }, []);

  const openDialog = useCallback((panel: DialogPanel, trigger?: HTMLElement | null) => {
    returnFocusRef.current = trigger ?? headingRef.current;
    setDialog(panel);
  }, []);

  const openSearch = useCallback(() => {
    setSearchQuery('');
    openDialog({ kind: 'search' }, rootRef.current?.querySelector<HTMLButtonElement>(SEARCH_SELECTOR));
  }, [openDialog]);

  useEffect(() => {
    const doc = rootRef.current?.ownerDocument;
    if (!doc) return;
    const onShortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k' || dialogRef.current?.open) return;
      event.preventDefault();
      openSearch();
    };
    doc.addEventListener('keydown', onShortcut);
    return () => doc.removeEventListener('keydown', onShortcut);
  }, [openSearch]);

  useBrowserLayoutEffect(() => {
    const root = rootRef.current;
    const element = dialogRef.current;
    if (!root || !element) return;
    const nav = root.querySelector<HTMLElement>('nav[data-eu-id="eu_L2_cx_route_dock"]');
    if (nav?.id) collapseRef.current?.setAttribute('aria-controls', nav.id);
    const trigger = root.querySelector<HTMLButtonElement>(SEARCH_SELECTOR);
    trigger?.setAttribute('aria-haspopup', 'dialog');
    trigger?.setAttribute('aria-controls', element.id);
    trigger?.setAttribute('aria-expanded', String(dialog?.kind === 'search'));

    if (dialog) {
      if (!element.open) {
        if (typeof element.showModal === 'function') element.showModal();
        else element.setAttribute('open', '');
      }
      (element.querySelector('input') ?? dialogCloseRef.current)?.focus({ preventScroll: true });
    } else {
      if (element.open && typeof element.close === 'function') element.close();
      else element.removeAttribute('open');
      const returnTo = returnFocusRef.current;
      returnFocusRef.current = null;
      if (returnTo?.isConnected) returnTo.focus({ preventScroll: true });
      else if (returnTo) headingRef.current?.focus({ preventScroll: true });
    }
  }, [dialog]);

  function onDialogKeyDown(event: React.KeyboardEvent<HTMLDialogElement>): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      setDialog(null);
      return;
    }
    if (event.key !== 'Tab') return;
    const panel = event.currentTarget;
    const items = Array.from(panel.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]',
    )).filter((item) => item.tabIndex >= 0 && item.getClientRects().length > 0);
    const first = items[0];
    const last = items.at(-1);
    const active = panel.ownerDocument.activeElement;
    if (event.shiftKey ? active === first || !panel.contains(active) : active === last || !panel.contains(active)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }

  function updateRecords(next: WorkspaceRecords): void {
    setRecords(next);
    try {
      rootRef.current?.ownerDocument.defaultView?.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // In documents without storage, records are still available for workspace export.
    }
  }

  function showDetail(title: string, content: React.ReactNode, trigger: HTMLElement): void {
    openDialog({ kind: 'detail', title, content }, trigger);
  }

  function showPerson(person: CodeXrPerson, trigger: HTMLElement): void {
    showDetail(person.name, <div className="cx-list-row"><Avatar {...person} /><div>{person.role}<small>Code XR 创意工作室</small></div></div>, trigger);
  }

  function showEvent(event: CodeXrEvent, trigger: HTMLElement): void {
    showDetail(event.title, <><p className="cx-meta">11 月 {event.day} 日 · {event.time} · {event.location}</p><p>{event.detail}</p></>, trigger);
  }

  function showMonth(month: CodeXrMonth, trigger: HTMLElement): void {
    showDetail(`${month.label} 月营收明细`, <DetailList items={[
      { title: '利润', detail: formatCodeXrUsd(month.profit) },
      { title: '成本', detail: formatCodeXrUsd(month.cost) },
    ]} />, trigger);
  }

  function exportFile(kind: 'download' | 'backup'): void {
    const doc = rootRef.current?.ownerDocument;
    const view = doc?.defaultView;
    if (!doc || !view) return;
    const csv = kind === 'download';
    const name = csv ? `code-xr-revenue-${range.toLowerCase()}.csv` : 'code-xr-workspace.json';
    const content = csv
      ? '\ufeff月份,利润(USD),成本(USD)\n' + series.map(({ label, profit, cost }) => `${label}月,${profit},${cost}`).join('\n') + '\n'
      : JSON.stringify({ workspace: 'Code XR', ...records }, null, 2);
    const url = view.URL.createObjectURL(new Blob([content], { type: csv ? 'text/csv;charset=utf-8' : 'application/json' }));
    const link = doc.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    view.setTimeout(() => view.URL.revokeObjectURL(url), 1000);
    setToast({ text: csv ? '营收报表下载已开始' : '工作区备份下载已开始' });
  }

  function jumpFromDialog(next: CodeXrRouteId): void {
    returnFocusRef.current = headingRef.current;
    setRoute(next);
    setDialog(null);
  }

  function runQuickAction(action: CodeXrQuickActionId, trigger: HTMLElement): void {
    switch (action) {
      case 'download':
      case 'backup':
        exportFile(action);
        break;
      case 'requests':
        showDetail('创意请求列表', <DetailList items={[
          { title: '设计创意需求', detail: '6 项待处理' },
          { title: '待上线项目', detail: '3 个项目' },
        ]} />, trigger);
        break;
      case 'pay':
        showDetail('团队薪资汇总', <><p>{CODE_XR_ROSTER.length} 位工作室成员</p>
          <ActionButton icon="people" onClick={() => jumpFromDialog('team')}>查看团队成员</ActionButton></>, trigger);
        break;
      case 'announce':
        showDetail('工作室公告', <DetailList items={[{ title: '第 24 期冲刺发布简报', detail: '已排期' }]} />, trigger);
        break;
      case 'support':
        showDetail('客户支持队列', <><p>4 项工单待处理</p>
          <ActionButton icon="inbox" onClick={() => jumpFromDialog('inbox')}>打开收件箱</ActionButton></>, trigger);
        break;
    }
  }

  function submitForm(event: React.FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (dialog?.kind === 'deal') {
      const name = String(data.get('name') ?? '').trim();
      const amount = Number(data.get('amount'));
      if (!name || !Number.isInteger(amount) || amount < 1 || amount > 10_000_000) return;
      updateRecords({ ...records, deals: [...records.deals, { name, amount }] });
      setToast({ text: '商机已录入' });
    } else if (dialog?.kind === 'invite') {
      const email = String(data.get('email') ?? '').trim();
      if (!email) return;
      if (records.invites.some((entry) => entry.toLowerCase() === email.toLowerCase())) {
        setToast({ text: '该邮箱已有邀请草稿' });
      } else {
        updateRecords({ ...records, invites: [...records.invites, email] });
        setToast({ text: '已添加邀请草稿' });
      }
    }
    setDialog(null);
  }

  const openInvite: React.MouseEventHandler<HTMLButtonElement> = (event) => openDialog({ kind: 'invite' }, event.currentTarget);
  const openDeal: React.MouseEventHandler<HTMLButtonElement> = (event) => openDialog({ kind: 'deal' }, event.currentTarget);
  const showSprint: React.MouseEventHandler<HTMLButtonElement> = (event) => showDetail(
    CODE_XR_SPRINT.title,
    <><p>已交付 {CODE_XR_SPRINT.progress}% · 准时交付率 98%</p>
      <DetailList items={CODE_XR_SPRINT.releases.map((title) => ({ title, detail: '已就绪' }))} /></>,
    event.currentTarget,
  );

  const kpis = <KpiStrip deals={records.deals.length} revenue={revenue} reducedMotion={reducedMotion} lowGpu={lowGpu} />;
  const calendar = <CalendarCard day={day} selectDay={setDay} showEvent={showEvent} onSchedule={route === 'schedule'}
    calendarAction={() => route === 'schedule' ? setDay(9) : setRoute('schedule')} />;
  const chart = <RevenueChart series={series} range={range} setRange={setRange} reducedMotion={reducedMotion}
    addDeal={openDeal} showMonth={showMonth} />;
  const routeIds = Object.keys(CODE_XR_ROUTES) as CodeXrRouteId[];
  const actions = [
    { label: '录入商机', run: () => setDialog({ kind: 'deal' }) },
    { label: '邀请成员', run: () => setDialog({ kind: 'invite' }) },
    { label: '下载营收报表', run: () => { exportFile('download'); setDialog(null); } },
  ];
  const searchItems = [
    ...routeIds.map((id) => ({ label: CODE_XR_ROUTES[id].label, run: () => jumpFromDialog(id) })),
    ...actions,
  ].filter(({ label }) => label.toLowerCase().includes(searchQuery.trim().toLowerCase()));

  function renderRoute(): React.ReactNode {
    switch (route) {
      case 'analytics':
        return <>{kpis}{chart}</>;
      case 'team':
        return (
          <section className="cx-card">
            <div className="cx-card-title"><h2>工作室成员</h2><ActionButton icon="plus" onClick={openInvite}>邀请成员</ActionButton></div>
            <div className="cx-people-grid">
              {CODE_XR_ROSTER.map((person) => <button type="button" className="cx-person" key={person.name}
                onClick={(event) => showPerson(person, event.currentTarget)}>
                <Avatar {...person} /><span><strong>{person.name}</strong><small>{person.role}</small></span>
              </button>)}
            </div>
            <h3>邀请草稿</h3>
            {records.invites.length
              ? <DetailList items={records.invites.map((email) => ({ title: email, detail: '待发送' }))} />
              : <p className="cx-meta">暂无邀请草稿。</p>}
          </section>
        );
      case 'schedule':
        return (
          <>{calendar}<section className="cx-card"><h2>本周安排</h2>
            <ul className="cx-list">
              {CODE_XR_EVENTS.map((item) => <li className="cx-list-row" key={item.title}>
                <div><strong>{item.title}</strong><small>11 月 {item.day} 日 · {item.time} · {item.location}</small></div>
                <ActionButton onClick={(event) => showEvent(item, event.currentTarget)}>查看</ActionButton>
              </li>)}
            </ul>
          </section></>
        );
      case 'media':
        return (
          <section className="cx-card"><h2>工作区文件</h2>
            <ul className="cx-list">
              <li className="cx-list-row"><div><strong>营收统计报表</strong><small>CSV · 近 {range.slice(0, -1)} 个月</small></div>
                <ActionButton icon="download" onClick={() => exportFile('download')}>下载</ActionButton></li>
              <li className="cx-list-row"><div><strong>工作区备份</strong><small>JSON · 商机、邀请草稿与消息状态</small></div>
                <ActionButton icon="archive" onClick={() => exportFile('backup')}>导出</ActionButton></li>
            </ul>
          </section>
        );
      case 'inbox':
        return (
          <section className="cx-card"><h2>近期消息</h2>
            <ul className="cx-list">
              {CODE_XR_MESSAGES.map(({ id, title, sender, detail }) => {
                const isUnread = !records.readInbox.includes(id);
                return <li className="cx-list-row" key={id} data-unread={isUnread}>
                  <div><strong>{title}</strong><small>{sender} · {isUnread ? '未读' : '已读'}</small></div>
                  <ActionButton onClick={(event) => {
                    if (isUnread) updateRecords({ ...records, readInbox: [...records.readInbox, id] });
                    showDetail(title, <><p className="cx-meta">{sender}</p><p>{detail}</p></>, event.currentTarget);
                  }}>查看</ActionButton>
                </li>;
              })}
            </ul>
          </section>
        );
      case 'activity':
        return (
          <section className="cx-card"><h2>变更流水</h2><DetailList items={[
            ...records.deals.map(({ name, amount }, index) => ({ title: `${name} · 商机 ${index + 1}`, detail: formatCodeXrUsd(amount) })).reverse(),
            ...CODE_XR_ACTIVITY,
          ]} /></section>
        );
      case 'settings':
        return (
          <section className="cx-card"><h2>工作区控制台</h2>
            <div className="cx-list">
              <label className="cx-list-row"><span>明暗模式</span>
                <select value={theme} onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (isCodeXrThemeMode(value)) setTheme(value);
                }}><option value="light">浅色</option><option value="dark">深色</option></select>
              </label>
              <label className="cx-list-row"><span>玻璃色板</span>
                <select value={palette} onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (isCodeXrPaletteId(value)) setPalette(value);
                }}>{CODE_XR_PALETTE_ORDER.map((id) => <option value={id} key={id}>{CODE_XR_PALETTES[id].label}</option>)}</select>
              </label>
              <label className="cx-list-row"><span>工作台布局</span>
                <select value={layout} onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (isCodeXrLayoutId(value)) switchLayout(value);
                }}>{LAYOUT_IDS.map((id) => <option value={id} key={id}>{CODE_XR_LAYOUTS[id]}</option>)}</select>
              </label>
              <div className="cx-list-row"><div><strong>工作区备份</strong><small>JSON · 经营记录</small></div>
                <ActionButton icon="archive" onClick={() => exportFile('backup')}>导出</ActionButton></div>
            </div>
          </section>
        );
      case 'dashboard':
        return null;
    }
  }

  const narrative = semanticContent?.narrativeAtoms;
  const title = route === 'dashboard'
    ? narrativeText(narrative?.['cx.narrative.greeting_title'], CODE_XR_NARRATIVE.greetingTitle) : CODE_XR_ROUTES[route].label;
  const subtitle = route === 'dashboard'
    ? narrativeText(narrative?.['cx.narrative.sprint_summary'], CODE_XR_NARRATIVE.sprintSummary) : CODE_XR_ROUTES[route].summary;
  const nextTheme = theme === 'light' ? 'dark' : 'light';
  const themeLabel = theme === 'light' ? '切换到深色' : '切换到浅色';
  const dialogTitle = dialog?.kind === 'detail' ? dialog.title
    : dialog?.kind === 'search' ? '工作区全局检索' : dialog?.kind === 'deal' ? '录入商机' : '邀请成员';

  return (
    <div ref={rootRef} className="cx-workspace" data-eu-id={euId} data-reduced-motion={reducedMotion} data-low-gpu={lowGpu}>
      <RefractiveGlassDock
        className="cx-dock"
        euId="eu_L1_cx_nav_dock"
        navEuId="eu_L2_cx_route_dock"
        mode="collapsible-sidebar"
        collapsed={collapsed}
        activeRouteId={route}
        onSelectRoute={(id) => { if (Object.hasOwn(CODE_XR_ROUTES, id)) setRoute(id as CodeXrRouteId); }}
        groups={CODE_XR_ROUTE_GROUPS.map(({ routes, ...group }) => ({
          ...group,
          items: routes.map((id) => ({
            id, euId: CODE_XR_ROUTES[id].euId, label: CODE_XR_ROUTES[id].label, icon: <Glyph name={CODE_XR_ROUTES[id].icon} />,
            ...(id === 'inbox' && unread > 0 ? { badge: unread, badgeTone: 'hot' as const } : {}),
          })),
        }))}
        ariaLabel="工作区导航"
        brandEuId="eu_L2_cx_brand_head"
        brandSlot={<>
          <div className="cx-brand-identity" data-eu-id="eu_L3_cx_brand_identity">
            <span className="cx-mark"><Glyph name="mark" size={21} /></span>
            <span className="kw-rg-dock-label"><strong>Code XR</strong><small>创意工作室</small></span>
          </div>
          <button ref={collapseRef} type="button" className="kw-rg-dock-action kw-rg-dock-toggle"
            data-eu-id="eu_L3_cx_rail_collapse" data-state={collapsed ? 'collapsed' : 'expanded'}
            aria-expanded={!collapsed} aria-label={collapseLabel} title={collapseLabel}
            onClick={() => setCollapsePreference(!collapsed)}>
            <span className="kw-rg-dock-icon"><Glyph name={collapsed ? 'right' : 'left'} size={15} /></span>
          </button>
        </>}
        searchAction={{
          euId: 'eu_L2_cx_search_orb', label: '全局检索', shortcut: '⌘/Ctrl K',
          icon: <span className="cx-search-orb"><Glyph name="search" size={14} /></span>, onClick: openSearch,
        }}
        footerEuId="eu_L2_cx_sidebar_footer"
        footerSlot={<>
          <button type="button" className="kw-rg-dock-action" data-eu-id="eu_L3_cx_notifications_btn" aria-haspopup="dialog"
            aria-label={notices ? `消息通知，${notices} 条未读` : '消息通知'} title="消息通知"
            onClick={(event) => showDetail('消息通知', <>
              <DetailList items={CODE_XR_NOTICES} />
              {notices > 0 && <ActionButton variant="primary" onClick={() => {
                updateRecords({ ...records, readNotices: true });
                setDialog(null);
                setToast({ text: '通知已全部标为已读' });
              }}>全部标为已读</ActionButton>}
            </>, event.currentTarget)}>
            <span className="kw-rg-dock-icon"><Glyph name="bell" /></span>
            <span className="kw-rg-dock-label">消息通知</span>
            {notices > 0 && <span className="kw-rg-dock-badge" data-tone="hot" aria-hidden="true">{notices}</span>}
          </button>
          <button type="button" className="kw-rg-dock-action cx-profile" data-eu-id="eu_L3_cx_profile_btn"
            aria-haspopup="dialog" aria-label="工作室账户" title="工作室账户"
            onClick={(event) => showDetail('工作室账户',
              <><div className="cx-list-row"><Avatar initials="XR" color="#51456C" /><div><strong>Code XR</strong><small>创意工作室</small></div></div>
                <ActionButton icon="settings" onClick={() => jumpFromDialog('settings')}>偏好设置</ActionButton></>, event.currentTarget)}>
            <Avatar initials="XR" color="#51456C" />
            <span className="kw-rg-dock-label"><strong>工作室账户</strong><small>Code XR</small></span>
          </button>
        </>}
        physics={{ kernel: 'gaussian', radiusPx: 58, maxScale: 1.28, backplateScaleGain: 0.1 }}
        reducedMotion={reducedMotion}
        lowGpu={lowGpu}
      />

      <main className="cx-stage" ref={stageRef} data-eu-id="eu_L1_cx_stage" data-layout={layout} data-route={route}
        aria-labelledby="cx-greeting-title">
        <header className="cx-header" data-eu-id="eu_L2_cx_page_header">
          <div className="cx-heading-copy" data-eu-id="eu_L3_cx_heading_copy">
            <h1 id="cx-greeting-title" ref={headingRef} tabIndex={-1}>{title}</h1>
            <p id="cx-sprint-summary">{subtitle}</p>
          </div>
          <div className="cx-heading-actions" data-eu-id="eu_L3_cx_heading_actions">
            <button id="cx-theme-toggle" type="button" className="cx-icon-button" aria-label={themeLabel} title={themeLabel}
              aria-pressed={theme === 'dark'} onClick={() => setTheme(nextTheme)}><Glyph name={theme === 'light' ? 'moon' : 'sun'} /></button>
            <div className="cx-palette-controls" role="group" aria-label="玻璃色板">
              {CODE_XR_PALETTE_ORDER.map((id) => <button type="button" className="cx-palette-choice" key={id}
                data-palette-choice={id} aria-label={CODE_XR_PALETTES[id].label} title={CODE_XR_PALETTES[id].label}
                aria-pressed={id === palette} onClick={() => setPalette(id)}>
                <span className="cx-swatch" style={{ backgroundColor: CODE_XR_PALETTES[id].swatch }} />
              </button>)}
            </div>
            <div className="cx-layout-controls" role="group" aria-label="工作台布局">
              {LAYOUT_IDS.map((id) => <button type="button" className="cx-layout-choice" key={id}
                data-layout-choice={id} aria-pressed={id === layout} onClick={() => switchLayout(id)}>{CODE_XR_LAYOUTS[id]}</button>)}
            </div>
          </div>
        </header>
        {route === 'dashboard' ? <>
          <section className="cx-hero-band" data-eu-id="eu_L2_cx_hero_band" aria-label="冲刺与周历">
            <SprintCard showSprint={showSprint} invite={openInvite} showPerson={showPerson} />
            {calendar}
          </section>
          {kpis}
          <section className="cx-quick-actions" data-eu-id="eu_L2_cx_quick_actions" aria-label="快捷操作">
            {CODE_XR_QUICK_ACTIONS.map(({ id, label, detail, icon }) => <button className="cx-card cx-quick-action" type="button"
              key={id} onClick={(event) => runQuickAction(id, event.currentTarget)}>
              <span className="cx-icon-tile"><Glyph name={icon} /></span>
              <span><strong>{label}</strong><small>{id === 'download' ? `近 ${range.slice(0, -1)} 个月` : detail}</small></span>
            </button>)}
          </section>
          <section className="cx-revenue-band" data-eu-id="eu_L2_cx_revenue_band" aria-label="营收与渠道">
            {chart}<ChannelDonut />
          </section>
        </> : <div className="cx-route-view" key={route}>{renderRoute()}</div>}
      </main>

      <dialog ref={dialogRef} className="cx-dialog" id="cx-dialog" aria-labelledby="cx-dialog-title" aria-modal="true"
        data-eu-id="eu_L1_cx_dialog" data-state={dialogOpen ? 'open' : 'closed'}
        onKeyDown={onDialogKeyDown} onCancel={(event) => { event.preventDefault(); setDialog(null); }}
        onClose={(event) => { if (!event.currentTarget.open) setDialog(null); }}>
        {dialog && <>
          <div className="cx-dialog-header"><h2 id="cx-dialog-title">{dialogTitle}</h2>
            <button ref={dialogCloseRef} id="cx-dialog-close" className="cx-icon-button" type="button"
              aria-label="关闭弹窗" onClick={() => setDialog(null)}><Glyph name="close" /></button>
          </div>
          {dialog.kind === 'search' && <>
            <form className="cx-dialog-form" onSubmit={(event) => { event.preventDefault(); searchItems[0]?.run(); }}>
              <label>搜索页面或操作
                <input type="search" id="cx-search-input" value={searchQuery} onChange={(event) => setSearchQuery(event.currentTarget.value)} />
              </label>
            </form>
            {searchItems.length > 0 ? <ul className="cx-search-results">
              {searchItems.map(({ label, run }) => <li key={label}><ActionButton onClick={run}>{label}</ActionButton></li>)}
            </ul> : <p className="cx-meta" role="status">未找到匹配的页面或操作。</p>}
          </>}
          {dialog.kind === 'deal' && <form className="cx-dialog-form" onSubmit={submitForm}>
            <label>商机名称<input name="name" required maxLength={90} pattern=".*\S.*" /></label>
            <label>金额（美元）<input name="amount" type="number" min={1} max={10_000_000} step={1} required /></label>
            <div className="cx-form-actions"><ActionButton type="submit" variant="primary">确认录入</ActionButton></div>
          </form>}
          {dialog.kind === 'invite' && <form className="cx-dialog-form" onSubmit={submitForm}>
            <label>电子邮箱<input name="email" type="email" maxLength={254} autoComplete="email" required /></label>
            <div className="cx-form-actions"><ActionButton type="submit" variant="primary">保存邀请草稿</ActionButton></div>
          </form>}
          {dialog.kind === 'detail' && dialog.content}
        </>}
      </dialog>
      <div className="cx-toast" data-eu-id="eu_L1_cx_toast" data-state={toast ? 'open' : 'closed'} role="status" aria-live="polite">
        {toast?.text}
      </div>
    </div>
  );
}

export default CodeXrWorkspace;
