import { clamp } from '../../shared/hooks.js';
import type { QuadrupolePaletteId, QuadrupoleThemeMode } from './quadrupole-theme.js';

export type QuadrupoleBudgetTier = 'shader_single_pass' | 'instanced_mesh';
export type QuadrupolePresetId = 'vortex' | 'harmonic' | 'lattice' | 'inversion';
export type QuadrupoleLayoutMode = 'split' | 'matrix';
export type QuadrupoleLayerFilter = 'all' | 'poles' | 'dipoles';

/** Structural projection compatible with @kaiwu/core-contracts SemanticContentPayload. */
export interface QuadrupoleSemanticContent {
  readonly title?: string;
  readonly domain?: string;
  readonly artDirectionThesis?: string;
  readonly narrativeAtoms?: Readonly<
    Record<string, string | number | boolean | Record<string, unknown>>
  >;
  readonly nodeBriefs?: Readonly<
    Record<
      string,
      {
        readonly name: string;
        readonly intent: string;
        readonly dataBindingKey?: string;
        readonly mutable: 'LOCKED' | 'SLOT_ONLY' | 'OPEN';
      }
    >
  >;
}

export interface QuadrupoleNarrativeCopy {
  readonly brandTitle: string;
  readonly brandSubtitle: string;
  readonly heroEyebrow: string;
  readonly heroTitleLead: string;
  readonly heroTitleAccent: string;
  readonly heroSummary: string;
  readonly tuningEyebrow: string;
  readonly tuningTitle: string;
  readonly tuningSummary: string;
  readonly proxyEyebrow: string;
  readonly proxyTitle: string;
  readonly proxySummary: string;
  readonly monographEyebrow: string;
  readonly monographTitle: string;
  readonly monographSummary: string;
  readonly monographFootnote: string;
}

export interface QuadrupolePresetSpec {
  readonly id: QuadrupolePresetId;
  readonly name: string;
  readonly code: string;
  readonly description: string;
  readonly fluxGain: number;
  readonly harmonics: number;
  readonly orbitRadius: number;
  readonly damping: number;
  readonly aspect: number;
  readonly polarity: 1 | -1;
}

export interface QuadrupoleScrollChapterSpec {
  readonly id: 'ch-01' | 'ch-02' | 'ch-03' | 'ch-04';
  readonly euId: string;
  readonly navLabel: string;
  readonly start: number;
  readonly end: number;
}

export const QUADRUPOLE_FRAMES_PER_CYCLE = 720;
export const QUADRUPOLE_INITIAL_FRAME = 42;
export const QUADRUPOLE_REDUCED_FRAME = 240;
export const QUADRUPOLE_INSTANCE_COUNT = 360;
export const QUADRUPOLE_TRIS_PER_DIPOLE = 12;

export const QUADRUPOLE_CHAPTERS: readonly QuadrupoleScrollChapterSpec[] = [
  { id: 'ch-01', euId: 'eu_L2_qp_ch_hero', navLabel: '01 Singularity', start: 0.0, end: 0.25 },
  { id: 'ch-02', euId: 'eu_L2_qp_ch_tuning', navLabel: '02 Tuning', start: 0.2, end: 0.55 },
  { id: 'ch-03', euId: 'eu_L2_qp_ch_proxy', navLabel: '03 Calibration', start: 0.45, end: 0.8 },
  { id: 'ch-04', euId: 'eu_L2_qp_ch_monograph', navLabel: '04 Monograph', start: 0.7, end: 0.98 },
] as const;

export const QUADRUPOLE_PRESET_ORDER: readonly QuadrupolePresetId[] = [
  'vortex',
  'harmonic',
  'lattice',
  'inversion',
] as const;

export const QUADRUPOLE_PRESETS: Readonly<Record<QuadrupolePresetId, QuadrupolePresetSpec>> = {
  vortex: {
    id: 'vortex',
    name: 'Vortex Quadrupole',
    code: 'Q-01',
    description: 'Four symmetric alternating poles generating helical logarithmic streamlines and phase interference.',
    fluxGain: 1.12,
    harmonics: 4,
    orbitRadius: 0.52,
    damping: 0.46,
    aspect: 1.0,
    polarity: 1,
  },
  harmonic: {
    id: 'harmonic',
    name: 'Harmonic Trap',
    code: 'Q-02',
    description: 'Tightly confined core orbit folding equipotential shells into a high-gradient magnetic saddle.',
    fluxGain: 1.48,
    harmonics: 6,
    orbitRadius: 0.38,
    damping: 0.28,
    aspect: 1.0,
    polarity: 1,
  },
  lattice: {
    id: 'lattice',
    name: 'Split Dipole Lattice',
    code: 'Q-03',
    description: 'Anisotropic pole pairs stretching the central hyperbolic null into a wide dipole array.',
    fluxGain: 0.94,
    harmonics: 3,
    orbitRadius: 0.62,
    damping: 0.62,
    aspect: 0.66,
    polarity: 1,
  },
  inversion: {
    id: 'inversion',
    name: 'Phase Inversion',
    code: 'Q-04',
    description: 'Conjugate charge reversal inverting streamline chirality and dipole torque vectors across all quadrants.',
    fluxGain: 1.24,
    harmonics: 4,
    orbitRadius: 0.54,
    damping: 0.52,
    aspect: 1.0,
    polarity: -1,
  },
};

export interface QuadrupoleSpecCard {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly metric: string;
  readonly summary: string;
  readonly domainTag: string;
}

export const QUADRUPOLE_MONOGRAPH_CARDS: readonly QuadrupoleSpecCard[] = [
  {
    id: 'spec-pipeline',
    code: 'S3D-01 / 02',
    title: 'Single-Context Dual Tier',
    metric: '1 ctx · 1↔2 draws',
    summary:
      'Stage 0 renders the complex potential in a 1-triangle fullscreen pass; Stage 1 hot-swaps 360 instanced 3D magnetic dipole needles in the exact same WebGL2 context.',
    domainTag: 'GPU BUDGET',
  },
  {
    id: 'spec-guards',
    code: 'S3D-04',
    title: 'Four-Guard Resilience',
    metric: '<20ms SVG · 0 delta',
    summary:
      'Zero draws when hidden, synchronous SVG equipotential fallback on context loss or lowGpu, single-frame lock under reduced motion, and deterministic VAO/buffer disposal.',
    domainTag: 'DEGRADATION',
  },
  {
    id: 'spec-proxy',
    code: 'S3D-03',
    title: 'Optical Proxy Calibration',
    metric: '≤0.50 px drift · 0 occl.',
    summary:
      'DOM-synced magnetic trap apertures publish live bounding rectangles per frame while exact-glyph-rect reels stream peak Tesla flux without text occlusion.',
    domainTag: 'DOM SYNC',
  },
  {
    id: 'spec-harmonics',
    code: 'WB-01 / V-02',
    title: 'Harmonic Trap Envelope',
    metric: '0.40–1.80 T · H2–H6',
    summary:
      'Four monotonic scroll chapters pair with four WCAG-AA spectral palettes across dark vacuum and light alabaster laboratory themes.',
    domainTag: 'PHYSICS & A11Y',
  },
] as const;

export function isQuadrupoleBudgetTier(value: unknown): value is QuadrupoleBudgetTier {
  return value === 'shader_single_pass' || value === 'instanced_mesh';
}

export function isQuadrupolePresetId(value: unknown): value is QuadrupolePresetId {
  return typeof value === 'string' && Object.hasOwn(QUADRUPOLE_PRESETS, value);
}

export function isQuadrupoleLayoutMode(value: unknown): value is QuadrupoleLayoutMode {
  return value === 'split' || value === 'matrix';
}

export function computeChapterProgress(scrollRatio: number, start: number, end: number): number {
  const span = Math.max(0.0001, end - start);
  return clamp((scrollRatio - start) / span, 0, 1);
}

export function computeQuadrupolePoles(input: {
  frame: number;
  orbitRadius: number;
  aspect: number;
  scrollPhase: number;
  damping: number;
}): Float32Array {
  const out = new Float32Array(8);
  const turn = Math.PI * 2;
  const phase = (input.frame / QUADRUPOLE_FRAMES_PER_CYCLE) * turn;
  const angle =
    0.58 + phase + (0.24 - input.damping * 0.14) * Math.sin(2 * phase) + input.scrollPhase * 0.65;
  const radialBreath = 1 + 0.065 * Math.sin(2 * phase + input.scrollPhase) * (1.15 - input.damping * 0.5);
  const r = clamp(input.orbitRadius, 0.28, 0.74) * radialBreath;

  for (let i = 0; i < 4; i += 1) {
    const theta = angle + (i * Math.PI) / 2;
    const dist = r * (i % 2 === 0 ? 1 : input.aspect);
    out[i * 2 + 0] = dist * Math.cos(theta);
    out[i * 2 + 1] = dist * Math.sin(theta);
  }
  return out;
}

export function computePeakFluxTesla(input: {
  fluxGain: number;
  harmonics: number;
  orbitRadius: number;
  damping: number;
  budgetTier: QuadrupoleBudgetTier;
}): number {
  const radiusFactor = 0.52 / Math.max(0.28, input.orbitRadius);
  const harmonicBoost = 1 + (input.harmonics - 2) * 0.085;
  const tierCalibration = input.budgetTier === 'instanced_mesh' ? 1.04 : 1.0;
  const dampingFactor = 1.08 - input.damping * 0.14;
  return Number((3.65 * input.fluxGain * radiusFactor * harmonicBoost * dampingFactor * tierCalibration).toFixed(2));
}

export function formatFluxTesla(tesla: number): string {
  return `${tesla.toFixed(2)} T`;
}

export function formatFrameCounter(frame: number): string {
  const safe = ((Math.floor(frame) % QUADRUPOLE_FRAMES_PER_CYCLE) + QUADRUPOLE_FRAMES_PER_CYCLE) % QUADRUPOLE_FRAMES_PER_CYCLE;
  return `F${String(safe).padStart(3, '0')}/${QUADRUPOLE_FRAMES_PER_CYCLE}`;
}

function readNarrativeString(
  atoms: Readonly<Record<string, unknown>> | undefined,
  keys: readonly string[],
  fallback: string,
): string {
  if (!atoms) return fallback;
  for (const key of keys) {
    const val = atoms[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const record = val as Record<string, unknown>;
      for (const nestedKey of keys) {
        const nested = record[nestedKey];
        if (typeof nested === 'string' && nested.trim()) {
          return nested.trim();
        }
      }
    }
  }
  return fallback;
}

export function resolveQuadrupoleNarrative(
  semanticContent: QuadrupoleSemanticContent | undefined,
): QuadrupoleNarrativeCopy {
  const atoms = semanticContent?.narrativeAtoms;
  const heroHeadline = readNarrativeString(
    atoms,
    ['atom-qp-hero-title', 'heroTitle', 'headline'],
    '',
  );

  let heroTitleLead = 'Quadru';
  let heroTitleAccent = 'pole.';
  if (heroHeadline) {
    const parts = heroHeadline.split(/\s+/);
    if (parts.length >= 2) {
      heroTitleLead = `${parts.slice(0, -1).join(' ')} `;
      heroTitleAccent = parts[parts.length - 1]!;
    } else if (/^quadrupole\.?$/i.test(heroHeadline)) {
      heroTitleLead = heroHeadline.slice(0, 6);
      heroTitleAccent = heroHeadline.slice(6);
    } else if (heroHeadline.length > 5) {
      const mid = Math.ceil(heroHeadline.length * 0.55);
      heroTitleLead = heroHeadline.slice(0, mid);
      heroTitleAccent = heroHeadline.slice(mid);
    } else {
      heroTitleLead = heroHeadline;
      heroTitleAccent = '';
    }
  }

  return {
    brandTitle: readNarrativeString(atoms, ['atom-qp-brand', 'brandTitle'], 'QUADRUPOLE'),
    brandSubtitle: readNarrativeString(
      atoms,
      ['atom-qp-brand-sub', 'brandSubtitle'],
      'TRAP STAGE · v3.6',
    ),
    heroEyebrow: readNarrativeString(
      atoms,
      ['atom-qp-hero-eyebrow', 'heroEyebrow'],
      'SINGLE-CONTEXT QUADRUPOLE MAGNETIC TRAP · 四极电磁场',
    ),
    heroTitleLead,
    heroTitleAccent,
    heroSummary: readNarrativeString(
      atoms,
      ['atom-qp-hero-summary', 'heroSummary', 'summary'],
      'Four alternating magnetic poles sculpt a live complex logarithmic potential. Switch seamlessly between a 1-triangle optical shader and 360 instanced 3D dipole needles inside one WebGL2 context.',
    ),
    tuningEyebrow: readNarrativeString(
      atoms,
      ['atom-qp-tuning-eyebrow', 'tuningEyebrow'],
      'CHAPTER 02 · HARMONIC FIELD TUNING',
    ),
    tuningTitle: readNarrativeString(
      atoms,
      ['atom-qp-tuning-title', 'tuningTitle'],
      'Tune the trap in real time.',
    ),
    tuningSummary: readNarrativeString(
      atoms,
      ['atom-qp-tuning-summary', 'tuningSummary'],
      'Modulate magnetic flux gain, multipole harmonic order, orbit confinement, and live GPU budget tier without recreating the WebGL2 context.',
    ),
    proxyEyebrow: readNarrativeString(
      atoms,
      ['atom-qp-proxy-eyebrow', 'proxyEyebrow'],
      'CHAPTER 03 · MAGNETIC PROXY CALIBRATION',
    ),
    proxyTitle: readNarrativeString(
      atoms,
      ['atom-qp-proxy-title', 'proxyTitle'],
      'Sub-pixel 3D DOM lock.',
    ),
    proxySummary: readNarrativeString(
      atoms,
      ['atom-qp-proxy-summary', 'proxySummary'],
      'The locked optical proxy synchronizes projected screen coordinates within 0.5px while an exact-glyph-rect reel streams live Tesla flux with zero text occlusion.',
    ),
    monographEyebrow: readNarrativeString(
      atoms,
      ['atom-qp-monograph-eyebrow', 'monographEyebrow'],
      'CHAPTER 04 · VECTOR FALLBACK & MONOGRAPH',
    ),
    monographTitle: readNarrativeString(
      atoms,
      ['atom-qp-monograph-title', 'monographTitle'],
      'Field monograph & guards.',
    ),
    monographSummary: readNarrativeString(
      atoms,
      ['atom-qp-monograph-summary', 'monographSummary'],
      'Inspect the complete mathematical envelope, toggle the publication-grade SVG equipotential plate, or open the keyboard-trapped specification dialog.',
    ),
    monographFootnote: readNarrativeString(
      atoms,
      ['atom-qp-monograph-footnote', 'monographFootnote'],
      'Kaiwu v3.6 Adaptive-EU Spatial Flagship · Dual-track React 19 + Offline Single-File HTML',
    ),
  };
}

export interface QuadrupoleInitialConfig {
  readonly theme: QuadrupoleThemeMode;
  readonly palette: QuadrupolePaletteId;
  readonly budgetTier: QuadrupoleBudgetTier;
  readonly preset: QuadrupolePresetId;
  readonly layout: QuadrupoleLayoutMode;
  readonly fluxGain: number;
  readonly harmonics: number;
}
