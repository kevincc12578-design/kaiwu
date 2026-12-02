import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildSingleFileHtml, type BuildSingleFileOptions } from '@kaiwu/compiler';
import {
  LockedGeometrySnapshotSchema, Sha256DigestSchema, computeVisualContractHash, hashCanonical,
  type EUContractGraph, type LockedGeometrySnapshot, type RuntimeObservation,
} from '@kaiwu/core-contracts';
import {
  createPatchCircuitBreaker, evaluateLockedGeometryDrift, recordPatchVerificationAttempt, type CircuitBreakerState,
} from '@kaiwu/kernel';
import { KaiwuRuntimeError } from './runtime.js';

const styleEvidenceId = 'kaiwu-workbench-scoped-css';
const styleSourceRef = 'workbench:scoped-css';

export function renderDualStandaloneForMcp(
  contract: EUContractGraph, scopedPatchCss?: string, options?: Pick<BuildSingleFileOptions, 'fontMode' | 'renderMode'>,
) {
  // The visual graph binds the standalone bytes across Tier 0 review and assumption updates.
  const artifactContract = { ...contract, revision: computeVisualContractHash(contract), assumptions: [] };
  return buildSingleFileHtml({
    contract: artifactContract, fontMode: 'inline', renderMode: 'csr', ...options, includeBridge: false, scopedPatchCss,
  });
}

export function withoutScopedStyleEvidence(contract: EUContractGraph): EUContractGraph {
  if (!(styleEvidenceId in contract.atoms.evidence)) return contract;
  const { [styleEvidenceId]: _patch, ...evidence } = contract.atoms.evidence;
  return { ...contract, atoms: { ...contract.atoms, evidence } };
}

export function createMcpScopedStyleStore(dataDir: string) {
  const directory = path.join(dataDir, '.scoped-css');
  const filename = (digest: string) => path.join(directory, `${digest.slice('sha256:'.length)}.css`);

  return {
    async read(contract: EUContractGraph): Promise<string | undefined> {
      const evidence = contract.atoms.evidence[styleEvidenceId];
      if (evidence?.sourceRef !== styleSourceRef) return undefined;
      const digest = Sha256DigestSchema.parse(evidence.digest);
      const css = await readFile(filename(digest), 'utf8');
      if (hashCanonical(css) !== digest) {
        throw new KaiwuRuntimeError('SCOPED_CSS_DIGEST_MISMATCH', 'Stored scoped CSS does not match its contract evidence.');
      }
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
      return { css, digest, contract: nextContract, async persist() {
        // Publish immutable CSS before the contract revision that refers to it.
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
  observation: RuntimeObservation | null | undefined, lockedIds: string[],
): LockedGeometrySnapshot[] | undefined {
  const expected = LockedGeometrySnapshotSchema.shape.viewport.options;
  const snapshots = observation?.lockedGeometry;
  if (!observation?.collectorAttestation || !observation.executedProbes.includes('locked-geometry') ||
      observation.missingProbes.includes('locked-geometry') || snapshots?.length !== expected.length ||
      !expected.every((viewport) => snapshots.some((snapshot) => snapshot.viewport === viewport)) ||
      !snapshots.every((snapshot) => lockedIds.every((id) => snapshot.lockedNodes.some(({ euId }) => euId === id)))) {
    return undefined;
  }
  return snapshots;
}

export function compareLockedGeometry(
  baseline: LockedGeometrySnapshot[] | undefined, candidate: LockedGeometrySnapshot[] | undefined,
) {
  if (!baseline || !candidate) {
    return {
      error: new KaiwuRuntimeError('LOCKED_GEOMETRY_UNVERIFIED', 'The locked geometry lacks complete isolated measurements.', {
        baselineComplete: Boolean(baseline), candidateComplete: Boolean(candidate),
      }),
      signature: [baseline ? 'CANDIDATE_GEOMETRY_MISSING' : 'BASELINE_GEOMETRY_MISSING'],
    };
  }
  const drift = evaluateLockedGeometryDrift(baseline, candidate);
  if (drift.ok) return undefined;
  return {
    error: new KaiwuRuntimeError('LOCKED_GEOMETRY_DRIFT', 'The patch changes locked geometry or availability.', drift),
    signature: drift.drifts.map(({ code, viewport, euId }) => `${code}:${viewport}:${euId}`),
  };
}

export function createMcpPatchCircuit() {
  const histories = new Map<string, { revision: string; state: CircuitBreakerState }>();
  function stateFor(base: EUContractGraph) {
    const history = histories.get(base.projectId);
    return history?.revision === base.revision ? history.state
      : createPatchCircuitBreaker({ projectId: base.projectId, lastPassedContract: base,
        maxRounds: 3, maxRepeatedSignature: 2 });
  }
  function check(base: EUContractGraph) {
    const history = histories.get(base.projectId);
    const haltReason = history?.revision === base.revision ? history.state.haltReason : null;
    if (haltReason) {
      throw new KaiwuRuntimeError(haltReason, 'The patch circuit halted. Run kaiwu_verify_run to reverify this revision.');
    }
  }
  return {
    check,
    fail(
      base: EUContractGraph,
      input: Parameters<typeof recordPatchVerificationAttempt>[1],
      error: KaiwuRuntimeError,
    ): never {
      check(base);
      const { nextState } = recordPatchVerificationAttempt(stateFor(base), input);
      histories.set(base.projectId, { revision: base.revision, state: nextState });
      if (nextState.haltReason) {
        throw new KaiwuRuntimeError(nextState.haltReason, 'The patch circuit halted and retained the current revision.', {
          failure: error.code, details: error.details, rollbackRevision: base.revision, circuitBreakerHalted: true,
        });
      }
      throw error;
    },
    clear(projectId: string, revision: string) {
      if (histories.get(projectId)?.revision === revision) histories.delete(projectId);
    },
  };
}
