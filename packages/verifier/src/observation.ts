import { randomUUID } from 'node:crypto';
import { computeVisualContractHash, hashCanonical, type ProbeCapability, type RuntimeObservation } from '@kaiwu/core-contracts';
import type { VerifyRunOptions } from './index.js';

export const VERIFIER_REV = 'kaiwu-verifier@3.6.0-p2';
export const DEFAULT_TIMEOUT_MS = 45_000;
export const viewports = [
  { name: '1440x900', width: 1440, height: 900 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '390x844', width: 390, height: 844 },
] as const;

export function needsMotionCraft(options: VerifyRunOptions): boolean {
  return (
    options.contract.activeDomains.includes('motion') ||
    options.contract.nodes.some((n) => n.assertions.some((a) => a.ruleId.startsWith('M-'))) ||
    Boolean(options.selectedProbes?.includes('motion-craft'))
  );
}

export function createObservation(options: VerifyRunOptions): RuntimeObservation {
  return {
    schemaVersion: '3.6.0',
    observationId: `${options.contract.projectId}/${randomUUID()}@${computeVisualContractHash(options.contract)}`,
    observedAt: new Date().toISOString(),
    contractHash: hashCanonical(options.contract),
    artifactHash: options.artifactHash,
    verifierRev: VERIFIER_REV,
    env: { chromiumVersion: '', platform: process.platform, webglRenderer: '', headless: true },
    executedProbes: [],
    missingProbes: [],
    consoleErrors: [],
    externalRequestsBlocked: [],
    astAudit: { passed: false, staticTraceIds: [], forbiddenPatternsFound: [], hasReducedMotionQuery: false },
    viewports: [],
    interactions: [],
    scroll: null,
    webgl: null,
    kitProbes: [],
  };
}

export function runtimeCapabilities(options: VerifyRunOptions): ProbeCapability[] {
  return [
    'viewport-layout', 'token-computed', 'fsm-replay', 'keyboard-focus',
    'scroll-monotonic', 'webgl-budget', 'webgl-context-loss', 'reduced-motion',
    'visual-composition', 'visual-contrast', 'locked-geometry',
    ...(needsMotionCraft(options) ? (['motion-craft'] as const) : []),
    ...(options.includeKitSliderExtremes ? (['kit-extremes'] as const) : []),
  ];
}

export const failureDetail = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function markExecuted(observation: RuntimeObservation, ...probes: ProbeCapability[]) {
  for (const probe of probes) {
    if (!observation.missingProbes.includes(probe) && !observation.executedProbes.includes(probe)) {
      observation.executedProbes.push(probe);
    }
  }
}

export function markMissing(observation: RuntimeObservation, error: unknown, ...probes: Array<ProbeCapability | 'webgl-projection'>) {
  const missingSet = new Set<string>(probes);
  observation.executedProbes = observation.executedProbes.filter((probe) => !missingSet.has(probe));
  for (const probe of probes) {
    if (!observation.missingProbes.includes(probe)) observation.missingProbes.push(probe);
  }
  observation.consoleErrors.push(`${probes.join(', ')}: ${failureDetail(error)}`);
}
