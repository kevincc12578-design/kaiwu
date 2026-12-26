import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { withArtifactPage } from '../../v36-phase2-browser.ts';
import { flagshipProbes } from '../../../scripts/dual-export-probes.ts';

const [batch, rollback] = process.argv.slice(2);
assert.match(batch, /^native-\w+$/);
assert.match(rollback, /^rollback-\w+$/);
const base = process.env.ORCA_CHAT_SCRATCH_DIR;
const rows = file => readFileSync(file, 'utf8').trim().split('\n').map(line => JSON.parse(line));
const id = 'v34-code-xr';
const native = rows(join(base, batch, 'native.jsonl')).find(r => r.id === id);
assert.ok(native.passed && native.head === execFileSync('git', ['rev-parse','HEAD'], { encoding: 'utf8' }).trim());
const cwd = mkdtempSync(join(base, 'rebuild-'));
console.log(cwd);
const run = (cmd, args) => execFileSync(cmd, args, { cwd, timeout: 90000, windowsHide: true, stdio: 'inherit' });
run('python', ['-m', 'zipfile', '-e', join(base, rollback, 'source.zip'), cwd]);
const manifest = JSON.parse(readFileSync(join(cwd, 'kaiwu-source-manifest.json')));
const source = join(base, batch, id, 'react-source');
const files = readdirSync(source, { recursive: true, withFileTypes: true }).filter(f => f.isFile());
assert.equal(files.length, native.deliveries['react-source'].files);
assert.equal(manifest.artifactHash, native.deliveries['react-source'].digest);
assert.equal(manifest.files.length, files.length + 1);
assert.ok(manifest.files.some(f => f.path === 'pnpm-lock.yaml'));
for (const f of files) {
  const file = join(f.parentPath, f.name);
  assert.ok(readFileSync(file).equals(readFileSync(join(cwd, file.slice(source.length + 1)))), file);
}
execFileSync('pnpm install --offline --frozen-lockfile --ignore-scripts',
  { cwd, shell: true, windowsHide: true, timeout: 90000, stdio: 'inherit' });
const modules = join(cwd, 'node_modules');
run(process.execPath, [join(modules, 'typescript/bin/tsc'), '--noEmit']);
run(process.execPath, [join(modules, 'vite/bin/vite.js'), 'build']);
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  await withArtifactPage(browser, join(cwd, 'dist'), async (page, open) => {
    await open();
    const anchor = page.locator(flagshipProbes[id].anchor);
    await anchor.waitFor();
    assert.ok((await page.reload())?.ok());
    await anchor.waitFor();
    await page.screenshot({ path: join(cwd, 'reopened.png') });
    console.log(id, files.length, 'files matched, rebuilt and reopened');
  });
} finally { await browser.close(); }
