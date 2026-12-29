import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_CONTROL_PORT, hashCanonical, type EUContractGraph } from '@kaiwu/core-contracts';
import { verifyEuAssembly, type EuAssemblyDocument } from '@kaiwu/core-contracts/eu3';
import { createNodeRevisionStore, type NodeRevisionStore } from '@kaiwu/kernel/node-store';
import { KaiwuRuntimeError } from './runtime.js';
import { listTemplates, resolveTemplatesRoot } from './templates-support.js';
import { searchWholeWorks } from '@kaiwu/registry';

export const EU_ASSEMBLIES_SUBDIR = 'eu-assemblies';
export const EU_ASSEMBLY_SUFFIX = '.eu3.json';

export function workbenchLink(projectId: string, rawOrigin?: string, contentDigest?: string) {
  const workbenchPath = '/?projectId=' + encodeURIComponent(projectId);
  const checkedWorkbenchPath = contentDigest ? workbenchPath + '&contentDigest=' + encodeURIComponent(contentDigest) : undefined;
  const paths = { workbenchPath, ...(checkedWorkbenchPath ? { checkedWorkbenchPath } : {}) };
  const defaultOrigin = 'http://127.0.0.1:' + DEFAULT_CONTROL_PORT;
  const origin = rawOrigin?.trim().replace(/\/+$/, '');
  if (origin && !/^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::[1-9]\d{0,4})?$/i.test(origin)) {
    return paths;
  }
  try {
    const base = origin || defaultOrigin;
    return {
      ...paths,
      workbenchUrl: new URL(workbenchPath, base).href,
      ...(checkedWorkbenchPath ? { checkedWorkbenchUrl: new URL(checkedWorkbenchPath, base).href } : {}),
    };
  } catch {
    return paths;
  }
}

export function assemblyPath(dataDir: string, projectId: string) {
  return path.join(dataDir, EU_ASSEMBLIES_SUBDIR, projectId + EU_ASSEMBLY_SUFFIX);
}

export function contractAssemblyId(contract: EUContractGraph) {
  for (const { componentRef } of contract.nodes) {
    const params = componentRef?.paramOverrides;
    if (params?.rendererMode === 'eu3-assembly' && typeof params.assemblyId === 'string') return params.assemblyId;
  }
  return null;
}

async function readSource(file: string): Promise<EuAssemblyDocument | null> {
  try {
    if (!(await lstat(path.dirname(file))).isDirectory() || !(await lstat(file)).isFile()) {
      throw new Error('Invalid assembly file');
    }
    const doc = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
    if (!doc || typeof doc.assemblyId !== 'string') throw new Error('Missing assemblyId');
    return doc;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new KaiwuRuntimeError('INVALID_ASSEMBLY_JSON', '无法读取已有装配单，请先检查文件。', { file });
  }
}

export const assemblyDigest = (document: EuAssemblyDocument) => hashCanonical({ format: 'eu3-assembly', document });

/** Project operations must use the registered EU source, never the generic template renderer. */
export async function readRegisteredAssembly(dataDir: string, store: NodeRevisionStore, contract: EUContractGraph) {
  const assemblyId = contractAssemblyId(contract);
  if (!assemblyId) return null;
  const projectId = contract.projectId;
  const doc = await readSource(assemblyPath(dataDir, projectId));
  if (!doc) throw new KaiwuRuntimeError('INPUT_NOT_FOUND', '找不到登记的装配单，请恢复原文件。', { projectId });
  const summary = await store.getSummary(projectId);
  if (doc.assemblyId !== assemblyId || summary?.revision !== contract.revision || assemblyDigest(doc) !== summary.contentDigest) {
    throw new KaiwuRuntimeError('REVISION_CONFLICT', '装配单与当前修订不一致，请重新核对后登记。', { projectId });
  }
  const report = verifyEuAssembly(doc);
  if (!report.ok) throw new KaiwuRuntimeError('EU_ASSEMBLY_REJECTED', report.summary, { issues: report.issues });
  return doc;
}

/** Compute the snapshot before running the verifier. Only publish after it succeeds. */
export async function planAssemblyRegistration(
  dataDir: string, document: EuAssemblyDocument, compiled: EUContractGraph,
  expectedBaseRevision?: string, controlOrigin?: string, expectedContentDigest?: string,
) {
  const { projectId } = compiled;
  const store = createNodeRevisionStore(dataDir);
  const assemblyFilePath = assemblyPath(dataDir, projectId);
  const [current, summary, source] = await Promise.all([
    store.getLatest(projectId), store.getSummary(projectId), readSource(assemblyFilePath),
  ]);
  const previous = current?.contract.revision ?? null;
  if (listTemplates().some(t => t.projectId === projectId) ||
      (!current && searchWholeWorks(resolveTemplatesRoot()).some(work => work.projectId === projectId)) ||
      (current && contractAssemblyId(current.contract) !== document.assemblyId) ||
      (source && source.assemblyId !== document.assemblyId)) {
    throw new KaiwuRuntimeError('PROJECT_ID_CONFLICT', '工程编号已被其他作品使用，请另选 assemblyId。', { projectId });
  }
  const contentDigest = assemblyDigest(document);
  const sourceDigest = source ? assemblyDigest(source) : null;
  // Revision names such as r1 can coincide across data roots. A checked update
  // requires both the saved index and the editable source to match the inspected copy.
  if ((summary?.revision ?? null) !== previous ||
      (expectedBaseRevision !== undefined && expectedBaseRevision !== previous) ||
      (expectedContentDigest !== undefined &&
        (summary?.contentDigest !== expectedContentDigest || sourceDigest !== expectedContentDigest)) ||
      (sourceDigest && summary?.contentDigest !== sourceDigest && sourceDigest !== contentDigest)) {
    throw new KaiwuRuntimeError('REVISION_CONFLICT', '已有修订或装配单发生变化，请读取最新版本后重新提交。',
      { projectId, expectedBaseRevision, currentRevision: previous, assemblyFilePath,
        expectedContentDigest, currentContentDigest: summary?.contentDigest ?? null, sourceDigest });
  }
  const reused = Boolean(current && summary?.contentDigest === contentDigest);
  const contract = reused ? current!.contract : await store.hasRevision(projectId, compiled.revision)
    ? { ...compiled, revision: hashCanonical({ previous, contentDigest }) }
    : compiled;
  const registration = {
    dataDir, assemblyFilePath, projectId, revision: contract.revision, contentDigest, reused,
    ...workbenchLink(projectId, controlOrigin, contentDigest),
  };
  return {
    registration, store, contract, current: reused ? current : null,
    commit: { contract, document, expectedBaseRevision: previous, expectedFileDigest: source ? hashCanonical(source) : null },
  };
}
