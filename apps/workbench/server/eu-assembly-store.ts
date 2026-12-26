import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  hashCanonical,
  type AdjudicatedWitness,
  type EUContractGraph,
  type PolicyId,
} from '@kaiwu/core-contracts';
import {
  compileAssemblyToContractAndProjection,
  verifyEuAssembly,
  type Eu3Projection,
  type EuAssemblyDocument,
  type EuAssemblyVerificationReport,
} from '@kaiwu/core-contracts/eu3';
import type { NodeRevisionStore } from '@kaiwu/kernel/node-store';
import { BLOCKED_PERMISSIONS, type ProjectListItem, type WorkbenchProjectDetail } from './runtime-bridge.js';
import { isValidProjectId } from './security.js';

export const EU_ASSEMBLIES_DIRNAME = 'eu-assemblies';
export const EU_ASSEMBLY_FILE_SUFFIX = '.eu3.json';
export const EU_ASSEMBLY_GROUP_LABEL = 'AI 装配工程';
export const EU_ASSEMBLY_SORT_ORDER = 0;

export interface StoredEuAssemblyRecord {
  readonly projectId: string;
  readonly filePath: string;
  readonly fileName: string;
  readonly updatedAt: string;
  readonly contentDigest: string;
  readonly assemblyDocument: EuAssemblyDocument;
  readonly eu3Projection: Eu3Projection;
  readonly eu3Report: EuAssemblyVerificationReport;
  readonly contract: EUContractGraph;
}

export interface VerifiedWitnessSnapshot {
  readonly witness: AdjudicatedWitness;
}

export interface EuAssemblyStore {
  readonly dir: string;
  listRecords(): Promise<StoredEuAssemblyRecord[]>;
  getRecord(projectId: string): Promise<StoredEuAssemblyRecord | null>;
  saveDocument(doc: EuAssemblyDocument): Promise<StoredEuAssemblyRecord>;
  listProjectItems(
    resolveWitness?: (record: StoredEuAssemblyRecord) => Promise<VerifiedWitnessSnapshot | null>,
  ): Promise<ProjectListItem[]>;
  toProjectDetail(
    record: StoredEuAssemblyRecord,
    options?: {
      contractOverride?: EUContractGraph;
      verified?: VerifiedWitnessSnapshot | null;
    },
  ): WorkbenchProjectDetail;
  syncToRevisionStore(store: NodeRevisionStore, record: StoredEuAssemblyRecord): Promise<EUContractGraph>;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function compileAssemblyRecord(
  doc: EuAssemblyDocument,
  filePath: string,
  fileName: string,
  updatedAt: string,
): StoredEuAssemblyRecord | null {
  try {
    const report = verifyEuAssembly(doc);
    const compiled = compileAssemblyToContractAndProjection(doc, { strictVerify: false });
    const projectId = compiled.contract.projectId;
    if (!isValidProjectId(projectId)) return null;
    return {
      projectId,
      filePath,
      fileName,
      updatedAt,
      contentDigest: hashCanonical({ format: 'eu3-assembly', document: doc }),
      assemblyDocument: doc,
      eu3Projection: compiled.projection,
      eu3Report: report,
      contract: compiled.contract,
    };
  } catch {
    return null;
  }
}

async function readAssemblyFile(filePath: string, fileName: string): Promise<StoredEuAssemblyRecord | null> {
  try {
    const [raw, info] = await Promise.all([readFile(filePath, 'utf8'), stat(filePath)]);
    const parsed: unknown = JSON.parse(raw);
    if (!isObjectRecord(parsed) || !Array.isArray(parsed.units)) return null;
    return compileAssemblyRecord(
      parsed as unknown as EuAssemblyDocument,
      filePath,
      fileName,
      info.mtime.toISOString(),
    );
  } catch {
    return null;
  }
}

export function buildEuAssemblyProjectListItem(
  record: StoredEuAssemblyRecord,
  verified?: VerifiedWitnessSnapshot | null,
): ProjectListItem {
  const witness = verified?.witness ?? null;
  const policyId: PolicyId = witness?.policyId ?? 'standard_v36';
  return {
    projectId: record.projectId,
    title: record.contract.title,
    revision: record.contract.revision,
    primaryBranch: record.contract.primaryBranch,
    activeDomains: record.contract.activeDomains,
    admission: witness?.admission ?? 'BLOCKED',
    openAssumptions: record.contract.assumptions.filter((a) => a.status === 'open').length,
    updatedAt: record.updatedAt,
    group: EU_ASSEMBLY_GROUP_LABEL,
    tier: 'eu3_assembly',
    sortOrder: EU_ASSEMBLY_SORT_ORDER,
    format: 'eu3-assembly',
    contentDigest: record.contentDigest,
    policyId,
    engineering: witness?.engineering ?? 'UNKNOWN',
    visual: witness?.visual ?? 'PENDING',
    permissions: witness?.permissions ?? { ...BLOCKED_PERMISSIONS },
    witnessVerifiedOffline: Boolean(verified),
  };
}

export function buildEuAssemblyProjectDetail(
  record: StoredEuAssemblyRecord,
  options?: {
    contractOverride?: EUContractGraph;
    verified?: VerifiedWitnessSnapshot | null;
  },
): WorkbenchProjectDetail {
  const verified = options?.verified ?? null;
  return {
    contract: options?.contractOverride ?? record.contract,
    latestWitness: verified?.witness ?? null,
    witnessVerifiedOffline: Boolean(verified),
    format: 'eu3-assembly',
    policyId: verified?.witness.policyId ?? 'standard_v36',
    eu3Projection: record.eu3Projection,
    eu3Report: record.eu3Report,
    assemblyDocument: record.assemblyDocument,
  };
}

export function createEuAssemblyStore(dataDir: string): EuAssemblyStore {
  const dir = path.join(dataDir, EU_ASSEMBLIES_DIRNAME);

  async function listRecords(): Promise<StoredEuAssemblyRecord[]> {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }

    const files = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(EU_ASSEMBLY_FILE_SUFFIX))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));

    const loaded = await Promise.all(
      files.map((fileName) => readAssemblyFile(path.join(dir, fileName), fileName)),
    );

    const byProjectId = new Map<string, StoredEuAssemblyRecord>();
    for (const record of loaded) {
      if (!record) continue;
      const existing = byProjectId.get(record.projectId);
      if (!existing || record.updatedAt > existing.updatedAt) {
        byProjectId.set(record.projectId, record);
      }
    }

    return Array.from(byProjectId.values()).sort(
      (a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.projectId.localeCompare(b.projectId),
    );
  }

  async function getRecord(projectId: string): Promise<StoredEuAssemblyRecord | null> {
    if (!isValidProjectId(projectId)) return null;
    const directName = `${projectId}${EU_ASSEMBLY_FILE_SUFFIX}`;
    const directPath = path.join(dir, directName);
    const direct = await readAssemblyFile(directPath, directName);
    if (direct && direct.projectId === projectId) return direct;
    const all = await listRecords();
    return all.find((record) => record.projectId === projectId) ?? null;
  }

  async function saveDocument(doc: EuAssemblyDocument): Promise<StoredEuAssemblyRecord> {
    const compiled = compileAssemblyToContractAndProjection(doc, { strictVerify: false });
    const projectId = compiled.contract.projectId;
    if (!isValidProjectId(projectId)) {
      throw new Error(`Invalid EU assembly projectId: "${projectId}"`);
    }
    await mkdir(dir, { recursive: true });
    const fileName = `${projectId}${EU_ASSEMBLY_FILE_SUFFIX}`;
    const filePath = path.join(dir, fileName);
    await writeFile(filePath, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
    const saved = await readAssemblyFile(filePath, fileName);
    if (!saved) {
      throw new Error(`Failed to reload saved EU assembly "${projectId}".`);
    }
    return saved;
  }

  async function syncToRevisionStore(
    store: NodeRevisionStore,
    record: StoredEuAssemblyRecord,
  ): Promise<EUContractGraph> {
    const summaries = await store.listSummaries();
    const summary = summaries.find((item) => item.projectId === record.projectId);
    if (summary?.contentDigest === record.contentDigest) {
      const latest = await store.getLatest(record.projectId);
      if (latest) return latest.contract;
    }

    const previousRevision = summary?.revision ?? null;
    const nextContract: EUContractGraph = previousRevision
      ? {
          ...record.contract,
          revision:
            record.contract.revision === previousRevision
              ? hashCanonical({ previous: previousRevision, contentDigest: record.contentDigest })
              : record.contract.revision,
        }
      : record.contract;

    try {
      await store.saveContractAtomic(nextContract, previousRevision);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'REVISION_CONFLICT') {
        const latest = await store.getLatest(record.projectId);
        if (latest) return latest.contract;
      }
      throw error;
    }
    if (previousRevision) {
      await store.invalidateWitnessAtomic(record.projectId, 'content_digest_changed');
    }
    await store.saveContentDigest(record.projectId, record.contentDigest);
    return nextContract;
  }

  return {
    dir,
    listRecords,
    getRecord,
    saveDocument,
    async listProjectItems(resolveWitness) {
      const records = await listRecords();
      return Promise.all(
        records.map(async (record) => {
          const verified = resolveWitness ? await resolveWitness(record) : null;
          return buildEuAssemblyProjectListItem(record, verified);
        }),
      );
    },
    toProjectDetail: buildEuAssemblyProjectDetail,
    syncToRevisionStore,
  };
}
