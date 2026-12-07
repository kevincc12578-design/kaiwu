import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { FLUXBEAM_THEME_CSS } from './fluxbeam-theme.js';

export const FLUXBEAM_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset { body:has(.fb-surface) { margin: 0; } }
${FLUXBEAM_THEME_CSS}
@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}
  .fb-surface, .fb-surface *, .fb-surface *::before, .fb-surface *::after { box-sizing: border-box; }
  .fb-surface {
    --kw-bg: var(--fb-bg); --kw-surface: var(--fb-panel); --kw-surface-elevated: var(--fb-raised);
    --kw-ink: var(--fb-ink); --kw-ink-muted: var(--fb-muted); --kw-border: var(--fb-line);
    --kw-accent: var(--fb-accent); --kw-accent-ink: var(--fb-accent-ink);
    --kw-font-sans: var(--fb-font-body); --kw-font-mono: var(--fb-font-mono);
    --kw-dock-active-ink: var(--fb-ink); --kw-dock-ink-muted: var(--fb-muted);
    display: flow-root; position: relative; isolation: isolate; width: 100%; min-width: 0; min-height: 100vh;
    background: var(--fb-bg); color: var(--fb-ink); font: 400 var(--fb-body-size)/1.45 var(--fb-font-body);
    text-align: left; overflow-wrap: anywhere; -webkit-font-smoothing: antialiased;
  }
  .fb-surface :where(h1,h2,h3,p,figure,ul,ol,dl,dd) { margin: 0; }
  .fb-surface :where(button,input,select,textarea) { font: inherit; color: inherit; }
  .fb-surface button { cursor: pointer; }
  .fb-surface :where(button,a,input,select,textarea,[tabindex]):focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  .fb-skip { position: absolute; z-index: 5; inset: 4px auto auto 8px; transform: translateY(-160%); padding: 6px 10px;
    background: var(--fb-ink); color: var(--fb-bg); }
  .fb-skip:focus { transform: none; }
  .fb-appearance, .fb-swatches, .fb-layouts { display: flex; align-items: center; flex-wrap: wrap; }
  .fb-appearance { gap: 6px; }
  .fb-appearance button { background-color: var(--fb-panel); color: var(--fb-ink); border: 1px solid var(--fb-line); padding: 0;
    border-radius: 4px; font: 600 11px/1.2 var(--fb-font-mono); }
  .fb-swatches button, .fb-theme { display: grid; place-items: center; width: 25px; height: 27px; }
  .fb-swatches { gap: 2px; }
  .fb-swatches i { width: 10px; height: 10px; border-radius: 50%; border: 1px solid var(--fb-line); }
  .fb-swatches button[aria-pressed=true] { outline: 1px solid var(--fb-ink); outline-offset: -3px; }
  .fb-theme svg { width: 15px; height: 15px; }
  .fb-layouts { gap: 1px; }
  .fb-layouts button { padding: 6px; }
  .fb-layouts [aria-pressed=true] { color: var(--fb-bg); background: var(--fb-ink); }
  .fb-stage > * { min-width: 0; }
  .fb-reel { position: relative; display: inline-block; flex: none; --kw-bg: transparent; --kw-surface: transparent;
    --kw-border: transparent; --kw-shadow-sm: none; --kw-radius-lg: 0; --kw-radius-md: 0; }
  .fb-reel > section { position: absolute; inset: 0; pointer-events: none; }
  .fb-reel > section > header { visibility: hidden; position: absolute; }
  .fb-reel > section > div { visibility: hidden; }
  .fb-reel .kw-egr-readout { position: absolute; top: 50%; left: 50%; transform: translate(-50%,-50%); visibility: visible; }
  .fb-dialog { max-height: 85vh; width: min(420px,calc(100% - 28px)); overflow: auto; color: var(--fb-ink);
    background: var(--fb-panel); border: 1px solid var(--fb-line); padding: 24px; border-radius: 10px; }
  .fb-dialog::backdrop { background: rgb(10 12 10 / .7); }
  .fb-dialog-head { display: flex; justify-content: space-between; align-items: start; gap: 12px; margin-bottom: 16px; }
  .fb-dialog-head h2 { line-height: 1.12; }
  .fb-dialog button { color: inherit; background: var(--fb-raised); border: 1px solid var(--fb-line); padding: 7px 12px; }
  .fb-toast { width: fit-content; max-width: calc(100% - 24px); margin: 0 auto 12px; font: 600 13px/1.45 var(--fb-font-body); }
  .fb-toast:not(:empty) { padding: 8px 14px; color: var(--fb-accent-ink); background: var(--fb-accent); }

  .fb-topbar { background-color: var(--fb-panel); border-bottom: 1px solid var(--fb-line); }
  .fb-rail { height: 69px; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center; gap: 14px; padding-inline: var(--fb-gutter); }
  .fb-brand { display: flex; align-items: center; gap: 10px; justify-self: start; }
  .fb-mark { position: relative; width: 34px; height: 34px; flex: none; border-radius: 10px;
    background: linear-gradient(143deg, color-mix(in srgb, var(--fb-accent), var(--fb-panel) 20%), var(--fb-accent) 55%, var(--fb-beam)); }
  .fb-mark i { position: absolute; left: 9px; width: 18px; height: 3.5px; border-radius: 1px;
    background: var(--fb-accent-ink); transform: skewX(-32deg) rotate(-17deg); }
  .fb-mark i:nth-child(1) { top: 9px; left: 12px; width: 16px; }
  .fb-mark i:nth-child(2) { top: 15px; }
  .fb-mark i:nth-child(3) { top: 21px; left: 7px; width: 14px; }
  .fb-brand b { font: 760 23px/1 var(--fb-font-body); letter-spacing: -.06em; }
  .fb-rail .fb-views { background: var(--fb-bg); border: 1px solid var(--fb-line); border-radius: 11px; padding: 3px; }
  .fb-views .kw-rg-dock-segment { min-width: 84px; min-height: 32px; padding: 6px 10px; font: 600 13px var(--fb-font-body); color: var(--fb-muted); }
  .fb-views .kw-rg-dock-segment[aria-selected=true] { color: var(--fb-accent); }
  .fb-views .kw-rg-dock-segment-indicator { background: var(--fb-glass); border-radius: 8px; transition-timing-function: var(--fb-ease); }
  .fb-host { display: flex; justify-self: end; gap: 3px; }
  .fb-host button, .fb-msg-actions button, .fb-compose-tools button, .fb-queue button, .fb-shelf > button, .fb-file-bubble button {
    display: inline-flex; flex: none; align-items: center; justify-content: center; gap: 5px; background: var(--fb-panel); color: var(--fb-ink);
    border: 1px solid var(--fb-line); border-radius: 6px; padding: 6px 9px; font: 650 12px/1.3 var(--fb-font-body); }
  .fb-host button { background: transparent; border-color: transparent; color: var(--fb-muted); }
  .fb-host button[aria-pressed=true], .fb-host button:hover { color: var(--fb-ink); background: var(--fb-raised); }
  .fb-host svg, .fb-msg-actions svg, .fb-compose-tools svg, .fb-queue svg, .fb-shelf svg, .fb-resource svg,
  .fb-local svg, .fb-file-bubble svg { width: 17px; height: 17px; flex: none; }
  .fb-footer { padding: 12px var(--fb-gutter); border-top: 1px solid var(--fb-line); }
  .fb-appearance { justify-content: end; }
  .fb-stage { display: grid; min-height: calc(100dvh - 70px); grid-template-rows: auto 1fr;
    grid-template-columns: clamp(208px,18.5vw,270px) minmax(0,1fr) clamp(216px,20vw,290px);
    grid-template-areas: "dock optics optics" "dock chat shelf"; }
  .fb-stage[data-layout=focus] { grid-template-columns: minmax(144px,.63fr) minmax(0,3fr) minmax(185px,.85fr);
    grid-template-areas: "dock optics shelf" "dock chat shelf"; }
  .fb-stage[data-layout=compact] { grid-template-columns: minmax(148px,.68fr) minmax(0,2.4fr) minmax(191px,1fr);
    grid-template-areas: "optics optics optics" "dock chat shelf"; }
  .fb-dock, .fb-shelf, .fb-optics { background-color: var(--fb-panel); }
  .fb-stage .fb-dock { grid-area: dock; width: 100%; min-width: 0; align-self: stretch; padding: 22px 14px 18px; gap: 14px; border: 0; border-inline-end: 1px solid var(--fb-line); border-radius: 0; backdrop-filter: none;
    --kw-dock-ink: var(--fb-ink); --kw-dock-bg: var(--fb-panel); --kw-dock-border: var(--fb-line);
    --kw-dock-ink-muted: var(--fb-muted); --kw-dock-active-ink: var(--fb-ink); color: var(--fb-ink); background: var(--fb-panel); box-shadow: none; }
  .fb-dock .kw-rg-dock-header { padding: 8px 5px; } .fb-dock h2 { font-size: 16px; line-height: 1.25; }
  .fb-dock .kw-rg-dock-nav { padding: 0; min-width: 0; }
  .fb-dock .kw-rg-dock-group { gap: 5px; }
  .fb-dock .kw-rg-dock-route { width: 100%; max-width: 100%; min-width: 0; gap: 10px; padding: 12px 10px;
    color: var(--fb-ink); background: transparent; font: 600 13px/1.3 var(--fb-font-body); border: 1px solid transparent; }
  .fb-dock .kw-rg-dock-route[aria-current=page] { border-color: color-mix(in srgb, var(--fb-line), var(--fb-accent) 22%); background: var(--fb-glass); }
  .fb-dock .kw-rg-dock-icon { width: 36px; height: 38px; color: var(--fb-muted); background: var(--fb-raised); border-radius: 10px; } .fb-dock .kw-rg-dock-icon svg { width: 18px; height: 18px; }
  .fb-dock .kw-rg-dock-label { white-space: normal; overflow: visible; color: var(--fb-ink); font: inherit; }
  .fb-dock .kw-rg-dock-badge { min-width: 0; margin-left: auto; padding: 2px 4px; border-radius: 4px; background: var(--fb-panel);
    color: var(--fb-muted); font: 600 10px/1.25 var(--fb-font-body); }
  .fb-dock .kw-rg-dock-footer { border-top: 1px solid var(--fb-line); padding: 12px 4px 4px; }
  .fb-local { display: flex; align-items: center; gap: 9px; } .fb-local svg { color: var(--fb-muted); }
  .fb-local span, .fb-path { min-width: 0; display: grid; gap: 3px; }
  .fb-local small, .fb-optics-heading small, .fb-queue-head small, .fb-queue li small { color: var(--fb-muted); font: 600 11px/1.5 var(--fb-font-body); }
  .fb-local b { font-size: 13px; }
  .fb-optics { grid-area: optics; position: relative; isolation: isolate; display: flex; align-items: center;
    min-height: 130px; padding: 14px var(--fb-gutter); border-bottom: 1px solid var(--fb-line);
    background: linear-gradient(103deg, var(--fb-raised), var(--fb-panel) 35%, color-mix(in srgb, var(--fb-panel), var(--fb-glass) 32%) 68%, var(--fb-panel)); }
  .fb-optics-heading { max-width: 46%; }
  .fb-optics-heading small { letter-spacing: .12em; }
  .fb-optics h1 { margin-block: 4px 3px; font: 750 var(--fb-title-size)/1.15 var(--fb-font-body); letter-spacing: -.055em; }
  .fb-peer-meta, .fb-state { display: flex; align-items: center; gap: 8px; color: var(--fb-muted); font-size: 11px; }
  .fb-state { border-inline-start: 1px solid var(--fb-line); padding-inline-start: 8px; gap: 5px; }
  .fb-state i { width: 5px; height: 5px; background: var(--fb-muted); border-radius: 50%; }
  .fb-state i[data-online=true] { background: var(--fb-signal); }
  .fb-optics figure { position: absolute; z-index: -1; inset: 0 14% 0 28%; max-width: 650px; pointer-events: none; }
  .fb-optics figure::before { content: ''; position: absolute; inset: 0; z-index: -1;
    background: radial-gradient(color-mix(in srgb, var(--fb-beam), transparent 76%) .75px, transparent .9px) 0 0 / 12px 12px;
    mask-image: radial-gradient(ellipse at center, black 32%, transparent 76%); }
  .fb-optics figure svg { display: block; width: 100%; height: 100%; }
  .fb-optics figcaption { position: absolute; inset: auto 15% 9%; display: flex; align-items: center; gap: 8px;
    color: var(--fb-muted); font: 500 10px var(--fb-font-mono); letter-spacing: .09em; }
  .fb-optics figcaption i { flex: 1; border-bottom: 1px dashed var(--fb-line); }
  .fb-packet { opacity: 0; animation: fb-transmit var(--fb-tempo) linear; }
  @keyframes fb-transmit { 0% { stroke-dashoffset: .045; opacity: 0; } 12% { opacity: 1; } 86% { opacity: 1; } 100% { stroke-dashoffset: -1; opacity: 0; } }
  .fb-chat { grid-area: chat; display: flex; flex-direction: column; min-width: 0; min-height: 0;
    padding-bottom: 18px; background: linear-gradient(var(--fb-panel), var(--fb-bg) 75%); }
  .fb-queue-head, .fb-shelf-head, .fb-queue li, .fb-file-bubble { display: flex; align-items: center; justify-content: space-between; gap: 9px; }
  .fb-shelf-head h2 { font-size: 18px; font-weight: 680; line-height: 1.4; }
  .fb-timeline { overflow: auto; overscroll-behavior: contain; flex: 1 0 128px; max-height: max(128px, calc(100dvh - 295px));
    min-height: 128px; display: flex; flex-direction: column; align-items: start; gap: var(--fb-gap);
    padding: 23px var(--fb-gutter) 14px; }
  .fb-bubble { max-width: min(85%,63ch); border: 1px solid var(--fb-line); border-radius: 3px 14px 14px 14px; padding: 8px 15px; background: var(--fb-raised); color: var(--fb-ink); }
  .fb-bubble[data-mine=true] { align-self: end; border-radius: 14px 3px 14px 14px; background-color: var(--fb-glass); }
  .fb-bubble-meta, .fb-msg-actions { display: flex; align-items: center; gap: 8px; }
  .fb-bubble-meta { font: 500 10.5px/1.4 var(--fb-font-body); color: var(--fb-muted); }
  .fb-bubble-meta time { font-family: var(--fb-font-mono); }
  .fb-bubble p { font-size: 13px; line-height: 1.55; white-space: pre-wrap; margin-block: 3px; }
  .fb-bubble p a { color: var(--fb-ink); text-decoration-color: currentColor; }
  .fb-msg-actions button { color: var(--fb-ink); background: transparent; border: 0; padding: 2px 0; font-size: 10.5px; }
  .fb-msg-actions button svg { width: 12px; height: 12px; }
  .fb-composer { margin: 6px var(--fb-gutter) 0; padding: 10px 11px 9px;
    border: 1px solid var(--fb-line); border-radius: var(--fb-radius); background: var(--fb-raised); }
  .fb-composer textarea { display: block; resize: vertical; width: 100%; min-height: 38px; max-height: 160px;
    background: transparent; color: var(--fb-ink); padding: 1px 3px 5px; border: 0; font: 400 13px/1.45 var(--fb-font-body); }
  .fb-composer textarea::placeholder { color: var(--fb-muted); }
  .fb-compose-tools { display: flex; align-items: center; gap: 8px; margin-top: 6px; }
  .fb-compose-tools > span { margin-inline-start: auto; font: 500 10px var(--fb-font-mono); color: var(--fb-muted); }
  .fb-compose-tools .fb-send, .fb-shelf > button { color: var(--fb-accent-ink); background: var(--fb-accent); }
  .fb-surface button:disabled { cursor: default; }
  .fb-compose-tools .fb-send:disabled, .fb-queue button:disabled { background: var(--fb-raised); color: var(--fb-muted); }
  .fb-queue { padding: 18px; }
  .fb-queue h3 { font-size: 16px; }
  .fb-queue .fb-drop { display: flex; flex-direction: column; gap: 9px; width: 100%; min-height: 104px; margin: 12px 0;
    border: 1px dashed var(--fb-muted); background: var(--fb-raised); color: var(--fb-ink); }
  .fb-drop svg { width: 26px; height: 26px; }
  .fb-queue ul { padding: 0; list-style: none; max-height: 260px; overflow: auto; }
  .fb-queue li { padding: 9px 0; border-bottom: 1px solid var(--fb-line); font-size: 13px; }
  .fb-queue li > div { min-width: 0; flex: 1; display: grid; gap: 3px; }
  .fb-queue progress { width: 100%; height: 5px; accent-color: var(--fb-accent); }
  .fb-chat [hidden] { display: none; }
  .fb-file-bubble { max-width: 100%; background: var(--fb-raised); border-radius: 6px; padding: 7px 10px; font-size: 13px; }
  .fb-shelf { grid-area: shelf; padding: 24px 17px 18px; border-inline-start: 1px solid var(--fb-line); }
  .fb-shelf-head { justify-content: start; padding-bottom: 10px; border-bottom: 1px solid var(--fb-line); }
  .fb-shelf-head > svg { color: var(--fb-accent); }
  .fb-reel { margin-inline-start: auto; width: 45px; height: 26px; }
  .fb-shelf-list { max-height: 320px; overflow: auto; overscroll-behavior: contain; }
  .fb-resource { min-width: 0; display: flex; align-items: center; gap: 8px; padding: 12px 0; border-bottom: 1px solid var(--fb-line); color: var(--fb-ink); text-decoration: none; }
  .fb-resource:hover b { text-decoration: underline; }
  .fb-link-icon { flex: none; display: grid; place-items: center; width: 27px; height: 30px; border: 1px solid var(--fb-line); border-radius: 5px; background: var(--fb-raised); }
  .fb-path { flex: 1; } .fb-path b { font-size: 13px; } .fb-path small { font: 500 10.5px/1.4 var(--fb-font-mono); color: var(--fb-muted); }
  .fb-shelf > button { display: flex; justify-content: center; width: 100%; margin-top: 12px; padding: 8px 10px;
    background: transparent; color: var(--fb-muted); }
  .fb-empty { color: var(--fb-muted); font-size: 13px; padding-block: 16px; }
  .fb-copy-links { margin-top: 14px; }
  @media (max-width: 1020px) {
    .fb-stage, .fb-stage[data-layout=focus] { grid-template-columns: minmax(150px,.68fr) minmax(0,2.3fr); grid-template-areas: "dock optics" "dock chat" "dock shelf"; }
    .fb-stage[data-layout=focus] { grid-template-areas: "optics optics" "dock chat" "dock shelf"; }
    .fb-stage[data-layout=compact] { grid-template-columns: minmax(145px,.7fr) minmax(0,2fr); grid-template-areas: "dock chat" "optics optics" "shelf shelf"; }
    .fb-rail { gap: 9px 16px; }
    .fb-stage { grid-template-rows: auto; }
    .fb-optics { min-height: 122px; }
  }
  @media (max-width: 740px) {
    .fb-stage, .fb-stage[data-layout] { grid-template-columns: minmax(0,1fr); grid-template-areas: "dock" "optics" "chat" "shelf"; }
    .fb-stage[data-layout=focus] { grid-template-areas: "optics" "chat" "dock" "shelf"; }
    .fb-stage[data-layout=compact] { grid-template-areas: "dock" "chat" "shelf" "optics"; }
    .fb-stage .fb-dock { display: block; padding: 8px; }
    .fb-dock .kw-rg-dock-header { padding: 2px 4px 6px; } .fb-dock .kw-rg-dock-nav { display: block; overflow: visible; }
    .fb-dock .kw-rg-dock-group { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 3px; }
    .fb-dock .kw-rg-dock-route { display: grid; justify-items: center; gap: 4px; white-space: normal; padding: 5px 2px; font-size: 11px; }
    .fb-dock .kw-rg-dock-badge { margin-left: 0; } .fb-dock .kw-rg-dock-footer { display: none; }
    .fb-timeline { padding: 10px; }
    .fb-optics { min-height: 105px; }
    .fb-optics figure { inset-inline: 47% 4%; }
    .fb-optics figcaption { display: none; }
    .fb-rail { padding-inline: 14px; }
  }
  @media (max-width: 520px) {
    .fb-rail { height: auto; min-height: 69px; grid-template-columns: minmax(0,1fr) auto; gap: 4px; padding-block: 8px; }
    .fb-host { grid-column: 2; grid-row: 1; }
    .fb-rail .fb-views { grid-column: 1 / -1; width: 100%; }
    .fb-brand b { font-size: 21px; } .fb-bubble { max-width: 95%; } .fb-views .kw-rg-dock-segment { min-width: 47px; }
  }

}
@layer patch-eu {}
@layer locked-eu-guard {
  .fb-surface [data-kaiwu-active="true"] { outline: 2px solid currentColor; outline-offset: -2px; }
  .fb-surface[data-reduced-motion=true] *, .fb-surface[data-reduced-motion=true] *::before, .fb-surface[data-reduced-motion=true] *::after,
  html[data-reduced-motion=true] .fb-surface * { animation: none; transition: none; scroll-behavior: auto; }
  @media (prefers-reduced-motion: reduce) { .fb-surface *, .fb-surface *::before, .fb-surface *::after { animation: none; transition: none; scroll-behavior: auto; } }
}
`;
