export const NARRATIVE = {
  'la.narrative.wall_title': 'Live Activities',
  'la.narrative.telemetry_summary': 'OLED REAL-TIME WIDGET WALL · 15 LIVE CONTROLS',
} as const;
export const FAMILIES = {
  media: { label: 'Media', description: 'Playback, match day, calls and recordings.' },
  delivery: { label: 'Delivery', description: 'From the kitchen counter to the arrival gate.' },
  health: { label: 'Health', description: 'Movement, breathing, weather and device vitals.' },
} as const;
export type Family = keyof typeof FAMILIES;
export type Category = 'all' | Family;
export const FAMILY_IDS = Object.keys(FAMILIES) as Family[];
export const FILTERS: { id: Category; label: string }[] = [
  { id: 'all', label: 'All 15' },
  { id: 'media', label: 'Media & Comms' },
  { id: 'delivery', label: 'Delivery & Travel' },
  { id: 'health', label: 'Health & Env' },
];

export const ACTIVITIES = [
  { id: '01', name: 'Now Playing', family: 'media', signal: 'pink', motion: 'Track transport and a twelve-band spectrum' },
  { id: '02', name: 'Order #2817', family: 'delivery', signal: 'amber', motion: 'Four-stage order progress' },
  { id: '03', name: 'Pasta Timer', family: 'delivery', signal: 'amber', motion: 'Pausable countdown and remaining-time arc' },
  { id: '04', name: 'Live Score', family: 'media', signal: 'red', motion: 'Match clock, score and possession' },
  { id: '05', name: 'Breathe', family: 'health', signal: 'purple', motion: 'Eight-second concentric breathing rhythm' },
  { id: '06', name: 'Flight 482', family: 'delivery', signal: 'blue', motion: 'Quadratic Bézier flight path from LIS to NRT' },
  { id: '07', name: 'Outdoor Run', family: 'health', signal: 'green', motion: 'Twenty-two cadence samples with pace and heart rate' },
  { id: '08', name: 'Rain Radar', family: 'health', signal: 'blue', motion: 'Precipitation histogram with a forty-five-minute horizon' },
  { id: '09', name: 'Package', family: 'delivery', signal: 'purple', motion: 'Five-stop delivery rail' },
  { id: '10', name: 'Voice Call', family: 'media', signal: 'green', motion: 'Voice amplitude and connected call duration' },
  { id: '11', name: 'Ride', family: 'delivery', signal: 'blue', motion: 'Vehicle approach, distance and pickup estimate' },
  { id: '12', name: 'Coffee', family: 'delivery', signal: 'amber', motion: 'Brew cycle and time-to-ready ring' },
  { id: '13', name: 'Voice Memo', family: 'media', signal: 'red', motion: 'Eighteen-band recording waveform' },
  { id: '14', name: 'Battery', family: 'health', signal: 'green', motion: 'Twelve-cell charge gauge' },
  { id: '15', name: 'Mini Live Pills', family: 'health', signal: 'blue', motion: 'Nine synchronized activity readings' },
] as const;
export type Activity = typeof ACTIVITIES[number];

export const TRACKS = [
  { title: 'Neon Tide', artist: 'Vela June', seconds: 217 },
  { title: 'Blue Hour', artist: 'Orrin', seconds: 193 },
] as const;
export const ORDER = ['Order confirmed', 'Being prepared', 'Almost there', 'Delivered'];
export const STOPS = [6, 5, 3, 2, 1];
export const CADENCE = [14, 22, 18, 26, 20, 15, 24, 28, 22, 19, 25, 31, 29, 21, 18, 23, 27, 30, 24, 17, 21, 16];
export const RAIN = [4, 4, 4, 4, 5, 6, 8, 11, 16, 20, 24, 29, 26, 33, 35, 31, 28, 32, 27, 22, 18, 12];

export const INITIAL = {
  elapsed: 0, track: 0, playing: true, trackTime: 61, order: 1, pasta: 456, pastaMax: 600, pastaPaused: false,
  home: 2, away: 1, breathOffset: 0, stop: 2, calling: true, callTime: 253, recording: true, memoTime: 63, charge: 74,
};
export type Telemetry = typeof INITIAL;
export function mmss(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
}
export function changeTrack(state: Telemetry, delta: number): Telemetry {
  return { ...state, track: (state.track + delta + TRACKS.length) % TRACKS.length, trackTime: 0 };
}
export function advance(s: Telemetry, seconds: number): Telemetry {
  const elapsed = s.elapsed + seconds;
  const crossed = (period: number) => Math.floor(elapsed / period) - Math.floor(s.elapsed / period);
  const state = { ...s, elapsed, trackTime: s.trackTime + (s.playing ? seconds : 0),
    pasta: s.pastaPaused ? s.pasta : Math.max(0, s.pasta - seconds),
    callTime: s.callTime + (s.calling ? seconds : 0), memoTime: s.memoTime + (s.recording ? seconds : 0),
    charge: Math.min(100, s.charge + crossed(15)), order: Math.min(3, s.order + crossed(40)),
    stop: Math.min(4, s.stop + crossed(30)), away: s.away + (s.elapsed < 1061 ? crossed(180) : 0) };
  while (state.trackTime >= TRACKS[state.track]!.seconds) {
    state.trackTime -= TRACKS[state.track]!.seconds;
    state.track = (state.track + 1) % TRACKS.length;
  }
  return state;
}

export const flightFraction = (seconds: number) => Math.min(1, 1 - 380 / 700 + seconds / 1100);
export const rideFraction = (seconds: number) => Math.min(1, .62 + seconds * .38 / 240);
export function readings(s: Telemetry) {
  const flightMinutes = Math.ceil((1 - flightFraction(s.elapsed)) * 700 - 1e-8);
  return {
    match: mmss(Math.min(5400, 4339 + s.elapsed)), score: s.home + ' – ' + s.away,
    breathRound: 1 + (3 + s.breathOffset + Math.floor(s.elapsed / 8)) % 6,
    inhale: s.elapsed % 8 >= 4, bpm: 157 + Math.round(Math.sin(s.elapsed / 5) * 4),
    distance: (4.16 + s.elapsed / 339).toFixed(2), pace: mmss(339 + Math.round(Math.sin(s.elapsed / 8) * 4)),
    flight: flightMinutes ? Math.floor(flightMinutes / 60) + 'h ' + String(flightMinutes % 60).padStart(2, '0') + 'm' : 'Landed',
    rainMinutes: Math.max(0, 13 - Math.floor(s.elapsed / 60)), rainChance: 72 + Math.round(5 * Math.sin(s.elapsed / 18)),
    stops: STOPS[s.stop]!, rideMinutes: Math.ceil(Math.max(0, 240 - s.elapsed) / 60),
    miles: (.5 * (1 - rideFraction(s.elapsed)) / .38).toFixed(1), coffee: Math.max(0, 94 - s.elapsed),
  };
}
export function pills(s: Telemetry, values = readings(s)) {
  return [
    ['Heart', values.bpm + ' bpm', 'red'], ['Power', s.charge + '%', 'green'], ['Wind', (12 + Math.floor(s.elapsed / 15) % 4) + ' mph', 'blue'],
    ['Air', String(21 + Math.floor(s.elapsed / 20) % 5) + ' AQI', 'green'], ['Flight', values.flight, 'blue'], ['Rain', values.rainMinutes + ' min', 'blue'],
    ['Ride', values.rideMinutes + ' min', 'purple'], ['Timer', mmss(s.pasta), 'amber'], ['Memo', mmss(s.memoTime), 'red'],
  ] as const;
}

export function snapshot(activity: Activity, s: Telemetry, rate: number) {
  const v = readings(s), track = TRACKS[s.track]!;
  const status = {
    '01': { track: track.title, artist: track.artist, position: mmss(s.trackTime), playing: s.playing },
    '02': { order: 2817, stage: s.order + 1, status: ORDER[s.order] },
    '03': { remaining: mmss(s.pasta), paused: s.pastaPaused },
    '04': { home: 'Harbor', away: 'Ridge', score: v.score, clock: v.match },
    '05': { round: v.breathRound, phase: v.inhale ? 'Inhale' : 'Exhale' },
    '06': { origin: 'LIS', destination: 'NRT', gate: 'C14', remaining: v.flight },
    '07': { distanceKm: v.distance, pacePerKm: v.pace, bpm: v.bpm },
    '08': { minutesToRain: v.rainMinutes, probability: v.rainChance },
    '09': { stopsAway: v.stops, arrival: '2 PM' }, '10': { contact: 'Lena', connected: s.calling, duration: mmss(s.callTime) },
    '11': { driver: 'Mara', minutes: v.rideMinutes, miles: v.miles }, '12': { drink: 'Oat Flat White', remaining: mmss(v.coffee) },
    '13': { recording: s.recording, bands: 18, duration: mmss(s.memoTime) }, '14': { charge: s.charge, cells: 12 },
    '15': Object.fromEntries(pills(s, v).map(([name, value]) => [name, value])),
  };
  return { ...activity, clockSeconds: s.elapsed, playbackRate: rate, status: status[activity.id] };
}
