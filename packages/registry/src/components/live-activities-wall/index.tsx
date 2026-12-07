import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { SlidingSegmentedControl } from '../refractive-glass-dock/index.js';
import { isLayout, isPalette, LAYOUTS, PALETTES, PALETTE_IDS, type Layout, type Palette } from './live-activities-theme.js';
import { ACTIVITIES, CADENCE, FAMILIES, FAMILY_IDS, FILTERS, INITIAL, NARRATIVE, ORDER, RAIN, STOPS, TRACKS,
  advance, changeTrack, flightFraction, mmss, pills, readings, rideFraction, snapshot,
  type Activity, type Category, type Telemetry } from './live-activities-data.js';
import { LIVE_ACTIVITIES_STYLES_CSS } from './styles.js';

const browserLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export interface LiveActivitiesWallProps {
  euId?: string;
  theme?: string;
  palette?: string;
  layout?: string;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  semanticContent?: SemanticContentPayload;
}

function useDisplay(props: LiveActivitiesWallProps) {
  const stage = useRef<HTMLElement>(null);
  const preferred = useReducedMotion();
  const root = typeof document === 'undefined' ? undefined : document.documentElement;
  const still = Boolean(props.reducedMotion || preferred || root?.dataset.reducedMotion === 'true' || root?.dataset.kwReducedMotion === 'true');
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(props.theme) ? props.theme : 'dark');
  const [palette, setPalette] = useState<Palette>(isPalette(props.palette) ? props.palette : 'oled-signal');
  const [layout, setLayout] = useState<Layout>(isLayout(props.layout) ? props.layout : 'wall');
  const first = useRef<Map<string, DOMRect> | null>(null);
  const previousLayoutProp = useRef(props.layout);
  React.useInsertionEffect(() => {
    if (document.getElementById('kaiwu-live-activities-styles') || getComputedStyle(document.documentElement).getPropertyValue('--la-panel').trim()) return;
    const sheet = document.createElement('style');
    sheet.id = 'kaiwu-live-activities-styles';
    sheet.textContent = LIVE_ACTIVITIES_STYLES_CSS;
    document.head.prepend(sheet);
  }, []);
  const chooseLayout = useCallback((next: Layout) => {
    if (next === layout) return;
    const el = stage.current;
    first.current = el && !still ? captureChildRects(el) : null;
    cancelFlipAnimations(el);
    setLayout(next);
  }, [layout, still]);
  browserLayout(() => { if (isThemeMode(props.theme)) setTheme(props.theme); }, [props.theme]);
  browserLayout(() => { if (isPalette(props.palette)) setPalette(props.palette); }, [props.palette]);
  browserLayout(() => {
    if (props.layout !== previousLayoutProp.current && isLayout(props.layout)) chooseLayout(props.layout);
    previousLayoutProp.current = props.layout;
  }, [props.layout, chooseLayout]);
  browserLayout(() => {
    applyDocumentThemeState(stage.current?.ownerDocument, { theme, palette, layout });
  }, [theme, palette, layout]);
  browserLayout(() => {
    const el = stage.current;
    if (el && first.current) playFlipFromRects(el, first.current, { durationMs: 460, easingCssVar: '--la-ease', reducedMotion: still });
    first.current = null;
    return () => cancelFlipAnimations(el);
  }, [layout, still]);
  function narrative(key: keyof typeof NARRATIVE) {
    const text = props.semanticContent?.narrativeAtoms[key];
    return typeof text === 'string' && text.trim() ? text : NARRATIVE[key];
  }
  return { stage, still, theme, setTheme, palette, setPalette, layout, chooseLayout, narrative };
}

function Appearance({ display }: { display: ReturnType<typeof useDisplay> }) {
  const next = display.theme === 'dark' ? 'light' : 'dark';
  return <div className="la-appearance" role="group" aria-label="Display settings">
    <div className="la-swatches" role="group" aria-label="Color palette">{PALETTE_IDS.map(id =>
      <button type="button" key={id} title={PALETTES[id].label} aria-label={PALETTES[id].label}
        data-palette-choice={id} aria-pressed={id === display.palette} onClick={() => display.setPalette(id)}>
        <i style={{ backgroundColor: PALETTES[id].tokens['--la-accent'] }} />
      </button>)}</div>
    <button type="button" id="la-theme-toggle" data-state={display.theme} aria-label={'Switch to ' + next + ' theme'}
      onClick={() => display.setTheme(next)}><span aria-hidden="true">{display.theme === 'dark' ? '◑' : '◐'}</span></button>
    <div className="la-layouts" role="group" aria-label="Stage layout">{LAYOUTS.map(id =>
      <button type="button" key={id} data-layout-choice={id} aria-pressed={id === display.layout}
        onClick={() => display.chooseLayout(id)}>{id}</button>)}</div>
  </div>;
}

function useInspector<T>(initial: T) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [item, setItem] = useState<T>(initial);
  const [open, setOpen] = useState(false);
  function show(next: T, trigger: HTMLElement) {
    if (!dialog.current || dialog.current.open) return;
    opener.current = trigger;
    setItem(next);
    dialog.current.showModal();
    setOpen(true);
    dialog.current.querySelector('button')?.focus();
  }
  function restore() {
    setOpen(false);
    opener.current?.focus({ preventScroll: true });
  }
  return { dialog, item, open, opener, show, restore };
}

function trapTab(e: React.KeyboardEvent<HTMLDialogElement>) {
  if (e.key !== 'Tab') return;
  const stops = e.currentTarget.querySelectorAll<HTMLElement>('button, [tabindex="0"]');
  const first = stops[0], last = stops[stops.length - 1];
  if (e.currentTarget.ownerDocument.activeElement === (e.shiftKey ? first : last)) {
    e.preventDefault();
    (e.shiftKey ? last : first)?.focus();
  }
}

function download(filename: string, mime: string, text: string) {
  const href = URL.createObjectURL(new Blob([text], { type: mime }));
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
}

function exportRows(filename: string, rows: (string | number)[][]) {
  const csv = rows.map(row => row.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(',')).join('\r\n');
  download(filename, 'text/csv;charset=utf-8', csv + '\r\n');
}

function useReceipt() {
  const [receipt, setReceipt] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!receipt) return;
    const timer = window.setTimeout(() => setReceipt(null), 3200);
    return () => window.clearTimeout(timer);
  }, [receipt]);
  return { receipt, notify: (text: string) => setReceipt({ text }) };
}

type Wave = 'music' | 'call' | 'memo';
type UpdateTelemetry = React.Dispatch<React.SetStateAction<Telemetry>>;

function amplitude(wave: Wave, index: number, t: number) {
  const phase = wave === 'music' ? t * 4.8 + index * 1.1 : wave === 'call' ? t * 6.3 + index * 1.3 : t * 7.1 + index * .72;
  const envelope = wave === 'memo' ? Math.cos(t * 2.3 + index * .4) : 1;
  return .15 + .85 * Math.abs(Math.sin(phase) * envelope);
}
const breathScale = (t: number) => .72 + .28 * (1 + Math.cos(t * Math.PI / 4)) / 2;
function planeTransform(t: number) {
  const u = flightFraction(t);
  // M8 34 Q70 2 132 34. The heading follows the tangent of the same curve.
  const x = 8 + 124 * u, y = 34 - 64 * u * (1 - u);
  return `translate(${x.toFixed(3)} ${y.toFixed(3)}) rotate(${Math.atan2(128 * u - 64, 124) * 180 / Math.PI})`;
}
const carTransform = (t: number) => 'translate(' + (12 + 216 * rideFraction(t)).toFixed(3) + ' 15)';

function framePainter(stage: HTMLElement) {
  const waves = (['music', 'call', 'memo'] as const).map(wave => ({
    wave, bars: Array.from(stage.querySelectorAll<HTMLElement>('[data-wave="' + wave + '"] i')),
  }));
  const halo = stage.querySelector<SVGGElement>('[data-breath-halo]');
  const plane = stage.querySelector<SVGGElement>('[data-flight-plane]');
  const flown = stage.querySelector<SVGPathElement>('[data-flight-trail]');
  const car = stage.querySelector<SVGGElement>('[data-ride-car]');
  const road = stage.querySelector<SVGPathElement>('[data-ride-trail]');
  return (t: number, state: Telemetry) => {
    for (const { wave, bars } of waves) {
      const active = wave === 'music' ? state.playing : wave === 'call' ? state.calling : state.recording;
      bars.forEach((bar, i) => { bar.style.transform = 'scaleY(' + (active ? amplitude(wave, i, t).toFixed(3) : '.1') + ')'; });
    }
    halo?.setAttribute('transform', 'translate(36 36) scale(' + breathScale(t).toFixed(4) + ')');
    plane?.setAttribute('transform', planeTransform(t));
    flown?.setAttribute('stroke-dashoffset', ((1 - flightFraction(t)) * 100).toFixed(3));
    car?.setAttribute('transform', carTransform(t));
    road?.setAttribute('stroke-dashoffset', ((1 - rideFraction(t)) * 100).toFixed(3));
  };
}

// Continuous artwork and discrete readings advance from the same elapsed-time accumulator.
function useWallClock(stage: React.RefObject<HTMLElement | null>, running: boolean, slow: boolean, state: Telemetry, update: UpdateTelemetry) {
  const elapsed = useRef(0);
  const current = useRef(state);
  browserLayout(() => { current.current = state; }, [state]);
  browserLayout(() => {
    const el = stage.current;
    if (!el) return;
    const paint = framePainter(el);
    paint(elapsed.current, current.current);
    if (!running) return;
    const doc = el.ownerDocument;
    let previous: number | null = null, handle: number | null = null;
    function tick(now: number) {
      handle = null;
      if (doc.hidden) return;
      const lastSecond = Math.floor(elapsed.current);
      if (previous !== null) elapsed.current += Math.max(0, now - previous) * (slow ? .00025 : .001);
      previous = now;
      const seconds = Math.floor(elapsed.current) - lastSecond;
      if (seconds) update(s => advance(s, seconds));
      paint(elapsed.current, current.current);
      handle = requestAnimationFrame(tick);
    }
    function stop() {
      if (handle !== null) cancelAnimationFrame(handle);
      handle = null;
      previous = null;
    }
    function syncVisibility() {
      stop();
      if (!doc.hidden) handle = requestAnimationFrame(tick);
    }
    syncVisibility();
    doc.addEventListener('visibilitychange', syncVisibility);
    return () => { stop(); doc.removeEventListener('visibilitychange', syncVisibility); };
  }, [stage, running, slow, update]);
}

function Waveform({ wave, count, active }: { wave: Wave; count: number; active: boolean }) {
  return <span className="la-wave" data-wave={wave} aria-hidden="true">{Array.from({ length: count }, (_, i) =>
    <i key={i} style={{ transform: 'scaleY(' + (active ? amplitude(wave, i, 0) : .1) + ')' }} />)}</span>;
}

function Ring({ fraction, children }: { fraction: number; children?: React.ReactNode }) {
  return <div className="la-ring"><svg viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="32" r="27" className="la-ring-track" />
    <circle cx="32" cy="32" r="27" pathLength="100" strokeDasharray="100" strokeDashoffset={100 * (1 - fraction)}
      transform="rotate(-90 32 32)" className="la-ring-value" /></svg>{children && <span>{children}</span>}</div>;
}

function Histogram({ data, time, label }: { data: number[]; time: number; label: string }) {
  return <div className="la-hist" role="img" aria-label={label}>{data.map((_, i) =>
    <i key={i} style={{ height: 100 * data[(i + time) % data.length]! / 36 + '%' }} />)}</div>;
}

function Cover({ track }: { track: number }) {
  const base = useId();
  const light = useId();
  return <svg className="la-cover" viewBox="0 0 70 70" aria-hidden="true">
    <defs>
      <linearGradient id={base} x2=".6" y2="1">
        <stop stopColor={track ? '#6ed1ff' : '#ffc6a6'} />
        <stop offset=".58" stopColor={track ? '#4f65f2' : '#fb70a4'} />
        <stop offset="1" stopColor={track ? '#222078' : '#9241d3'} />
      </linearGradient>
      <radialGradient id={light} cx=".65" cy=".85" r=".85">
        <stop stopColor={track ? '#b7f6ff' : '#ffe1ed'} />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </radialGradient>
    </defs>
    <rect width="70" height="70" rx="12" fill={'url(#' + base + ')'} />
    <path d="M0 55Q26 42 39 56T70 61v-5Q39 26 0 52Z" fill={'url(#' + light + ')'} opacity=".75" />
    <path d="M6 64Q29 41 66 61M1 60Q29 38 69 58M0 55Q27 32 70 53" stroke="#fff" strokeWidth=".55" opacity=".38" fill="none" />
  </svg>;
}
function TransportIcon({ direction }: { direction: 'previous' | 'next' }) {
  return <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
    <g transform={direction === 'previous' ? 'translate(16 0) scale(-1 1)' : undefined} fill="currentColor">
      <path d="M2 2.5 11 8l-9 5.5Z" /><rect x="12" y="2" width="2" height="12" rx=".7" /></g></svg>;
}
function FlightRoute() {
  return <svg className="la-flight-path" viewBox="0 0 140 44" role="img" aria-label="Lisbon to Tokyo flight path">
    <path className="la-path-track" d="M8 34Q70 2 132 34" strokeDasharray="3 4" />
    <path className="la-path-ink" data-flight-trail d="M8 34Q70 2 132 34" pathLength="100" strokeDasharray="100"
      strokeDashoffset={100 * (1 - flightFraction(0))} />
    <g data-flight-plane transform={planeTransform(0)}><path fill="var(--la-ink)" d="M-7 -1.5 -2 -1.5 -5 -7 -2 -7 3 -2 7 -1 8 0 7 1 3 2 -2 7 -5 7 -2 1.5 -7 1.5 -9 3 -8 0 -9 -3Z" /></g>
  </svg>;
}
function RideRoute() {
  return <svg className="la-ride-path" viewBox="0 0 240 30" role="img" aria-label="Ride approaching pickup">
    <path className="la-path-track" d="M12 19H228" /><path className="la-path-ink" data-ride-trail d="M12 19H228"
      pathLength="100" strokeDasharray="100" strokeDashoffset={100 * (1 - rideFraction(0))} />
    <circle cx="228" cy="19" r="4" fill="var(--la-ink)" /><g data-ride-car transform={carTransform(0)}>
      <path d="M-12 0v-4l4-1 4-6H4l5 6 3 2v4h-24Z" fill="var(--la-blue)" />
      <circle cx="-7" cy="2" r="3" fill="var(--la-ink)" /><circle cx="7" cy="2" r="3" fill="var(--la-ink)" />
    </g></svg>;
}
function WidgetBody({ activity, s, v, update }: {
  activity: Activity; s: Telemetry; v: ReturnType<typeof readings>; update: UpdateTelemetry;
}) {
  switch (activity.id) {
    case '01': {
      const track = TRACKS[s.track]!;
      return <><div className="la-song"><Cover track={s.track} /><div><strong>{track.title}</strong><small>{track.artist}</small></div>
        <Waveform wave="music" count={12} active={s.playing} /></div>
        <div className="la-meter"><i style={{ width: 100 * s.trackTime / track.seconds + '%' }} /></div>
        <div className="la-row"><small>{mmss(s.trackTime)} / {mmss(track.seconds)}</small>
          <div className="la-buttons"><button type="button" aria-label="Previous track" onClick={() => update(p => changeTrack(p, -1))}><TransportIcon direction="previous" /></button>
            <button type="button" aria-label={s.playing ? 'Pause music' : 'Play music'} onClick={() => update(p => ({ ...p, playing: !p.playing }))}>{s.playing ? 'Ⅱ' : '▶'}</button>
            <button type="button" aria-label="Next track" onClick={() => update(p => changeTrack(p, 1))}><TransportIcon direction="next" /></button></div></div></>;
    }
    case '02': return <><div className="la-row"><strong className="la-main-value">{ORDER[s.order]}</strong><small>Arrives <b>7:42</b></small></div>
      <div className="la-steps" aria-label="Order progress" style={{ '--step-progress': (s.order / 3) * 100 + '%' } as React.CSSProperties}>
        {['Confirmed', 'Preparing', 'En route', 'Delivered'].map((label, i) =>
        <button key={label} type="button" aria-label={'Set order to ' + label} aria-pressed={i === s.order} data-done={i <= s.order}
          onClick={() => update(p => ({ ...p, order: i }))}><i>{i < s.order ? '✓' : i + 1}</i><span>{label}</span></button>)}</div></>;
    case '03': return <><div className="la-row">
      <div className="la-timer-label"><Ring fraction={s.pasta / s.pastaMax} /><strong>Pasta</strong></div>
      <div className="la-reel la-timer"><ExactGlyphReel euId="eu_L3_la_timer" value={mmss(s.pasta)} label="Pasta countdown" compact
        showControls={false} reducedMotion fontSizePx={31} /></div></div>
      <div className="la-actions"><button type="button" aria-pressed={s.pastaPaused} onClick={() => update(p => ({ ...p, pastaPaused: !p.pastaPaused }))}>
        {s.pastaPaused ? '▶ Resume' : 'Ⅱ Pause'}</button><button type="button" onClick={() => update(p => {
          const pasta = p.pasta + 60; return { ...p, pasta, pastaMax: Math.max(p.pastaMax, pasta) };
        })}>+1 min</button></div></>;
    case '04': return <><div className="la-score"><button type="button" aria-label="Add Harbor goal" onClick={() => update(p => ({ ...p, home: p.home + 1 }))}>
      <b>HB</b>Harbor</button><div className="la-reel la-score-value"><ExactGlyphReel euId="eu_L3_la_score" value={v.score}
        label="Match score" compact showControls={false} reducedMotion fontSizePx={29} /></div>
      <button type="button" aria-label="Add Ridge goal" onClick={() => update(p => ({ ...p, away: p.away + 1 }))}><b>RG</b>Ridge</button></div>
      <div className="la-meter"><i style={{ width: 100 * (s.home + 1) / (s.home + s.away + 2) + '%' }} /></div>
      <div className="la-row"><small>{s.elapsed >= 1061 ? 'Full time' : 'Second half'}</small><strong className="la-mono">{v.match}</strong></div></>;
    case '05': return <><div className="la-breath"><svg className="la-halo" viewBox="0 0 72 72" aria-hidden="true">
      <g data-breath-halo transform={'translate(36 36) scale(' + breathScale(0) + ')'}>
        <circle r="35" opacity=".18" /><circle r="27" opacity=".26" /><circle r="18" opacity=".58" /><circle r="9" /></g></svg>
      <div><small>Round {v.breathRound} of 6</small><strong className="la-main-value">{v.inhale ? 'Breathe in' : 'Breathe out'}</strong></div></div>
      <div className="la-row"><small>{mmss(Math.max(0, 157 - s.elapsed))} remaining</small>
        <button type="button" onClick={() => update(p => ({ ...p, breathOffset: p.breathOffset + 1 }))}>Next round</button></div></>;
    case '06': return <><div className="la-flight"><strong>LIS</strong><FlightRoute /><strong>NRT</strong></div>
      <div className="la-row"><small>Gate C14 · 9:05 PM</small><strong>{v.flight}</strong></div></>;
    case '07': return <><div className="la-row"><strong className="la-main-value">{v.distance} <small>km</small></strong><small>{mmss(1469 + s.elapsed)}</small></div>
      <Histogram data={CADENCE} time={s.elapsed} label="Running cadence, 22 samples" />
      <div className="la-row"><strong className="la-signal">♥ {v.bpm} bpm</strong><small>{v.pace} /km</small></div></>;
    case '08': return <><div className="la-row"><strong className="la-main-value">{v.rainMinutes ? 'Rain in ' + v.rainMinutes + ' min' : 'Raining now'}</strong><small>{v.rainChance}%</small></div>
      <Histogram data={RAIN} time={s.elapsed} label="Forecast precipitation intensity" />
      <div className="la-row la-axis">{['Now', '15m', '30m', '45m'].map(label => <small key={label}>{label}</small>)}</div></>;
    case '09': return <><div className="la-row"><strong className="la-main-value">{v.stops} {v.stops === 1 ? 'stop' : 'stops'} away</strong><small>By 2 PM</small></div>
      <div className="la-slider" style={{ '--stop-progress': s.stop * 25 + '%' } as React.CSSProperties}>
        <input type="range" min="0" max="4" step="1" value={s.stop} aria-label="Package delivery stop"
        aria-valuetext={v.stops + (v.stops === 1 ? ' stop away' : ' stops away')} onChange={e => { const stop = Number(e.target.value); update(p => ({ ...p, stop })); }} />
        <div className="la-stop-labels">{STOPS.map((n, i) => <span key={n} data-current={i === s.stop}>{n}</span>)}</div></div></>;
    case '10': return <div className="la-call"><span className="la-avatar" aria-hidden="true">L</span>
      <div><strong>Lena</strong><small>{s.calling ? mmss(s.callTime) : 'Disconnected'}</small></div>
      <Waveform wave="call" count={9} active={s.calling} />
      <button type="button" className="la-call-toggle" aria-label={s.calling ? 'End call' : 'Reconnect'}
        aria-pressed={s.calling} onClick={() => update(p => ({ ...p, calling: !p.calling }))}>
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
          <path d="M2 11.5a15 15 0 0 1 20 0v3a1.5 1.5 0 0 1-2 1.4l-3.5-1.2v-2a12 12 0 0 0-9 0v2L4 15.9a1.5 1.5 0 0 1-2-1.4Z"/>
        </svg>
      </button></div>;
    case '11': return <><div className="la-row"><strong className="la-main-value">{v.rideMinutes ? v.rideMinutes + ' min' : 'At pickup'}</strong>
      <small>Silver hatchback</small></div><RideRoute /><div className="la-row"><small>Mara · 7KXR 214</small><strong>{v.miles} mi</strong></div></>;
    case '12': return <><div className="la-row"><div><small>Oat Flat White</small><strong className="la-main-value">{v.coffee ? 'Brewing' : 'Ready'}</strong></div>
      <Ring fraction={1 - v.coffee / 120}>{mmss(v.coffee)}</Ring></div><small>{v.coffee ? 'Ready in ' + Math.ceil(v.coffee / 60) + ' min' : 'Ready for pickup'}</small></>;
    case '13': return <><div className="la-row"><strong className="la-main-value">{mmss(s.memoTime)}</strong><small>{s.recording ? 'Recording' : 'Paused'}</small></div>
      <Waveform wave="memo" count={18} active={s.recording} /><button type="button" aria-pressed={s.recording}
        onClick={() => update(p => ({ ...p, recording: !p.recording }))}>{s.recording ? 'Stop recording' : 'Resume recording'}</button></>;
    case '14': return <><div className="la-row"><strong className="la-main-value">{s.charge}%</strong><small>{s.charge === 100 ? 'Fully charged' : 'Charging'}</small></div>
      <button type="button" className="la-cells" aria-label="Cycle battery charge" onClick={() => update(p => ({ ...p, charge: p.charge >= 96 ? 58 : Math.min(100, p.charge + 8) }))}>
        {Array.from({ length: 12 }, (_, i) => <i key={i} data-lit={i < Math.round(s.charge * 12 / 100)} />)}</button></>;
    case '15': return <div className="la-pills">{pills(s, v).map(([label, val, signal]) =>
      <div key={label} data-signal={signal}><small>{label}</small><b>{val}</b></div>)}</div>;
  }
}

const initialSpec = snapshot(ACTIVITIES[0], INITIAL, 1);

export function LiveActivitiesWall(props: LiveActivitiesWallProps): React.ReactElement {
  const d = useDisplay(props);
  const [category, setCategory] = useState<Category>('all');
  const [slow, setSlow] = useState(false);
  const [live, setLive] = useState(true);
  const [depth, setDepth] = useState(false);
  const [focused, setFocused] = useState<Activity>(ACTIVITIES[0]);
  const [telemetry, update] = useState<Telemetry>(INITIAL);
  const running = live && !d.still;
  const rate = running ? slow ? .25 : 1 : 0;
  useWallClock(d.stage, running, slow, telemetry, update);
  const panel = useInspector(initialSpec);
  const { receipt, notify } = useReceipt();
  const v = readings(telemetry);
  const scope = ACTIVITIES.filter(a => category === 'all' || a.family === category);
  const slots = new Map(scope.map((activity, index) => [activity.id, index] as const));
  const speed = slow ? '0.25x' : '1.0x';
  function filter(next: Category) {
    setCategory(next);
    if (next !== 'all' && focused.family !== next) setFocused(ACTIVITIES.find(a => a.family === next)!);
  }
  function focus(activity: Activity) {
    setFocused(activity);
    setDepth(true);
  }
  function inspect(activity: Activity, source: HTMLElement) {
    panel.show(snapshot(activity, telemetry, rate), source);
  }
  return <main className="la-root" data-eu-id={props.euId ?? 'eu_L0_la_wall'} data-eu-mutable="SLOT_ONLY" data-eu-role="application"
    data-low-gpu={!!props.lowGpu} data-still={d.still} data-slow={slow}>
    <a className="la-skip" href="#la-stage">Skip to activities</a>
    <header className="la-head" data-eu-id="eu_L1_la_header" data-eu-mutable="OPEN">
      <div className="la-mast" data-eu-id="eu_L2_la_masthead" data-eu-mutable="OPEN">
        <h1 id="la-wall-title">{d.narrative('la.narrative.wall_title')}</h1>
        <p>{d.narrative('la.narrative.telemetry_summary')}</p>
      </div>
      <div className="la-controls" data-eu-id="eu_L2_la_controls" data-eu-mutable="OPEN">
        <SlidingSegmentedControl<Category> euId="eu_L3_la_filters" className="la-filter" options={FILTERS} value={category}
          onChange={filter} ariaLabel="Activity families" reducedMotion={d.still} />
        <div className="la-clock" data-eu-id="eu_L3_la_clock" data-eu-mutable="OPEN" role="group" aria-label="Activity playback">
          <button type="button" id="la-depth-toggle" aria-pressed={depth} onClick={() => setDepth(!depth)}>Depth Focus</button>
          <button type="button" id="la-live-toggle" aria-pressed={running} disabled={d.still} onClick={() => setLive(!live)}>
            <span className="la-led" aria-hidden="true" />Live 60fps</button>
          <button type="button" id="la-slow-toggle" aria-pressed={slow} onClick={() => setSlow(!slow)}>Slow Mo <b>{speed}</b></button>
        </div>
        <button type="button" id="la-specs-trigger" className="la-specs" data-eu-id="eu_L3_la_specs" data-eu-mutable="OPEN"
          aria-haspopup="dialog" aria-controls="la-specs-dialog" aria-expanded={panel.open && panel.opener.current?.id === 'la-specs-trigger'}
          onClick={e => inspect(focused, e.currentTarget)}>Specs</button>
      </div>
    </header>
    <section className="la-stage" id="la-stage" ref={d.stage} tabIndex={-1} aria-label="Live activity wall"
      data-eu-id="eu_L1_la_stage" data-eu-mutable="OPEN" data-layout={d.layout} data-category={category} data-count={scope.length}
      data-speed={speed} data-live={running} data-depth={depth} data-focused={focused.id}>
      {FAMILY_IDS.map(family => {
        const cards = ACTIVITIES.filter(a => a.family === family);
        const first = slots.get(cards[0]!.id) ?? 0;
        const last = slots.get(cards[cards.length - 1]!.id) ?? 0;
        return <section key={family} className="la-group" data-family={family}
          style={{ '--first-card': first, '--last-card': last } as React.CSSProperties}
          hidden={category !== 'all' && category !== family} aria-label={FAMILIES[family].label + ' activities'}
          data-eu-id={'eu_L2_la_' + family + '_grp'} data-eu-mutable={family === 'health' ? 'OPEN' : 'LOCKED'}>
          {cards.map(a => <article key={a.id} className="la-card" data-activity-id={a.id}
            style={{ '--card-slot': slots.get(a.id) ?? 0 } as React.CSSProperties}
            data-focused={focused.id === a.id} data-signal={a.signal} onClick={event => {
              if (event.target instanceof Element && !event.target.closest('button,input')) focus(a);
            }}>
            <header className="la-card-head"><h3><button type="button" id={'la-focus-' + a.id} aria-pressed={depth && focused.id === a.id}
              aria-label={a.name} onClick={() => focus(a)}>{a.id === '04' ? <span className="la-match-live">LIVE</span> : a.name}</button></h3>
              <button type="button" className="la-inspect" aria-label={'Inspect ' + a.name} aria-haspopup="dialog" aria-controls="la-specs-dialog"
                onClick={e => inspect(a, e.currentTarget)}>↗</button></header>
            <div className="la-widget"><WidgetBody activity={a} s={telemetry} v={v} update={update} /></div>
          </article>)}
        </section>;
      })}
    </section>
    <footer className="la-index" data-eu-id="eu_L1_la_index" data-eu-mutable="OPEN">
      <div className="la-index-head"><h2>Activity families</h2>
        <button type="button" data-eu-id="eu_L2_la_export" data-eu-mutable="OPEN" onClick={() => {
          exportRows('live-activities-' + category + '.csv', [['id', 'activity', 'family', 'signal', 'motion'],
            ...scope.map(a => [a.id, a.name, a.family, a.signal, a.motion])]);
          notify(scope.length + ' activity specifications exported');
        }}>Export CSV ↓</button></div>
      <div className="la-families" data-eu-id="eu_L2_la_families" data-eu-mutable="OPEN">{FAMILY_IDS.map(id =>
        <button type="button" className="la-family" key={id} aria-pressed={category === id} onClick={() => filter(category === id ? 'all' : id)}>
          <strong>{FAMILIES[id].label}</strong><span>{FAMILIES[id].description}</span></button>)}</div>
      <Appearance display={d} />
    </footer>
    <dialog ref={panel.dialog} id="la-specs-dialog" data-eu-id="eu_L1_la_dialog" data-eu-mutable="OPEN" className="la-dialog"
      data-state={panel.open ? 'open' : 'closed'} aria-labelledby="la-dialog-name" onClose={panel.restore} onKeyDown={trapTab}
      onCancel={e => { e.preventDefault(); panel.dialog.current?.close(); }}>
      <header className="la-dialog-head"><h2 id="la-dialog-name">{panel.item.id} · {panel.item.name}</h2>
        <button type="button" id="la-dialog-close" onClick={() => panel.dialog.current?.close()}>Close ×</button></header>
      <p>{panel.item.motion}</p><pre tabIndex={0} aria-label="Activity JSON specification"><code>{JSON.stringify(panel.item, null, 2)}</code></pre>
      <button type="button" onClick={() => download('activity-' + panel.item.id + '.json', 'application/json', JSON.stringify(panel.item, null, 2))}>Download JSON ↓</button>
    </dialog>
    <div className="la-toast" role="status" data-eu-id="eu_L1_la_toast" data-eu-mutable="OPEN">{receipt?.text}</div>
  </main>;
}
export default LiveActivitiesWall;
