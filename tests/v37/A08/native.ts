import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { once } from 'node:events';
import { DEFAULT_TEMPLATE_ROOT } from '../../../apps/workbench/server/v34-templates.js';
import { hashCanonical, type RuntimeObservation } from '../../../packages/core-contracts/src/index.js';
import { verifyWitness } from '../../../packages/kernel/src/index.js';
import { repoRoot, requireEquivalentReplay, type ArtifactProof } from '../../../scripts/dual-artifact-evidence.js';
import { plans, readReplay } from './plans.js';
import { captureFocus } from './focus.js';
import { allFlagshipIds, loadFlagship } from '../../v36-rebirth-flagships.js';

const mode = process.argv[2];
assert.ok(mode === '--other-10' || (process.argv.length === 3 && (mode === '--check' || mode === '--native-21')));
const retry = process.argv.slice(3);
const scratch = process.env.ORCA_CHAT_SCRATCH_DIR;
assert.ok(scratch && path.isAbsolute(scratch));
const root = mkdtempSync(path.join(scratch, 'native-'));
console.log(root);
const store = path.join(root, 'data');
const trust = path.join(root, 'trust');
const tmp = path.join(root, 'tmp');
mkdirSync(tmp);
const env = { ...process.env,
  TEMP: tmp, TMP: tmp, TMPDIR: tmp, KAIWU_DATA_DIR: store, KAIWU_TRUST_ROOT_DIR: trust,
  KAIWU_REPO_ROOT: repoRoot, KAIWU_TEMPLATES_ROOT: DEFAULT_TEMPLATE_ROOT };
const options = { cwd: repoRoot, env, windowsHide: true, maxBuffer: 16 << 20 };
function run(program: string, ...args: string[]) {
  return execFileSync(program, args, { ...options, encoding: 'utf8' }).trim();
}
const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
const selected = plans();
const head = run('git', 'rev-parse', 'HEAD');
const name = process.platform === 'win32' ? 'kaiwu.exe' : 'kaiwu';
const installed = path.join(repoRoot, 'cpp/bin', name);
const catalog = path.join(repoRoot, 'cpp/assets/registry-catalog.json');
const probe = path.join(repoRoot, 'cpp/assets/browser-probe.js');
const manifest = path.join(DEFAULT_TEMPLATE_ROOT, 'manifest.json');
const inputs = { head, installedBeforeBuild: existsSync(installed) ? sha(installed) : null,
  catalog: sha(catalog), probe: sha(probe), manifest: sha(manifest) };
for (const asset of ['catalog', 'probe']) {
  console.log(run(process.execPath, '--import', 'tsx', 'scripts/export-cpp-' + asset + '.ts', '--check'));
}
execFileSync(process.execPath, ['scripts/build-cpp-bin.mjs', '--target', 'cli'],
  { ...options, stdio: 'inherit' });
const exe = installed;
const version = run(exe, '--version');
const registry = JSON.parse(run(exe, 'registry', 'list'));
const templates = JSON.parse(run(exe, 'templates', 'list'));
const expected = json(catalog);
assert.equal(version, 'kaiwu 3.6.0');
assert.equal(expected.kaiwuVersion, '3.6.0');
assert.equal(registry.components.length, 88);
assert.deepEqual(registry.components, expected.components);
assert.equal(Object.keys(expected.shellStyleBundles).length, 31);
assert.equal(registry.recipes.length, 2);
assert.deepEqual(new Set(registry.recipes), new Set(Object.values(expected.recipes)));
assert.equal(templates.totalCount, 31);
assert.deepEqual(templates.templates, json(manifest).templates);
const identity = { ...inputs, version, binary: sha(exe), components: registry.components.length,
  recipes: registry.recipes.length, shells: expected.shellStyleCount, templates: templates.totalCount,
  plans: selected.map(({ id, edge }) => ({ id, edgeId: edge.edgeId, planHash: hashCanonical(edge.replayPlan) })) };

async function workbench() {
  const child = spawn(exe, ['workbench', '--control-port', '0', '--preview-port', '0'],
    { ...options, stdio: ['ignore', 'pipe', 'inherit'] });
  const exited = once(child, 'exit');
  const lines = createInterface({ input: child.stdout! });
  const deadline = setTimeout(() => child.kill(), 30000);
  try {
    let origin = '';
    let preview = '';
    for await (const line of lines) {
      origin = line.match(/Control Server: (http:\/\/127\.0\.0\.1:\d+)$/)?.[1] ?? origin;
      preview = line.match(/Preview Origin: (http:\/\/127\.0\.0\.1:\d+)$/)?.[1] ?? preview;
      if (origin && preview) break;
    }
    clearTimeout(deadline);
    assert.ok(origin && preview && origin !== preview);
    const index = await (await fetch(origin)).text();
    const token = index.match(/name="kaiwu-session" content="([^"]+)"/)?.[1];
    assert.ok(token);
    async function api(route: string, body?: object) {
      const response = await fetch(origin + '/api/v1/' + route, {
        method: body ? 'POST' : 'GET', body: JSON.stringify(body), signal: AbortSignal.timeout(300000),
        headers: { 'X-Kaiwu-Session': token!, Origin: origin, 'Content-Type': 'application/json' },
      });
      const result = await response.json();
      assert.ok(response.ok, route + ' ' + response.status + ' ' + JSON.stringify(result.error));
      return result.data;
    }
    const health = await api('health');
    assert.equal(health.registryCount, 88);
    assert.equal(health.previewOrigin, preview);
    assert.deepEqual((await api('projects')).projects.map((p: { projectId: string }) => p.projectId).sort(),
      templates.templates.map((p: { projectId: string }) => p.projectId).sort());
    const report = { ...identity, mode, retry, origin, preview, pid: child.pid };
    writeFileSync(path.join(root, 'identity.json'), JSON.stringify(report, null, 2) + '\n');
    console.log('Checked', version, origin, preview);
    if (mode === '--check') return;

    const batch = mode === '--native-21' ? selected :
      allFlagshipIds.filter(id => !selected.some(p => p.id === id)).map(id => {
        const { contract, policyId } = loadFlagship(id);
        return { id, contract, policyId, edge: contract.edges.find(e => e.replayPlan?.steps.length)! };
      });
    assert.equal(batch.length, mode === '--native-21' ? 21 : 10);
    assert.equal(batch.filter(p => retry.includes(p.id)).length, retry.length);
    for (const plan of batch) {
      if (retry.length && !retry.includes(plan.id)) continue;
      const { id, edge, contract, policyId } = plan;
      const row: Record<string, unknown> = { id, edge, head, binary: identity.binary, passed: false };
      try {
        const result = await api('projects/' + id + '/verify', { forceRebuild: true, policyId });
        writeFileSync(path.join(root, id + '.json'), JSON.stringify(result));
        const deliveries: Record<string, unknown> = {};
        row.deliveries = deliveries;
        for (const target of ['single-file-html', 'react-source']) {
          try {
            const output = await api('registry/export', { projectId: id, target });
            const folder = path.join(root, id, target);
            mkdirSync(folder, { recursive: true });
            const files = output.files.map((f: { path: string; content: string }) => {
              assert.ok(f.path.split('/').every(p => p && p !== '.' && p !== '..' && !/[\\:]/.test(p)));
              const file = path.join(folder, f.path);
              mkdirSync(path.dirname(file), { recursive: true });
              writeFileSync(file, f.content, { flag: 'wx' });
              return { ...f, content: readFileSync(file, 'utf8') };
            });
            assert.deepEqual(files, output.files);
            assert.equal(output.target, target);
            const single = target === 'single-file-html';
            if (single) assert.deepEqual(files.map((f: { path: string }) => f.path), [id + '.standalone.html']);
            const digest = hashCanonical(single ? { target, html: files[0].content } :
              { target, projectId: id, revision: contract.revision, files });
            assert.equal(digest, output.artifactHash);
            assert.equal(digest, single ? result.witness.artifactHash : result.reactVerification.sourceHash);
            deliveries[target] = { digest, files: files.length };
            if (single && mode === '--native-21') {
              const [a, b, c] = edge.replayPlan!.steps;
              try { row.fileFocus = await captureFocus(path.join(folder, files[0].path), [a!.selector!, b!.selector!, c!.selector!]); }
              catch (error) { row.focusError = String(error); }
            }
          } catch (error) { deliveries[target] = { error: String(error) }; }
        }
        const project = path.join(store, id);
        const hash = result.witness.observationHash;
        assert.match(hash, /^sha256:[0-9a-f]{64}$/);
        const publicKeyPem = readFileSync(path.join(trust, 'verifier-public.pem'), 'utf8');
        function check(label: string, proof: ArtifactProof) {
          const { witness, observation } = proof;
          row[label] = { hash: witness.observationHash, artifactHash: proof.artifactHash, engineering: witness.engineering,
            interaction: observation.interactions.find(i => i.edgeId === edge.edgeId),
            rule: witness.ruleResults.find(r => r.ruleId === 'UI-03') };
          const verified = verifyWitness({ ...proof, contract, publicKeyPem, expectedPolicyId: policyId });
          assert.ok(verified.ok, label + JSON.stringify(verified.errors));
          readReplay(plan, observation, witness.observationHash!);
          row[label + 'ReplayVerified'] = true;
          assert.equal(witness.ruleResults.find(r => r.ruleId === 'UI-03')?.verdict, 'PASS');
          assert.equal(witness.permissions?.productionExport, true, label + ' productionExport');
        }
        const observation: RuntimeObservation = json(path.join(project, 'observations', 'obs-' + hash.slice(7) + '.json'));
        const html = { witness: result.witness, observation, artifactHash: result.witness.artifactHash };
        assert.equal(result.witnessVerifiedOffline, true);
        const errors: string[] = [];
        try { check('html', html); } catch (error) { errors.push(String(error)); }
        const response = result.reactVerification;
        assert.equal(response.witnessVerifiedOffline, true, JSON.stringify(response.error));
        const key = createHash('sha256').update(hash).digest('hex');
        const saved = json(path.join(project, 'react-' + key + '.json'));
        assert.deepEqual(saved.witness, response.witness);
        assert.equal(saved.sourceHash, response.sourceHash);
        assert.equal(saved.distHash, response.distHash);
        const artifactHash = hashCanonical({ target: 'react-source', htmlObservationHash: hash, htmlHash: html.artifactHash,
          sourceHash: saved.sourceHash, distHash: saved.distHash });
        const react = { witness: saved.witness, observation: saved.observation, artifactHash };
        try { check('react', react); } catch (error) { errors.push(String(error)); }
        assert.deepEqual(errors, []);
        requireEquivalentReplay(contract, html, react);
        assert.ok(Object.values(deliveries).every(d => d && typeof d === 'object' && 'digest' in d), JSON.stringify(deliveries));
        if (mode === '--native-21') assert.ok(row.fileFocus, String(row.focusError));
        row.passed = true;
      } catch (error) {
        row.error = String(error);
        process.exitCode = 1;
      }
      appendFileSync(path.join(root, 'native.jsonl'), JSON.stringify(row) + '\n');
      console.log(id, row.passed, row.error ?? '');
    }
    assert.deepEqual(plans(), selected);
    assert.equal(sha(exe), identity.binary);
  } finally {
    clearTimeout(deadline);
    lines.close();
    child.kill();
    await exited;
  }
}
await workbench();
