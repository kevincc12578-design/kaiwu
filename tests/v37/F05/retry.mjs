// Targeted diagnosis only. Never replace or edit either complete A08 batch.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { plans } from '../A08/plans.ts';
import { captureFocus } from '../A08/focus.ts';
import { loadFlagship, allFlagshipIds } from '../../v36-rebirth-flagships.ts';
import { hashCanonical } from '../../../packages/core-contracts/src/index.ts';

const ids = process.argv.slice(2);
assert.ok(ids.length && ids.every(id => allFlagshipIds.includes(id)));
const selected = plans();
const root = mkdtempSync(join(process.env.ORCA_CHAT_SCRATCH_DIR, 'retry-'));
console.log(root);
const cli = spawn(process.env.KAIWU_STUDIO_BIN || join(process.cwd(), 'cpp/bin/kaiwu.exe'),
  ['workbench', '--control-port', '0', '--preview-port', '0'], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, KAIWU_DATA_DIR: join(root, 'data'), KAIWU_TRUST_ROOT_DIR: join(root, 'trust') }
  });
const done = once(cli, 'exit');
const timer = setTimeout(() => cli.kill(), 20000);
try {
  let out = '';
  for await (const chunk of cli.stdout) {
    out += chunk;
    if (out.includes('Preview Origin:')) break;
  }
  clearTimeout(timer);
  const origin = /Control Server: (http:\/\/127\.0\.0\.1:\d+)/.exec(out)[1];
  const token = /name="kaiwu-session" content="([^"]+)"/.exec(await (await fetch(origin)).text())[1];
  async function post(route, body) {
    const response = await fetch(origin + '/api/v1/' + route, {
      method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(300000),
      headers: { 'X-Kaiwu-Session': token, Origin: origin, 'Content-Type': 'application/json' }
    });
    const result = await response.json();
    assert.ok(response.ok, route + ' ' + response.status + ' ' + result.error?.code);
    return result.data;
  }
  for (const id of ids) {
    const row = { id };
    try {
      const { contract, policyId } = loadFlagship(id);
      const result = await post('projects/' + id + '/verify', { forceRebuild: true, policyId });
      writeFileSync(join(root, id + '.json'), JSON.stringify(result));
      for (const [name, proof] of [['html', result], ['react', result.reactVerification]]) {
        row[name] = proof.witness.ruleResults.find(r => r.ruleId === 'UI-03')?.metric;
        assert.equal(proof.witnessVerifiedOffline, true);
        assert.equal(proof.witness.engineering, 'PASS');
      }
      for (const target of ['single-file-html', 'react-source']) {
        const output = await post('registry/export', { projectId: id, target });
        const file = join(root, id + '.' + target + '.json');
        writeFileSync(file, JSON.stringify(output.files));
        const files = JSON.parse(readFileSync(file));
        const single = target === 'single-file-html';
        const digest = hashCanonical(single ? { target, html: files[0].content } :
          { target, projectId: id, revision: contract.revision, files });
        assert.equal(output.artifactHash, digest);
        assert.equal(digest, single ? result.witness.artifactHash : result.reactVerification.sourceHash);
        row[target] = digest;
        const plan = selected.find(p => p.id === id);
        if (single && plan) {
          const html = join(root, id + '.html');
          writeFileSync(html, files[0].content);
          row.focus = await captureFocus(html, plan.edge.replayPlan.steps.map(s => s.selector));
        }
      }
    } catch (error) { row.error = String(error); process.exitCode = 1; }
    console.log(JSON.stringify(row));
  }
} finally {
  clearTimeout(timer);
  cli.kill();
  await done;
}
