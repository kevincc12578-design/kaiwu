export const AXIOM_COPY = {
  title: 'The modern machine data platform.',
  lead: 'Petabyte-scale, schema-less ingest on a fully managed event store, so you keep every byte without the operational cost of running it yourself.',
} as const;
export const AXIOM_VIEWS = [
  { id: 'query', label: 'Query' }, { id: 'stream', label: 'Stream' },
  { id: 'dashboards', label: 'Dashboards' }, { id: 'monitors', label: 'Monitors' },
  { id: 'datasets', label: 'Datasets' },
] as const;
export type AxiomView = (typeof AXIOM_VIEWS)[number]['id'];
export const AXIOM_SERVICES = ['payment-service', 'edge-proxy', 'auth-core', 'mail-worker'] as const;
export const AXIOM_WINDOWS = { '15m': 15, '30m': 30, '6h': 360, '24h': 1440 } as const;
export type AxiomWindow = keyof typeof AXIOM_WINDOWS;
export const AXIOM_INITIAL_QUERY = "['telemetry']\n| where status >= 400\n| sort by _time desc";
export const AXIOM_COLUMNS = ['_time (UTC)', 'service', 'reason', 'status', 'duration_ms', 'trace_id'] as const;
const SAMPLE_END = Date.UTC(2026, 5, 21, 11, 24, 18);
const outcomes = {
  'payment-service': [[200, 'authorized'], [402, 'card_declined'], [402, 'insufficient_funds'], [403, 'risk_threshold']],
  'edge-proxy': [[200, 'ok_dispatched'], [504, 'upstream_timeout'], [502, 'bad_gateway'], [200, 'cache_hit']],
  'auth-core': [[200, 'session_valid'], [401, 'token_expired'], [403, 'scope_denied'], [200, 'token_issued']],
  'mail-worker': [[202, 'queued'], [422, 'recipient_rejected'], [503, 'relay_unavailable'], [200, 'delivered']],
} as const;

export interface AxiomEvent {
  time: number;
  service: string;
  reason: string;
  status: number;
  duration: number;
  trace: string;
}

// A timestamped capture keeps queries, charts, service aggregates and exports on the same data.
function captureEvent(index: number, time: number): AxiomEvent {
  const sequence = Math.abs(index);
  const service = AXIOM_SERVICES[sequence % AXIOM_SERVICES.length]!;
  const options = outcomes[service];
  const [status, reason] = options[(Math.floor(sequence / 4) + Math.floor(sequence / 13)) % options.length]!;
  return {
    time, service, reason, status,
    duration: (76 + (sequence * 73) % 860) / 10, trace: 'tr_' + (0x94bc1100 + index).toString(16),
  };
}

const capture: AxiomEvent[] = [];
for (let minute = 0; minute < 1440; minute++) {
  const count = 3 + (minute * 13 + Math.floor(minute / 7) * 5) % 11;
  for (let sample = 0; sample < count; sample++) {
    capture.push(captureEvent(capture.length, SAMPLE_END - (minute * 60_000 + sample * 3600)));
  }
}

export function axiomScan(window: AxiomWindow, run: number) {
  const end = SAMPLE_END + run * 1000;
  const start = end - AXIOM_WINDOWS[window] * 60_000;
  const tail = Array.from({ length: Math.min(run, AXIOM_WINDOWS[window] * 60) }, (_, i) =>
    captureEvent(capture.length + run - i, end - i * 1000));
  return { start, end, events: [...tail, ...capture.filter((event) => event.time > start)] };
}

export function axiomExecute(query: string, events: readonly AxiomEvent[]) {
  const lines = query.trim().split('|').map((line) => line.trim());
  if (lines.shift() !== "['telemetry']") throw new Error("Choose the ['telemetry'] dataset.");
  let rows = [...events];
  for (const line of lines) {
    const service = /^where\s+service\s*==\s*["']([^"']+)["']$/i.exec(line);
    const status = /^where\s+status\s*(>=|<=|==|>|<)\s*(\d{3})$/i.exec(line);
    const sort = /^sort by (_time|duration_ms) (asc|desc)$/i.exec(line);
    const take = /^take (\d+)$/i.exec(line);
    if (service) rows = rows.filter((event) => event.service === service[1]);
    else if (status) {
      const limit = Number(status[2]);
      rows = rows.filter((event) => {
        switch (status[1]) {
          case '>=': return event.status >= limit;
          case '<=': return event.status <= limit;
          case '>': return event.status > limit;
          case '<': return event.status < limit;
          default: return event.status === limit;
        }
      });
    } else if (sort) {
      const field = sort[1]!.toLowerCase() === '_time' ? 'time' : 'duration';
      const direction = sort[2]!.toLowerCase() === 'asc' ? 1 : -1;
      rows.sort((a, b) => direction * (a[field] - b[field]));
    } else if (take) rows = rows.slice(0, Number(take[1]));
    else throw new Error('Use where service, where status, sort by or take in this workspace.');
  }
  return rows;
}

export function axiomHistogram(events: readonly AxiomEvent[], start: number, end: number): number[] {
  const bins = Array<number>(16).fill(0);
  for (const event of events) {
    const bin = Math.min(15, Math.floor((event.time - start) * 16 / (end - start)));
    if (bin >= 0) bins[bin] = (bins[bin] ?? 0) + 1;
  }
  return bins;
}

export function axiomClock(time: number) { return new Date(time).toISOString().slice(11, 23); }
