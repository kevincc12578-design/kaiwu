import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { chromium, type Browser } from 'playwright-core';
import { DEFAULT_TEMPLATE_ROOT, loadTemplateManifestEntries } from '../apps/workbench/server/v34-templates.js';
import {
  auditContractSemantics, EUContractGraphSchema, findRawEuDisplayNameViolations, KAIWU_VERSION, sha256Hex,
  type EUContractGraph,
} from '../packages/core-contracts/src/index.js';
import { readTrustRootPublicKey } from '../packages/core-contracts/src/node-signing.js';
import { ProjectInspectResultSchema, RegistrySearchResultSchema, TemplatesListResultSchema } from '../packages/mcp-server/src/runtime.js';
import { resolveLocalChromiumPath } from '../packages/verifier/src/index.js';
import { buildDualReact, buildDualStandalone, repoRoot, type ArtifactInput, type ArtifactProof } from '../scripts/dual-artifact-evidence.js';
import { assertTemplateAgnostic, compilerTemplateIdentifiers } from '../scripts/template-agnostic.js';
import type { GateEnvironment } from './v36-gate-entrypoints.js';
import { legacyState, missingReports } from './v36-legacy-evidence.js';
import { flagshipProbes } from '../scripts/dual-export-probes.js';
import { withArtifactPage } from './v36-phase2-browser.js';
import { checkBenchmark } from './v36-phase2-flagships.js';
import {
  allFlagshipIds, loadFlagship, checkFlagshipPair, checkLockedGeometry, checkPublishedWitnesses, phaseAFlagshipIds,
  codeXrId, edithId, havenId, kineticId, quadrupoleId, refractId, veltrixId, type FlagshipId,
} from './v36-rebirth-flagships.js';
import {
  captureFlagshipShots, checkCodeXrInteractions, checkEdithInteractions, checkHavenInteractions,
  checkKineticInteractions, checkPhaseAInteraction, checkRefractInteractions,
} from './v36-rebirth-browser.js';
import { checkQuadrupoleStages } from './v36-rebirth-spatial.js';

// Frozen HTML digests use Git's canonical LF line endings.
const frozenTemplateSha256: Record<FlagshipId, string> = {
  'flagship-edith-monitor': '47a6305a47ddf7bdc516d537fea78054197a68b497b143f53b309840b9fd5625',
  'flagship-kinetic-loaders-18': 'f82ace4e774d572305f834b4667d14b451371fd9bd214804840af2881a394927',
  'flagship-quadrupole-field': '2a29da5aa0cc7d6c5317ffe5b5851744689a845c7cba9e725eee286c7df173b6',
  'flagship-talmo-studio': '50d47dc12353c561cafa5e750f1e2b8a9ccd2aa9937347486a653dd343614284',
  'flagship-veltrix-revenue': '7cd71f0218a0f3ef0289f24d10c89aefdcb646150d23d63542e3ccde1e08f241',
  'v34-code-xr': 'b65439ec51c10f110ea2c55ba46e4571121e591daab5f78f8fac76447f5c1df4',
  'v34-haven-admin': '2dc631a3182f5662a94137248cb584e033607dd122d6dcd4532d11362e875de3',
  'v34-refract-crm': 'c014f3ccbc6441d784dae593dd034432d5ee369e8fd3cf4fc6fd7bf5ebd5bcee',
  'v34-defined-aurora': 'deac7951395acb26b12bd8b4ee5cff298c364f5c73da4cb31ad533c6a1b18973',
  'flagship-atelier-os': 'b2332577763078c5c903da90cb08ba4cd3148acc57ebd0aafcb34d090d1b4272',
  'flagship-kinetix-studio': '708d000f6f346d981e3e8b4c3246473f2ed9708849ebdb3abaaf3e0755ed28c8',
  'flagship-spatial-editorial': '7fcb4bb8de339481be64163f9390e91d6f1c2f1a4be0f54092fcede0e3c5f5bc',
  'flagship-scrolltide-3d': 'fe210d506ceb4ec9234cef08a7c4b51656765510467b2c41c196bc3c02f71300',
  'v34-ui-moments-36': 'cfe1b8be38ca8a11d14ff98aaa1d939298a278d2af051691b788c35a5c742263',
  'v34-linear-workspace': 'e72c9d409180f8159b641c094de129796ec6ff49f3d76e188dd8bb45d5b98513',
  'v34-screen-studio': 'e430ad8c1b19d53d4542bbce92075d7652f459d5f9ac065e2d187ae49c0e68af',
  'v34-family-fluid': '6a52d58f5107981038a2d4e9b0e7a4285bea23f7af9250de15cc7653c8f9db2c',
  'v34-poolsuite-os': 'f33bae281be6d863fd631a9fea85baa8aad3d077a897e86b6b2059f9f76878b7',
  'v34-axiom-hud': 'bd112009d4b83fa3256b4388076b91577f69a609008a7c37853d0d7cceca0eed',
  'v34-resend-dev': '61b54e4ae15bfb862846f8e480691cb897058a798c1c44c07f356b79d961115d',
  'v34-raycast-cmd': '70e6ead576194317a6335d63644a752eae75fddd645b4f2042b902c1c234da98',
  'v34-nothing-dot': 'ee4a3248e2202e0305ef6d32a3133fa0a83f7d08f45f70cc6d2aaffe73e82325',
  'v34-rauno-craft': '1113b642199f43d57e6e7c2f9ca48f41a43cdd76f9e1029d9ab71802cbfc55ee',
  'v34-amie-collab': '51685049c4603a88d9ee5b3d5246a745054c7e3ccfd30854c2b5fea67fc37b8d',
  'v34-weeksync-paper': '89cdc6a509f2f5874a964843d4375449de2161d7d109352685985c3ad6e1f96b',
  'v34-daylight-eink': '5b935217018e6941bc9c67b6efe3b15c746f78285c7950f8ed67f22e1b56b210',
  'v34-knob-hardware': '184f5f74767eaaa4a725bb2fa0a27969b4f8e0149d91d4d3295267b477238a0d',
  'v34-nogood-brutal': '11d7c5ba4777c7cb5acf09c1a734580827d556da5c1314f153e5ce1bf0dde202',
  'fluxbeam-kinetix': '34d932c8f66644f5f90c4abc609b0b7a71f8edaf75a034bc187f3f9c638caa15',
  'v34-data-charts-12': '31e1763e0514a7ad64bc86f35f45fdac1ea443928d3122bf8b63ed5ca3cb2223',
  'v34-live-activities': '85ef49fbe424cb556118de65db4b3eef8b4e48bf144fd5f30262b9f466c46bc7',
};

async function readTemplates() {
  return Promise.all(allFlagshipIds.map(async (id) => {
    const bytes = await readFile(path.join(DEFAULT_TEMPLATE_ROOT, id, 'template.html'));
    assert.equal(sha256Hex(bytes.toString('utf8').replace(/\r\n/g, '\n')), frozenTemplateSha256[id], `${id} differs from the frozen baseline`);
    return [id, sha256Hex(bytes)] as const;
  }));
}

async function readLegacy() {
  const legacy = await legacyState(true);
  assert.equal(legacy.v33.head, '2557835e013e898bf61414165bb83e0811e214d7');
  assert.equal(legacy.v35.head, 'bfc3736d81f9789cb39a87677e463c75b5a38828');
  assert.equal(legacy.v35.status, '?? docs/KAIWU_V36_KICKOFF.md\0');
  assert.equal(legacy.scrolltide, '18dbcd1f3cdd02649ab7cc9efc2b989e1a8d91eec951aa1b8a21cda6df1e43d4');
  return legacy;
}

async function readBaselines() {
  const [legacy, templates] = await Promise.all([readLegacy(), readTemplates()]);
  return { legacy, templates };
}

async function requireReports() {
  const files = allFlagshipIds.map(id => flagshipProbes[id]!.reportFile);
  const absent = await missingReports(path.join(repoRoot, '.kaiwu-data', 'benchmarks'), files);
  assert.ok(!absent.length, `Missing or empty benchmark reports (${absent.length}/${files.length}): ${absent.join(', ')}`);
}

async function preflight() {
  for (const [name, check] of Object.entries({ history: readLegacy, templates: readTemplates, reportPresence: requireReports })) {
    try {
      await check();
      console.log(`[preflight only] ${name} OK`);
    } catch (error) {
      console.error(`[preflight only] ${name} FAIL ${String(error)}`);
      process.exitCode = 1;
    }
  }
}

function requireSchemaRejection(contract: EUContractGraph, edit: (draft: EUContractGraph) => void, issuePath: (string | number)[], message: RegExp) {
  const draft = structuredClone(contract);
  edit(draft);
  assert.throws(() => EUContractGraphSchema.parse(draft), (error: unknown) => {
    assert.ok(error instanceof Error && error.name === 'ZodError' && 'issues' in error && Array.isArray(error.issues));
    assert.deepEqual(error.issues.map(({ path, code }) => [path, code]), [[issuePath, 'custom']]);
    assert.match(error.issues[0]!.message, message);
    return true;
  }, `Schema accepted invalid ${issuePath.join('.')}`);
}

function checkSemantics() {
  const entries = loadTemplateManifestEntries();
  assert.equal(entries.length, 31);
  assert.deepEqual(entries.map(({ sortOrder }) => sortOrder), entries.map((_, index) => index + 1));
  assert.equal(entries[0]?.projectId, 'v34-defined-aurora');
  assert.equal(entries[0]?.tier, 'chief_flagship');
  const dual = entries.filter(({ format }) => format === 'v36-dual');
  assert.equal(dual.length, 31);
  assert.deepEqual(dual.map(({ projectId }) => projectId).sort(), [...allFlagshipIds].sort());
  const { contract } = loadFlagship(quadrupoleId);
  const lock = contract.nodes.findIndex(({ mutable }) => mutable === 'LOCKED');
  const gpu = contract.nodes.findIndex(({ rendered, spatial }) => rendered && spatial?.tier === 'DOM_SYNCED_3D');
  assert.ok(lock >= 0 && gpu >= 0 && contract.flagshipSemantics?.slotComposition.length);
  requireSchemaRejection(contract, (draft) => { delete draft.nodes[lock]!.contentBrief!.lockRationale; },
    ['nodes', lock, 'contentBrief', 'lockRationale'], /requires a lock rationale/i);
  requireSchemaRejection(contract, (draft) => { draft.nodes[lock]!.nodeKind = 'region.semantic'; },
    ['nodes', lock, 'nodeKind'], /legacy nodeKind.*region\.semantic/i);
  requireSchemaRejection(contract, (draft) => { draft.flagshipSemantics!.slotComposition[0]!.slotEuId = 'absent-eu'; },
    ['flagshipSemantics', 'slotComposition', 0, 'slotEuId'], /must name a rendered EU/i);
  requireSchemaRejection(contract, (draft) => { delete draft.nodes[gpu]!.spatial!.renderBudgetTier; },
    ['nodes', gpu, 'spatial', 'renderBudgetTier'], /requires a render budget tier/i);

  const l2Parents = new Set(contract.nodes.filter(({ level }) => level === 'L2').map(({ id }) => id));
  const leaf = contract.nodes.findIndex(({ level, parentId, childrenIds }) =>
    level === 'L3' && parentId !== null && l2Parents.has(parentId) && childrenIds.length === 0);
  assert.ok(leaf >= 0, `${quadrupoleId} must have an L3 leaf under L2`);
  for (const level of ['L2', 'L1'] as const) {
    requireSchemaRejection(contract, (draft) => { draft.nodes[leaf]!.level = level; },
      ['nodes', leaf, 'level'], /\bL3\b/);
  }

  for (const flagshipId of allFlagshipIds) {
    const { contract: graph } = loadFlagship(flagshipId);
    const displayNameViolations = findRawEuDisplayNameViolations(graph);
    assert.equal(displayNameViolations.length, 0, `${flagshipId} EU display name violations: ${JSON.stringify(displayNameViolations)}`);
    const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
    const invalidLevels = graph.nodes.filter(({ id, level, parentId }) => {
      if (id === graph.rootId) return parentId !== null || level !== 'L0';
      const parent = parentId === null ? undefined : nodes.get(parentId);
      return !parent || level !== `L${Number(parent.level.slice(1)) + 1}`;
    }).map(({ id }) => id);
    assert.deepEqual(invalidLevels, [], `${flagshipId} EU level violations`);

    const health = auditContractSemantics(graph, { strict: true });
    assert.equal(health.score, 100, `${flagshipId}: ${JSON.stringify(health.issues)}`);
    assert.equal(health.ok, true, flagshipId);
  }
  return `Zero EU level and display name violations in ${entries.length} templates. ${dual.length} dual flagships scored 100/100. Six counterexamples rejected at their exact schema paths`;
}

async function checkNarrative(environment: GateEnvironment, getBrowser: () => Promise<Browser>) {
  const cases: Array<{ id: FlagshipId; target: string; title: string; insight: string; artifact: ArtifactInput }> = [];
  for (const [id, titleKey, insightKey, titleText, insightText] of [
    [edithId, 'ed.narrative.title', 'ed.narrative.verdict_banner', 'Swarm telemetry', 'Agent review reduced confidence drift'],
    [veltrixId, 'vx.narrative.hero_title', 'vx.narrative.period_insight', 'Revenue briefing', 'Annual renewals led recurring revenue'],
    [codeXrId, 'cx.narrative.greeting_title', 'cx.narrative.sprint_summary', 'Refractive studio brief', 'Sprint 24 closed ahead of forecast'],
    ['v34-defined-aurora', 'df.narrative.hero_title', 'df.narrative.thesis_summary', 'Aurora field report', 'The portfolio thesis now prioritizes optical computing'],
  ] as const) {
    const { contract } = loadFlagship(id);
    const draft = structuredClone(contract);
    const suffix = randomUUID().slice(0, 8);
    const title = `${titleText} ${suffix}`;
    const insight = `${insightText} · ${suffix}`;
    for (const [key, value] of [[titleKey, title], [insightKey, insight]] as const) {
      const atom = draft.atoms.narrative[key]!;
      assert.equal(typeof atom?.value, 'string', `${id} is missing its editable narrative atom ${key}`);
      atom.value = value;
    }
    const changed = EUContractGraphSchema.parse(draft);
    for (const [target, build] of [['offline HTML', buildDualStandalone], ['React', buildDualReact]] as const) {
      cases.push({ id, target, title, insight, artifact: await build(changed, environment.scratch) });
    }
  }
  const browser = await getBrowser();
  for (const { id, target, title, insight, artifact } of cases) {
    try {
      await withArtifactPage(browser, artifact.artifactDir, async (page, open) => {
        await open();
        await page.getByText(title, { exact: true }).filter({ visible: true }).first().waitFor();
        await page.getByText(insight, { exact: true }).filter({ visible: true }).first().waitFor();
      });
    } catch (error) {
      throw new Error(`${id} ${target} did not visibly render both narrative atoms`, { cause: error });
    }
  }
  return 'Edith, Veltrix, Code XR and Aurora rendered both edited narrative atoms in the rebuilt HTML and React artifacts';
}

async function checkScaffolds(build: (id: FlagshipId) => Promise<ArtifactInput>) {
  await assertTemplateAgnostic(repoRoot, ['packages/compiler/src'], compilerTemplateIdentifiers);
  for (const id of allFlagshipIds) {
    const { sourceDir, artifactDir } = await build(id);
    assert.ok(sourceDir, `${id} missing detached source`);
    const relative = path.relative(repoRoot, sourceDir);
    assert.ok(path.isAbsolute(relative) || relative.startsWith(`..${path.sep}`), `${id} built inside the monorepo`);
    assert.match(await readFile(path.join(artifactDir, 'index.html'), 'utf8'), /<script[^>]+type="module"/, id);
  }
  return `Compiler source is template-neutral. ${allFlagshipIds.length} detached projects passed tsc --noEmit and Vite with zero workspace imports`;
}

async function checkMcp(environment: GateEnvironment) {
  const cwd = path.join(environment.scratch, 'mcp');
  const trustRootDir = path.join(cwd, 'public-trust-root');
  await mkdir(trustRootDir, { recursive: true });
  const { keyId, publicKeyPem } = readTrustRootPublicKey();
  await writeFile(path.join(trustRootDir, 'verifier-public.pem'), publicKeyPem);
  const client = new Client({ name: 'kaiwu-v36-rebirth-gate', version: KAIWU_VERSION });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(repoRoot, 'packages', 'mcp-server', 'src', 'cli.ts'), 'mcp'],
    cwd,
    env: { TSX_DISABLE_CACHE: '1', TEMP: cwd, TMP: cwd, TMPDIR: cwd,
      KAIWU_REPO_ROOT: repoRoot, KAIWU_TEMPLATES_ROOT: DEFAULT_TEMPLATE_ROOT, KAIWU_TRUST_ROOT_DIR: trustRootDir },
    stderr: 'inherit',
  });
  async function call(name: string, args: Record<string, unknown>) {
    const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 30_000 });
    assert.ok(!result.isError, `${name}: ${JSON.stringify(result.content)}`);
    return result.structuredContent;
  }
  try {
    await client.connect(transport, { timeout: 30_000 });
    assert.equal(client.getServerVersion()?.version, KAIWU_VERSION);
    const registry = RegistrySearchResultSchema.parse(await call('kaiwu_registry_search', {}));
    assert.equal(registry.components.length, 88);
    const componentsById = new Map(registry.components.map((component) => [component.id, component]));
    assert.equal(componentsById.size, 88);
    const dual = TemplatesListResultSchema.parse(await call('kaiwu_templates_list', { format: 'v36-dual' }));
    assert.equal(dual.totalCount, 31);
    assert.equal(dual.templates.length, 31);
    assert.deepEqual(dual.templates.map(({ projectId }) => projectId).sort(), [...allFlagshipIds].sort());
    const legacy = TemplatesListResultSchema.parse(await call('kaiwu_templates_list', { format: 'legacy-html' }));
    assert.equal(legacy.totalCount, 0);
    assert.deepEqual(legacy.templates, []);
    for (const id of allFlagshipIds) {
      const { contract, policyId } = loadFlagship(id);
      const shell = contract.nodes.find((node) => node.id === contract.rootId)?.componentRef?.registryId;
      assert.ok(shell && componentsById.get(shell)?.shellMeta?.selfContained, `${id} missing its registered shell`);
      const info = ProjectInspectResultSchema.parse(await call('kaiwu_project_inspect', { projectId: id }));
      assert.equal(info.projectId, id);
      assert.equal(info.revision, contract.revision, id);
      assert.equal(info.format, 'v36-dual', id);
      assert.equal(info.semanticHealth?.ok, true, id);
      assert.equal(info.semanticHealth?.score, 100, id);
      assert.equal(info.witnessVerifiedOffline, true, id);
      assert.equal(info.latestWitness?.witnessAttestation?.keyId, keyId, id);
      assert.equal(info.latestWitness?.adjudicationTier, 'tier2_full', id);
      assert.equal(info.latestWitness?.policyId, policyId, id);
    }
  } finally {
    await client.close();
  }
  assert.equal(transport.pid, null, 'Stdio child leaked');
  return 'Live MCP Stdio returned 88 components, zero legacy templates and 31 dual projects at 100/100 with Tier 2 Ed25519 proofs verified using the public key';
}

type InteractionCheck = (browser: Browser, artifact: ArtifactInput, contract: EUContractGraph, proof: ArtifactProof) => Promise<string>;
type InteractionGate = [number: number, id: FlagshipId, check: InteractionCheck, minimumDriftPx?: number];
const interactionGates: readonly InteractionGate[] = [
  [5, edithId, checkEdithInteractions],
  [6, quadrupoleId, checkQuadrupoleStages],
  [7, kineticId, checkKineticInteractions],
  [11, codeXrId, checkCodeXrInteractions, 100],
  [12, havenId, checkHavenInteractions, 100],
  [13, refractId, checkRefractInteractions, 100],
  ...phaseAFlagshipIds.map((id, index): InteractionGate => [
    14 + index, id, (browser, artifact, _contract, proof) => checkPhaseAInteraction(id, browser, artifact, proof),
  ]),
];

async function main() {
  const initial = await readBaselines().then((snapshot) => ({ snapshot }), (error: unknown) => ({ error }));
  const scratch = await mkdtemp(path.join(tmpdir(), 'kaiwu-rebirth-gate-'));
  const environment: GateEnvironment = {
    repoRoot, scratch, chromePath: resolveLocalChromiumPath() ?? '', trustRootDir: path.join(scratch, 'proof-trust-root'),
  };
  const builds = new Map<FlagshipId, Promise<ArtifactInput>>();
  const offlineBuilds = new Map<FlagshipId, Promise<ArtifactInput>>();
  let browser: Browser | undefined;
  const total = 7 + interactionGates.length; // Gates 01–04 and 08–10 are shared across flagships.
  const attempted = new Set<number>();
  let passed = 0;
  function build(id: FlagshipId) {
    if (!builds.has(id)) builds.set(id, buildDualReact(loadFlagship(id).contract, scratch));
    return builds.get(id)!;
  }
  function offline(id: FlagshipId) {
    if (!offlineBuilds.has(id)) offlineBuilds.set(id, buildDualStandalone(loadFlagship(id).contract, scratch));
    return offlineBuilds.get(id)!;
  }
  async function getBrowser() {
    assert.ok(environment.chromePath, 'Local Chromium executable is required');
    return browser ??= await chromium.launch({ executablePath: environment.chromePath, headless: true,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  }
  async function closeBrowser() {
    if (!browser) return;
    const current = browser;
    browser = undefined;
    await current.close();
  }
  async function gate(number: number, check: () => string | Promise<string>) {
    assert.ok(number >= 1 && number <= total && !attempted.has(number), `Invalid or duplicate gate: ${number}`);
    attempted.add(number);
    const id = `VG-RB-${String(number).padStart(2, '0')}`;
    try {
      console.log(`[${id}] PASS ${await check()}`);
      passed++;
    } catch (error) {
      console.error(`[${id}] FAIL ${error instanceof Error ? error.stack : String(error)}`);
    }
  }
  try {
    await gate(2, checkSemantics);
    await gate(3, async () => {
      try {
        return await checkNarrative(environment, getBrowser);
      } finally {
        await closeBrowser();
      }
    });
    await gate(4, () => checkScaffolds(build));
    for (const [number, id, check, minimumDriftPx] of interactionGates) {
      await gate(number, async () => {
        await closeBrowser();
        const pair = await checkFlagshipPair(environment, id, await offline(id), await build(id));
        let offlineEvidence: string;
        let reactEvidence: string;
        try {
          const activeBrowser = await getBrowser();
          offlineEvidence = await check(activeBrowser, pair.offline.artifact, pair.contract, pair.offline.proof);
          reactEvidence = await check(activeBrowser, pair.react.artifact, pair.contract, pair.react.proof);
        } finally {
          await closeBrowser();
        }
        if (id === kineticId) assert.equal(reactEvidence, offlineEvidence, 'Code export differs across products');
        await checkLockedGeometry(environment, pair.contract, pair.offline.proof.witness.policyId, minimumDriftPx);
        await checkPublishedWitnesses(id, pair);
        return `${id} · dual Tier 2 replay and offline Ed25519 witnesses · locked drift rejected · ${offlineEvidence} / ${reactEvidence}`;
      });
    }
    await gate(8, () => checkMcp(environment));
    await gate(9, async () => {
      await requireReports();
      let version: string;
      try {
        version = (await getBrowser()).version();
      } finally {
        await closeBrowser();
      }
      const runIds = new Set<string>();
      for (const id of allFlagshipIds) {
        const runId = await checkBenchmark(environment, id, version);
        assert.match(runId ?? '', /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i, `${id} needs a current benchmark run`);
        runIds.add(runId!);
      }
      assert.equal(runIds.size, 1, `Run pnpm bench:dual for all ${allFlagshipIds.length} dual flagships in one invocation`);
      return `${allFlagshipIds.length} reports share one benchmark run ID and match the rebuilt hashes, three samples per variant and all budgets`;
    });
    await gate(10, async () => {
      const paths: string[] = [];
      const failures: string[] = [];
      for (const id of allFlagshipIds) {
        try {
          const activeBrowser = await getBrowser();
          paths.push(await captureFlagshipShots(environment, activeBrowser, id, loadFlagship(id).contract, await offline(id)));
        } catch (error) {
          failures.push(`${id}: ${String(error)}`);
        } finally {
          await closeBrowser();
        }
      }
      assert.deepEqual(failures, [], `Visual evidence failed. Available directories: ${paths.join(', ')}`);
      return `Five states for each of ${paths.length} flagships, with legacy comparisons where configured, verified and written to ${paths.join(', ')}`;
    });
  } finally {
    try {
      await closeBrowser();
    } finally {
      await rm(scratch, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
    }
  }
  await gate(1, async () => {
    if ('error' in initial) throw initial.error;
    assert.deepEqual(await readBaselines(), initial.snapshot);
    return `Three historical sources and ${allFlagshipIds.length} frozen HTML files matched before/after SHA-256 and Git baselines`;
  });
  console.log(`Rebirth gates: ${passed}/${total} PASSED`);
  if (passed !== total) process.exitCode = 1;
}

async function run(args: string[]) {
  if (!args.length) return main();
  if (args.length === 1 && args[0] === '--mcp-only') {
    const scratch = await mkdtemp(path.join(tmpdir(), 'kaiwu-rebirth-mcp-'));
    try {
      console.log('[MCP only]', await checkMcp({
        repoRoot, scratch, chromePath: '', trustRootDir: path.join(scratch, 'proof-trust-root'),
      }));
    } finally {
      await rm(scratch, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
    }
    return;
  }
  assert.deepEqual(args, ['--preflight'], 'Expected no arguments, --mcp-only or --preflight');
  return preflight();
}

void run(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
