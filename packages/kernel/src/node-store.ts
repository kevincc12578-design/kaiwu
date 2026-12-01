import { randomUUID } from 'node:crypto';
import { lstat, mkdir, open, readFile, readdir, rename, rmdir, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import {
  AdmissionStatusSchema, BranchIdSchema, DomainIdSchema, EUContractGraphSchema, hashCanonical, ScopedProofWitnessSchema, sha256Hex,
} from '@kaiwu/core-contracts';
import type { AdmissionStatus, DomainId, EUContractGraph, ScopedProofWitness } from '@kaiwu/core-contracts';
import { z } from 'zod';
import { confirmedAtRevision } from './model.js';

export interface ProjectSummary {
  projectId: string;
  title: string;
  revision: string;
  primaryBranch: EUContractGraph['primaryBranch'];
  activeDomains: DomainId[];
  admission: AdmissionStatus;
  openAssumptions: number;
  updatedAt: string;
}

type Latest = { contract: EUContractGraph; witness: ScopedProofWitness | null };
interface AssumptionUpdate {
  projectId: string;
  expectedRevision: string;
  action: 'confirm' | 'confirm_all' | 'reset';
  assumptionId?: string;
}

export interface NodeRevisionStore {
  listSummaries(): Promise<ProjectSummary[]>;
  getLatest(projectId: string): Promise<Latest | null>;
  saveContractAtomic(contract: EUContractGraph, expectedBaseRev: string | null): Promise<{ revision: string }>;
  saveWitnessAtomic(witness: ScopedProofWitness): Promise<void>;
  updateAssumptionsAtomic(input: AssumptionUpdate): Promise<Latest>;
}

const PROJECT_ID = /^[a-z0-9][a-z0-9_-]{1,47}$/;
const DIGEST = /^sha256:[a-f0-9]{64}$/;
const IndexSchema = z.object({
  projectId: z.string().regex(PROJECT_ID), title: z.string().min(1), revision: z.string().min(1),
  primaryBranch: BranchIdSchema, activeDomains: z.array(DomainIdSchema), admission: AdmissionStatusSchema,
  openAssumptions: z.number().int().nonnegative(), updatedAt: z.string().min(1),
  contractHash: z.string().regex(DIGEST), witnessHash: z.string().regex(DIGEST).nullable(),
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
  return typeof id === 'string' && PROJECT_ID.exec(id)?.[0] === id;
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    if (!(await lstat(path)).isDirectory()) throw storeError('INVALID_STORE_PATH', `Expected a real directory at ${path}.`);
    return true;
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return false;
    throw error;
  }
}

async function readJson(path: string): Promise<unknown | undefined> {
  try {
    if (!(await lstat(path)).isFile()) throw storeError('INVALID_STORE_PATH', `Expected a real file at ${path}.`);
    return JSON.parse(await readFile(path, 'utf8'));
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
    await rename(temp, path);
  } finally {
    await unlink(temp).catch((error: unknown) => {
      if (errorCode(error) !== 'ENOENT') throw error;
    });
  }
}

async function withWriter<T>(project: string, operation: () => Promise<T>): Promise<T> {
  await mkdir(project, { recursive: true });
  await isDirectory(project);
  const lock = join(project, '.write-lock');
  const deadline = Date.now() + 5_000;
  for (;;) {
    try {
      await mkdir(lock);
      break;
    } catch (error) {
      if (errorCode(error) !== 'EEXIST') throw error;
      if (Date.now() >= deadline) throw storeError('WRITE_LOCK_TIMEOUT', 'Project revision storage is locked by another writer.');
      await delay(15);
    }
  }
  try {
    return await operation();
  } finally {
    await rmdir(lock);
  }
}

function revisionPath(project: string, revision: string): string {
  return join(project, 'revisions', `${sha256Hex(revision)}.json`);
}

function witnessPath(project: string, witnessHash: string): string {
  return join(project, 'revisions', `witness-${sha256Hex(witnessHash)}.json`);
}

async function readIndex(project: string, projectId: string): Promise<Index | null> {
  if (!await isDirectory(project)) return null;
  const raw = await readJson(join(project, 'index.json'));
  if (raw === undefined) return null;
  const index = IndexSchema.parse(raw);
  if (index.projectId !== projectId) throw storeError('CORRUPT_INDEX', `Index belongs to another project: ${projectId}.`);
  return index;
}

function boundWitness(witness: ScopedProofWitness, contract: EUContractGraph): boolean {
  return witness.projectId === contract.projectId && witness.snapshotRevision === contract.revision &&
    witness.contractHash === hashCanonical(contract) && witness.assumptionRev === hashCanonical(contract.assumptions);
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
  if (!index.witnessHash) return { contract, witness: null };
  const witness = ScopedProofWitnessSchema.parse(await readJson(witnessPath(project, index.witnessHash)));
  if (hashCanonical(witness) !== index.witnessHash || !boundWitness(witness, contract)) {
    throw storeError('CORRUPT_WITNESS', `Witness is not bound to ${index.projectId} at ${index.revision}.`);
  }
  return { contract, witness };
}

function openCount(contract: EUContractGraph): number {
  return contract.assumptions.filter((assumption) => !confirmedAtRevision(assumption, contract.revision)).length;
}

async function publishContract(project: string, contract: EUContractGraph, baseRevision: string | null, updatedAt: string): Promise<void> {
  const revisions = join(project, 'revisions');
  await mkdir(revisions, { recursive: true });
  await isDirectory(revisions);
  const target = revisionPath(project, contract.revision);
  const stored = await readJson(target);
  const contractHash = hashCanonical(contract);
  const snapshot = { contract, baseRevision };
  if (stored === undefined) {
    await writeJsonAtomic(target, snapshot);
  } else if (hashCanonical(stored) !== hashCanonical(snapshot)) {
    throw storeError('REVISION_CONFLICT', `Revision ${contract.revision} already identifies another snapshot.`);
  }
  const index: Index = {
    projectId: contract.projectId, title: contract.title, revision: contract.revision,
    primaryBranch: contract.primaryBranch, activeDomains: contract.activeDomains,
    openAssumptions: openCount(contract), admission: 'BLOCKED', updatedAt, contractHash, witnessHash: null,
  };
  // Publishing this lightweight pointer makes the complete immutable snapshot visible to readers.
  await writeJsonAtomic(join(project, 'index.json'), index);
}

function corruptSummary(projectId: string): ProjectSummary {
  return {
    projectId, title: '项目索引损坏', revision: 'unavailable', primaryBranch: 'APP_WORKBENCH',
    activeDomains: [], admission: 'BLOCKED', openAssumptions: 0, updatedAt: '1970-01-01T00:00:00.000Z',
  };
}

export function createNodeRevisionStore(rootDir: string): NodeRevisionStore {
  const root = resolve(rootDir);
  function projectPath(projectId: string): string {
    if (!validProjectId(projectId)) throw storeError('INVALID_PROJECT_ID', 'Invalid project ID.');
    return join(root, projectId);
  }

  return {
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
          const { contractHash, witnessHash, ...summary } = index;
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
        await publishContract(project, contract, expectedBaseRev, new Date().toISOString());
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
        const witnessHash = hashCanonical(witness);
        await writeJsonAtomic(witnessPath(project, witnessHash), witness);
        await writeJsonAtomic(join(project, 'index.json'), {
          ...index, witnessHash, admission: witness.admission, updatedAt: new Date().toISOString(),
        });
      });
    },

    async updateAssumptionsAtomic(input) {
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
        await publishContract(project, next, contract.revision, updatedAt);
        return { contract: next, witness: null };
      });
    },
  };
}
