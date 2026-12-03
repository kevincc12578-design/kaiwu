import React, { useCallback, useEffect, useId, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { RefractiveGlassDock, SlidingSegmentedControl } from '../refractive-glass-dock/index.js';
import {
  ATELIER_ASSETS, ATELIER_ASSET_TYPES, ATELIER_GROUPS, ATELIER_LEDGER, ATELIER_LINES, ATELIER_MEMBERS,
  ATELIER_NARRATIVE, ATELIER_PHASES, ATELIER_QUARTER, ATELIER_QUARTERS, ATELIER_RANGES, ATELIER_RECORDS,
  ATELIER_REVIEWS, ATELIER_ROUTES, ATELIER_STORAGE_KEY, atelierIsDay, atelierOffsetDay, atelierPaidDate,
  atelierProjectFor, atelierQuarter, atelierSeries, atelierToday, atelierTotal, atelierUsd, atelierWeek,
  readAtelierRecords, writeAtelierRecords, type AtelierLine, type AtelierMember, type AtelierProject, type AtelierRange,
  type AtelierRecords, type AtelierReview, type AtelierRoute,
} from './atelier-data.js';
import { ATELIER_LAYOUTS, ATELIER_PALETTES, ATELIER_PALETTE_ORDER, isAtelierLayout, isAtelierPalette,
  type AtelierLayout, type AtelierPalette } from './atelier-theme.js';
import { ATELIER_STYLES_CSS } from './styles.js';

const useDocumentLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const lineIds = Object.keys(ATELIER_LINES) as AtelierLine[];
const layoutIds = Object.keys(ATELIER_LAYOUTS) as AtelierLayout[];
const routeIds = Object.keys(ATELIER_ROUTES) as AtelierRoute[];
const currentQuarterRows = ATELIER_LEDGER.filter(({ date }) => atelierQuarter(date) === ATELIER_QUARTER);
const mastheadDate = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric', month: 'long', day: 'numeric', weekday: 'long', timeZone: 'Asia/Shanghai',
});
const shortDay = (iso: string) => Number(iso.slice(5, 7)) + '月' + Number(iso.slice(8, 10)) + '日';
const quarterName = (id: string) => id.slice(0, 4) + ' 年第' + '一二三四'[Number(id.slice(-1)) - 1] + '季度';
const memberName = (id: string) => ATELIER_MEMBERS.find((member) => member.id === id)?.name ?? id;
const glyphs = {
  overview: 'M3 4h18v16H3z M3 9h18M10 9v11m4-6h3',
  studio: 'M3 4h18v16H3z M9 4v16m6-16v16M5 8h2m4 5h2m4-5h2',
  finance: 'M3 20h18M6 16v-4m6 4V9m6 7V5M4 8l5-4 4 2 6-4',
  team: 'M13 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM3 20v-2a6 6 0 0 1 12 0v2m1-16a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 5',
  archive: 'M3 6h18v5H3zM5 11v9h14v-9m-9 4h4M6 6V3h12v3',
  settings: 'M3 6h18M3 12h18M3 18h18M8 3v6m8 0v6m-6 0v6',
  replay: 'M4 11a8 8 0 1 1 1.6 5m-2-10v5h5',
  command: 'M9 9h6v6H9zM9 9H6a2 2 0 1 1 2-2zm6 0h3a2 2 0 1 0-2-2zm0 6h3a2 2 0 1 1-2 2zm-6 0H6a2 2 0 1 0 2 2z',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  search: 'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-1.5 4.5L21 21',
  calendar: 'M4 6h16v15H4z M8 3v6m8-6v6M4 11h16m-12 4h3',
  arrow: 'M4 12h15m-6-6 6 6-6 6', left: 'm14 6-6 6 6 6', right: 'm10 6 6 6-6 6',
  plus: 'M12 4v16M4 12h16', close: 'm5 5 14 14M19 5 5 19', download: 'M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5',
  check: 'M20 12a8 8 0 1 1-8-8m-4 8 3 3 9-10', load: 'M4 17a9 9 0 1 1 16 0M12 14l5-6M9 19h6',
  seal: 'M3 18c3-1 6-5 10-12l5 8 3 3M5 19h14M7 22h10M10 12l3 2 2-2M3 6h5m-2-2v4',
} as const;
type Glyph = keyof typeof glyphs;

function Icon({ name, size = 18 }: { name: Glyph; size?: number }) {
  return <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]} /></svg>;
}

function Portrait({ member }: { member: AtelierMember }) {
  const { paper, skin, hair, cloth, glasses, silhouette } = member.portrait;
  return <svg className="at-portrait" viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" rx="32" fill={paper} />
    <path d="M-4 54C7 27 37 14 68 17M-7 59C8 31 49 21 68 24M4 59C23 34 48 28 69 31" fill="none" stroke={cloth} opacity=".35" strokeWidth=".7" />
    <path d="M5 65c2-11 11-15 19-17h16c9 2 17 7 19 17Z" fill={cloth} />
    <path d="M25 43v8l7 5 7-5v-9M16 29c0-12 7-18 16-18 10 0 17 8 17 20l-2 9c-2 9-8 13-15 13-7-1-13-6-15-14Z" fill={skin} />
    <path d={silhouette} fill={hair} />
    <path d="M18 35c-3-2-4 2 0 4m28-4c3-2 5 3 0 4" fill={skin} />
    <path d="m24 49 8 7 8-7m-8 8v7" fill="none" stroke="#F8DCC2" strokeOpacity=".55" />
    <path d="m32 36-2 5h3m-4 5c2 1 4 1 6 0" fill="none" stroke={hair} strokeWidth=".8" />
    <path d="M22 32h5m10 0h5" fill="none" stroke={hair} strokeWidth="1.1" strokeLinecap="round" />
    <path d={glasses ? 'M20 34h9v4h-7l-2-2Zm15 0h9v2l-2 2h-7Zm-6 1h6' : 'M23 35h3m12 0h3'}
      fill="none" stroke={hair} strokeWidth="1.5" strokeLinecap="round" />
  </svg>;
}

function Button({ icon, children, className = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon?: Glyph }) {
  return <button type="button" className={'at-button ' + className} {...props}>{icon && <Icon name={icon} size={16} />}{children}</button>;
}

function DetailRows({ rows }: { rows: readonly (readonly [string, React.ReactNode])[] }) {
  return <dl className="at-detail-rows">{rows.map(([term, value]) =>
    <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>;
}

type DialogPanel = { kind: 'command' | 'new' | 'invite' } | { kind: 'detail'; title: string; content: React.ReactNode };
type ShowDetail = (trigger: HTMLElement, title: string, content: React.ReactNode) => void;

function SprintOrbit({ progress, finalShare, showMember }: {
  progress: number; finalShare: number; showMember: (member: AtelierMember, trigger: HTMLElement) => void;
}) {
  const gradient = useId();
  const glow = useId();
  const angle = Math.PI * (progress / 50 - .5);
  const x = 139 + Math.cos(angle) * 83;
  const y = 119 + Math.sin(angle) * 83;
  return <div className="at-orbit-visual">
    <div className="at-orrery">
      <svg viewBox="0 0 278 238" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={gradient} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop stopColor="#E3926C"/><stop offset="100%" stopColor="#FFF0C7"/>
          </linearGradient>
          <radialGradient id={glow}>
            <stop stopColor="#FFF3C8" stopOpacity=".86"/><stop offset="100%" stopColor="#FFE0AB" stopOpacity="0"/>
          </radialGradient>
        </defs>
        <circle cx="139" cy="119" r="108" fill="none" stroke="#FFDBB5" strokeOpacity=".27" strokeDasharray="1 4"/>
        <circle cx="139" cy="119" r="94" fill="#542820" fillOpacity=".51" stroke="#EFC89B" strokeOpacity=".24"/>
        <circle cx="139" cy="119" r="83" fill="none" stroke="#FFCAA5" strokeOpacity=".23" strokeWidth="5"/>
        <circle cx="139" cy="119" r="73" fill="none" stroke="#FFCAA5" strokeOpacity=".19" strokeWidth="2"/>
        <circle cx="139" cy="119" r="64" fill="none" stroke="#FFCBA0" strokeOpacity=".22" strokeDasharray="1 5"/>
        <path d="M139 14v13m0 184v13M34 119h13m184 0h13" stroke="#FFDEA7" strokeOpacity=".45"/>
        <g transform="rotate(-90 139 119)" fill="none" strokeLinecap="round">
          <circle cx="139" cy="119" r="83" pathLength="100" stroke={`url(#${gradient})`} strokeWidth="5" strokeDasharray={`${progress} 100`}/>
          <circle cx="139" cy="119" r="73" pathLength="100" stroke="#DF9673" strokeWidth="2" strokeDasharray={`${finalShare} 100`}/>
        </g>
        <circle cx={x} cy={y} r="13" fill={`url(#${glow})`}/>
        <circle cx={x} cy={y} r="4" fill="#FFF3CB"/>
      </svg>
      <div className="at-orbit-reading" role="meter" aria-label="季度加权工序完成率" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
        <strong>{progress}%</strong><span>工序完成率</span>
      </div>
      {ATELIER_MEMBERS.slice(0, 5).map((m, i) => <button type="button" className="at-orbit-person" key={m.id} data-station={i}
        title={m.name + ' · ' + m.role} aria-label={'查看' + m.name + '的主创负荷'} aria-haspopup="dialog"
        onClick={(e) => showMember(m, e.currentTarget)}><Portrait member={m} /></button>)}
    </div>
    <div className="at-orbit-key"><span>加权工序</span><span>终审占比</span></div>
  </div>;
}

function SprintCard({ projects, openBoard, showDetail, showMember }: {
  projects: readonly AtelierProject[]; openBoard: () => void; showDetail: ShowDetail;
  showMember: (member: AtelierMember, trigger: HTMLElement) => void;
}) {
  const counts = ATELIER_PHASES.map((_, i) => projects.filter((p) => p.phase === i).length);
  const progress = Math.round(projects.reduce((sum, p) => sum + ATELIER_PHASES[p.phase]!.weight, 0) / projects.length);
  const finalShare = (counts[2] ?? 0) / projects.length * 100;
  return <article className="at-card at-sprint" data-eu-id="eu_L3_at_sprint_card" aria-labelledby="at-sprint-title">
    <div className="at-hero-grain" aria-hidden="true" />
    <div className="at-sprint-copy">
      <p className="at-quarter"><span className="at-line" />{quarterName(ATELIER_QUARTER)}</p>
      <h2 id="at-sprint-title">交付冲刺</h2>
      <p className="at-sprint-stat">{counts[2]} 项终审交付 · {counts[1]} 项深化打样</p>
      <div className="at-sprint-actions"><Button className="at-on-lacquer" onClick={openBoard}>打开看板 <Icon name="arrow" size={15} /></Button>
        <button type="button" className="at-link" onClick={(e) => showDetail(e.currentTarget, '季度工序进度',
          <DetailRows rows={ATELIER_PHASES.map((phase, i) => [phase.label, `${counts[i]} 项 · 工序权重 ${phase.weight}%`])} />)}>查看进度</button></div>
    </div>
    <SprintOrbit progress={progress} finalShare={finalShare} showMember={showMember} />
  </article>;
}

function CalendarCard({ day, selectDay, showReview }: {
  day: string; selectDay: (day: string) => void; showReview: (r: AtelierReview, trigger: HTMLElement) => void;
}) {
  const week = atelierWeek(day);
  const events = ATELIER_REVIEWS.filter((r) => r.date === day);
  const weeklyCount = ATELIER_REVIEWS.filter((r) => week.includes(r.date)).length;
  return <article className="at-card at-calendar" data-eu-id="eu_L3_at_calendar" aria-labelledby="at-agenda-title">
    <div className="at-card-head"><div><h2 id="at-agenda-title">审稿日历</h2>
      <p className="at-meta">{shortDay(week[0]!)} – {shortDay(week[6]!)} · 中国标准时间</p></div>
      <div className="at-inline"><button type="button" className="at-icon" aria-label="上一周" onClick={() => selectDay(atelierOffsetDay(day, -7))}><Icon name="left" size={15} /></button>
        <button type="button" className="at-icon" aria-label="下一周" onClick={() => selectDay(atelierOffsetDay(day, 7))}><Icon name="right" size={15} /></button></div></div>
    <div className="at-week" role="group" aria-label="按日期查看审稿">{week.map((date, i) =>
      <button type="button" key={date} aria-pressed={date === day} aria-label={shortDay(date) + ' 星期' + '一二三四五六日'[i]}
        data-scheduled={ATELIER_REVIEWS.some((r) => r.date === date)} onClick={() => selectDay(date)}>
        <small>{'一二三四五六日'[i]}</small><b>{Number(date.slice(8))}</b></button>)}</div>
    <div className="at-agenda" aria-live="polite">{events.length ? events.map((r) =>
      <button type="button" key={r.time} onClick={(e) => showReview(r, e.currentTarget)}>
        <time>{r.time}</time><span><strong>{r.name}</strong><small>{r.venue}</small></span><Icon name="right" size={14} /></button>) :
      <p className="at-meta">{shortDay(day)}暂无审稿安排</p>}</div>
    <p className="at-calendar-foot">本周 {weeklyCount} 场 · 当日 {events.length} 场</p>
  </article>;
}

function Sparkline({ values }: { values: readonly number[] }) {
  const lo = Math.min(...values), span = Math.max(...values) - lo || 1;
  const points = values.map((v, i) => [2 + 70 * i / (values.length - 1), 23 - 18 * (v - lo) / span]);
  const line = points.map((p) => p.join(',')).join(' ');
  return <svg className="at-spark" viewBox="0 0 74 27" aria-hidden="true">
    <polygon points={'2,27 ' + line + ' 72,27'} fill="currentColor" opacity=".09" />
    <polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    <circle cx={points.at(-1)![0]} cy={points.at(-1)![1]} r="2" fill="currentColor" />
  </svg>;
}

function Metrics({ records, reducedMotion, lowGpu }: { records: AtelierRecords; reducedMotion: boolean; lowGpu: boolean }) {
  const paid = (quarter: string) => atelierTotal(ATELIER_LEDGER.filter((r) =>
    atelierQuarter(r.date) === quarter && atelierPaidDate(r, records)), 'revenue');
  const cash = paid(ATELIER_QUARTER), prior = paid(ATELIER_QUARTERS[1]!);
  const review = [[43, 48], [48, 53], [49, 54], [50, 54], [51, 54], [53, 55]] as const;
  const rates = review.map(([passed, count]) => 100 * passed / count);
  const utilization = Math.round(100 * ATELIER_MEMBERS.reduce((sum, p) => sum + p.load, 0) /
    ATELIER_MEMBERS.reduce((sum, p) => sum + p.capacity, 0));
  const signed = (n: number, decimals = 0) => (n >= 0 ? '+' : '−') + Math.abs(n).toFixed(decimals);
  const metrics = [
    { label: '季度回款', icon: 'finance', value: atelierUsd(cash), delta: prior ? signed((cash / prior - 1) * 100, 1) + '%' : '—',
      basis: '较上季度', history: atelierSeries('half').map((p) => atelierTotal(p.rows.filter((r) => atelierPaidDate(r, records)), 'revenue')) },
    { label: '进行中委任', icon: 'studio', value: records.projects.length + ' 项', delta: signed(records.projects.length - 10) + ' 项',
      basis: '较上期', history: [7, 8, 9, 8, 10, records.projects.length] },
    { label: '设计评审通过率', icon: 'check', value: rates.at(-1)!.toFixed(1) + '%',
      delta: signed(rates.at(-1)! - rates.at(-2)!, 1) + ' 个百分点', basis: '较上期', history: rates },
    { label: '产能利用率', icon: 'load', value: utilization + '%', delta: signed(utilization - 78) + ' 个百分点',
      basis: '较上期', history: [72, 73, 71, 77, 78, utilization] },
  ] as const;
  return <section className="at-metrics" data-eu-id="eu_L2_at_metrics" aria-label="季度经营指标">{metrics.map((m, index) =>
    <article className={index === 0 ? 'at-card at-metric at-spark-clay' : 'at-card at-metric'} key={m.label}>
      <h3><Icon name={m.icon} size={15} />{m.label}</h3>
      <div className="at-readout">
        <span className="at-sr-only">{m.value}</span>
        <div className="at-reel-parts" aria-hidden="true">
          {/* Currency groups turn together so the digit stagger stays within 280 ms. */}
          {m.value.split(/(?<=,)/).map((part, index) =>
            <ExactGlyphReel key={index} euId={null!} compact showControls={false} fontSizePx={37} value={part}
              label={m.label} durationMs={180} reducedMotion={reducedMotion || lowGpu} lowGpu={lowGpu} />)}
        </div>
      </div>
      <div className="at-metric-foot"><b title={m.basis}>↗ {m.delta}</b><Sparkline values={m.history} /></div>
    </article>)}</section>;
}

type Series = ReturnType<typeof atelierSeries>;
function Revenue({ range, setRange, exportCsv, showDetail, reducedMotion }: {
  range: AtelierRange; setRange: (value: AtelierRange) => void; exportCsv: (series: Series) => void;
  showDetail: ShowDetail; reducedMotion: boolean;
}) {
  const series = atelierSeries(range);
  const max = Math.max(...series.map((p) => Math.max(p.revenue, p.cost)));
  const unit = max > 350000 ? 100000 : 50000;
  const ceiling = Math.ceil(max / unit) * unit;
  const revenue = series.reduce((sum, period) => sum + period.revenue, 0);
  return <article className="at-card at-revenue"><div className="at-card-head">
    <h2>营收与成本</h2>
    <div id="at-period"><SlidingSegmentedControl ariaLabel="营收统计周期" options={ATELIER_RANGES}
      value={range} onChange={setRange} reducedMotion={reducedMotion} /></div></div>
    <div className="at-chart-summary"><div><span>区间确认收入</span><strong>{atelierUsd(revenue)}</strong></div>
      <div className="at-legend"><span><i />营收</span><span><i />成本</span></div></div>
    <figure className="at-plot" data-eu-id="eu_L3_at_revenue_plot" data-range={range} aria-label="分期营收与成本">
      <div className="at-axis" aria-hidden="true">{[1, .75, .5, .25, 0].map((frac) =>
        <span key={frac}>{frac ? ceiling * frac / 1000 + 'k' : '0'}</span>)}</div>
      <div className="at-bars">{series.map((p) => <button type="button" key={p.id} className="at-bar-group"
        aria-label={p.id + ' 营收 ' + atelierUsd(p.revenue) + '，成本 ' + atelierUsd(p.cost)}
        onClick={(e) => showDetail(e.currentTarget, p.id + ' 结算明细',
          <DetailRows rows={p.rows.map((r) => [r.scope, atelierUsd(r.revenue) + ' ／ 成本 ' + atelierUsd(r.cost)])} />)}>
        <span className="at-pair"><i style={{ height: (p.revenue / ceiling * 100) + '%' }} />
          <i style={{ height: (p.cost / ceiling * 100) + '%' }} /></span><span>{p.label}</span></button>)}</div>
    </figure>
    <div className="at-chart-foot"><span>结算币种 USD</span>
      <Button icon="download" onClick={() => exportCsv(series)}>导出财务 CSV</Button></div>
  </article>;
}

function BusinessMix({ projects }: { projects: readonly AtelierProject[] }) {
  const [chosen, setChosen] = useState<AtelierLine | null>('space');
  const total = atelierTotal(currentQuarterRows, 'revenue');
  let offset = 0;
  const entries = lineIds.map((id) => {
    const amount = atelierTotal(currentQuarterRows.filter((r) => atelierProjectFor(r.project, projects)?.type === id), 'revenue');
    const share = amount / total * 100;
    const start = offset;
    offset += share;
    return { id, ...ATELIER_LINES[id], amount, share, start };
  });
  const active = entries.find((entry) => entry.id === chosen);
  return <article className="at-card at-mix"><div className="at-card-head"><h2>业务线占比</h2><p className="at-meta">{quarterName(ATELIER_QUARTER)}</p></div>
    <div className="at-mix-body"><div className="at-donut">
      <svg viewBox="0 0 120 120" aria-hidden="true">{entries.map((item) =>
        <circle key={item.id} cx="60" cy="60" r="48" pathLength="100" fill="none" stroke={item.color}
          strokeOpacity={item.id === chosen ? 1 : .5} strokeWidth="24" strokeDasharray={Math.max(0, item.share - .5) + ' 100'}
          strokeDashoffset={-item.start} transform="rotate(-67 60 60)" />)}</svg>
      <div><b>{active ? active.share.toFixed(1) + '%' : '$' + (total / 1000).toFixed(1) + 'k'}</b>
        <small>{active?.label ?? '季度营收'}</small></div></div>
      <div className="at-mix-keys" role="group" aria-label="查看业务线收入">{entries.map((entry) =>
        <button type="button" key={entry.id} aria-pressed={entry.id === chosen} title={atelierUsd(entry.amount)}
          onClick={() => setChosen(chosen === entry.id ? null : entry.id)}>
          <i style={{ background: entry.color }} /><span>{entry.label}</span><b>{entry.share.toFixed(1)}%</b></button>)}</div></div>
    <p className="at-mix-total" aria-live="polite">{active?.label ?? '合计'}确认收入 <strong>{atelierUsd(active?.amount ?? total)}</strong></p>
  </article>;
}

function Studio({ projects, line, setLine, changePhase, showProject, openNew }: {
  projects: readonly AtelierProject[]; changePhase: (project: AtelierProject, next: number) => void;
  line: string; setLine: (line: string) => void;
  showProject: (p: AtelierProject, trigger: HTMLElement) => void; openNew: (trigger: HTMLElement) => void;
}) {
  const matching = projects.filter((p) => line === 'all' || p.type === line);
  return <section className="at-page"><div className="at-page-head"><div><h2>项目冲刺</h2><p>{matching.length} 项委任 · 三道交付工序</p></div>
    <div className="at-inline"><select aria-label="筛选委任业务线" value={line} onChange={(e) => setLine(e.target.value)}>
      <option value="all">全部业务线</option>{lineIds.map((id) => <option value={id} key={id}>{ATELIER_LINES[id].label}</option>)}</select>
      <Button icon="plus" onClick={(e) => openNew(e.currentTarget)}>新建委任</Button></div></div>
    <div className="at-board">{ATELIER_PHASES.map((phase, i) => <section key={phase.label} className="at-column" data-phase={i}>
      <h3><i />{phase.label}<span>{matching.filter((p) => p.phase === i).length}</span></h3>
      {matching.filter((p) => p.phase === i).map((p) => <article className="at-slip" key={p.id} data-project={p.id}>
        <p className="at-slip-type">{ATELIER_LINES[p.type].label} <span>{p.city}</span></p>
        <button className="at-title-button" type="button" onClick={(e) => showProject(p, e.currentTarget)}>{p.name}</button>
        <p className="at-meta">{memberName(p.lead)} · {shortDay(p.due)}交付</p>
        <div className="at-slip-controls">{i > 0 && <button type="button" aria-label={'退回' + p.name + '的工序'} onClick={() => changePhase(p, i - 1)}>上一步</button>}
          {i < ATELIER_PHASES.length - 1 && <button type="button" aria-label={'推进' + p.name + '的工序'} onClick={() => changePhase(p, i + 1)}>推进工序 <Icon name="right" size={12} /></button>}</div>
      </article>)}</section>)}</div></section>;
}

function Finance({ records, update, exportRows }: {
  records: AtelierRecords; update: (next: AtelierRecords, message: string) => void;
  exportRows: (quarter: string, rows: readonly string[][]) => void;
}) {
  const [quarter, setQuarter] = useState(ATELIER_QUARTER);
  const rows = ATELIER_LEDGER.filter((r) => atelierQuarter(r.date) === quarter);
  const revenue = atelierTotal(rows, 'revenue');
  const received = atelierTotal(rows.filter((row) => atelierPaidDate(row, records)), 'revenue');
  const details = rows.map((row) => [row.id, row.date, atelierProjectFor(row.project, records.projects)?.name ?? row.project,
    row.scope, String(row.revenue), String(row.cost), atelierPaidDate(row, records) ?? '待回款']);
  return <section className="at-page"><div className="at-page-head"><div><h2>营收账务</h2><p>按确认日期归集 · 美元结算</p></div>
    <div className="at-inline"><select aria-label="账务季度" value={quarter} onChange={(e) => setQuarter(e.target.value)}>
      {ATELIER_QUARTERS.map((q) => <option key={q}>{q}</option>)}</select>
      <Button icon="download" onClick={() => exportRows(quarter, [['账单','确认日期','项目','结算事项','营收(USD)','成本(USD)','回款日期'], ...details])}>导出账簿</Button></div></div>
    <div className="at-figures">{[['已回款', received], ['待回款', revenue - received], ['确认毛利', revenue - atelierTotal(rows, 'cost')]].map(([name, value]) =>
      <div className="at-card" key={name}><small>{name}</small><strong>{atelierUsd(Number(value))}</strong></div>)}</div>
    <div className="at-card at-ledger">{rows.map((row) => {
      const paid = atelierPaidDate(row, records);
      return <div className="at-ledger-row" key={row.id}><div><small>{row.date} · {row.id}</small><strong>{row.scope}</strong>
        <span>{atelierProjectFor(row.project, records.projects)?.name}</span></div>
        <div><b>{atelierUsd(row.revenue)}</b><small>成本 {atelierUsd(row.cost)}</small></div>
        <Button title={paid ? '回款日期 ' + paid : '登记本笔回款'} onClick={() => update({
          ...records, paid: { ...records.paid, [row.id]: paid ? null : atelierToday() },
        }, paid ? '已撤销该笔回款' : '已登记账款 ' + atelierUsd(row.revenue))}>{paid ? '撤销回款' : '登记回款'}</Button></div>;
    })}</div></section>;
}

function Team({ records, showMember, invite }: {
  records: AtelierRecords; showMember: (member: AtelierMember, trigger: HTMLElement) => void; invite: (trigger: HTMLElement) => void;
}) {
  return <section className="at-page"><div className="at-page-head"><div><h2>主创团队</h2><p>本周已排 {ATELIER_MEMBERS.reduce((s,m) => s + m.load, 0)} 小时 · 六位主创</p></div>
    <Button icon="plus" onClick={(e) => invite(e.currentTarget)}>邀请协作者</Button></div>
    <div className="at-team">{ATELIER_MEMBERS.map((m) => <button type="button" className="at-card at-person" key={m.id} onClick={(e) => showMember(m, e.currentTarget)}>
      <span className="at-person-line"><Portrait member={m} /><span><strong>{m.name}</strong><small>{m.role}</small></span></span>
      <span>{m.field}</span><span className="at-meter"><i style={{ width: (m.load / m.capacity * 100) + '%' }} /></span>
      <small>{m.load} / {m.capacity} 小时 · {records.projects.filter((p) => p.lead === m.id).length} 项委任</small></button>)}</div>
    {records.invites.length > 0 && <section className="at-card"><h3>协作邀请</h3><DetailRows rows={records.invites.map((i) =>
      [i.email, i.name + ' · ' + i.discipline])} /></section>}</section>;
}

type Asset = (typeof ATELIER_ASSETS)[number];
function AssetSample({ asset }: { asset: Asset }) {
  const [dark, mid, light, paper] = asset.colors;
  return <svg className="at-asset-sample" viewBox="0 0 220 84" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="220" height="84" fill={paper} />
    {asset.type === 'material' ? asset.colors.map((color, i) => <g key={color} transform={`translate(${32 + i * 38} 14) rotate(${-8 + i * 3})`}>
      <rect width="42" height="55" rx="3" fill={color} stroke={dark} strokeWidth=".5" /><circle cx="6" cy="6" r="1.5" fill={paper} /></g>) :
      asset.type === 'space' ? <g fill="none" stroke={dark}><path d="M20 22h174m-165 40h162" opacity=".45" />
        <rect x="51" y="24" width="118" height="35" rx="4" fill={mid} /><path d="M72 42h22m-8-8 8 8-8 8m22-13h38m-38 9h25" stroke={paper} strokeWidth="2" /></g> :
        <g fill={mid} stroke={dark}><path d="m20 60 42-30 40 15 48-26 49 14m-177 36 36-27 48 15 47-28 49 12" fill="none" strokeWidth="1.2" />
          {[[62,30],[102,45],[150,19]].map(([x,y]) => <circle key={x} cx={x} cy={y} r="5" fill={light} />)}</g>}
  </svg>;
}

function Archive({ records, showDetail }: { records: AtelierRecords; showDetail: ShowDetail }) {
  const [term, setTerm] = useState(''), [type, setType] = useState('all');
  const items = ATELIER_ASSETS.filter((a) => (type === 'all' || type === a.type) &&
    [a.name, a.format, a.version, a.note, atelierProjectFor(a.project, records.projects)?.name].join(' ').toLowerCase().includes(term.trim().toLowerCase()));
  return <section className="at-page"><div className="at-page-head"><div><h2>交付资产</h2><p>{items.length} 份交付件 · 版本与制作规格</p></div>
    <div className="at-inline"><input aria-label="检索交付资产" type="search" placeholder="搜索资产或项目" value={term} onChange={(e) => setTerm(e.target.value)} />
      <select aria-label="筛选资产类别" value={type} onChange={(e) => setType(e.target.value)}><option value="all">全部资产</option>
        {Object.entries(ATELIER_ASSET_TYPES).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></div></div>
    <div className="at-assets">{items.map((a) => <button type="button" className="at-card at-asset" key={a.id}
      onClick={(e) => showDetail(e.currentTarget, a.name, <><AssetSample asset={a} /><DetailRows rows={[
        ['所属委任', atelierProjectFor(a.project, records.projects)?.name], ['交付版本', a.version], ['文件格式', a.format],
        ['制作尺寸', a.size], ['工艺记录', a.note],
      ]} /></>)}><AssetSample asset={a} /><span><small>{ATELIER_ASSET_TYPES[a.type]} · {a.version}</small>
        <strong>{a.name}</strong><small>{a.format} · {a.size}</small></span></button>)}</div>
    {items.length === 0 && <p role="status">没有匹配的交付资产。</p>}</section>;
}

function CommissionFields() {
  return <><label>委任名称<input name="name" required maxLength={48} autoComplete="off" /></label>
    <div className="at-form-grid"><label>项目城市<input name="city" required maxLength={22} autoComplete="address-level2" /></label>
      <label>业务类别<select name="type">{lineIds.map((id) => <option key={id} value={id}>{ATELIER_LINES[id].label}</option>)}</select></label>
      <label>负责主创<select name="lead">{ATELIER_MEMBERS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
      <label>初始阶段<select name="phase">{ATELIER_PHASES.map((p,i) => <option key={p.label} value={i}>{p.label}</option>)}</select></label>
      <label>交付日期<input name="due" type="date" required min={atelierToday()} max="9999-12-31" defaultValue={atelierOffsetDay(atelierToday(), 28)} /></label>
      <label>委任预算（USD）<input name="budget" type="number" min={1} max={999999999} step={1} required /></label></div>
    <label>工作范围<input name="scope" required maxLength={100} /></label></>;
}

function trapTab(event: React.KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== 'Tab') return;
  const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:enabled,input:enabled,select:enabled,textarea:enabled'))
    .filter((el) => el.tabIndex >= 0 && el.getClientRects().length);
  const first = controls[0], last = controls.at(-1), active = event.currentTarget.ownerDocument.activeElement;
  if ((event.shiftKey && active === first) || (!event.shiftKey && active === last)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

function csvText(rows: readonly (readonly string[])[]): string {
  const cell = (value: string) => '"' + (/^\s*[=+@-]/.test(value) ? "'" : '') + value.replaceAll('"', '""') + '"';
  return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

export interface AtelierOsWorkspaceProps {
  readonly euId?: string;
  readonly theme?: string;
  readonly palette?: string;
  readonly layout?: string;
  readonly reducedMotion?: boolean;
  readonly lowGpu?: boolean;
  readonly semanticContent?: SemanticContentPayload;
}

export function AtelierOsWorkspace({
  euId = 'eu_L0_at_workspace', theme: themeProp, palette: paletteProp, layout: layoutProp,
  lowGpu = false, reducedMotion: reducedMotionProp, semanticContent,
}: AtelierOsWorkspaceProps = {}) {
  const prefersReducedMotion = useReducedMotion();
  const reducedMotion = Boolean(reducedMotionProp) || prefersReducedMotion;
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(themeProp) ? themeProp : 'light');
  const [palette, setPalette] = useState<AtelierPalette>(isAtelierPalette(paletteProp) ? paletteProp : 'warm-jade');
  const [layout, setLayout] = useState<AtelierLayout>(isAtelierLayout(layoutProp) ? layoutProp : 'studio');
  const [collapsed, setCollapsed] = useState(false);
  const [route, setRoute] = useState<AtelierRoute>('overview');
  const [day, setDay] = useState(atelierToday);
  const [range, setRange] = useState<AtelierRange>('half');
  const [records, setRecords] = useState<AtelierRecords>(ATELIER_RECORDS);
  const [studioLine, setStudioLine] = useState('all');
  const [panel, setPanel] = useState<DialogPanel | null>(null);
  const [replay, setReplay] = useState(0);
  const [query, setQuery] = useState('');
  const [formError, setFormError] = useState('');
  const [receipt, setReceipt] = useState<{ message: string } | null>(null);

  const stageRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const commandRef = useRef<HTMLButtonElement>(null);
  const modalRef = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const createdProject = useRef<string | null>(null);
  const previousRects = useRef<Map<string, DOMRect> | null>(null);
  const previousLayoutProp = useRef(layoutProp);
  const open = panel !== null;

  useInsertionEffect(() => {
    if (document.getElementById('kaiwu-atelier-styles') ||
        document.defaultView?.getComputedStyle(document.documentElement).getPropertyValue('--at-paper').trim()) return;
    const style = document.createElement('style');
    style.id = 'kaiwu-atelier-styles';
    style.textContent = ATELIER_STYLES_CSS;
    document.head.prepend(style);
  }, []);

  const switchLayout = useCallback((next: AtelierLayout) => {
    if (next === layout) return;
    const stage = stageRef.current;
    previousRects.current = stage && !reducedMotion ? captureChildRects(stage) : null;
    setLayout(next);
  }, [layout, reducedMotion]);

  useDocumentLayout(() => { if (isThemeMode(themeProp)) setTheme(themeProp); }, [themeProp]);
  useDocumentLayout(() => { if (isAtelierPalette(paletteProp)) setPalette(paletteProp); }, [paletteProp]);
  useDocumentLayout(() => {
    if (previousLayoutProp.current !== layoutProp && isAtelierLayout(layoutProp)) switchLayout(layoutProp);
    previousLayoutProp.current = layoutProp;
  }, [layoutProp, switchLayout]);

  useDocumentLayout(() => {
    const doc = stageRef.current?.ownerDocument;
    if (!doc) return;
    applyDocumentThemeState(doc, { theme, palette, layout });
    doc.documentElement.style.colorScheme = theme;
  }, [theme, palette, layout]);

  useDocumentLayout(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const first = previousRects.current;
    previousRects.current = null;
    if (first) playFlipFromRects(stage, first, { durationMs: 200, easingCssVar: '--at-ease', reducedMotion });
    else if (reducedMotion) cancelFlipAnimations(stage);
    return () => cancelFlipAnimations(stage);
  }, [layout, reducedMotion]);

  useEffect(() => {
    const view = stageRef.current?.ownerDocument.defaultView;
    if (!view) return;
    const restore = () => setRecords(readAtelierRecords(view));
    restore();
    const onStorage = (e: StorageEvent) => { if (e.key === ATELIER_STORAGE_KEY || e.key === null) restore(); };
    view.addEventListener('storage', onStorage);
    return () => view.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    const view = stageRef.current?.ownerDocument.defaultView;
    if (!view || view.parent !== view) return;
    const readHash = () => {
      const id = view.location.hash.slice(2);
      setRoute(view.location.hash.startsWith('#/') && Object.hasOwn(ATELIER_ROUTES, id) ? id as AtelierRoute : 'overview');
      setPanel(null);
    };
    readHash();
    view.addEventListener('hashchange', readHash);
    return () => view.removeEventListener('hashchange', readHash);
  }, []);

  useEffect(() => {
    if (!receipt) return;
    const timer = setTimeout(() => setReceipt(null), 3200);
    return () => clearTimeout(timer);
  }, [receipt]);

  function navigate(next: AtelierRoute) {
    setRoute(next);
    const view = stageRef.current?.ownerDocument.defaultView;
    if (view && view.parent === view && next !== route) {
      try { view.history.pushState(null, '', '#/' + next); } catch { /* A sandbox may only allow in-place navigation. */ }
    }
  }

  const openPanel = useCallback((next: DialogPanel, trigger: HTMLElement | null) => {
    if (!modalRef.current?.open) returnFocus.current = trigger ?? commandRef.current;
    setQuery('');
    setFormError('');
    setPanel(next);
  }, []);

  useEffect(() => {
    const doc = stageRef.current?.ownerDocument;
    if (!doc) return;
    const shortcut = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      if (modalRef.current?.open) return;
      const active = doc.activeElement;
      openPanel({ kind: 'command' }, active instanceof HTMLElement && active !== doc.body ? active : commandRef.current);
    };
    doc.addEventListener('keydown', shortcut);
    return () => doc.removeEventListener('keydown', shortcut);
  }, [openPanel]);

  useDocumentLayout(() => {
    const dialog = modalRef.current;
    if (!dialog) return;
    if (panel) {
      if (!dialog.open) dialog.showModal();
      (dialog.querySelector<HTMLElement>('input') ?? dialog.querySelector('button'))?.focus({ preventScroll: true });
    } else {
      if (dialog.open) dialog.close();
      const target = returnFocus.current;
      returnFocus.current = null;
      const newProjectButton = createdProject.current && stageRef.current?.querySelector<HTMLButtonElement>(
        `[data-project="${createdProject.current}"] .at-title-button`,
      );
      createdProject.current = null;
      if (newProjectButton) newProjectButton.focus();
      else if (target) (target.isConnected ? target : titleRef.current)?.focus({ preventScroll: true });
    }
  }, [panel]);

  function update(next: AtelierRecords, message: string) {
    setRecords(next);
    const view = stageRef.current?.ownerDocument.defaultView;
    if (view) writeAtelierRecords(view, next);
    setReceipt({ message });
  }

  function download(filename: string, content: string, mime: string) {
    const doc = stageRef.current?.ownerDocument, view = doc?.defaultView;
    if (!doc || !view) return;
    const url = view.URL.createObjectURL(new Blob([content], { type: mime }));
    const link = doc.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    view.setTimeout(() => view.URL.revokeObjectURL(url), 1000);
    setReceipt({ message: '已导出 ' + filename });
  }

  const showDetail: ShowDetail = (trigger, title, content) => openPanel({ kind: 'detail', title, content }, trigger);
  function showProject(p: AtelierProject, trigger: HTMLElement) {
    showDetail(trigger, p.name, <DetailRows rows={[
      ['业务线', ATELIER_LINES[p.type].label], ['城市', p.city], ['主创', memberName(p.lead)], ['工序', ATELIER_PHASES[p.phase]!.label],
      ['交付日期', p.due], ['委任预算', atelierUsd(p.budget)], ['工作范围', p.scope],
    ]} />);
  }
  function showMember(m: AtelierMember, trigger: HTMLElement) {
    const projects = records.projects.filter((p) => p.lead === m.id);
    showDetail(trigger, m.name, <><p>{m.role} · {m.field}</p><DetailRows rows={[
      ['本周排班', m.load + ' / ' + m.capacity + ' 小时'], ...projects.map((p) => [p.name, ATELIER_PHASES[p.phase]!.label] as const),
    ]} /></>);
  }
  function showReview(r: AtelierReview, trigger: HTMLElement) {
    showDetail(trigger, r.name, <DetailRows rows={[
      ['审稿时间', r.date + ' · ' + r.time + '（' + r.minutes + ' 分钟）'], ['会审地点', r.venue],
      ['所属委任', atelierProjectFor(r.project, records.projects)?.name], ['审定事项', r.decision],
    ]} />);
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (field: string) => String(data.get(field) ?? '').trim();
    const name = value('name');
    if (panel?.kind === 'new') {
      const city = value('city'), scope = value('scope'), type = value('type'), due = value('due');
      const phase = Number(value('phase')), budget = Number(value('budget')), lead = value('lead');
      if (!name || !city || !scope || !Object.hasOwn(ATELIER_LINES, type) || !ATELIER_PHASES[phase] ||
          !ATELIER_MEMBERS.some((m) => m.id === lead) || !atelierIsDay(due) || due < atelierToday() ||
          !Number.isInteger(budget) || budget < 1 || budget > 999999999) {
        setFormError('请补全委任名称、城市、交付日期、预算和工作范围。');
        return;
      }
      const id = 'commission-' + (globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36));
      const project: AtelierProject = { id, name, city, type: type as AtelierLine, lead, phase, due, budget, scope };
      createdProject.current = id;
      setStudioLine('all');
      update({ ...records, projects: [...records.projects, project] }, '已创建委任「' + name + '」');
      navigate('studio');
    } else if (panel?.kind === 'invite') {
      const email = value('email'), discipline = value('discipline');
      if (!name || !email || !discipline) { setFormError('请填写姓名、联系邮箱和协作方向。'); return; }
      if (records.invites.some((invite) => invite.email.toLowerCase() === email.toLowerCase())) {
        setFormError('此邮箱已有协作邀请。'); return;
      }
      update({ ...records, invites: [...records.invites, { name, email, discipline, date: atelierToday() }] }, '已登记协作邀请');
      download('霁云协作邀请.txt', '致 ' + name + '\n\n霁云事务所诚邀您参与「' + discipline + '」的协作。\n\n' + email + '\n' + atelierToday(), 'text/plain;charset=utf-8');
    }
    setPanel(null);
  }

  const entries = [
    ...routeIds.map((id) => ({ label: ATELIER_ROUTES[id].label, detail: ATELIER_ROUTES[id].summary, icon: id as Glyph,
      run: () => { navigate(id); setPanel(null); } })),
    { label: '新建委任', detail: '登记项目、主创与交付日期', icon: 'plus' as Glyph, run: () => openPanel({ kind: 'new' }, null) },
  ];
  const search = query.trim().toLowerCase();
  const matches = entries.filter((item) => (item.label + item.detail).toLowerCase().includes(search));
  const projectHits = search ? records.projects.filter((p) => (p.name + p.city).toLowerCase().includes(search)) : [];
  const today = atelierToday();
  const now = Date.now();
  const upcomingReviews = ATELIER_REVIEWS.filter((r) =>
    Date.parse(r.date + 'T' + r.time + ':00+08:00') >= now && r.date < atelierOffsetDay(today, 7));
  const nextReview = upcomingReviews[0];
  const semanticText = (key: string, fallback: string) => {
    const value = semanticContent?.narrativeAtoms[key];
    return typeof value === 'string' && value.trim() ? value : fallback;
  };
  const title = semanticText('at.narrative.workspace_title', ATELIER_NARRATIVE.workspaceTitle);
  const summary = semanticText('at.narrative.sprint_summary', ATELIER_NARRATIVE.sprintSummary);
  const newCommission = (trigger: HTMLElement) => openPanel({ kind: 'new' }, trigger);
  const dialogTitle = panel?.kind === 'detail' ? panel.title : panel?.kind === 'new' ? '新建委任' :
    panel?.kind === 'invite' ? '邀请协作者' : '工作区命令盘';

  return <div className="at-workspace" data-eu-id={euId} data-theme={theme} data-palette={palette} data-low-gpu={lowGpu} data-reduced-motion={reducedMotion}>
    <RefractiveGlassDock className="at-dock" euId="eu_L1_at_nav" navEuId="eu_L2_at_route_dock"
      mode="collapsible-sidebar" collapsed={collapsed} onToggleCollapse={setCollapsed} collapseToggleEuId="eu_L2_at_collapse"
      collapseLabels={{ expand: '展开侧栏', collapse: '折叠侧栏' }} activeRouteId={route}
      onSelectRoute={(id) => { if (Object.hasOwn(ATELIER_ROUTES, id)) navigate(id as AtelierRoute); }}
      groups={ATELIER_GROUPS.map((group) => ({ ...group, showHeader: false, items: group.routes.map((id) => ({
        id, label: ATELIER_ROUTES[id].label, euId: ATELIER_ROUTES[id].euId, icon: <Icon name={id} />,
      })) }))} ariaLabel="霁云工作区导航" reducedMotion={reducedMotion} lowGpu={lowGpu}
      physics={{ kernel: 'gaussian', radiusPx: 55, maxScale: 1.26, backplateScaleGain: .08 }}
      brandSlot={<><span className="at-mark"><Icon name="seal" size={30} /></span>
        <span className="kw-rg-dock-label at-brand"><strong>霁云事务</strong><small>Atelier Jiyun · Studio OS</small></span>
        <span className="at-rail-caption">事务所工作区</span></>}
      footerSlot={<>{records.reminders && nextReview && <button type="button" className="at-reminder"
        title={nextReview.name} aria-label={'查看审稿：' + nextReview.name}
        onClick={(e) => showReview(nextReview, e.currentTarget)}><Icon name="calendar" size={17} /><span className="kw-rg-dock-label">
          待审稿</span><strong>{upcomingReviews.length} 场</strong></button>}
        <button type="button" className="at-profile" aria-label="查看沈砚的主创档案" onClick={(e) => showMember(ATELIER_MEMBERS[0], e.currentTarget)}>
          <Portrait member={ATELIER_MEMBERS[0]} /><span className="kw-rg-dock-label"><strong>沈砚</strong><small>事务所主理人</small></span></button></>} />
    <main className="at-stage at-main-glass" ref={stageRef} data-eu-id="eu_L1_at_stage" data-layout={layout} data-route={route}
      aria-labelledby="at-workspace-title" aria-describedby="at-sprint-summary">
      <header className="at-topbar" data-flip-id="at-heading"><div className="at-mast">
        <p className="at-date-line"><Icon name="sun" size={15} /><time dateTime={today}>{mastheadDate.format(new Date(today + 'T12:00:00Z'))}</time></p>
        <h1 id="at-workspace-title" tabIndex={-1} ref={titleRef}>{title}</h1>
        <p id="at-sprint-summary" className="at-sr-only">{summary}</p></div>
        <div className="at-tools">
          <Button icon="replay" onClick={() => setReplay((value) => value + 1)}>重播动效</Button>
          <button type="button" className="at-command" id="at-cmd-trigger" ref={commandRef} data-eu-id="eu_L2_at_command"
            aria-label="打开命令盘" aria-haspopup="dialog" aria-controls="at-dialog" aria-expanded={open && panel.kind === 'command'}
            aria-keyshortcuts="Meta+K Control+K" onClick={(e) => openPanel({ kind: 'command' }, e.currentTarget)}>
            <Icon name="command" size={15} />命令盘 <kbd aria-hidden="true">⌘ K</kbd></button>
          <Button className="at-primary" icon="plus" aria-haspopup="dialog" onClick={(e) => newCommission(e.currentTarget)}>新建委任</Button></div>
      </header>
      {route === 'overview' && <>
        <section className="at-daybook" data-eu-id="eu_L2_at_daybook" aria-label="交付与审稿">
          <SprintCard projects={records.projects} openBoard={() => navigate('studio')} showDetail={showDetail} showMember={showMember} />
          <CalendarCard day={day} selectDay={setDay} showReview={showReview} /></section>
        <Metrics records={records} reducedMotion={reducedMotion} lowGpu={lowGpu} />
        <section className="at-analysis" data-eu-id="eu_L2_at_analysis" aria-label="事务所营收分析">
          <Revenue range={range} setRange={setRange} reducedMotion={reducedMotion} showDetail={showDetail}
            exportCsv={(series) => download('霁云营收成本-' + range + '.csv', csvText([['周期','营收(USD)','成本(USD)'],
              ...series.map((p) => [p.id, String(p.revenue), String(p.cost)])]), 'text/csv;charset=utf-8')} />
          <BusinessMix projects={records.projects} /></section></>}
      {route === 'studio' && <Studio projects={records.projects} line={studioLine} setLine={setStudioLine} showProject={showProject} openNew={newCommission}
        changePhase={(project, phase) => update({ ...records, projects: records.projects.map((p) => p.id === project.id ? { ...p, phase } : p) },
          project.name + '已转入' + ATELIER_PHASES[phase]!.label)} />}
      {route === 'finance' && <Finance records={records} update={update}
        exportRows={(quarter, rows) => download('霁云账簿-' + quarter + '.csv', csvText(rows), 'text/csv;charset=utf-8')} />}
      {route === 'team' && <Team records={records} showMember={showMember} invite={(trigger) => openPanel({ kind: 'invite' }, trigger)} />}
      {route === 'archive' && <Archive records={records} showDetail={showDetail} />}
      {route === 'settings' && <section className="at-page"><div className="at-page-head"><div><h2>工作区设置</h2><p>案台偏好与业务备份</p></div></div>
        <div className="at-card at-settings">
          <label>明暗模式<select value={theme} onChange={(e) => { if (isThemeMode(e.target.value)) setTheme(e.target.value); }}>
            <option value="light">宣纸日光</option><option value="dark">深焙暗夜</option></select></label>
          <label>材质色板<select value={palette} onChange={(e) => { if (isAtelierPalette(e.target.value)) setPalette(e.target.value); }}>
            {ATELIER_PALETTE_ORDER.map((id) => <option key={id} value={id}>{ATELIER_PALETTES[id].label}</option>)}</select></label>
          <label>案台布局<select value={layout} onChange={(e) => { if (isAtelierLayout(e.target.value)) switchLayout(e.target.value); }}>
            {layoutIds.map((id) => <option key={id} value={id}>{ATELIER_LAYOUTS[id]}</option>)}</select></label>
          <label>侧栏审稿提醒<input type="checkbox" checked={records.reminders} onChange={(e) =>
            update({ ...records, reminders: e.target.checked }, e.target.checked ? '已开启审稿提醒' : '已关闭审稿提醒')} /></label>
          <div><span>工作区快照<small>{records.projects.length} 项委任 · {ATELIER_LEDGER.length} 笔账目</small></span>
            <Button icon="download" onClick={() => download('霁云事务所.json', JSON.stringify({
              ...records, accounts: ATELIER_LEDGER.map((r) => ({ ...r, paidAt: atelierPaidDate(r, records) })),
              reviews: ATELIER_REVIEWS, assets: ATELIER_ASSETS, preferences: { theme, palette, layout },
            }, null, 2), 'application/json')}>导出 JSON</Button></div></div></section>}
    </main>
    {replay > 0 && !reducedMotion && !lowGpu && <span key={replay} className="at-replay-light" aria-hidden="true" />}
    <dialog ref={modalRef} id="at-dialog" className="at-dialog" data-eu-id="eu_L1_at_dialog" data-state={open ? 'open' : 'closed'}
      aria-modal="true" aria-labelledby="at-dialog-title" onCancel={(e) => { e.preventDefault(); setPanel(null); }}
      onClose={(e) => { if (!e.currentTarget.open) setPanel(null); }} onKeyDown={(e) => {
        if (e.key === 'Escape') { e.preventDefault(); setPanel(null); } else trapTab(e);
      }}>
      {panel && <><div className="at-card-head"><h2 id="at-dialog-title">{dialogTitle}</h2>
        <button type="button" aria-label="关闭弹窗" className="at-icon" onClick={() => setPanel(null)}><Icon name="close" size={15} /></button></div>
        {panel.kind === 'command' && <><input id="at-command-query" type="search" aria-label="搜索命令或委任" placeholder="搜索命令或委任…"
          value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); modalRef.current?.querySelector<HTMLButtonElement>('.at-results button')?.click(); }
            if (e.key === 'ArrowDown') { e.preventDefault(); modalRef.current?.querySelector<HTMLButtonElement>('.at-results button')?.focus(); }
          }} />
          <div className="at-results">{matches.map((item) => <button type="button" key={item.label} onClick={item.run}>
            <Icon name={item.icon} /><span><strong>{item.label}</strong><small>{item.detail}</small></span><Icon name="right" size={13} /></button>)}
            {projectHits.map((p) => <button type="button" key={p.id} onClick={(e) => showProject(p, e.currentTarget)}><Icon name="studio" />
              <span><strong>{p.name}</strong><small>{p.city} · {memberName(p.lead)}</small></span><Icon name="right" size={13} /></button>)}
            {!matches.length && !projectHits.length && <p role="status">没有匹配的命令或委任。</p>}</div></>}
        {panel.kind === 'detail' && <div className="at-detail">{panel.content}</div>}
        {(panel.kind === 'new' || panel.kind === 'invite') && <form key={panel.kind} className="at-form" onSubmit={submit}>
          {panel.kind === 'new' ? <CommissionFields /> : <><label>协作者姓名<input name="name" required maxLength={36} autoComplete="name" /></label>
            <label>联系邮箱<input name="email" type="email" required maxLength={120} autoComplete="email" /></label>
            <label>拟协作方向<input name="discipline" required maxLength={60} /></label></>}
          {formError && <p role="alert">{formError}</p>}
          <div className="at-form-actions"><Button onClick={() => setPanel(null)}>取消</Button>
            <button className="at-button at-primary" type="submit">{panel.kind === 'new' ? '创建委任' : '登记并下载邀请函'}</button></div>
        </form>}</>}
    </dialog>
    <div className="at-toast" data-eu-id="eu_L1_at_toast" data-state={receipt ? 'visible' : 'idle'} role="status" aria-live="polite" aria-atomic="true">
      {receipt?.message}</div>
  </div>;
}
