import { readdir, readFile, lstat } from 'node:fs/promises';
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
import { isValidProjectId, WorkbenchHttpError } from './security.js';
import { assemblyPath, planAssemblyRegistration } from '../../../packages/mcp-server/src/eu-assembly-registration.js';
import { KaiwuRuntimeError } from '../../../packages/mcp-server/src/runtime.js';

export const EU_ASSEMBLIES_DIRNAME = 'eu-assemblies';
export const EU_ASSEMBLY_FILE_SUFFIX = '.eu3.json';
export const EU_ASSEMBLY_GROUP_LABEL = 'AI 装配工程';
export const EU_ASSEMBLY_SORT_ORDER = 0;

export function isEuSnapshot(contract: EUContractGraph) {
  return contract.nodes.some(node => node.componentRef?.paramOverrides?.rendererMode === 'eu3-assembly');
}

// An unregistered source can have a legacy filename. Once registered, only
// the canonical source belongs to the snapshot. Never substitute a backup.
export async function checkAssemblySource(
  store: NodeRevisionStore, dataDir: string, projectId: string, record: StoredEuAssemblyRecord | null,
) {
  if (record?.filePath === assemblyPath(dataDir, projectId)) return;
  const current = await store.getLatest(projectId);
  if (current && isEuSnapshot(current.contract)) {
    throw new WorkbenchHttpError(422, 'EU_ASSEMBLY_SOURCE_REQUIRED',
      `找不到登记的装配单，请恢复 eu-assemblies/${projectId}.eu3.json 后重新打开工程。`,
      { projectId, revision: current.contract.revision });
  }
  return current;
}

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
    const info = await lstat(filePath);
    if (!info.isFile()) return null;
    const raw = await readFile(filePath, 'utf8');
    const parsed: unknown = JSON.parse(raw.replace(/^\uFEFF/, ''));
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
      const canonicalName = record.projectId + EU_ASSEMBLY_FILE_SUFFIX;
      // Keep list and getRecord in agreement even if a newer backup is present.
      if (!existing || record.fileName === canonicalName ||
          (existing.fileName !== canonicalName && record.updatedAt > existing.updatedAt)) {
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
    if (await lstat(directPath).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    })) throw new WorkbenchHttpError(422, 'INVALID_ASSEMBLY_JSON', '装配单不可读或与工程编号不符，请检查原文件。');
    const all = await listRecords();
    return all.find((record) => record.projectId === projectId) ?? null;
  }

  async function saveDocument(doc: EuAssemblyDocument): Promise<StoredEuAssemblyRecord> {
    const compiled = compileAssemblyToContractAndProjection(doc, { strictVerify: true });
    const plan = await planAssemblyRegistration(dataDir, doc, compiled.contract);
    await plan.store.saveEuAssemblyAtomic(plan.commit);
    const filePath = plan.registration.assemblyFilePath;
    const fileName = path.basename(filePath);
    const projectId = compiled.contract.projectId;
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
    if (!record.eu3Report.ok) {
      throw new WorkbenchHttpError(422, 'EU_ASSEMBLY_REJECTED', record.eu3Report.summary, record.eu3Report.issues);
    }
    try {
      const plan = await planAssemblyRegistration(dataDir, record.assemblyDocument, record.contract);
      if (record.filePath === plan.registration.assemblyFilePath &&
          plan.commit.expectedFileDigest !== hashCanonical(record.assemblyDocument)) {
        throw new WorkbenchHttpError(409, 'REVISION_CONFLICT', '装配单已更新，请重开最新修订。');
      }
      if (!plan.registration.reused) await store.saveEuAssemblyAtomic(plan.commit);
      return plan.contract;
    } catch (error) {
      if (error instanceof WorkbenchHttpError) throw error;
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'REVISION_CONFLICT') {
        // A competing open of the same new document is harmless. Never accept
        // another writer's contract as the revision of this document.
        const current = await store.getLatest(record.projectId);
        const summary = await store.getSummary(record.projectId);
        const fresh = await readAssemblyFile(record.filePath, record.fileName);
        if (current && summary?.revision === current.contract.revision && summary.contentDigest === record.contentDigest &&
            fresh?.contentDigest === record.contentDigest) {
          return current.contract;
        }
        throw new WorkbenchHttpError(409, code, '工程已变更，请重开最新修订。');
      }
      if (error instanceof KaiwuRuntimeError) throw new WorkbenchHttpError(409, error.code, error.message, error.details);
      throw error;
    }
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
