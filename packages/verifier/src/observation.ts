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

export function createObservation(options: VerifyRunOptions): RuntimeObservation {
  return {
    schemaVersion: '3.6.0',
    // The signed ID carries its original visual scope across JSON persistence and contract changes.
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
  const probes: ProbeCapability[] = [
    'viewport-layout', 'token-computed', 'fsm-replay', 'keyboard-focus',
    'scroll-monotonic', 'webgl-budget', 'webgl-context-loss', 'reduced-motion',
    'visual-composition', 'visual-contrast', 'locked-geometry',
  ];
  if (
    options.contract.activeDomains.includes('motion') ||
    options.contract.nodes.some((n) => n.assertions.some((a) => a.ruleId.startsWith('M-'))) ||
    options.selectedProbes?.includes('motion-craft')
  ) {
    probes.push('motion-craft');
  }
  if (options.includeKitSliderExtremes) probes.push('kit-extremes');
  return probes;
}

export function failureDetail(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function markExecuted(observation: RuntimeObservation, ...probes: ProbeCapability[]) {
  for (const probe of probes) {
    if (!observation.missingProbes.includes(probe) && !observation.executedProbes.includes(probe)) {
      observation.executedProbes.push(probe);
    }
  }
}

export function markMissing(observation: RuntimeObservation, error: unknown, ...probes: Array<ProbeCapability | 'webgl-projection'>) {
  observation.executedProbes = observation.executedProbes.filter((probe) => !probes.some((missing) => missing === probe));
  for (const probe of probes) {
    if (!observation.missingProbes.includes(probe)) observation.missingProbes.push(probe);
  }
  observation.consoleErrors.push(probes.join(', ') + ': ' + failureDetail(error));
}
