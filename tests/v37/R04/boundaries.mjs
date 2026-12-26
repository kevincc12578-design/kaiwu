import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cppIncludeGraph, checkCppBoundaries, checkSource } from '../../../scripts/v37/boundaries/check.mjs';

// Inject into a copy of the C++20 include graph without touching any source file.
const graphData = cppIncludeGraph();
assert.deepEqual(checkCppBoundaries(graphData).denied, []);
graphData.edges.verifier.push('compiler');
const reverse = checkCppBoundaries(graphData).denied;
assert.equal(reverse.length, 1);
assert.equal(reverse[0].dep, 'compiler');
console.log('reverse', JSON.stringify(reverse));
for (const [file, source] of [
  ['apps/workbench/src/App.tsx', 'import {writeFile} from "node:fs/promises"'],
  ['apps/workbench/src/v37/studio/write.ts', 'export * from "../../../server/index.js"'],
  ['packages/verifier/src/check.ts', 'await import("@kaiwu/compiler")'],
  ['packages/graphic-engine/src/render.ts', 'require("@kaiwu/core-contracts/node-signing")'],
]) {
  const denied = checkSource(file, source);
  assert.equal(denied.length, 1);
  console.log('import', JSON.stringify(denied));
}

const scratch = mkdtempSync(join(process.env.TEMP, 'R04-api-'));
const data = join(scratch, 'data');
const env = {
  ...process.env, TEMP: scratch, TMP: scratch, ORCA_CHAT_SCRATCH_DIR: scratch,
  R03_UI_ROOT: data, KAIWU_DATA_DIR: data, KAIWU_TRUST_ROOT_DIR: join(scratch, 'trust'),
  KAIWU_REPO_ROOT: process.cwd(), KAIWU_TEMPLATES_ROOT: join(process.cwd(), 'apps/workbench/templates/v34'),
};
const exe = env.KAIWU_STUDIO_BIN || join(process.cwd(), 'cpp/bin/kaiwu.exe');
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
console.log('kaiwu', hash(exe), scratch);
const domainOut = execFileSync(join(process.cwd(), 'cpp/bin', process.platform === 'win32' ? 'test_v37_domain.exe' : 'test_v37_domain'),
  [], { env, encoding: 'utf8', windowsHide: true });
assert.match(domainOut, /\[PASS\] project_incidents_and_r03_snapshots/);
if (!process.env.KAIWU_R04_DATA_DIR) {
  console.log('PASS static C++20/TS boundaries & native R03/R04 domain checks');
  process.exit(0);
}

const id = 'v34-defined-aurora';
const state = join(data, 'projects-v37', createHash('sha256').update(id).digest('hex'), 'state');
const original = hash(state);
const proc = spawn(exe, ['workbench', '--control-port', '0', '--preview-port', '0'],
  { env, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] });
const exited = once(proc, 'exit');
try {
  const origin = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Control timeout')), 20000);
    exited.then(() => { clearTimeout(timer); reject(Error('CLI stopped')); }, reject);
    let text = '';
    proc.stdout.on('data', chunk => {
      text += chunk;
      const match = /Control Server: (http:\/\/127\.0\.0\.1:\d+)/.exec(text);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
  });
  const shell = await (await fetch(origin)).text();
  const meta = name => shell.match(new RegExp('name="' + name + '" content="([^"]+)"'))[1];
  const preview = meta('kaiwu-preview-origin');
  const api = async (body, from = origin) => {
    const response = await fetch(origin + '/api/v1/studio/projects/' + id + (body ? '/commands' : '/snapshot'), {
      method: body ? 'POST' : 'GET', body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
      headers: { Origin: from, 'X-Kaiwu-Session': meta('kaiwu-session'), 'Content-Type': 'application/json' },
    });
    return { status: response.status, ...await response.json() };
  };
  const base = (await api()).data;
  assert.equal(base.project.identity.revision, 7);
  const candidate = structuredClone(base);
  candidate.project.layers[1].matrix[4] += 9;
  candidate.project.layers[1].matrix[5] -= 2;
  const change = { projectId: id, sceneChange: { base, candidate, boardId: 'main',
    operation: { type: 'move', ids: ['leaf'], dx: 9, dy: -2 } } };
  const plan = (await api(change)).data;
  assert.equal(plan.staged, false);
  const { payloadRef } = plan;
  const commit = { projectId: id, baseRev: 7, requestId: 'c7', action: 'COMMIT', payloadRef, approvalRef: 'review7' };
  const forbidden = await api(commit, preview);
  assert.equal(forbidden.status, 403);
  console.log('preview', JSON.stringify(forbidden));
  for (const body of [{ ...change, payloadRef }, commit]) {
    const refusal = await api(body);
    assert.equal(refusal.error.code, 'DENIED');
    console.log(body.action ?? 'stage', JSON.stringify(refusal));
  }
  const request = { jsonrpc: '2.0', id: 1, method: 'tools/call',
    params: { name: 'kaiwu_contract_patch', arguments: { command: commit } } };
  const result = JSON.parse(execFileSync(exe, ['mcp', '--standalone'],
    { env, input: JSON.stringify(request) + '\n', encoding: 'utf8', timeout: 20000 })).result;
  assert.equal(result.isError, true);
  const refusal = JSON.parse(result.content[0].text);
  assert.equal(refusal.error.code, 'DENIED');
  console.log('mcp self-approval', JSON.stringify(refusal));
  assert.deepEqual((await api()).data, base);
  assert.equal(hash(state), original);
  console.log('unchanged', original, 'revision', base.project.identity.revision);
} finally {
  proc.kill();
  await exited;
}
