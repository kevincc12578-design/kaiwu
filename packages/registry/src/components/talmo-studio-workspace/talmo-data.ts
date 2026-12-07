import {
  GANTT_DAY_END,
  GANTT_DAY_START,
  parseTimeMinutes,
  sessionEnd,
  type GanttMember,
  type GanttSession,
  type GanttSessionKind,
  type GanttSessionStatus,
} from '../dependency-gantt-board/gantt-engine.js';

export type TalmoViewId = 'studio' | 'planner' | 'reports';
export type TalmoBoardMode = 'timeline' | 'agenda';
export type TalmoReportMetricId = 'hours' | 'billable' | 'onTime' | 'fees';

export const TALMO_STUDIO_DAY = 1; // Tuesday 17 November
export const TALMO_STUDIO_TIME = 10 * 60 + 24; // 10:24

export const TALMO_PEOPLE: readonly GanttMember[] = [
  { id: 'maren', name: 'Maren', initials: 'MH', discipline: 'Architecture' },
  { id: 'kofi', name: 'Kofi', initials: 'KA', discipline: 'Architecture' },
  { id: 'lucia', name: 'Lucia', initials: 'LO', discipline: 'Interiors' },
  { id: 'theo', name: 'Theo', initials: 'TB', discipline: 'Landscape' },
  { id: 'kira', name: 'Kira', initials: 'KS', discipline: 'Architecture' },
  { id: 'ravi', name: 'Ravi', initials: 'RM', discipline: 'Interiors' },
] as const;

export const TALMO_DAYS: readonly (readonly [string, string, number])[] = [
  ['Mon', 'Monday', 16],
  ['Tue', 'Tuesday', 17],
  ['Wed', 'Wednesday', 18],
  ['Thu', 'Thursday', 19],
  ['Fri', 'Friday', 20],
] as const;

export const TALMO_DAY_CAPACITY = TALMO_PEOPLE.length * 8; // 48h
export const TALMO_WEEK_CAPACITY = TALMO_DAY_CAPACITY * TALMO_DAYS.length; // 240h

export const TALMO_PROJECTS: Readonly<Record<string, string>> = {
  library: 'Larkhill school library',
  avonvale: 'Avonvale housing',
  harbor: 'Harbourside loft',
  wren: 'Wren Street atelier',
  saltmarsh: 'Saltmarsh reserve',
  mill: 'Mill Lane arts centre',
  court: 'Chalk Yard courtyard',
  cafe: 'Cinder House café',
  park: 'Alder Park',
};

export const TALMO_STATUS_LABELS: Readonly<Record<GanttSessionStatus, string>> = {
  booked: 'Booked',
  penciled: 'Penciled',
  done: 'Done',
};

export const TALMO_KIND_LABELS: Readonly<Record<GanttSessionKind, string>> = {
  work: 'Design session',
  review: 'Review',
  site: 'Site visit',
  meeting: 'Meeting',
};

type RawSessionTuple = readonly [
  id: string,
  person: string,
  start: string,
  duration: number,
  title: string,
  projectKey: string,
  status?: GanttSessionStatus,
  kind?: GanttSessionKind,
  follows?: string | null,
];

const RAW_WEEK: readonly (readonly RawSessionTuple[])[] = [
  [
    ['mon-context', 'maren', '09:00', 180, 'Site context drawings', 'library', 'done'],
    ['mon-brief', 'maren', '14:00', 150, 'Client brief', 'avonvale', 'booked', 'meeting'],
    ['mon-elevation', 'kofi', '08:30', 240, 'Street elevation study', 'avonvale'],
    ['mon-facade', 'kofi', '14:00', 180, 'Façade options', 'avonvale'],
    ['mon-light', 'lucia', '09:00', 240, 'Lighting plan', 'wren'],
    ['mon-finish', 'lucia', '14:15', 180, 'Finish samples', 'wren', 'penciled'],
    ['mon-trees', 'theo', '09:15', 210, 'Tree survey', 'park', 'booked', 'site'],
    ['mon-entry', 'kira', '08:45', 240, 'Entry sequence', 'mill'],
    ['mon-model', 'ravi', '09:00', 240, 'Furniture model', 'cafe'],
    ['mon-composite', 'ravi', '14:15', 180, 'Interior composites', 'cafe'],
  ],
  [
    ['drawing-issue', 'maren', '08:30', 90, 'Drawing issue', 'library', 'done'],
    ['library-review', 'maren', '11:00', 90, 'Library massing review', 'library', 'booked', 'review'],
    ['avonvale-call', 'maren', '14:00', 60, 'Client call · Avonvale', 'avonvale', 'booked', 'meeting'],
    ['loft-fees', 'maren', '16:00', 90, 'Fee proposal · loft', 'harbor', 'penciled'],
    ['window-schedule', 'kofi', '08:45', 225, 'Window schedule', 'avonvale'],
    ['section-drawings', 'kofi', '15:15', 210, 'Section drawings', 'avonvale', 'booked', 'work', 'avonvale-call'],
    ['joinery', 'lucia', '08:15', 150, 'Joinery details', 'wren', 'done'],
    ['wren-visit', 'lucia', '11:45', 105, 'Wren Street measure', 'wren', 'booked', 'site'],
    ['materials', 'lucia', '14:30', 180, 'Material palette', 'wren', 'penciled', 'work', 'joinery'],
    ['site-survey', 'theo', '09:30', 195, 'Saltmarsh site survey', 'saltmarsh', 'booked', 'site'],
    ['planting-plan', 'theo', '14:00', 195, 'Planting plan', 'saltmarsh', 'booked', 'work', 'site-survey'],
    ['roof-options', 'kira', '08:30', 180, 'Roof options model', 'library'],
    ['mill-handover', 'kira', '13:15', 195, 'Mill Lane handover pack', 'mill', 'booked', 'work', 'library-review'],
    ['structure-markups', 'kira', '16:45', 90, 'Structural markups', 'mill', 'penciled', 'work', 'mill-handover'],
    ['yard-renders', 'ravi', '09:00', 195, 'Courtyard renders', 'court'],
    ['cafe-night', 'ravi', '14:00', 165, 'Café night render', 'cafe', 'penciled', 'work', 'wren-visit'],
    ['image-finish', 'ravi', '17:00', 105, 'Image finish pass', 'cafe', 'booked', 'work', 'cafe-night'],
  ],
  [
    ['wed-massing', 'maren', '08:30', 240, 'Massing alternatives', 'library'],
    ['wed-access', 'maren', '14:00', 180, 'Access review', 'library', 'booked', 'review', 'wed-massing'],
    ['wed-masonry', 'kofi', '09:00', 240, 'Masonry details', 'avonvale'],
    ['wed-window', 'kofi', '14:30', 180, 'Window sections', 'avonvale'],
    ['wed-joinery', 'lucia', '08:45', 240, 'Joinery coordination', 'wren'],
    ['wed-samples', 'lucia', '14:15', 180, 'Sample review', 'wren', 'penciled', 'review'],
    ['wed-path', 'theo', '09:15', 240, 'Path alignments', 'park'],
    ['wed-irrigation', 'theo', '14:30', 180, 'Irrigation review', 'park', 'booked', 'review'],
    ['wed-issue', 'kira', '09:00', 240, 'Drawing issue set', 'mill'],
    ['wed-public', 'ravi', '13:30', 180, 'Public room views', 'cafe'],
  ],
  [
    ['thu-loft', 'maren', '09:00', 210, 'Loft feasibility', 'harbor'],
    ['thu-fee', 'maren', '14:15', 180, 'Fee and scope review', 'harbor', 'booked', 'review', 'thu-loft'],
    ['thu-plan', 'kofi', '08:30', 240, 'Ground floor plan', 'avonvale'],
    ['thu-service', 'kofi', '14:00', 180, 'Service riser study', 'avonvale'],
    ['thu-prototype', 'lucia', '09:00', 240, 'Reception prototype', 'wren'],
    ['thu-visit', 'theo', '08:30', 180, 'Saltmarsh check-in', 'saltmarsh', 'booked', 'site'],
    ['thu-planting', 'theo', '13:00', 240, 'Planting schedules', 'saltmarsh', 'booked', 'work', 'thu-visit'],
    ['thu-stairs', 'kira', '14:30', 180, 'Stair coordination', 'mill'],
    ['thu-cafe', 'ravi', '08:30', 240, 'Café elevations', 'cafe'],
    ['thu-color', 'ravi', '14:00', 180, 'Colour pass', 'cafe', 'penciled'],
  ],
  [
    ['fri-board', 'maren', '08:30', 210, 'Studio design review', 'library', 'booked', 'review'],
    ['fri-client', 'maren', '14:00', 180, 'Library client workshop', 'library', 'booked', 'meeting', 'fri-board'],
    ['fri-markups', 'kofi', '09:00', 240, 'Coordination markups', 'avonvale'],
    ['fri-structural', 'kofi', '14:30', 180, 'Structural review', 'avonvale', 'penciled', 'review'],
    ['fri-material', 'lucia', '08:30', 240, 'Materials issue', 'wren'],
    ['fri-layout', 'lucia', '14:30', 180, 'Furniture layout', 'wren'],
    ['fri-park', 'theo', '09:00', 240, 'Park entries', 'park'],
    ['fri-site', 'theo', '14:15', 180, 'Park setting-out', 'park', 'penciled', 'site'],
    ['fri-handover', 'kira', '09:15', 240, 'Handover review', 'mill', 'booked', 'review'],
    ['fri-package', 'ravi', '13:45', 180, 'Image package', 'cafe'],
  ],
];

export const TALMO_INITIAL_SESSIONS: readonly GanttSession[] = RAW_WEEK.flatMap((rows, day) =>
  rows.map(([id, person, start, duration, title, projectKey, status = 'booked', kind = 'work', follows = null]) => ({
    id,
    day,
    person,
    start: parseTimeMinutes(start),
    duration,
    title,
    project: TALMO_PROJECTS[projectKey],
    status,
    kind,
    follows,
  })),
);

export interface TalmoReportRecord {
  readonly dateLabel: string;
  readonly dayNum: number;
  readonly hours: number;
  readonly billable: number;
  readonly onTime: number;
  readonly due: number;
  readonly fees: number;
}

const RAW_REPORT_ROWS: readonly (readonly [number, number, number, number, number])[] = [
  [149, 98, 12, 16, 11162], [160, 112, 14, 17, 12241], [157, 113, 14, 17, 12453],
  [163, 111, 15, 19, 12965], [174, 124, 17, 20, 13537], [175, 127, 16, 19, 14098],
  [172, 121, 14, 18, 14563], [186, 134, 19, 22, 15374], [181, 131, 17, 21, 14645],
  [185, 142, 18, 21, 15932], [189, 145, 17, 21, 16294], [192, 145, 20, 23, 16469],
  [176, 129, 16, 19, 15142], [183, 137, 16, 19, 16069], [193, 146, 18, 20, 17820],
  [210, 156, 18, 21, 18406], [198, 151, 20, 23, 18397], [201, 152, 17, 19, 17355],
  [208, 163, 21, 23, 20011], [209, 166, 19, 22, 19342], [206, 154, 21, 22, 20369],
  [214, 165, 19, 21, 18990], [224, 173, 23, 24, 20782], [211, 161, 20, 22, 18890],
];

const WEEK_FMT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const NUM_FMT = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const FEE_FMT = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  maximumFractionDigits: 0,
});

export const TALMO_REPORT_RECORDS: readonly TalmoReportRecord[] = RAW_REPORT_ROWS.map(
  ([hours, billable, onTime, due, fees], index, list) => {
    const dt = new Date(Date.UTC(2026, 10, 16 - 7 * (list.length - 1 - index)));
    return {
      dateLabel: WEEK_FMT.format(dt),
      dayNum: dt.getUTCDate(),
      hours,
      billable,
      onTime,
      due,
      fees,
    };
  },
);

export function formatTalmoHours(value: number): string {
  return `${NUM_FMT.format(value)}h`;
}

export function formatTalmoPercent(value: number): string {
  return `${NUM_FMT.format(value)}%`;
}

export function formatTalmoFees(value: number): string {
  return FEE_FMT.format(value);
}

export function sumSessionHours(items: readonly GanttSession[]): number {
  return items.reduce((sum, item) => sum + item.duration, 0) / 60;
}

export function findEarliestGap(
  sessions: readonly GanttSession[],
  day: number,
  personId: string,
  earliestStart: number,
  minimumDuration: number,
): readonly [number, number] | null {
  const assigned = sessions
    .filter((s) => s.day === day && s.person === personId)
    .sort((a, b) => a.start - b.start);

  let cursor = Math.max(GANTT_DAY_START, earliestStart);
  for (const item of assigned) {
    if (item.start >= cursor + minimumDuration) {
      return [cursor, item.start];
    }
    cursor = Math.max(cursor, sessionEnd(item));
  }
  if (GANTT_DAY_END >= cursor + minimumDuration) {
    return [cursor, GANTT_DAY_END];
  }
  return null;
}

export function isTalmoViewId(value: unknown): value is TalmoViewId {
  return value === 'studio' || value === 'planner' || value === 'reports';
}

export function isTalmoBoardMode(value: unknown): value is TalmoBoardMode {
  return value === 'timeline' || value === 'agenda';
}
