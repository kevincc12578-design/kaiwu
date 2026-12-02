import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, realpath, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { renderDualStandalone } from '../apps/workbench/server/dual-project-runner.js';
import { compileProjectScaffold } from '../packages/compiler/src/index.js';
import type {
  AdjudicatedWitness, EUContractGraph, PolicyId, ProbeCapability, RuntimeObservation,
} from '../packages/core-contracts/src/index.js';
import { hashArtifactDirectory } from '../packages/mcp-server/src/runtime.js';
import { createWitnessAuthority } from '../packages/mcp-server/src/witness-runtime.js';
import { createVerifierRunner } from '../packages/verifier/src/index.js';

const run = promisify(execFile);
export const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const workspaceModules = ['', 'apps/workbench', 'packages/compiler', 'packages/registry']
  .map((pkg) => path.join(repoRoot, pkg, 'node_modules'));

export interface ArtifactInput {
  artifactDir: string;
  artifactHash: string;
  sourceDir?: string;
}

export interface ArtifactProof {
  artifactHash: string;
  witness: AdjudicatedWitness;
  observation: RuntimeObservation;
}

export async function writeStandalone(scratch: string, html: string, artifactHash: string): Promise<ArtifactInput> {
  const artifactDir = await mkdtemp(path.join(scratch, 'standalone-'));
  await writeFile(path.join(artifactDir, 'index.html'), html, 'utf8');
  return { artifactDir, artifactHash, sourceDir: artifactDir };
}

export async function buildDualStandalone(contract: EUContractGraph, scratch: string) {
  const { html, artifactHash } = await renderDualStandalone(contract);
  return writeStandalone(scratch, html, artifactHash);
}

async function linkScaffoldDependencies(sourceDir: string, packageJson: string) {
  const { dependencies, devDependencies } = JSON.parse(packageJson) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  for (const name of Object.keys({ ...dependencies, ...devDependencies })) {
    assert.match(name, /^(?:@[\w.-]+\/)?[\w.-]+$/, `Invalid package dependency ${name}`);
    assert.ok(!name.startsWith('@kaiwu/'), `Detached scaffold declares workspace dependency ${name}`);
    const matches = await Promise.allSettled(workspaceModules.map((dir) => realpath(path.join(dir, name))));
    const installed = matches.find((match) => match.status === 'fulfilled');
    assert.ok(installed, `Scaffold dependency ${name} is missing from the installed workspace.`);
    const link = path.join(sourceDir, 'node_modules', name);
    await mkdir(path.dirname(link), { recursive: true });
    await symlink(installed.value, link, process.platform === 'win32' ? 'junction' : 'dir');
  }
}

export async function buildDualReact(contract: EUContractGraph, scratch: string): Promise<ArtifactInput> {
  const src = await compileProjectScaffold(contract, { includeBridge: false });
  const sourceDir = await mkdtemp(path.join(scratch, 'react-'));
  const manifest = src.files.find((file) => file.path === 'package.json');
  assert.ok(manifest, 'Exported scaffold is missing package.json');
  for (const file of src.files) {
    const fullPath = path.resolve(sourceDir, file.path);
    const relative = path.relative(sourceDir, fullPath);
    assert.ok(relative && !relative.startsWith('..') && !path.isAbsolute(relative), `Escaped scaffold path ${file.path}`);
    assert.doesNotMatch(file.path + '\n' + file.content,
      /\bfrom\s*['"]@kaiwu\/|@kaiwu\/(?:core-contracts|kernel|verifier|workbench)|KAIWU\/INIT|kaiwu-bootstrap|preview-bridge|node:crypto|node:fs/,
      `Editor or contract runtime leaked into ${file.path}`);
    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, file.content, 'utf8');
  }
  await linkScaffoldDependencies(sourceDir, manifest.content);
  const modules = path.join(sourceDir, 'node_modules');
  const execOptions = { cwd: sourceDir, timeout: 90_000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 };
  await run(process.execPath, [path.join(modules, 'typescript', 'bin', 'tsc'), '--noEmit'], execOptions);
  await run(process.execPath, [path.join(modules, 'vite', 'bin', 'vite.js'), 'build'], execOptions);
  const artifactDir = path.join(sourceDir, 'dist');
  return { artifactDir, artifactHash: await hashArtifactDirectory(artifactDir), sourceDir };
}

export async function collectArtifactProof(
  authority: ReturnType<typeof createWitnessAuthority>, contract: EUContractGraph, artifact: ArtifactInput,
  options: {
    executablePath?: string;
    policyId?: PolicyId;
    shotsDir?: string;
    selectedProbes?: ProbeCapability[];
    baseObservation?: RuntimeObservation;
  } = {},
): Promise<ArtifactProof> {
  const { policyId = 'standard_v36', ...verifierOptions } = options;
  const { artifactHash } = artifact;
  const observation = await createVerifierRunner().runIsolated({
    contract, ...artifact, ...verifierOptions, trustRootDir: authority.trustRootDir, timeoutMs: 90_000,
    includeKitSliderExtremes: contract.activeDomains.includes('kit'),
  });
  assert.ok(observation.collectorAttestation, JSON.stringify({
    missingProbes: observation.missingProbes, consoleErrors: observation.consoleErrors,
  }));
  const witness = authority.admit({
    contract, artifactHash, observation, policyId,
    adjudicationTier: observation.reusedProbes?.length ? 'tier1_partial' : 'tier2_full',
  });
  const checked = authority.verify({ witness, contract, artifactHash, observation, expectedPolicyId: policyId });
  assert.equal(checked.ok, true, JSON.stringify(checked.errors));
  return { artifactHash, observation, witness };
}

export function requireFullPass(proof: ArtifactProof) {
  const { witness, observation } = proof;
  assert.equal(witness.engineering, 'PASS', JSON.stringify(witness.ruleResults.filter((r) =>
    r.verdict === 'FAIL' || r.verdict === 'UNKNOWN')));
  assert.equal(witness.adjudicationTier, 'tier2_full');
  assert.equal(witness.baseObservationTier, 'tier2_full');
  assert.deepEqual(observation.consoleErrors, []);
  assert.deepEqual(observation.externalRequestsBlocked, []);
  for (const probe of ['visual-composition', 'visual-contrast', 'locked-geometry']) {
    assert.ok(observation.executedProbes.includes(probe) && !observation.missingProbes.includes(probe), `Missing Tier 2 probe: ${probe}`);
  }
  for (const ruleId of ['V-01', 'V-02', 'V-03']) {
    assert.equal(witness.ruleResults.find((rule) => rule.ruleId === ruleId)?.verdict, 'PASS', ruleId);
  }
}

export function requireEquivalentReplay(contract: EUContractGraph, offline: ArtifactProof, react: ArtifactProof) {
  requireFullPass(offline);
  requireFullPass(react);
  const plannedEdges = contract.edges.filter((edge) => edge.replayPlan?.steps.length);
  assert.ok(plannedEdges.length >= 2, 'Expected at least two contractual replay plans');
  for (const edge of plannedEdges) {
    const from = (proof: ArtifactProof) => proof.observation.interactions.find(({ edgeId }) => edgeId === edge.edgeId);
    const replay = from(offline);
    assert.ok(replay?.executed && replay.passed, JSON.stringify(replay));
    assert.equal(replay.metrics.stepsPassed, edge.replayPlan!.steps.length);
    assert.deepEqual(from(react), replay, `Replay differs for ${edge.edgeId}`);
  }
  const outcomes = (proof: ArtifactProof) => proof.observation.interactions
    .map(({ edgeId, edgeType, executed, passed }) => ({ edgeId, edgeType, executed, passed }))
    .sort((a, b) => a.edgeId.localeCompare(b.edgeId));
  assert.deepEqual(outcomes(offline), outcomes(react));
  assert.deepEqual(
    offline.witness.ruleResults.map(({ ruleId, verdict }) => [ruleId, verdict]),
    react.witness.ruleResults.map(({ ruleId, verdict }) => [ruleId, verdict]),
  );
}
