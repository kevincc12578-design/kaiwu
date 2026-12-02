import {
  KINETIC_LOADER_MODELS,
  exportLoaderCssKeyframes,
  type KineticLoaderGroup,
  type KineticLoaderModel,
} from '../industrial-kinetic-loaders/index.js';

export type KineticGalleryLayout = 'matrix' | 'compare' | 'blueprint';
export type KineticCategoryFilter = 'all' | KineticLoaderGroup;

export interface KineticGroupMeta {
  readonly id: KineticLoaderGroup;
  readonly euId: string;
  readonly displayName: string;
  readonly filterLabel: string;
  readonly indexRange: string;
  readonly subtitle: string;
}

export interface KineticModelSpec extends KineticLoaderModel {
  readonly primitiveCount: number;
  readonly svgBytes: number;
  readonly frequencyHz: number;
  readonly categoryLabel: string;
}

export const KINETIC_GROUPS: readonly KineticGroupMeta[] = [
  {
    id: 'mechanics',
    euId: 'eu_L2_kl_group_mechanics',
    displayName: '01 · Mechanical & Cyclical',
    filterLabel: 'Mechanical',
    indexRange: '01–06',
    subtitle: 'Circular rotation, lemniscate sweep, spring rebound, and articulated linkages',
  },
  {
    id: 'dynamics',
    euId: 'eu_L2_kl_group_dynamics',
    displayName: '02 · Orbital & Elastic Dynamics',
    filterLabel: 'Orbital',
    indexRange: '07–12',
    subtitle: 'Parabolic trajectories, harmonic shuttle beams, morphing contours, and spiral collapse',
  },
  {
    id: 'signals',
    euId: 'eu_L2_kl_group_signals',
    displayName: '03 · Signals & Telemetry Gauges',
    filterLabel: 'Signals',
    indexRange: '13–18',
    subtitle: 'Concentric phase pulses, waypoint grid scan, isometric traversal, and dial readouts',
  },
] as const;

export const KINETIC_SPEED_PRESETS = [0.5, 1.0, 1.5, 2.0] as const;

const GROUP_LABEL_MAP: Readonly<Record<KineticLoaderGroup, string>> = {
  mechanics: 'Mechanical',
  dynamics: 'Orbital',
  signals: 'Signals',
};

function estimateSvgBytes(model: KineticLoaderModel): number {
  const sample = model.frame(model.still);
  let bytes = 128;
  for (const sp of model.staticPaths ?? []) bytes += sp.d.length + 34;
  for (const sc of model.staticCircles ?? []) bytes += String(sc.cx).length + String(sc.cy).length + 42;
  for (const dp of model.dynamicParts) {
    const attrs = sample[dp.part] ?? {};
    bytes += 48 + Object.values(attrs).reduce<number>((sum, v) => sum + String(v).length + 8, 0);
  }
  for (const st of model.staticTexts ?? []) bytes += st.text.length + 36;
  return bytes;
}

export const KINETIC_SPECIMENS: readonly KineticModelSpec[] = KINETIC_LOADER_MODELS.map((model) => {
  const primitiveCount =
    (model.staticPaths?.length ?? 0) +
    (model.staticCircles?.length ?? 0) +
    model.dynamicParts.length +
    (model.staticTexts?.length ?? 0);
  return {
    ...model,
    primitiveCount,
    svgBytes: estimateSvgBytes(model),
    frequencyHz: Number((1 / model.period).toFixed(2)),
    categoryLabel: GROUP_LABEL_MAP[model.group],
  };
});

export function isKineticGalleryLayout(value: unknown): value is KineticGalleryLayout {
  return value === 'matrix' || value === 'compare' || value === 'blueprint';
}

export function isKineticCategoryFilter(value: unknown): value is KineticCategoryFilter {
  return value === 'all' || value === 'mechanics' || value === 'dynamics' || value === 'signals';
}

export function buildLoaderCssSnippet(modelId: string, speed: number): string {
  return exportLoaderCssKeyframes(modelId, { speed, steps: 64 });
}

export function buildLoaderReactSnippet(model: KineticModelSpec, speed: number): string {
  const compName = `KineticLoader${model.id}`;
  const durationSec = (model.period / speed).toFixed(2);
  const sample = model.frame(model.still);
  const staticPathLines = (model.staticPaths ?? [])
    .map((p) => `        <path className="track" d="${p.d}" />`)
    .join('\n');
  const staticCircleLines = (model.staticCircles ?? [])
    .map((c) => `        <circle className="track" cx={${c.cx}} cy={${c.cy}} r={${c.r}} />`)
    .join('\n');
  const dynamicLines = model.dynamicParts
    .map((dp) => {
      const attrs = sample[dp.part] ?? {};
      if (dp.tag === 'circle') {
        return `        <circle data-part="${dp.part}" className="${dp.className.replace('kw-kl-', '')}" cx={${attrs.cx ?? 48}} cy={${attrs.cy ?? 36}} r={${attrs.r ?? 3.45}} />`;
      }
      if (dp.tag === 'text') {
        return `        <text data-part="${dp.part}" className="reading" x={${dp.attrs?.x ?? 48}} y={${dp.attrs?.y ?? 55.5}}>${attrs.text ?? '50.0'}</text>`;
      }
      return `        <path data-part="${dp.part}" className="trace" d="${attrs.d ?? dp.attrs?.d ?? ''}" />`;
    })
    .join('\n');

  const bodyLines = [staticPathLines, staticCircleLines, dynamicLines].filter(Boolean).join('\n');

  return `// Standalone React 19 Specimen · ${model.id} ${model.name} (${durationSec}s @ ${speed.toFixed(1)}x)
// Pair with the 64-frame CSS @keyframes snippet for zero-JS motion.
import React from 'react';

export function ${compName}({ size = 96 }: { size?: number }) {
  return (
    <figure className="kinetic-loader-${model.id}" aria-label="${model.id} ${model.name}">
      <svg viewBox="0 0 96 72" width={size} height={Math.round(size * 0.75)} role="img">
${bodyLines}
      </svg>
    </figure>
  );
}
`;
}
