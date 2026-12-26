// Requires the stopped A08 native-21 batch and a separately built cc1f648 archive.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const base = process.env.ORCA_CHAT_SCRATCH_DIR;
assert.match(process.argv[2], /^native-[a-zA-Z0-9]+$/);
const batch = join(base, process.argv[2]);
const root = mkdtempSync(join(base, 'rollback-'));
console.log(root);
const id = 'v34-code-xr';
const old = join(base, 'old');
const rel = 'apps/workbench/templates/v34/' + id + '/contract.json';
const contract = JSON.parse(readFileSync(join(old, rel)));
assert.deepEqual(contract, JSON.parse(execFileSync('git', ['show', 'cc1f64831c23aa6ca833c73f4fb4b3166596bf5c:' + rel])));
const data = join(root, 'working');
cpSync(join(batch, 'data', id), join(data, id), { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
async function open(origin) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  page.setDefaultTimeout(10000);
  await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await page.goto(origin);
  const select = page.getByLabel('切换项目契约');
  await select.locator('option[value="' + id + '"]').waitFor({ state: 'attached' });
  if (await select.inputValue() !== id) {
    const response = page.waitForResponse(r => r.url() === origin + '/api/v1/projects/' + id);
    await select.selectOption(id);
    assert.ok((await response).ok());
  }
  await page.getByRole('treeitem').first().waitFor();
  return page;
}

async function current() {
  const cli = spawn(process.env.KAIWU_STUDIO_BIN || join(process.cwd(), 'cpp/bin/kaiwu.exe'),
    ['workbench', '--control-port', '0', '--preview-port', '0'], {
      windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'],
      env: { ...process.env, KAIWU_DATA_DIR: data, KAIWU_TRUST_ROOT_DIR: join(batch, 'trust') }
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
    const page = await open(origin);
    await page.getByRole('tab', { name: /假设与源码/ }).click();
    await page.getByRole('button', { name: 'React 19 源码' }).click();
    await page.getByRole('button', { name: '生成 react-source', exact: true }).click();
    const download = page.waitForEvent('download');
    await page.getByTestId('kw37-export-source').click();
    const file = join(root, 'source.zip');
    await (await download).saveAs(file);
    execFileSync('python', ['tests/v37/A05/verify.py', file], { stdio: 'inherit' });
    await page.getByRole('tab', { name: '参数调优' }).click();
    const option = page.locator('.kw-pane-right button.kw-pill-btn[aria-pressed=false]:enabled').first();
    const label = await option.innerText();
    await option.click();
    await page.locator('.kw-pane-right button.kw-pill-btn[aria-pressed=true]').filter({ hasText: label }).first().waitFor();
    console.log('unsubmitted', label);
    await page.screenshot({ path: join(root, 'draft.png') });
    // Leave a truncated staging copy and terminate with the UI edit still pending.
    const raw = readFileSync(join(data, id, 'index.json'));
    writeFileSync(join(root, 'index.partial'), raw.subarray(0, raw.length >> 1));
    await page.close();
  } finally {
    clearTimeout(timer);
    cli.kill();
    await done;
  }
}

async function rollback() {
  const { createRealWorkbenchBackend, startWorkbenchServers } =
    await import(pathToFileURL(join(old, 'apps/workbench/server/index.ts')).href);
  const copy = join(root, 'recovered');
  cpSync(join(data, id), join(copy, id), { recursive: true });
  const deps = createRealWorkbenchBackend({ dataDir: copy, templatesRoot: join(old, 'apps/workbench/templates/v34'),
    trustRootDir: join(root, 'old-trust') });
  const host = await startWorkbenchServers({ controlPort: 0, previewPort: 0, deps });
  try {
    const page = await open(host.controlUrl);
    const api = async (route, body) => page.request.fetch(host.controlUrl + '/api/v1/' + route, {
      headers: { Origin: host.controlUrl, 'X-Kaiwu-Session': host.sessionToken },
      method: body ? 'POST' : 'GET', data: body
    });
    const detail = (await (await api('projects/' + id)).json()).data;
    assert.deepEqual(detail.contract, contract);
    assert.equal(detail.witnessVerifiedOffline, false);
    for (const target of ['react-source', 'single-file-html']) {
      const response = await api('registry/export', { projectId: id, target });
      console.log('cc1f648', id, contract.revision, target, response.status(), (await response.json()).error?.code);
      assert.equal(response.status(), 403);
    }
    await page.screenshot({ path: join(root, 'rollback.png') });
  } finally { await host.close(); }
}

try {
  for (const check of [current, rollback]) {
    try { await check(); } catch (e) { console.error(check.name, e); process.exitCode = 1; }
  }
} finally { await browser.close(); }
