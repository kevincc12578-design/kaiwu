import type { EUContractGraph } from './contract.js';
import { hashCanonical } from './hash.js';
import type { RuntimeObservation } from './witness.js';

export function computeVisualContractHash(contract: EUContractGraph): string {
  const { projectId, activeDomains, primaryBranch, recipeId, rootId, nodes, edges, atoms, opaqueArtifactRefs, unresolvedRegions } = contract;
  return hashCanonical({ projectId, activeDomains, primaryBranch, recipeId, rootId, nodes, edges, atoms, opaqueArtifactRefs, unresolvedRegions });
}

export function computeObservationCoreHash(observation: RuntimeObservation): string {
  const { observationHash, collectorAttestation, ...core } = observation;
  return hashCanonical(core);
}

export function collectorAttestationPayload(observation: RuntimeObservation, visualContractHash: string) {
  const { observationId, artifactHash, verifierRev, observedAt } = observation;
  const observationHash = observation.observationHash ?? computeObservationCoreHash(observation);
  return { observationId, observationHash, visualContractHash, artifactHash, verifierRev, observedAt };
}
