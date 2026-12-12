import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashCanonical, type EUContractGraph } from '../packages/core-contracts/src/index.js';
import { createVerifierRunner } from '../packages/verifier/src/index.js';
import { createWitnessAuthority, createWitnessKernel } from '../packages/mcp-server/src/witness-runtime.js';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const demoDir = path.join(repoRoot, 'demos', 'motion-craft-studio');
const shotsDir = 'D:\\Temp\\opencode\\motion_craft_shots';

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
  await mkdir(shotsDir, { recursive: true });
  const verifier = createVerifierRunner();
  const kernel = createWitnessKernel();
  const authority = createWitnessAuthority(kernel);

  // 1. Positive proof: our 18 live Motion Craft components in demos/motion-craft-studio
  const studioContract = makeContract(
    'motion-craft-studio',
    'eu_L0_motion_craft_studio',
    ['eu_L1_mc_topbar', 'eu_L1_mc_gallery'],
  );
  const studioObs = await verifier.runIsolated({
    contract: studioContract,
    artifactDir: demoDir,
    artifactHash: hashCanonical({ demo: 'motion-craft-studio' }),
    shotsDir,
  });
  const studioWitness = authority.admit({
    contract: studioContract,
    observation: studioObs,
    artifactHash: studioObs.artifactHash,
  });
  const studioMotionRules = studioWitness.ruleResults.filter((r) => r.domain === 'motion');
  console.log('[POSITIVE] Motion Craft Studio observation:', JSON.stringify(studioObs.motionCraft, null, 2));
  for (const r of studioMotionRules) {
    console.log(`  ${r.ruleId} -> ${r.verdict} (${r.metric})`);
    assert.equal(r.verdict, 'PASS', `Expected ${r.ruleId} PASS on Motion Craft Studio, got ${r.verdict}: ${r.detail}`);
  }

  // 2. Negative falsifier: sloppy AI page with transition: all + width animation + sibling EU jitter
  const tempDir = await mkdtemp(path.join('D:\\Temp\\opencode', 'motion-falsifier-'));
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
      artifactHash: hashCanonical({ demo: 'motion-bad-fixture' }),
    });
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
    assert.equal(m01?.verdict, 'FAIL', 'Expected M-01 to catch transition: all & width animation');
    assert.equal(m02?.verdict, 'FAIL', 'Expected M-02 to catch sibling EU jitter > 1px');
    console.log('[PASS] Motion Craft Gate (M-01..M-04) passed on clean studio and falsified sloppy transitions + jitter!');
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

await main();
