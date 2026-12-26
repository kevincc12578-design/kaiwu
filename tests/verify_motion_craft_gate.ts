import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { plan, runMatrix } from './v37/MX01/matrix.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EUContractGraph } from '../packages/core-contracts/src/index.js';
import { createVerifierRunner } from '../packages/verifier/src/index.js';
import { createWitnessAuthority, createWitnessKernel } from '../packages/mcp-server/src/witness-runtime.js';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const originalDir = path.join(repoRoot, 'demos', 'motion-craft-studio');

function makeContract(projectId: string, rootEuId: string, childEuIds: string[]): EUContractGraph {
  const lineage = {
    sourceRefs: ['motion-craft-gate'],
    parentRefs: [],
    operatorRef: 'verify_motion_craft_gate',
    ruleRevRefs: ['3.6.0'],
    baseSnapshotRev: 'rev-1',
  };
  const epistemic = { origin: 'observed' as const, validation: 'verified' as const, lineage };
  return {
    schemaVersion: '3.6.0',
    projectId,
    title: projectId,
    revision: 'rev-1',
    primaryBranch: 'APP_WORKBENCH',
    activeDomains: ['uiux', 'motion'],
    recipeId: 'pro-workbench',
    rootId: rootEuId,
    nodes: [
      {
        id: rootEuId,
        name: 'Motion Craft Stage',
        level: 'L0',
        parentId: null,
        childrenIds: childEuIds,
        nodeKind: 'app.shell',
        role: 'root_shell',
        templateSlot: null,
        rendered: true,
        mutable: 'OPEN',
        atomRefs: ['surface_bg'],
        epistemic,
        assertions: [],
      },
      ...childEuIds.map((id, idx) => ({
        id,
        name: `Motion Section ${idx + 1}`,
        level: 'L1' as const,
        parentId: rootEuId,
        childrenIds: [],
        nodeKind: 'workspace.panel',
        role: idx === 0 ? 'primary_surface' : 'secondary_surface',
        templateSlot: idx === 0 ? 'primary_surface' : null,
        rendered: true,
        mutable: 'OPEN' as const,
        atomRefs: ['surface_bg'],
        epistemic,
        assertions: [],
      })),
    ],
    edges: [],
    atoms: {
      surface: {
        surface_bg: {
          atomId: 'surface_bg',
          name: 'Surface Background',
          cssVar: '--kw-bg',
          value: '#F6F4EF',
          unit: null,
          usedBy: [rootEuId, ...childEuIds],
          epistemic,
        },
      },
      typography: {},
      layout: {},
      motion: {},
      spatial3d: {},
      narrative: {},
      evidence: {},
    },
    assumptions: [],
    opaqueArtifactRefs: [],
    unresolvedRegions: [],
  };
}

async function main() {
  const run = await mkdtemp(path.join(tmpdir(), 'kaiwu-mx01-'));
  console.log('MX01 run', run);
  await writeFile(path.join(run, 'planned.json'), JSON.stringify(plan));
  const shotsDir = path.join(run, 'studio-shots');
  const trustRootDir = path.join(run, 'trust');
  try {
    await check(run, shotsDir, trustRootDir);
  } finally {
    await rm(trustRootDir, { recursive: true, force: true });
  }
}

async function check(run: string, shotsDir: string, trustRootDir: string) {
  let demoDir = originalDir;
  if (process.argv.includes('--mx05')) {
    const { compileMotionStudio37 } = await import('../packages/compiler/src/v37-motion/studio.js');
    demoDir = path.join(run, 'studio37');
    await mkdir(demoDir);
    const source = await readFile(path.join(originalDir, 'index.html'), 'utf8');
    await writeFile(path.join(demoDir, 'index.html'), compileMotionStudio37(source));
  }
  await mkdir(shotsDir);
  const verifier = createVerifierRunner();
  const kernel = createWitnessKernel();
  const authority = createWitnessAuthority(kernel, trustRootDir);

  // 1. Positive proof: our 18 live Motion Craft components in demos/motion-craft-studio
  const studioContract = makeContract(
    'motion-craft-studio',
    'eu_L0_motion_craft_studio',
    ['eu_L1_mc_topbar', 'eu_L1_mc_gallery'],
  );
  const studioObs = await verifier.runIsolated({
    contract: studioContract,
    artifactDir: demoDir,
    artifactHash: createHash('sha256').update(await readFile(path.join(demoDir, 'index.html'))).digest('hex'),
    trustRootDir,
    shotsDir,
  });
  await writeFile(path.join(run, 'studio.json'), JSON.stringify(studioObs));
  const studioWitness = authority.admit({
    contract: studioContract,
    observation: studioObs,
    artifactHash: studioObs.artifactHash,
  });
  const studioMotionRules = studioWitness.ruleResults.filter((r) => r.domain === 'motion');
  console.log('[POSITIVE] Motion Craft Studio observation:', JSON.stringify(studioObs.motionCraft, null, 2));
  for (const r of studioMotionRules) {
    console.log(`  ${r.ruleId} -> ${r.verdict} (${r.metric})`);
  }

  // 2. Negative falsifier: sloppy AI page with transition: all + width animation + sibling EU jitter
  const tempDir = await mkdtemp(path.join(run, 'motion-falsifier-'));
  try {
    const sloppyHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
:root { --kw-bg: #f6f4ef; }
body { margin: 0; background: var(--kw-bg); font-family: system-ui, sans-serif; padding: 24px; }
.row { display: flex; gap: 12px; align-items: center; }
.bad-btn {
  padding: 10px 14px;
  border: 1px solid #111;
  background: #111;
  color: #fff;
  width: 90px;
  transition: all 280ms ease, width 280ms ease;
}
.bad-btn.expanded {
  width: 240px;
}
.neighbor {
  padding: 10px 14px;
  border: 1px solid #999;
  background: #fff;
}
@media (prefers-reduced-motion: reduce) {
  .bad-btn { transition: none; }
}
</style>
</head>
<body>
  <div data-eu-id="eu_L0_bad_root" class="row">
    <div data-eu-id="eu_L1_bad_trigger">
      <button id="btn" type="button" class="bad-btn">Copy</button>
    </div>
    <div data-eu-id="eu_L1_bad_neighbor" class="neighbor">Sibling panel that gets shoved</div>
  </div>
  <script>
    const btn = document.getElementById('btn');
    btn.addEventListener('click', () => {
      btn.classList.toggle('expanded');
      btn.textContent = btn.classList.contains('expanded') ? 'Copied to clipboard now!' : 'Copy';
    });
  </script>
</body>
</html>`;
    await writeFile(path.join(tempDir, 'index.html'), sloppyHtml, 'utf8');
    const badContract = makeContract('motion-bad-fixture', 'eu_L0_bad_root', ['eu_L1_bad_trigger', 'eu_L1_bad_neighbor']);
    const badObs = await verifier.runIsolated({
      contract: badContract,
      artifactDir: tempDir,
      artifactHash: createHash('sha256').update(sloppyHtml).digest('hex'),
      trustRootDir, shotsDir: path.join(run, 'negative-shots'),
    });
    await writeFile(path.join(run, 'negative.json'), JSON.stringify(badObs));
    const badWitness = authority.admit({
      contract: badContract,
      observation: badObs,
      artifactHash: badObs.artifactHash,
    });
    const badMotionRules = badWitness.ruleResults.filter((r) => r.domain === 'motion');
    console.log('[NEGATIVE] Sloppy fixture observation:', JSON.stringify(badObs.motionCraft, null, 2));
    for (const r of badMotionRules) {
      console.log(`  ${r.ruleId} -> ${r.verdict} (${r.metric})`);
    }
    const m01 = badMotionRules.find((r) => r.ruleId === 'M-01');
    const m02 = badMotionRules.find((r) => r.ruleId === 'M-02');
    const matrixPassed = await runMatrix(run, demoDir, studioContract, studioObs);
    assert.deepEqual(studioMotionRules.map(r => r.ruleId).sort(), ['M-01', 'M-02', 'M-03', 'M-04']);
    for (const r of studioMotionRules) assert.equal(r.verdict, 'PASS', r.ruleId + ' ' + r.detail);
    assert.equal(matrixPassed, true, 'MX01 matrix incomplete or failed. See run directory.');
    assert.equal(m01?.verdict, 'FAIL', 'Expected M-01 to catch transition: all & width animation');
    assert.equal(m02?.verdict, 'FAIL', 'Expected M-02 to catch sibling EU jitter > 1px');
    console.log('[PASS] Motion Craft Gate (M-01..M-04) passed on clean studio and falsified sloppy transitions + jitter!');
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

await main();
