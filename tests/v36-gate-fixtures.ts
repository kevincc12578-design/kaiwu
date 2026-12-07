import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { EUContractGraph, EUContractNode } from '../packages/core-contracts/src/index.js';
import type { TemplateManifestEntry } from '../apps/workbench/server/v34-templates.js';

const revision = 'fixture-0001';
const tokenNames = ['--kw-border', '--kw-radius', '--kw-bg'] as const;

function provenance() {
  return {
    origin: 'observed' as const,
    validation: 'pending' as const,
    lineage: { sourceRefs: ['fixture.html'], parentRefs: [], operatorRef: 'wave12-fixture', ruleRevRefs: [], baseSnapshotRev: revision },
  };
}

function node(id: string, level: EUContractNode['level'], parentId: string | null, role: string, childrenIds: string[] = []): EUContractNode {
  return {
    id, name: id, parentId, childrenIds, level, role, nodeKind: 'surface', templateSlot: null,
    rendered: true, mutable: 'OPEN', atomRefs: [], assertions: [], epistemic: provenance(),
  };
}

export function fixtureContract(projectId = 'wave12-fixture', options: {
  openAssumptions?: number;
  noEdges?: boolean;
  spatial?: 'primary' | 'secondary';
} = {}): EUContractGraph {
  const root = node('fixture-root', 'L0', null, 'root', ['fixture-board']);
  const board = node('fixture-board', 'L1', root.id, 'primary_surface', ['fixture-result']);
  board.templateSlot = 'primary_surface';
  board.atomRefs = ['border', 'radius', 'background'];
  const result = node('fixture-result', 'L2', board.id, 'output');
  const nodes = [root, board, result];
  if (options.spatial) {
    const stage = node('fixture-stage', 'L1', root.id, '3d_stage');
    stage.templateSlot = '3d_stage';
    stage.spatial = { tier: 'CSS_3D', a11yMirror: true };
    root.childrenIds.push(stage.id);
    nodes.push(stage);
  }
  const tokens = ['#333333', '8px', '#f5f4f0'];
  const surface = Object.fromEntries(board.atomRefs.map((atomId, index) => [atomId, {
    atomId, name: atomId, cssVar: tokenNames[index]!, value: tokens[index]!, unit: null,
    usedBy: [board.id], epistemic: provenance(),
  }]));
  return {
    schemaVersion: '3.6.0', projectId, revision, title: 'Wave 12 fixture',
    recipeId: 'pro-workbench', primaryBranch: options.spatial === 'primary' ? 'SPATIAL_3D' : 'APP_WORKBENCH',
    activeDomains: options.spatial ? ['uiux', '3d'] : ['uiux'],
    rootId: root.id, nodes, atoms: { surface, typography: {}, layout: {}, motion: {}, spatial3d: {}, narrative: {}, evidence: {} },
    edges: options.noEdges ? [] : [{
      edgeId: 'update-result', edgeType: 'TRIGGERS_STATE', sourceEuId: board.id, targetEuId: result.id,
      label: 'Update the fixture result', evidenceRef: null,
      replayPlan: { steps: [
        { selector: '#fixture-refresh', action: 'click', expectAttr: 'data-phase', expectAttrValue: 'clicked' },
        { selector: '#fixture-input', action: 'input', inputValue: 'Updated fixture', expectTextDelta: true },
      ] },
    }],
    opaqueArtifactRefs: [], unresolvedRegions: [],
    assumptions: Array.from({ length: options.openAssumptions ?? 0 }, (_, index) => ({
      assumptionId: `fixture-signoff-${index + 1}`, euId: board.id, title: `Fixture sign-off ${index + 1}`,
      category: 'scope_boundary', assumedValue: 'Fixture content accepted', evidenceGap: 'Human review pending',
      boundRuleId: 'GN-03', status: 'open', confirmedAt: null, boundSnapshotRev: revision,
    })),
  };
}

export function fixtureHtml(options: { motionQuery?: boolean; tokens?: 'complete' | 'undeclared' | 'unused'; spatial?: boolean } = {}) {
  const background = options.tokens === 'undeclared' ? '' : '--kw-bg: #f5f4f0;';
  const fill = options.tokens === 'unused' ? '#f5f4f0' : 'var(--kw-bg)';
  const motion = options.motionQuery === false ? '' : '@media (prefers-reduced-motion: reduce) { * { animation: none; transition: none; } }';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,">
<title>Wave 12 fixture</title>
<style>
  :root { --kw-border: #333333; --kw-radius: 8px; ${background} }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 12px; font: 16px system-ui; }
  main { width: 100%; max-width: 640px; }
  .board { padding: 12px; border: 1px solid var(--kw-border); border-radius: var(--kw-radius); background: ${fill}; }
  output { display: block; margin-top: 10px; }
  :focus-visible { outline: 2px solid #4054aa; }
  .stage { perspective: 400px; }
  .stage p { transform: rotateY(5deg); }
  ${motion}
</style>
</head>
<body>
  <main data-eu-id="fixture-root">
    <section class="board" data-eu-id="fixture-board" tabindex="0">
      <h1>Fixture work area</h1>
      <button type="button" id="fixture-refresh">Refresh</button>
      <label>Result <input id="fixture-input"></label>
      <output id="fixture-result" data-eu-id="fixture-result" data-phase="idle">Initial result</output>
    </section>
    ${options.spatial ? '<section class="stage" data-eu-id="fixture-stage"><p>CSS perspective</p></section>' : ''}
  </main>
  <script>
    const result = document.getElementById('fixture-result');
    document.getElementById('fixture-refresh').addEventListener('click', () => { result.dataset.phase = 'clicked'; });
    document.getElementById('fixture-input').addEventListener('input', (event) => { result.textContent = event.target.value; });
  </script>
  <!-- KAIWU_V35_BRIDGE_SCRIPT -->
</body>
</html>`;
}

export async function writeFixtureTemplate(root: string, contract: EUContractGraph) {
  const { projectId, title, primaryBranch, recipeId } = contract;
  const dir = path.join(root, projectId);
  await mkdir(dir, { recursive: true });
  const entry: TemplateManifestEntry = {
    projectId, title, primaryBranch, recipeId, sourceCase: 'wave12-fixture', group: '门禁样板',
    tier: 'sample', sortOrder: 1, format: 'legacy-html', witnessFile: null, admission: 'BLOCKED',
    passedRules: 0, totalRules: 0, euCount: contract.nodes.length, tokenCount: tokenNames.length,
  };
  const templateFile = path.join(dir, 'template.html');
  await Promise.all([
    writeFile(path.join(root, 'manifest.json'), JSON.stringify({ schemaVersion: '3.6.0', count: 1, templates: [entry] })),
    writeFile(path.join(dir, 'contract.json'), JSON.stringify(contract)),
    writeFile(templateFile, fixtureHtml()),
  ]);
  return templateFile;
}
