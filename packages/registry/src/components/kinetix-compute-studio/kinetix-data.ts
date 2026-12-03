export const STUDIO_TITLE = '算力中枢总览';
export const CLUSTER_SUMMARY = '推理服务健康、GPU 效能与负载调度';

export const ROUTE_GROUPS = [
  { id: 'monitor', label: '算力监测', routes: ['telemetry', 'pipelines', 'latency'] },
  { id: 'govern', label: '集群治理', routes: ['nodes', 'logs', 'policy'] },
] as const;
export type Route = (typeof ROUTE_GROUPS)[number]['routes'][number];
export const ROUTES: Record<Route, { label: string; summary: string }> = {
  telemetry: { label: '算力中枢总览', summary: '全网推理遥测' },
  pipelines: { label: '流水线编排', summary: '模型阶段、并发预算与调度状态' },
  latency: { label: '推理延迟分析', summary: '区域首字延迟与异常采样' },
  nodes: { label: '集群节点矩阵', summary: 'GPU 主机状态、显存与维护控制' },
  logs: { label: '实时审计日志', summary: '配置变更、节点告警与限流记录' },
  policy: { label: '配额与安全策略', summary: '入口限流与模型路由熔断' },
};
export const isRoute = (value: unknown): value is Route => typeof value === 'string' && Object.hasOwn(ROUTES, value);
export const LOADS = [
  { id: 'balanced', label: '均衡模式', factor: 1, p95: 42, workers: 64, cost: 0.38, sla: 99.98, hit: 0, memory: 0 },
  { id: 'burst', label: '峰值突发', factor: 1.178, p95: 54, workers: 80, cost: 0.47, sla: 99.96, hit: -1.5, memory: 7.1 },
  { id: 'eco', label: '节能低耗', factor: 0.781, p95: 48, workers: 48, cost: 0.29, sla: 99.98, hit: 0.8, memory: -8.7 },
] as const;
export type Load = (typeof LOADS)[number]['id'];
export const ACCELERATORS = [
  { id: 'speculative', label: 'Speculative Decode', detail: '推测解码' },
  { id: 'fp8', label: 'FP8 KV Cache', detail: '缓存量化' },
  { id: 'prefix', label: 'Prefix Sharing', detail: '前缀复用' },
] as const;
type Accelerator = (typeof ACCELERATORS)[number]['id'];
export const WINDOWS = ['1H', '24H', '7D'] as const;
export type WindowId = (typeof WINDOWS)[number];
export const REGIONS = [
  { id: 'zhangjiang', label: '张江', railLabel: '华东 · 张江', topologyLabel: '张江主池', gpu: 'H200', code: 'SHA', share: 0.56, latency: -4,
    samples: [38, 39, 36, 39, 67, 47, 39, 39, 40, 38, 37, 40, 42], anomaly: '13:20 · 冷缓存集中回填', peak: 106 },
  { id: 'qianhai', label: '前海', railLabel: '华南 · 前海', topologyLabel: '前海推理池', gpu: 'H100', code: 'SZX', share: 0.31, latency: 3,
    samples: [43, 45, 41, 45, 44, 43, 46, 63, 53, 45, 46, 42, 44], anomaly: '13:35 · 视觉批次积压', peak: 94 },
  { id: 'tokyo', label: '东京', railLabel: '东京 · 边缘', topologyLabel: '东京边缘', gpu: 'L40S', code: 'NRT', share: 0.13, latency: 12,
    samples: [48, 51, 47, 53, 54, 49, 48, 53, 52, 48, 71, 57, 53], anomaly: '13:50 · 边缘路由重试', peak: 112 },
] as const;
export type RegionId = (typeof REGIONS)[number]['id'];
export const MODELS = [
  { id: 'r3', name: 'Kinetix-R3-72B', short: 'R3-72B', task: '多轮推理', region: 'zhangjiang', limit: 32,
    p95: [53, 58, 64], tps: [68240, 62480, 58820], steps: [['语义网关', 7], ['上下文检索', 14], ['推理分片', 46], ['流式回传', 8]] },
  { id: 'vision', name: 'Kinetix-Vision-32B', short: 'Vision-32B', task: '文档视觉解析', region: 'qianhai', limit: 16,
    p95: [61, 67, 73], tps: [39580, 37210, 34610], steps: [['视觉预处理', 12], ['编码器', 23], ['视觉推理', 49], ['结构化结果', 9]] },
  { id: 'embed', name: 'Embed-Ultra-v4', short: 'Embed-v4', task: '向量索引', region: 'zhangjiang', limit: 64,
    p95: [24, 28, 31], tps: [24560, 21380, 19440], steps: [['批次合并', 5], ['向量编码', 18], ['相似度量', 9], ['索引提交', 5]] },
  { id: 'router', name: 'Router-Fast-8B', short: 'Fast-8B', task: '边缘分流', region: 'tokyo', limit: 32,
    p95: [17, 21, 26], tps: [16040, 15110, 13620], steps: [['入口验签', 3], ['意图分类', 11], ['路由决策', 5], ['边缘转发', 6]] },
] as const;
export type Model = (typeof MODELS)[number];
export type ModelId = Model['id'];
export interface Host { id: string; region: RegionId; gpu: string; temp: number; memory: number; util: number; link: string }
export const HOSTS: readonly Host[] = [
  { id: 'ZJ-H200-01', region: 'zhangjiang', gpu: '8 × H200', temp: 66, memory: 82, util: 87, link: 'NVLink 900 GB/s' },
  { id: 'ZJ-H200-02', region: 'zhangjiang', gpu: '8 × H200', temp: 69, memory: 79, util: 91, link: 'NVLink 900 GB/s' },
  { id: 'ZJ-H200-03', region: 'zhangjiang', gpu: '8 × H200', temp: 72, memory: 81, util: 88, link: 'NVLink 900 GB/s' },
  { id: 'ZJ-H200-04', region: 'zhangjiang', gpu: '8 × H200', temp: 64, memory: 76, util: 79, link: 'NVLink 900 GB/s' },
  { id: 'QH-H100-01', region: 'qianhai', gpu: '8 × H100', temp: 71, memory: 86, util: 93, link: 'NVLink 900 GB/s' },
  { id: 'QH-H100-02', region: 'qianhai', gpu: '8 × H100', temp: 68, memory: 80, util: 83, link: 'NVLink 900 GB/s' },
  { id: 'NRT-L40S-01', region: 'tokyo', gpu: '4 × L40S', temp: 62, memory: 62, util: 66, link: 'PCIe 4.0 ×16' },
  { id: 'NRT-L40S-02', region: 'tokyo', gpu: '4 × L40S', temp: 60, memory: 57, util: 62, link: 'PCIe 4.0 ×16' },
];

export const LEVELS = { info: '信息', warn: '告警', rate: '限流' } as const;
export interface EventRow { level: keyof typeof LEVELS; time: string; message: string; context: string }
const initialEvents: EventRow[] = [
  { time: '14:00:00', level: 'info', message: '张江 H200 主池已更新前缀缓存索引。', context: 'Kinetix-R3-72B · SHA' },
  { time: '13:54:17', level: 'rate', message: '向量写入批次触发入口限流，削减 240 RPM。', context: 'Embed-Ultra-v4 · Ingress' },
  { time: '13:50:10', level: 'warn', message: '东京边缘 P99 达到 112 ms，流量已切回第二节点。', context: 'Router-Fast-8B · NRT' },
  { time: '13:35:19', level: 'warn', message: '前海视觉批次积压，推理池切入并发保护。', context: 'Kinetix-Vision-32B · SZX' },
];
export interface StressJob {
  model: ModelId; concurrency: number; rpm: number; endsAt: number; state: 'running' | 'stopped' | 'completed';
}
export interface Operations {
  profile: Load; window: WindowId; quota: number; rate: number;
  accelerators: Record<Accelerator, boolean>; maintenance: string[];
  pipeline: Record<string, { enabled: boolean; limit: number }>; breakers: Record<string, boolean>;
  audit: EventRow[]; job: StressJob | null;
}
export const OPERATIONS_KEY = 'kinetix-studio:operations:v36-0001';
function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
}
function boundedStep(value: unknown, min: number, max: number, step: number, fallback: number) {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max && (value - min) % step === 0 ? value : fallback;
}
function isEventRow(value: unknown): value is EventRow {
  const entry = object(value);
  return typeof entry.level === 'string' && Object.hasOwn(LEVELS, entry.level) &&
    ['time', 'message', 'context'].every((key) => typeof entry[key] === 'string');
}
function readJob(value: unknown): StressJob | null {
  const { model, concurrency, rpm, endsAt, state } = object(value);
  const target = MODELS.find((m) => m.id === model);
  if (!target || (state !== 'running' && state !== 'stopped' && state !== 'completed') ||
    typeof concurrency !== 'number' || ![16, 32, 64, 96, 128].includes(concurrency) ||
    typeof rpm !== 'number' || !Number.isInteger(rpm) || rpm <= 0 || rpm > 16000 ||
    typeof endsAt !== 'number' || !Number.isSafeInteger(endsAt)) return null;
  return { model: target.id, concurrency, rpm, endsAt, state };
}
export function readOperations(): Operations {
  let saved: Record<string, unknown> = {};
  try {
    const raw = window.localStorage.getItem(OPERATIONS_KEY) ?? window.localStorage.getItem('kinetix-studio:operations:v35-0001');
    saved = object(JSON.parse(raw ?? '{}'));
  } catch { /* Sandboxed and detached exports can run without storage. */ }
  const accel = object(saved.accelerators);
  const maintenance = Array.isArray(saved.maintenance) ? saved.maintenance : [];
  return {
    profile: LOADS.find((p) => p.id === saved.profile)?.id ?? 'balanced',
    window: WINDOWS.find((w) => w === String(saved.window).toUpperCase()) ?? '1H',
    quota: boundedStep(saved.quota, 16, 128, 4, 64), rate: boundedStep(saved.rate, 1000, 16000, 500, 6000),
    accelerators: { speculative: accel.speculative !== false, fp8: accel.fp8 !== false, prefix: accel.prefix !== false },
    maintenance: HOSTS.filter((h) => maintenance.includes(h.id)).map((h) => h.id),
    pipeline: Object.fromEntries(MODELS.map((m) => {
      const stored = object(object(saved.pipeline)[m.id]);
      return [m.id, { enabled: stored.enabled !== false, limit: [8, 16, 32, 64].includes(Number(stored.limit)) ? Number(stored.limit) : m.limit }];
    })),
    breakers: Object.fromEntries(MODELS.map((m) => {
      const value = object(saved.breakers)[m.id];
      return [m.id, typeof value === 'boolean' ? value : m.id !== 'embed'];
    })),
    audit: Array.isArray(saved.audit) ? saved.audit.filter(isEventRow).slice(0, 60) : initialEvents,
    job: readJob(saved.job),
  };
}
export function appendEvent(ops: Operations, event: EventRow): Operations {
  return { ...ops, audit: [event, ...ops.audit].slice(0, 60) };
}
export function summarize(ops: Operations, jobConcurrency: number) {
  const profile = LOADS.find((p) => p.id === ops.profile) ?? LOADS[0];
  const regions = REGIONS.map((r) => {
    const hosts = HOSTS.filter((h) => h.region === r.id);
    const online = hosts.filter((h) => !ops.maintenance.includes(h.id)).length;
    return { ...r, online, total: hosts.length, fraction: online / hosts.length };
  });
  const capacity = regions.reduce((sum, r) => sum + r.share * r.fraction, 0);
  const { speculative, fp8, prefix } = ops.accelerators;
  const efficiency = (speculative ? 1 : 0.86) * (fp8 ? 1 : 0.94) * (prefix ? 1 : 0.91);
  const spectrum = (window: WindowId) => {
    const i = WINDOWS.indexOf(window);
    return MODELS.map((m) => {
      const available = regions.find((r) => r.id === m.region)!.fraction;
      const pipeline = ops.pipeline[m.id]!;
      const scale = pipeline.enabled ? available * Math.min(1, pipeline.limit / m.limit) : 0;
      return { model: m, latency: Math.round(m.p95[i]! + (profile.p95 - 42) * 0.65 + (1 - available) * 9),
        tps: Math.round(m.tps[i]! * profile.factor * efficiency * scale) };
    });
  };
  const hourly = spectrum('1H');
  const throughput = hourly.reduce((total, row) => total + row.tps, 0);
  const extraLoad = Math.min(ops.quota, jobConcurrency) * 0.12;
  const p95 = Math.round(profile.p95 + (1 - capacity) * 40 + (ops.quota - 64) * 0.24 + extraLoad);
  return {
    throughput, p95, spectrum: ops.window === '1H' ? hourly : spectrum(ops.window),
    regions: regions.map((r) => ({ ...r, tps: hourly.filter(({ model }) => model.region === r.id).reduce((sum, row) => sum + row.tps, 0) })),
    workers: Math.round(profile.workers * capacity), online: HOSTS.length - ops.maintenance.length,
    cost: profile.cost + (speculative ? 0 : 0.03) + (fp8 ? 0 : 0.02), sla: Math.max(0, profile.sla - (1 - capacity) * 3.2),
    hit: capacity ? Number((91.8 + profile.hit - (speculative ? 0 : 3.6) - (fp8 ? 0 : 2.4) - (prefix ? 0 : 7.1) - (1 - capacity) * 5).toFixed(1)) : 0,
    memory: capacity ? Number(Math.min(98.6, 76.4 + profile.memory + (ops.quota - 64) * 0.21 + extraLoad * 0.18 + (fp8 ? 0 : 6.2) + (prefix ? 0 : 2.8)).toFixed(1)) : 0,
  };
}
export type Telemetry = ReturnType<typeof summarize>;
export const formatNumber = (value: number) => value.toLocaleString('en-US');
