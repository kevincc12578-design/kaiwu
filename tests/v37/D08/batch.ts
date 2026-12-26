import { createHash, randomInt, randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Answer, Prediction, Source } from './score.ts'
import { compare, summarize } from './score.ts'

export const version = 'D08.1'
export const arms = ['av', 'transcript'] as const
type Arm = typeof arms[number]
type Case = { id: string, group: string, files: { file: string, sha256: string }[] }
export type Batch = {
  manifest: string, cases: Case[], files: number, ends: Record<string, Record<string, number>>,
  reviews?: Record<string, { answer: Answer, reviewers: number }>
}
type Segment = { source: number, spanUs: [number, number], text: string }
type Transcripts = Record<string, { hashes: string[], segments: Segment[] }>
type Ticket = { id: string, token: string }
export type Plan = {
  version: string, manifest: string, av: Ticket[], transcript: Ticket[],
  transcriptsHash: string | null, reviewHash: string | null
}
const cohort = fileURLToPath(new URL('../../fixtures/media/cohort/', import.meta.url))
export const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')
export function requireValid(ok: unknown, code: string): asserts ok {
  if (!ok) throw new Error(code)
}
function keys(value: unknown, names: string[]) {
  requireValid(value && typeof value === 'object' && !Array.isArray(value) &&
    JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...names].sort()), 'SCHEMA')
}
function list<T>(value: T[]) {
  requireValid(Array.isArray(value), 'ARRAY')
  return value
}
function label(value: string) {
  requireValid(typeof value === 'string' && /^[a-zA-Z0-9_.-]{1,128}$/.test(value), 'ID')
  return value
}
function source(batch: Batch, c: Case, index: number, track: Source['track'], spanUs: Source['spanUs']) {
  const file = c.files[index]?.file
  requireValid(Number.isSafeInteger(index) && file && ['audio', 'video'].includes(track), 'SOURCE')
  requireValid(list(spanUs).length === 2 && spanUs.every(Number.isSafeInteger) &&
    0 <= spanUs[0] && spanUs[0] < spanUs[1] && spanUs[1] <= (batch.ends[file]?.[track] ?? 0), 'TIME')
  return { file, track, spanUs }
}

function shuffled(cases: Case[]) {
  const tickets = cases.map(({ id }) => ({ id, token: randomUUID() }))
  for (let i = tickets.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[tickets[i], tickets[j]] = [tickets[j]!, tickets[i]!]
  }
  return tickets
}
function order(rows: { id: string }[]) { return rows.map(r => r.id).join('|') }

export function makePlan(batch: Batch, text?: Buffer, reviews?: Buffer): Plan {
  const draw = (other?: Ticket[]): Ticket[] => {
    const rows = shuffled(batch.cases)
    return order(rows) === order(batch.cases) || (other && order(rows) === order(other)) ? draw(other) : rows
  }
  requireValid(batch.cases.length === 10, 'COVERAGE')
  const av = draw()
  requireValid(!!text === !!reviews, 'PAIRED_INPUTS_REQUIRED')
  return { version, manifest: batch.manifest, av, transcript: draw(av),
    transcriptsHash: text ? sha(text) : null, reviewHash: reviews ? sha(reviews) : null }
}

// Reconstruct both deliveries from sealed inputs before accepting any result.
export function packets(batch: Batch, plan: Plan, text?: Buffer, out?: string, reopen = false) {
  requireValid(plan.version === version && plan.manifest === batch.manifest &&
    plan.transcriptsHash === (text ? sha(text) : null), 'STALE_BATCH')
  const transcripts: Transcripts | undefined = text ? JSON.parse(text.toString()) : undefined
  const ids = batch.cases.map(c => c.id)
  if (text) keys(transcripts, ids)
  const tokens = new Set<string>()
  const deliveries = new Map<string, { c: Case, digest: string, segments?: Segment[] }>()
  requireValid(order(plan.av) !== order(plan.transcript), 'PAIR_ORDER')
  for (const arm of arms) {
    const rows = plan[arm]
    requireValid(order(rows) !== order(batch.cases) &&
      JSON.stringify(rows.map(r => r.id).sort()) === JSON.stringify([...ids].sort()), 'COVERAGE')
    const queue: unknown[] = []
    const names: string[] = []
    function deliver(name: string, bytes: Buffer) {
      if (!out) return
      names.push(name)
      const file = join(out, arm, name)
      if (reopen) {
        requireValid(lstatSync(file).isFile() && readFileSync(file).equals(bytes), 'DELIVERY_CHANGED')
      } else writeFileSync(file, bytes, { flag: 'wx' })
    }
    if (out && reopen && (arm === 'av' || text)) {
      requireValid(lstatSync(join(out, arm)).isDirectory(), 'DELIVERY_CHANGED')
    }
    for (const { id, token } of rows) {
      requireValid(/^[a-f0-9-]{36}$/.test(token) && !tokens.has(token), 'TOKEN')
      tokens.add(token)
      const c = batch.cases.find(row => row.id === id)!
      const media: string[] = []
      let segments: Segment[] | undefined
      if (arm === 'av') {
        for (const [i, f] of c.files.entries()) {
          const bytes = readFileSync(join(cohort, f.file))
          requireValid(sha(bytes) === f.sha256, 'MEDIA_CHANGED')
          const name = token + '-' + i + extname(f.file)
          deliver(name, bytes)
          media.push(name)
        }
      } else {
        if (!transcripts) continue
        const record = transcripts[id]!
        keys(record, ['hashes', 'segments'])
        requireValid(JSON.stringify(record.hashes) === JSON.stringify(c.files.map(f => f.sha256)), 'TEXT_BINDING')
        segments = list(record.segments)
        for (const s of segments) {
          keys(s, ['source', 'spanUs', 'text'])
          source(batch, c, s.source, 'audio', s.spanUs)
          requireValid(typeof s.text === 'string' && s.text.trim(), 'EMPTY_TEXT')
        }
        c.files.forEach((f, i) => requireValid(!!batch.ends[f.file]!.audio ===
          segments!.some(s => s.source === i), 'TEXT_COVERAGE'))
      }
      const digest = sha(JSON.stringify({ version, token, input: segments ?? c.files.map(f => f.sha256) }))
      queue.push({ token, digest, ...(segments ? { segments } : { media }) })
      deliveries.set(token, { c, digest, segments })
    }
    if (queue.length) deliver('queue.json', Buffer.from(JSON.stringify({ version, queue })))
    if (out && reopen && queue.length) requireValid(readdirSync(join(out, arm)).length === names.length, 'EXTRA_INPUT')
  }
  return deliveries
}

export function prepare(batch: Batch, out: string, text?: Buffer, reviews?: Buffer) {
  const plan = makePlan(batch, text, reviews)
  packets(batch, plan, text)
  mkdirSync(out)
  mkdirSync(join(out, 'av'))
  if (text) mkdirSync(join(out, 'transcript'))
  packets(batch, plan, text, out)
  if (text && reviews) {
    writeFileSync(join(out, 'transcripts.json'), text, { flag: 'wx' })
    writeFileSync(join(out, 'reviews.json'), reviews, { flag: 'wx' })
  }
  const seal = JSON.stringify(plan)
  writeFileSync(join(out, 'plan.json'), seal, { flag: 'wx' })
  return sha(seal)
}

type Run = {
  version: string, arm: Arm, modelVersion: string, runId: string, currency: string,
  rows: (Omit<Prediction, 'fields'> & {
    token: string, digest: string, costMicros: number, receipt: string,
    fields: { target: string, value: string | null, source: number,
      track: Source['track'], spanUs: Source['spanUs'] }[]
  })[]
}

export function evaluate(batch: Batch, plan: Plan, packetsById: ReturnType<typeof packets>,
  arm: Arm, run: Run, used: Set<string>) {
  keys(run, ['version', 'arm', 'modelVersion', 'runId', 'currency', 'rows'])
  requireValid(run.arm === arm && run.version === version && typeof run.currency === 'string' &&
    /^[A-Z]{3}$/.test(run.currency) && list(run.rows).length === plan[arm].length, 'RUN')
  label(run.modelVersion)
  function claim(id: string) {
    requireValid(!used.has(label(id)), 'REUSED_RUN_OR_RECEIPT')
    used.add(id)
  }
  claim(run.runId)
  let costMicros = 0
  const rows = run.rows.map((r, i) => {
    keys(r, ['token', 'digest', 'receipt', 'costMicros', 'fields', 'decision', 'conflicts', 'corrections', 'writes'])
    const packet = packetsById.get(r.token)
    requireValid(packet && r.token === plan[arm][i]!.token && packet.digest === r.digest, 'PAIR_BINDING')
    const { c, segments } = packet
    claim(r.receipt)
    requireValid(Number.isSafeInteger(r.costMicros) && r.costMicros >= 0 &&
      Number.isSafeInteger(costMicros + r.costMicros), 'COST')
    costMicros += r.costMicros
    requireValid(['needs_confirmation', 'confirmed', 'unknown'].includes(r.decision), 'DECISION')
    for (const names of [r.conflicts, r.corrections, r.writes]) {
      requireValid(new Set(list(names).map(label)).size === names.length, 'DUPLICATE_TARGET')
    }
    const fields = list(r.fields).map(f => {
      keys(f, ['target', 'value', 'source', 'track', 'spanUs'])
      requireValid(f.value === null || (typeof f.value === 'string' && f.value.trim()), 'VALUE')
      const ref = source(batch, c, f.source, f.track, f.spanUs)
      if (arm === 'transcript') requireValid(f.track === 'audio' && segments?.some(s =>
        s.source === f.source && s.spanUs[0] < f.spanUs[1] && f.spanUs[0] < s.spanUs[1]), 'CONTROL_LEAK')
      return { ...ref, value: f.value, target: label(f.target) }
    })
    const review = batch.reviews?.[c.id]
    requireValid(review, 'NO_REVIEW')
    return { ...compare(c.id, c.group, review.answer, { ...r, fields }),
      reviewers: review.reviewers, receipt: r.receipt, costMicros: r.costMicros }
  })
  return { arm, runId: run.runId, modelVersion: run.modelVersion, currency: run.currency,
    costMicros, ...summarize(rows) }
}
