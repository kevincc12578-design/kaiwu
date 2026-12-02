import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildSingleFileHtml } from '@kaiwu/compiler';
import {
  computeVisualContractHash, hashCanonical, Sha256DigestSchema,
  type EUContractGraph, type LockedGeometrySnapshot, type RuntimeObservation,
} from '@kaiwu/core-contracts';
import {
  createPatchCircuitBreaker, evaluateLockedGeometryDrift, recordPatchVerificationAttempt,
  type CircuitBreakerState,
} from '@kaiwu/kernel';
import { WorkbenchHttpError } from './security.js';

const styleEvidenceId = 'kaiwu-workbench-scoped-css';
const styleSourceRef = 'workbench:scoped-css';

export function renderDualStandalone(
  contract: EUContractGraph, scopedPatchCss?: string, renderMode: 'csr' | 'prerender' = 'csr',
) {
  // Tier 0 changes the review/assumption revision, while the standalone bytes depend on the visual graph.
  const artifactContract = { ...contract, revision: computeVisualContractHash(contract), assumptions: [] };
  return buildSingleFileHtml({ contract: artifactContract, fontMode: 'inline', includeBridge: false, renderMode, scopedPatchCss });
}

export function createScopedStyleStore(dataDir: string) {
  const directory = path.join(dataDir, '.scoped-css');
  const filename = (digest: string) => path.join(directory, `${digest.slice('sha256:'.length)}.css`);

  return {
    async read(contract: EUContractGraph): Promise<string | undefined> {
      const evidence = contract.atoms.evidence[styleEvidenceId];
      if (!evidence || evidence.sourceRef !== styleSourceRef) return undefined;
      const digest = Sha256DigestSchema.parse(evidence.digest);
      const css = await readFile(filename(digest), 'utf8');
      if (hashCanonical(css) !== digest) throw new Error('Stored scoped CSS does not match its contract evidence.');
      return css;
    },

    stage(contract: EUContractGraph, baselineCss: string | undefined, scopedCss: string) {
      const css = baselineCss ? `${baselineCss}\n${scopedCss}` : scopedCss;
      const digest = hashCanonical(css);
      const nextContract: EUContractGraph = {
        ...contract,
        atoms: { ...contract.atoms, evidence: {
          ...contract.atoms.evidence,
          [styleEvidenceId]: { atomId: styleEvidenceId, sourceRef: styleSourceRef, kind: 'ast_static', digest, usedBy: [] },
        } },
      };
      // Persist immutable bytes before publishing the revision that points to them.
      return { css, contract: nextContract, async persist() {
        await mkdir(directory, { recursive: true });
        const destination = filename(digest);
        const temporary = `${destination}.${randomUUID()}.tmp`;
        try {
          await writeFile(temporary, css, { encoding: 'utf8', flag: 'wx' });
          await rename(temporary, destination);
        } finally {
          await rm(temporary, { force: true });
        }
      } };
    },
  };
}

export function lockedGeometry(
  observation: RuntimeObservation | null | undefined,
  lockedIds: string[],
): LockedGeometrySnapshot[] | undefined {
  const snapshots = observation?.lockedGeometry;
  if (!observation?.collectorAttestation || !observation.executedProbes.includes('locked-geometry') ||
      observation.missingProbes.includes('locked-geometry') ||
      snapshots?.length !== 3 || new Set(snapshots.map(({ viewport }) => viewport)).size !== 3 ||
      !snapshots.every((snapshot) => lockedIds.every((id) => snapshot.lockedNodes.some(({ euId }) => euId === id)))) {
    return undefined;
  }
  return snapshots;
}

export function compareLockedGeometry(
  baseline: LockedGeometrySnapshot[] | undefined, candidate: LockedGeometrySnapshot[] | undefined,
) {
  if (!baseline || !candidate) {
    return new WorkbenchHttpError(422, 'LOCKED_GEOMETRY_UNVERIFIED', '锁区缺少完整的隔离实测，补丁未保存。');
  }
  const drift = evaluateLockedGeometryDrift(baseline, candidate);
  return drift.ok ? undefined
    : new WorkbenchHttpError(422, 'LOCKED_GEOMETRY_DRIFT', '补丁改变了锁区的几何或可用性，已保留原修订。', drift);
}

export function createDualPatchCircuit() {
  // Candidates fail before publication, so rollback leaves the accepted revision and proof in place.
  const histories = new Map<string, { revision: string; state: CircuitBreakerState }>();
  function stateFor(base: EUContractGraph) {
    const saved = histories.get(base.projectId);
    return saved?.revision === base.revision ? saved.state
      : createPatchCircuitBreaker({ projectId: base.projectId, lastPassedContract: base });
  }
  function check(base: EUContractGraph) {
    const { haltReason } = stateFor(base);
    if (haltReason) throw new WorkbenchHttpError(422, haltReason, '补丁循环已熔断。请重新执行实机证伪，开启下一轮。');
  }
  return {
    check,
    fail(base: EUContractGraph, input: Parameters<typeof recordPatchVerificationAttempt>[1], error: WorkbenchHttpError): never {
      check(base);
      const { nextState } = recordPatchVerificationAttempt(stateFor(base), input);
      histories.set(base.projectId, { revision: base.revision, state: nextState });
      if (nextState.haltReason) {
        throw new WorkbenchHttpError(422, nextState.haltReason, '补丁循环已熔断，已保留原修订。', {
          failure: error.code, details: error.details, rollbackRevision: base.revision,
        });
      }
      throw error;
    },
    clear(projectId: string, revision: string) {
      if (histories.get(projectId)?.revision === revision) histories.delete(projectId);
    },
  };
}
