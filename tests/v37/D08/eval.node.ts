import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { evaluate, makePlan, packets, prepare, sha, version } from './batch.ts'
import type { Batch } from './batch.ts'
import { compare, summarize } from './score.ts'
import type { Answer, Prediction } from './score.ts'

// Only public development examples; never construct holdout labels or runs.
const data = JSON.parse(readFileSync(new URL('../../fixtures/media/manifest.json', import.meta.url), 'utf8'))
const dev: (Batch['cases'][number] & { draft: Answer })[] =
  data.cases.filter((c: { split: string }) => c.split === 'development')
const cases = ['screen', 'voice', 'silent', 'conflict'].flatMap(g =>
  dev.filter(c => c.group === g).slice(0, g === 'screen' ? 4 : 2))
const batch: Batch = { manifest: 'test-only', cases, files: 12, ends: {}, reviews: {} }
const text = Buffer.from(JSON.stringify(Object.fromEntries(cases.map(c => {
  batch.reviews![c.id] = { answer: c.draft, reviewers: 2 }
  const segments = []
  for (const o of c.draft.observations) {
    const ends: Record<string, number> = batch.ends[o.file] ??= {}
    ends[o.track] = o.spanUs[1]
    if (o.track === 'audio') segments.push({ source: c.files.findIndex(f => f.file === o.file),
      spanUs: o.spanUs, text: 'test' })
  }
  return [c.id, { hashes: c.files.map(f => f.sha256), segments }]
}))))
const stub = Buffer.from('development only')
const plan = makePlan(batch, text, stub)
const delivery = packets(batch, plan, text)
const example = (group: string) => cases.find(c => c.group === group)!
const empty: Prediction = { fields: [], writes: [], conflicts: [], corrections: [], decision: 'needs_confirmation' }

test('screen corroboration counts once, no hit for a duplicate or wrong target', () => {
  const { id, group, draft } = example('screen')
  const field = { ...draft.observations[0]!, target: draft.target }
  const row = compare(id, group, draft, { ...empty, fields: [field, field, { ...field, target: 'other' }] })
  const result = summarize([row])
  assert.equal(result.overall.expected, 1)
  assert.equal(result.overall.precision, 1 / 3)
  assert.equal(result.byField.other!.recall, null)
  assert.equal(result.returns.length, 2)
  assert.equal(summarize([]).meetsRecall95, null)
})

test('half-open time mismatch, correction, conflict, tentative and actual write each return', () => {
  const { id, group, draft } = example('voice')
  const first = draft.observations[0]!
  const row = compare(id, group, draft, { ...empty, fields: [{ ...first, target: draft.target,
    spanUs: [first.spanUs[1], first.spanUs[1] + 1] }], conflicts: [draft.target] })
  assert.ok(row.failures.includes('miss:correction'))
  assert.ok(row.failures.includes('extra:conflict:' + draft.target))
  const c = example('conflict')
  const missed = compare(c.id, c.group, c.draft, { ...empty, writes: ['logo'], decision: 'confirmed' })
  assert.ok(missed.failures.includes('missingUncertainty'))
  assert.ok(missed.failures.includes('miss:conflict'))
  assert.ok(missed.failures.includes('decision'))
  const result = summarize([row, missed])
  assert.equal(result.overall.misses, 4)
  assert.equal(result.overall.wrongWrites, 1)
  assert.equal(result.byField.logo!.wrongWrites, 1)
  assert.equal(summarize([missed]).overall.precision, null)
})

test('separate shuffled deliveries reopen, no overwrite or answer leakage', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'd08-'))
  try {
    const out = join(tmp, 'private')
    const hash = prepare(batch, out, text, stub)
    const raw = readFileSync(join(out, 'plan.json'))
    assert.equal(sha(raw), hash)
    const reopened = JSON.parse(raw.toString())
    assert.equal(packets(batch, reopened, text, out, true).size, 20)
    assert.throws(() => prepare(batch, out, text, stub), /EEXIST/)
    assert.equal(sha(readFileSync(join(out, 'plan.json'))), hash)
    assert.deepEqual(readdirSync(join(out, 'transcript')), ['queue.json'])
    for (const arm of ['av', 'transcript']) {
      const queue = readFileSync(join(out, arm, 'queue.json'), 'utf8')
      assert.doesNotMatch(queue, /screen-|voice-|silent-|conflict-|draft|reviewer|event\./)
      if (arm === 'transcript') assert.doesNotMatch(queue, /\.mp4|\.wav|media/)
    }
    writeFileSync(join(out, 'transcript', 'extra.txt'), 'test')
    assert.throws(() => packets(batch, reopened, text, out, true), /EXTRA_INPUT/)
    writeFileSync(join(out, 'av', 'queue.json'), 'changed')
    assert.throws(() => packets(batch, reopened, text, out, true), /DELIVERY_CHANGED/)
  } finally {
    rmSync(tmp, { recursive: true })
  }
})

test('stale input, missing audio and repeated tickets fail closed', () => {
  assert.throws(() => packets(batch, plan, stub), /STALE_BATCH/)
  const invalid = JSON.parse(text.toString())
  invalid[example('voice').id].segments = []
  const bad = Buffer.from(JSON.stringify(invalid))
  assert.throws(() => packets(batch, makePlan(batch, bad, stub), bad), /TEXT_COVERAGE/)
  const copied = structuredClone(plan)
  copied.transcript[0]!.token = copied.av[0]!.token
  assert.throws(() => packets(batch, copied, text), /TOKEN/)
})

function run(arm: 'av' | 'transcript'): Parameters<typeof evaluate>[4] {
  return { arm, version, runId: arm, modelVersion: 'test', currency: 'CNY',
    rows: plan[arm].map(({ token }, i) => {
      const { c, digest } = delivery.get(token)!
      const { target, observations } = batch.reviews![c.id]!.answer
      const fields = observations.filter(o => arm === 'av' || o.track === 'audio')
        .filter((_, j) => c.group !== 'screen' || j === 0)
        .map(({ value, file, track, spanUs }) => ({ value, track, spanUs, target,
          source: c.files.findIndex(f => f.file === file) }))
      return { ...empty, token, digest, receipt: arm + i, costMicros: 7, fields,
        conflicts: c.group === 'conflict' ? [target] : [],
        corrections: c.group === 'voice' ? [target] : [] }
    }) }
}

test('paired development runs use the same denominator and separate costs and returns', () => {
  const used = new Set<string>()
  const av = evaluate(batch, plan, delivery, 'av', run('av'), used)
  const control = evaluate(batch, plan, delivery, 'transcript', run('transcript'), used)
  assert.equal(av.overall.recall, 1)
  assert.equal(av.returns.length, 0)
  assert.equal(av.overall.relations[0]!.discovered, 2)
  assert.equal(control.overall.expected, av.overall.expected)
  assert.equal(control.overall.misses, 4)
  assert.equal(control.costMicros, 70)
  assert.throws(() => evaluate(batch, plan, delivery, 'av', run('av'), used), /REUSED/)
})

test('control video, changed digest, missing review, reused receipt or negative cost rejected', () => {
  const check = (r: ReturnType<typeof run>) => evaluate(batch, plan, delivery, r.arm, r, new Set())
  const r = run('transcript')
  const visual = r.rows.find(row => delivery.get(row.token)!.c.group === 'silent')!
  visual.fields.push({ target: 'other', source: 0, track: 'video', spanUs: [0, 1], value: 'x' })
  assert.throws(() => check(r), /CONTROL_LEAK/)
  const a = run('av')
  assert.throws(() => evaluate({ ...batch, reviews: {} }, plan, delivery, 'av', a, new Set()), /NO_REVIEW/)
  a.rows[1]!.receipt = a.rows[0]!.receipt
  assert.throws(() => check(a), /REUSED/)
  a.rows[0]!.costMicros = -1
  assert.throws(() => check(a), /COST/)
  a.rows[0]!.digest = 'changed'
  assert.throws(() => check(a), /PAIR_BINDING/)
})
