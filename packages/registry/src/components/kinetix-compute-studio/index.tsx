import React, { useCallback, useEffect, useId, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { OrbitProgressArc, RefractiveGlassDock, SlidingSegmentedControl, useGlassSheen } from '../refractive-glass-dock/index.js';
import {
  ACCELERATORS, CLUSTER_SUMMARY, HOSTS, LEVELS, LOADS, MODELS, OPERATIONS_KEY, REGIONS, ROUTE_GROUPS,
  ROUTES, STUDIO_TITLE, WINDOWS, appendEvent, formatNumber, isRoute, readOperations, summarize,
  type EventRow, type Host, type Load, type ModelId, type Operations, type RegionId, type Route, type StressJob, type Telemetry,
} from './kinetix-data.js';
import { LAYOUT_IDS, LAYOUT_LABELS, PALETTES, PALETTE_IDS, isLayout, isPalette, type Layout, type Palette } from './kinetix-theme.js';
import { KINETIX_STYLE_ID, KINETIX_STYLES_CSS } from './styles.js';

const useDocumentLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const PATHS = {
  telemetry: 'M3 12h4l3-8 4 16 3-8h4',
  pipelines: 'M3 4h6v6H3z M15 14h6v6h-6z M6 10v7h9 M9 7h9v7',
  latency: 'M3 19h18 M5 16v-4m4 4V6m4 10V9m4 7V4m4 12v-6',
  nodes: 'M6 6h12v12H6z M9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4 M9 9h6v6H9z',
  logs: 'M5 3h11l3 3v15H5z M15 3v5h4M8 11h8m-8 4h8',
  policy: 'm12 3 8 3v6c0 4-4.5 7-8 9-3.5-2-8-5-8-9V6z M8.5 12l2.5 2.5 4.5-5',
  command: 'M8 8v8h8V8z M8 8H5.5a2.5 2.5 0 1 1 2.5-2.5V8Zm8 0V5.5A2.5 2.5 0 1 1 18.5 8H16ZM8 16v2.5a2.5 2.5 0 1 1-2.5-2.5H8Zm8 0h2.5a2.5 2.5 0 1 1-2.5 2.5V16Z',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2m0-14-2 2M7 17l-2 2',
  moon: 'M20 15a9 9 0 0 1-11-11A9 9 0 1 0 20 15Z',
  stress: 'm13 2-9 12h7l-1 8 10-14h-7z',
  download: 'M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4',
  ingress: 'M12 12v9m-4 0h8 M9 9a4 4 0 0 0 0 6m6-6a4 4 0 0 1 0 6M6 6a8 8 0 0 0 0 12m12-12a8 8 0 0 1 0 12',
  aperture: 'm12 2 8.7 5v10L12 22l-8.7-5V7z M12 2l4 7H8l-4.7 8m17.4-10-4 10H8l-4.7-10M12 22l-4-5',
  close: 'm5 5 14 14M19 5 5 19',
} as const;
function Icon({ name, size = 18 }: { name: keyof typeof PATHS; size?: number }) {
  return <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>;
}
const groups = ROUTE_GROUPS.map(({ id, label, routes }) => ({
  id, label, euId: `eu_L3_kx_${id}_group`,
  items: routes.map((route) => ({ id: route, label: ROUTES[route].label, icon: <Icon name={route} />, euId: `eu_L4_kx_route_${route}` })),
}));

type Update = (patch: Partial<Operations>, message?: string, context?: string, level?: EventRow['level']) => void;
type Dialog = { mode: 'command' | 'stress' } | { mode: 'node'; host: Host };

function Heading({ icon, children }: { icon: keyof typeof PATHS; children: React.ReactNode }) {
  return <h2 className="kx-heading"><Icon name={icon} size={16} />{children}</h2>;
}

function Spark({ points }: { points: readonly number[] }) {
  const lo = Math.min(...points);
  const span = Math.max(...points) - lo || 1;
  const pairs = points.map((v, i) => `${1 + i * 126 / (points.length - 1)},${33 - (v - lo) / span * 29}`);
  return <svg className="kx-spark" viewBox="0 0 128 36" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 34H128" stroke="var(--kx-line)" strokeDasharray="2 4" />
    <polyline points={pairs.join(' ')} fill="none" stroke="currentColor" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
  </svg>;
}

function Throughput({ stats, profile, setProfile, still }: {
  stats: Telemetry; profile: Load; setProfile: (id: Load) => void; still: boolean;
}) {
  const [selected, setSelected] = useState<'ingress' | RegionId>('ingress');
  const region = stats.regions.find((r) => r.id === selected);
  const sheen = useGlassSheen(still);
  const trace = LOAD_TRACES[profile];
  return <article className="kx-card kx-thru kx-glass" data-eu-id="eu_L3_kx_throughput_card" data-state={profile} {...sheen}>
    <div className="kx-head"><Heading icon="telemetry">全网 Token 吞吐量</Heading>
      <div id="kx-load-profile"><SlidingSegmentedControl options={LOADS} value={profile} onChange={setProfile} ariaLabel="负载档位" reducedMotion={still} /></div>
    </div>
    <div className="kx-reading-row">
      <div className="kx-reading" role="img" aria-label={formatNumber(stats.throughput) + ' Token 每秒'}><div className="kx-reel">
        <ExactGlyphReel euId="eu_L4_kx_throughput_readout" value={formatNumber(stats.throughput)} label="全网 Token 吞吐量"
          fontSizePx={52} durationMs={520} compact showControls={false} tabularMono reducedMotion={still} />
      </div><span className="kx-unit">tok/s</span></div>
      <div className="kx-history"><Spark points={trace} /><small>近 12 个采样点</small></div>
    </div>
    <figure className="kx-topology">
      <figcaption><strong>路由拓扑</strong><small className="kx-status">{stats.regions.filter((r) => r.online).length} 条活动链路</small></figcaption>
      <div className="kx-map">
        <svg viewBox="0 0 320 114" preserveAspectRatio="none" className="kx-wires" aria-hidden="true">
          {['M0 57H70C128 57 118 17 172 17H320', 'M0 57H320', 'M0 57H70C128 57 118 97 172 97H320'].map((d, i) =>
            <g key={d} className={selected === 'ingress' || selected === stats.regions[i]?.id ? 'kx-wire-active' : undefined}>
              <path d={d} fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke" /><circle cx={198 + 14 * i} cy={17 + 40 * i} r="2.4" fill="currentColor" />
            </g>)}
        </svg>
        <button className="kx-map-node kx-ingress" type="button" aria-pressed={selected === 'ingress'} onClick={() => setSelected('ingress')}>
          <Icon name="ingress" /><span><strong>Ingress</strong><small>路由网关</small></span></button>
        {stats.regions.map((r) => <button type="button" key={r.id} className="kx-map-node" data-region={r.id}
          aria-pressed={selected === r.id} onClick={() => setSelected(r.id)}>
          <span className="kx-led" data-off={!r.online} /><strong>{r.label} {r.gpu}</strong><small>{r.code}</small></button>)}
      </div>
      <div className="kx-map-detail" aria-live="polite"><span>{region ? region.label + '推理池' : '全网路由网关'}</span>
        <small>{formatNumber(region?.tps ?? stats.throughput)} tok/s · P95 {stats.p95 + (region?.latency ?? 0)} ms</small></div>
    </figure>
  </article>;
}
const LOAD_TRACES: Record<Load, number[]> = {
  balanced: [3, 4, 2, 5, 4, 6, 5, 9, 8, 10, 9, 12], burst: [2, 5, 4, 7, 13, 9, 8, 13, 10, 14, 11, 15],
  eco: [7, 5, 6, 5, 7, 5, 4, 5, 4, 3, 5, 4],
};

function Cache({ ops, stats, update, still }: { ops: Operations; stats: Telemetry; update: Update; still: boolean }) {
  const sheen = useGlassSheen(still);
  return <article className="kx-card kx-cache kx-glass" data-eu-id="eu_L3_kx_cache_card" {...sheen}>
    <div className="kx-head"><Heading icon="nodes">缓存与显存</Heading><small className="kx-code">KV / VRAM</small></div>
    <div className="kx-cache-display">
      <div className="kx-dial">
        <svg viewBox="0 0 168 168" className="kx-ticks" aria-hidden="true">
          {Array.from({ length: 60 }, (_, i) => <line key={i} x1="84" y1="3" x2="84" y2={i % 5 === 0 ? 11 : 7}
            transform={`rotate(${i * 6} 84 84)`} stroke={i % 5 === 0 ? 'var(--kx-ice)' : 'var(--kx-line)'} />)}
          <circle cx="84" cy="84" r="53" stroke="var(--kx-line)" fill="none" />
          <circle cx="84" cy="84" r="53" transform="rotate(-90 84 84)" stroke="var(--kx-jade)" strokeWidth="2.2"
            pathLength="100" strokeDasharray={`${stats.memory} 100`} fill="none" />
        </svg>
        <OrbitProgressArc percent={stats.hit} size={130} strokeWidth={4} label="KV 缓存命中率" caption="缓存命中率"
          valueColor="var(--kx-amber)" trackColor="var(--kx-line)" />
      </div>
      <dl className="kx-gauge-key"><div><dt><i />显存占比</dt><dd>{stats.memory}%</dd></div>
        <div><dt>已启用加速</dt><dd>{Object.values(ops.accelerators).filter(Boolean).length} / {ACCELERATORS.length}</dd></div></dl>
    </div>
    <div className="kx-switches">{ACCELERATORS.map(({ id, label, detail }) => <button type="button" role="switch" key={id}
      className="kx-switch" aria-label={label} aria-checked={ops.accelerators[id]} data-acceleration={id}
      onClick={() => update({ accelerators: { ...ops.accelerators, [id]: !ops.accelerators[id] } },
        label + (ops.accelerators[id] ? ' 已停用' : ' 已启用'), '推理加速')}>
      <strong>{label}</strong><small>{detail}</small><i className="kx-switch-track" /></button>)}</div>
  </article>;
}

function Health({ stats, profile }: { stats: Telemetry; profile: Load }) {
  const metrics = [
    ['P95 首字延迟', stats.p95, 'ms', 'TTFT', 'amber'], ['活跃推理实例', stats.workers, '台', 'WORKERS', 'jade'],
    ['每百万 Token 成本', '$' + stats.cost.toFixed(2), '', 'USD / 1M', 'ice'], ['SLA 可用性', stats.sla.toFixed(2), '%', '30 DAYS', 'jade'],
  ] as const;
  return <section className="kx-kpis" data-eu-id="eu_L2_kx_kpis" aria-label="推理健康指标">
    {metrics.map(([label, value, unit, caption, tone], i) => <article className="kx-kpi kx-card" key={label} data-tone={tone}>
      <h3>{label}</h3><div className="kx-kpi-number">{value}<small>{unit}</small></div>
      <div className="kx-kpi-trace"><small>{caption}</small><Spark points={LOAD_TRACES[profile].slice(i, i + 8)} /></div>
    </article>)}
  </section>;
}

function downloadFile(filename: string, contents: string, type: string) {
  const href = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement('a');
  link.href = href; link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
}
function Spectrum({ ops, stats, update, notify, still }: { ops: Operations; stats: Telemetry; update: Update; notify: (s: string) => void; still: boolean }) {
  const [modelId, setModelId] = useState<ModelId>('r3');
  const active = stats.spectrum.find((row) => row.model.id === modelId)!;
  const top = Math.max(90, Math.ceil(Math.max(...stats.spectrum.map((r) => Math.max(r.tps / 1000, r.latency))) / 30) * 30);
  const options = WINDOWS.map((id) => ({ id, label: id }));
  function exportSpectrum() {
    const rows = stats.spectrum.map((r) => [ops.window, r.model.name, r.latency, r.tps].join(','));
    downloadFile(`kinetix-spectrum-${ops.window}.csv`, ['window,model,p95_ms,tokens_per_second', ...rows].join('\r\n'), 'text/csv;charset=utf-8');
    notify('已导出 ' + ops.window + ' 模型频谱');
  }
  return <section className="kx-card kx-spectrum" data-eu-id="eu_L2_kx_spectrum" data-window={ops.window}>
    <div className="kx-head"><Heading icon="latency">模型延迟与吞吐频谱</Heading>
      <div className="kx-actions"><SlidingSegmentedControl options={options} value={ops.window} onChange={(window) => update({ window })}
        ariaLabel="频谱时间范围" reducedMotion={still} /><button type="button" className="kx-button" aria-label="导出 CSV 遥测报表" onClick={exportSpectrum}><Icon name="download" size={14} />CSV</button></div>
    </div>
    <div className="kx-legend"><span><i />首字 P95 · ms</span><span><i />吞吐 · k tok/s</span></div>
    <div className="kx-plot">
      <div className="kx-axis" aria-hidden="true">{[top, top * 2 / 3, top / 3, 0].map((v) => <small key={v}>{v}</small>)}</div>
      <div className="kx-bars">{stats.spectrum.map((r) => <button type="button" key={r.model.id} className="kx-bar-pair" aria-pressed={r === active}
        aria-label={`${r.model.name}，${r.latency} 毫秒，${r.tps} tok/s`} onClick={() => setModelId(r.model.id)}>
        <span className="kx-columns"><i style={{ height: r.latency / top * 100 + '%' }} /><i style={{ height: r.tps / (top * 1000) * 100 + '%' }} /></span>
        <small>{r.model.short}</small></button>)}</div>
    </div>
    <div className="kx-map-detail"><strong>{active.model.name}</strong><small>{ops.window} · P95 {active.latency} ms · {formatNumber(active.tps)} tok/s</small></div>
  </section>;
}

function Queue({ ops, stats, update, job, remaining, open, stop }: {
  ops: Operations; stats: Telemetry; update: Update; job: StressJob | null; remaining: number; open: (trigger: HTMLElement) => void; stop: () => void;
}) {
  const first = Math.round(ops.quota * 0.47), second = Math.round(ops.quota * 0.34);
  const lanes = [['P0', '交互式对话', first], ['P1', '多模态解析', second], ['P2', '向量批处理', ops.quota - first - second]] as const;
  return <section className="kx-card kx-queue" data-eu-id="eu_L2_kx_queue" data-state={job?.state ?? 'idle'}>
    <div className="kx-head"><Heading icon="pipelines">推理压测队列</Heading>
      <small className="kx-status">{job?.state === 'running' ? '压测中' : '按优先级调度'}</small></div>
    <div className="kx-quota"><label htmlFor="kx-queue-quota">并发配额</label><output htmlFor="kx-queue-quota">{ops.quota} 路</output></div>
    <input type="range" id="kx-queue-quota" min={16} max={128} step={4} value={ops.quota}
      onChange={(e) => update({ quota: e.currentTarget.valueAsNumber })} />
    <div className="kx-range-ticks"><small>16</small><small>预计 P95 {stats.p95} ms</small><small>128</small></div>
    <ul className="kx-lanes">{lanes.map(([p, label, routes]) =>
      <li key={p}><b>{p}</b><span>{label}</span><strong>{routes} 路</strong></li>)}</ul>
    <div className="kx-job"><small aria-live="polite">{job ? MODELS.find((m) => m.id === job.model)?.short + ' · ' +
      ({ running: '运行中', completed: '已完成', stopped: '已停止' })[job.state] : '当前无压测任务'}</small>
      {job?.state === 'running' ? <><small>{remaining}s</small><button type="button" className="kx-link" onClick={stop}>停止压测</button></> :
        <button type="button" className="kx-link" onClick={(e) => open(e.currentTarget)}>下发压测 ↗</button>}</div>
  </section>;
}

function RegionSelect({ value, setValue }: { value: string; setValue: (id: string) => void }) {
  return <label className="kx-field-inline">可用区<select aria-label="可用区" value={value} onChange={(e) => setValue(e.currentTarget.value)}>
    <option value="all">全部可用区</option>{REGIONS.map((r) => <option key={r.id} value={r.id}>{r.label} · {r.code}</option>)}</select></label>;
}

function Pipelines({ ops, update }: { ops: Operations; update: Update }) {
  return <div className="kx-route-grid">{MODELS.map((m) => {
    const pipe = ops.pipeline[m.id]!;
    const region = REGIONS.find((r) => r.id === m.region)!;
    function change(enabled: boolean, limit: number) {
      update({ pipeline: { ...ops.pipeline, [m.id]: { enabled, limit } } },
        enabled ? `流水线启用，并发上限 ${limit} 路` : '流水线已暂停', m.name);
    }
    return <article key={m.id} className="kx-card" data-pipeline={m.id}><div className="kx-head">
      <h3>{m.name}</h3><small className="kx-status" data-off={!pipe.enabled}>{pipe.enabled ? '运行中' : '已暂停'}</small></div>
      <p className="kx-muted">{region.label} {region.gpu} · {m.task}</p>
      <ol className="kx-waterfall">{m.steps.map(([label, ms]) => {
        const time = Math.round(ms * Math.sqrt(m.limit / pipe.limit));
        return <li key={label}><span>{label}</span><meter min={0} max={140} value={time} /><small>{time} ms</small></li>;
      })}</ol>
      <div className="kx-head"><label className="kx-field-inline">并发上限<select aria-label={m.short + ' 并发上限'} value={pipe.limit}
        onChange={(e) => change(pipe.enabled, Number(e.currentTarget.value))}>{[8, 16, 32, 64].map((n) => <option key={n} value={n}>{n} 路</option>)}</select></label>
        <button type="button" className="kx-button" aria-pressed={pipe.enabled} onClick={() => change(!pipe.enabled, pipe.limit)}>{pipe.enabled ? '暂停流水线' : '启用流水线'}</button></div>
    </article>;
  })}</div>;
}

function Latency() {
  const [regionId, setRegionId] = useState('all');
  const region = REGIONS.find((r) => r.id === regionId);
  const p95: readonly number[] = region?.samples ?? [41, 43, 39, 42, 59, 45, 42, 52, 47, 41, 49, 46, 42];
  const peakIndex = region ? Math.floor(Number(region.anomaly.slice(3, 5)) / 5) : -1;
  const series = [
    { name: 'P50', color: 'ice', values: region ? p95.map((v, i) => Math.round(v * 0.51 + i % 4)) : [21, 23, 21, 23, 25, 22, 23, 24, 24, 22, 24, 24, 23] },
    { name: 'P95', color: 'amber', values: p95 },
    { name: 'P99', color: 'jade', values: region ? p95.map((v, i) => i === peakIndex ? region.peak : v + 14 + i % 5) : [58, 62, 56, 63, 89, 63, 59, 80, 65, 60, 85, 67, 59] },
  ];
  return <><div className="kx-card"><div className="kx-head"><Heading icon="latency">首字延迟分位</Heading>
    <RegionSelect value={regionId} setValue={setRegionId} /></div>
    <div className="kx-trace-key">{series.map((s) => <span key={s.name} style={{ color: `var(--kx-${s.color})` }}>{s.name} <b>{s.values.at(-1)} ms</b></span>)}</div>
    <figure className="kx-latency-plot" aria-label={(region?.label ?? '全部区域') + ' 13:00 至 14:00 首字延迟'}>
      <div className="kx-axis">{[120, 90, 60, 30, 0].map((n) => <small key={n}>{n}</small>)}</div>
      <svg viewBox="0 0 720 160" preserveAspectRatio="none" aria-hidden="true">
        {[0, 40, 80, 120, 160].map((y) => <line key={y} x1="0" x2="720" y1={y} y2={y} stroke="var(--kx-line)" strokeDasharray="3 5" />)}
        {series.map((s) => <polyline key={s.name} points={s.values.map((v, i) => `${i * 60},${160 - v / 120 * 160}`).join(' ')}
          stroke={`var(--kx-${s.color})`} strokeWidth="2" vectorEffect="non-scaling-stroke" fill="none" />)}</svg>
    </figure><div className="kx-range-ticks"><small>13:00</small><small>13:30</small><small>14:00</small></div></div>
    <div className="kx-card"><Heading icon="logs">异常毛刺诊断</Heading><ul className="kx-items">
      {(region ? [region] : REGIONS).map((r) => <li key={r.id}><span><strong>{r.label} · {r.gpu}</strong><small>{r.anomaly}</small></span><b>P99 {r.peak} ms</b></li>)}
    </ul></div></>;
}

function Nodes({ ops, inspect }: { ops: Operations; inspect: (host: Host, trigger: HTMLElement) => void }) {
  const [regionId, setRegionId] = useState('all');
  const hosts = HOSTS.filter((h) => regionId === 'all' || h.region === regionId);
  return <><div className="kx-head"><span className="kx-status">{hosts.filter((h) => !ops.maintenance.includes(h.id)).length} / {hosts.length} 节点在线</span>
    <RegionSelect value={regionId} setValue={setRegionId} /></div>
    <div className="kx-host-grid">{hosts.map((h) => {
      const down = ops.maintenance.includes(h.id);
      return <button type="button" key={h.id} className="kx-card kx-host" data-host={h.id} aria-haspopup="dialog" onClick={(e) => inspect(h, e.currentTarget)}>
        <span className="kx-head"><Icon name="nodes" /><small className="kx-status" data-off={down}>{down ? '维护中' : '在线'}</small></span>
        <strong>{h.id}</strong><small>{h.gpu} · {h.link}</small>
        <span className="kx-host-metric">GPU 利用率 <b>{down ? 0 : h.util}%</b></span><meter min={0} max={100} value={down ? 0 : h.util} />
      </button>;
    })}</div></>;
}

function Logs({ events }: { events: EventRow[] }) {
  const [query, setQuery] = useState(''), [level, setLevel] = useState('all');
  const filtered = events.filter((r) => (level === 'all' || r.level === level) &&
    (r.message + r.context).toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="kx-card"><div className="kx-head kx-filters"><label className="kx-field-inline">检索<input type="search"
    placeholder="模型、节点或事件" value={query} onChange={(e) => setQuery(e.currentTarget.value)} /></label>
    <label className="kx-field-inline">等级<select value={level} onChange={(e) => setLevel(e.currentTarget.value)}>
      <option value="all">全部等级</option>{Object.entries(LEVELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
    <small>{filtered.length} 条记录</small></div>
    <ul className="kx-items kx-audit">{filtered.map((r, i) => <li key={r.time + i}><time>{r.time}</time><b data-level={r.level}>{LEVELS[r.level]}</b>
      <span><strong>{r.message}</strong><small>{r.context}</small></span></li>)}</ul>
    {filtered.length === 0 && <p className="kx-empty" role="status">没有匹配的审计记录</p>}</section>;
}

function Policy({ ops, update }: { ops: Operations; update: Update }) {
  const [draft, setDraft] = useState(ops.rate);
  return <div className="kx-route-grid"><section className="kx-card"><Heading icon="ingress">推理入口限流</Heading>
    <div className="kx-policy-rate"><strong>{formatNumber(ops.rate)}</strong> RPM</div>
    <div className="kx-quota"><label htmlFor="kx-rate">每分钟请求上限</label><output htmlFor="kx-rate">{formatNumber(draft)}</output></div>
    <input id="kx-rate" type="range" min={1000} max={16000} step={500} value={draft} onChange={(e) => setDraft(e.currentTarget.valueAsNumber)} />
    <div className="kx-range-ticks"><small>1,000</small><small>16,000 RPM</small></div>
    <button type="button" className="kx-button kx-primary" disabled={draft === ops.rate}
      onClick={() => update({ rate: draft }, `入口限流已调整至 ${formatNumber(draft)} RPM`, 'API Gateway', 'rate')}>应用限流</button>
    </section><section className="kx-card"><Heading icon="policy">模型路由熔断</Heading><div className="kx-switches">
      {MODELS.map((m) => <button type="button" key={m.id} className="kx-switch" role="switch" aria-label={m.name + ' 路由熔断'}
        aria-checked={ops.breakers[m.id]} onClick={() => update({ breakers: { ...ops.breakers, [m.id]: !ops.breakers[m.id] } },
          ops.breakers[m.id] ? '已关闭并发熔断保护' : '已启用并发熔断保护', m.name, 'rate')}>
        <strong>{m.name}</strong><i className="kx-switch-track" /></button>)}</div></section></div>;
}

function StressForm({ ops, stats, running, start }: {
  ops: Operations; stats: Telemetry; running: boolean; start: (job: StressJob) => void;
}) {
  const [modelId, setModel] = useState<ModelId>('r3');
  const [concurrency, setConcurrency] = useState(32), [seconds, setSeconds] = useState(15);
  const model = MODELS.find((m) => m.id === modelId)!;
  const online = ops.pipeline[modelId]!.enabled && stats.regions.some((r) => r.id === model.region && r.online > 0);
  const tripped = ops.breakers[modelId] && concurrency > ops.quota;
  const accepted = Math.min(concurrency * 90, ops.rate);
  let forecast = `计划 ${formatNumber(concurrency * 90)} RPM · 接纳 ${formatNumber(accepted)} RPM`;
  if (!online) forecast = '目标流水线暂停或所属区域没有在线节点。';
  if (tripped) forecast = `并发数超过 ${ops.quota} 路配额，模型熔断保护已生效。`;
  if (running) forecast = '已有压测任务运行中。';
  return <form className="kx-form" onSubmit={(e) => {
    e.preventDefault();
    if (online && !tripped && !running) start({ model: modelId, concurrency, rpm: accepted, endsAt: Date.now() + seconds * 1000, state: 'running' });
  }}><label>目标推理模型<select data-initial-focus value={modelId} onChange={(e) => setModel(e.currentTarget.value as ModelId)}>
    {MODELS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
    <div className="kx-form-grid"><label>并发请求数<select value={concurrency} onChange={(e) => setConcurrency(Number(e.currentTarget.value))}>
      {[16, 32, 64, 96, 128].map((n) => <option key={n} value={n}>{n} 路</option>)}</select></label>
    <label>持续时间<select value={seconds} onChange={(e) => setSeconds(Number(e.currentTarget.value))}>
      {[15, 30, 60].map((n) => <option key={n} value={n}>{n} 秒</option>)}</select></label></div>
    <p aria-live="polite">{forecast}</p><button type="submit" className="kx-button kx-primary" disabled={!online || tripped || running}>加入压测队列</button>
  </form>;
}

function trapDialogKey(e: React.KeyboardEvent<HTMLDialogElement>, close: () => void) {
  if (e.key === 'Escape') { e.preventDefault(); close(); return; }
  if (e.key !== 'Tab') return;
  const stops = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),[tabindex="0"]'))
    .filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0);
  const first = stops[0], last = stops.at(-1);
  if (e.currentTarget.ownerDocument.activeElement === (e.shiftKey ? first : last)) {
    e.preventDefault();
    (e.shiftKey ? last : first)?.focus();
  }
}

export interface KinetixComputeStudioProps {
  euId?: string; theme?: string; palette?: string; layout?: string;
  reducedMotion?: boolean; lowGpu?: boolean; semanticContent?: SemanticContentPayload;
}

export function KinetixComputeStudio({
  euId = 'eu_L0_kx_workspace', theme: themeProp, palette: paletteProp, layout: layoutProp,
  reducedMotion: motionOverride, lowGpu = false, semanticContent,
}: KinetixComputeStudioProps) {
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(themeProp) ? themeProp : 'dark');
  const [palette, setPalette] = useState<Palette>(isPalette(paletteProp) ? paletteProp : 'obsidian-amber');
  const [layout, setLayout] = useState<Layout>(isLayout(layoutProp) ? layoutProp : 'telemetry');
  const reducedMotion = useReducedMotion(motionOverride);
  const [docReduced, setDocReduced] = useState(false);
  const still = reducedMotion || docReduced || lowGpu;
  const [route, setRoute] = useState<Route>('telemetry');
  const [collapsedChoice, setCollapsedChoice] = useState<boolean>(), [narrowRail, setNarrowRail] = useState(false);
  const collapsed = collapsedChoice ?? narrowRail;
  const [ops, setOps] = useState(readOperations);
  const job = ops.job;
  const [now, setNow] = useState(Date.now);
  const [dialog, setDialog] = useState<Dialog | null>(null), [query, setQuery] = useState('');
  const [toast, setToast] = useState<{ message: string } | null>(null);
  const [commandFocused, setCommandFocused] = useState(false);
  const stageRef = useRef<HTMLElement>(null), dialogRef = useRef<HTMLDialogElement>(null);
  const commandRef = useRef<HTMLButtonElement>(null), opener = useRef<HTMLElement | null>(null);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);
  const previousLayoutProp = useRef(layoutProp);
  const dialogId = useId();
  const stats = summarize(ops, job?.state === 'running' ? job.concurrency : 0);
  function narrative(key: string, fallback: string) {
    const value = semanticContent?.narrativeAtoms['kx.narrative.' + key];
    return typeof value === 'string' && value.trim() ? value : fallback;
  }
  const notify = useCallback((message: string) => setToast({ message }), []);
  const update: Update = useCallback((patch, message, context = '算力中枢', level = 'info') => {
    const event = message ? { level, context, message, time: new Date().toLocaleTimeString('en-GB', { hour12: false }) } : null;
    setOps((current) => {
      const next = { ...current, ...patch };
      return event ? appendEvent(next, event) : next;
    });
  }, []);

  useInsertionEffect(() => {
    if (typeof document === 'undefined' || document.getElementById(KINETIX_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = KINETIX_STYLE_ID;
    style.textContent = KINETIX_STYLES_CSS;
    document.head.prepend(style);
  }, []);
  useEffect(() => {
    try { window.localStorage.setItem(OPERATIONS_KEY, JSON.stringify(ops)); } catch { /* Storage is optional for detached documents. */ }
  }, [ops]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useDocumentLayout(() => {
    const media = window.matchMedia('(min-width: 661px) and (max-width: 1080px)');
    const resize = () => setNarrowRail(media.matches);
    const root = document.documentElement;
    const motion = () => setDocReduced(root.dataset.reducedMotion === 'true' || root.dataset.kwReducedMotion === 'true');
    const observer = new MutationObserver(motion);
    resize(); motion();
    media.addEventListener('change', resize);
    observer.observe(root, { attributes: true, attributeFilter: ['data-reduced-motion', 'data-kw-reduced-motion'] });
    return () => { media.removeEventListener('change', resize); observer.disconnect(); };
  }, []);
  useEffect(() => {
    const sync = () => {
      const id = window.location.hash.slice(1);
      setRoute(isRoute(id) ? id : 'telemetry');
    };
    sync(); window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  function navigate(next: Route) {
    setRoute(next);
    if (window.location.hash !== '#' + next) window.location.hash = next;
  }
  const switchLayout = useCallback((next: Layout) => {
    if (layout === next) return;
    const stage = stageRef.current;
    firstRects.current = stage && !still ? captureChildRects(stage) : null;
    setLayout(next);
  }, [layout, still]);
  useEffect(() => { if (isThemeMode(themeProp)) setTheme(themeProp); }, [themeProp]);
  useEffect(() => { if (isPalette(paletteProp)) setPalette(paletteProp); }, [paletteProp]);
  useEffect(() => {
    if (previousLayoutProp.current === layoutProp) return;
    previousLayoutProp.current = layoutProp;
    if (isLayout(layoutProp)) switchLayout(layoutProp);
  }, [layoutProp, switchLayout]);
  useDocumentLayout(() => {
    const stage = stageRef.current;
    if (!stage) return;
    applyDocumentThemeState(stage.ownerDocument, { theme, palette, layout });
    stage.ownerDocument.documentElement.style.colorScheme = theme;
    const rects = firstRects.current;
    firstRects.current = null;
    if (rects) playFlipFromRects(stage, rects, { durationMs: 460, easingCssVar: '--kx-ease', reducedMotion: still });
  }, [theme, palette, layout, still]);
  useEffect(() => {
    const stage = stageRef.current;
    if (still) cancelFlipAnimations(stage);
    return () => cancelFlipAnimations(stage);
  }, [still, route]);
  useEffect(() => {
    if (job?.state !== 'running') return;
    function tick() {
      const time = Date.now();
      setNow(time);
      if (!job || time < job.endsAt) return;
      window.clearInterval(timer);
      update({ job: { ...job, state: 'completed' } }, '压测任务已完成', MODELS.find((m) => m.id === job.model)!.name);
      notify('压测任务已完成');
    }
    const timer = window.setInterval(tick, 250);
    tick();
    return () => window.clearInterval(timer);
  }, [job, update, notify]);
  const openDialog = useCallback((next: Dialog, origin: HTMLElement | null) => {
    if (!dialogRef.current?.open) opener.current = origin;
    setQuery(''); setDialog(next);
  }, []);
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      const focused = document.activeElement;
      openDialog({ mode: 'command' }, focused instanceof HTMLElement && focused !== document.body ? focused : commandRef.current);
    };
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, [openDialog]);
  useDocumentLayout(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (dialog) {
      if (!el.open) el.showModal();
      el.querySelector<HTMLElement>('[data-initial-focus],button[data-node-action]')?.focus({ preventScroll: true });
    } else if (el.open) {
      el.close();
      (opener.current?.isConnected ? opener.current : commandRef.current)?.focus({ preventScroll: true });
      opener.current = null;
    }
  }, [dialog]);
  function start(job: StressJob) {
    setNow(Date.now()); setDialog(null); navigate('telemetry');
    update({ job }, `压测已开始 · ${job.concurrency} 路并发 · ${formatNumber(job.rpm)} RPM`, MODELS.find((m) => m.id === job.model)!.name);
    notify('压测任务已进入推理队列');
  }
  function stop() {
    if (job?.state !== 'running') return;
    update({ job: { ...job, state: 'stopped' } }, '手动停止压测', MODELS.find((m) => m.id === job.model)!.name);
    notify('压测任务已停止');
  }
  const commands = [
    { id: 'stress', label: '下发压测', detail: '配置模型、并发和持续时间' },
    ...ROUTE_GROUPS.flatMap((g) => g.routes.map((id) => ({ id, label: ROUTES[id].label, detail: g.label }))),
  ].filter((c) => (c.id + c.label + c.detail).toLowerCase().includes(query.trim().toLowerCase()));
  function execute(id: string) {
    if (id === 'stress') setDialog({ mode: 'stress' });
    else if (isRoute(id)) { navigate(id); setDialog(null); }
  }
  const themeLabel = theme === 'dark' ? '切换浅色实验室' : '切换深色仪表';
  const chosenHost = dialog?.mode === 'node' ? dialog.host : null;
  const inMaintenance = chosenHost !== null && ops.maintenance.includes(chosenHost.id);
  return <div data-eu-id={euId} className="kx-shell" data-low-gpu={lowGpu} data-reduced-motion={still}>
    <a className="kx-skip" href="#kx-stage" onClick={(e) => { e.preventDefault(); stageRef.current?.focus(); }}>跳至工作舞台</a>
    <div className="kx-room">
      <RefractiveGlassDock euId="eu_L1_kx_rail" navEuId="eu_L2_kx_route_dock" collapseToggleEuId="eu_L2_kx_rail_collapse"
        mode="collapsible-sidebar" className="kx-dock" groups={groups} activeRouteId={route} ariaLabel="算力工作台导航"
        collapsed={collapsed} onToggleCollapse={setCollapsedChoice} collapseLabels={{ expand: '展开控制导轨', collapse: '折叠控制导轨' }}
        onSelectRoute={(id) => { if (isRoute(id)) navigate(id); }} reducedMotion={still} lowGpu={lowGpu}
        brandSlot={<div className="kx-brand"><span className="kx-mark"><Icon name="aperture" size={31} /></span>
          <div className="kx-brand-text"><strong>Kinetix</strong><small>COMPUTE STUDIO</small></div></div>}
        footerSlot={<div className="kx-rail-status"><div className="kx-rail-info"><small>区域链路</small><ul>
          {stats.regions.map((r) => <li key={r.id}><span className="kx-led" data-off={r.online < r.total} />{r.label}<code>{r.code}</code><b>{r.online}/{r.total}</b></li>)}
          </ul></div><div className="kx-online"><span className="kx-led" data-off={stats.online !== HOSTS.length} /><span>{stats.online}/{HOSTS.length} 节点在线</span></div></div>} />
      <main id="kx-stage" tabIndex={-1} ref={stageRef} className="kx-stage" data-layout={layout} data-state={route}
        data-eu-id="eu_L1_kx_stage" aria-labelledby="kx-studio-title">
        <header className="kx-topbar" data-eu-id="eu_L2_kx_topbar"><div className="kx-title">
          <h1 id="kx-studio-title">{narrative('studio_title', STUDIO_TITLE)}</h1><p>{narrative('cluster_summary', CLUSTER_SUMMARY)}</p></div>
          <div className="kx-tools"><button type="button" className="kx-button kx-icon" id="kx-theme-toggle" title={themeLabel}
            aria-label={themeLabel} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
            <select className="kx-palette" aria-label="仪表色板" value={palette} onChange={(e) => { if (isPalette(e.currentTarget.value)) setPalette(e.currentTarget.value); }}>
              {PALETTE_IDS.map((id) => <option key={id} value={id}>{PALETTES[id].label}</option>)}</select>
            <div className="kx-layouts" role="group" aria-label="仪表布局">{LAYOUT_IDS.map((id) => <button type="button" key={id}
              data-layout-choice={id} aria-pressed={layout === id} onClick={() => switchLayout(id)}>{LAYOUT_LABELS[id]}</button>)}</div>
            <button type="button" id="kx-cmd-trigger" className="kx-button" ref={commandRef} data-eu-id="eu_L3_kx_cmd_trigger"
              aria-haspopup="dialog" aria-expanded={dialog?.mode === 'command'} aria-controls={dialogId} aria-keyshortcuts="Control+K Meta+K"
              onFocus={() => setCommandFocused(true)} onBlur={() => setCommandFocused(false)} data-focused={commandFocused}
              onClick={(e) => openDialog({ mode: 'command' }, e.currentTarget)}><Icon name="command" size={15} />命令盘</button>
            <button type="button" className="kx-button kx-primary" aria-haspopup="dialog" aria-controls={dialogId}
              onClick={(e) => openDialog({ mode: 'stress' }, e.currentTarget)}><Icon name="stress" size={15} />下发压测</button>
          </div>
        </header>
        {route === 'telemetry' ? <>
          <div className="kx-instruments" data-eu-id="eu_L2_kx_instruments">
            <Throughput stats={stats} profile={ops.profile} still={still} setProfile={(profile) =>
              update({ profile }, '切换至' + LOADS.find((p) => p.id === profile)!.label, '负载调度')} />
            <Cache ops={ops} stats={stats} update={update} still={still} />
          </div>
          <Health stats={stats} profile={ops.profile} />
          <Spectrum ops={ops} stats={stats} update={update} notify={notify} still={still} />
          <Queue ops={ops} stats={stats} update={update} job={job} remaining={job ? Math.max(0, Math.ceil((job.endsAt - now) / 1000)) : 0}
            open={(origin) => openDialog({ mode: 'stress' }, origin)} stop={stop} />
        </> : <section className="kx-route" data-flip-id="route-view"><div className="kx-route-heading"><h2>{ROUTES[route].label}</h2><p>{ROUTES[route].summary}</p></div>
          {route === 'pipelines' && <Pipelines ops={ops} update={update} />}
          {route === 'latency' && <Latency />}
          {route === 'nodes' && <Nodes ops={ops} inspect={(host, origin) => openDialog({ mode: 'node', host }, origin)} />}
          {route === 'logs' && <Logs events={ops.audit} />}
          {route === 'policy' && <Policy ops={ops} update={update} />}
        </section>}
      </main>
    </div>
    <dialog ref={dialogRef} id={dialogId} className="kx-dialog" data-eu-id="eu_L1_kx_dialog" data-state={dialog ? 'open' : 'closed'}
      data-mode={dialog?.mode} aria-labelledby={dialogId + '-title'} onCancel={(e) => { e.preventDefault(); setDialog(null); }}
      onKeyDown={(e) => trapDialogKey(e, () => setDialog(null))}>
      <div className="kx-head"><h2 id={dialogId + '-title'}>{chosenHost?.id ?? (dialog?.mode === 'stress' ? '下发压测' : '快速命令盘')}</h2>
        <button type="button" className="kx-button kx-icon" aria-label="关闭面板" onClick={() => setDialog(null)}><Icon name="close" size={15} /></button></div>
      {dialog?.mode === 'command' && <div className="kx-command-body"><input id="kx-command-input" data-initial-focus type="search"
        aria-label="搜索视图和操作" placeholder="搜索视图和操作…" value={query} onChange={(e) => setQuery(e.currentTarget.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && commands[0]) { e.preventDefault(); execute(commands[0].id); } }} />
        <ul className="kx-commands">{commands.map((c) => <li key={c.id}><button type="button" onClick={() => execute(c.id)}>
          <strong>{c.label}</strong><small>{c.detail}</small></button></li>)}</ul>{!commands.length && <p role="status">未找到匹配命令</p>}</div>}
      {dialog?.mode === 'stress' && <StressForm ops={ops} stats={stats} running={job?.state === 'running'} start={start} />}
      {chosenHost && <div className="kx-node-detail"><p>{chosenHost.gpu} · {chosenHost.link}</p><dl>
        {Object.entries({ '运行状态': inMaintenance ? '维护中' : '在线', 'GPU 温度': (chosenHost.temp - (inMaintenance ? 23 : 0)) + ' °C',
          '显存占比': (inMaintenance ? 0 : chosenHost.memory) + '%', 'GPU 利用率': (inMaintenance ? 0 : chosenHost.util) + '%' }).map(([label, val]) =>
          <div key={label}><dt>{label}</dt><dd>{val}</dd></div>)}</dl><button type="button" className="kx-button kx-primary" data-node-action
            onClick={() => {
              const maintenance = inMaintenance ? ops.maintenance.filter((id) => id !== chosenHost.id) : [...ops.maintenance, chosenHost.id];
              const message = inMaintenance ? '节点已恢复调度' : '节点已进入维护';
              update({ maintenance }, message, chosenHost.id, inMaintenance ? 'info' : 'warn'); notify(chosenHost.id + ' · ' + message);
            }}>{inMaintenance ? '恢复调度' : '进入维护'}</button></div>}
    </dialog>
    <div className="kx-toast" data-eu-id="eu_L1_kx_toast" data-state={toast ? 'open' : 'closed'} role="status" aria-live="polite" aria-atomic="true">
      {toast && <span>{toast.message}</span>}</div>
  </div>;
}

export default KinetixComputeStudio;
