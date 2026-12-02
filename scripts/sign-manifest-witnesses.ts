import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  DEFAULT_TEMPLATE_ROOT, loadTemplateManifestEntries, parseTemplateContract, readTemplateSource,
} from '../apps/workbench/server/v34-templates.js';
import { createWitnessAuthority, createWitnessKernel } from '../packages/mcp-server/src/witness-runtime.js';
import {
  buildDualReact, buildDualStandalone, collectArtifactProof, requireEquivalentReplay,
} from './dual-artifact-evidence.js';

async function publishJson(filename: string, data: unknown) {
  const temporary = `${filename}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(data, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
    await rename(temporary, filename);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function main() {
  const manifestPath = path.join(DEFAULT_TEMPLATE_ROOT, 'manifest.json');
  const original = await readFile(manifestPath, 'utf8');
  const manifest = JSON.parse(original) as { templates: Array<{ projectId: string; witnessFile?: string | null }> };
  const dualEntries = loadTemplateManifestEntries().filter((entry) => entry.format === 'v36-dual');
  assert.ok(dualEntries.length, 'No v36-dual template entries to sign');
  const kernel = createWitnessKernel();
  kernel.assertIntegrity();
  const authority = createWitnessAuthority(kernel);
  const scratch = await mkdtemp(path.join(tmpdir(), 'kaiwu-manifest-witnesses-'));
  try {
    const collected = [];
    for (const entry of dualEntries) {
      const { contentDigest, contractJson } = readTemplateSource(entry);
      const contract = parseTemplateContract(entry, contractJson);
      const policyId = entry.tier === 'chief_flagship' ? 'flagship_strict_v36' : 'standard_v36';
      const offline = await collectArtifactProof(authority, contract, await buildDualStandalone(contract, scratch), { policyId });
      const react = await collectArtifactProof(authority, contract, await buildDualReact(contract, scratch), { policyId });
      requireEquivalentReplay(contract, offline, react);
      collected.push({ entry, contentDigest, bundle: { contract, ...offline, react } });
    }

    // Validate all inputs again before publishing output files, which do not participate in the source digest.
    assert.equal(await readFile(manifestPath, 'utf8'), original, 'Manifest changed while collecting proofs');
    for (const { entry, contentDigest } of collected) {
      assert.equal(readTemplateSource(entry).contentDigest, contentDigest, `Source changed while signing ${entry.projectId}`);
    }
    for (const { entry, bundle } of collected) {
      const filename = 'witness.json';
      await publishJson(path.join(DEFAULT_TEMPLATE_ROOT, entry.projectId, filename), bundle);
      manifest.templates.find(({ projectId }) => projectId === entry.projectId)!.witnessFile = filename;
      console.log(`[PASS] ${entry.projectId} · two Tier 2 proofs · ${bundle.witness.witnessAttestation?.keyId}`);
    }
    assert.equal(await readFile(manifestPath, 'utf8'), original, 'Manifest changed while publishing proofs');
    await publishJson(manifestPath, manifest);
  } finally {
    await rm(scratch, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
