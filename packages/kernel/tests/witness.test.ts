import { collectorAttestationPayload, computeObservationCoreHash, computeVisualContractHash, hashCanonical } from '@kaiwu/core-contracts';
import type { AdjudicatedWitness, EUContractGraph, RuntimeObservation } from '@kaiwu/core-contracts';
import { createUiuxDomainPack } from '@kaiwu/domain-uiux';
import { describe, expect, it } from 'vitest';
import { createKernel, verifyWitness } from '../src/index.js';
import { ARTIFACT, TIME, assumption, contract, observed, signedObservation, signingFixture } from './fixtures.js';

const kernel = createKernel([createUiuxDomainPack()]);

function project(): EUContractGraph {
  return { ...contract(), activeDomains: ['uiux'] };
}

function check(witness: AdjudicatedWitness, contract: EUContractGraph, observation?: RuntimeObservation) {
  return verifyWitness({ witness, contract, artifactHash: ARTIFACT, observation, publicKeyPem: signingFixture.publicKeyPem });
}

describe('offline witness verification', () => {
  it('accepts a signed, fully bound witness through the public kernel entry', () => {
    const graph = project();
    const observation = signedObservation(graph);
    const witness = kernel.admit({ contract: graph, artifactHash: ARTIFACT, observation, ...signingFixture });
    expect(witness).toMatchObject({
      schemaVersion: '3.6.0', engineering: 'PASS', visual: 'PENDING', admission: 'RELEASE_READY',
      permissions: { preview: true, stagingShare: true, productionExport: true },
    });
    expect(Object.isFrozen(witness.permissions)).toBe(true);
    expect(check(witness, graph, observation)).toEqual({ ok: true, errors: [] });
  });

  it('rejects edited observation metrics even when every unsigned digest matches', () => {
    const graph = project();
    const observation = signedObservation(graph);
    const witness = kernel.admit({ contract: graph, artifactHash: ARTIFACT, observation, ...signingFixture });
    observation.viewports[0]!.textNodeCount += 1;
    observation.observationHash = computeObservationCoreHash(observation);
    observation.collectorAttestation!.payloadHash = hashCanonical(collectorAttestationPayload(observation, computeVisualContractHash(graph)));
    const { witnessId, witnessAttestation, ...witnessCore } = {
      ...witness, observationHash: observation.observationHash, collectorAttestation: observation.collectorAttestation,
    };
    const editedId = hashCanonical({ witnessCore, observationHash: observation.observationHash });
    const edited = { ...witnessCore, witnessId: editedId, witnessAttestation: { ...witnessAttestation!, payloadHash: editedId } };
    const result = check(edited, graph, observation);
    const codes = result.errors.map(({ code }) => code);
    expect(result.ok).toBe(false);
    expect(codes).toContain('INVALID_COLLECTOR_SIGNATURE');
    expect(codes).not.toContain('WITNESS_ID_MISMATCH');
  });

  it.each(['permissions', 'admission'] as const)('rejects manually raised %s', (field) => {
    const graph = project();
    const observation = observed(graph);
    observation.astAudit.forbiddenPatternsFound = ['fixture audit failure'];
    const signed = signedObservation(graph, observation);
    const witness = kernel.admit({ contract: graph, artifactHash: ARTIFACT, observation: signed, ...signingFixture });
    expect(witness.admission).toBe('BLOCKED');
    expect(check(witness, graph, signed).ok).toBe(true);
    const edited = field === 'admission' ? { ...witness, admission: 'RELEASE_READY' as const } :
      { ...witness, permissions: { ...witness.permissions, productionExport: true } };
    expect(check(edited, graph, signed)).toMatchObject({
      ok: false, errors: expect.arrayContaining([expect.objectContaining({ code: 'VERDICT_OR_PERMISSION_MISMATCH' })]),
    });
  });

  it('leaves unsigned observations blocked even when their metrics would pass', () => {
    const graph = project();
    const witness = kernel.admit({ contract: graph, artifactHash: ARTIFACT, observation: observed(graph), ...signingFixture });
    expect(witness).toMatchObject({
      engineering: 'UNKNOWN', baseObservationTier: 'none', admission: 'BLOCKED',
      permissions: { preview: false, stagingShare: false, productionExport: false },
    });
  });

  it('requires observation bytes when the witness claims full runtime evidence', () => {
    const graph = project();
    const observation = signedObservation(graph);
    const witness = kernel.admit({ contract: graph, artifactHash: ARTIFACT, observation, ...signingFixture });
    expect(check(witness, graph)).toMatchObject({
      ok: false, errors: expect.arrayContaining([expect.objectContaining({ code: 'OBSERVATION_HASH_MISMATCH' })]),
    });
  });

  it('keeps signed editorial review independent of engineering and permits staging with open assumptions', () => {
    const graph = project();
    graph.assumptions = [assumption('stage')];
    const observation = signedObservation(graph);
    const witness = kernel.admit({
      contract: graph, artifactHash: ARTIFACT, observation, ...signingFixture,
      visualReview: {
        reviewId: 'review', status: 'SIGNED_OFF', artifactHash: ARTIFACT,
        visualContractHash: computeVisualContractHash(graph), reviewer: 'reviewer', reviewedAt: TIME, notes: '',
      },
    });
    expect(witness).toMatchObject({
      engineering: 'PASS', visual: 'SIGNED_OFF', admission: 'PROVISIONAL',
      permissions: { preview: true, stagingShare: true, productionExport: false },
    });
    expect(check(witness, graph, observation).ok).toBe(true);
  });
});
