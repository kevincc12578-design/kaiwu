import React, { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { captureChildRects, cancelFlipAnimations, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { RefractiveGlassDock, SlidingSegmentedControl } from '../refractive-glass-dock/index.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { SCREEN_STUDIO_AUDIO, SCREEN_STUDIO_DURATION, SCREEN_STUDIO_NARRATIVE, SCREEN_STUDIO_ROUTES, SCREEN_STUDIO_SHOTS,
  SCREEN_STUDIO_TRACKS, SCREEN_STUDIO_WAVE, downloadScreenStudioCsv, type ScreenStudioRoute, type StudioProfile,
  type StudioShot, type StudioTrack } from './screen-studio-data.js';
import { SCREEN_STUDIO_LAYOUTS, SCREEN_STUDIO_PALETTES, SCREEN_STUDIO_PALETTE_ORDER, isScreenStudioLayout, isScreenStudioPalette,
  type ScreenStudioLayout, type ScreenStudioPalette } from './screen-studio-theme.js';
import { SCREEN_STUDIO_STYLES_CSS } from './styles.js';

const useBrowserLayout = typeof document === 'undefined' ? useEffect : useLayoutEffect;

export interface ScreenStudioEditorProps {
  readonly euId?: string;
  readonly theme?: string;
  readonly palette?: string;
  readonly layout?: string;
  readonly reducedMotion?: boolean;
  readonly lowGpu?: boolean;
  readonly semanticContent?: SemanticContentPayload;
}

function narrative(content: SemanticContentPayload | undefined, key: keyof typeof SCREEN_STUDIO_NARRATIVE): string {
  const value = content?.narrativeAtoms['ss.narrative.' + key];
  return typeof value === 'string' && value.trim() ? value : SCREEN_STUDIO_NARRATIVE[key];
}

function useAppearance(props: ScreenStudioEditorProps) {
  const stageRef = useRef<HTMLElement>(null);
  const initial = useRef(props);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);
  const reducedMotion = useReducedMotion(props.reducedMotion);
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(props.theme) ? props.theme : 'dark');
  const [palette, setPalette] = useState<ScreenStudioPalette>(isScreenStudioPalette(props.palette) ? props.palette : 'violet-cinema');
  const [layout, setLayout] = useState<ScreenStudioLayout>(isScreenStudioLayout(props.layout) ? props.layout : 'studio');

  useInsertionEffect(() => {
    if (typeof document === 'undefined' || document.getElementById('kaiwu-screen-studio-styles')) return;
    const style = document.createElement('style');
    style.id = 'kaiwu-screen-studio-styles';
    style.textContent = SCREEN_STUDIO_STYLES_CSS;
    document.head.prepend(style);
  }, []);

  const changeLayout = useCallback((next: ScreenStudioLayout) => {
    if (next === layout) return;
    const stage = stageRef.current;
    firstRects.current = stage && !reducedMotion ? captureChildRects(stage) : null;
    setLayout(next);
  }, [layout, reducedMotion]);

  useBrowserLayout(() => {
    const previous = initial.current;
    if (props.theme !== previous.theme && isThemeMode(props.theme)) setTheme(props.theme);
    if (props.palette !== previous.palette && isScreenStudioPalette(props.palette)) setPalette(props.palette);
    if (props.layout !== previous.layout && isScreenStudioLayout(props.layout)) changeLayout(props.layout);
    initial.current = props;
  }, [props, changeLayout]);

  useBrowserLayout(() => {
    applyDocumentThemeState(stageRef.current?.ownerDocument, { theme, palette, layout });
  }, [theme, palette, layout]);

  useBrowserLayout(() => {
    const stage = stageRef.current;
    const before = firstRects.current;
    firstRects.current = null;
    if (reducedMotion) cancelFlipAnimations(stage);
    else if (stage && before) playFlipFromRects(stage, before, { durationMs: 460, easingCssVar: '--ss-ease', reducedMotion });
  }, [layout, reducedMotion]);

  useEffect(() => {
    const stage = stageRef.current;
    return () => cancelFlipAnimations(stage);
  }, []);
  return { stageRef, theme, palette, layout, setTheme, setPalette, changeLayout, reducedMotion };
}

function Glyph({ path }: { path: string }): React.ReactElement {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>;
}

function Rail({ route, select, reducedMotion, lowGpu }: {
  route: ScreenStudioRoute; select: (id: ScreenStudioRoute) => void; reducedMotion: boolean; lowGpu?: boolean;
}): React.ReactElement {
  return <RefractiveGlassDock className="ss-rail" mode="icon-rail" euId="eu_L1_ss_nav"
    navEuId="eu_L2_ss_route_dock" activeRouteId={route} ariaLabel="Studio modules"
    reducedMotion={reducedMotion} lowGpu={lowGpu} physics={{ radiusPx: 54, maxScale: 1.3 }}
    brandSlot={<span className="ss-brand" aria-label="Screen Studio"><Glyph path="m7 4 13 8-13 8V4Z" /></span>}
    groups={[{ id: 'routes', euId: 'eu_L3_ss_route_group', items: SCREEN_STUDIO_ROUTES.map(({ id, label, path }) => ({
      id, label, euId: 'eu_L4_ss_route_' + id, icon: <Glyph path={path} />,
    })) }]}
    onSelectRoute={(id) => {
      const selected = SCREEN_STUDIO_ROUTES.find((item) => item.id === id);
      if (selected) select(selected.id);
    }} />;
}

function Appearance({ theme, palette, layout, setTheme, setPalette, changeLayout }: ReturnType<typeof useAppearance>): React.ReactElement {
  return <div className="ss-appearance">
    <div className="ss-choices" role="group" aria-label="Workspace layout">
      {SCREEN_STUDIO_LAYOUTS.map((id) => <button key={id} type="button" data-layout-choice={id} aria-pressed={id === layout}
        onClick={() => changeLayout(id)}>{id}</button>)}
    </div>
    <div className="ss-swatches" role="group" aria-label="Color palette">
      {SCREEN_STUDIO_PALETTE_ORDER.map((id) => <button type="button" key={id} data-palette-choice={id} aria-pressed={id === palette}
        aria-label={SCREEN_STUDIO_PALETTES[id].label} title={SCREEN_STUDIO_PALETTES[id].label} onClick={() => setPalette(id)}>
        <i style={{ backgroundColor: SCREEN_STUDIO_PALETTES[id].swatch }} /></button>)}
    </div>
    <button id="ss-theme-toggle" type="button" className="ss-icon-button" aria-pressed={theme === 'dark'}
      aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'} title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
      <Glyph path={theme === 'dark' ? 'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0-5v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2' : 'M20 14a8 8 0 0 1-10-10 9 9 0 1 0 10 10Z'} />
    </button>
  </div>;
}

function useFeedback() {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);
  function openDialog() {
    const element = dialog.current;
    if (!element || element.open) return;
    element.showModal();
    setOpen(true);
    element.querySelector<HTMLElement>('[data-initial-focus]')?.focus();
  }
  function restoreFocus() {
    setOpen(false);
    opener.current?.focus({ preventScroll: true });
  }
  function closeDialog() {
    dialog.current?.close();
    restoreFocus();
  }
  return { dialog, opener, open, openDialog, closeDialog, restoreFocus, toast, notify: (message: string) => setToast({ message }) };
}

function trapTab(event: React.KeyboardEvent<HTMLDialogElement>): void {
  if (event.key !== 'Tab') return;
  const panel = event.currentTarget;
  const items = panel.querySelectorAll<HTMLElement>('button:enabled, input:enabled, select:enabled, [href]');
  const first = items[0];
  const last = items[items.length - 1];
  if (panel.ownerDocument.activeElement === (event.shiftKey ? first : last)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

function Preview({ shot, seek, position, setPosition, play, playing, reset }: {
  shot: StudioShot | null; seek: (shot: StudioShot) => void; position: 'left' | 'right';
  setPosition: (position: 'left' | 'right') => void; play: () => void; playing: boolean; reset: () => void;
}): React.ReactElement {
  const origin = shot ? `${shot.x}% ${shot.y}%` : '50% 50%';
  return <>
    <div className="ss-card-head"><div><p className="ss-eyebrow">Capture preview</p><h2>Telemetry walkthrough</h2></div>
      <button type="button" className="ss-play" onClick={play} aria-pressed={playing}>
        <Glyph path={playing ? 'M8 4v16m8-16v16' : 'm7 4 13 8-13 8V4Z'} />{playing ? 'Pause' : 'Play auto-zoom'}</button></div>
    <div className="ss-canvas" data-eu-id="eu_L3_ss_zoom_canvas">
      <div className="ss-film-window">
        <div className="ss-window-bar"><i /><i /><i /><span>Telemetry / Overview</span></div>
        <div className="ss-viewport">
          <div className="ss-camera" data-eu-id="eu_L4_ss_camera" data-focus={shot?.id ?? 'center'}
            style={{ transformOrigin: origin, transform: `scale(${shot ? 2 : 1})` }}>
            <div className="ss-kpis">{SCREEN_STUDIO_SHOTS.map((item) =>
              <button type="button" key={item.id} className="ss-hotspot" data-hotspot={item.id} aria-pressed={item.id === shot?.id}
                onClick={() => seek(item)}>
                <span>{item.metric}</span><strong>{item.value}</strong>
                <svg viewBox="0 0 100 38" aria-hidden="true"><polyline points={item.spark} /></svg>
              </button>)}</div>
            <svg className="ss-cursor" width="22" height="26" viewBox="0 0 22 26" aria-hidden="true"
              style={{ left: (shot?.x ?? 57) + '%', top: (shot?.y ?? 72) + '%' }}>
              <path d="m2 1 16 13-8 1 4 8-4 2-4-9-4 5Z" fill="#fff" stroke="#182033" strokeWidth="1.4" /></svg>
          </div>
        </div>
      </div>
      <button className="ss-pip" data-corner={position} type="button" aria-label={`Move camera PiP to the ${position === 'left' ? 'right' : 'left'}`}
        onClick={() => setPosition(position === 'left' ? 'right' : 'left')}>
        <svg viewBox="0 0 38 38" aria-hidden="true"><circle cx="19" cy="19" r="18" fill="#a28ad3" />
          <path d="M4 36c1-8 6-14 15-14s14 6 15 14" fill="#44315e" /><circle cx="19" cy="15" r="8" fill="#f2c4a2" />
          <path d="M11 16c-4-14 17-17 16-1l-4-4-3 2-7 1Z" fill="#433151" /></svg>
        Camera PiP
      </button>
    </div>
    <div className="ss-preview-foot"><span>{shot ? `2.00× · ${shot.label}` : '1.00× · Center'}</span>
      <button type="button" onClick={reset}>Reset zoom</button></div>
  </>;
}

function Timeline({ filter, setFilter, seek, time, profile, exportCsv }: {
  filter: StudioTrack | 'all'; setFilter: (next: StudioTrack | 'all') => void;
  seek: (shot: StudioShot) => void; time: number; profile: typeof SCREEN_STUDIO_AUDIO[number]; exportCsv: () => void;
}): React.ReactElement {
  return <>
    <div className="ss-card-head"><div><p className="ss-eyebrow">Sequence 01</p><h2>Multi-track timeline</h2></div>
      <div className="ss-inline"><select aria-label="Track filter" value={filter}
        onChange={(event) => setFilter(event.currentTarget.value as StudioTrack | 'all')}>
        <option value="all">All tracks</option>{SCREEN_STUDIO_TRACKS.map((track) =>
          <option key={track.id} value={track.id}>{track.label}</option>)}</select>
        <button type="button" onClick={exportCsv}>Export timeline CSV</button></div></div>
    <div className="ss-tracks" data-eu-id="eu_L3_ss_track_board" data-filter={filter}>
      <div className="ss-ticks"><span>Time / sec</span><div>{[0,1,2,3,4,5].map((t) => <span key={t}>{t}s</span>)}</div></div>
      <div className="ss-track" hidden={filter !== 'all' && filter !== 'video'}><strong>Video</strong>
        <div className="ss-video-strip"><span>Telemetry capture · 60 fps</span></div></div>
      <div className="ss-track" data-eu-id="eu_L4_ss_keys" hidden={filter !== 'all' && filter !== 'zoom'}><strong>Zoom Keyframes</strong>
        <div className="ss-key-track">{SCREEN_STUDIO_SHOTS.map((shot) =>
          <button key={shot.id} type="button" data-keyframe={shot.id} aria-label={`${shot.label} at ${shot.seconds.toFixed(2)} seconds`}
            title={shot.label} aria-pressed={time === shot.seconds} style={{ left: (shot.seconds * 20) + '%' }}
            onClick={() => seek(shot)}><b aria-hidden="true">◆</b> {shot.seconds.toFixed(2)}s</button>)}</div></div>
      <div className="ss-track" hidden={filter !== 'all' && filter !== 'audio'}><strong>Audio</strong>
        <div className="ss-wave" role="img" aria-label={`${profile.label} audio waveform`} data-eu-id="eu_L4_ss_waveform" data-profile={profile.id}>
          {SCREEN_STUDIO_WAVE.map((amplitude, index) => <i key={index} className="ss-wave-bar"
            style={{ height: Math.min(96, Math.round(amplitude * profile.factor)) + '%' }} />)}
        </div></div>
      <div className="ss-playhead-lane" aria-hidden="true"><i style={{ left: (100 * time / SCREEN_STUDIO_DURATION) + '%' }} /></div>
    </div>
  </>;
}

export function ScreenStudioEditor(props: ScreenStudioEditorProps = {}): React.ReactElement {
  const view = useAppearance(props);
  const feedback = useFeedback();
  const [route, selectRoute] = useState<ScreenStudioRoute>('editing');
  const [profileId, setProfile] = useState<StudioProfile>('standard');
  const [filter, setFilter] = useState<StudioTrack | 'all'>('all');
  const [position, setPosition] = useState<'left' | 'right'>('right');
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const playStart = useRef(0);
  const shot = SCREEN_STUDIO_SHOTS.filter((item) => item.seconds <= time).at(-1) ?? null;
  const profile = SCREEN_STUDIO_AUDIO.find(({ id }) => id === profileId)!;
  const module = SCREEN_STUDIO_ROUTES.find(({ id }) => id === route)!;

  function navigateFromRail(next: ScreenStudioRoute) {
    selectRoute(next);
    const stage = view.stageRef.current;
    const viewport = stage?.ownerDocument.defaultView;
    if (!viewport || viewport.innerWidth > 960) return;
    const panels: Record<ScreenStudioRoute, string> = {
      recording: '.ss-preview', editing: '.ss-timeline', cursor: '.ss-inspector', sharing: '.ss-inspector',
    };
    stage?.querySelector(panels[next])?.scrollIntoView({ block: 'start', behavior: view.reducedMotion ? 'instant' : 'smooth' });
  }

  useEffect(() => {
    if (!playing) return;
    const tick = () => {
      const next = Math.min(SCREEN_STUDIO_DURATION, (performance.now() - playStart.current) / 1000);
      setTime(next);
      if (next >= SCREEN_STUDIO_DURATION) setPlaying(false);
    };
    const interval = setInterval(tick, 100);
    return () => clearInterval(interval);
  }, [playing]);
  function seek(target: StudioShot | null) {
    setPlaying(false);
    setTime(target?.seconds ?? 0);
  }
  function togglePlay() {
    if (playing) { setPlaying(false); return; }
    const start = time >= SCREEN_STUDIO_DURATION ? 0 : time;
    playStart.current = performance.now() - start * 1000;
    setTime(start);
    setPlaying(true);
  }
  function exportCsv() {
    const doc = view.stageRef.current?.ownerDocument;
    if (!doc) return;
    const rows: string[][] = [['track', 'time_s', 'detail', 'setting']];
    if (filter === 'all' || filter === 'video') rows.push(['Video', '0.00', 'Telemetry walkthrough', '1440x900 60fps']);
    if (filter === 'all' || filter === 'zoom') rows.push(...SCREEN_STUDIO_SHOTS.map((item) =>
      ['Zoom Keyframes', item.seconds.toFixed(2), item.label, '2.00x']));
    if (filter === 'all' || filter === 'audio') rows.push(['Audio', '0.00', profile.label, '48kHz']);
    downloadScreenStudioCsv(doc, 'screen-studio-timeline.csv', rows);
    feedback.notify(`Exported ${rows.length - 1} timeline entries.`);
  }

  return <div className="ss-workspace" data-eu-id={props.euId ?? 'eu_L0_ss_workspace'}
    data-theme={view.theme} data-palette={view.palette} data-layout={view.layout}
    data-reduced-motion={view.reducedMotion} data-low-gpu={props.lowGpu ?? false}>
    <a className="ss-skip" href="#ss-stage">Skip to editor</a>
    <Rail route={route} select={navigateFromRail} reducedMotion={view.reducedMotion} lowGpu={props.lowGpu} />
    <main ref={view.stageRef} id="ss-stage" tabIndex={-1} className="ss-stage" data-eu-id="eu_L1_ss_stage"
      data-route={route} data-layout={view.layout} aria-labelledby="ss-studio-title">
      <header className="ss-topbar" data-eu-id="eu_L2_ss_topbar">
        <div className="ss-heading"><h1 id="ss-studio-title">{narrative(props.semanticContent, 'studio_title')}</h1>
          <p>{narrative(props.semanticContent, 'capture_meta')}</p></div>
        <SlidingSegmentedControl euId="eu_L3_ss_mode_switch" options={SCREEN_STUDIO_ROUTES} value={route}
          onChange={selectRoute} ariaLabel="Studio view" reducedMotion={view.reducedMotion} />
        <Appearance {...view} />
        <button ref={feedback.opener} type="button" id="ss-export-trigger" data-eu-id="eu_L3_ss_dialog_trigger"
          className="ss-primary" aria-haspopup="dialog" aria-controls="ss-dialog" aria-expanded={feedback.open}
          onClick={feedback.openDialog}>Export recording</button>
      </header>
      <section className="ss-panel ss-preview" data-eu-id="eu_L2_ss_preview">
        <Preview shot={shot} seek={seek} position={position} setPosition={setPosition}
          play={togglePlay} playing={playing} reset={() => seek(null)} />
      </section>
      <aside className="ss-panel ss-inspector" data-eu-id="eu_L2_ss_inspector">
        <p className="ss-eyebrow">Inspector</p><h2>{module.label}</h2>
        <div className="ss-module" aria-live="polite">
          {route === 'editing' && <><strong>Auto-zoom depth</strong><p>2.00× at each of three keyframes</p></>}
          {route === 'recording' && <><strong>Window capture</strong><p>1440 × 900 pixels · 60 fps · stereo 48 kHz</p></>}
          {route === 'cursor' && <><strong>Camera position</strong><div className="ss-choices" role="group" aria-label="Camera corner">
            {(['left','right'] as const).map((side) => <button type="button" key={side} aria-pressed={position === side}
              onClick={() => setPosition(side)}>{side}</button>)}</div></>}
          {route === 'sharing' && <><strong>Clip delivery</strong><p>5.00 s · {profile.label} audio</p>
            <button type="button" onClick={exportCsv}>Download track list</button></>}
        </div>
        <div className="ss-audio" data-eu-id="eu_L3_ss_audio"><h3>Audio processing</h3>
          <div className="ss-choices" role="group" aria-label="Audio processing">
            {SCREEN_STUDIO_AUDIO.map((item) => <button type="button" key={item.id} data-audio-choice={item.id}
              aria-pressed={item.id === profile.id} onClick={() => setProfile(item.id)}>{item.label}</button>)}</div></div>
        <div className="ss-time">
          <ExactGlyphReel euId="eu_L3_ss_timecode" label="Playhead · seconds" value={time.toFixed(2)} fontSizePx={30}
            reducedMotion={view.reducedMotion || playing} lowGpu={props.lowGpu} compact showControls={false} />
        </div>
      </aside>
      <section className="ss-panel ss-timeline" data-eu-id="eu_L2_ss_timeline">
        <Timeline filter={filter} setFilter={setFilter} seek={seek} time={time} profile={profile} exportCsv={exportCsv} />
      </section>
    </main>
    <dialog ref={feedback.dialog} id="ss-dialog" className="ss-dialog" data-eu-id="eu_L1_ss_dialog"
      aria-modal="true" aria-labelledby="ss-dialog-title" onKeyDown={trapTab}
      onCancel={(event) => { event.preventDefault(); feedback.closeDialog(); }}
      onClose={(event) => { if (!event.currentTarget.open) feedback.restoreFocus(); }}>
      <div className="ss-card-head"><h2 id="ss-dialog-title">Export Recording</h2>
        <button type="button" id="ss-dialog-close" aria-label="Close dialog" onClick={feedback.closeDialog}>Close</button></div>
      <dl className="ss-specs"><div><dt>Clip</dt><dd>Telemetry walkthrough</dd></div>
        <div><dt>Capture</dt><dd>1440 × 900 · 60 fps</dd></div><div><dt>Duration</dt><dd>5.00 seconds</dd></div>
        <div><dt>Audio</dt><dd>{profile.label} · 48 kHz</dd></div>
        <div><dt>Track selection</dt><dd>{SCREEN_STUDIO_TRACKS.find((track) => track.id === filter)?.label ?? 'All tracks'}</dd></div></dl>
      <button type="button" data-initial-focus className="ss-primary"
        onClick={() => { exportCsv(); feedback.closeDialog(); }}>Download clip CSV</button>
    </dialog>
    <div className="ss-toast" data-eu-id="eu_L1_ss_toast" data-state={feedback.toast ? 'open' : 'closed'}
      role="status" aria-live="polite">{feedback.toast?.message}</div>
  </div>;
}

export default ScreenStudioEditor;
