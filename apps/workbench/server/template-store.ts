import { hashCanonical, type EUContractGraph } from '@kaiwu/core-contracts';
import type { NodeRevisionStore, ProjectSummary } from '@kaiwu/kernel/node-store';
import { loadTemplateManifestEntries, parseTemplateContract, readTemplateSource, type TemplateManifestEntry } from './v34-templates.js';

export function createTemplateSeeder(store: NodeRevisionStore, templatesRoot: string, fixtures: EUContractGraph[]) {
  const pendingRefreshes = new Map<string, Promise<void>>();
  let fixtureSetup: Promise<unknown> | undefined;

  async function refresh(entry: TemplateManifestEntry, summaries?: Map<string, ProjectSummary>, retry = true) {
    const id = entry.projectId;
    const source = readTemplateSource(entry, templatesRoot);
    const summary = summaries
      ? summaries.get(id)
      : (await store.listSummaries()).find((item) => item.projectId === id);
    if (summary?.contentDigest === source.contentDigest) return;

    const seed = parseTemplateContract(entry, source.contractJson);
    const current = await store.getLatest(id);
    if (current) {
      // Revisions are immutable even when an edited template retains its declared revision.
      const revision = hashCanonical({ previous: current.contract.revision, contentDigest: source.contentDigest });
      seed.revision = revision;
      seed.assumptions = seed.assumptions.map((record) => ({
        ...record, status: 'open', confirmedAt: null, boundSnapshotRev: revision,
      }));
    }
    try {
      await store.saveContractAtomic(seed, current?.contract.revision ?? null);
    } catch (error) {
      if (retry && (error as NodeJS.ErrnoException).code === 'REVISION_CONFLICT') {
        await refresh(entry, undefined, false);
        return;
      }
      throw error;
    }
    if (current) await store.invalidateWitnessAtomic(id, 'content_digest_changed');
    await store.saveContentDigest(id, source.contentDigest);
  }

  async function syncTemplate(entry: TemplateManifestEntry, summaries?: Map<string, ProjectSummary>) {
    const id = entry.projectId;
    const previous = pendingRefreshes.get(id);
    const pending = (previous?.catch(() => undefined) ?? Promise.resolve())
      .then(() => refresh(entry, previous ? undefined : summaries));
    pendingRefreshes.set(id, pending);
    try {
      await pending;
    } finally {
      if (pendingRefreshes.get(id) === pending) pendingRefreshes.delete(id);
    }
  }

  return async (projectId?: string): Promise<TemplateManifestEntry[]> => {
    if (!fixtureSetup && fixtures.length) {
      fixtureSetup = Promise.all(fixtures.map(async (contract) => {
        if (!await store.getLatest(contract.projectId)) await store.saveContractAtomic(contract, null);
      })).catch((error) => {
        fixtureSetup = undefined;
        throw error;
      });
    }
    await fixtureSetup;

    const entries = loadTemplateManifestEntries(templatesRoot);
    if (projectId) {
      const entry = entries.find((item) => item.projectId === projectId);
      if (entry) await syncTemplate(entry);
      return entry ? [entry] : [];
    }
    const summaries = new Map((await store.listSummaries()).map((summary) => [summary.projectId, summary]));
    await Promise.all(entries.map((entry) => syncTemplate(entry, summaries)));
    return entries;
  };
}
