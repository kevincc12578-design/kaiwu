import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { buildScreenStudioThemeCss } from './screen-studio-theme.js';

export const SCREEN_STUDIO_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;

@layer reset {
  html, body { margin: 0; min-height: 100%; }
  .ss-workspace, .ss-workspace *, .ss-workspace *::before, .ss-workspace *::after { box-sizing: border-box; }
  .ss-workspace :where(h1, h2, h3, p, ul, dl, dd, figure) { margin: 0; }
  .ss-workspace :where(button, select, input) { font: inherit; color: inherit; }
  .ss-workspace :where(button, select) { cursor: pointer; }
  .ss-workspace :where(ul) { padding: 0; list-style: none; }
}
${buildScreenStudioThemeCss()}

@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}
  .ss-workspace {
    --kw-bg: var(--ss-inset);
    --kw-surface: var(--ss-surface);
    --kw-surface-elevated: var(--ss-raised);
    --kw-border: var(--ss-line);
    --kw-ink: var(--ss-ink);
    --kw-ink-muted: var(--ss-muted);
    --kw-accent: var(--ss-primary);
    --kw-accent-ink: var(--ss-on-primary);
    --kw-font-sans: var(--ss-font-sans);
    --kw-font-mono: var(--ss-font-mono);
    --kw-dock-active-ink: var(--ss-accent);
    --kw-dock-active-border: var(--ss-accent);
    --kw-dock-active-bg: var(--ss-raised);
    --kw-dock-hover-bg: var(--ss-raised);
    --kw-dock-focus-ring: var(--ss-accent);
    --kw-dock-dur: var(--ss-duration);
    --kw-dock-segment-bg: var(--ss-surface);
    --kw-shadow-sm: none;
    --kw-radius-sm: 6px;
    --kw-radius-md: 8px;
    --kw-radius-lg: var(--ss-radius);
    display: grid;
    grid-template-columns: var(--ss-rail) minmax(0, 1fr);
    align-items: start;
    gap: var(--ss-gap);
    width: 100%;
    min-width: 0;
    min-height: 100vh;
    padding: clamp(12px, 1.5vw, 24px);
    background-color: var(--ss-bg);
    color: var(--ss-ink);
    font: 500 14px/1.45 var(--ss-font-sans);
    overflow-wrap: anywhere;
  }
  .ss-workspace [hidden] { display: none; }
  .ss-skip { position: absolute; top: 0; left: 8px; z-index: 5; transform: translateY(-150%); padding: 8px 12px; background: var(--ss-surface); color: var(--ss-ink); }
  .ss-skip:focus { transform: none; }
  .ss-workspace .ss-rail {
    --kw-dock-w-collapsed: var(--ss-rail);
    --kw-dock-bg: var(--ss-surface);
    --kw-dock-low-gpu-bg: var(--ss-surface);
    --kw-dock-radius: var(--ss-radius);
    --kw-dock-shadow: none;
    --kw-dock-backplate-bg: var(--ss-raised);
    --kw-dock-tip-bg: var(--ss-ink);
    --kw-dock-tip-ink: var(--ss-surface);
    position: sticky; top: 16px; z-index: 3; gap: 14px; align-items: stretch;
    width: var(--ss-rail); padding: 7px; backdrop-filter: none; min-width: 0;
  }
  .ss-brand { display: grid; place-items: center; margin: 2px auto; width: 34px; height: 34px; border-radius: 10px; color: var(--ss-on-primary); background: var(--ss-primary); }
  .ss-brand svg { width: 24px; height: 24px; fill: currentColor; stroke-width: 1; }
  .ss-rail .kw-rg-dock-route { min-width: 0; min-height: 42px; }
  .ss-stage { display: grid; min-width: 0; align-items: stretch; align-content: start; gap: var(--ss-gap); }
  .ss-stage > *, .ss-panel, .ss-card-head > *, .ss-stage > * > article { min-width: 0; }
  .ss-topbar {
    grid-area: head;
    display: flex; align-items: center; gap: clamp(8px, 1vw, 16px); justify-content: space-between;
    padding: 7px 14px; min-height: 60px; border: 1px solid var(--ss-line); border-radius: var(--ss-radius);
    background-color: var(--ss-surface);
  }
  .ss-heading { min-width: 0; flex: 1 1 auto; }
  .ss-heading h1 { font-size: clamp(17px, 1.5vw, 23px); font-weight: 720; line-height: 1.2; letter-spacing: -.035em; }
  .ss-heading p, .ss-meta { color: var(--ss-muted); font-size: 12px; }
  .ss-topbar .kw-rg-dock-segments { flex: 0 1 auto; min-width: 0; font-size: 12px; background-color: var(--ss-inset); }
  .ss-topbar .kw-rg-dock-segment { min-height: 29px; }
  .ss-appearance, .ss-inline, .ss-choices, .ss-swatches { display: inline-flex; align-items: center; justify-content: flex-start; flex-wrap: wrap; gap: 5px; min-width: 0; }
  .ss-appearance { gap: 8px; }
  .ss-stage :where(button:not(.kw-rg-dock-segment), select), .ss-dialog :where(button, select) {
    border: 1px solid var(--ss-line); border-radius: 7px; min-height: 31px; max-width: 100%; padding: 5px 10px;
    color: var(--ss-ink); background-color: var(--ss-inset); font-size: 12px; font-weight: 600;
  }
  .ss-stage :where(button, select):hover, .ss-dialog button:hover { border-color: var(--ss-accent); }
  .ss-workspace .ss-primary { background-color: var(--ss-primary); color: var(--ss-on-primary); padding-inline: 13px; min-height: 34px; }
  .ss-choices { gap: 3px; }
  .ss-choices button { text-transform: capitalize; }
  .ss-choices button[aria-pressed=true] { color: var(--ss-accent); border-color: var(--ss-accent); background: var(--ss-surface); }
  .ss-swatches { gap: 0; }
  .ss-swatches button { display: grid; place-items: center; border: 1px solid transparent; border-radius: 50%; width: 24px; height: 24px; min-height: 24px; padding: 3px; background: transparent; }
  .ss-swatches button[aria-pressed=true] { border-color: var(--ss-ink); }
  .ss-swatches i { display: block; border-radius: 50%; width: 13px; height: 13px; }
  .ss-icon-button { display: grid; place-items: center; width: 32px; padding: 3px; }
  .ss-icon-button svg { width: 17px; height: 17px; }
  .ss-panel, .ss-dialog {
    border: 1px solid var(--ss-line); border-radius: var(--ss-radius); padding: clamp(14px, 1.5vw, 24px); background-color: var(--ss-surface);
  }
  .ss-card-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; margin-block-end: 16px; }
  .ss-workspace h2 { color: var(--ss-ink); font-size: clamp(17px, 1.6vw, 23px); line-height: 1.18; letter-spacing: -.045em; font-weight: 690; }
  .ss-workspace h3 { font-size: 14px; letter-spacing: -.015em; }
  .ss-eyebrow { margin-block-end: 4px; color: var(--ss-muted); font: 600 11px/1.4 var(--ss-font-mono); text-transform: uppercase; letter-spacing: .08em; }
  .ss-workspace [data-glyph-value] { --kw-shadow-sm: none; }
  .ss-workspace [data-glyph-value] > header > span:last-child { display: none; }
  .ss-dialog { width: min(410px, calc(100% - 28px)); max-height: 85vh; color: var(--ss-ink); font: inherit; }
  .ss-dialog::backdrop { background: rgb(8 12 21 / .65); }
  .ss-dialog input, .ss-form input, .ss-form select {
    display: block; width: 100%; margin-top: 5px; padding: 9px 10px; border: 1px solid var(--ss-line);
    border-radius: 8px; color: var(--ss-ink); background: var(--ss-inset);
  }
  .ss-form { display: grid; gap: 14px; }
  .ss-form label { color: var(--ss-muted); font-size: 13px; font-weight: 600; }
  .ss-toast { position: fixed; z-index: 4; inset: auto 16px 16px auto; max-width: calc(100% - 32px); border-radius: 9px; color: var(--ss-ink); background-color: var(--ss-surface); }
  .ss-toast[data-state=open] { padding: 9px 14px; border: 1px solid var(--ss-line); box-shadow: 0 6px 24px #0002; }

  @media (max-width: 1150px) {
    .ss-topbar { flex-wrap: wrap; justify-content: flex-start; }
    .ss-heading { flex: 1 1 210px; }
  }
  @media (max-width: 740px) {
    .ss-workspace { grid-template-columns: 44px minmax(0, 1fr); gap: 7px; padding: 8px; }
    .ss-workspace .ss-rail { --kw-dock-w-collapsed: 44px; top: 8px; display: flex; flex-direction: column; flex-wrap: nowrap; width: 44px; padding: 3px; }
    .ss-rail .kw-rg-dock-nav, .ss-rail .kw-rg-dock-group { display: grid; grid-template-columns: minmax(0,1fr); width: 100%; overflow: visible; }
    .ss-rail .kw-rg-dock-route { width: 100%; }
    .ss-stage { gap: 10px; }
    .ss-topbar { padding: 11px; gap: 7px; }
    .ss-heading { flex-basis: 100%; }
    .ss-appearance { flex-wrap: wrap; gap: 4px; }
    .ss-choices button { padding-inline: 6px; }
    .ss-topbar .kw-rg-dock-segments { width: 100%; }
    .ss-panel { padding: 13px; }
    .ss-card-head { margin-block-end: 10px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .ss-workspace *, .ss-workspace *::before, .ss-workspace *::after { animation-duration: 0s; transition-duration: 0s; }
  }
  .ss-workspace[data-reduced-motion=true] *, .ss-workspace[data-reduced-motion=true] *::before, .ss-workspace[data-reduced-motion=true] *::after { animation-duration: 0s; transition-duration: 0s; }
  .ss-workspace[data-low-gpu=true] { background-image: none; }

  .ss-workspace { background-image: radial-gradient(ellipse at 22% 1%, color-mix(in srgb, var(--ss-accent) 8%, transparent), transparent 51%); }
  .ss-stage {
    grid-template-columns: minmax(0, 2.15fr) minmax(240px, .92fr);
    grid-template-areas: "head head" "preview inspector" "timeline timeline";
  }
  .ss-stage[data-layout=timeline] { grid-template-columns: minmax(0, 1.85fr) minmax(240px, 1fr); grid-template-areas: "head head" "timeline timeline" "preview inspector"; }
  .ss-stage[data-layout=compact] { grid-template-columns: minmax(230px, .85fr) minmax(0, 2fr); grid-template-areas: "head head" "inspector preview" "timeline timeline"; }
  .ss-preview { grid-area: preview; }
  .ss-inspector { grid-area: inspector; display: flex; flex-direction: column; align-items: stretch; }
  .ss-timeline { grid-area: timeline; }
  .ss-play { display: inline-flex; align-items: center; gap: 7px; }
  .ss-play svg { width: 14px; height: 14px; }
  .ss-canvas {
    position: relative; display: grid; place-items: center; padding: clamp(16px,3.4vw,55px);
    min-height: clamp(210px,23vw,340px); border: 1px solid #574573; border-radius: 12px; background-color: #493564;
    background-image: radial-gradient(ellipse at 80% 17%, #9473bb 0%, transparent 51%),
      radial-gradient(ellipse at 7% 82%, #3f7394, transparent 54%), linear-gradient(118deg,#1e1c3b,#744795 70%,#27283e);
  }
  .ss-film-window { width: min(100%, 664px); min-width: 0; border: 1px solid #ffffff66; border-radius: 9px; background: var(--ss-surface); box-shadow: 0 16px 40px #17102452; }
  .ss-window-bar { display: flex; gap: 4px; align-items: center; padding: 9px; border-radius: 9px 9px 0 0; background: var(--ss-raised); }
  .ss-window-bar i { width: 7px; height: 7px; border-radius: 50%; background: #ef929e; }
  .ss-window-bar i:nth-child(2) { background: #e8bd7b; }
  .ss-window-bar i:nth-child(3) { background: #65c8b1; }
  .ss-window-bar span { margin-left: 5px; color: var(--ss-muted); font: 11px var(--ss-font-mono); }
  .ss-viewport { overflow: clip; border-radius: 0 0 8px 8px; }
  .ss-camera { position: relative; padding: clamp(12px,2vw,28px) 6%; background: var(--ss-inset);
    transition: transform 500ms var(--ss-ease), transform-origin 500ms var(--ss-ease); }
  .ss-kpis { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: clamp(4px,1vw,14px); }
  .ss-kpis .ss-hotspot { text-align: left; min-width: 0; padding: clamp(6px,1.05vw,16px); border-radius: 8px; background: var(--ss-surface); }
  .ss-hotspot[aria-pressed=true] { border-color: var(--ss-accent); }
  .ss-hotspot span, .ss-hotspot strong { display: block; }
  .ss-hotspot span { color: var(--ss-muted); font-size: clamp(10px,.9vw,13px); }
  .ss-hotspot strong { margin: 3px 0; color: var(--ss-ink); font-size: clamp(14px,1.8vw,29px); line-height: 1.15; letter-spacing: -.05em; }
  .ss-hotspot svg { display: block; width: 100%; max-height: 39px; }
  .ss-hotspot polyline { fill: none; stroke-width: 3; stroke: var(--ss-accent); stroke-linecap: round; stroke-linejoin: round; }
  .ss-hotspot:nth-child(2) polyline { stroke: var(--ss-secondary); }
  .ss-hotspot:nth-child(3) polyline { stroke: var(--ss-positive); }
  .ss-cursor { position: absolute; pointer-events: none; filter: drop-shadow(0 2px 2px #0005); transition: left 400ms var(--ss-ease), top 400ms var(--ss-ease); }
  .ss-canvas .ss-pip { position: absolute; bottom: 8px; display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px 3px 4px;
    color: #faf7ff; background: #2c213b; border-color: #ad99c9; font-size: 11px; border-radius: 22px; }
  .ss-pip[data-corner=right] { right: 9px; }
  .ss-pip[data-corner=left] { left: 9px; }
  .ss-pip svg { width: 28px; height: 28px; }
  .ss-preview-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 12px; color: var(--ss-muted); font: 12px var(--ss-font-mono); }
  .ss-module, .ss-audio { border-top: 1px solid var(--ss-line); margin-top: 15px; padding-top: 13px; }
  .ss-module p { margin: 5px 0; color: var(--ss-muted); }
  .ss-inspector .ss-choices { margin-top: 6px; }
  .ss-time { margin-top: auto; padding-top: 14px; }
  .ss-tracks { position: relative; display: grid; gap: 7px; --track-label-width: 112px; }
  .ss-track, .ss-ticks { display: grid; grid-template-columns: var(--track-label-width) minmax(0,1fr); align-items: center; gap: 9px; }
  .ss-ticks { color: var(--ss-muted); font: 11px var(--ss-font-mono); }
  .ss-ticks div { display: flex; justify-content: space-between; padding-inline: 3px; }
  .ss-track strong { font-size: 12px; }
  .ss-video-strip, .ss-key-track, .ss-wave { min-width: 0; height: 32px; border-radius: 5px; border: 1px solid var(--ss-line); }
  .ss-video-strip { display: flex; align-items: center; padding: 0 9px;
    background-color: var(--ss-raised); background-image: repeating-linear-gradient(105deg,transparent 0 15px,color-mix(in srgb,var(--ss-accent) 13%,transparent) 15px 29px); }
  .ss-video-strip span { padding: 1px 7px; border-radius: 3px; background: var(--ss-raised); color: var(--ss-ink); font: 11px var(--ss-font-mono); }
  .ss-key-track { position: relative; background: var(--ss-inset); }
  .ss-key-track button { position: absolute; top: 2px; transform: translateX(-50%); border-radius: 5px; min-height: 25px; padding: 2px 6px; white-space: nowrap; background: var(--ss-raised); color: var(--ss-ink); font: 11px var(--ss-font-mono); }
  .ss-key-track b { color: var(--ss-warning); }
  .ss-key-track button[aria-pressed=true] { border-color: var(--ss-accent); }
  .ss-wave { display: flex; align-items: center; justify-content: space-around; gap: 2px; padding: 2px 5px; background: var(--ss-inset); }
  .ss-wave-bar { display: block; width: 1.2%; min-width: 1px; border-radius: 2px; background: var(--ss-positive); transition: height var(--ss-duration) var(--ss-ease); }
  .ss-playhead-lane { position: absolute; inset: 11px 1px 0 calc(var(--track-label-width) + 9px); pointer-events: none; }
  .ss-playhead-lane i { position: absolute; width: 1px; top: 0; bottom: 0; background: var(--ss-accent); }
  .ss-playhead-lane i::before { content: ""; position: absolute; top: 0; left: -3px; border: 4px solid transparent; border-top-color: var(--ss-accent); }
  .ss-specs { display: grid; gap: 8px; margin: 10px 0 20px; }
  .ss-specs div { display: flex; justify-content: space-between; gap: 10px; padding-bottom: 7px; border-bottom: 1px solid var(--ss-line); }
  .ss-specs dt { color: var(--ss-muted); }
  .ss-stage[data-layout=compact] .ss-canvas { min-height: 180px; }
  .ss-workspace[data-low-gpu=true] .ss-film-window { box-shadow: none; }
  @media (max-width: 960px) {
    .ss-stage, .ss-stage[data-layout=timeline], .ss-stage[data-layout=compact] { grid-template-columns: minmax(0,1fr); }
    .ss-stage { grid-template-areas: "head" "preview" "inspector" "timeline"; }
    .ss-stage[data-layout=timeline] { grid-template-areas: "head" "timeline" "preview" "inspector"; }
    .ss-stage[data-layout=compact] { grid-template-areas: "head" "inspector" "preview" "timeline"; }
    .ss-time { max-width: 260px; }
  }
  @media (max-width: 520px) {
    .ss-canvas { min-height: 185px; padding: 8px; }
    .ss-camera { padding: 12px 4px; }
    .ss-kpis .ss-hotspot { padding: 4px; }
    .ss-track, .ss-ticks { grid-template-columns: minmax(0,1fr); gap: 3px; }
    .ss-ticks > span, .ss-playhead-lane { display: none; }
    .ss-tracks { gap: 9px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .ss-camera, .ss-cursor, .ss-wave-bar { transition: none; }
  }
  .ss-workspace[data-reduced-motion=true] :is(.ss-camera,.ss-cursor,.ss-wave-bar) { transition: none; }
}
@layer locked-eu-guard {
  .ss-workspace [data-kaiwu-active=true] { outline: 2px solid var(--ss-accent); outline-offset: -2px; }
  .ss-workspace :is(button, input, select, a):focus-visible { outline: 2px solid var(--ss-accent); outline-offset: 2px; }
}
`;
