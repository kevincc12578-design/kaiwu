import { ScopedProofWitnessSchema, type EUContractGraph, type ScopedProofWitness } from '@kaiwu/core-contracts';
import { ensureTrustRoot, readTrustRootPublicKey, resolveTrustRootDir } from '@kaiwu/core-contracts/node-signing';
import { computeVisualContractHash, verifyWitness, type KernelEngine } from '@kaiwu/kernel';
import { createNodeSigningHooks, type NodeRevisionStore, type ReAdjudicate } from '@kaiwu/kernel/node-store';

type Snapshot = { contract: EUContractGraph; witness: ScopedProofWitness | null };

export function createWitnessAuthority(kernel: KernelEngine, trustRootOverride?: string) {
  const trustRootDir = resolveTrustRootDir(trustRootOverride);

  function verify(input: Omit<Parameters<typeof verifyWitness>[0], 'publicKeyPem'>) {
    const { publicKeyPem } = readTrustRootPublicKey(trustRootDir);
    return verifyWitness({ ...input, publicKeyPem });
  }

  function admit(input: Parameters<KernelEngine['admit']>[0]) {
    return kernel.admit({ ...input, ...createNodeSigningHooks(trustRootDir) });
  }

  async function readVerified(store: NodeRevisionStore, { contract, witness: saved }: Snapshot) {
    if (!saved?.witnessAttestation) return null;
    try {
      const witness = ScopedProofWitnessSchema.parse(saved);
      const observation = witness.observationHash
        ? await store.readObservationByHash(contract.projectId, witness.observationHash)
        : null;
      if (witness.baseObservationTier === 'tier2_full' && !observation) return null;
      return verify({ witness, contract, observation, artifactHash: witness.artifactHash }).ok
        ? { witness, observation }
        : null;
    } catch {
      return null;
    }
  }

  function reAdjudicate(previousContract: EUContractGraph): ReAdjudicate {
    return async (contract, observation, saved) => {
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
          visualReview: previous.visualReview,
          adjudicationTier: 'tier0_readjudicate',
          reusedObservationFromRev: previous.snapshotRevision,
        });
        return verify({ witness, contract, observation, artifactHash }).ok ? witness : null;
      } catch {
        return null;
      }
    };
  }

  return {
    trustRootDir,
    getKeyId: () => ensureTrustRoot(trustRootDir).keyId,
    admit,
    verify,
    readVerified,
    reAdjudicate,
  };
}
