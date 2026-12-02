import { collectorAttestationPayload, computeObservationCoreHash, computeVisualContractHash, hashCanonical } from '@kaiwu/core-contracts';
import type { AdjudicatedWitness, DomainPack, EUContractGraph, RegisteredRule, RuntimeObservation } from '@kaiwu/core-contracts';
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

  it('signs partial probe provenance and prevents type changes that raise export permissions', () => {
    const graph = project();
    const raw = {
      ...observed(graph), reusedProbes: ['fsm-replay', 'keyboard-focus'], reusedFromObservationHash: hashCanonical('full parent'),
    };
    raw.executedProbes = raw.executedProbes.filter((probe) => !raw.reusedProbes.includes(probe));
    const observation = signedObservation(graph, raw);
    const input = { contract: graph, artifactHash: ARTIFACT, observation, ...signingFixture };
    const partial = kernel.admit({ ...input, adjudicationTier: 'tier1_partial' });
    expect(partial.ruleResults.filter(({ verdict }) => verdict === 'UNKNOWN')).toEqual([]);
    expect(partial).toMatchObject({
      engineering: 'PASS', permissions: { productionExport: false },
      reusedProbes: raw.reusedProbes, parentObservationHash: raw.reusedFromObservationHash,
    });
    expect(check(partial, graph, observation).ok).toBe(true);
    expect(check({ ...partial, permissions: { ...partial.permissions, productionExport: true } }, graph, observation).errors)
      .toContainEqual(expect.objectContaining({ code: 'VERDICT_OR_PERMISSION_MISMATCH' }));
    expect(kernel.admit(input).permissions.productionExport).toBe(false);
    expect(check({ ...partial, adjudicationTier: 'tier2_full' }, graph, observation).errors)
      .toContainEqual(expect.objectContaining({ code: 'OBSERVATION_HASH_MISMATCH' }));
    expect(check({ ...partial, reusedProbes: [] }, graph, observation).errors)
      .toContainEqual(expect.objectContaining({ code: 'OBSERVATION_HASH_MISMATCH' }));
  });

  it('requires fresh proof for probes that Tier 1 must rerun', () => {
    const graph = project();
    const raw = {
      ...observed(graph), reusedProbes: ['static-ast'], reusedFromObservationHash: hashCanonical('full parent'),
    };
    const observation = signedObservation(graph, raw);
    expect(kernel.admit({
      contract: graph, artifactHash: ARTIFACT, observation, adjudicationTier: 'tier1_partial', ...signingFixture,
    })).toMatchObject({ engineering: 'UNKNOWN', permissions: { productionExport: false } });
  });

  it('authenticates contrast, lock sentinels, and screenshot records as observation data', () => {
    const graph = project();
    const raw = observed(graph);
    raw.executedProbes.push('visual-contrast', 'locked-geometry');
    raw.visualContrast = { checkedNodes: 1, minObservedRatio: 5, violations: [] };
    raw.lockedGeometry = [{
      viewport: '1440x900', docWidth: 1440, docHeight: 900,
      lockedNodes: [{ euId: 'nav', rect: { x: 0, y: 0, width: 40, height: 20 }, styleSignature: 'style', hitTestable: true }],
      scrollAnchors: [], proxies: [], sentinelDigest: hashCanonical('sentinel'),
    }];
    raw.visualShots = [{ label: 'desktop', file: 'desktop.png', sha256: hashCanonical('image') }];
    const observation = signedObservation(graph, raw);
    const witness = kernel.admit({ contract: graph, artifactHash: ARTIFACT, observation, ...signingFixture });
    expect(check(witness, graph, observation)).toEqual({ ok: true, errors: [] });
    observation.lockedGeometry![0]!.lockedNodes[0]!.hitTestable = false;
    expect(check(witness, graph, observation).errors).toContainEqual(expect.objectContaining({ code: 'OBSERVATION_HASH_MISMATCH' }));
  });
});

function visualFixturePack(): DomainPack {
  const rule: RegisteredRule = {
    ruleId: 'V-01', domain: 'visual', name: 'Fixture composition', description: 'Read composition limits for this branch.',
    thresholds: { max_header_ratio: 1, max_first_fold_doc_ratio: 50 },
    declaredThresholdKeys: ['max_header_ratio', 'max_first_fold_doc_ratio'],
    severity: 'BLOCKER', requiresRuntimeObservation: true, requiredProbes: ['visual-composition'],
    evaluate: ({ observation, thresholds }) => {
      const headerLimit = Number(thresholds.max_header_ratio);
      const docLimit = Number(thresholds.max_first_fold_doc_ratio);
      const measurement = observation?.visualComposition?.[0];
      const verdict = !measurement ? 'UNKNOWN'
        : measurement.headerRatio <= headerLimit && measurement.firstFoldDocRatio <= docLimit ? 'PASS' : 'FAIL';
      return { verdict, metric: `${headerLimit}/${docLimit}`, detail: 'Fixture composition', violatedNodeIds: [] };
    },
  };
  return {
    id: 'visual', name: 'Visual fixture', branch: 'APP_WORKBENCH', version: 'fixture',
    atomSectionsRequired: [], slotSchemas: [], requiredProbes: ['visual-composition'], falsifiers: [],
    rules: [rule, ...['V-02', 'V-03'].map((ruleId): RegisteredRule => ({
      ...rule, ruleId, thresholds: {}, declaredThresholdKeys: [], requiresRuntimeObservation: false, requiredProbes: [],
      evaluate: () => ({ verdict: 'NOT_APPLICABLE', metric: '', detail: 'Fixture rule', violatedNodeIds: [] }),
    }))],
  };
}

describe('visual domain admission', () => {
  it('uses policy budgets by branch and requires all three rules during offline verification', () => {
    const gate = createKernel([visualFixturePack()]);
    for (const [primaryBranch, expectations] of [
      ['APP_WORKBENCH', [['PASS', '0.1/1.45'], ['FAIL', '0.1/1.25']]],
      ['NARRATIVE_SITE', [['PASS', '0.25/25'], ['PASS', '0.25/25']]],
    ] as const) {
      const graph: EUContractGraph = { ...contract(), activeDomains: ['visual'], primaryBranch };
      const raw = observed(graph);
      raw.executedProbes.push('visual-composition');
      raw.visualComposition = [{
        viewport: '1440x900', viewportHeight: 900, docHeight: 1215, headerHeight: 81,
        headerRatio: 0.09, firstFoldDocRatio: 1.35, clippedTextEuIds: [], zeroSizeInteractiveCount: 0,
      }];
      const observation = signedObservation(graph, raw);
      for (const [index, policyId] of (['standard_v36', 'flagship_strict_v36'] as const).entries()) {
        const witness = gate.admit({ contract: graph, artifactHash: ARTIFACT, observation, policyId, ...signingFixture });
        const [verdict, metric] = expectations[index]!;
        expect(witness.ruleResults.find(({ ruleId }) => ruleId === 'V-01')).toMatchObject({ verdict, metric });
        expect(witness.ruleResults.find(({ ruleId }) => ruleId === 'GN-02')?.verdict).toBe('PASS');
        expect(check(witness, graph, observation).ok).toBe(true);
        const incomplete = { ...witness, ruleResults: witness.ruleResults.filter(({ ruleId }) => ruleId !== 'V-03') };
        expect(check(incomplete, graph, observation).errors).toContainEqual(expect.objectContaining({ code: 'SUMMARY_MISMATCH' }));
      }
    }
  });
});
