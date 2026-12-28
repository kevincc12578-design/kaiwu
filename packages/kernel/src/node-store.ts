import { randomUUID } from 'node:crypto';
import { lstat, mkdir, mkdtemp, open, readFile, readdir, rename, rmdir, unlink, utimes, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import {
  AdmissionStatusSchema, BranchIdSchema, computeObservationCoreHash, computeVisualContractHash, DomainIdSchema,
  EngineeringVerdictSchema, EUContractGraphSchema, hashCanonical, loadKaiwuPolicy, PermissionsSchema, PolicyIdSchema, ProjectIdSchema,
  RuntimeObservationSchema, ScopedProofWitnessSchema, Sha256DigestSchema, sha256Hex, VisualReviewRecordSchema, VisualReviewStatusSchema,
} from '@kaiwu/core-contracts';
import type { AdjudicatedWitness, EUContractGraph, RuntimeObservation, ScopedProofWitness, VisualReviewRecord } from '@kaiwu/core-contracts';
import { z } from 'zod';
import { confirmedAtRevision, matchesVisualReview, observationMatchesTier } from './model.js';
import { deriveVerdictsAndPermissions, witnessSigningPayload } from './operators/verify-witness.js';

export { createNodeSigningHooks } from './node-signing-bridge.js';

type Latest = { contract: EUContractGraph; witness: AdjudicatedWitness | null; visualReview?: VisualReviewRecord };
export type ReAdjudicate = (
  nextContract: EUContractGraph, cachedObservation: RuntimeObservation | null, prevWitness: ScopedProofWitness | null,
  visualReview?: VisualReviewRecord,
) => Promise<ScopedProofWitness | null>;

export interface AssumptionUpdate {
  projectId: string;
  expectedRevision: string;
  action: 'confirm' | 'confirm_all' | 'reset';
  assumptionId?: string;
  reAdjudicate?: ReAdjudicate;
}

export interface VisualReviewUpdate {
  projectId: string;
  expectedRevision: string;
  review: VisualReviewRecord;
}

export interface AssemblyCommit {
  contract: EUContractGraph;
  document: unknown;
  expectedBaseRevision: string | null;
  expectedFileDigest: string | null;
  witness?: AdjudicatedWitness;
  /** Called after compare-and-swap checks, inside the project lock. Returns an undo function. */
  publishOutputs?: () => Promise<() => Promise<void>>;
}

export interface NodeRevisionStore {
  getSummary(projectId: string): Promise<ProjectSummary | null>;
  hasRevision(projectId: string, revision: string): Promise<boolean>;
  saveEuAssemblyAtomic(input: AssemblyCommit): Promise<void>;
  listSummaries(): Promise<ProjectSummary[]>;
  getLatest(projectId: string): Promise<Latest | null>;
  saveContractAtomic(contract: EUContractGraph, expectedBaseRev: string | null): Promise<{ revision: string }>;
  saveWitnessAtomic(witness: ScopedProofWitness): Promise<void>;
  saveObservationAtomic(projectId: string, observation: RuntimeObservation): Promise<{ observationHash: string; path: string }>;
  readObservationByHash(projectId: string, observationHash: string): Promise<RuntimeObservation | null>;
  saveContentDigest(projectId: string, digest: string): Promise<void>;
  invalidateWitnessAtomic(projectId: string, reason: string): Promise<void>;
  updateAssumptionsAtomic(input: AssumptionUpdate, reAdjudicate?: ReAdjudicate): Promise<Latest>;
  updateVisualReviewAtomic(input: VisualReviewUpdate, reAdjudicate: ReAdjudicate): Promise<Latest>;
}

const staleLockMs = 30_000;
const noPermissions = Object.freeze({ preview: false, stagingShare: false, productionExport: false });
const noWitness = {
  witnessHash: null, admission: 'BLOCKED', engineering: 'UNKNOWN', visual: 'PENDING', permissions: noPermissions,
} as const;
const SummarySchema = z.object({
  projectId: ProjectIdSchema, title: z.string().min(1), revision: z.string().min(1),
  primaryBranch: BranchIdSchema, activeDomains: z.array(DomainIdSchema), admission: AdmissionStatusSchema,
  openAssumptions: z.number().int().nonnegative(), updatedAt: z.string().min(1),
  contentDigest: Sha256DigestSchema.optional(),
  engineering: EngineeringVerdictSchema.default('UNKNOWN'),
  visual: VisualReviewStatusSchema.default('PENDING'),
  permissions: PermissionsSchema.default(noPermissions),
  policyId: PolicyIdSchema.default('standard_v36'),
});
export type ProjectSummary = z.output<typeof SummarySchema>;
const IndexSchema = SummarySchema.extend({
  contractHash: Sha256DigestSchema, witnessHash: Sha256DigestSchema.nullable(),
  witnessInvalidationReason: z.string().optional(),
  visualReview: VisualReviewRecordSchema.optional(),
});
type Index = z.infer<typeof IndexSchema>;
const SnapshotSchema = z.object({ contract: EUContractGraphSchema, baseRevision: z.string().min(1).nullable() });

function errorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException | undefined)?.code;
}

function storeError(code: string, message: string): Error {
  return Object.assign(new Error(message), { code });
}

function validProjectId(id: string): boolean {
  return ProjectIdSchema.safeParse(id).success;
}

async function statIfExists(path: string) {
  try {
    return await lstat(path);
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return null;
    throw error;
  }
}

async function isDirectory(path: string): Promise<boolean> {
  const stat = await statIfExists(path);
  if (stat && !stat.isDirectory()) throw storeError('INVALID_STORE_PATH', `Expected a real directory at ${path}.`);
  return stat !== null;
}

async function readJson(path: string, acceptBom = false): Promise<unknown | undefined> {
  try {
    if (!(await lstat(path)).isFile()) throw storeError('INVALID_STORE_PATH', `Expected a real file at ${path}.`);
    const raw = await readFile(path, 'utf8');
    return JSON.parse(acceptBom ? raw.replace(/^\uFEFF/, '') : raw);
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return undefined;
    throw error;
  }
}

async function writeJsonAtomic(path: string, value: unknown): Promise<void> {
  const temp = `${path}.${randomUUID()}.tmp`;
  const file = await open(temp, 'wx', 0o600);
  try {
    try {
      await file.writeFile(JSON.stringify(value));
      await file.sync();
    } finally {
      await file.close();
    }
    for (let retries = 0; ; retries++) {
      try {
        await rename(temp, path);
        break;
      } catch (error) {
        if (process.platform !== 'win32' || retries >= 5 || !['EPERM', 'EBUSY'].includes(errorCode(error) ?? '')) throw error;
        await delay(5 * 2 ** retries);
      }
    }
  } finally {
    await unlink(temp).catch((error: unknown) => {
      if (errorCode(error) !== 'ENOENT') throw error;
    });
  }
}

const TRANSIENT_LOCK_CODES = new Set(['ENOENT', 'ENOTEMPTY', 'EEXIST', 'EPERM', 'EBUSY', 'EACCES']);

function isTransientLockError(error: unknown): boolean {
  return TRANSIENT_LOCK_CODES.has(errorCode(error) ?? '');
}

async function removeEmptyLock(lock: string) {
  await rmdir(lock).catch((error: unknown) => {
    if (!isTransientLockError(error)) throw error;
  });
}

async function releaseWriter(lock: string, owner: string) {
  try {
    await unlink(join(lock, owner));
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return;
    if (process.platform === 'win32' && isTransientLockError(error)) return;
    throw error;
  }
  await removeEmptyLock(lock);
}

async function clearStaleLock(lock: string) {
  try {
    const stat = await statIfExists(lock);
    if (!stat || Date.now() - stat.mtimeMs <= staleLockMs) return;
    const entries = await readdir(lock);
    if (entries.length === 0) {
      await removeEmptyLock(lock);
      return;
    }
    const [owner] = entries;
    if (entries.length !== 1 || !owner || !/^\.write-lock-[\w-]+\.owner$/.test(owner)) return;
    const ownerStat = await statIfExists(join(lock, owner));
    if (ownerStat && Date.now() - ownerStat.mtimeMs > staleLockMs) await releaseWriter(lock, owner);
  } catch (error) {
    if (!isTransientLockError(error)) throw error;
  }
}

async function withWriter<T>(project: string, operation: () => Promise<T>): Promise<T> {
  await mkdir(project, { recursive: true });
  await isDirectory(project);
  const lock = join(project, '.write-lock');
  const pending = await mkdtemp(join(project, '.write-lock-'));
  const owner = basename(pending) + '.owner';
  const deadline = Date.now() + 5_000;
  let acquired = false;
  try {
    await writeFile(join(pending, owner), '', { flag: 'wx', mode: 0o600 });
    while (!acquired) {
      let lockPresent = false;
      try {
        lockPresent = await isDirectory(lock);
      } catch (error) {
        if (!['EPERM', 'EBUSY', 'EACCES'].includes(errorCode(error) ?? '')) throw error;
        lockPresent = true;
      }
      if (lockPresent) {
        await clearStaleLock(lock);
      } else {
        try {
          // Each writer publishes a nonempty directory, so competitors cannot replace its lock.
          await rename(pending, lock);
          acquired = true;
          break;
        } catch (error) {
          if (!['EEXIST', 'ENOTEMPTY', 'EPERM', 'EACCES', 'EBUSY'].includes(errorCode(error) ?? '')) throw error;
        }
      }
      if (Date.now() >= deadline) throw storeError('WRITE_LOCK_TIMEOUT', 'Project revision storage is locked by another writer.');
      await delay(15);
    }
    const heartbeat = setInterval(() => {
      const now = new Date();
      void utimes(join(lock, owner), now, now).catch(() => {});
    }, staleLockMs / 3).unref();
    try {
      return await operation();
    } finally {
      clearInterval(heartbeat);
    }
  } finally {
    await releaseWriter(acquired ? lock : pending, owner);
    if (!acquired) await removeEmptyLock(pending);
  }
}

function revisionPath(project: string, revision: string): string {
  return join(project, 'revisions', `${sha256Hex(revision)}.json`);
}

function witnessPath(project: string, witnessHash: string): string {
  return join(project, 'revisions', `witness-${sha256Hex(witnessHash)}.json`);
}

function observationPath(project: string, observationHash: string): string {
  return join(project, 'observations', `obs-${observationHash.slice('sha256:'.length)}.json`);
}

async function readObservation(project: string, observationHash: string): Promise<RuntimeObservation | null> {
  if (!await isDirectory(join(project, 'observations'))) return null;
  const raw = await readJson(observationPath(project, observationHash));
  if (raw === undefined) return null;
  const parsed = RuntimeObservationSchema.safeParse(raw);
  if (!parsed.success || parsed.data.observationHash !== observationHash ||
      computeObservationCoreHash(parsed.data) !== observationHash) {
    throw storeError('CORRUPT_OBSERVATION', 'Stored observation does not match its content address.');
  }
  return parsed.data;
}

async function readIndex(project: string, projectId: string): Promise<Index | null> {
  if (!await isDirectory(project)) return null;
  const raw = await readJson(join(project, 'index.json'));
  if (raw === undefined) return null;
  const index = IndexSchema.parse(raw);
  if (index.projectId !== projectId) throw storeError('CORRUPT_INDEX', `Index belongs to another project: ${projectId}.`);
  return index;
}

function boundWitness(witness: AdjudicatedWitness, contract: EUContractGraph): boolean {
  return witness.projectId === contract.projectId && witness.snapshotRevision === contract.revision &&
    witness.contractHash === hashCanonical(contract) && witness.assumptionRev === hashCanonical(contract.assumptions) &&
    (witness.schemaVersion === '3.5.0' || witness.visualContractHash === computeVisualContractHash(contract));
}

async function readContract(project: string, index: Index): Promise<EUContractGraph> {
  if (!await isDirectory(join(project, 'revisions'))) throw storeError('CORRUPT_INDEX', `Missing revisions for ${index.projectId}.`);
  const { contract } = SnapshotSchema.parse(await readJson(revisionPath(project, index.revision)));
  if (contract.projectId !== index.projectId || contract.revision !== index.revision || hashCanonical(contract) !== index.contractHash) {
    throw storeError('CORRUPT_INDEX', `Index and snapshot differ for ${index.projectId}.`);
  }
  return contract;
}

async function readLatest(project: string, index: Index): Promise<Latest> {
  const contract = await readContract(project, index);
  const review = index.visualReview;
  if (review && review.visualContractHash !== computeVisualContractHash(contract)) {
    throw storeError('CORRUPT_INDEX', 'The visual review is not scoped to the saved visual contract.');
  }
  const storedReview = review ? { visualReview: review } : {};
  if (!index.witnessHash) return { contract, witness: null, ...storedReview };
  const raw = await readJson(witnessPath(project, index.witnessHash));
  const parsed = ScopedProofWitnessSchema.safeParse(raw);
  if (!parsed.success || hashCanonical(raw) !== index.witnessHash || !boundWitness(parsed.data, contract) ||
      (review && (review.artifactHash !== parsed.data.artifactHash || hashCanonical(review) !== hashCanonical(parsed.data.visualReview)))) {
    throw storeError('CORRUPT_WITNESS', `Witness is not bound to ${index.projectId} at ${index.revision}.`);
  }
  return { contract, witness: parsed.data, ...storedReview };
}

function openCount(contract: EUContractGraph): number {
  return contract.assumptions.filter((assumption) => !confirmedAtRevision(assumption, contract.revision)).length;
}

async function writeWitness(project: string, witness: AdjudicatedWitness) {
  const witnessHash = hashCanonical(witness);
  await writeJsonAtomic(witnessPath(project, witnessHash), witness);
  const { engineering, visual, permissions, admission, policyId } = witness;
  return { engineering, visual, permissions, admission, policyId, witnessHash, witnessInvalidationReason: undefined };
}

async function updateCachedWitness(project: string, index: Index, witness: AdjudicatedWitness) {
  const savedReview = matchesVisualReview(index.visualReview, witness.artifactHash, witness.visualContractHash) ? index.visualReview : undefined;
  if (savedReview && (hashCanonical(savedReview) !== hashCanonical(witness.visualReview) || savedReview.status !== witness.visual ||
      (savedReview.status === 'REJECTED' && witness.permissions.productionExport))) {
    throw storeError('VISUAL_REVIEW_SCOPE_MISMATCH', 'The witness does not carry the current visual review.');
  }
  const visualReview = matchesVisualReview(witness.visualReview, witness.artifactHash, witness.visualContractHash) ? witness.visualReview : undefined;
  await writeJsonAtomic(join(project, 'index.json'), {
    ...index, ...await writeWitness(project, witness), visualReview, updatedAt: new Date().toISOString(),
  });
}

async function publishContract(
  project: string, contract: EUContractGraph, previous: Index | null, updatedAt: string, witness: AdjudicatedWitness | null = null,
  visualReview?: VisualReviewRecord,
  assembly?: { file: string; document: unknown; previousDocument: unknown; contentDigest: string },
): Promise<void> {
  const revisions = join(project, 'revisions');
  await mkdir(revisions, { recursive: true });
  await isDirectory(revisions);
  const target = revisionPath(project, contract.revision);
  const stored = await readJson(target);
  const contractHash = hashCanonical(contract);
  const snapshot = { contract, baseRevision: previous?.revision ?? null };
  if (stored === undefined) {
    await writeJsonAtomic(target, snapshot);
  } else if (hashCanonical(stored) !== hashCanonical(snapshot)) {
    throw storeError('REVISION_CONFLICT', `Revision ${contract.revision} already identifies another snapshot.`);
  }
  const witnessFields = witness ? await writeWitness(project, witness) : noWitness;
  const index: Index = {
    contentDigest: assembly?.contentDigest ?? previous?.contentDigest, policyId: previous?.policyId ?? 'standard_v36', ...witnessFields,
    projectId: contract.projectId, title: contract.title, revision: contract.revision,
    primaryBranch: contract.primaryBranch, activeDomains: contract.activeDomains,
    openAssumptions: openCount(contract), updatedAt, contractHash, visualReview,
    ...(visualReview ? { visual: visualReview.status } : {}),
  };
  // Store an immutable source alongside the contract. A stale writer must never
  // replace the editable copy before the revision and its base have been checked.
  if (assembly) {
    const source = join(revisions, `assembly-${sha256Hex(contract.revision)}.eu3.json`);
    const saved = await readJson(source);
    if (saved === undefined) await writeJsonAtomic(source, assembly.document);
    else if (hashCanonical(saved) !== hashCanonical(assembly.document)) {
      throw storeError('REVISION_CONFLICT', 'This revision already identifies another assembly document.');
    }
    await writeJsonAtomic(assembly.file, assembly.document);
  }
  try {
    // Publish the content digest and revision together under the same writer lock.
    await writeJsonAtomic(join(project, 'index.json'), index);
  } catch (error) {
    if (assembly) {
      if (assembly.previousDocument === undefined) await unlink(assembly.file);
      else await writeJsonAtomic(assembly.file, assembly.previousDocument);
    }
    throw error;
  }
}

function fullWitness(witness: AdjudicatedWitness | null): witness is AdjudicatedWitness & { observationHash: string } {
  return witness?.baseObservationTier === 'tier2_full' && witness.adjudicationTier !== 'tier1_partial' &&
    !witness.reusedProbes.length && witness.parentObservationHash === null &&
    Boolean(witness.observationHash && witness.collectorAttestation && witness.witnessAttestation);
}

async function reuseWitness(
  next: EUContractGraph, cached: RuntimeObservation | null, previous: AdjudicatedWitness | null, reAdjudicate: ReAdjudicate,
  visualReview?: VisualReviewRecord,
): Promise<AdjudicatedWitness | null> {
  const result = await reAdjudicate(structuredClone(next), structuredClone(cached), structuredClone(previous), structuredClone(visualReview));
  if (!result || !fullWitness(previous) || !cached?.collectorAttestation || !observationMatchesTier(cached, 'tier0_readjudicate')) return null;
  const witness = ScopedProofWitnessSchema.parse(result);
  const { witnessAttestation, witnessId, ...core } = witness;
  if (!boundWitness(witness, next) || witness.adjudicationTier !== 'tier0_readjudicate' || !fullWitness(witness) ||
      witness.observationHash !== previous.observationHash || witness.observationHash !== cached.observationHash ||
      witness.artifactHash !== previous.artifactHash || witness.artifactHash !== cached.artifactHash ||
      witness.visualContractHash !== previous.visualContractHash || witness.ruleSetRev !== previous.ruleSetRev || witness.policyId !== previous.policyId ||
      witness.engineering !== previous.engineering || hashCanonical(witness.coverage) !== hashCanonical(previous.coverage) ||
      hashCanonical(witness.collectorAttestation) !== hashCanonical(cached.collectorAttestation) ||
      witnessAttestation?.keyId !== cached.collectorAttestation.keyId ||
      witnessAttestation.payloadHash !== witnessId || hashCanonical(witnessSigningPayload(core)) !== witnessId ||
      !witness.reusedObservationFromRev ||
      ![previous.snapshotRevision, previous.reusedObservationFromRev].includes(witness.reusedObservationFromRev) ||
      (visualReview && hashCanonical(witness.visualReview) !== hashCanonical(visualReview))) {
    return null;
  }
  return witness;
}

function corruptSummary(projectId: string): ProjectSummary {
  return {
    projectId, title: '项目索引损坏', revision: 'unavailable', primaryBranch: 'APP_WORKBENCH',
    activeDomains: [], admission: 'BLOCKED', engineering: 'UNKNOWN', visual: 'PENDING', permissions: noPermissions,
    policyId: 'standard_v36', openAssumptions: 0, updatedAt: '1970-01-01T00:00:00.000Z',
  };
}

export function createNodeRevisionStore(rootDir: string): NodeRevisionStore {
  const root = resolve(rootDir);
  function projectPath(projectId: string): string {
    if (!validProjectId(projectId)) throw storeError('INVALID_PROJECT_ID', 'Invalid project ID.');
    return join(root, projectId);
  }

  return {
    async getSummary(projectId) {
      const index = await readIndex(projectPath(projectId), projectId);
      if (!index) return null;
      const { contractHash, witnessHash, witnessInvalidationReason, visualReview, ...summary } = index;
      return summary;
    },

    async hasRevision(projectId, revision) {
      return Boolean(await statIfExists(revisionPath(projectPath(projectId), revision)));
    },

    async saveEuAssemblyAtomic({ contract: raw, document, expectedBaseRevision, expectedFileDigest, witness, publishOutputs }) {
      const contract = EUContractGraphSchema.parse(raw);
      const project = projectPath(contract.projectId);
      const dir = join(root, 'eu-assemblies');
      const file = join(dir, contract.projectId + '.eu3.json');
      await withWriter(project, async () => {
        const current = await readIndex(project, contract.projectId);
        if ((current?.revision ?? null) !== expectedBaseRevision) {
          throw storeError('REVISION_CONFLICT', 'The assembly was updated during compilation.');
        }
        await mkdir(dir, { recursive: true });
        await isDirectory(dir);
        const previousDocument = await readJson(file, true);
        const previousDigest = previousDocument === undefined ? null : hashCanonical(previousDocument);
        if (previousDigest !== expectedFileDigest) {
          throw storeError('REVISION_CONFLICT', 'The assembly source changed during compilation.');
        }
        const contentDigest = hashCanonical({ format: 'eu3-assembly', document });
        if (witness && !boundWitness(witness, contract)) {
          throw storeError('REVISION_CONFLICT', 'Verification does not match this assembly.');
        }
        if (current?.revision === contract.revision) {
          if (current.contentDigest !== contentDigest || current.contractHash !== hashCanonical(contract)) {
            throw storeError('REVISION_CONFLICT', 'A different assembly is already stored at this revision.');
          }
          if (witness && current.visualReview && !matchesVisualReview(current.visualReview, witness.artifactHash, witness.visualContractHash)) {
            throw storeError('VISUAL_REVIEW_SCOPE_MISMATCH', 'Verification must not replace an existing review for another artifact.');
          }
        }
        const rollback = await publishOutputs?.();
        try {
          if (current?.revision === contract.revision) {
            if (previousDocument === undefined) await writeJsonAtomic(file, document);
            if (witness) await updateCachedWitness(project, current, witness);
            return;
          }
          await publishContract(project, contract, current, new Date().toISOString(), witness, undefined,
            { file, document, previousDocument, contentDigest });
        } catch (error) {
          await rollback?.();
          throw error;
        }
      });
    },

    async listSummaries() {
      const entries = await readdir(root, { withFileTypes: true }).catch((error: unknown) => {
        if (errorCode(error) === 'ENOENT') return [];
        throw error;
      });
      const ids = entries.filter((entry) => entry.isDirectory() && validProjectId(entry.name)).map((entry) => entry.name).sort();
      const summaries = await Promise.all(ids.map(async (id): Promise<ProjectSummary | null> => {
        try {
          const index = await readIndex(projectPath(id), id);
          if (!index) return null;
          const { contractHash, witnessHash, witnessInvalidationReason, visualReview, ...summary } = index;
          return summary;
        } catch {
          return corruptSummary(id);
        }
      }));
      return summaries.filter((summary): summary is ProjectSummary => summary !== null);
    },

    async getLatest(projectId) {
      const project = projectPath(projectId);
      const index = await readIndex(project, projectId);
      return index ? readLatest(project, index) : null;
    },

    async saveContractAtomic(input, expectedBaseRev) {
      const project = projectPath(input.projectId);
      const contract = EUContractGraphSchema.parse(input);
      return withWriter(project, async () => {
        const current = await readIndex(project, contract.projectId);
        if ((current?.revision ?? null) !== expectedBaseRev) {
          throw storeError('REVISION_CONFLICT', `Expected revision ${expectedBaseRev ?? '(new project)'} for ${contract.projectId}.`);
        }
        if (current?.revision === contract.revision && current.contractHash === hashCanonical(contract)) {
          return { revision: contract.revision };
        }
        await publishContract(project, contract, current, new Date().toISOString());
        return { revision: contract.revision };
      });
    },

    async saveWitnessAtomic(input) {
      const project = projectPath(input.projectId);
      const witness = ScopedProofWitnessSchema.parse(input);
      await withWriter(project, async () => {
        const index = await readIndex(project, witness.projectId);
        if (!index || witness.snapshotRevision !== index.revision || witness.contractHash !== index.contractHash) {
          throw storeError('REVISION_CONFLICT', 'Witness is not scoped to the current saved snapshot.');
        }
        const contract = await readContract(project, index);
        if (!boundWitness(witness, contract)) throw storeError('REVISION_CONFLICT', 'Witness assumption revision is stale.');
        await updateCachedWitness(project, index, witness);
      });
    },

    async saveObservationAtomic(projectId, input) {
      const project = projectPath(projectId);
      const observation = RuntimeObservationSchema.parse(input);
      const observationHash = computeObservationCoreHash(observation);
      if (observation.observationHash !== undefined && observation.observationHash !== observationHash) {
        throw storeError('OBSERVATION_HASH_MISMATCH', 'The supplied observation hash does not match its measurements.');
      }
      const snapshot = { ...observation, observationHash };
      const path = observationPath(project, observationHash);
      return withWriter(project, async () => {
        await mkdir(join(project, 'observations'), { recursive: true });
        const saved = await readObservation(project, observationHash);
        if (saved === null) await writeJsonAtomic(path, snapshot);
        else if (hashCanonical(saved) !== hashCanonical(snapshot)) {
          throw storeError('OBSERVATION_CONFLICT', 'The observation address already contains a different attestation.');
        }
        return { observationHash, path };
      });
    },

    async readObservationByHash(projectId, observationHash) {
      const project = projectPath(projectId);
      if (!Sha256DigestSchema.safeParse(observationHash).success) {
        throw storeError('INVALID_OBSERVATION_HASH', 'Expected an observation SHA-256 digest.');
      }
      if (!await isDirectory(project)) return null;
      return readObservation(project, observationHash);
    },

    async saveContentDigest(projectId, digest) {
      const project = projectPath(projectId);
      const contentDigest = Sha256DigestSchema.parse(digest);
      await withWriter(project, async () => {
        const index = await readIndex(project, projectId);
        if (!index) throw storeError('PROJECT_NOT_FOUND', 'Save the project before its content digest.');
        if (index.contentDigest !== contentDigest) await writeJsonAtomic(join(project, 'index.json'), { ...index, contentDigest });
      });
    },

    async invalidateWitnessAtomic(projectId, reason) {
      const project = projectPath(projectId);
      if (!await isDirectory(project)) return;
      await withWriter(project, async () => {
        const index = await readIndex(project, projectId);
        if (!index) return;
        await writeJsonAtomic(join(project, 'index.json'), {
          ...index, ...noWitness, visualReview: undefined, witnessInvalidationReason: reason, updatedAt: new Date().toISOString(),
        });
      });
    },

    async updateAssumptionsAtomic(input, reAdjudicate = input.reAdjudicate) {
      const project = projectPath(input.projectId);
      return withWriter(project, async () => {
        const index = await readIndex(project, input.projectId);
        if (!index || index.revision !== input.expectedRevision) {
          throw storeError('REVISION_CONFLICT', 'Assumption changes require the current saved revision.');
        }
        const latest = await readLatest(project, index);
        const { contract } = latest;
        const { action, assumptionId } = input;
        if (action === 'confirm' && !assumptionId) throw storeError('ASSUMPTION_REQUIRED', 'A single confirmation requires an assumption ID.');
        if (assumptionId && !contract.assumptions.some((assumption) => assumption.assumptionId === assumptionId)) {
          throw storeError('UNKNOWN_ASSUMPTION', `Assumption ${assumptionId} is unavailable.`);
        }
        const updatedAt = new Date().toISOString();
        const assumptions = contract.assumptions.map((assumption) => {
          const confirmed = confirmedAtRevision(assumption, contract.revision);
          const selected = action === 'confirm_all' || (assumptionId === undefined || assumption.assumptionId === assumptionId);
          const status = selected ? action === 'reset' ? 'open' : 'confirmed' : confirmed ? 'confirmed' : 'open';
          return { ...assumption, status, confirmedAt: status === 'open' ? null : confirmed ? assumption.confirmedAt : updatedAt } as const;
        });
        if (hashCanonical(assumptions) === hashCanonical(contract.assumptions)) return latest;
        const revision = hashCanonical({ baseRevision: contract.revision, assumptions });
        const next: EUContractGraph = {
          ...contract, revision, assumptions: assumptions.map((assumption) => ({ ...assumption, boundSnapshotRev: revision })),
        };
        const previous = latest.witness;
        const cached = reAdjudicate && previous?.observationHash ? await readObservation(project, previous.observationHash) : null;
        const review = latest.visualReview;
        const witness = reAdjudicate ? await reuseWitness(next, cached, previous, reAdjudicate, review) : null;
        await publishContract(project, next, index, updatedAt, witness, review);
        return { contract: next, witness, ...(review ? { visualReview: review } : {}) };
      });
    },

    async updateVisualReviewAtomic({ projectId, expectedRevision, review: input }, reAdjudicate) {
      const project = projectPath(projectId);
      const review = VisualReviewRecordSchema.parse(input);
      return withWriter(project, async () => {
        const index = await readIndex(project, projectId);
        if (!index || index.revision !== expectedRevision) {
          throw storeError('REVISION_CONFLICT', 'Visual review requires the current saved revision.');
        }
        const { contract, witness: previous } = await readLatest(project, index);
        const artifactHash = previous?.artifactHash ?? index.visualReview?.artifactHash;
        if (!artifactHash || !matchesVisualReview(review, artifactHash, computeVisualContractHash(contract))) {
          throw storeError('VISUAL_REVIEW_SCOPE_MISMATCH', 'Visual review must identify the current artifact and visual contract.');
        }
        const cached = fullWitness(previous) ? await readObservation(project, previous.observationHash) : null;
        let witness: AdjudicatedWitness | null = null;
        if (previous && cached?.collectorAttestation && cached.artifactHash === artifactHash &&
            observationMatchesTier(cached, 'tier0_readjudicate')) {
          const candidate = await reuseWitness(contract, cached, previous, reAdjudicate, review);
          if (candidate && hashCanonical(candidate.ruleResults) === hashCanonical(previous.ruleResults)) {
            const { engineering, visual, permissions, admission } = candidate;
            const derived = deriveVerdictsAndPermissions({
              ...candidate, contract, policy: loadKaiwuPolicy(candidate.policyId).policy,
              hasVerifiedObservation: true, hasWitnessAttestation: true,
            });
            if (hashCanonical({ engineering, visual, permissions, admission }) === hashCanonical(derived)) witness = candidate;
          }
        }
        const witnessFields = witness ? await writeWitness(project, witness) : { ...noWitness, visual: review.status };
        await writeJsonAtomic(join(project, 'index.json'), {
          ...index, ...witnessFields, visualReview: review,
          witnessInvalidationReason: witness ? undefined : 'visual_review_requires_full_observation',
          updatedAt: new Date().toISOString(),
        });
        return { contract, witness, visualReview: review };
      });
    },
  };
}
