import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { chromium, type Page } from 'playwright-core';
import { createRealWorkbenchBackend, startWorkbenchServers, type RunningWorkbench } from '../apps/workbench/server/index.js';
import {
  loadKaiwuPolicy, ScopedProofWitnessSchema, SESSION_HEADER_NAME,
  type ChangeInputEU, type EUContractGraph, type PolicyId,
} from '../packages/core-contracts/src/index.js';
import { createNodeRevisionStore } from '../packages/kernel/src/node-store.js';
import { createLiveKaiwuRuntimeDeps } from '../packages/mcp-server/src/live-runtime.js';
import { createKaiwuMcpServer } from '../packages/mcp-server/src/server.js';
import { createWitnessKernel } from '../packages/mcp-server/src/witness-runtime.js';
import { createVerifierRunner } from '../packages/verifier/src/index.js';
import type { GateEnvironment } from './v36-gate-entrypoints.js';
import { fixtureContract } from './v36-gate-fixtures.js';

export const veltrixId = 'flagship-veltrix-revenue';
const endpoint = `/api/v1/projects/${veltrixId}`;
const exportPath = '/api/v1/registry/export';

export function editFor(contract: EUContractGraph, fields: Partial<ChangeInputEU> = {}): ChangeInputEU {
  return {
    projectId: contract.projectId, expectedBaseRevision: contract.revision, writeSet: [], impactRefs: [],
    advisoryReferences: [], nodePatches: [], atomPatches: [], ...fields,
  };
}

function createBackend(environment: GateEnvironment, storeName: string, onObserve?: () => void) {
  const verifier = createVerifierRunner();
  return createRealWorkbenchBackend({
    dataDir: path.join(environment.scratch, storeName),
    trustRootDir: environment.trustRootDir,
    verifier: { ...verifier, runIsolated(input) {
      onObserve?.();
      return verifier.runIsolated({ ...input, executablePath: environment.chromePath, timeoutMs: 90_000 });
    } },
  });
}

async function post(running: RunningWorkbench, pathname: string, body: unknown) {
  const response = await fetch(running.controlUrl + pathname, {
    method: 'POST',
    headers: { origin: running.controlUrl, [SESSION_HEADER_NAME]: running.sessionToken, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, payload: await response.json() };
}

export async function checkVisualReview(environment: GateEnvironment) {
  assert.equal(loadKaiwuPolicy().policy.requireVisualSignoffForExport, true, 'The opt-in test policy was not loaded');
  let measurements = 0;
  const deps = createBackend(environment, 'visual-review-store', () => { measurements++; });
  const running = await startWorkbenchServers({ controlPort: 0, previewPort: 0, deps });
  try {
    const verify = async (policyId: PolicyId) => {
      const { status, payload } = await post(running, endpoint + '/verify', { forceRebuild: true, policyId });
      assert.equal(status, 200, JSON.stringify(payload.error));
      assert.equal(payload.data.witnessVerifiedOffline, true);
      return ScopedProofWitnessSchema.parse(payload.data.witness);
    };
    const review = async (baseRevision: string, decision: 'REJECTED' | 'SIGNED_OFF', notes: string) => {
      const { status, payload } = await post(running, endpoint + '/visual-review', {
        expectedRevision: baseRevision, status: decision, reviewer: 'Wave 34 QA', notes,
      });
      assert.equal(status, 200, JSON.stringify(payload.error));
      const witness = ScopedProofWitnessSchema.parse(payload.data.witness);
      assert.equal(witness.adjudicationTier, 'tier0_readjudicate');
      assert.equal(witness.visual, decision);
      assert.equal(witness.visualReview?.reviewer, 'Wave 34 QA');
      assert.equal(witness.visualReview.notes, notes);
      assert.equal(witness.visualReview.artifactHash, witness.artifactHash);
      assert.equal(witness.visualReview.visualContractHash, witness.visualContractHash);
      assert.equal(payload.data.witnessVerifiedOffline, true);
      assert.deepEqual(payload.data.permissions, witness.permissions);
      return witness;
    };
    const tryExport = (target: 'react-source' | 'single-file-html') => post(running, exportPath, { projectId: veltrixId, target });
    const pending = await verify('standard_v36');
    assert.equal(pending.engineering, 'PASS');
    assert.equal(pending.visual, 'PENDING');
    assert.equal(pending.permissions.productionExport, false);
    assert.equal((await tryExport('single-file-html')).status, 403);
    const stale = await post(running, endpoint + '/visual-review', {
      expectedRevision: 'expired-visual-review', status: 'SIGNED_OFF', reviewer: 'Wave 34 QA',
    });
    assert.equal(stale.status, 409);
    const rejected = await review(pending.snapshotRevision, 'REJECTED', 'Refine the composition');
    assert.equal(rejected.engineering, 'PASS');
    assert.equal(rejected.permissions.productionExport, false);
    assert.equal((await tryExport('react-source')).status, 403);
    const signed = await review(rejected.snapshotRevision, 'SIGNED_OFF', 'Composition reviewed');
    assert.equal(signed.engineering, 'PASS');
    assert.equal(signed.permissions.productionExport, true);
    assert.equal(signed.artifactHash, pending.artifactHash);
    assert.equal(signed.observationHash, pending.observationHash);
    assert.equal(measurements, 1, 'Visual review performed another browser run');
    for (const target of ['single-file-html', 'react-source'] as const) {
      const exported = await tryExport(target);
      assert.equal(exported.status, 200, JSON.stringify(exported.payload.error));
      assert.equal(exported.payload.data.target, target);
      if (target === 'single-file-html') assert.equal(exported.payload.data.artifactHash, signed.artifactHash);
    }
    const persisted = await createBackend(environment, 'visual-review-store').getProject(veltrixId);
    assert.equal(persisted?.latestWitness?.witnessId, signed.witnessId);
    assert.equal(persisted?.latestWitness?.permissions?.productionExport, true);

    const failed = await verify('flagship_strict_v36');
    assert.equal(failed.engineering, 'FAIL');
    assert.equal(failed.ruleResults.find(({ ruleId }) => ruleId === 'V-01')?.verdict, 'FAIL');
    const humanApproved = await review(failed.snapshotRevision, 'SIGNED_OFF', 'Visual approval under separate test policy');
    assert.equal(humanApproved.engineering, 'FAIL');
    assert.equal(humanApproved.permissions.productionExport, false);
    assert.equal((await tryExport('single-file-html')).status, 403);
    assert.equal(measurements, 2);
    return 'Opt-in policy blocked pending and rejected proofs, signed both exports, and an approval left ENG FAIL intact';
  } finally {
    await running.close();
  }
}

export async function checkLockedRollback(environment: GateEnvironment) {
  const deps = createBackend(environment, 'locked-rollback-store');
  const before = await deps.verifyProject(veltrixId, { forceRebuild: true });
  assert.equal(before.witness.engineering, 'PASS');
  const detail = await deps.getProject(veltrixId);
  assert.ok(detail?.contract);
  const locked = detail.contract.nodes.filter(({ mutable }) => mutable === 'LOCKED').map(({ id }) => id);
  assert.ok(locked.includes('eu_L2_vx_hero_mrr') && locked.includes('eu_L2_vx_pipeline'));
  const sibling = 'eu_L2_vx_kpi_primary';
  assert.equal(detail.contract.nodes.find(({ id }) => id === sibling)?.mutable, 'OPEN');
  const running = await startWorkbenchServers({ controlPort: 0, previewPort: 0, deps });
  try {
    const preview = `${running.previewOrigin}/preview/${veltrixId}`;
    const baselineHash = (await fetch(preview, { method: 'HEAD' })).headers.get('x-kaiwu-artifact-hash');
    assert.ok(baselineHash);
    const response = await post(running, endpoint + '/patch', editFor(detail.contract, {
      writeSet: [sibling],
      stylePatches: [{ targetEuId: sibling, css: ':scope { min-block-size: 1500px; }' }],
    }));
    assert.equal(response.status, 422, JSON.stringify(response.payload.error));
    assert.equal(response.payload.error.code, 'LOCKED_GEOMETRY_DRIFT');
    assert.ok(response.payload.error.details.drifts.some(({ code, euId, deltaPx }: {
      code: string; euId: string; deltaPx?: number;
    }) => code === 'LOCKED_RECT_DRIFT' && locked.includes(euId) && (deltaPx ?? 0) > 0.5));
    const unchanged = await createBackend(environment, 'locked-rollback-store').getProject(veltrixId);
    assert.deepEqual(unchanged?.contract, detail.contract);
    assert.equal(unchanged?.latestWitness?.witnessId, before.witness.witnessId);
    assert.equal((await fetch(preview, { method: 'HEAD' })).headers.get('x-kaiwu-artifact-hash'), baselineHash);
    return 'OPEN sibling resize moved a LOCKED card by >0.5px and left the contract, preview and witness at the accepted revision';
  } finally {
    await running.close();
  }
}

export async function checkAssertionTampering(environment: GateEnvironment) {
  const project = fixtureContract('wave34-tamper');
  const node = project.nodes[1]!;
  const edge = project.edges[0]!;
  node.assertions.push({ ruleId: 'GN-01', params: { maxDegree: 7 } });
  node.fsm = { initial: 'idle', states: ['idle', 'updated'], transitions: [
    { on: 'click', target: 'updated', targetEuId: edge.targetEuId, causalEdge: 'TRIGGERS_STATE' },
  ] };
  const changes = [
    editFor(project, { writeSet: [node.id], nodePatches: [{ op: 'update', nodeId: node.id, partial: { assertions: [] } }] }),
    editFor(project, { writeSet: [node.id], nodePatches: [{ op: 'update', nodeId: node.id,
      partial: { assertions: [{ ruleId: 'GN-01', params: { maxDegree: 99 } }] } }] }),
    editFor(project, { writeSet: [node.id], nodePatches: [{ op: 'update', nodeId: node.id,
      partial: { fsm: { ...node.fsm, transitions: [] } } }] }),
    editFor(project, { writeSet: [edge.edgeId], edgePatches: [{ op: 'remove', edgeId: edge.edgeId }] }),
    editFor(project, { writeSet: [edge.edgeId], edgePatches: [{ op: 'update', edgeId: edge.edgeId,
      edge: { ...edge, replayPlan: { steps: [{ action: 'click' }] } } }] }),
  ];
  const kernel = createWitnessKernel();
  const dataDir = path.join(environment.scratch, 'tamper-mcp-store');
  const store = createNodeRevisionStore(dataDir);
  await store.saveContractAtomic(project, null);
  const server = createKaiwuMcpServer(createLiveKaiwuRuntimeDeps({ dataDir, trustRootDir: environment.trustRootDir }));
  const client = new Client({ name: 'wave34-assertion-tampering', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    for (const change of changes) {
      const local = kernel.patch({ baseContract: project, change });
      assert.ok(!local.ok);
      assert.equal(local.code, 'ASSERTION_TAMPER_FORBIDDEN');
      const remote = await client.callTool({
        name: 'kaiwu_contract_patch', arguments: { ...change, actorRole: 'gate_admin' },
      });
      assert.equal(remote.isError, true);
      assert.match(JSON.stringify(remote.content), /ASSERTION_TAMPER_FORBIDDEN/);
    }
    assert.deepEqual((await store.getLatest(project.projectId))?.contract, project);
    return 'Five assertion, state-machine and replay changes rejected with the same code in kernel and through MCP';
  } finally {
    await client.close();
    await server.close();
  }
}

function responseFor(page: Page, pathname: string, target?: string) {
  return page.waitForResponse((response) => new URL(response.url()).pathname === pathname &&
    response.request().method() === 'POST' && (!target || response.request().postDataJSON()?.target === target), { timeout: 120_000 });
}

export async function checkDualWorkbenchUi(environment: GateEnvironment) {
  const staticUiDir = path.join(environment.repoRoot, 'apps', 'workbench', 'dist');
  assert.ok((await readFile(path.join(staticUiDir, 'index.html'), 'utf8')).includes('type="module"'), 'Build the Workbench UI first');
  const running = await startWorkbenchServers({
    controlPort: 0, previewPort: 0, staticUiDir, deps: createBackend(environment, 'dual-ui-store'),
  });
  try {
    const browser = await chromium.launch({ executablePath: environment.chromePath, headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
      const errors: string[] = [];
      page.on('console', (entry) => { if (entry.type() === 'error') errors.push(entry.text()); });
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(running.controlUrl);
      const projects = page.getByRole('combobox', { name: '切换项目契约' });
      await projects.locator(`option[value="${veltrixId}"]`).waitFor({ state: 'attached' });
      await projects.selectOption(veltrixId);
      await page.locator(`iframe[src*="/preview/${veltrixId}"]`).contentFrame()
        .locator('[data-eu-id="eu_L2_vx_hero_mrr"]').waitFor({ state: 'visible' });
      await page.getByRole('tab', { name: /假设与源码/ }).click();
      assert.equal(await page.getByTestId('kw-legacy-react-notice').count(), 0);
      assert.ok(await page.getByRole('button', { name: /生成 react-source/ }).isDisabled());
      const [verified] = await Promise.all([
        responseFor(page, endpoint + '/verify'), page.getByRole('button', { name: '实机证伪', exact: true }).click(),
      ]);
      const verification = await verified.json();
      assert.equal(verified.status(), 200, JSON.stringify(verification.error));
      assert.equal(verification.data.witness.engineering, 'PASS');
      const panel = page.getByTestId('kw-visual-signoff-panel');
      await panel.getByText('VIS: PENDING', { exact: true }).waitFor();
      for (const ruleId of ['V-01', 'V-02', 'V-03']) {
        assert.match(await panel.getByRole('listitem').filter({ hasText: ruleId }).innerText(), /PASS/);
      }
      await panel.getByLabel('审核人').fill('Workbench QA');
      await panel.getByLabel('审核备注').fill('UI submission and export verification');
      const [rejected] = await Promise.all([
        responseFor(page, endpoint + '/visual-review'), panel.getByTestId('kw-visual-signoff-reject').click(),
      ]);
      assert.equal(rejected.status(), 200);
      await page.getByTestId('kw-visual-badge').getByText('VIS: REJECTED', { exact: true }).waitFor();
      await page.getByTestId('kw-perm-export').getByText('BLOCKED', { exact: true }).waitFor();
      const [review] = await Promise.all([
        responseFor(page, endpoint + '/visual-review'), panel.getByTestId('kw-visual-signoff-approve').click(),
      ]);
      const reviewed = await review.json();
      assert.equal(review.status(), 200, JSON.stringify(reviewed.error));
      assert.equal(reviewed.data.witness.engineering, 'PASS');
      assert.equal(reviewed.data.permissions.productionExport, true);
      await page.getByTestId('kw-visual-badge').getByText('VIS: SIGNED_OFF', { exact: true }).waitFor();
      await page.getByTestId('kw-perm-export').getByText('ALLOWED', { exact: true }).waitFor();
      await panel.locator('p').getByText('UI submission and export verification', { exact: true }).waitFor();
      await page.getByRole('tab', { name: /假设与源码/ }).click();
      for (const [target, label] of [['react-source', 'React 19 源码'], ['single-file-html', '单文件 HTML']] as const) {
        await page.getByRole('button', { name: label, exact: true }).click();
        const [exported] = await Promise.all([
          responseFor(page, exportPath, target), page.getByRole('button', { name: `生成 ${target}`, exact: true }).click(),
        ]);
        const payload = await exported.json();
        assert.equal(exported.status(), 200, JSON.stringify(payload.error));
        assert.equal(payload.data.target, target);
        const files = payload.data.files as Array<{ path: string; content: string }>;
        if (target === 'react-source') {
          assert.ok(files.some(({ path }) => path === 'vite.config.ts') && files.some(({ path }) => path === 'src/App.tsx'));
        } else {
          assert.equal(files.length, 1);
          assert.equal(payload.data.artifactHash, reviewed.data.witness.artifactHash);
          assert.match(files[0]!.content, /data:font\/woff2/);
        }
        const [download] = await Promise.all([
          page.waitForEvent('download'), page.getByRole('button', { name: '下载文件' }).click(),
        ]);
        assert.ok(files.some((file) => path.basename(file.path) === download.suggestedFilename()));
        assert.equal(await download.failure(), null);
      }
      assert.deepEqual(errors, []);
      return 'Dynamic ports, live preview, Tier 2 verification, visible signed status and permission, and both UI downloads';
    } finally {
      await browser.close();
    }
  } finally {
    await running.close();
  }
}
