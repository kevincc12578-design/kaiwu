import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hashCanonical, sha256Hex } from '@kaiwu/core-contracts';
import type { VisualReviewRecord } from '@kaiwu/core-contracts';
import { createUiuxDomainPack } from '@kaiwu/domain-uiux';
import { describe, expect, it } from 'vitest';
import { computeVisualContractHash, createKernel, verifyWitness } from '../src/index.js';
import { createNodeRevisionStore } from '../src/node-store.js';
import type { NodeRevisionStore } from '../src/node-store.js';
import { ARTIFACT, TIME, assumption, contract, observed, signedObservation, signingFixture } from './fixtures.js';

const kernel = createKernel([createUiuxDomainPack()]);
const project = () => ({ ...contract(), activeDomains: ['uiux' as const] });

async function withStore(run: (store: NodeRevisionStore, root: string) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), 'kaiwu-revision-store-'));
  try {
    await run(createNodeRevisionStore(root), root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

describe('observation persistence and approval', () => {
  it('writes observation snapshots once and rejects a content mismatch', () => withStore(async (store, root) => {
    const graph = project();
    const observation = signedObservation(graph);
    await store.saveContractAtomic(graph, null);
    const saved = await store.saveObservationAtomic(graph.projectId, observation);
    expect(await createNodeRevisionStore(root).saveObservationAtomic(graph.projectId, observation)).toEqual(saved);
    const changed = structuredClone(observation);
    changed.consoleErrors.push('Changed after collection');
    await expect(store.saveObservationAtomic(graph.projectId, changed)).rejects.toMatchObject({ code: 'OBSERVATION_HASH_MISMATCH' });
    expect(await createNodeRevisionStore(root).readObservationByHash(graph.projectId, saved.observationHash)).toEqual(observation);
  }));

  it('publishes a signed Tier 0 revision using the saved observation after the final approval', () => withStore(async (store, root) => {
    const graph = project();
    const projectId = graph.projectId;
    graph.assumptions = [assumption('stage')];
    const observation = signedObservation(graph);
    const original = kernel.admit({ contract: graph, observation, artifactHash: ARTIFACT, ...signingFixture });
    expect(original.admission).toBe('PROVISIONAL');
    await store.saveContractAtomic(graph, null);
    await store.saveObservationAtomic(projectId, observation);
    await store.saveWitnessAtomic(original);

    const updated = await store.updateAssumptionsAtomic({
      projectId, expectedRevision: graph.revision, action: 'confirm_all',
    }, async (next, cached, prior) => {
      expect(cached).toEqual(observation);
      expect(prior?.witnessId).toBe(original.witnessId);
      return kernel.admit({
        contract: next, observation: cached, artifactHash: ARTIFACT, ...signingFixture,
        adjudicationTier: 'tier0_readjudicate', reusedObservationFromRev: prior?.snapshotRevision,
      });
    });

    const { contract: next, witness } = updated;
    expect(next.revision).not.toBe(graph.revision);
    expect(computeVisualContractHash(next)).toBe(computeVisualContractHash(graph));
    expect(next.nodes[2]!.epistemic).toEqual(graph.nodes[2]!.epistemic);
    expect(witness).toMatchObject({
      admission: 'RELEASE_READY', engineering: 'PASS', observationHash: observation.observationHash,
      adjudicationTier: 'tier0_readjudicate', baseObservationTier: 'tier2_full', reusedObservationFromRev: graph.revision,
      collectorAttestation: observation.collectorAttestation,
      permissions: { productionExport: true },
    });
    expect(witness!.witnessId).not.toBe(original.witnessId);
    expect(verifyWitness({ witness: witness!, contract: next, artifactHash: ARTIFACT, observation, publicKeyPem: signingFixture.publicKeyPem }))
      .toEqual({ ok: true, errors: [] });
    expect(await createNodeRevisionStore(root).getLatest(projectId)).toEqual(updated);
    expect(await store.listSummaries()).toMatchObject([{ admission: 'RELEASE_READY', permissions: { productionExport: true } }]);
  }));

  it('atomically updates content metadata and clears invalidated witness permissions', () => withStore(async (store) => {
    const graph = project();
    const observation = signedObservation(graph);
    const witness = kernel.admit({ contract: graph, observation, artifactHash: ARTIFACT, ...signingFixture });
    await store.saveContractAtomic(graph, null);
    await store.saveWitnessAtomic(witness);
    const contentDigest = hashCanonical('updated template bytes');
    await store.saveContentDigest(graph.projectId, contentDigest);
    expect(await store.listSummaries()).toMatchObject([{ contentDigest, engineering: 'PASS', admission: 'RELEASE_READY' }]);
    await store.invalidateWitnessAtomic(graph.projectId, 'content_digest_changed');
    expect(await store.getLatest(graph.projectId)).toEqual({ contract: graph, witness: null });
    expect(await store.listSummaries()).toMatchObject([{
      contentDigest, admission: 'BLOCKED', engineering: 'UNKNOWN', visual: 'PENDING',
      permissions: { preview: false, stagingShare: false, productionExport: false },
    }]);
  }));

  it('recovers an expired writer lock with exactly one succeeding writer', () => withStore(async (store, root) => {
    const graph = project();
    await store.saveContractAtomic(graph, null);
    const lock = join(root, graph.projectId, '.write-lock');
    await mkdir(lock);
    const expired = new Date(Date.now() - 60_000);
    await utimes(lock, expired, expired);
    const writes = await Promise.allSettled([
      store.saveContractAtomic({ ...graph, revision: 'left' }, graph.revision),
      createNodeRevisionStore(root).saveContractAtomic({ ...graph, revision: 'right' }, graph.revision),
    ]);
    expect(writes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(writes.find((result) => result.status === 'rejected')).toMatchObject({ reason: { code: 'REVISION_CONFLICT' } });
  }));

  it('keeps the last published revision when the approval callback fails', () => withStore(async (store) => {
    const graph = project();
    graph.assumptions = [assumption('stage')];
    await store.saveContractAtomic(graph, null);
    await expect(store.updateAssumptionsAtomic({
      projectId: graph.projectId, expectedRevision: graph.revision, action: 'confirm_all',
    }, async () => { throw new Error('signing unavailable'); })).rejects.toThrow('signing unavailable');
    expect(await store.getLatest(graph.projectId)).toEqual({ contract: graph, witness: null });
  }));

  it('reads a legacy witness using its original persisted digest before applying defaults', () => withStore(async (store, root) => {
    const graph = project();
    await store.saveContractAtomic(graph, null);
    const witness = kernel.admit({ contract: graph, observation: null, artifactHash: ARTIFACT });
    const { projectId, snapshotRevision, contractHash, artifactHash, ruleSetRev, verifierRev, assumptionRev,
      env, coverage, summary, ruleResults, admission, issuedAt } = witness;
    const legacy = {
      schemaVersion: '3.5.0', witnessId: 'legacy-proof', projectId, snapshotRevision, contractHash,
      artifactHash, ruleSetRev, verifierRev, assumptionRev, env, coverage, summary, ruleResults, admission, issuedAt,
    };
    const witnessHash = hashCanonical(legacy);
    const indexPath = join(root, projectId, 'index.json');
    const index = JSON.parse(await readFile(indexPath, 'utf8'));
    await writeFile(join(root, projectId, 'revisions', `witness-${sha256Hex(witnessHash)}.json`), JSON.stringify(legacy), 'utf8');
    await writeFile(indexPath, JSON.stringify({ ...index, witnessHash }), 'utf8');
    expect((await store.getLatest(projectId))?.witness).toMatchObject({
      schemaVersion: '3.5.0', witnessId: 'legacy-proof', visualContractHash: '', permissions: { productionExport: false },
    });
  }));
});

function visualReview(graph: ReturnType<typeof project>, status: VisualReviewRecord['status']): VisualReviewRecord {
  return {
    reviewId: 'review-' + status, artifactHash: ARTIFACT, visualContractHash: computeVisualContractHash(graph),
    status, reviewer: 'reviewer', reviewedAt: TIME, notes: '',
  };
}

describe('atomic visual review', () => {
  it('re-adjudicates the same artifact and updates signed export permissions from the cached full observation', () => withStore(async (store, root) => {
    const graph = project();
    const observation = signedObservation(graph);
    const original = kernel.admit({ contract: graph, observation, artifactHash: ARTIFACT, ...signingFixture });
    await store.saveContractAtomic(graph, null);
    await store.saveObservationAtomic(graph.projectId, observation);
    await store.saveWitnessAtomic(original);
    const base = { projectId: graph.projectId, expectedRevision: graph.revision };
    await expect(store.updateVisualReviewAtomic({ ...base, review: visualReview(graph, 'REJECTED') }, async () => {
      throw new Error('signing unavailable');
    })).rejects.toThrow('signing unavailable');
    expect((await store.getLatest(graph.projectId))?.witness).toEqual(original);
    for (const [status, productionExport] of [['REJECTED', false], ['SIGNED_OFF', true]] as const) {
      const review = visualReview(graph, status);
      const updated = await store.updateVisualReviewAtomic({ ...base, review }, async (next, cached, prior, currentReview) => {
        expect(cached).toEqual(observation);
        expect(currentReview).toEqual(review);
        return kernel.admit({
          contract: next, observation: cached, artifactHash: ARTIFACT, ...signingFixture,
          adjudicationTier: 'tier0_readjudicate',
          reusedObservationFromRev: prior?.reusedObservationFromRev ?? prior?.snapshotRevision,
          visualReview: currentReview,
        });
      });
      expect(updated.contract.revision).toBe(graph.revision);
      expect(updated.witness).toMatchObject({
        engineering: 'PASS', visual: status, visualReview: review, observationHash: observation.observationHash,
        adjudicationTier: 'tier0_readjudicate', permissions: { productionExport },
      });
      expect(updated.witness!.witnessId).not.toBe(original.witnessId);
      expect(verifyWitness({
        witness: updated.witness!, contract: updated.contract, artifactHash: ARTIFACT, observation, publicKeyPem: signingFixture.publicKeyPem,
      })).toEqual({ ok: true, errors: [] });
      expect((await createNodeRevisionStore(root).getLatest(graph.projectId))?.witness).toEqual(updated.witness);
      expect(await store.listSummaries()).toMatchObject([{ visual: status, permissions: { productionExport } }]);
    }
  }));

  it('rejects a stale review scope and persists an in-scope review with export blocked when the observation is missing', () => withStore(async (store, root) => {
    const graph = project();
    const witness = kernel.admit({ contract: graph, observation: signedObservation(graph), artifactHash: ARTIFACT, ...signingFixture });
    await store.saveContractAtomic(graph, null);
    await store.saveWitnessAtomic(witness);
    const base = { projectId: graph.projectId, expectedRevision: graph.revision };
    const review = visualReview(graph, 'REJECTED');
    const offline = async () => { throw new Error('The callback must not run without cached full evidence.'); };
    await expect(store.updateVisualReviewAtomic({ ...base, expectedRevision: 'other', review }, offline))
      .rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    for (const field of ['artifactHash', 'visualContractHash'] as const) {
      await expect(store.updateVisualReviewAtomic({ ...base, review: { ...review, [field]: hashCanonical('different') } }, offline))
        .rejects.toMatchObject({ code: 'VISUAL_REVIEW_SCOPE_MISMATCH' });
    }
    expect((await store.getLatest(graph.projectId))?.witness).toEqual(witness);
    const updated = await store.updateVisualReviewAtomic({ ...base, review }, offline);
    expect(updated).toMatchObject({ contract: graph, witness: null });
    expect(await createNodeRevisionStore(root).getLatest(graph.projectId)).toMatchObject({ contract: graph, witness: null, visualReview: review });
    expect(await store.listSummaries()).toMatchObject([{ visual: 'REJECTED', permissions: { productionExport: false } }]);
    await expect(store.saveWitnessAtomic(witness)).rejects.toMatchObject({ code: 'VISUAL_REVIEW_SCOPE_MISMATCH' });
  }));

  it('keeps a review pending full proof when the saved witness used partial collection', () => withStore(async (store) => {
    const graph = project();
    const observation = signedObservation(graph, {
      ...observed(graph), reusedProbes: ['fsm-replay'], reusedFromObservationHash: hashCanonical('previous full observation'),
    });
    const partial = kernel.admit({
      contract: graph, observation, artifactHash: ARTIFACT, adjudicationTier: 'tier1_partial', ...signingFixture,
    });
    expect(partial.engineering).toBe('PASS');
    await store.saveContractAtomic(graph, null);
    await store.saveObservationAtomic(graph.projectId, observation);
    await store.saveWitnessAtomic(partial);
    const review = visualReview(graph, 'SIGNED_OFF');
    const updated = await store.updateVisualReviewAtomic({
      projectId: graph.projectId, expectedRevision: graph.revision, review,
    }, async () => { throw new Error('Partial evidence cannot be re-adjudicated for export.'); });
    expect(updated).toMatchObject({ contract: graph, witness: null, visualReview: review });
    expect(await store.listSummaries()).toMatchObject([{ visual: 'SIGNED_OFF', permissions: { productionExport: false } }]);
  }));
});
