import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { computeVisualContractHash, type EUContractGraph } from '@kaiwu/core-contracts';
import { createNodeRevisionStore, type NodeRevisionStore } from '@kaiwu/kernel/node-store';
import { KaiwuRuntimeError } from './runtime.js';
import { withoutScopedStyleEvidence } from './scoped-patch.js';
import { listTemplates, loadTemplateContract, readTemplateContentDigest, readTemplateWitnessBundle } from './templates-support.js';
import type { createWitnessAuthority } from './witness-runtime.js';

type StoredProject = NonNullable<Awaited<ReturnType<NodeRevisionStore['getLatest']>>>;
type TemplateProject = {
  source: 'template';
  entry: ReturnType<typeof listTemplates>[number];
  contract: EUContractGraph;
};
type ResolvedProject = TemplateProject | ({ source: 'stored' } & StoredProject);

function legacyMarkupHash(contract: EUContractGraph) {
  const graph = withoutScopedStyleEvidence(contract);
  // Applying CSS can downgrade a node's validation without changing the authored markup.
  const nodes = graph.nodes.map((node) => ({ ...node, epistemic: { ...node.epistemic, validation: 'unknown' as const } }));
  return computeVisualContractHash({ ...graph, nodes });
}

export function createMcpProjects(
  storeDir: string, templatesRoot: string, authority: ReturnType<typeof createWitnessAuthority>,
) {
  const store = createNodeRevisionStore(storeDir);
  const writes = new Map<string, Promise<unknown>>();

  function withProjectWrite<T>(projectId: string, operation: () => Promise<T>): Promise<T> {
    const pending = (writes.get(projectId)?.catch(() => undefined) ?? Promise.resolve()).then(operation);
    writes.set(projectId, pending);
    return pending.finally(() => {
      if (writes.get(projectId) === pending) writes.delete(projectId);
    });
  }

  function templateEntry(projectId: string) {
    return listTemplates(templatesRoot).find((entry) => entry.projectId === projectId);
  }

  async function resolveProject(projectId: string): Promise<ResolvedProject> {
    const current = await store.getLatest(projectId);
    if (current) return { source: 'stored', ...current };
    const entry = templateEntry(projectId);
    if (!entry) throw new KaiwuRuntimeError('PROJECT_NOT_FOUND', `Project not found: ${projectId}`);
    return { source: 'template', entry, contract: loadTemplateContract(projectId, templatesRoot) };
  }

  function readTemplateProof({ entry, contract }: TemplateProject) {
    try {
      const bundle = readTemplateWitnessBundle(entry, templatesRoot);
      if (!bundle) return null;
      const { witness, observation = null, artifactHash = witness.artifactHash } = bundle;
      const checked = authority.verify({ witness, contract, observation, artifactHash });
      return checked.ok ? { witness, observation } : null;
    } catch {
      return null;
    }
  }

  async function contentDigest(project: ResolvedProject) {
    if (project.source === 'template') return readTemplateContentDigest(project.entry, templatesRoot);
    return (await store.listSummaries()).find(({ projectId }) => project.contract.projectId === projectId)?.contentDigest;
  }

  function usesLegacyMarkup(contract: EUContractGraph): boolean {
    if (templateEntry(contract.projectId)?.format !== 'legacy-html') return false;
    const seed = loadTemplateContract(contract.projectId, templatesRoot);
    return legacyMarkupHash(seed) === legacyMarkupHash(contract);
  }

  async function ensureProjectLoaded(projectId: string): Promise<StoredProject> {
    const project = await resolveProject(projectId);
    if (project.source === 'stored') return project;
    const digest = readTemplateContentDigest(project.entry, templatesRoot);
    const proof = readTemplateProof(project);
    await mkdir(storeDir, { recursive: true });
    const stagingDir = await mkdtemp(path.join(storeDir, '.mount-'));
    try {
      const staged = createNodeRevisionStore(stagingDir);
      await staged.saveContractAtomic(project.contract, null);
      await staged.saveContentDigest(projectId, digest);
      if (proof) {
        if (proof.observation) await staged.saveObservationAtomic(projectId, proof.observation);
        await staged.saveWitnessAtomic(proof.witness);
      }
      // Publish the complete project directory on the same volume. A concurrent mount may win.
      try {
        await rename(path.join(stagingDir, projectId), path.join(storeDir, projectId));
      } catch (error) {
        const concurrent = await store.getLatest(projectId);
        if (concurrent) return concurrent;
        throw error;
      }
      return (await store.getLatest(projectId))!;
    } finally {
      await rm(stagingDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
    }
  }

  return { store, withProjectWrite, resolveProject, readTemplateProof, contentDigest, usesLegacyMarkup, ensureProjectLoaded };
}
