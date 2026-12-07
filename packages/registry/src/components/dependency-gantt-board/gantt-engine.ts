export const GANTT_DAY_START = 8 * 60; // 08:00 (480)
export const GANTT_DAY_END = 19 * 60; // 19:00 (1140)
export const GANTT_DAY_SPAN = GANTT_DAY_END - GANTT_DAY_START; // 660 min
export const GANTT_QUARTER = 15;

export type GanttSessionStatus = 'booked' | 'penciled' | 'done';
export type GanttSessionKind = 'work' | 'review' | 'site' | 'meeting';

export interface GanttMember {
  readonly id: string;
  readonly name: string;
  readonly initials: string;
  readonly discipline: string;
}

export interface GanttSession {
  readonly id: string;
  readonly day: number;
  readonly person: string;
  readonly start: number; // minutes from 00:00
  readonly duration: number; // minutes
  readonly title: string;
  readonly project?: string;
  readonly status: GanttSessionStatus;
  readonly kind: GanttSessionKind;
  readonly follows: string | null;
}

export interface GanttMemberRowLayout {
  readonly member: GanttMember;
  readonly topPx: number;
  readonly heightPx: number;
  readonly laneCount: number;
  readonly bookedHours: number;
}

export interface GanttPlacedSession {
  readonly session: GanttSession;
  readonly memberName: string;
  readonly laneIndex: number;
  readonly leftPct: number;
  readonly widthPct: number;
  readonly topPx: number;
  readonly centerY: number;
  readonly leftRatio: number;
  readonly rightRatio: number;
}

export interface GanttDependencyCurve {
  readonly fromId: string;
  readonly toId: string;
  readonly curvePath: string;
  readonly arrowPath: string;
  readonly startX: number;
  readonly startY: number;
  readonly endX: number;
  readonly endY: number;
}

export interface GanttLayoutResult {
  readonly totalHeightPx: number;
  readonly rows: readonly GanttMemberRowLayout[];
  readonly placed: readonly GanttPlacedSession[];
  readonly curves: readonly GanttDependencyCurve[];
}

export interface GanttShiftChange {
  readonly id: string;
  readonly from: number;
  readonly to: number;
}

export interface GanttShiftResult {
  readonly sessions: GanttSession[];
  readonly delta: number;
  readonly changes: readonly GanttShiftChange[];
  readonly rootTitle: string;
}

export interface GanttHistorySnapshot {
  readonly label: string;
  readonly sessions: readonly GanttSession[];
}

export interface GanttHistoryStack {
  readonly past: readonly GanttHistorySnapshot[];
  readonly future: readonly GanttHistorySnapshot[];
}

export function formatTimeMinutes(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const hh = String(Math.floor(safe / 60)).padStart(2, '0');
  const mm = String(safe % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function parseTimeMinutes(time: string): number {
  const [hours = 8, mins = 0] = time.split(':').map(Number);
  return (Number.isFinite(hours) ? hours : 8) * 60 + (Number.isFinite(mins) ? mins : 0);
}

export function sessionEnd(session: Pick<GanttSession, 'start' | 'duration'>): number {
  return session.start + session.duration;
}

export function formatSessionRange(session: Pick<GanttSession, 'start' | 'duration'>): string {
  return `${formatTimeMinutes(session.start)}–${formatTimeMinutes(sessionEnd(session))}`;
}

export function positionRatio(minutes: number): number {
  return (minutes - GANTT_DAY_START) / GANTT_DAY_SPAN;
}

export function collectDescendants(
  sessions: readonly GanttSession[],
  rootId: string,
): GanttSession[] {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const root = byId.get(rootId);
  if (!root) return [];

  const chain: GanttSession[] = [root];
  const visited = new Set<string>([root.id]);
  const sameDay = sessions.filter((s) => s.day === root.day);

  for (let index = 0; index < chain.length; index += 1) {
    const current = chain[index]!;
    for (const candidate of sameDay) {
      if (candidate.follows === current.id && !visited.has(candidate.id)) {
        visited.add(candidate.id);
        chain.push(candidate);
      }
    }
  }
  return chain;
}

export function collectRelatedChain(
  sessions: readonly GanttSession[],
  activeId: string | null | undefined,
): Set<string> {
  const related = new Set<string>();
  if (!activeId) return related;

  const byId = new Map(sessions.map((s) => [s.id, s]));
  const active = byId.get(activeId);
  if (!active) return related;

  // Downstream BFS descendants
  for (const item of collectDescendants(sessions, active.id)) {
    related.add(item.id);
  }

  // Upstream ancestor walk
  let prior = active.follows ? byId.get(active.follows) : undefined;
  while (prior && !related.has(prior.id)) {
    related.add(prior.id);
    prior = prior.follows ? byId.get(prior.follows) : undefined;
  }

  return related;
}

export function computeShiftBounds(
  sessions: readonly GanttSession[],
  taskId: string,
): { earliest: number; latest: number; chain: GanttSession[] } {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const task = byId.get(taskId);
  if (!task) return { earliest: 0, latest: 0, chain: [] };

  const chain = collectDescendants(sessions, task.id);
  const prior = task.follows ? byId.get(task.follows) : undefined;
  const earliest = Math.max(
    ...chain.map((s) => GANTT_DAY_START - s.start),
    prior ? sessionEnd(prior) - task.start : -GANTT_DAY_SPAN,
  );
  const latest = Math.min(...chain.map((s) => GANTT_DAY_END - sessionEnd(s)));
  return { earliest, latest, chain };
}

export function applyCascadingShift(
  sessions: readonly GanttSession[],
  taskId: string,
  rawDeltaMinutes: number,
): GanttShiftResult {
  const { earliest, latest, chain } = computeShiftBounds(sessions, taskId);
  if (chain.length === 0) {
    return { sessions: [...sessions], delta: 0, changes: [], rootTitle: '' };
  }

  const snapped = Math.round(rawDeltaMinutes / GANTT_QUARTER) * GANTT_QUARTER;
  const delta = Math.min(latest, Math.max(earliest, snapped));
  if (delta === 0) {
    return { sessions: [...sessions], delta: 0, changes: [], rootTitle: chain[0]!.title };
  }

  const chainIds = new Set(chain.map((item) => item.id));
  const changes: GanttShiftChange[] = chain.map((item) => ({
    id: item.id,
    from: item.start,
    to: item.start + delta,
  }));

  const nextSessions = sessions.map((item) =>
    chainIds.has(item.id) ? { ...item, start: item.start + delta } : item,
  );

  return {
    sessions: nextSessions,
    delta,
    changes,
    rootTitle: chain[0]!.title,
  };
}

export function computeGanttLayout(
  members: readonly GanttMember[],
  visibleSessions: readonly GanttSession[],
  options?: {
    expanded?: boolean;
    allDaySessions?: readonly GanttSession[];
  },
): GanttLayoutResult {
  const expanded = Boolean(options?.expanded);
  const barHeight = expanded ? 39 : 34;
  const trackHeight = expanded ? 44 : 39;
  const baseHeight = expanded ? 58 : 54;
  const allDay = options?.allDaySessions ?? visibleSessions;

  const rows: GanttMemberRowLayout[] = [];
  const placed: GanttPlacedSession[] = [];
  const positionById = new Map<string, { leftRatio: number; rightRatio: number; centerY: number }>();

  let offset = 0;

  for (const member of members) {
    const laneEnds: number[] = [];
    const assigned = visibleSessions
      .filter((s) => s.person === member.id)
      .sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));

    const bookedMinutes = allDay
      .filter((s) => s.person === member.id)
      .reduce((sum, s) => sum + s.duration, 0);

    for (const session of assigned) {
      const freeLane = laneEnds.findIndex((end) => end <= session.start);
      const laneIndex = freeLane < 0 ? laneEnds.length : freeLane;
      laneEnds[laneIndex] = sessionEnd(session);

      const topPx = offset + (baseHeight - barHeight) / 2 + laneIndex * trackHeight;
      const leftRatio = positionRatio(session.start);
      const rightRatio = positionRatio(sessionEnd(session));
      const centerY = topPx + barHeight / 2;

      placed.push({
        session,
        memberName: member.name,
        laneIndex,
        leftPct: leftRatio * 100,
        widthPct: Math.max(0.5, (rightRatio - leftRatio) * 100),
        topPx,
        centerY,
        leftRatio,
        rightRatio,
      });
      positionById.set(session.id, { leftRatio, rightRatio, centerY });
    }

    const laneCount = Math.max(1, laneEnds.length);
    const heightPx = baseHeight + Math.max(0, laneCount - 1) * trackHeight;
    rows.push({
      member,
      topPx: offset,
      heightPx,
      laneCount,
      bookedHours: bookedMinutes / 60,
    });
    offset += heightPx;
  }

  const curves: GanttDependencyCurve[] = [];
  for (const session of visibleSessions) {
    if (!session.follows) continue;
    const parent = positionById.get(session.follows);
    const child = positionById.get(session.id);
    if (!parent || !child) continue;

    const startX = Number((parent.rightRatio * 1000 - 3).toFixed(2));
    const endX = Number((child.leftRatio * 1000 - 2).toFixed(2));
    const approach = Number(Math.max(2, (endX - startX) * 0.46).toFixed(2));
    const curvePath = `M ${startX} ${parent.centerY} C ${(startX + approach).toFixed(2)} ${parent.centerY}, ${(endX - approach).toFixed(2)} ${child.centerY}, ${endX} ${child.centerY}`;
    const arrowPath = `M ${(endX - 7).toFixed(2)} ${(child.centerY - 3.3).toFixed(2)} L ${endX} ${child.centerY} L ${(endX - 7).toFixed(2)} ${(child.centerY + 3.3).toFixed(2)} Z`;
    curves.push({
      fromId: session.follows,
      toId: session.id,
      curvePath,
      arrowPath,
      startX,
      startY: parent.centerY,
      endX,
      endY: child.centerY,
    });
  }

  return {
    totalHeightPx: Math.max(baseHeight, offset),
    rows,
    placed,
    curves,
  };
}

export function createGanttHistory(): GanttHistoryStack {
  return { past: [], future: [] };
}

export function pushGanttHistory(
  stack: GanttHistoryStack,
  snapshot: GanttHistorySnapshot,
  maxEntries = 30,
): GanttHistoryStack {
  const nextPast = [...stack.past, snapshot];
  if (nextPast.length > maxEntries) {
    nextPast.shift();
  }
  return { past: nextPast, future: [] };
}

export function undoGanttHistory(
  stack: GanttHistoryStack,
  currentSessions: readonly GanttSession[],
): { stack: GanttHistoryStack; restored: GanttHistorySnapshot | null } {
  if (stack.past.length === 0) {
    return { stack, restored: null };
  }
  const previous = stack.past[stack.past.length - 1]!;
  return {
    stack: {
      past: stack.past.slice(0, -1),
      future: [{ label: previous.label, sessions: currentSessions }, ...stack.future],
    },
    restored: previous,
  };
}

export function redoGanttHistory(
  stack: GanttHistoryStack,
  currentSessions: readonly GanttSession[],
): { stack: GanttHistoryStack; restored: GanttHistorySnapshot | null } {
  if (stack.future.length === 0) {
    return { stack, restored: null };
  }
  const next = stack.future[0]!;
  return {
    stack: {
      past: [...stack.past, { label: next.label, sessions: currentSessions }],
      future: stack.future.slice(1),
    },
    restored: next,
  };
}
