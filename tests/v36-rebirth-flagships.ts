import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createRealWorkbenchBackend, startWorkbenchServers } from '../apps/workbench/server/index.js';
import { DEFAULT_TEMPLATE_ROOT, getTemplateManifestEntry, parseTemplateContract, readTemplateSource } from '../apps/workbench/server/v34-templates.js';
import { EUContractGraphSchema, RuntimeObservationSchema, ScopedProofWitnessSchema, SESSION_HEADER_NAME, type EUContractGraph, type PolicyId } from '../packages/core-contracts/src/index.js';
import { createWitnessAuthority, createWitnessKernel } from '../packages/mcp-server/src/witness-runtime.js';
import { createVerifierRunner } from '../packages/verifier/src/index.js';
import { collectArtifactProof, requireEquivalentReplay, type ArtifactInput, type ArtifactProof } from '../scripts/dual-artifact-evidence.js';
import type { GateEnvironment } from './v36-gate-entrypoints.js';
import { assertInternalResources } from './v36-phase2-browser.js';
import { flagshipIds } from './v36-phase2-flagships.js';
import { editFor } from './v36-wave34-workbench.js';

export const [veltrixId, talmoId] = flagshipIds;
export const edithId = 'flagship-edith-monitor';
export const quadrupoleId = 'flagship-quadrupole-field';
export const kineticId = 'flagship-kinetic-loaders-18';
export const codeXrId = 'v34-code-xr';
export const havenId = 'v34-haven-admin';
export const refractId = 'v34-refract-crm';
export const rebuiltFlagshipIds = [edithId, quadrupoleId, kineticId] as const;
export const batch2FlagshipIds = [codeXrId, havenId, refractId] as const;
export const phaseAFlagshipIds = [
  'v34-defined-aurora', 'flagship-kevin-fde', 'flagship-atelier-os', 'flagship-kinetix-studio',
  'flagship-spatial-editorial', 'flagship-scrolltide-3d', 'v34-ui-moments-36',
] as const;
export type PhaseAFlagshipId = typeof phaseAFlagshipIds[number];
export const phaseBFlagshipIds = [
  'v34-linear-workspace', 'v34-screen-studio', 'v34-family-fluid',
  'v34-poolsuite-os', 'v34-axiom-hud', 'v34-resend-dev',
  'v34-raycast-cmd', 'v34-nothing-dot', 'v34-rauno-craft',
] as const;
export const phaseCFlagshipIds = [
  'v34-amie-collab', 'v34-weeksync-paper', 'v34-daylight-eink', 'v34-knob-hardware',
  'v34-nogood-brutal', 'fluxbeam-kinetix', 'v34-data-charts-12', 'v34-live-activities',
] as const;
export const allFlagshipIds = [
  ...flagshipIds, ...rebuiltFlagshipIds, ...batch2FlagshipIds,
  ...phaseAFlagshipIds, ...phaseBFlagshipIds, ...phaseCFlagshipIds,
] as const;
export type FlagshipId = typeof allFlagshipIds[number];

const ruleCounts: Record<FlagshipId, number> = {
  [veltrixId]: 12, [talmoId]: 12, [edithId]: 12, [quadrupoleId]: 18, [kineticId]: 14,
  [codeXrId]: 12, [havenId]: 12, [refractId]: 12,
  'v34-defined-aurora': 18, 'flagship-kevin-fde': 18, 'flagship-atelier-os': 12, 'flagship-kinetix-studio': 12,
  'flagship-spatial-editorial': 18, 'flagship-scrolltide-3d': 14, 'v34-ui-moments-36': 14,
  'v34-linear-workspace': 12, 'v34-screen-studio': 12, 'v34-family-fluid': 12,
  'v34-poolsuite-os': 12, 'v34-axiom-hud': 12, 'v34-resend-dev': 12,
  'v34-raycast-cmd': 12, 'v34-nothing-dot': 12, 'v34-rauno-craft': 12,
  'v34-amie-collab': 12, 'v34-weeksync-paper': 12, 'v34-daylight-eink': 12,
  'v34-knob-hardware': 14, 'v34-nogood-brutal': 14, 'fluxbeam-kinetix': 12,
  'v34-data-charts-12': 14, 'v34-live-activities': 14,
};

export function loadFlagship(id: FlagshipId) {
  const entry = getTemplateManifestEntry(id);
  assert.equal(entry?.format, 'v36-dual', `${id} is not a v36-dual template`);
  assert.equal(entry.passedRules, ruleCounts[id], `${id} has a stale passed-rule count`);
  assert.equal(entry.totalRules, ruleCounts[id], `${id} has a stale active-rule count`);
  const contract = parseTemplateContract(entry, readTemplateSource(entry).contractJson);
  const { evidence: _evidence, ...atomSections } = contract.atoms;
  const tokenCount = Object.values(atomSections).flatMap((section) => Object.values(section)).filter(({ cssVar }) => cssVar).length;
  assert.equal(entry.euCount, contract.nodes.length, `${id} has a stale EU count`);
  assert.equal(entry.tokenCount, tokenCount, `${id} has a stale CSS token count`);
  const policyId = entry.tier === 'chief_flagship' ? 'flagship_strict_v36' : 'standard_v36';
  return { entry, contract, policyId } as const;
}

function checkRuleCount(proof: ArtifactProof, id: FlagshipId) {
  const { totalActive, notApplicable, passed } = proof.witness.summary;
  assert.equal(totalActive - notApplicable, ruleCounts[id], id);
  assert.equal(passed, ruleCounts[id], id);
}

export async function checkFlagshipPair(environment: GateEnvironment, id: FlagshipId, offline: ArtifactInput, react: ArtifactInput) {
  const { contract, policyId } = loadFlagship(id);
  const html = await readFile(path.join(offline.artifactDir, 'index.html'), 'utf8');
  assertInternalResources(html);
  const kernel = createWitnessKernel();
  const authority = createWitnessAuthority(kernel, environment.trustRootDir);
  const options = { policyId, executablePath: environment.chromePath };
  const offlineProof = await collectArtifactProof(authority, contract, offline, options);
  const reactProof = await collectArtifactProof(authority, contract, react, options);
  requireEquivalentReplay(contract, offlineProof, reactProof);
  assert.ok(contract.edges.filter(({ replayPlan }) => replayPlan?.steps.length).length >= 4, `${id} needs four executable replay plans`);
  checkRuleCount(offlineProof, id);
  checkRuleCount(reactProof, id);
  return { contract, offline: { artifact: offline, proof: offlineProof }, react: { artifact: react, proof: reactProof } };
}

export async function checkPublishedWitnesses(id: FlagshipId, pair: Awaited<ReturnType<typeof checkFlagshipPair>>) {
  const { entry, policyId } = loadFlagship(id);
  const { contract } = pair;
  assert.equal(entry.witnessFile, 'witness.json', `Sign the manifest proof for ${id}`);
  const published = JSON.parse(await readFile(path.join(DEFAULT_TEMPLATE_ROOT, id, entry.witnessFile), 'utf8'));
  assert.deepEqual(EUContractGraphSchema.parse(published.contract), contract, `${id} witness contract is stale`);
  const manifestAuthority = createWitnessAuthority(createWitnessKernel());
  function verifyPublished(value: unknown, artifact: ArtifactInput, fresh: ArtifactProof): ArtifactProof {
    assert.ok(value && typeof value === 'object');
    const data = value as Record<string, unknown>;
    const witness = ScopedProofWitnessSchema.parse(data.witness);
    const observation = RuntimeObservationSchema.parse(data.observation);
    assert.equal(data.artifactHash, artifact.artifactHash, `${id} published witness refers to a different artifact`);
    assert.equal(witness.witnessAttestation?.algorithm, 'Ed25519');
    const result = manifestAuthority.verify({ contract, witness, observation, artifactHash: artifact.artifactHash, expectedPolicyId: policyId });
    assert.equal(result.ok, true, JSON.stringify(result.errors));
    const proof = { witness, observation, artifactHash: artifact.artifactHash };
    checkRuleCount(proof, id);
    requireEquivalentReplay(contract, proof, fresh);
    return proof;
  }
  requireEquivalentReplay(contract,
    verifyPublished(published, pair.offline.artifact, pair.offline.proof),
    verifyPublished(published.react, pair.react.artifact, pair.react.proof));
}

export async function checkLockedGeometry(environment: GateEnvironment, contract: EUContractGraph, policyId: PolicyId, minimumDriftPx = 0.5) {
  const locks = contract.nodes.filter(({ rendered, mutable }) => rendered && mutable === 'LOCKED');
  assert.ok(locks.length >= 2);
  const nodes = new Map(contract.nodes.map((node) => [node.id, node]));
  const lockIds = new Set(locks.map(({ id }) => id));
  // Choose a real rendered ancestor whose layout can move a locked descendant through CSS.
  const parent = locks.map((lock) => {
    let ancestor = nodes.get(lock.parentId ?? '');
    while (ancestor && (!ancestor.rendered || ancestor.mutable === 'LOCKED')) ancestor = nodes.get(ancestor.parentId ?? '');
    return ancestor;
  }).find(Boolean);
  assert.ok(parent, `${contract.projectId} is missing a patchable ancestor of a locked EU`);
  const verifier = createVerifierRunner();
  const backendOptions = {
    dataDir: path.join(environment.scratch, `locked-${contract.projectId}`), trustRootDir: environment.trustRootDir,
    verifier: { ...verifier, runIsolated(input: Parameters<typeof verifier.runIsolated>[0]) {
      return verifier.runIsolated({ ...input, executablePath: environment.chromePath, timeoutMs: 90_000 });
    } },
  };
  const running = await startWorkbenchServers({ controlPort: 0, previewPort: 0, deps: createRealWorkbenchBackend(backendOptions) });
  try {
    const controlPort = Number(new URL(running.controlUrl).port);
    const previewPort = Number(new URL(running.previewOrigin).port);
    assert.ok(controlPort > 0 && previewPort > 0 && controlPort !== previewPort);
    const projectRoute = `${running.controlUrl}/api/v1/projects/${contract.projectId}`;
    const headers = { [SESSION_HEADER_NAME]: running.sessionToken, origin: running.controlUrl, 'content-type': 'application/json' };
    const preview = `${running.previewOrigin}/preview/${contract.projectId}`;
    const verified = await fetch(`${projectRoute}/verify`, { method: 'POST', headers, body: JSON.stringify({ forceRebuild: true, policyId }) });
    const before = await verified.json();
    assert.equal(verified.status, 200, JSON.stringify(before.error));
    assert.equal(before.data.witness.engineering, 'PASS');
    assert.equal(before.data.witness.policyId, policyId);
    assert.equal(before.data.witnessVerifiedOffline, true);
    const baseline = await fetch(preview, { method: 'HEAD' });
    const artifactHash = baseline.headers.get('x-kaiwu-artifact-hash');
    assert.equal(baseline.status, 200);
    assert.ok(artifactHash);

    const rejected = await fetch(`${projectRoute}/patch`, { method: 'POST', headers, body: JSON.stringify(editFor(contract, {
      writeSet: [parent.id], stylePatches: [{ targetEuId: parent.id, css: ':scope { margin-block-start: 140px; }' }],
    })) });
    const failure = await rejected.json();
    assert.equal(rejected.status, 422, JSON.stringify(failure));
    assert.equal(failure.error.code, 'LOCKED_GEOMETRY_DRIFT');
    assert.ok(failure.error.details.drifts.some(({ code, euId, deltaPx }: { code: string; euId: string; deltaPx: number }) =>
      code === 'LOCKED_RECT_DRIFT' && lockIds.has(euId) && deltaPx > minimumDriftPx), JSON.stringify(failure.error.details));
    const persisted = await createRealWorkbenchBackend(backendOptions).getProject(contract.projectId);
    assert.deepEqual(persisted?.contract, contract);
    assert.equal(persisted?.latestWitness?.witnessId, before.data.witness.witnessId);
    assert.equal((await fetch(preview, { method: 'HEAD' })).headers.get('x-kaiwu-artifact-hash'), artifactHash);
  } finally {
    await running.close();
  }
}
