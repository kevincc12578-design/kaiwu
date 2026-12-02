import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, open, readFile, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import {
  DEFAULT_TEMPLATE_ROOT, loadTemplateManifestEntries, parseTemplateContract, readTemplateSource,
} from '../apps/workbench/server/v34-templates.js';
import { createWitnessAuthority, createWitnessKernel } from '../packages/mcp-server/src/witness-runtime.js';
import {
  buildDualReact, buildDualStandalone, collectArtifactProof, requireEquivalentReplay,
} from './dual-artifact-evidence.js';

async function publishJson(filename: string, data: unknown, expectedContents?: string) {
  // A shared pending filename serializes the manifest comparison and replacement across signers.
  const temporary = expectedContents === undefined ? `${filename}.${randomUUID()}.tmp` : `${filename}.lock`;
  const writer = await open(temporary, 'wx');
  try {
    try {
      await writer.writeFile(JSON.stringify(data, null, 2) + '\n', 'utf8');
    } finally {
      await writer.close();
    }
    if (expectedContents !== undefined) {
      assert.equal(await readFile(filename, 'utf8'), expectedContents, 'Manifest changed while publishing proofs');
    }
    await rename(temporary, filename);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

async function main() {
  const { values } = parseArgs({ options: { project: { type: 'string' } } });
  const manifestPath = path.join(DEFAULT_TEMPLATE_ROOT, 'manifest.json');
  const original = await readFile(manifestPath, 'utf8');
  const manifest = JSON.parse(original) as { templates: Array<{ projectId: string; witnessFile?: string | null }> };
  const entries = loadTemplateManifestEntries();
  const requested = values.project?.split(',').map((id) => id.trim());
  const dualEntries = requested === undefined
    ? entries.filter((entry) => entry.format === 'v36-dual')
    : [...new Set(requested)].map((id) => {
      assert.ok(id, '--project requires a non-empty ID for each comma-separated entry');
      const entry = entries.find(({ projectId }) => projectId === id);
      assert.ok(entry, `Unknown template: ${id}`);
      assert.equal(entry.format, 'v36-dual', `Not a v36-dual template: ${id}`);
      return entry;
    });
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
    }
    await publishJson(manifestPath, manifest, original);
    for (const { entry, bundle } of collected) {
      console.log(`[PASS] ${entry.projectId} · two Tier 2 proofs · ${bundle.witness.witnessAttestation?.keyId}`);
    }
  } finally {
    await rm(scratch, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
