import assert from 'node:assert/strict';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { chromium, type Page } from 'playwright-core';
import { createRealWorkbenchBackend, startWorkbenchServers, type RunningWorkbench } from '../apps/workbench/server/index.js';
import { SESSION_HEADER_NAME, ScopedProofWitnessSchema, type PolicyId } from '../packages/core-contracts/src/index.js';
import { createNodeRevisionStore } from '../packages/kernel/src/node-store.js';
import { AssumptionsManageResultSchema, RegistrySearchResultSchema } from '../packages/mcp-server/src/runtime.js';
import { fixtureContract, writeFixtureTemplate } from './v36-gate-fixtures.js';

export interface GateEnvironment {
  repoRoot: string;
  scratch: string;
  chromePath: string;
  trustRootDir: string;
}

export async function checkHttpIsolation(running: RunningWorkbench) {
  const controlPort = Number(new URL(running.controlUrl).port);
  const previewPort = Number(new URL(running.previewOrigin).port);
  assert.ok(controlPort > 0 && previewPort > 0 && controlPort !== previewPort);
  assert.ok(![4350, 4351, 4360, 4361].some((port) => port === controlPort || port === previewPort));
  const health = await fetch(`${running.controlUrl}/api/v1/health`);
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('access-control-allow-origin'), null);
  const { data } = await health.json();
  assert.deepEqual(data.policyIds, ['standard_v36', 'flagship_strict_v36']);
  assert.equal(data.registeredRules, 20);
  assert.ok(data.activeDomains.includes('visual'));
  assert.ok(data.trustRootKeyId);
  assert.equal(data.controlPort, controlPort);
  assert.equal(data.previewOrigin, running.previewOrigin);

  const projects = await fetch(`${running.controlUrl}/api/v1/projects`);
  assert.equal(projects.status, 401);
  const wrongOrigin = await fetch(`${running.controlUrl}/api/v1/projects/v34-defined-aurora/verify`, {
    method: 'POST',
    headers: { [SESSION_HEADER_NAME]: running.sessionToken, origin: 'http://untrusted.invalid', 'content-type': 'application/json' },
    body: '{}',
  });
  assert.equal(wrongOrigin.status, 403);
  assert.equal(wrongOrigin.headers.get('access-control-allow-origin'), null);
  assert.equal((await fetch(`${running.previewOrigin}/api/v1/projects`)).status, 404);
  const preview = await fetch(`${running.previewOrigin}/preview/v34-defined-aurora`);
  assert.equal(preview.status, 200);
  assert.ok(preview.headers.get('x-kaiwu-artifact-hash'));
  const csp = (preview.headers.get('content-security-policy') ?? '').split(';').map((part) => part.trim());
  assert.ok(csp.includes("connect-src 'none'"));
  assert.ok(csp.includes(`frame-ancestors ${running.controlUrl}`));
  return `control=${controlPort}, preview=${previewPort}, session=401, origin=403, preview API=404, CSP verified`;
}

function trackConsoleErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

export async function checkWorkbenchUi(environment: GateEnvironment, production: RunningWorkbench) {
  const project = fixtureContract('wave12-ui-approval', { openAssumptions: 1 });
  const templatesRoot = path.join(environment.scratch, 'ui-approval-templates');
  await writeFixtureTemplate(templatesRoot, project);
  const approval = await startWorkbenchServers({
    controlPort: 0, previewPort: 0,
    deps: createRealWorkbenchBackend({
      templatesRoot, trustRootDir: environment.trustRootDir,
      dataDir: path.join(environment.scratch, 'ui-approval-store'),
    }),
  });
  try {
    const browser = await chromium.launch({ executablePath: environment.chromePath, headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const errors = trackConsoleErrors(page);
      await page.goto(production.controlUrl);
      const projects = page.getByRole('combobox', { name: '切换项目契约' });
      await projects.locator('option[value="v34-defined-aurora"]').waitFor({ state: 'attached' });
      assert.equal(await projects.inputValue(), 'v34-defined-aurora');
      const groups = await projects.locator('optgroup').evaluateAll((elements) => elements.map((group) => ({
        label: (group as HTMLOptGroupElement).label,
        ids: Array.from(group.querySelectorAll('option'), (option) => option.value),
      })));
      const displayed = groups.flatMap((group) => group.ids);
      assert.equal(displayed.length, 32);
      assert.equal(new Set(displayed).size, 32);
      assert.equal(groups[0]?.label, '首席旗舰');
      assert.equal(displayed[0], 'v34-defined-aurora');
      assert.ok(groups.length > 1 && groups.every((group) => group.label && group.ids.length));
      const sandbox = await page.locator('iframe').first().getAttribute('sandbox');
      assert.ok(sandbox && !sandbox.split(/\s+/).includes('allow-same-origin'));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
      await page.getByTestId('kw-policy-select').first().waitFor({ state: 'visible' });
      await page.getByRole('tab', { name: '实机门禁' }).click();
      for (const id of ['kw-engineering-badge', 'kw-visual-badge', 'kw-perm-preview', 'kw-perm-staging', 'kw-perm-export']) {
        await page.getByTestId(id).filter({ visible: true }).first().waitFor({ state: 'visible' });
      }

      await page.goto(approval.controlUrl);
      await projects.locator(`option[value="${project.projectId}"]`).waitFor({ state: 'attached' });
      assert.equal(await projects.inputValue(), project.projectId);
      const tree = page.getByRole('tree', { name: 'EU 语义投影树' });
      const root = tree.getByRole('treeitem', { name: /fixture-root/ });
      const board = tree.getByRole('treeitem', { name: /fixture-board/ });
      const child = tree.getByRole('treeitem', { name: /fixture-result/ });
      await root.focus();
      await page.keyboard.press('ArrowDown');
      assert.equal(await board.evaluate((row) => row === document.activeElement), true);
      await page.keyboard.press('ArrowLeft');
      assert.equal(await board.getAttribute('aria-expanded'), 'false');
      assert.equal(await child.count(), 0, 'Collapsed descendants must be hidden from the tree');
      assert.equal(await tree.locator('[data-level-mismatch="true"]').count(), 0);
      await page.keyboard.press('ArrowRight');
      await child.waitFor({ state: 'visible' });
      assert.equal(await child.getAttribute('aria-level'), '3');
      const [verified] = await Promise.all([
        page.waitForResponse((res) => res.url().endsWith(`/projects/${project.projectId}/verify`) && res.request().method() === 'POST', { timeout: 90_000 }),
        page.getByRole('button', { name: '实机证伪', exact: true }).click(),
      ]);
      assert.equal(verified.status(), 200);
      const before = (await verified.json()).data;
      assert.equal(before.witness.admission, 'PROVISIONAL');
      assert.equal(before.witnessVerifiedOffline, true);
      await page.getByRole('tab', { name: '实机门禁' }).click();
      await page.getByTestId('kw-witness-signature-badge').filter({ visible: true }).first().waitFor({ state: 'visible' });
      await page.getByRole('tab', { name: /假设/ }).click();
      const [managed] = await Promise.all([
        page.waitForResponse((res) => res.url().endsWith(`/projects/${project.projectId}/assumptions`) && res.request().method() === 'POST'),
        page.getByRole('button', { name: '全签', exact: true }).click(),
      ]);
      assert.equal(managed.status(), 200);
      const after = (await managed.json()).data;
      assert.equal(after.witness?.adjudicationTier, 'tier0_readjudicate');
      assert.equal(after.witnessVerifiedOffline, true);
      assert.equal(after.permissions.productionExport, true);
      await page.getByText(/Tier 0.*重新裁决|Tier 0.*重裁/).filter({ visible: true }).first().waitFor({ state: 'visible' });
      assert.deepEqual(errors, []);
      return '1440×900, grouped 32-template UI, sandbox, visible verdict controls, actual verification and approval, zero console errors';
    } finally {
      await browser.close();
    }
  } finally {
    await approval.close();
  }
}

export async function checkFlagships(environment: GateEnvironment) {
  const workbench = createRealWorkbenchBackend({
    dataDir: path.join(environment.scratch, 'flagship-store'), trustRootDir: environment.trustRootDir,
  });
  const projects: Array<[string, PolicyId, number]> = [
    ['v34-defined-aurora', 'flagship_strict_v36', 18],
    ['flagship-veltrix-revenue', 'standard_v36', 12],
  ];
  const browser = await chromium.launch({ executablePath: environment.chromePath, headless: true });
  try {
    for (const [projectId, policyId, rules] of projects) {
      const { witness, witnessVerifiedOffline } = await workbench.verifyProject(projectId, { forceRebuild: true, policyId });
      assert.equal(witnessVerifiedOffline, true);
      assert.equal(witness.policyId, policyId);
      const incomplete = witness.ruleResults.filter((rule) => ['FAIL', 'UNKNOWN'].includes(rule.verdict));
      assert.deepEqual(incomplete, [], `${projectId} has incomplete rules`);
      assert.equal(witness.summary.totalActive - witness.summary.notApplicable, rules);
      assert.equal(witness.summary.passed, rules);
      assert.equal(witness.permissions.productionExport, true);
      const exported = await workbench.exportArtifact({ projectId, target: 'single-file-html' });
      assert.equal(exported.files.length, 1);
      const html = exported.files[0]?.content ?? '';
      assert.match(html, /<html\b/i);
      assert.doesNotMatch(html, /(?:src|href)\s*=\s*["']\s*(?:https?:)?\/\//i);
      const filename = path.join(environment.scratch, `${projectId}.html`);
      await writeFile(filename, html);
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      try {
        const errors = trackConsoleErrors(page);
        const external: string[] = [];
        await page.route(/^https?:\/\//i, async (route) => {
          external.push(route.request().url());
          await route.abort();
        });
        await page.goto(pathToFileURL(filename).href, { waitUntil: 'networkidle' });
        await page.locator('[data-eu-id]').first().waitFor({ state: 'attached' });
        assert.deepEqual(external, []);
        assert.deepEqual(errors, []);
      } finally {
        await page.close();
      }
    }
    return 'Aurora 18/18, Veltrix 12/12, both signed and rendered from offline HTML with zero external requests and console errors';
  } finally {
    await browser.close();
  }
}

export async function checkStdio(environment: GateEnvironment) {
  const cwd = path.join(environment.scratch, 'mcp');
  const temp = path.join(cwd, 'temp');
  await mkdir(temp, { recursive: true });
  const data = path.join(cwd, '.kaiwu-data', 'mcp-store');
  const store = createNodeRevisionStore(data);
  const project = fixtureContract('wave12-mcp-project', { openAssumptions: 2, noEdges: true });
  await store.saveContractAtomic(project, null);
  const client = new Client({ name: 'kaiwu-wave12-gate', version: '3.6.0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(environment.repoRoot, 'packages', 'mcp-server', 'src', 'cli.ts'), 'mcp'],
    cwd,
    env: {
      TEMP: temp, TMP: temp, TMPDIR: temp,
      TSX_DISABLE_CACHE: '1',
      KAIWU_TRUST_ROOT_DIR: environment.trustRootDir,
      PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: environment.chromePath,
    },
    stderr: 'inherit',
  });
  try {
    await client.connect(transport);
    const registry = await client.callTool({ name: 'kaiwu_registry_search', arguments: {} });
    assert.ok(!registry.isError, JSON.stringify(registry.content));
    assert.ok(RegistrySearchResultSchema.parse(registry.structuredContent).components.length > 0);
    const managed = await client.callTool({ name: 'kaiwu_assumptions_manage', arguments: {
      projectId: project.projectId, expectedRevision: project.revision,
      action: 'confirm', assumptionId: project.assumptions[0]?.assumptionId,
    } });
    assert.ok(!managed.isError, JSON.stringify(managed.content));
    const managedSnapshot = AssumptionsManageResultSchema.parse(managed.structuredContent);
    assert.equal(managedSnapshot.admission, 'BLOCKED');
    assert.equal(managedSnapshot.witness, null);
    const current = await store.getLatest(project.projectId);
    assert.equal(current?.contract.assumptions.filter((record) => record.status === 'open').length, 1);

    const verified = await client.callTool({ name: 'kaiwu_verify_run', arguments: {
      projectId: project.projectId, forceRebuild: true, policyId: 'standard_v36',
    } }, undefined, { timeout: 90_000 });
    assert.ok(!verified.isError, JSON.stringify(verified.content));
    const witness = ScopedProofWitnessSchema.parse(verified.structuredContent);
    assert.equal(witness.snapshotRevision, current?.contract.revision);
    assert.ok(witness.collectorAttestation && witness.witnessAttestation);
    assert.ok(witness.observationHash);
    const observation = await store.readObservationByHash(project.projectId, witness.observationHash);
    assert.ok(observation?.executedProbes.includes('static-ast'));
    assert.equal((await store.getLatest(project.projectId))?.witness?.witnessId, witness.witnessId);
    const leaked = (await readdir(temp)).filter((name) => !name.startsWith('tsx-'));
    assert.deepEqual(leaked, [], 'MCP artifact or verifier scratch directory leaked');
    return 'Live stdio registry, stored project verification and assumptions. No witness yields BLOCKED and scratch is empty';
  } finally {
    await client.close();
  }
}
