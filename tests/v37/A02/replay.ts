// Targeted diagnostics only. Do not count these observations as full gate results.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { DEFAULT_TEMPLATE_ROOT } from '../../../apps/workbench/server/v34-templates.js';
import { resolveLocalChromiumPath } from '../../../packages/verifier/src/index.js';
import { buildDualStandalone, buildDualReact } from '../../../scripts/dual-artifact-evidence.js';
import { flagshipProbes } from '../../../scripts/dual-export-probes.js';
import { withArtifactPage } from '../../v36-phase2-browser.js';
import { edithId, kineticId, havenId, refractId, phaseAFlagshipIds, codeXrId, quadrupoleId, loadFlagship } from '../../v36-rebirth-flagships.js';

const executablePath = resolveLocalChromiumPath();
assert.ok(executablePath);
const scratch = await mkdtemp(path.join(tmpdir(), 'kw-a02-replay-'));
try {
  for (const id of [quadrupoleId, codeXrId, 'flagship-spatial-editorial'] as const) {
    try {
      const { contract } = loadFlagship(id);
      const archived = JSON.parse(await readFile(path.join(DEFAULT_TEMPLATE_ROOT, id, 'witness.json'), 'utf8'));
      for (const variant of ['offline', 'react'] as const) {
        const expected = (variant === 'react' ? archived.react : archived).artifactHash;
        const { artifactHash } = await (variant === 'react' ? buildDualReact : buildDualStandalone)(contract, scratch);
        console.log(JSON.stringify({ id, variant, expected, artifactHash, match: artifactHash === expected }));
        if (artifactHash !== expected) process.exitCode = 1;
      }
    } catch (error) { console.error(id, error); process.exitCode = 1; }
  }
  const browser = await chromium.launch({ executablePath, headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const id of [edithId, kineticId, havenId, refractId, ...phaseAFlagshipIds] as const) {
      if (id === 'flagship-spatial-editorial') continue;
      try {
        const { artifactDir } = await buildDualStandalone(loadFlagship(id).contract, scratch);
        const probe = flagshipProbes[id]!;
        const selector = id === edithId ? 'button[data-filter="drift"]' : probe.flipSteps[0]!.trigger;
        await withArtifactPage(browser, artifactDir, async (page, open) => {
          await open();
          await page.locator(probe.anchor).waitFor();
          if (id === edithId) await probe.interact(page);
          else await probe.prepareFlip?.(page);
          const target = page.locator(selector);
          const count = await target.count();
          const visible = await target.isVisible();
          const dialog = await target.evaluateAll(nodes => nodes.map(node => node.closest('dialog')?.id));
          let result = 'clicked';
          try { await target.click(); }
          catch (error) {
            result = String(error).split('\n')[0]!;
            process.exitCode = 1;
          }
          console.log(JSON.stringify({ id, selector, count, visible, dialog, result }));
        }, { reducedMotion: 'no-preference' });
      } catch (error) { console.error(id, error); process.exitCode = 1; }
    }
  } finally { await browser.close(); }
} finally { await rm(scratch, { recursive: true, force: true, maxRetries: 4 }); }
