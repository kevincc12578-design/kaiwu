import { z } from 'zod';
import type { EUContractGraph, EUContractNode } from './contract.js';

export const EULevelSchema = z.enum(['L0', 'L1', 'L2', 'L3', 'L4', 'L5']);
export type EULevel = z.infer<typeof EULevelSchema>;

export const EU_LEVEL_HIERARCHY_INVALID = 'EU_LEVEL_HIERARCHY_INVALID';

type LevelGraph = Pick<EUContractGraph, 'rootId' | 'nodes'>;
type EuLevelViolation = {
  nodeId: string;
  actualLevel: EULevel;
  expectedLevel: EULevel | 'OVERFLOW';
  parentId: string | null;
  reason: string;
};

export function euLevelIndex(level: EULevel): number {
  return EULevelSchema.options.indexOf(level);
}

export function euLevelViolationsByIndex({ rootId, nodes }: LevelGraph): Map<number, EuLevelViolation> {
  const indices = new Map(nodes.map(({ id }, index) => [id, index]));
  const violations = new Map<number, EuLevelViolation>();
  const addViolation = (index: number, node: EUContractNode, expectedLevel: EuLevelViolation['expectedLevel'], reason: string) => {
    violations.set(index, { nodeId: node.id, actualLevel: node.level, expectedLevel, parentId: node.parentId, reason });
  };
  const rootIndex = indices.get(rootId);
  const root = rootIndex === undefined ? undefined : nodes[rootIndex];
  if (rootIndex !== undefined && root && root.level !== 'L0') {
    addViolation(rootIndex, root, 'L0', 'The root EU must have level L0.');
  }

  // Checking every declared parent link also catches disconnected cycles.
  for (const [index, node] of nodes.entries()) {
    if (node.id === rootId || node.parentId === null) continue;
    const parentIndex = indices.get(node.parentId);
    if (parentIndex === undefined) continue;
    const parent = nodes[parentIndex]!;
    const expectedIndex = euLevelIndex(parent.level) + 1;
    const expectedLevel = EULevelSchema.options[expectedIndex] ?? 'OVERFLOW';
    if (node.level !== expectedLevel) {
      addViolation(index, node, expectedLevel,
        `EU ${node.id} has level ${node.level}, expected L${expectedIndex} under parent ${parent.id} (${parent.level}).`);
    }
  }

  const visited = new Set<number>();
  const pending = rootIndex === undefined ? [] : [{ index: rootIndex, depth: 0 }];
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    const { index, depth } = next;
    const node = nodes[index]!;
    const expectedLevel = EULevelSchema.options[depth] ?? 'OVERFLOW';
    if (node.level !== expectedLevel && !violations.has(index)) {
      const reason = expectedLevel === 'OVERFLOW'
        ? `EU ${node.id} has level ${node.level} at tree depth ${depth}, exceeding L5.`
        : `EU ${node.id} has level ${node.level}, expected ${expectedLevel} at tree depth ${depth}.`;
      addViolation(index, node, expectedLevel, reason);
    }
    if (visited.has(index)) continue;
    visited.add(index);
    for (const id of node.childrenIds) {
      const childIndex = indices.get(id);
      if (childIndex !== undefined) pending.push({ index: childIndex, depth: depth + 1 });
    }
  }

  return violations;
}

export function findEuLevelViolations(graph: LevelGraph): EuLevelViolation[] {
  return [...euLevelViolationsByIndex(graph).values()];
}

export interface RawEuDisplayNameViolation {
  euId: string;
  name: string;
  message: string;
}

export const RAW_EU_ID_NAME_PATTERN = /\beu_L\d+_[a-zA-Z0-9_]+/;

export function findRawEuDisplayNameViolations(
  graph: Pick<EUContractGraph, 'nodes'>,
): RawEuDisplayNameViolation[] {
  const violations: RawEuDisplayNameViolation[] = [];
  for (const node of graph.nodes) {
    const trimmed = node.name.trim();
    if (trimmed.length === 0) {
      violations.push({
        euId: node.id,
        name: node.name,
        message: `EU "${node.id}" display name must not be empty`,
      });
    } else if (RAW_EU_ID_NAME_PATTERN.test(trimmed)) {
      violations.push({
        euId: node.id,
        name: node.name,
        message: `EU "${node.id}" display name "${node.name}" must be human-readable instead of a raw eu_L* identifier`,
      });
    }
  }
  return violations;
}
