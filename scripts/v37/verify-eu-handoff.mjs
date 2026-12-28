// node scripts/v37/verify-eu-handoff.mjs [--shots-dir <directory>] [--lamp-dir <showcase/data/Lamp>]
// Requires the built workbench and native engine. Override KAIWU_BIN or KAIWU_CHROME_PATH if needed.
// Verify registration, preview and editing with a temporary data and trust root.
// No human sign-off, production credentials or external services.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { access, copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('../../', import.meta.url));
const bin = path.resolve(process.env.KAIWU_BIN || path.join(root, 'cpp/bin/kaiwu.exe'));
const { values } = parseArgs({ options: { 'shots-dir': { type: 'string' }, 'lamp-dir': { type: 'string' } } });
const shots = values['shots-dir'] && path.resolve(values['shots-dir']);
const fixtures = ['incoming-inspection', 'ai-eval-console', 'supply-chain-ops'];
const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));

async function register(env, scratch) {
  const client = new Client({ name: 'kaiwu-eu-handoff', version: '1.0.0' });
  const transport = new StdioClientTransport({
    command: bin, args: ['mcp', '--standalone'], env, cwd: root, stderr: 'inherit',
  });
  async function call(name, args) {
    const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 250_000 });
    const text = result.content?.find((part) => part.type === 'text')?.text;
    if (result.isError) throw Error(name + ' failed: ' + (text || 'missing MCP error').slice(0, 600));
    return result.structuredContent ?? JSON.parse(text);
  }
  try {
    await client.connect(transport);
    const catalog = await call('kaiwu_eu_archetypes_list', {
      mediaFamily: 'APP_WORKBENCH', includeSkinCatalog: true, includeLimits: true,
    });
    assert.equal(catalog.archetypes.length, 16);
    assert.equal(catalog.skins.length, 3);
    assert.equal(catalog.limits.maxTableColumns, 6);
    const entries = [];
    for (const id of fixtures) {
      const folder = id === 'incoming-inspection' ? 'skills/kaiwu-workbench/assets' : 'tests/fixtures/eu3-assemblies';
      const assemblyPath = path.join(root, folder, id + '.eu3.json');
      const doc = await readJson(assemblyPath);
      const check = await call('kaiwu_eu_assembly_verify', { assemblyPath });
      assert.equal(check.ok, true, id + ': ' + JSON.stringify(check.issues));
      assert.equal(check.assemblyId, id);
      assert.equal(check.designReview.status, id === 'incoming-inspection' ? 'no-findings' : 'review');
      // Exercise an actual update of the same source revision. The bridge must
      // handshake using the stored revision, even when doc.revision is reused.
      const previous = id === 'incoming-inspection'
        ? await call('kaiwu_eu_assembly_compile', {
            document: { ...doc, title: doc.title + '（测试草稿）' },
            target: 'single-file-html', registerInWorkbench: true, runVerify: false,
          })
        : undefined;
      const compiled = await call('kaiwu_eu_assembly_compile', {
        assemblyPath, target: 'dual', registerInWorkbench: true, runVerify: false,
        ...(previous ? { expectedBaseRevision: previous.revision,
          expectedContentDigest: previous.workbenchRegistration.contentDigest } : {}),
        outDir: path.join(scratch, 'outputs', id),
      });
      if (previous) assert.notEqual(compiled.revision, previous.revision);
      assert.ok(compiled.ok && compiled.reactSource?.fileCount && compiled.singleFileHtml?.bytes);
      assert.deepEqual(compiled.designReview, check.designReview);
      const receipt = compiled.workbenchRegistration;
      assert.equal(receipt?.projectId, id, 'Missing or incorrect MCP registration for ' + id);
      assert.equal(receipt.revision, compiled.revision);
      assert.equal(receipt.workbenchPath, '/?projectId=' + encodeURIComponent(id),
        'MCP must return an unambiguous workbenchPath for ' + id);
      assert.equal(receipt.checkedWorkbenchPath,
        receipt.workbenchPath + '&contentDigest=' + encodeURIComponent(receipt.contentDigest));
      const inspected = await call('kaiwu_project_inspect', { projectId: id });
      assert.equal(inspected.checkedWorkbenchPath, receipt.checkedWorkbenchPath);
      assert.equal(inspected.format, 'eu3-assembly');
      assert.equal(inspected.title, doc.title);
      assert.equal(inspected.revision, receipt.revision);
      assert.equal(inspected.contentDigest, receipt.contentDigest);
      assert.equal(inspected.assemblyFilePath, receipt.assemblyFilePath);
      assert.equal(inspected.capabilities.supportsScopedCssPatch, false);
      const stored = await readJson(path.join(env.KAIWU_DATA_DIR, 'eu-assemblies', id + '.eu3.json'));
      assert.equal(stored.assemblyId, id);
      assert.deepEqual(stored.units, doc.units);
      entries.push({ id, doc, revision: receipt.revision, workbenchPath: receipt.workbenchPath,
        testSource: path.join(env.KAIWU_DATA_DIR, 'eu-assemblies', id + '.eu3.json'),
        checkedWorkbenchPath: receipt.checkedWorkbenchPath, previousPath: previous?.workbenchRegistration.checkedWorkbenchPath });
      console.log('[MCP]', id, receipt.revision, receipt.checkedWorkbenchPath);
    }
    return entries;
  } finally {
    await client.close();
  }
}

function origins(child) {
  return new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(Error('Native workbench did not announce both origins')), 25_000);
    child.once('error', (error) => { clearTimeout(timer); reject(error); });
    child.once('exit', (code) => { clearTimeout(timer); reject(Error('Workbench exited: ' + code)); });
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      output += chunk;
      const control = output.match(/Control Server: (http:\/\/127\.0\.0\.1:\d+)\s/)?.[1];
      const preview = output.match(/Preview Origin: (http:\/\/127\.0\.0\.1:\d+)\s/)?.[1];
      if (control && preview) {
        clearTimeout(timer);
        child.stdout.removeAllListeners('data');
        child.stdout.resume();
        resolve({ control, preview });
      }
    });
  });
}

async function verifyNativeIndex(page, entries, control) {
  const [list, detail] = await Promise.all([
    page.waitForResponse(control + '/api/v1/projects'),
    page.waitForResponse(control + '/api/v1/projects/*'),
    page.goto(control + entries[0].checkedWorkbenchPath),
  ]);
  assert.equal(list.status(), 200);
  const { data } = await list.json();
  for (const { id, revision } of entries) {
    const matches = data.projects.filter((entry) => entry.projectId === id);
    assert.equal(matches.length, 1, id + ': expected one registered project in native workbench');
    assert.equal(matches[0].format, 'eu3-assembly', id + ': native workbench returned a legacy project');
    assert.equal(matches[0].revision, revision);
    assert.equal(matches[0].group, 'AI 装配工程');
  }
  assert.equal(detail.status(), 200);
  const { data: project } = await detail.json();
  const [first] = entries;
  assert.equal(project.contract.projectId, first.id, 'Wrong project selected from workbenchPath');
  assert.equal(project.contract.revision, first.revision);
  assert.equal(project.format, 'eu3-assembly');
  assert.equal(project.assemblyDocument?.assemblyId, first.id, 'Native API omitted the assembly document');
  assert.equal(project.eu3Report?.ok, true);
  assert.equal(project.eu3Projection?.units.length, first.doc.units.length);
  console.log('[native]', entries.length, 'registrations and matching assembly detail');
}

async function verifyPreview(page, entry, previewOrigin) {
  const { id, doc, revision } = entry;
  const chooser = page.getByRole('combobox', { name: '切换项目契约' });
  await page.locator('.kw-topbar-project-select:enabled').waitFor();
  assert.equal(await chooser.inputValue(), id, 'Project selection disagrees with ' + entry.workbenchPath);
  assert.equal(new URL(page.url()).searchParams.get('projectId'), id);
  await page.getByTestId('kw-eu3-joint-verdict').waitFor();
  const iframe = page.locator('.kw-pane-stage iframe[src]');
  await iframe.waitFor();
  const url = new URL(await iframe.getAttribute('src'), page.url());
  assert.equal(url.origin, previewOrigin);
  assert.equal(url.pathname, '/preview/' + id);
  assert.equal(url.searchParams.get('rev'), revision);
  assert.doesNotMatch(await iframe.getAttribute('sandbox'), /allow-same-origin/);
  const frame = iframe.contentFrame();
  await frame.locator(`.kwb-assembly-stage[data-assembly-id="${id}"][data-assembly-verdict="verified"]`).waitFor();
  for (const unit of doc.units.filter((item) =>
    ['eu.work.app', 'eu.subject.board', 'eu.subject.table'].includes(item.archetypeId))) {
    await frame.locator(`[data-eu-id="${unit.eid}"]`).waitFor();
  }
  await page.locator('.kw-stage-telemetry').getByRole('status').filter({ hasText: '已连接' }).waitFor();
  return frame;
}

async function verifyTable(frame, doc) {
  const { rows } = doc.support.table;
  const locked = rows.find((row) => row.locked);
  const input = frame.locator('.kwb-filter-search-input');
  const records = frame.locator('.kwb-tr');
  assert.equal(await records.count(), rows.length);
  await input.fill(locked.batchNo);
  await records.nth(1).waitFor({ state: 'detached' });
  // The workbench scales its sandbox iframe. Use keyboard activation inside the preview
  // so interaction checks do not depend on frame-to-screen pointer rounding.
  await records.filter({ hasText: locked.batchNo }).press('Enter');
  const drawer = frame.locator('.kwb-drawer--open');
  await drawer.locator('.kwb-lock-banner, .kwb-lock-action-note').first().waitFor();
  assert.ok((await drawer.innerText()).includes(locked.lockRationale.split('，')[0]),
    'Missing business reason for the locked batch');
  assert.equal(await drawer.locator('.kwb-drawer-footer button:disabled').count(),
    doc.support.detail.statusActions.length);
  await drawer.getByRole('button', { name: '关闭详情抽屉' }).press('Enter');
  await input.fill('');
  await records.nth(rows.length - 1).waitFor();
  console.log('[preview] filter, locked record, restore');
}

async function capture(page, name) {
  if (shots) await page.screenshot({ path: path.join(shots, name + '.png') });
}

async function verifyDiagnostics(page, origin, skin, touch = false) {
  const bar = page.locator('.kw-stage-telemetry');
  const trigger = bar.getByRole('button', { name: '预览诊断' });
  const panel = bar.getByRole('region', { name: '预览诊断' });
  const selection = bar.locator('.kw-stage-selection');
  const label = await selection.innerText();
  assert.ok(label.trim());
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  assert.doesNotMatch(await bar.innerText(), /http:|MessageChannel|WebGL:|Scroll:|Skin:/);
  assert.match(await bar.innerText(), /\d+×\d+ · \d+%/);
  assert.ok(await bar.evaluate((el) => el.scrollWidth <= el.clientWidth && el.offsetHeight <= 40));
  const frame = page.locator('.kw-pane-stage iframe[src]');
  const before = await frame.boundingBox();
  if (touch) await trigger.tap();
  else await trigger.press('Enter');
  await panel.waitFor();
  assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
  const content = await panel.innerText();
  assert.ok(content.includes(origin) && content.includes(label));
  assert.match(content, /MessageChannel 已握手/);
  assert.match(content, /WebGL:\d+ · Scroll:\d+%/);
  assert.equal(await panel.getByTestId('kw-stage-skin-badge').innerText(), 'Skin:' + skin);
  assert.ok(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth &&
    el.getBoundingClientRect().left >= 0 && el.getBoundingClientRect().right <= innerWidth));
  assert.deepEqual(await frame.boundingBox(), before, 'Diagnostics should not move the preview');
  await capture(page, page.viewportSize().width + '-diagnostics');
  if (touch) await trigger.tap();
  else await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });
  if (!touch) assert.ok(await trigger.evaluate((el) => el === document.activeElement));
}

async function verifyHandshakeRecovery(page, entry, control, preview) {
  // Simulate a sandbox document that loads without participating in the handshake.
  await page.clock.install();
  await page.route(preview + '/preview/' + entry.id + '*', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>offline</title>' }),
    { times: 1 });
  await page.goto(control + entry.workbenchPath);
  const bar = page.locator('.kw-stage-telemetry');
  await bar.getByText('连接中', { exact: true }).waitFor();
  await page.clock.fastForward(16_000);
  await bar.getByText('连接超时', { exact: true }).waitFor({ timeout: 3000 });
  await bar.getByRole('button', { name: '预览诊断' }).tap();
  await bar.getByText('MessageChannel 握手超时').waitFor();
  await capture(page, 'diagnostics-timeout');
  await bar.getByRole('button', { name: '重新载入预览' }).tap();
  await verifyPreview(page, entry, preview);
  await verifyDiagnostics(page, preview, entry.doc.skin, true);
  console.log('[preview] handshake timeout, retry and connection restored');
}

// Only a copy of the local C08 demo is used. Never copy locks, a signing key
// or any other project. Opening this snapshot must not clear the web history.
async function copyLamp(dataDir) {
  const subdir = path.join('projects-v37', createHash('sha256').update('c08-lamp').digest('hex'));
  await mkdir(path.join(dataDir, subdir), { recursive: true });
  // Transaction::begin requires a plain lock file even on read. Create a
  // fresh one for this test process, leaving the showcase's own lock alone.
  await writeFile(path.join(dataDir, subdir, 'writer.lock'), '', { flag: 'wx' });
  for (const file of ['state', 'graphic-v1']) {
    await copyFile(path.resolve(values['lamp-dir'], subdir, file), path.join(dataDir, subdir, file));
  }
}

async function verifyPosterIsolation(page) {
  const web = page.locator('[data-lens-trigger="web"]');
  const field = page.getByLabel('标题', { exact: true });
  const posterDraft = page.getByTestId('kw-pending-changeset-count');
  const button = (name) => page.getByRole('button', { name, exact: true });
  await page.locator('[data-lens-trigger="graphic"]').click();
  await page.getByLabel('工程编号', { exact: true }).fill('c08-lamp');
  await button('读取快照').click();
  const before = await field.inputValue();
  assert.ok(before.length > 0);
  assert.equal(await posterDraft.count(), 0, 'Web values must not appear in the poster queue');
  await field.fill('草稿隔离测试');
  await posterDraft.waitFor();
  assert.match(await posterDraft.innerText(), /1 项/);
  await web.click();
  await button('继续编辑').click();
  assert.equal(await field.inputValue(), '草稿隔离测试');
  await page.locator('.kw-draft-bar').getByRole('button', { name: '撤销', exact: true }).click();
  assert.equal(await field.inputValue(), before);
  await posterDraft.waitFor({ state: 'hidden' });
  await field.fill('仅本地，不提交');
  await web.click();
  await button('放弃并离开').click();
  await page.getByTestId('kw-pending-changeset-bar').waitFor();
  console.log('[workbench] separate poster and web drafts, cancel exit, poster undo and discard');
}

async function verifyExistingProject(page, control, other) {
  // This only changes a private copy in the temporary workbench store.
  const id = 'flagship-talmo-studio';
  const route = control + '/?projectId=' + id;
  const selector = page.getByRole('combobox', { name: '切换项目契约' });
  const inspector = page.locator('.kw-pane-right');
  const palette = (value) => inspector.getByRole('button', { name: value, exact: true });
  const frame = page.frameLocator('.kw-pane-stage iframe[src]');
  const original = 'studio-sage';
  const changed = 'blueprint-cobalt';
  const checkPalette = async (name) => {
    await frame.locator('html[data-palette="' + name + '"]').waitFor();
    assert.equal(await palette(name).getAttribute('aria-pressed'), 'true');
  };
  await page.goto(route);
  await palette(original).waitFor();
  assert.equal(await selector.inputValue(), id);
  await checkPalette(original);
  await palette(changed).click();
  await checkPalette(changed);
  if (values['lamp-dir']) {
    await verifyPosterIsolation(page);
    await checkPalette(changed);
    await capture(page, '1440-web-draft-after-poster');
  }
  await selector.selectOption(other.id);
  await page.getByRole('button', { name: '保留变更' }).click();
  assert.equal(await selector.inputValue(), id);
  await checkPalette(changed);
  await page.getByTestId('kw-pending-changeset-bar').getByRole('button', { name: '撤销' }).click();
  await checkPalette(original);
  await palette(changed).click();
  await checkPalette(changed);
  const patchUrl = control + '/api/v1/projects/' + id + '/patch';
  const save = inspector.getByRole('button', { name: '回写契约', exact: true });
  // Inject one controlled failure before exercising the unmodified native endpoint.
  // The retry below must persist the same draft without re-entering its values.
  const hold = Promise.withResolvers();
  await page.route(patchUrl, async (route) => {
    await hold.promise;
    await route.fulfill({
      status: 422, headers: { 'x-kaiwu-qa-fault': 'save-retry' },
      json: { ok: false, error: { code: 'VERIFICATION_FAILED', message: 'Test verifier unavailable' } },
    });
  }, { times: 1 });
  const pending = page.getByTestId('kw-pending-changeset-bar');
  try {
    await Promise.all([page.waitForRequest(patchUrl), save.click()]);
    assert.equal(await palette(original).isDisabled(), true, 'New drafts may be lost during an outstanding save');
    assert.equal(await pending.getByRole('button', { name: '撤销' }).isDisabled(), true);
    assert.equal(await pending.getByRole('button', { name: '审阅并提交' }).isDisabled(), true);
    assert.equal(await selector.isDisabled(), true);
  } finally {
    hold.resolve();
  }
  const failure = page.getByRole('alert').filter({ hasText: '草稿已保留' });
  await failure.waitFor();
  await failure.locator('summary').click();
  assert.match(await failure.innerText(), /VERIFICATION_FAILED/);
  assert.equal(await save.isEnabled(), true);
  assert.equal(await palette(original).isEnabled(), true);
  assert.equal(await pending.getByRole('button', { name: '撤销' }).isEnabled(), true);
  await checkPalette(changed);
  await capture(page, '1440-save-retry');
  const [saved] = await Promise.all([
    // A real patch can verify both the new artifact and the original locked
    // geometry. Match the existing dual-workbench API wait, not a click wait.
    page.waitForResponse(patchUrl, { timeout: 120_000 }),
    save.click(),
  ]);
  assert.equal(saved.status(), 200, (await saved.text()).slice(0, 220));
  const savedRevision = (await saved.json()).data.contract.revision;
  await failure.waitFor({ state: 'hidden' });
  await inspector.getByText(/修订推进/).waitFor();
  const [reloaded] = await Promise.all([
    page.waitForResponse(control + '/api/v1/projects/' + id),
    page.reload(),
  ]);
  const contract = (await reloaded.json()).data.contract;
  assert.equal(contract.revision, savedRevision);
  assert.equal(contract.nodes.find((n) => n.id === contract.rootId).componentRef.paramOverrides.palette, changed);
  await checkPalette(changed);
  await palette(original).click();
  await selector.selectOption(other.id);
  await page.getByRole('button', { name: '放弃变更并切换' }).click();
  await page.locator('.kw-topbar-project-select:enabled').waitFor();
  assert.equal(await selector.inputValue(), other.id);
  console.log('[workbench] native legacy edit, preview, cancel, undo, save, reopen and discard');
}

async function verifyMultipleDrafts(page, control, other) {
  // Aether has two independent adjustable nodes. Save just the palette, then
  // verify that the pending glyph edit is still reviewable and undoable.
  const id = 'flagship-spatial-editorial';
  const root = 'eu_L0_ae_site';
  const glyph = 'eu_L4_ae_tolerance';
  const url = control + '/api/v1/projects/' + id;
  const inspector = page.locator('.kw-pane-right');
  const selector = page.getByRole('combobox', { name: '切换项目契约' });
  const pending = page.getByTestId('kw-pending-changeset-bar');
  const pick = async (node) => {
    const item = page.getByRole('treeitem').filter({ has: page.locator('[title$="(' + node + ')"]') });
    await item.click();
    assert.equal(await item.getAttribute('aria-selected'), 'true');
  };
  const palette = inspector.getByRole('button', { name: 'brushed-brass', exact: true });
  const slider = inspector.locator('#param-fontSizePx');
  const readNode = (contract, target) => contract.nodes.find((n) => n.id === target).componentRef.paramOverrides;

  await page.goto(control + '/?projectId=' + id);
  await palette.waitFor();
  await page.locator('.kw-stage-telemetry').getByRole('status').filter({ hasText: '已连接' }).waitFor();
  await pick(glyph);
  const before = await slider.inputValue();
  assert.equal(before, '32');
  await slider.press('ArrowRight');
  const draft = await slider.inputValue();
  assert.notEqual(draft, before);
  await pick(root);
  await palette.click();
  assert.match((await pending.innerText()).replace(/\s/g, ''), /\(2\)/);
  await pending.getByRole('button', { name: '审阅并提交' }).click();
  const review = page.getByRole('dialog').filter({ has: page.getByRole('button', { name: '确认写入' }) });
  await review.waitFor();
  assert.match(await review.innerText(), /投影公差读数/);
  assert.match(await review.innerText(), /Aether 空间建筑图册/);
  await capture(page, '1440-review-multiple');
  await page.keyboard.press('Escape');
  await review.waitFor({ state: 'hidden' });
  assert.equal(await palette.getAttribute('aria-pressed'), 'true');

  const [response] = await Promise.all([
    page.waitForResponse(url + '/patch', { timeout: 120_000 }),
    inspector.getByRole('button', { name: '回写契约', exact: true }).click(),
  ]);
  assert.equal(response.status(), 200, (await response.text()).slice(0, 250));
  const updated = (await response.json()).data.contract;
  assert.equal(readNode(updated, root).palette, 'brushed-brass');
  assert.equal(readNode(updated, glyph).fontSizePx, 32);
  await inspector.getByText(/修订推进/).waitFor();
  assert.match((await pending.innerText()).replace(/\s/g, ''), /\(1\)/);
  await pick(glyph);
  assert.equal(await slider.inputValue(), draft);
  await selector.selectOption(other.id);
  await page.getByRole('button', { name: '保留变更' }).click();
  assert.equal(await selector.inputValue(), id);
  assert.equal(await slider.inputValue(), draft);
  await pending.getByRole('button', { name: '撤销' }).click();
  assert.equal(await slider.inputValue(), before);
  await pending.waitFor({state: 'hidden'});
  await page.reload();
  await palette.waitFor();
  assert.equal(await palette.getAttribute('aria-pressed'), 'true');
  await pick(glyph);
  assert.equal(await slider.inputValue(), before);
  console.log('[workbench] two drafts, review, scoped save, retain and undo other edit, reopen');

  // Submit the same two nodes together this time. A partial success, a stale
  // revision or a review that writes only the selected element would lose data.
  await slider.press('ArrowRight');
  assert.equal(await slider.inputValue(), draft);
  await pick(root);
  const original = inspector.getByRole('button', { name: 'obsidian-titanium', exact: true });
  await original.click();
  await pending.getByRole('button', { name: '审阅并提交' }).click();
  await review.waitFor();
  assert.match(await review.innerText(), /投影公差读数/);
  assert.match(await review.innerText(), /Aether 空间建筑图册/);
  const [saved] = await Promise.all([
    page.waitForResponse(url + '/patch', { timeout: 120_000 }),
    review.getByRole('button', { name: '确认写入' }).click(),
  ]);
  assert.equal(saved.status(), 200, (await saved.text()).slice(0, 400));
  const request = saved.request().postDataJSON();
  assert.equal(request.expectedBaseRevision, updated.revision);
  assert.deepEqual([...request.writeSet].sort(), [root, glyph].sort());
  const combined = (await saved.json()).data.contract;
  assert.notEqual(combined.revision, updated.revision);
  assert.equal(readNode(combined, root).palette, 'obsidian-titanium');
  assert.equal(readNode(combined, glyph).fontSizePx, Number(draft));
  await pending.waitFor({ state: 'hidden' });
  const [reloaded] = await Promise.all([page.waitForResponse(url), page.reload()]);
  assert.equal((await reloaded.json()).data.contract.revision, combined.revision);
  await original.waitFor();
  assert.equal(await original.getAttribute('aria-pressed'), 'true');
  await pick(glyph);
  assert.equal(await slider.inputValue(), draft);
  await capture(page, '1440-batch-reopened');
  console.log('[workbench] one reviewed patch persisted both nodes in a new revision');
}

async function verifyMissingSource(browser, entry, { control, preview }) {
  // This path is always in the fresh test data root, never the input fixture.
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const backup = entry.testSource + '.held';
  const url = control + '/api/v1/projects/' + entry.id;
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await rename(entry.testSource, backup);
  try {
    const [failure] = await Promise.all([
      page.waitForResponse(url),
      page.goto(control + entry.checkedWorkbenchPath),
    ]);
    const body = await failure.json();
    assert.equal(failure.status(), 422, JSON.stringify(body.error).slice(0, 200));
    assert.equal(body.error.code, 'EU_ASSEMBLY_SOURCE_REQUIRED');
    const alert = page.getByRole('alert').filter({ hasText: '缺失的装配单' });
    await alert.waitFor({ timeout: 4000 });
    assert.equal(await page.locator('.kw-pane-stage iframe[src]').count(), 0);
    assert.equal(await alert.getByRole('heading').innerText(), '工程未打开');
    await capture(page, '1440-missing-source');
    await page.setViewportSize({ width: 320, height: 700 });
    assert.ok(await page.locator('.kw-lens-bar').evaluate((bar) => bar.scrollWidth <= bar.clientWidth + 1),
      'All six workbench lenses must be visible at 320px');
    assert.ok(await page.locator('.kw-topbar-right').evaluate((bar) =>
      new Set([...bar.querySelectorAll('button')].map(button => Math.round(button.getBoundingClientRect().top))).size === 1),
      'Keep the labeled export action next to verify at 320px');
    assert.ok(await alert.evaluate((node) => node.scrollWidth <= node.clientWidth &&
      [...node.querySelectorAll('button')].every(button => {
        const box = button.getBoundingClientRect();
        return box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight && box.height >= 34;
      })), 'Missing source actions clipped on narrow screens');
    await capture(page, '320-missing-source');
    await alert.getByRole('button', { name: '选择其他工程' }).press('Enter');
    await page.locator('.kw-topbar-project-select:focus').waitFor({ timeout: 2000 });
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1440, height: 900 });
  } finally {
    await rename(backup, entry.testSource);
  }
  await page.getByRole('button', { name: '重新读取' }).click();
  await verifyPreview(page, entry, preview);
  assert.deepEqual(errors, []);
  await page.close();
  console.log('[workbench] missing source blocked, restored original revision and reloaded');
}

async function verifyFlow(browser, entries, { control, preview }) {
  const [supply, evaluation, historical] = entries;
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true });
  page.setDefaultTimeout(20_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() === 422 && response.headers()['x-kaiwu-qa-fault'] === 'save-retry' &&
        new URL(response.url()).pathname === '/api/v1/projects/flagship-talmo-studio/patch') return;
    if (response.status() >= 400) errors.push(response.status() + ' ' + new URL(response.url()).pathname);
  });
  await verifyNativeIndex(page, entries, control);
  const table = await verifyPreview(page, supply, preview);
  assert.deepEqual(await table.locator('html').evaluate(() => [innerWidth, innerHeight]), [1440, 900]);
  await verifyTable(table, supply.doc);
  // Changing the selected unit must not reapply the starting theme or skin.
  await table.getByRole('button', { name: '切换至暗色模式' }).press('Enter');
  await table.locator('html[data-theme="dark"]').waitFor({ timeout: 2000 });
  await table.getByRole('button', { name: '切换配色' }).press('Enter');
  await table.getByRole('button', { name: '深墨冷靛' }).press('Enter');
  await table.locator('html[data-skin="linear-obsidian"][data-theme="dark"]').waitFor({ timeout: 2000 });
  await table.locator('.kwb-tr').first().press('Enter');
  await table.getByRole('button', { name: '关闭详情抽屉' }).press('Enter');
  assert.equal(await table.locator('html').getAttribute('data-theme'), 'dark');
  assert.equal(await table.locator('html').getAttribute('data-skin'), 'linear-obsidian');
  const shell = supply.doc.units.find((unit) => unit.archetypeId === 'eu.surface.shell');
  await page.getByRole('button', { name: '骨相', exact: true }).click();
  await page.locator(`[data-eu3-eid="${shell.eid}"]`).click();
  const lock = page.getByTestId('kw-lock-guard-banner');
  await lock.waitFor();
  assert.ok((await lock.innerText()).includes(shell.lockRationale));
  await capture(page, '1440-supply');
  await verifyDiagnostics(page, preview, 'linear-obsidian');
  await page.locator('[data-lens-trigger="registry"]').click();
  await page.getByRole('searchbox').fill('no-matching-component-987');
  await page.getByText('无匹配活体组件').waitFor();
  await page.getByRole('button', { name: '重置筛选' }).click();
  await page.locator('[data-lens-trigger="web"]').click();
  await verifyPreview(page, supply, preview);
  assert.ok((await lock.innerText()).includes(shell.lockRationale));
  const chooser = page.getByRole('combobox', { name: '切换项目契约' });
  await chooser.selectOption(historical.id);
  const previousTable = await verifyPreview(page, historical, preview);
  assert.equal(new URL(page.url()).searchParams.has('contentDigest'), false, 'An old digest must not follow a manual switch');
  await verifyTable(previousTable, historical.doc);
  await chooser.selectOption(evaluation.id);
  const board = await verifyPreview(page, evaluation, preview);
  // Playwright's press scrolls to a target. Inspect first-paint geometry before
  // any action can hide a filter row that accidentally consumes the viewport.
  const visibleBoard = await board.locator('.kwb-board-card').first().evaluate((card) => {
    const filter = document.querySelector('.kwb-filter-bar').getBoundingClientRect();
    const first = card.getBoundingClientRect();
    return { filter: Math.round(filter.height), card: Math.round(first.top), viewport: innerHeight };
  });
  console.log('[board] before interaction', visibleBoard);
  assert.ok(visibleBoard.card < visibleBoard.viewport && visibleBoard.filter < visibleBoard.viewport / 3,
    'Task cards must be within the first viewport before scrolling or keyboard activation');
  await board.locator('.kwb-board-card').first().press('Enter');
  await board.getByRole('button', { name: '关闭详情抽屉' }).press('Enter');
  await page.reload();
  await verifyPreview(page, evaluation, preview);
  await capture(page, '1440-evaluation');
  console.log('[workbench] lens return, switch, board interaction, reload');
  await verifyExistingProject(page, control, supply);
  await verifyPreview(page, supply, preview);
  await verifyMultipleDrafts(page, control, supply);

  assert.ok(supply.previousPath && supply.previousPath !== supply.checkedWorkbenchPath);
  await page.goto(control + supply.previousPath);
  const mismatched = page.getByRole('alert').filter({ hasText: '原稿不一致' });
  await mismatched.waitFor();
  assert.equal(await chooser.inputValue(), '');
  assert.equal(await page.locator('.kw-pane-stage iframe[src]').count(), 0);
  await mismatched.getByRole('button', { name: '重新读取' }).click();
  await mismatched.waitFor();
  await chooser.selectOption(evaluation.id);
  await verifyPreview(page, evaluation, preview);
  assert.equal(new URL(page.url()).searchParams.has('contentDigest'), false);
  console.log('[workbench] rejected the stale receipt and cleared its digest on explicit switch');
  await page.goto(control + '/?projectId=missing-eu-handoff');
  await page.getByRole('alert').filter({ hasText: 'missing-eu-handoff' }).waitFor();
  assert.equal(await chooser.inputValue(), '');
  assert.equal(await page.locator('.kw-pane-stage iframe[src]').count(), 0);
  await chooser.selectOption(supply.id);
  await verifyPreview(page, supply, preview);
  for (const [width, height] of [[768, 1024], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.goto(control + supply.workbenchPath);
    const previewFrame = await verifyPreview(page, supply, preview);
    const presets = page.getByRole('group', { name: '预览视口断点' });
    assert.equal(await presets.getByRole('button', { pressed: true }).innerText(), String(width));
    assert.equal(await previewFrame.locator('html').evaluate(() => window.innerWidth), width,
      'The actual preview must match the breakpoint shown by the control');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [...document.querySelectorAll('.kw-topbar select, .kw-topbar button')].every((control) => {
        const box = control.getBoundingClientRect();
        return box.left >= 0 && box.right <= innerWidth && box.width > 0 &&
          control.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
      })), 'Clipped or overlapping controls at width ' + width);
    await capture(page, width + '-supply');
    await verifyDiagnostics(page, preview, supply.doc.skin, true);
    if (width === 768) {
      await presets.getByRole('button', { name: '390', exact: true }).tap();
      await page.setViewportSize({ width: 760, height });
      assert.equal(await presets.getByRole('button', { pressed: true }).innerText(), '390');
      await page.setViewportSize({ width, height });
      await presets.getByRole('button', { name: '768', exact: true }).tap();
    }
    await page.getByRole('button', { name: '展开左侧语义面板' }).tap();
    await page.getByRole('button', { name: '骨相', exact: true }).tap();
    await page.locator(`[data-eu3-eid="${shell.eid}"]`).tap();
    await lock.waitFor();
    await page.locator('.kw-topbar').getByRole('button', { name: '导出', exact: true }).tap();
    await page.locator('.kw-pane-right [role=tab]:focus[aria-selected=true]').waitFor();
  }
  await page.setViewportSize({ width: 320, height: 844 });
  await verifyHandshakeRecovery(page, supply, control, preview);
  assert.deepEqual(errors, []);
  console.log('[workbench] invalid link recovery, 768 and 390 touch controls');
}

async function run() {
  await access(bin);
  await access(path.join(root, 'apps/workbench/dist/index.html'));
  if (shots) await mkdir(shots, { recursive: true });
  const scratch = await mkdtemp(path.join(tmpdir(), 'kaiwu-eu-handoff-'));
  const env = {
    ...process.env, KAIWU_REPO_ROOT: root, KAIWU_DATA_DIR: path.join(scratch, 'data'),
    KAIWU_TRUST_ROOT_DIR: path.join(scratch, 'trust'), KAIWU_V37_MCP: '1', KAIWU_LEGACY_MCP: '0', KAIWU_NO_BROWSER: '1',
  };
  let server;
  try {
    if (values['lamp-dir']) await copyLamp(env.KAIWU_DATA_DIR);
    const entries = await register(env, scratch);
    server = spawn(bin, ['workbench', '--control-port', '0', '--preview-port', '0'], {
      cwd: root, env, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'],
    });
    const addresses = await origins(server);
    assert.notEqual(addresses.control, addresses.preview);
    const executablePath = process.env.KAIWU_CHROME_PATH;
    const browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' });
    try {
      await verifyFlow(browser, entries, addresses);
      await verifyMissingSource(browser, entries[0], addresses);
    } catch (error) {
      const page = browser.contexts()[0]?.pages()[0];
      if (page && shots) await capture(page, 'failure').catch(() => {});
      throw error;
    } finally {
      await browser.close();
    }
  } finally {
    if (server?.pid && server.exitCode === null && server.signalCode === null) {
      const stopped = once(server, 'exit');
      server.kill();
      await stopped;
    }
    await rm(scratch, { recursive: true, force: true, maxRetries: 5 });
  }
}

await run();
console.log('PASS EU handoff');
