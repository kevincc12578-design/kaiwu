import { RAW_EU_ID_NAME_PATTERN } from '../eu-level.js';
import { hashCanonical } from '../hash.js';
import type { EuArchetypeComponentName } from './archetypes.js';
import type {
  Eu3DomainSource,
  Eu3Edge,
  Eu3EpistemicGuard,
  Eu3EpistemicStatus,
  Eu3Identity,
  Eu3Level,
  Eu3MetaSlot,
  Eu3ProvenanceTrait,
  Eu3TraitMap,
  Eu3Unit,
} from './types.js';

export function makeLiteralGuard<const T extends readonly string[]>(values: T) {
  const set: ReadonlySet<string> = new Set<string>(values);
  return (value: unknown): value is T[number] => typeof value === 'string' && set.has(value);
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function pushMapItem<K, V>(map: Map<K, V[]>, key: K, item: V): void {
  const list = map.get(key);
  if (list) list.push(item);
  else map.set(key, [item]);
}

export function sanitizeEuDisplayName(candidate: string | undefined, fallback: string): string {
  const trimmed = typeof candidate === 'string' ? candidate.trim() : '';
  return !trimmed || RAW_EU_ID_NAME_PATTERN.test(trimmed) ? fallback : trimmed;
}

export const EPISTEMIC_SEVERITY_RANK: Readonly<Record<Eu3EpistemicStatus, number>> = Object.freeze({
  verified: 0,
  not_evaluated: 1,
  unknown: 2,
  stale: 3,
  infeasible: 4,
  conflict: 5,
  action_forbidden: 6,
});

export function worstEpistemicStatus(statuses: readonly Eu3EpistemicStatus[]): Eu3EpistemicStatus {
  if (statuses.length === 0) return 'not_evaluated';
  return statuses.reduce<Eu3EpistemicStatus>(
    (worst, cur) => (EPISTEMIC_SEVERITY_RANK[cur] > EPISTEMIC_SEVERITY_RANK[worst] ? cur : worst),
    'verified',
  );
}

/** 17 枚基线组件名 → 规范注册表组件 ID 单一事实源 */
export const COMPONENT_REGISTRY_ID: Readonly<Record<EuArchetypeComponentName, string>> = Object.freeze({
  PageWork: '@kaiwu/eu-assembly-renderer',
  AppShell: '@kaiwu/eu-app-shell',
  NavRail: '@kaiwu/eu-nav-rail',
  PageHeader: '@kaiwu/eu-page-header',
  FilterBar: '@kaiwu/eu-filter-bar',
  MetricCardStrip: '@kaiwu/eu-metric-card-strip',
  DataTable: '@kaiwu/eu-data-table',
  BoardColumns: '@kaiwu/eu-board-columns',
  DetailDrawer: '@kaiwu/eu-detail-drawer',
  SectionCard: '@kaiwu/eu-section-card',
  TabSwitch: '@kaiwu/eu-tab-switch',
  FormField: '@kaiwu/eu-form-field',
  ActionButton: '@kaiwu/eu-action-button',
  ConfirmModal: '@kaiwu/eu-confirm-modal',
  StatusBadge: '@kaiwu/eu-status-badge',
  EmptyState: '@kaiwu/eu-empty-state',
  ToastBar: '@kaiwu/eu-toast-bar',
});

/** 计算 Eu3Unit 的规范内容摘要（chash），确保同 eid 下内容变化必然改变 chash */
export function computeEu3UnitChash(unit: {
  readonly eid: string;
  readonly displayName: string;
  readonly metaSlot: string;
  readonly level: string;
  readonly parentEid: string | null;
  readonly childrenEids: readonly string[];
  readonly domainSource: string;
  readonly domainTag: string;
  readonly guardStatus: Eu3EpistemicStatus;
  readonly traits: Record<string, unknown>;
}): string {
  const { provenance, ...otherTraits } = unit.traits;
  const normalizedProvenance =
    provenance && typeof provenance === 'object'
      ? { ...(provenance as Record<string, unknown>), identity: undefined }
      : undefined;
  return hashCanonical({
    eid: unit.eid,
    displayName: unit.displayName,
    metaSlot: unit.metaSlot,
    level: unit.level,
    parentEid: unit.parentEid,
    childrenEids: unit.childrenEids,
    domainSource: unit.domainSource,
    domainTag: unit.domainTag,
    guardStatus: unit.guardStatus,
    traits: {
      ...otherTraits,
      ...(normalizedProvenance ? { provenance: normalizedProvenance } : {}),
    },
  });
}

export type Eu3ProvenanceExtra = Omit<Eu3ProvenanceTrait, 'identity' | 'origin' | 'epistemicStatus' | 'sourceRefs'> & {
  readonly sourceRefs?: readonly string[];
};

export interface BuildEu3UnitParams {
  readonly eid: string;
  readonly rid: string;
  readonly oid: string;
  readonly displayName: string;
  readonly metaSlot: Eu3MetaSlot;
  readonly level: Eu3Level;
  readonly parentEid: string | null;
  readonly childrenEids: readonly string[];
  readonly domainSource: Eu3DomainSource;
  readonly domainTag: string;
  readonly guard: Eu3EpistemicGuard;
  readonly traits: Partial<Eu3TraitMap>;
  readonly provenanceOrigin: Eu3ProvenanceTrait['origin'];
  readonly provenanceExtra?: Eu3ProvenanceExtra;
}

export function buildEu3Unit(params: BuildEu3UnitParams): Eu3Unit {
  const extra = params.provenanceExtra;
  const provenanceBase = {
    origin: params.provenanceOrigin,
    sourceRefs: extra?.sourceRefs ?? params.guard.sourceRefs,
    ...(extra?.assetIds ? { assetIds: extra.assetIds } : {}),
    ...(extra?.findingRefs ? { findingRefs: extra.findingRefs } : {}),
    ...(extra?.incidentRuleRefs ? { incidentRuleRefs: extra.incidentRuleRefs } : {}),
    ...(extra?.styleDnaSha256 ? { styleDnaSha256: extra.styleDnaSha256 } : {}),
    ...(extra?.generatorMode ? { generatorMode: extra.generatorMode } : {}),
    ...(extra?.promptHint ? { promptHint: extra.promptHint } : {}),
    epistemicStatus: params.guard.status,
  };
  const chash = computeEu3UnitChash({
    eid: params.eid,
    displayName: params.displayName,
    metaSlot: params.metaSlot,
    level: params.level,
    parentEid: params.parentEid,
    childrenEids: params.childrenEids,
    domainSource: params.domainSource,
    domainTag: params.domainTag,
    guardStatus: params.guard.status,
    traits: { ...params.traits, provenance: provenanceBase },
  });
  const identity: Eu3Identity = { eid: params.eid, rid: params.rid, chash, oid: params.oid };
  return {
    identity,
    displayName: params.displayName,
    metaSlot: params.metaSlot,
    level: params.level,
    parentEid: params.parentEid,
    childrenEids: [...params.childrenEids],
    domainSource: params.domainSource,
    domainTag: params.domainTag,
    guard: params.guard,
    traits: {
      ...params.traits,
      provenance: { identity, ...provenanceBase },
    },
  };
}

/** 同步单元 guard 状态与 provenance，并确定性重算四维身份 chash */
export function recomputeEu3Unit(unit: Eu3Unit): Eu3Unit {
  const syncedTraits = unit.traits.provenance
    ? { ...unit.traits, provenance: { ...unit.traits.provenance, epistemicStatus: unit.guard.status } }
    : unit.traits;
  const chash = computeEu3UnitChash({
    eid: unit.identity.eid,
    displayName: unit.displayName,
    metaSlot: unit.metaSlot,
    level: unit.level,
    parentEid: unit.parentEid,
    childrenEids: unit.childrenEids,
    domainSource: unit.domainSource,
    domainTag: unit.domainTag,
    guardStatus: unit.guard.status,
    traits: syncedTraits as Record<string, unknown>,
  });
  const identity: Eu3Identity = { ...unit.identity, chash };
  return {
    ...unit,
    identity,
    traits: syncedTraits.provenance
      ? { ...syncedTraits, provenance: { ...syncedTraits.provenance, identity } }
      : syncedTraits,
  };
}

export function makeComposeEdge(parentEid: string, childEid: string, guard: Eu3EpistemicGuard): Eu3Edge {
  return {
    id: `compose:${parentEid}->${childEid}`,
    kind: 'compose',
    fromEid: parentEid,
    toEid: childEid,
    label: '组成包含',
    guard,
  };
}
