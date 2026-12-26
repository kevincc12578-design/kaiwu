export type Source = { file: string, track: 'audio' | 'video', spanUs: [number, number] }
export type Observation = Source & { value: string | null }
export type Answer = { target: string, observations: Observation[], decision: 'needs_confirmation' }
export type Prediction = {
  fields: (Observation & { target: string })[]
  conflicts: string[]
  corrections: string[]
  writes: string[]
  decision: 'needs_confirmation' | 'confirmed' | 'unknown'
}

function overlaps(a: Source, b: Source) {
  return a.file === b.file && a.track === b.track &&
    a.spanUs[0] < b.spanUs[1] && b.spanUs[0] < a.spanUs[1]
}

// A screen and its narration can corroborate one field. Count the value once,
// retaining every source interval. Keep a retraction distinct from a conflict.
export function compare(id: string, group: string, answer: Answer, prediction: Prediction) {
  const { target, observations } = answer
  const pending = [...prediction.fields]
  const fields = [...new Set(observations.map(o => o.value))].map(value => {
    const evidence = observations.filter(o => o.value === value)
      .map(({ file, track, spanUs }) => ({ file, track, spanUs }))
    const i = pending.findIndex(p => p.target === target && p.value === value &&
      evidence.some(o => overlaps(o, p)))
    const match = i < 0 ? null : pending.splice(i, 1)[0]
    return { target, value, evidence, match }
  })
  const failures: string[] = []
  fields.forEach((f, i) => {
    if (!f.match) failures.push(f.value === null ? 'missingUncertainty' : 'miss:' + i)
  })
  pending.forEach((_, i) => failures.push('extra:' + i))
  const checks = [
    { kind: 'conflict', required: group === 'conflict', found: prediction.conflicts },
    { kind: 'correction', required: group === 'voice', found: prediction.corrections },
  ].map(({ kind, required, found }) => {
    const hit = required && found.includes(target)
    if (required && !hit) failures.push('miss:' + kind)
    const extra = found.filter(t => !required || t !== target)
    for (const t of extra) failures.push('extra:' + kind + ':' + t)
    return { kind, required, hit, extra }
  })
  if (prediction.decision !== answer.decision) failures.push('decision')
  for (const t of prediction.writes) failures.push('unauthorizedWrite:' + t)
  return { id, target, fields, extra: pending, checks, decision: prediction.decision,
    writes: prediction.writes, failures }
}

type Row = ReturnType<typeof compare>

function metrics(rows: Row[], target?: string) {
  const include = (key: string) => target === undefined || key === target
  const fields = rows.flatMap(r => r.fields).filter(f => include(f.target) && f.value !== null)
  const hits = fields.filter(f => f.match).length
  const extras = rows.flatMap(r => r.extra).filter(p => include(p.target) && p.value !== null).length
  const relations = ['conflict', 'correction'].map(kind => {
    const checks = rows.filter(r => include(r.target)).flatMap(r => r.checks).filter(c => c.kind === kind)
    const expected = checks.filter(c => c.required).length
    const discovered = checks.filter(c => c.hit).length
    const falseAlarms = rows.flatMap(r => r.checks).filter(c => c.kind === kind)
      .flatMap(c => c.extra).filter(include).length
    return { kind, expected, discovered, falseAlarms, recall: expected ? discovered / expected : null }
  })
  return {
    expected: fields.length, hits, misses: fields.length - hits, extras,
    recall: fields.length ? hits / fields.length : null,
    precision: hits + extras ? hits / (hits + extras) : null,
    relations, wrongWrites: rows.flatMap(r => r.writes).filter(include).length,
  }
}

export function summarize(rows: Row[]) {
  const overall = metrics(rows)
  const targets = new Set(rows.flatMap(r => [r.target, ...r.extra.map(p => p.target),
    ...r.writes, ...r.checks.flatMap(c => c.extra)]))
  return { samples: rows.length, overall,
    meetsRecall95: overall.recall === null ? null : overall.recall >= 0.95,
    byField: Object.fromEntries([...targets].map(t => [t, metrics(rows, t)])),
    returns: rows.flatMap(r => r.failures.map(reason => ({ id: r.id, reason }))), rows }
}
