// Offline only. Use a private directory outside Git. See docs/v37/evidence/D08.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { arms, evaluate, packets, prepare, requireValid, sha, version } from './D08/batch.ts'
import type { Batch, Plan } from './D08/batch.ts'

const root = fileURLToPath(new URL('../../', import.meta.url))
const [action, folder, arg] = process.argv.slice(2)
const missing = ['reviews.json', 'transcripts.json', 'av.json', 'transcript.json', 'comparison.json']
const emit = (obj: unknown) => console.log(JSON.stringify(obj, null, 2))

function inspect(reviews?: Buffer): Batch {
  const p = spawnSync('python', ['-B', '-X', 'utf8', join(root, 'tests/v37/D08/inspect.py'),
    ...(reviews ? ['--reviews'] : [])], { input: reviews, encoding: 'utf8' })
  requireValid(p.status === 0, reviews ? 'PRIVATE_REVIEW_INVALID' : 'A06_DECODE_OR_SEAL_FAILED')
  return JSON.parse(p.stdout)
}

function outside(path: string) {
  const rel = relative(realpathSync(root), realpathSync(path))
  requireValid(rel.startsWith('..' + sep) || rel === '..' || isAbsolute(rel), 'PRIVATE_DIR_REQUIRED')
}

function main() {
  const batch = inspect()
  const base = { version, manifest: batch.manifest, decoded: batch.files,
    held: batch.cases.length, heldFiles: Object.keys(batch.ends).length, localOnly: true }
  if (action === 'audit') {
    emit({ ...base, cases: batch.cases.map(c => ({ id: c.id, tracks: c.files.map(f => batch.ends[f.file]) })),
      V02: 'PENDING', notSupplied: missing, av: null, transcript: null })
    return 2
  }
  requireValid(folder && (action === 'prepare' || action === 'score'), 'USAGE')
  if (action === 'prepare') {
    outside(dirname(resolve(folder)))
    const input = (name: string) => {
      if (!arg) return
      const file = join(arg, name)
      outside(file)
      return readFileSync(file)
    }
    const reviews = input('reviews.json')
    const planHash = prepare(reviews ? inspect(reviews) : batch, folder, input('transcripts.json'), reviews)
    emit({ ...base, planHash, arms: arg ? arms : ['av'], V02: 'PENDING' })
    return 0
  }
  outside(folder)
  const path = (name: string) => join(folder, name)
  const read = (name: string) => {
    outside(path(name))
    return readFileSync(path(name))
  }
  const seal = read('plan.json')
  requireValid(arg && sha(seal) === arg, 'PLAN_CHANGED')
  const plan: Plan = JSON.parse(seal.toString())
  const absent = missing.filter(name => !existsSync(path(name)))
  if (!plan.transcriptsHash) {
    packets(batch, plan, undefined, folder, true)
    absent.push('pairedPlan')
  }
  if (absent.length) {
    emit({ ...base, V02: 'PENDING', notSupplied: absent, av: null, transcript: null })
    return 2
  }

  const reviews = read('reviews.json')
  requireValid(plan.reviewHash === sha(reviews), 'REVIEW_CHANGED')
  const checked = inspect(reviews)
  const delivery = packets(checked, plan, read('transcripts.json'), folder, true)
  const used = new Set<string>()
  const runs = arms.map(arm => {
    const bytes = read(arm + '.json')
    const result = evaluate(checked, plan, delivery, arm, JSON.parse(bytes.toString()), used)
    return { ...result, sha256: sha(bytes) }
  })
  const comparison = read('comparison.json')
  const { brief, candidates, design, sameBrief, reviewRef, isolationRef } = JSON.parse(comparison.toString())
  requireValid(Array.isArray(candidates) && candidates.length === 3 &&
    new Set([...candidates, design, brief]).size === 5 &&
    [brief, ...candidates, design, reviewRef, isolationRef].every(v =>
      typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)) && typeof sameBrief === 'boolean', 'COMPARISON')
  const failed = !sameBrief || !runs[0]!.meetsRecall95 || runs[0]!.returns.length > 0
  const V02 = failed ? 'RETURN' : 'MANUAL_VERIFICATION_REQUIRED'
  const report = { ...base, V02, planHash: arg, reviewHash: sha(reviews),
    comparisonHash: sha(comparison), sameBrief, av: runs[0], transcript: runs[1] }
  writeFileSync(path('scores.json'), JSON.stringify(report, null, 2), { flag: 'wx' })
  emit({ ...base, V02, sameBrief, runs: runs.map(({ arm, overall, currency, costMicros, returns }) =>
    ({ arm, overall, currency, costMicros, returns: returns.length })) })
  return failed ? 1 : 2
}

try {
  process.exitCode = main()
} catch (error) {
  // No private paths, transcripts, votes or raw parser messages on stdout/stderr.
  const code = error instanceof Error && /^[A-Z_]+$/.test(error.message) ? error.message :
    (error as NodeJS.ErrnoException)?.code === 'EEXIST' ? 'NO_OVERWRITE' : 'INVALID_INPUT'
  emit({ version, V02: 'BLOCKED', code })
  process.exitCode = 1
}
