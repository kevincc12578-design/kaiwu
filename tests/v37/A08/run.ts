import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFile, lstat, mkdtemp, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { DEFAULT_TEMPLATE_ROOT, loadTemplateManifestEntries } from '../../../apps/workbench/server/v34-templates.js';
import { resolveLocalChromiumPath } from '../../../packages/verifier/src/index.js';
import { buildDualReact, buildDualStandalone } from '../../../scripts/dual-artifact-evidence.js';
import { flagshipProbes } from '../../../scripts/dual-export-probes.js';
import { withArtifactPage } from '../../v36-phase2-browser.js';
import { allFlagshipIds, loadFlagship } from '../../v36-rebirth-flagships.js';

const scratch = process.env.ORCA_CHAT_SCRATCH_DIR;
assert.ok(scratch && path.isAbsolute(scratch));
const root = await mkdtemp(path.join(scratch, 'dual-'));
process.env.KAIWU_TRUST_ROOT_DIR = path.join(root, 'trust');
process.env.KAIWU_DATA_DIR = path.join(root, 'data');
console.log(root);
const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const executablePath = resolveLocalChromiumPath();
assert.ok(executablePath);
assert.equal(new Set(allFlagshipIds).size, 31);
assert.deepEqual(loadTemplateManifestEntries().filter(e => e.format === 'v36-dual').map(e => e.projectId).sort(),
  [...allFlagshipIds].sort());

async function inventory(dir: string, ignoreBuild = false) {
  const hash = createHash('sha256');
  let files = 0;
  let bytes = 0;
  async function visit(folder: string) {
    for (const name of (await readdir(folder)).sort()) {
      if (ignoreBuild && dir === folder && ['node_modules', 'dist'].includes(name)) continue;
      const file = path.join(folder, name);
      const stat = await lstat(file);
      if (stat.isDirectory()) await visit(file);
      else {
        assert.ok(stat.isFile(), file);
        const content = await readFile(file);
        hash.update(JSON.stringify([path.relative(dir, file).replaceAll('\\', '/'), content.length])).update(content);
        files++;
        bytes += content.length;
      }
    }
  }
  await visit(dir);
  assert.ok(files > 0 && bytes > 0);
  return { files, bytes, sha256: hash.digest('hex') };
}

for (const id of allFlagshipIds) {
  for (const target of ['single-file-html', 'react-source'] as const) {
    const row: Record<string, unknown> = { head, id, target, at: new Date().toISOString(), reopened: false };
    try {
      const { contract } = loadFlagship(id);
      const single = target === 'single-file-html';
      const artifact = await (single ? buildDualStandalone : buildDualReact)(contract, root);
      const source = await inventory(artifact.sourceDir!, !single);
      const built = single ? source : await inventory(artifact.artifactDir);
      const archived = JSON.parse(await readFile(path.join(DEFAULT_TEMPLATE_ROOT, id, 'witness.json'), 'utf8'));
      const expected = (single ? archived : archived.react).artifactHash;
      assert.ok(expected);
      Object.assign(row, { dir: path.basename(artifact.sourceDir!), source, built, artifactHash: artifact.artifactHash,
        archivedHash: expected, match: expected === artifact.artifactHash });
      if (!row.match) process.exitCode = 1;
      if (single) assert.equal(source.files, 1);
      const probe = flagshipProbes[id]!;
      const browser = await chromium.launch({ executablePath, headless: true,
        args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
      try {
        row.chromium = browser.version();
        await withArtifactPage(browser, artifact.artifactDir, async (page, open) => {
          const response = await open();
          row.port = new URL(response!.url()).port;
          row.anchor = probe.anchor;
          const anchor = page.locator(probe.anchor);
          await anchor.waitFor();
          row.interactionMs = await probe.interact(page);
          assert.ok((await page.reload({ waitUntil: 'load' }))?.ok());
          await anchor.waitFor();
          row.euCount = await page.locator('[data-eu-id]').count();
          assert.ok(Number(row.euCount) > 0);
          row.title = await page.title();
          row.pngSha256 = createHash('sha256').update(await page.screenshot()).digest('hex');
        }, { reducedMotion: 'no-preference' });
      } finally { await browser.close(); }
      assert.deepEqual(await inventory(artifact.artifactDir), built);
      row.reopened = true;
    } catch (error) {
      row.error = String(error);
      process.exitCode = 1;
    }
    await appendFile(path.join(root, 'dual.jsonl'), JSON.stringify(row) + '\n');
    console.log(id, target, row.reopened, row.error ?? '');
  }
}
