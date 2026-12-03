import { buildScreenStudioThemeCss } from './screen-studio-theme.js';

export const SCREEN_STUDIO_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;

@layer reset {
  body:has(.ss-workspace) { margin: 0; }
  .ss-workspace, .ss-workspace *, .ss-workspace *::before, .ss-workspace *::after { box-sizing: border-box; }
  .ss-workspace :where(h1, h2, p) { margin: 0; }
  .ss-workspace button { cursor: pointer; }
  .ss-workspace [hidden] { display: none; }
}

${buildScreenStudioThemeCss()}

@layer base-layout {
  .ss-workspace {
    --ss-action-fill: color-mix(in srgb, var(--ss-primary) 94%, black);
    --ss-wave-color: var(--ss-positive);
    --ss-wallpaper-gradient: linear-gradient(135deg, #3b1d68 0%, #6d28d9 45%, #1e1b4b 100%);
    --ss-window-height: 360px;
    --kw-ink: var(--ss-ink);
    --kw-ink-muted: var(--ss-muted);
    --kw-font-mono: var(--ss-font-mono);
    --kw-font-sans: var(--ss-font-sans);
    --kw-dock-dur: var(--ss-duration);
    display: grid;
    grid-template-columns: var(--ss-rail) minmax(0, 1fr);
    width: 100%;
    min-width: 0;
    height: 100vh;
    background: radial-gradient(ellipse 800px 420px at 55% 0%, color-mix(in srgb, var(--ss-primary) 20%, transparent), transparent 70%), var(--ss-bg);
    color: var(--ss-ink);
    font: 400 13px/1.45 var(--ss-font-sans);
    text-align: left;
  }
  .ss-workspace[data-palette="violet-cinema"][data-theme="dark"] { --ss-wave-color: #14b8a6; }
  .ss-workspace[data-palette="teal-broadcast"] {
    --ss-wallpaper-gradient: linear-gradient(135deg, #18384b, #0f766e 45%, #162e45);
  }
  .ss-workspace[data-palette="studio-daylight"] {
    --ss-wallpaper-gradient: linear-gradient(135deg, #483768, #bf6840 45%, #432348);
  }
  .ss-workspace[data-layout="timeline"] { --ss-window-height: 300px; }
  .ss-workspace[data-layout="compact"] { --ss-window-height: 310px; --ss-gap: 10px; }

  .ss-workspace :where(button, a):focus-visible {
    outline: 2px solid var(--ss-positive);
    outline-offset: 2px;
  }
  .ss-workspace #ss-export-trigger:focus-visible { outline-color: var(--ss-warning); }
  .ss-workspace .ss-key-track button:focus-visible { outline-color: var(--ss-secondary); }
  .ss-skip {
    position: fixed; top: -60px; left: 16px; z-index: 10;
    padding: 8px 14px; border-radius: 8px;
    background: var(--ss-action-fill); color: var(--ss-on-primary);
    font: 700 12px/1.45 var(--ss-font-mono); text-decoration: none;
  }
  .ss-skip:focus { top: 12px; }

  .ss-workspace .ss-rail {
    --kw-dock-w-collapsed: var(--ss-rail);
    --kw-dock-active-border: var(--ss-action-fill);
    --kw-dock-active-bg: var(--ss-action-fill);
    --kw-dock-active-ink: var(--ss-on-primary);
    --kw-dock-hover-bg: var(--ss-raised);
    display: flex; flex-direction: column; align-items: center; justify-content: space-between;
    width: 100%; height: 100%; padding: 16px 10px; gap: 0;
    border: 0; border-inline-end: 1px solid var(--ss-line); border-radius: 0;
    background: color-mix(in srgb, var(--ss-bg) 82%, var(--ss-surface));
    box-shadow: none; backdrop-filter: none; -webkit-backdrop-filter: none;
  }
  .ss-rail .kw-rg-dock-nav { display: flex; justify-content: center; width: 100%; }
  .ss-rail .kw-rg-dock-group { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 8px 0; }
  .ss-rail .kw-rg-dock-footer { margin: 0; }
  .ss-rail .kw-rg-dock-route {
    width: 44px; height: 44px; padding: 0; border-radius: 12px; border-color: var(--ss-line);
    background: var(--ss-surface); color: var(--ss-muted); font: 700 11px Arial, sans-serif;
    transition: border-color var(--ss-duration) ease;
  }
  .ss-rail .kw-rg-dock-route:hover { background: var(--ss-raised); }
  .ss-rail .kw-rg-dock-route[aria-current="page"] {
    border-color: var(--ss-action-fill); background: var(--ss-action-fill); color: var(--ss-on-primary);
  }
  .ss-rail .kw-rg-dock-icon { flex-basis: auto; width: auto; height: auto; }
  .ss-rail .kw-rg-dock-backplate { inset: 0; background: color-mix(in srgb, var(--ss-primary) 16%, transparent); }
  .ss-rail .kw-rg-dock-tip { display: none; }
  .ss-brand {
    width: 44px; height: 44px; border-radius: 13px;
    display: grid; place-items: center; color: var(--ss-on-primary);
    background-color: var(--ss-action-fill);
    background-image: linear-gradient(135deg, var(--ss-action-fill), color-mix(in srgb, var(--ss-action-fill) 60%, #585bd9));
    font: 800 13px/1.45 var(--ss-font-sans);
  }
  .ss-fps { font: 400 10.5px/1.45 var(--ss-font-mono); color: var(--ss-wave-color); }

  .ss-stage { min-width: 0; overflow: auto; padding: 16px 22px 28px; }
  .ss-stage-inner { max-width: 1240px; margin-inline: auto; display: flex; flex-direction: column; gap: var(--ss-gap); }
  .ss-workspace[data-layout="timeline"] .ss-capture { order: 1; }
  .ss-workspace[data-layout="compact"] .ss-stage-inner { max-width: 1100px; }
  .ss-topbar, .ss-capture, .ss-timeline, .ss-dialog {
    border: 1px solid var(--ss-line); border-radius: var(--ss-radius); background: var(--ss-surface);
  }
  .ss-topbar {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
    gap: var(--ss-gap); padding: 11px 16px;
  }
  .ss-heading h1 { font-size: clamp(20px, 2vw, 28px); line-height: 1.1; }
  .ss-heading p { font: 400 12px/1.45 var(--ss-font-mono); color: var(--ss-muted); }
  .ss-workspace .ss-mode-switch {
    display: flex; flex-wrap: wrap; gap: 6px; padding: 0; border: 0; background: none;
  }
  .ss-mode-switch .kw-rg-dock-segment-indicator { display: none; }
  .ss-mode-switch .kw-rg-dock-segment, .ss-button, .ss-audio-button, .ss-filter {
    min-height: 0; border: 1px solid var(--ss-line); border-radius: 9px;
    background: var(--ss-inset); color: var(--ss-muted);
    transition: border-color var(--ss-duration) ease;
  }
  .ss-mode-switch .kw-rg-dock-segment {
    padding: 6px 11px; background: color-mix(in srgb, var(--ss-surface) 96%, var(--ss-ink));
    font: 600 12px Arial, sans-serif;
  }
  .ss-top-actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .ss-button { padding: 7px 13px; background: var(--ss-surface); color: var(--ss-ink); font: 600 12.5px Arial, sans-serif; }
  .ss-primary, .ss-mode-switch .kw-rg-dock-segment[aria-selected="true"], .ss-filter[aria-pressed="true"] {
    border-color: var(--ss-action-fill); background: var(--ss-action-fill); color: var(--ss-on-primary);
  }
  .ss-accent, .ss-audio-button[aria-pressed="true"] {
    border-color: var(--ss-wave-color); color: var(--ss-positive);
    background: color-mix(in srgb, var(--ss-wave-color) 15%, var(--ss-surface));
  }
  .ss-top-actions .ss-accent { min-width: 151px; }

  .ss-capture { display: flex; flex-direction: column; padding: 14px; gap: 12px; }
  .ss-preview { min-width: 0; }
  .ss-wallpaper {
    position: relative; display: grid; place-items: center;
    height: var(--ss-window-height); border-radius: 12px; padding: 22px;
    background: var(--ss-wallpaper-gradient); overflow: hidden; overflow: clip;
  }
  .ss-camera {
    width: 92%; height: 100%; min-width: 0; min-height: 0;
    display: flex; flex-direction: column; border-radius: 12px;
    background: color-mix(in srgb, var(--ss-inset) 95%, var(--ss-bg));
    border: 1px solid color-mix(in srgb, var(--ss-ink) 18%, transparent);
    box-shadow: 0 24px 60px #0008; overflow: clip;
    transition: transform var(--ss-duration) var(--ss-ease), transform-origin var(--ss-duration) ease;
  }
  .ss-window-bar {
    display: flex; align-items: center; flex-shrink: 0; gap: 7px;
    padding: 9px 14px; border-bottom: 1px solid var(--ss-line);
    background: color-mix(in srgb, var(--ss-inset) 97%, var(--ss-ink));
    font: 400 11px/1.45 var(--ss-font-mono);
  }
  .ss-window-bar i { width: 10px; height: 10px; border-radius: 50%; flex: none; background: #ef4444; }
  .ss-window-bar i:nth-child(2) { background: #f59e0b; }
  .ss-window-bar i:nth-child(3) { background: #10b981; }
  .ss-window-title { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; text-align: center; color: var(--ss-muted); }
  .ss-zoom-badge {
    padding: 2px 8px; border-radius: 6px; color: var(--ss-accent);
    background: color-mix(in srgb, var(--ss-primary) 25%, var(--ss-inset));
  }
  .ss-kpis {
    display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px;
    align-items: center; min-height: 0; flex: 1; position: relative; padding: 24px;
  }
  .ss-hotspot {
    display: flex; flex-direction: column; gap: 6px; padding: 22px 16px; text-align: left;
    border: 1px solid var(--ss-line); border-radius: 12px;
    background: color-mix(in srgb, var(--ss-inset) 96%, var(--ss-ink)); color: var(--ss-ink);
    transition: border-color var(--ss-duration) ease;
  }
  .ss-hotspot:is(:hover, [aria-pressed="true"]) {
    border-color: var(--ss-primary); background: color-mix(in srgb, var(--ss-primary) 16%, var(--ss-inset));
  }
  .ss-hotspot span { font: 400 10.5px/1.25 var(--ss-font-mono); color: var(--ss-muted); }
  .ss-hotspot strong { font: 700 22px/1.2 Arial, sans-serif; }
  .ss-cursor {
    width: 18px; height: 18px; position: absolute; border: 2px solid white; border-radius: 50%;
    left: 50%; top: 52%;
    background: var(--ss-wave-color); box-shadow: 0 0 18px var(--ss-wave-color);
    transform: translate(-50%, -50%); pointer-events: none;
    transition: left var(--ss-duration) var(--ss-ease), top var(--ss-duration) var(--ss-ease);
  }
  .ss-pip {
    position: absolute; right: 18px; bottom: 18px; display: inline-flex; align-items: center; gap: 8px;
    padding: 8px 12px; border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--ss-ink) 35%, var(--ss-bg));
    background: var(--ss-bg); color: var(--ss-ink); font: 600 11.5px Arial, sans-serif;
  }
  .ss-pip[data-corner="left"] { right: auto; left: 18px; }
  .ss-pip i { width: 10px; height: 10px; border-radius: 50%; background: var(--ss-wave-color); }
  .ss-workspace[data-low-gpu="true"] :is(.ss-camera, .ss-cursor) { box-shadow: none; }

  .ss-inspector-strip, .ss-audio, .ss-camera-tools, .ss-timeline-head, .ss-track-filters {
    display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
  }
  .ss-inspector-strip, .ss-timeline-head { justify-content: space-between; gap: 12px; }
  .ss-audio, .ss-camera-tools { gap: 6px; }
  .ss-inspector-label { margin-right: 4px; color: var(--ss-muted); text-transform: uppercase; font: 400 10.5px/1.45 var(--ss-font-mono); }
  .ss-audio-button { border-radius: 8px; padding: 5px 10px; font: 400 12px Arial, sans-serif; }
  .ss-time { padding-right: 4px; color: var(--ss-muted); white-space: nowrap; }
  .ss-time [data-glyph-value], .ss-time [data-glyph-value] > div {
    width: auto !important; min-height: 0 !important; padding: 0 !important;
    border: 0 !important; background: none !important; box-shadow: none !important;
  }
  .ss-time [data-glyph-value] > header { display: none !important; }
  .ss-time .kw-egr-readout {
    color: var(--ss-muted) !important; font: 400 10.5px/1.45 var(--ss-font-mono) !important;
    letter-spacing: normal !important;
  }

  .ss-timeline { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; }
  .ss-track-filters h2 { font-size: 13px; }
  .ss-filter { border-radius: 7px; padding: 4px 10px; font: 400 11.5px Arial, sans-serif; }
  .ss-tracks { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .ss-track {
    display: grid; grid-template-columns: 130px minmax(0, 1fr); align-items: center; gap: 10px;
    font: 400 11px/1.45 var(--ss-font-mono); color: var(--ss-muted);
  }
  .ss-lane {
    min-height: 38px; display: flex; align-items: center; gap: 10px;
    border: 1px solid var(--ss-line); border-radius: 9px; padding: 4px 8px;
    background: color-mix(in srgb, var(--ss-inset) 48%, var(--ss-bg));
  }
  .ss-clip {
    width: 100%; padding: 5px 10px; border: 1px solid color-mix(in srgb, var(--ss-primary) 50%, transparent);
    border-radius: 6px; background: color-mix(in srgb, var(--ss-primary) 25%, var(--ss-inset)); color: var(--ss-ink);
  }
  .ss-key-track { flex-wrap: wrap; }
  .ss-key-track button {
    padding: 5px 10px; border-radius: 6px; border: 1px solid var(--ss-primary);
    background: color-mix(in srgb, var(--ss-primary) 20%, var(--ss-inset)); color: var(--ss-accent);
    font: 400 11px var(--ss-font-mono); white-space: nowrap;
  }
  .ss-key-track button[aria-pressed="true"] { background: var(--ss-action-fill); color: var(--ss-on-primary); }
  .ss-wave { width: 100%; height: 26px; display: flex; align-items: center; gap: 3px; }
  .ss-wave i { flex: 1; min-width: 0; border-radius: 2px; background: var(--ss-wave-color); opacity: 0.85; transition: height var(--ss-duration) ease; }

  .ss-dialog { width: min(460px, 92vw); padding: 20px; color: var(--ss-ink); }
  .ss-dialog::backdrop { background: rgba(0, 0, 0, 0.72); }
  .ss-dialog-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
  .ss-dialog-head h2 { font-size: 16px; }
  .ss-dialog p { margin-block: 6px; color: var(--ss-muted); }
  .ss-dialog p strong { color: var(--ss-ink); font-family: var(--ss-font-mono); }
  .ss-dialog-actions { display: flex; justify-content: flex-end; margin-top: 14px; }
  .ss-toast { position: fixed; right: 16px; bottom: 16px; z-index: 5; pointer-events: none; }
  .ss-toast:not(:empty) { padding: 8px 12px; border-radius: 9px; border: 1px solid var(--ss-line); background: var(--ss-surface); }

  @media (min-width: 611px) and (max-width: 960px) {
    .ss-camera[data-focus="center"] .ss-cursor { margin-left: 7%; }
  }
  @media (max-width: 820px) {
    .ss-workspace { grid-template-columns: minmax(0, 1fr); height: auto; min-height: 100vh; align-content: start; }
    .ss-workspace .ss-rail {
      flex-direction: row; flex-wrap: nowrap; padding: 10px 14px; gap: 8px;
      border-inline-end: 0; border-bottom: 1px solid var(--ss-line); z-index: 2;
    }
    .ss-rail .kw-rg-dock-nav { width: auto; flex: 1 1 auto; }
    .ss-rail .kw-rg-dock-group { flex-direction: row; gap: 8px; padding: 0; }
    .ss-stage { overflow: visible; }
  }
  @media (max-width: 610px) {
    .ss-stage { padding-inline: 12px; }
    .ss-wallpaper { height: auto; min-height: var(--ss-window-height); padding: 12px 12px 46px; }
    .ss-camera { width: 100%; height: auto; }
    .ss-window-bar { padding-inline: 9px; }
    .ss-kpis { grid-template-columns: minmax(0, 1fr); gap: 8px; padding: 12px; }
    .ss-hotspot { gap: 3px; padding: 11px 13px; }
    .ss-hotspot strong { font-size: 18px; }
    .ss-pip { bottom: 10px; }
    .ss-track { grid-template-columns: minmax(0, 1fr); gap: 4px; }
    .ss-key-track { gap: 5px; }
    .ss-key-track button { padding-inline: 6px; }
  }

  .ss-workspace[data-reduced-motion="true"] *, .ss-workspace[data-reduced-motion="true"] *::before,
  .ss-workspace[data-reduced-motion="true"] *::after { animation: none !important; transition: none !important; }
  @media (prefers-reduced-motion: reduce) {
    .ss-workspace *, .ss-workspace *::before, .ss-workspace *::after { animation: none !important; transition: none !important; }
  }
}
`;
