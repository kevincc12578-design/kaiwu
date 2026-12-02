import type { LockedGeometrySnapshot } from '@kaiwu/core-contracts';

export interface LockedDriftResult {
  ok: boolean;
  maxDriftPx: number;
  drifts: Array<{
    viewport: string;
    euId: string;
    code: 'LOCKED_RECT_DRIFT' | 'LOCKED_STYLE_DRIFT' | 'LOCKED_OCCLUDED' | 'LOCKED_MISSING';
    detail: string;
    deltaPx?: number;
  }>;
}

export function evaluateLockedGeometryDrift(
  baseline: LockedGeometrySnapshot[], candidate: LockedGeometrySnapshot[], tolerancePx = 0.5,
): LockedDriftResult {
  const byViewport = new Map(candidate.map(({ viewport, lockedNodes }) => [
    viewport, new Map(lockedNodes.map((node) => [node.euId, node])),
  ]));
  const drifts: LockedDriftResult['drifts'] = [];
  let maxDriftPx = 0;
  for (const { viewport, lockedNodes } of baseline) {
    const measured = byViewport.get(viewport);
    for (const previous of lockedNodes) {
      const { euId, rect } = previous;
      const current = measured?.get(euId);
      if (!current) {
        drifts.push({ viewport, euId, code: 'LOCKED_MISSING', detail: 'No measurement for this locked EU.' });
        continue;
      }
      const deltaPx = Math.max(...(['x', 'y', 'width', 'height'] as const)
        .map((field) => Math.abs(rect[field] - current.rect[field])));
      maxDriftPx = Math.max(maxDriftPx, deltaPx);
      if (deltaPx > tolerancePx) {
        drifts.push({ viewport, euId, code: 'LOCKED_RECT_DRIFT', detail: 'The rectangle exceeded its drift tolerance.', deltaPx });
      }
      if (previous.styleSignature !== current.styleSignature) {
        drifts.push({ viewport, euId, code: 'LOCKED_STYLE_DRIFT', detail: 'The computed style signature changed.' });
      }
      if (previous.hitTestable && !current.hitTestable) {
        drifts.push({ viewport, euId, code: 'LOCKED_OCCLUDED', detail: 'The center is no longer hit-testable.' });
      }
    }
  }
  return { ok: drifts.length === 0, maxDriftPx, drifts };
}
