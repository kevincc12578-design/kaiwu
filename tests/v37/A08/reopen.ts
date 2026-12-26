import assert from 'node:assert/strict';
import { appendFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type Page } from 'playwright-core';
import { DEFAULT_TEMPLATE_ROOT } from '../../../apps/workbench/server/v34-templates.js';
import { hashCanonical } from '../../../packages/core-contracts/src/index.js';
import { verifyWitness } from '../../../packages/kernel/src/index.js';
import { hashArtifactDirectory } from '../../../packages/mcp-server/src/runtime.js';
import { resolveLocalChromiumPath } from '../../../packages/verifier/src/index.js';
import { flagshipProbes } from '../../../scripts/dual-export-probes.js';
import { withArtifactPage, withLocalPage } from '../../v36-phase2-browser.js';
import { allFlagshipIds, kineticId, loadFlagship } from '../../v36-rebirth-flagships.js';

const scratch = process.env.ORCA_CHAT_SCRATCH_DIR;
const run = process.argv[2];
assert.ok(scratch && run && /^dual-[a-zA-Z0-9]+$/.test(run));
const root = path.join(scratch, run);
const rows = (await readFile(path.join(root, 'dual.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line));
assert.equal(rows.length, 62);
const publicKeyPem = (await readFile('packages/mcp-server/tests/fixtures/template-verifier-public.pem', 'utf8')).replaceAll('\r\n', '\n');
const executablePath = resolveLocalChromiumPath();
assert.ok(executablePath);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const id of allFlagshipIds) {
    const { contract, policyId } = loadFlagship(id);
    const bundle = JSON.parse(await readFile(path.join(DEFAULT_TEMPLATE_ROOT, id, 'witness.json'), 'utf8'));
    const pair: string[][] = [];
    for (const target of ['single-file-html', 'react-source']) {
      const matches = rows.filter(row => row.id === id && row.target === target);
      assert.equal(matches.length, 1);
      const [input] = matches;
      const single = target === 'single-file-html';
      const row: Record<string, unknown> = { id, target, at: new Date().toISOString(), artifactHash: input.artifactHash,
        protocol: single ? 'file:' : 'http://127.0.0.1', reopened: false };
      try {
        const archive = single ? bundle : bundle.react;
        const verified = verifyWitness({ contract, publicKeyPem, expectedPolicyId: policyId, witness: archive.witness,
          observation: archive.observation, artifactHash: archive.artifactHash });
        row.archiveVerified = verified.ok;
        if (!verified.ok) { row.archiveErrors = verified.errors; process.exitCode = 1; }
        assert.match(input.dir, single ? /^standalone-\w+$/ : /^react-\w+$/);
        const folder = path.join(root, input.dir);
        const file = path.join(folder, 'index.html');
        const dist = path.join(folder, 'dist');
        const computed = single ? hashCanonical({ target, html: await readFile(file, 'utf8') }) : await hashArtifactDirectory(dist);
        assert.equal(computed, input.artifactHash);
        const check = async (page: Page, open: () => Promise<unknown>) => {
          await open();
          const anchor = page.locator(flagshipProbes[id]!.anchor);
          await anchor.waitFor();
          assert.ok((await page.reload({ waitUntil: 'load' }))?.ok());
          await anchor.waitFor();
          const ids = await page.locator('[data-eu-id]').evaluateAll(nodes => nodes.map(n => n.getAttribute('data-eu-id')!).sort());
          assert.ok(ids.length > 0);
          row.euCount = ids.length;
          row.euHash = hashCanonical(ids);
          row.overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          if (id === kineticId) {
            await page.locator('#kl-catalog button[data-loader-id="01"]').click();
            const drawer = page.locator('[data-eu-id="eu_L1_kl_inspector"][data-state="open"]');
            await drawer.waitFor();
            row.drawer = await drawer.evaluate(n => ({ tag: n.tagName, open: n.hasAttribute('open'),
              explicitChildRoles: n.querySelectorAll('[role="dialog"]').length }));
          }
          return ids;
        };
        const ids = single ? await withLocalPage(browser, pathToFileURL(file).href, check, { offline: true }) :
          await withArtifactPage(browser, dist, check);
        pair.push(ids);
        row.reopened = true;
        if (!single) {
          assert.equal(pair.length, 2);
          assert.deepEqual(ids, pair[0]);
          row.equalEU = true;
        }
      } catch (error) {
        row.error = String(error);
        process.exitCode = 1;
      }
      await appendFile(path.join(root, 'reopen.jsonl'), JSON.stringify(row) + '\n',
        { flag: id === allFlagshipIds[0] && single ? 'wx' : 'a' });
      console.log(id, target, row.reopened, row.archiveVerified, row.error ?? '');
    }
  }
} finally { await browser.close(); }
