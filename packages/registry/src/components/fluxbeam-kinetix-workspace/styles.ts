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
  .fb-rail, .fb-stage { width: min(calc(100% - 2 * var(--fb-gutter)),1440px); margin-inline: auto; }
  .fb-rail { min-height: 60px; display: flex; align-items: center; gap: clamp(12px,2.6vw,42px); }
  .fb-brand { display: flex; align-items: center; gap: 8px; }
  .fb-brand svg { width: 25px; height: 28px; color: var(--fb-beam); }
  .fb-brand b { font: 760 23px/1 var(--fb-font-body); letter-spacing: -.06em; }
  .fb-rail .fb-views { background: var(--fb-bg); border: 1px solid var(--fb-line); padding: 2px; }
  .fb-views .kw-rg-dock-segment { min-width: 59px; padding: 6px 10px; font: 600 13px var(--fb-font-body); color: var(--fb-muted); }
  .fb-views .kw-rg-dock-segment[aria-selected=true] { background: var(--fb-accent); color: var(--fb-accent-ink); border-radius: 20px; }
  .fb-views .kw-rg-dock-segment-indicator { background: var(--fb-accent); transition-timing-function: var(--fb-ease); }
  .fb-host { display: flex; gap: 3px; }
  .fb-host button, .fb-msg-actions button, .fb-compose-tools button, .fb-queue button, .fb-shelf > button, .fb-file-bubble button {
    display: inline-flex; flex: none; align-items: center; justify-content: center; gap: 5px; background: var(--fb-panel); color: var(--fb-ink);
    border: 1px solid var(--fb-line); border-radius: 6px; padding: 6px 9px; font: 650 12px/1.3 var(--fb-font-body); }
  .fb-host button[aria-pressed=true] { background: var(--fb-raised); border-color: var(--fb-muted); }
  .fb-host svg, .fb-msg-actions svg, .fb-compose-tools svg, .fb-queue svg, .fb-shelf svg, .fb-resource svg,
  .fb-local svg, .fb-file-bubble svg { width: 17px; height: 17px; flex: none; }
  .fb-appearance { margin-inline-start: auto; }
  .fb-stage { display: grid; align-items: start; padding-block: clamp(18px,2.3vw,36px); gap: var(--fb-gap);
    grid-template-columns: minmax(155px,.74fr) minmax(0,2.7fr) minmax(200px,.97fr);
    grid-template-areas: "dock optics optics" "dock chat shelf"; }
  .fb-stage[data-layout=focus] { grid-template-columns: minmax(144px,.63fr) minmax(0,3fr) minmax(185px,.85fr);
    grid-template-areas: "dock optics shelf" "dock chat shelf"; }
  .fb-stage[data-layout=compact] { grid-template-columns: minmax(148px,.68fr) minmax(0,2.4fr) minmax(191px,1fr);
    grid-template-areas: "optics optics optics" "dock chat shelf"; gap: 10px; padding-top: 12px; }
  .fb-dock, .fb-chat, .fb-shelf, .fb-optics { border: 1px solid var(--fb-line); border-radius: var(--fb-radius); background-color: var(--fb-panel); }
  .fb-stage .fb-dock { grid-area: dock; width: 100%; min-width: 0; align-self: stretch; padding: 10px; gap: 14px;
    --kw-dock-ink: var(--fb-ink); --kw-dock-bg: var(--fb-panel); --kw-dock-border: var(--fb-line);
    --kw-dock-ink-muted: var(--fb-muted); --kw-dock-active-ink: var(--fb-ink); color: var(--fb-ink); background: var(--fb-panel); box-shadow: none; }
  .fb-dock .kw-rg-dock-header { padding: 8px 5px; } .fb-dock h2 { font-size: 18px; line-height: 1.25; }
  .fb-dock .kw-rg-dock-nav { padding: 0; min-width: 0; }
  .fb-dock .kw-rg-dock-group { gap: 5px; }
  .fb-dock .kw-rg-dock-route { width: 100%; max-width: 100%; min-width: 0; gap: 6px; padding: 9px 6px;
    color: var(--fb-ink); background: var(--fb-panel); font: 600 13px/1.3 var(--fb-font-body); border: 1px solid transparent; }
  .fb-dock .kw-rg-dock-route[aria-current=page] { border-color: var(--fb-line); background: var(--fb-raised); }
  .fb-dock .kw-rg-dock-icon { width: 24px; height: 24px; color: var(--fb-ink); } .fb-dock .kw-rg-dock-icon svg { width: 18px; height: 18px; }
  .fb-dock .kw-rg-dock-label { white-space: normal; overflow: visible; color: var(--fb-ink); font: inherit; }
  .fb-dock .kw-rg-dock-badge { min-width: 0; margin-left: auto; padding: 2px 4px; border-radius: 4px; background: var(--fb-panel);
    color: var(--fb-muted); font: 600 10px/1.25 var(--fb-font-body); }
  .fb-dock .kw-rg-dock-footer { border-top: 1px solid var(--fb-line); padding: 12px 4px 4px; }
  .fb-local { display: flex; align-items: center; gap: 9px; } .fb-local svg { color: var(--fb-muted); }
  .fb-local span, .fb-path { min-width: 0; display: grid; gap: 3px; }
  .fb-local small, .fb-chat-head small, .fb-optics-heading small, .fb-queue-head small, .fb-queue li small { color: var(--fb-muted); font: 600 11px/1.5 var(--fb-font-body); }
  .fb-local b { font-size: 13px; }
  .fb-optics { grid-area: optics; display: grid; grid-template-columns: minmax(0,.85fr) minmax(0,1.65fr); align-items: center; gap: var(--fb-gap);
    padding: clamp(15px,1.9vw,32px); min-height: 175px; background-color: var(--fb-panel);
    background-image: linear-gradient(90deg,transparent 0 82%,color-mix(in srgb,var(--fb-glass) 42%,transparent)),
      linear-gradient(color-mix(in srgb,var(--fb-line) 20%,transparent) 1px,transparent 1px),
      linear-gradient(90deg,color-mix(in srgb,var(--fb-line) 20%,transparent) 1px,transparent 1px);
    background-size: auto,20px 20px,20px 20px; }
  .fb-optics-heading small, .fb-optics-heading h1, .fb-state { background-color: var(--fb-panel); width: fit-content; }
  .fb-optics-heading small { letter-spacing: .18em; }
  .fb-optics h1 { margin-block: 6px 15px; font: 750 var(--fb-title-size)/1.15 var(--fb-font-body); letter-spacing: -.045em; }
  .fb-state { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--fb-line); padding: 4px 8px; border-radius: 20px;
    color: var(--fb-ink); font: 550 11px var(--fb-font-body); }
  .fb-state i { width: 6px; height: 6px; background: var(--fb-muted); border-radius: 50%; }
  .fb-state i[data-online=true] { background: var(--fb-signal); }
  .fb-optics figure { min-width: 0; }
  .fb-optics figure svg { display: block; width: 100%; max-height: 154px; }
  .fb-optics figcaption { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-inline: 5%; font: 650 11px var(--fb-font-body); color: var(--fb-muted); }
  .fb-optics figcaption span { background: var(--fb-panel); padding: 1px 4px; } .fb-optics figcaption i { flex: 1; height: 1px; background: var(--fb-line); }
  .fb-packet { opacity: 0; animation: fb-transmit var(--fb-tempo) linear; }
  @keyframes fb-transmit { 0% { stroke-dashoffset: .045; opacity: 0; } 12% { opacity: 1; } 86% { opacity: 1; } 100% { stroke-dashoffset: -1; opacity: 0; } }
  .fb-chat { grid-area: chat; min-width: 0; }
  .fb-chat-head, .fb-queue-head, .fb-shelf-head, .fb-queue li, .fb-file-bubble { display: flex; align-items: center; justify-content: space-between; gap: 9px; }
  .fb-chat-head { padding: 13px 18px; border-bottom: 1px solid var(--fb-line); }
  .fb-chat-head h2, .fb-shelf-head h2 { font-size: 18px; font-weight: 680; line-height: 1.4; }
  .fb-chat-head > span { color: var(--fb-muted); font: 600 12px var(--fb-font-mono); }
  .fb-timeline { overflow: auto; overscroll-behavior: contain; max-height: 350px; min-height: 128px; display: flex; flex-direction: column; align-items: start; gap: 9px; padding: 14px 18px; }
  .fb-bubble { max-width: min(85%,63ch); border: 1px solid var(--fb-line); border-radius: 10px 10px 10px 2px; padding: 7px 11px; background: var(--fb-raised); color: var(--fb-ink); }
  .fb-bubble[data-mine=true] { align-self: end; border-radius: 10px 10px 2px 10px; background-color: var(--fb-glass); }
  .fb-bubble-meta, .fb-msg-actions { display: flex; align-items: center; gap: 8px; }
  .fb-bubble-meta { font: 500 10.5px/1.4 var(--fb-font-body); color: var(--fb-muted); }
  .fb-bubble-meta time { font-family: var(--fb-font-mono); }
  .fb-bubble p { font-size: 13px; line-height: 1.55; white-space: pre-wrap; margin-block: 3px; }
  .fb-bubble p a { color: var(--fb-ink); text-decoration-color: currentColor; }
  .fb-msg-actions button { color: var(--fb-ink); background: transparent; border: 0; padding: 2px 0; font-size: 10.5px; }
  .fb-msg-actions button svg { width: 12px; height: 12px; }
  .fb-composer { padding: 12px 16px; border-top: 1px solid var(--fb-line); }
  .fb-composer textarea { resize: vertical; width: 100%; min-height: 51px; max-height: 160px; background: var(--fb-bg); color: var(--fb-ink); padding: 8px 10px;
    border: 1px solid var(--fb-line); border-radius: 7px; font: 400 13px/1.45 var(--fb-font-body); }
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
  .fb-shelf { grid-area: shelf; padding: clamp(13px,1.15vw,20px); }
  .fb-shelf-head { justify-content: start; padding-bottom: 10px; border-bottom: 1px solid var(--fb-line); }
  .fb-shelf-head > svg { color: var(--fb-ink); }
  .fb-reel { margin-inline-start: auto; width: 45px; height: 26px; }
  .fb-shelf-list { max-height: 320px; overflow: auto; overscroll-behavior: contain; }
  .fb-resource { min-width: 0; display: flex; align-items: center; gap: 8px; padding: 12px 0; border-bottom: 1px solid var(--fb-line); color: var(--fb-ink); text-decoration: none; }
  .fb-resource:hover b { text-decoration: underline; }
  .fb-link-icon { flex: none; display: grid; place-items: center; width: 27px; height: 30px; border: 1px solid var(--fb-line); border-radius: 5px; background: var(--fb-raised); }
  .fb-path { flex: 1; } .fb-path b { font-size: 13px; } .fb-path small { font: 500 10.5px/1.4 var(--fb-font-mono); color: var(--fb-muted); }
  .fb-shelf > button { display: flex; justify-content: space-between; width: 100%; margin-top: 12px; padding: 8px 10px; }
  .fb-empty { color: var(--fb-muted); font-size: 13px; padding-block: 16px; }
  .fb-copy-links { margin-top: 14px; }
  @media (max-width: 1020px) {
    .fb-stage, .fb-stage[data-layout=focus] { grid-template-columns: minmax(150px,.68fr) minmax(0,2.3fr); grid-template-areas: "dock optics" "dock chat" "dock shelf"; }
    .fb-stage[data-layout=focus] { grid-template-areas: "optics optics" "dock chat" "dock shelf"; }
    .fb-stage[data-layout=compact] { grid-template-columns: minmax(145px,.7fr) minmax(0,2fr); grid-template-areas: "dock chat" "optics optics" "shelf shelf"; }
    .fb-rail { gap: 9px 16px; flex-wrap: wrap; padding-block: 8px; }
    .fb-optics { grid-template-columns: minmax(0,.77fr) minmax(0,1.35fr); min-height: 145px; }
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
    .fb-chat-head { padding: 10px; } .fb-timeline { padding: 10px; } .fb-optics { min-height: 0; grid-template-columns: minmax(0,1fr); gap: 5px; }
    .fb-optics-heading { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .fb-optics h1 { margin: 3px 0; } .fb-optics figure svg { max-height: 116px; }
    .fb-rail { justify-content: space-between; } .fb-appearance { margin-inline-start: 0; }
  }
  @media (max-width: 520px) {
    .fb-rail { display: grid; grid-template-columns: 1fr auto; gap: 8px 4px; }
    .fb-host, .fb-appearance { grid-column: 1/-1; } .fb-host { grid-area: 2/1/3/3; } .fb-appearance { justify-content: end; }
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
