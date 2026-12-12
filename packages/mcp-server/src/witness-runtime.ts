import { lstat, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import {
  ScopedProofWitnessSchema, type EUContractGraph, type ScopedProofWitness, type VisualReviewRecord,
} from '@kaiwu/core-contracts';
import { ensureTrustRoot, readTrustRootPublicKey, resolveTrustRootDir } from '@kaiwu/core-contracts/node-signing';
import { create3dDomainPack } from '@kaiwu/domain-3d';
import { createKitDomainPack } from '@kaiwu/domain-kit';
import { createMotionDomainPack } from '@kaiwu/domain-motion';
import { createUiuxDomainPack } from '@kaiwu/domain-uiux';
import { createVisualDomainPack } from '@kaiwu/domain-visual';
import { createWebDomainPack } from '@kaiwu/domain-web';
import { computeVisualContractHash, createKernel, verifyWitness, type KernelEngine } from '@kaiwu/kernel';
import { createNodeSigningHooks, type NodeRevisionStore, type ReAdjudicate } from '@kaiwu/kernel/node-store';
import { KaiwuRuntimeError } from './runtime.js';
import { WitnessBundleSchema } from './templates-support.js';

type Snapshot = { contract: EUContractGraph; witness: ScopedProofWitness | null };

export async function readWitnessBundleFile(bundlePath: string) {
  function assertLocal(filename: string) {
    if (process.platform === 'win32' && /^[\\/]{2}/.test(filename)) {
      throw new Error('Expected a local file.');
    }
  }
  try {
    assertLocal(bundlePath);
    const filename = path.resolve(bundlePath);
    if (!(await lstat(filename)).isFile()) throw new Error('Expected a regular file.');
    const resolved = await realpath(filename);
    assertLocal(resolved);
    return WitnessBundleSchema.parse(JSON.parse(await readFile(resolved, 'utf8')));
  } catch (error) {
    throw new KaiwuRuntimeError('INVALID_WITNESS_BUNDLE', 'Expected a local JSON file containing a Witness bundle.',
      error instanceof Error ? error.message : undefined);
  }
}

export function createWitnessKernel() {
  return createKernel([
    createUiuxDomainPack(), createWebDomainPack(), create3dDomainPack(), createKitDomainPack(),
    createVisualDomainPack(), createMotionDomainPack(),
  ]);
}

export function createWitnessAuthority(kernel: KernelEngine, trustRootOverride?: string) {
  const trustRootDir = resolveTrustRootDir(trustRootOverride);

  function verify(input: Omit<Parameters<typeof verifyWitness>[0], 'publicKeyPem'>) {
    const { publicKeyPem } = readTrustRootPublicKey(trustRootDir);
    return verifyWitness({ ...input, publicKeyPem });
  }

  function admit(input: Parameters<KernelEngine['admit']>[0]) {
    return kernel.admit({ ...input, ...createNodeSigningHooks(trustRootDir) });
  }

  async function readVerified(store: NodeRevisionStore, { contract, witness: saved }: Snapshot, expectedArtifactHash?: string) {
    if (!saved?.witnessAttestation) return null;
    try {
      const witness = ScopedProofWitnessSchema.parse(saved);
      const observation = witness.observationHash
        ? await store.readObservationByHash(contract.projectId, witness.observationHash)
        : null;
      if (witness.observationHash && !observation) return null;
      return verify({ witness, contract, observation, artifactHash: expectedArtifactHash ?? witness.artifactHash }).ok
        ? { witness, observation }
        : null;
    } catch {
      return null;
    }
  }

  function reAdjudicate(previousContract: EUContractGraph): ReAdjudicate {
    return async (contract, observation, saved, review?: VisualReviewRecord) => {
      if (!saved?.witnessAttestation || !observation?.collectorAttestation ||
          saved.visualContractHash !== computeVisualContractHash(contract) ||
          saved.observationHash !== observation.observationHash ||
          saved.artifactHash !== observation.artifactHash) return null;
      try {
        const previous = ScopedProofWitnessSchema.parse(saved);
        const artifactHash = previous.artifactHash;
        if (!verify({ witness: previous, contract: previousContract, observation, artifactHash }).ok) return null;
        const witness = admit({
          contract,
          observation,
          artifactHash,
          policyId: previous.policyId,
          visualReview: review ?? previous.visualReview,
          adjudicationTier: 'tier0_readjudicate',
          reusedObservationFromRev: previous.reusedObservationFromRev ?? previous.snapshotRevision,
        });
        return verify({ witness, contract, observation, artifactHash }).ok ? witness : null;
      } catch {
        return null;
      }
    };
  }

  return {
    trustRootDir,
    getKeyId(initialize = true) {
      if (!initialize) return readTrustRootPublicKey(trustRootDir).keyId;
      return ensureTrustRoot(trustRootDir).keyId;
    },
    admit,
    verify,
    readVerified,
    reAdjudicate,
  };
}
