import { RAW_EU_ID_NAME_PATTERN } from '../eu-level.js';
import { computeEu3UnitChash, recomputeEu3Unit } from './internal.js';
import {
  EU3_EPISTEMIC_STATUSES,
  EU3_PROJECTION_SCHEMA_VERSION,
  EU3_VISUAL_BUCKET_META,
  createEu3Guard,
  eu3LevelAt,
  eu3LevelIndex,
  isEu3EdgeKind,
  isEu3EpistemicStatus,
  isEu3Level,
  isEu3MetaSlot,
  toEu3VisualBucket,
  type Eu3EpistemicStatus,
  type Eu3EpistemicSummary,
  type Eu3LockGuardTrait,
  type Eu3MigrationGap,
  type Eu3Projection,
  type Eu3Unit,
  type Eu3ValidationIssue,
  type Eu3ValidationResult,
  type Eu3VisualBucket,
} from './types.js';

export { computeEu3UnitChash };

/**
 * 纯函数投影映射：重命名指定 EU 单元（用于草稿预览及投影交换律验证）
 * 满足：project(rename(source)) === mapEu3UnitName(project(source))
 */
export function mapEu3UnitName(
  projection: Eu3Projection,
  eid: string,
  nextDisplayName: string,
): Eu3Projection {
  return {
    ...projection,
    units: projection.units.map((unit) =>
      unit.identity.eid === eid ? recomputeEu3Unit({ ...unit, displayName: nextDisplayName }) : unit,
    ),
  };
}

export interface Eu3LockUpdatePatch {
  readonly mutability: Eu3LockGuardTrait['mutability'];
  readonly rationale?: string;
}

const MISSING_LOCK_RATIONALE_DETAIL =
  '锁定节点缺少显式锁定理由（lockRationale），按 EU 3.0 诚实原则标记为 unknown';

/**
 * 纯函数投影映射：更新指定 EU 单元的锁定状态与理由（用于草稿预览及投影交换律验证）
 * 严守 EU 3.0 诚实迁移不变量：LOCKED 但缺 rationale 时显式记入 migrationGaps 并降级为 unknown。
 */
export function mapEu3UnitLock(
  projection: Eu3Projection,
  eid: string,
  patch: Eu3LockUpdatePatch,
): Eu3Projection {
  let matched = false;
  const nextGaps: Eu3MigrationGap[] = projection.migrationGaps.filter(
    (gap) => !(gap.eid === eid && gap.field === 'lockGuard.rationale'),
  );
  const nextUnits = projection.units.map((unit) => {
    if (unit.identity.eid !== eid) return unit;
    matched = true;
    const { rationale: _prevRationale, protectedSubject: _prevProtected, ...restLock } =
      unit.traits.lockGuard ?? { mutability: patch.mutability };
    const rationale = patch.rationale?.trim() || undefined;
    const protectedSubject =
      unit.domainSource === 'v36_contract'
        ? unit.metaSlot === 'subject' && patch.mutability === 'LOCKED'
          ? true
          : undefined
        : unit.traits.lockGuard?.protectedSubject;

    const nextLockGuard: Eu3LockGuardTrait = {
      ...restLock,
      mutability: patch.mutability,
      ...(rationale !== undefined ? { rationale } : {}),
      ...(protectedSubject !== undefined ? { protectedSubject } : {}),
    };

    let nextGuard = unit.guard;
    if (patch.mutability === 'LOCKED' && !rationale) {
      nextGaps.push({
        eid,
        field: 'lockGuard.rationale',
        status: 'unknown',
        detail: MISSING_LOCK_RATIONALE_DETAIL,
      });
      if (unit.guard.status === 'verified') {
        nextGuard = createEu3Guard('unknown', MISSING_LOCK_RATIONALE_DETAIL, {
          sourceRefs: unit.guard.sourceRefs,
          missingKind: 'missing_evidence',
        });
      }
    } else if (unit.guard.status === 'unknown' && unit.guard.reason === MISSING_LOCK_RATIONALE_DETAIL) {
      nextGuard = createEu3Guard('verified', '节点已通过声明范围内证伪与契约核对', {
        sourceRefs: unit.guard.sourceRefs,
      });
    }

    return recomputeEu3Unit({
      ...unit,
      guard: nextGuard,
      traits: { ...unit.traits, lockGuard: nextLockGuard },
    });
  });

  return matched ? { ...projection, units: nextUnits, migrationGaps: nextGaps } : projection;
}

/**
 * 校验 EU 3.0 投影全量不变量：
 * 1. 永久封闭 6 元槽位
 * 2. 四维身份完整性 (eid, rid, chash, oid)
 * 3. 绝对参照层级树 (root=L0, parentEid <-> childrenEids 双向一致, 严格 L(parent)+1, 无环, 无孤儿, <= L5)
 * 4. 严禁裸 eu_L* 展示名
 * 5. 5 类工程边端点完整性与守卫动作互斥性
 * 6. 诚实迁移不变量（带 unknown 缺口的节点禁止伪造为 verified）
 */
export function validateEu3Projection(projection: Eu3Projection): Eu3ValidationResult {
  const issues: Eu3ValidationIssue[] = [];
  const fail = (
    code: Eu3ValidationIssue['code'],
    message: string,
    target?: { readonly eid?: string; readonly edgeId?: string },
  ) => {
    issues.push({
      code,
      ...(target?.eid !== undefined ? { eid: target.eid } : {}),
      ...(target?.edgeId !== undefined ? { edgeId: target.edgeId } : {}),
      message,
    });
  };

  if (projection.schemaVersion !== EU3_PROJECTION_SCHEMA_VERSION) {
    fail(
      'INVALID_SCHEMA_VERSION',
      `Expected schemaVersion "${EU3_PROJECTION_SCHEMA_VERSION}", got "${String(projection.schemaVersion)}".`,
    );
  }

  const unitMap = new Map<string, Eu3Unit>();
  for (const unit of projection.units) {
    const { identity } = unit;
    const eid = identity?.eid;
    if (
      !identity ||
      !identity.eid.trim() ||
      !identity.rid.trim() ||
      !identity.oid.trim() ||
      !identity.chash.startsWith('sha256:') ||
      identity.chash.length < 15
    ) {
      fail('INVALID_IDENTITY', `Unit "${eid ?? '<missing>'}" has incomplete 4D identity (eid, rid, chash, oid).`, { eid });
    }

    if (eid) {
      if (unitMap.has(eid)) {
        fail('DUPLICATE_EID', `Duplicate EU 3.0 eid "${eid}".`, { eid });
      } else {
        unitMap.set(eid, unit);
      }
    }

    if (!isEu3MetaSlot(unit.metaSlot)) {
      fail('INVALID_META_SLOT', `Unit "${eid}" uses non-closed metaSlot "${String(unit.metaSlot)}".`, { eid });
    }
    if (!isEu3Level(unit.level)) {
      fail('INVALID_LEVEL', `Unit "${eid}" uses invalid level "${String(unit.level)}".`, { eid });
    }

    const trimmedName = typeof unit.displayName === 'string' ? unit.displayName.trim() : '';
    if (!trimmedName) {
      fail('EMPTY_DISPLAY_NAME', `Unit "${eid}" displayName must not be empty.`, { eid });
    } else if (RAW_EU_ID_NAME_PATTERN.test(trimmedName)) {
      fail('RAW_EU_DISPLAY_NAME', `Unit "${eid}" displayName "${unit.displayName}" must not expose raw eu_L* identifier.`, { eid });
    }

    if (!isEu3EpistemicStatus(unit.guard?.status)) {
      fail('INVALID_EPISTEMIC_STATUS', `Unit "${eid}" has invalid epistemic status "${String(unit.guard?.status)}".`, { eid });
    } else {
      const overlap = unit.guard.allowedActions.filter((action) => unit.guard.blockedActions.includes(action));
      if (overlap.length > 0) {
        fail('CONFLICTING_GUARD_ACTIONS', `Unit "${eid}" guard allows and blocks the same action(s): ${overlap.join(', ')}.`, { eid });
      }
    }
  }

  // 根节点绝对参照校验
  const root = unitMap.get(projection.rootEid);
  if (!root) {
    fail('MISSING_ROOT', `Root unit "${projection.rootEid}" is missing from projection.units.`, { eid: projection.rootEid });
  } else {
    if (root.level !== 'L0') {
      fail('ROOT_LEVEL_INVALID', `Root unit "${root.identity.eid}" must have absolute level L0, got ${root.level}.`, { eid: root.identity.eid });
    }
    if (root.parentEid !== null) {
      fail('ROOT_HAS_PARENT', `Root unit "${root.identity.eid}" must have parentEid === null, got "${root.parentEid}".`, { eid: root.identity.eid });
    }
  }

  // 逐节点父子双向引用与绝对参照层差校验
  const levelReported = new Set<string>();
  for (const unit of projection.units) {
    const eid = unit.identity.eid;
    if (eid !== projection.rootEid && unit.parentEid === null) {
      fail('MISSING_PARENT', `Non-root unit "${eid}" has parentEid === null.`, { eid });
    }
    if (unit.parentEid !== null) {
      const parent = unitMap.get(unit.parentEid);
      if (!parent) {
        fail('MISSING_PARENT', `Unit "${eid}" references missing parentEid "${unit.parentEid}".`, { eid });
      } else {
        if (!parent.childrenEids.includes(eid)) {
          fail('PARENT_CHILD_MISMATCH', `Unit "${eid}" declares parentEid "${parent.identity.eid}", which does not list it in childrenEids.`, { eid });
        }
        if (isEu3Level(parent.level) && isEu3Level(unit.level)) {
          const expectedLevel = eu3LevelAt(eu3LevelIndex(parent.level) + 1);
          if (expectedLevel === null) {
            levelReported.add(eid);
            fail('DEPTH_OVERFLOW', `Unit "${eid}" under parent "${parent.identity.eid}" (${parent.level}) exceeds maximum level L5.`, { eid });
          } else if (unit.level !== expectedLevel) {
            levelReported.add(eid);
            fail('LEVEL_HIERARCHY_VIOLATION', `Unit "${eid}" has absolute level ${unit.level}, expected ${expectedLevel} under parent "${parent.identity.eid}" (${parent.level}).`, { eid });
          }
        }
      }
    }

    for (const childEid of unit.childrenEids) {
      const child = unitMap.get(childEid);
      if (!child) {
        fail('PARENT_CHILD_MISMATCH', `Unit "${eid}" lists missing child "${childEid}" in childrenEids.`, { eid });
      } else if (child.parentEid !== eid) {
        fail('PARENT_CHILD_MISMATCH', `Unit "${eid}" lists child "${childEid}", whose parentEid is "${String(child.parentEid)}".`, { eid: childEid });
      }
    }
  }

  // 从 rootEid 深度遍历校验环、绝对深度与可达性
  if (root) {
    const visited = new Set<string>();
    const activeStack = new Set<string>();

    const walk = (eid: string, depth: number) => {
      if (activeStack.has(eid)) {
        fail('CYCLE_DETECTED', `Cycle detected at unit "${eid}".`, { eid });
        return;
      }
      if (visited.has(eid)) {
        fail('CYCLE_DETECTED', `Unit "${eid}" is reachable via multiple parent paths.`, { eid });
        return;
      }
      const unit = unitMap.get(eid);
      if (!unit) return;
      visited.add(eid);
      activeStack.add(eid);

      if (!levelReported.has(eid)) {
        const expectedLevel = eu3LevelAt(depth);
        if (expectedLevel === null) {
          fail('DEPTH_OVERFLOW', `Unit "${eid}" is at tree depth ${depth}, exceeding L5.`, { eid });
        } else if (isEu3Level(unit.level) && unit.level !== expectedLevel) {
          fail('LEVEL_HIERARCHY_VIOLATION', `Unit "${eid}" has level ${unit.level} at tree depth ${depth}, expected ${expectedLevel}.`, { eid });
        }
      }

      for (const childEid of unit.childrenEids) walk(childEid, depth + 1);
      activeStack.delete(eid);
    };

    walk(root.identity.eid, 0);
    for (const eid of unitMap.keys()) {
      if (!visited.has(eid)) {
        fail('UNREACHABLE_UNIT', `Unit "${eid}" is unreachable from root "${root.identity.eid}".`, { eid });
      }
    }
  }

  // 边完整性与守卫校验
  for (const edge of projection.edges) {
    if (!isEu3EdgeKind(edge.kind)) {
      fail('INVALID_EDGE_KIND', `Edge "${edge.id}" has invalid kind "${String(edge.kind)}".`, { edgeId: edge.id });
    }
    if (!unitMap.has(edge.fromEid) || !unitMap.has(edge.toEid)) {
      fail('DANGLING_EDGE_ENDPOINT', `Edge "${edge.id}" connects missing endpoint(s): ${edge.fromEid} -> ${edge.toEid}.`, { edgeId: edge.id });
    }
    if (!isEu3EpistemicStatus(edge.guard?.status)) {
      fail('INVALID_EPISTEMIC_STATUS', `Edge "${edge.id}" has invalid epistemic status "${String(edge.guard?.status)}".`, { edgeId: edge.id });
    }
  }

  // 诚实迁移不变量：存在 unknown 缺口记录的单元严禁标为 verified
  for (const gap of projection.migrationGaps) {
    const unit = unitMap.get(gap.eid);
    if (unit && gap.status === 'unknown' && unit.guard.status === 'verified') {
      fail('DISHONEST_VERIFIED_WITH_GAP', `Unit "${gap.eid}" has unknown migration gap "${gap.field}" but claims status "verified".`, { eid: gap.eid });
    }
  }

  return { ok: issues.length === 0, issues };
}

/** 汇总 EU 3.0 投影的五态视觉桶分布、最严总状态、锁区数与诚实迁移缺口数 */
export function summarizeEu3EpistemicBucket(projection: Eu3Projection): Eu3EpistemicSummary {
  const counts: Record<Eu3VisualBucket, number> = {
    verified: 0,
    unknown: 0,
    unevaluated: 0,
    blocked: 0,
    stale: 0,
  };
  const statusCounts = Object.fromEntries(
    EU3_EPISTEMIC_STATUSES.map((status) => [status, 0]),
  ) as Record<Eu3EpistemicStatus, number>;

  let overallBucket: Eu3VisualBucket = projection.units.length > 0 ? 'verified' : 'unevaluated';
  let lockedUnitCount = 0;

  for (const unit of projection.units) {
    const status = unit.guard.status;
    statusCounts[status] = (statusCounts[status] ?? 0) + 1;
    const bucket = toEu3VisualBucket(status);
    counts[bucket] += 1;
    if (EU3_VISUAL_BUCKET_META[bucket].severityRank > EU3_VISUAL_BUCKET_META[overallBucket].severityRank) {
      overallBucket = bucket;
    }
    if (unit.traits.lockGuard?.mutability === 'LOCKED') {
      lockedUnitCount += 1;
    }
  }

  return {
    totalUnits: projection.units.length,
    counts,
    statusCounts,
    overallBucket,
    migrationGapCount: projection.migrationGaps.length,
    lockedUnitCount,
  };
}
