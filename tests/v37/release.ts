// Offline F05 reconciliation. Run at the isolated checkout root after F05/run.py.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { allFlagshipIds } from '../v36-rebirth-flagships.js';
import { plans } from './A08/plans.js';
import { hashCanonical } from '../../packages/core-contracts/src/index.js';
import { flagshipProbes } from '../../scripts/dual-export-probes.js';

const root = process.env.ORCA_CHAT_SCRATCH_DIR!;
assert.equal(resolve(root, 'src'), process.cwd());
const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const digest = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
const binary = digest(resolve(process.env.KAIWU_STUDIO_BIN ?? 'cpp/bin/kaiwu.exe'));
function read(file: string) {
  const raw = readFileSync(join(root, file));
  return raw.toString(raw[0] === 255 ? 'utf16le' : 'utf8').replace(/^\uFEFF/, '').trim();
}
function batch(name: string, pattern: RegExp) {
  const dir = basename(read(name + '.log').split(/\r?\n/)[0]!);
  assert.match(dir, pattern);
  return dir;
}
const rows = (file: string) => read(file).split(/\r?\n/).map(line => JSON.parse(line));
const dual = batch('dual', /^dual-\w+$/);
const builds = rows(join(dual, 'dual.jsonl'));
const opens = rows(join(dual, 'reopen.jsonl'));
assert.equal(builds.length, 62);
assert.equal(opens.length, 62);
assert.equal(new Set(allFlagshipIds).size, 31);
const original = plans();
const batches = ['native-21', 'other-10'].map(mode => {
  const dir = batch(mode, /^native-\w+$/);
  const identity = JSON.parse(read(join(dir, 'identity.json')));
  assert.equal(identity.mode, '--' + mode);
  assert.deepEqual(identity.retry, []);
  assert.equal(identity.head, head);
  assert.equal(identity.binary, binary);
  assert.deepEqual(identity.plans, original.map(({ id, edge }) =>
    ({ id, edgeId: edge.edgeId, planHash: hashCanonical(edge.replayPlan) })));
  const records = rows(join(dir, 'native.jsonl'));
  assert.equal(records.length, mode === 'native-21' ? 21 : 10);
  for (const row of records) {
    assert.equal(row.binary, binary);
    assert.equal(row.head, head);
    const plan = original.find(p => p.id === row.id);
    assert.equal(Boolean(plan), mode === 'native-21');
    if (plan) assert.deepEqual(row.edge, plan.edge);
  }
  return { dir, records };
});
const native = batches.flatMap(b => b.records);
assert.equal(new Set(native.map(r => r.id)).size, 31);
const gate = read('gate.log');
const gates = Array.from(gate.matchAll(/^\[VG-RB-(\d\d)\] (PASS|FAIL)/gm),
  ([, id, status]) => ({ id, status })).sort((a,b) => Number(a.id) - Number(b.id));
assert.deepEqual(gates.map(g => Number(g.id)), Array.from({ length: 19 }, (_, i) => i+1));
assert.ok(gate.includes('Rebirth gates: ' + gates.filter(g => g.status === 'PASS').length + '/19 PASSED'));
const bench = '.kaiwu-data/benchmarks';
const reports = new Set(readdirSync(bench));
const runIds = new Set<string>();
const templates = allFlagshipIds.map(id => {
  const n = native.find(r => r.id === id);
  assert.ok(n, id);
  const targets = ['single-file-html', 'react-source'].map(target => {
    const build = builds.find(r => r.id === id && r.target === target);
    const open = opens.find(r => r.id === id && r.target === target);
    assert.equal(build.head, head);
    assert.match(build.artifactHash, /^sha256:[0-9a-f]{64}$/);
    assert.equal(open.artifactHash, build.artifactHash);
    const delivery = n.deliveries?.[target];
    return { target, dir: build.dir, hash: build.artifactHash, archived: build.archivedHash,
      match: build.artifactHash === build.archivedHash, first: build.reopened, firstError: build.error,
      archivedSignature: open.archiveVerified, reopen: open.reopened && open.overflowPx === 0 &&
        (target === 'single-file-html' || open.equalEU === true), euHash: open.euHash,
      nativeDigest: delivery?.digest, nativeError: delivery?.error };
  });
  const file = flagshipProbes[id]!.reportFile;
  const archive = join('.kaiwu-data/visual-review', id);
  let visualReport;
  if (existsSync(archive)) {
    const dirs = readdirSync(archive);
    assert.equal(dirs.length, 1);
    const dir = join(archive, dirs[0]!);
    const report = join(dir, 'visual-report.json');
    const visual = JSON.parse(readFileSync(report, 'utf8'));
    assert.equal(visual.projectId, id);
    assert.equal(visual.artifactHash, targets[0]!.hash);
    for (const label of ['1440_default','1440_interactive','1440_alt_theme','390_mobile','768_tablet']) {
      const shot = visual.shots.find((s: { label: string }) => s.label === label);
      assert.equal(shot.sha256, digest(join(dir, label + '.png')));
    }
    visualReport = digest(report);
  }
  let performance;
  if (reports.has(file)) {
    const report = JSON.parse(readFileSync(join(bench, file), 'utf8'));
    assert.equal(report.projectId, id);
    runIds.add(report.benchmarkRunId);
    performance = report.measurements.map((m: {variant:string; flipP95FrameMs:number|null; samples:unknown[]}) =>
      [m.variant, m.flipP95FrameMs, m.samples.length]);
  }
  return { id, targets, visualReport: visualReport ?? 'MISSING', nativePass: n.passed, htmlPlan: n.htmlReplayVerified, reactPlan: n.reactReplayVerified,
    htmlUI03: n.html?.rule?.metric, reactUI03: n.react?.rule?.metric, shift: n.fileFocus?.log,
    performance: performance ?? 'MISSING' };
});
const required = ['build','typecheck','rust','bins','pre','bench','gate','dual','reopen','native-21','other-10',
  'test','rust2','node2','vitest','trial','verify','check','handoff','standard','oldbuild','oldinstall','rollback','src2'];
const exits = Object.fromEntries(required.map(name => {
  const code = read(name + '.exit');
  assert.match(code, /^-?\d+$/);
  return [name, Number(code)];
}));
const targets = templates.flatMap(t => t.targets);
const summary = { gates: gates.filter(g => g.status === 'PASS').length,
  first: targets.filter(t => t.first).length, reopened: targets.filter(t => t.reopen).length,
  signatures: targets.filter(t => t.archivedSignature).length, matched: targets.filter(t => t.match).length,
  native21: batches[0]!.records.filter(r => r.passed).length, other10: batches[1]!.records.filter(r => r.passed).length,
  downloads: targets.filter(t => t.nativeDigest).length, reports: templates.filter(t => t.performance !== 'MISSING').length,
  fiveStates: templates.filter(t => t.visualReport !== 'MISSING').length };
const blocked = Object.values(exits).some(code => code !== 0) || summary.gates !== 19 || summary.reports !== 31 ||
  runIds.size !== 1 || summary.fiveStates !== 31 || summary.native21 !== 21 || summary.other10 !== 10 ||
  [summary.first, summary.reopened, summary.signatures, summary.matched, summary.downloads].some(n => n !== 62);
const result = { head, binary, dual, native: batches.map(b => b.dir), benchmarkRunIds: [...runIds],
  blocked, summary, exits, gates, templates };
writeFileSync(join(root, 'release.json'), JSON.stringify(result, null, 2) + '\n');
console.log({ blocked, summary });
if (blocked) process.exitCode = 1;
