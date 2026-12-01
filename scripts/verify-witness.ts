import { readFile } from 'node:fs/promises';
import type { EUContractGraph, RuntimeObservation, ScopedProofWitness } from '../packages/core-contracts/src/index.js';
import { readTrustRootPublicKey } from '../packages/core-contracts/src/node-signing.js';
import { verifyWitness } from '../packages/kernel/src/index.js';

interface WitnessBundle {
  witness: ScopedProofWitness;
  contract: EUContractGraph;
  artifactHash: string;
  observation?: RuntimeObservation | null;
}

async function main() {
  const [file, ...extra] = process.argv.slice(2);
  if (!file || extra.length) throw new Error('Usage: pnpm verify:witness <bundle.json>');
  const bundle = JSON.parse(await readFile(file, 'utf8')) as WitnessBundle | null;
  if (!bundle || !bundle.witness || !bundle.contract || typeof bundle.artifactHash !== 'string') {
    throw new Error('Bundle requires witness, contract, and artifactHash.');
  }
  const key = readTrustRootPublicKey();
  const result = verifyWitness({
    witness: bundle.witness,
    contract: bundle.contract,
    artifactHash: bundle.artifactHash,
    observation: bundle.observation,
    publicKeyPem: key.publicKeyPem,
  });
  for (const error of result.errors) console.error(`[FAIL ${error.code}] ${error.detail}`);
  if (!result.ok) {
    process.exitCode = 1;
    return;
  }
  console.log(`[PASS] Witness ${bundle.witness.witnessId} · ${bundle.witness.projectId} · Ed25519 ${key.keyId}`);
  console.log(`[PASS] Contract, artifact, admission and permissions · ${bundle.witness.policyId}`);
  if (bundle.witness.collectorAttestation) console.log('[PASS] Collector attestation');
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
