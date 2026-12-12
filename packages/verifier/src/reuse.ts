import {
  collectorAttestationPayload, computeObservationCoreHash, hashCanonical, LockedGeometrySnapshotSchema,
  RuntimeObservationSchema, Sha256DigestSchema, type LockedGeometrySnapshot, type ProbeCapability, type RuntimeObservation,
} from '@kaiwu/core-contracts';
import { verifyCanonicalSignature } from '@kaiwu/core-contracts/node-signing';
import type { VerifyRunOptions } from './index.js';
import { markExecuted, runtimeCapabilities, VERIFIER_REV } from './observation.js';

const interactionProbes = ['fsm-replay', 'keyboard-focus'] as const;
const sceneProbes = ['scroll-monotonic', 'webgl-budget', 'webgl-context-loss', 'reduced-motion', 'motion-craft'] as const;
const reusable: ProbeCapability[] = [...interactionProbes, ...sceneProbes];

export function planProbeReuse(options: VerifyRunOptions, publicKeyPem: string) {
  if (!options.selectedProbes || !options.baseObservation) return null;
  const available = new Set<ProbeCapability>(['static-ast', ...runtimeCapabilities(options)]);
  const selected = new Set(options.selectedProbes);
  if (!selected.has('locked-geometry') || [...selected].some((probe) => !available.has(probe))) return null;
  const skipped = reusable.filter((probe) => !selected.has(probe));
  const replayInteractions = interactionProbes.every((probe) => selected.has(probe));
  if (!replayInteractions && interactionProbes.some((probe) => selected.has(probe))) return null;
  // GPU budgets include metrics from replays and scroll. These measurements run together.
  if (sceneProbes.some((probe) => selected.has(probe))) return null;

  const parsed = RuntimeObservationSchema.safeParse(options.baseObservation);
  if (!parsed.success) return null;
  const base = parsed.data;
  const { observationHash, collectorAttestation } = base;
  if (base.verifierRev !== VERIFIER_REV || !base.observationId.startsWith(`${options.contract.projectId}/`) ||
      !base.executedProbes.includes('locked-geometry') || base.missingProbes.includes('locked-geometry') ||
      !observationHash || !collectorAttestation || collectorAttestation.signedAt !== base.observedAt ||
      observationHash !== computeObservationCoreHash(base)) return null;
  const visualContractHash = Sha256DigestSchema.safeParse(base.observationId.split('@')[1]);
  if (!visualContractHash.success ||
      !verifyCanonicalSignature(collectorAttestationPayload(base, visualContractHash.data), collectorAttestation, publicKeyPem).ok) return null;
  return { base, observationHash, replayInteractions, selected, skipped };
}

type ReusePlan = NonNullable<ReturnType<typeof planProbeReuse>>;

function sentinelDigests(snapshots: LockedGeometrySnapshot[] | undefined, requiredEuIds: string[]) {
  const expected = LockedGeometrySnapshotSchema.shape.viewport.options;
  if (snapshots?.length !== expected.length) return null;
  const digests = new Map<string, string>();
  for (const { sentinelDigest, ...geometry } of snapshots) {
    if (digests.has(geometry.viewport) || hashCanonical(geometry) !== sentinelDigest ||
        requiredEuIds.some((id) => !geometry.lockedNodes.some(({ euId }) => euId === id))) return null;
    digests.set(geometry.viewport, sentinelDigest);
  }
  return expected.every((viewport) => digests.has(viewport)) ? digests : null;
}

export function applyProbeReuse(result: RuntimeObservation, plan: ReusePlan, requiredEuIds: string[]) {
  const { base, skipped } = plan;
  if (result.env.chromiumVersion !== base.env.chromiumVersion || result.env.platform !== base.env.platform ||
      result.env.headless !== base.env.headless || !result.executedProbes.includes('locked-geometry') ||
      result.missingProbes.includes('locked-geometry')) return false;
  const current = sentinelDigests(result.lockedGeometry, requiredEuIds);
  const previous = sentinelDigests(base.lockedGeometry, requiredEuIds);
  if (!current || !previous || [...current].some(([viewport, digest]) => digest !== previous.get(viewport))) return false;

  const skippedSet = new Set<string>([...skipped, 'webgl-projection']);
  const reusedProbes = skipped.filter((probe) => base.executedProbes.includes(probe) && !base.missingProbes.includes(probe));
  if (!reusedProbes.length) return false;
  result.missingProbes.push(...base.missingProbes.filter((probe) => skippedSet.has(probe)));
  markExecuted(result, ...reusedProbes);
  if (!plan.replayInteractions) result.interactions = base.interactions;
  result.scroll = base.scroll;
  result.webgl = base.webgl;
  if (base.motionCraft !== undefined) result.motionCraft = base.motionCraft;
  result.env.webglRenderer = base.env.webglRenderer;
  result.consoleErrors.push(...base.consoleErrors);
  result.externalRequestsBlocked.push(...base.externalRequestsBlocked);
  result.reusedProbes = reusedProbes;
  result.reusedFromObservationHash = plan.observationHash;
  return true;
}
