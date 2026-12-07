import React, { useEffect, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { captureChildRects, cancelFlipAnimations, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { RefractiveGlassDock, SlidingSegmentedControl } from '../refractive-glass-dock/index.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import {
  SCREEN_STUDIO_AUDIO, SCREEN_STUDIO_DURATION, SCREEN_STUDIO_NARRATIVE, SCREEN_STUDIO_ROUTES, SCREEN_STUDIO_SHOTS,
  SCREEN_STUDIO_TRACKS, SCREEN_STUDIO_WAVE, downloadScreenStudioCsv, type ScreenStudioRoute, type StudioProfile,
  type StudioShot, type StudioTrack,
} from './screen-studio-data.js';
import { SCREEN_STUDIO_TRANSITION_MS, isScreenStudioLayout, isScreenStudioPalette } from './screen-studio-theme.js';
import { SCREEN_STUDIO_STYLES_CSS } from './styles.js';

const useBrowserLayout = typeof document === 'undefined' ? useEffect : useLayoutEffect;
type TrackFilter = StudioTrack | 'all';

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

function useWorkspace(props: ScreenStudioEditorProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion() || props.reducedMotion === true;
  const theme = isThemeMode(props.theme) ? props.theme : 'dark';
  const palette = isScreenStudioPalette(props.palette) ? props.palette : 'violet-cinema';
  const nextLayout = isScreenStudioLayout(props.layout) ? props.layout : 'studio';
  const [layout, setLayout] = useState(nextLayout);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);

  useInsertionEffect(() => {
    if (typeof document === 'undefined' || document.getElementById('kaiwu-screen-studio-styles')) return;
    const style = document.createElement('style');
    style.id = 'kaiwu-screen-studio-styles';
    style.textContent = SCREEN_STUDIO_STYLES_CSS;
    document.head.prepend(style);
  }, []);

  useBrowserLayout(() => {
    if (nextLayout === layout) return;
    const stage = stageRef.current;
    cancelFlipAnimations(stage);
    firstRects.current = stage && !reducedMotion ? captureChildRects(stage) : null;
    setLayout(nextLayout);
  }, [layout, nextLayout, reducedMotion]);

  useBrowserLayout(() => {
    applyDocumentThemeState(stageRef.current?.ownerDocument, { theme, palette, layout });
  }, [theme, palette, layout]);

  useBrowserLayout(() => {
    const stage = stageRef.current;
    const before = firstRects.current;
    firstRects.current = null;
    if (stage && before) {
      playFlipFromRects(stage, before, { durationMs: SCREEN_STUDIO_TRANSITION_MS, easingCssVar: '--ss-ease', reducedMotion });
    }
    return () => cancelFlipAnimations(stage);
  }, [layout, reducedMotion]);

  return { stageRef, theme, palette, layout, reducedMotion };
}

function Rail({ route, select, reducedMotion, lowGpu }: {
  route: ScreenStudioRoute; select: (id: ScreenStudioRoute) => void; reducedMotion: boolean; lowGpu?: boolean;
}) {
  return <RefractiveGlassDock className="ss-rail" mode="icon-rail" euId="eu_L1_ss_nav"
    navEuId="eu_L2_ss_route_dock" activeRouteId={route} ariaLabel="Studio modules"
    reducedMotion={reducedMotion} lowGpu={lowGpu} physics={{ radiusPx: 110, maxScale: 1.35, kernel: 'smoothstep' }}
    brandSlot={<span className="ss-brand" aria-label="Screen Studio">SS</span>}
    footerSlot={<span className="ss-fps">60fps</span>}
    groups={[{ id: 'routes', euId: 'eu_L3_ss_route_group', items: SCREEN_STUDIO_ROUTES.map(({ id, label, short }) => ({
      id, label, euId: 'eu_L4_ss_route_' + id, icon: short,
    })) }]}
    onSelectRoute={(id) => {
      const item = SCREEN_STUDIO_ROUTES.find((entry) => entry.id === id);
      if (item) select(item.id);
    }} />;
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

function Preview({ shot, seek, zoom, position, togglePosition }: {
  shot: StudioShot | null; seek: (shot: StudioShot) => void; zoom: number;
  position: 'left' | 'right'; togglePosition: () => void;
}) {
  const x = shot?.x ?? 50;
  const y = shot?.y ?? 50;
  return <section className="ss-preview" aria-label="Capture preview" data-eu-id="eu_L2_ss_preview">
    <div className="ss-wallpaper" data-eu-id="eu_L3_ss_zoom_canvas">
      <div className="ss-camera" data-eu-id="eu_L4_ss_camera" data-focus={shot?.id ?? 'center'}
        style={{ transformOrigin: x + '% ' + y + '%', transform: 'scale(' + zoom + ')' }}>
        <div className="ss-window-bar">
          <i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
          <span className="ss-window-title">app.stripe.com — Telemetry Flow Capture</span>
          <span className="ss-zoom-badge">{shot ? zoom.toFixed(2) + 'x · ' + shot.label : '1.00x Center'}</span>
        </div>
        <div className="ss-kpis">
          {SCREEN_STUDIO_SHOTS.map((item) => <button type="button" key={item.id} className="ss-hotspot"
            data-hotspot={item.id} aria-pressed={item.id === shot?.id} onClick={() => seek(item)}>
            <span>{item.metric}</span><strong>{item.value}</strong>
          </button>)}
          <i className="ss-cursor" aria-hidden="true" style={shot ? { left: x + '%', top: y + '%' } : undefined} />
        </div>
      </div>
      <button className="ss-pip" data-corner={position} type="button" title="Toggle PiP Camera Corner"
        aria-label={'Move camera PiP to the ' + (position === 'left' ? 'right' : 'left')} onClick={togglePosition}>
        <i aria-hidden="true" />Camera PiP
      </button>
    </div>
  </section>;
}

function Timeline({ filter, setFilter, seek, time, profile, exportCsv }: {
  filter: TrackFilter; setFilter: (next: TrackFilter) => void;
  seek: (shot: StudioShot) => void; time: number; profile: typeof SCREEN_STUDIO_AUDIO[number]; exportCsv: () => void;
}) {
  const filters = [{ id: 'all' as const, filter: 'All Tracks' }, ...SCREEN_STUDIO_TRACKS.slice(1)];
  return <section className="ss-timeline" data-eu-id="eu_L2_ss_timeline" aria-labelledby="ss-timeline-title">
    <header className="ss-timeline-head">
      <div className="ss-track-filters" role="group" aria-label="Track filter">
        <h2 id="ss-timeline-title">Multi-Track Timeline</h2>
        {filters.map((item) => <button type="button" className="ss-filter" key={item.id}
          aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>{item.filter}</button>)}
      </div>
      <button type="button" className="ss-button" onClick={exportCsv}>Export Timeline CSV</button>
    </header>
    <div className="ss-tracks" data-eu-id="eu_L3_ss_track_board" data-filter={filter}>
      <div className="ss-track" hidden={filter !== 'all' && filter !== 'video'}><span>{SCREEN_STUDIO_TRACKS[0].label}</span>
        <div className="ss-lane"><div className="ss-clip">00:00 — Fullscreen Screen Capture Clip (5.20s)</div></div>
      </div>
      <div className="ss-track" data-eu-id="eu_L4_ss_keys" hidden={filter !== 'all' && filter !== 'zoom'}>
        <span>{SCREEN_STUDIO_TRACKS[1].label}</span>
        <div className="ss-lane ss-key-track">{SCREEN_STUDIO_SHOTS.map((shot) =>
          <button key={shot.id} type="button" data-keyframe={shot.id} title={shot.label}
            aria-label={shot.label + ' at ' + shot.seconds.toFixed(2) + ' seconds'}
            aria-pressed={time === shot.seconds} onClick={() => seek(shot)}>{shot.seconds.toFixed(2)}s · 2.0x</button>)}</div>
      </div>
      <div className="ss-track" hidden={filter !== 'all' && filter !== 'audio'}><span>{SCREEN_STUDIO_TRACKS[2].label}</span>
        <div className="ss-lane"><div className="ss-wave" role="img" aria-label={profile.label + ' audio waveform'}
          data-eu-id="eu_L4_ss_waveform" data-profile={profile.id}>
          {SCREEN_STUDIO_WAVE.map((amplitude, index) => <i key={index}
            style={{ height: Math.max(16, Math.min(96, Math.round(amplitude * profile.factor))) + '%' }} />)}
        </div></div>
      </div>
    </div>
  </section>;
}

export function ScreenStudioEditor(props: ScreenStudioEditorProps = {}): React.ReactElement {
  const view = useWorkspace(props);
  const feedback = useFeedback();
  const [route, selectRoute] = useState<ScreenStudioRoute>('editing');
  const [profileId, setProfile] = useState<StudioProfile>('standard');
  const [filter, setFilter] = useState<TrackFilter>('all');
  const [position, setPosition] = useState<'left' | 'right'>('right');
  const [time, setTime] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [playing, setPlaying] = useState(false);
  const playStart = useRef(0);
  const shot = SCREEN_STUDIO_SHOTS.filter((item) => item.seconds <= time).at(-1) ?? null;
  const profile = SCREEN_STUDIO_AUDIO.find(({ id }) => id === profileId)!;

  useEffect(() => {
    if (!playing) return;
    const interval = setInterval(() => {
      const next = Math.min(SCREEN_STUDIO_DURATION, (performance.now() - playStart.current) / 1000);
      setTime(next);
      if (next >= SCREEN_STUDIO_DURATION) setPlaying(false);
    }, 100);
    return () => clearInterval(interval);
  }, [playing]);

  function seek(target: StudioShot | null, scale = 1.55) {
    setPlaying(false);
    setTime(target?.seconds ?? 0);
    setZoom(target ? scale : 1);
  }

  function togglePlay() {
    if (playing) {
      setPlaying(false);
      return;
    }
    const start = time >= SCREEN_STUDIO_DURATION ? 0 : time;
    playStart.current = performance.now() - start * 1000;
    setTime(start);
    setZoom(1.55);
    setPlaying(true);
  }

  function togglePosition() {
    setPosition((current) => current === 'left' ? 'right' : 'left');
  }

  function exportCsv() {
    const doc = view.stageRef.current?.ownerDocument;
    if (!doc) return;
    const rows = [['track', 'time_s', 'detail', 'setting']];
    if (filter === 'all' || filter === 'video') rows.push(['Video', '0.00', 'Telemetry walkthrough', '1440x900 60fps']);
    if (filter === 'all' || filter === 'zoom') rows.push(...SCREEN_STUDIO_SHOTS.map((item) =>
      ['Zoom Keyframes', item.seconds.toFixed(2), item.label, '2.00x']));
    if (filter === 'all' || filter === 'audio') rows.push(['Audio', '0.00', profile.label, '48kHz']);
    downloadScreenStudioCsv(doc, 'screen-studio-timeline.csv', rows);
    feedback.notify('Exported ' + (rows.length - 1) + ' timeline entries.');
  }

  return <div className="ss-workspace" data-eu-id={props.euId ?? 'eu_L0_ss_workspace'}
    data-theme={view.theme} data-palette={view.palette} data-layout={view.layout}
    data-reduced-motion={view.reducedMotion} data-low-gpu={props.lowGpu ?? false}>
    <a className="ss-skip" href="#ss-stage">Skip to Timeline Editor</a>
    <Rail route={route} select={selectRoute} reducedMotion={view.reducedMotion} lowGpu={props.lowGpu} />
    <main id="ss-stage" tabIndex={-1} className="ss-stage" data-eu-id="eu_L1_ss_stage"
      data-route={route} aria-labelledby="ss-studio-title">
      <div className="ss-stage-inner" ref={view.stageRef}>
        <header className="ss-topbar" data-eu-id="eu_L2_ss_topbar">
          <div className="ss-heading"><h1 id="ss-studio-title">{narrative(props.semanticContent, 'studio_title')}</h1>
            <p>{narrative(props.semanticContent, 'capture_meta')}</p></div>
          <SlidingSegmentedControl euId="eu_L3_ss_mode_switch" className="ss-mode-switch" options={SCREEN_STUDIO_ROUTES}
            value={route} onChange={selectRoute} ariaLabel="Editor Modes" reducedMotion={view.reducedMotion} />
          <div className="ss-top-actions">
            <button type="button" className="ss-button ss-accent" aria-pressed={playing} onClick={togglePlay}>
              {playing ? 'Pause Auto-Zoom' : 'Play 2.0x Auto-Zoom'}
            </button>
            <button ref={feedback.opener} type="button" id="ss-export-trigger" data-eu-id="eu_L3_ss_dialog_trigger"
              className="ss-button ss-primary" aria-haspopup="dialog" aria-controls="ss-dialog" aria-expanded={feedback.open}
              onClick={feedback.openDialog}>Export MP4</button>
          </div>
        </header>
        <div className="ss-capture">
          <Preview shot={shot} seek={(target) => seek(target, 1.48)} zoom={shot ? zoom : 1}
            position={position} togglePosition={togglePosition} />
          <section className="ss-inspector-strip" data-eu-id="eu_L2_ss_inspector" aria-label="Capture controls">
            <div className="ss-audio" data-eu-id="eu_L3_ss_audio" role="group" aria-label="Audio processing">
              <span className="ss-inspector-label">Audio Processing</span>
              {SCREEN_STUDIO_AUDIO.map((item) => <button type="button" className="ss-audio-button" key={item.id}
                data-audio-choice={item.id} aria-pressed={item.id === profile.id} onClick={() => setProfile(item.id)}>{item.label}</button>)}
            </div>
            <div className="ss-camera-tools">
              {route === 'cursor' && <button type="button" className="ss-button" onClick={togglePosition}>PiP · {position}</button>}
              <div className="ss-time">
                <ExactGlyphReel euId="eu_L3_ss_timecode" label="Playhead seconds" value={time.toFixed(2) + 's'}
                  compact showControls={false} durationMs={192} reducedMotion={view.reducedMotion || playing} lowGpu={props.lowGpu} />
              </div>
              <span className="ss-inspector-label">Auto-Zoom Depth</span>
              <button type="button" className="ss-button" onClick={() => seek(null)}>Reset 1.0x</button>
            </div>
          </section>
        </div>
        <Timeline filter={filter} setFilter={setFilter} seek={seek} time={time} profile={profile} exportCsv={exportCsv} />
      </div>
    </main>
    <dialog ref={feedback.dialog} id="ss-dialog" className="ss-dialog" data-eu-id="eu_L1_ss_dialog"
      aria-modal="true" aria-labelledby="ss-dialog-title" onKeyDown={trapTab}
      onCancel={(event) => { event.preventDefault(); feedback.closeDialog(); }}
      onClose={(event) => { if (!event.currentTarget.open) feedback.restoreFocus(); }}>
      <div className="ss-dialog-head"><h2 id="ss-dialog-title">Export Recording</h2>
        <button type="button" id="ss-dialog-close" className="ss-button" aria-label="Close dialog"
          data-initial-focus onClick={feedback.closeDialog}>Close</button></div>
      <p>Resolution <strong>3840×2160 (4K · 60fps)</strong> · Audio profile <strong>{profile.label}</strong></p>
      <p>Timeline <strong>{SCREEN_STUDIO_DURATION.toFixed(2)}s · {SCREEN_STUDIO_TRACKS.find((track) => track.id === filter)?.label ?? 'All Tracks'}</strong></p>
      <div className="ss-dialog-actions">
        <button type="button" className="ss-button ss-primary" onClick={() => { exportCsv(); feedback.closeDialog(); }}>
          Download Clip CSV &amp; Close
        </button>
      </div>
    </dialog>
    <div className="ss-toast" data-eu-id="eu_L1_ss_toast" data-state={feedback.toast ? 'open' : 'closed'}
      role="status" aria-live="polite">{feedback.toast?.message}</div>
  </div>;
}

export default ScreenStudioEditor;
