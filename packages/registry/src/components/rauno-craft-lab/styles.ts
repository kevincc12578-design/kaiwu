import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { RAUNO_THEME_CSS } from './rauno-theme.js';

export const RAUNO_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset { body:has(.rn-workspace) { margin: 0; } }
${RAUNO_THEME_CSS}
@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}

  .rn-workspace, .rn-workspace *, .rn-workspace *::before, .rn-workspace *::after { box-sizing: border-box; }
  .rn-workspace {
    --kw-bg: var(--rn-bg); --kw-surface: var(--rn-panel); --kw-surface-elevated: var(--rn-raised);
    --kw-ink: var(--rn-ink); --kw-ink-muted: var(--rn-muted); --kw-border: var(--rn-line);
    --kw-accent: var(--rn-accent); --kw-accent-ink: var(--rn-accent-ink);
    --kw-font-sans: var(--rn-font-body); --kw-font-mono: var(--rn-font-mono);
    --kw-dock-active-ink: var(--rn-ink); --kw-dock-ink-muted: var(--rn-muted);
    --kw-dock-dur: calc(var(--rn-tempo) * var(--rn-slow-scale));
    position: relative; isolation: isolate; width: 100%; min-width: 0; min-height: 100vh; padding-block: 18px 28px;
    font: 400 14px/1.5 var(--rn-font-body); -webkit-font-smoothing: antialiased;
    color: var(--rn-ink); background-color: var(--rn-bg); overflow-wrap: anywhere;
    background-image: radial-gradient(ellipse 900px 420px at 50% -60px,
      color-mix(in srgb, var(--rn-accent) 8%, transparent), transparent 70%);
  }
  html[data-rn-slow="true"] { --rn-slow-scale: 4; }
  .rn-workspace :where(h1,h2,h3,p,dl,dd) { margin: 0; }
  .rn-workspace button, .rn-workspace input { color: inherit; font: inherit; }
  .rn-workspace button { background: transparent; border: 0; padding: 0; cursor: pointer; touch-action: manipulation; }
  .rn-workspace :where(button, input, [tabindex]):focus-visible { outline: 2px solid var(--rn-signal); outline-offset: 2px; }
  .rn-skip { position: absolute; inset: 4px auto auto 12px; z-index: 5; transform: translateY(-150%); padding: 8px 12px;
    color: var(--rn-ink); background: var(--rn-panel); }
  .rn-skip:focus { transform: none; }

  .rn-topbar, .rn-stage { width: min(calc(100% - 2 * var(--rn-gutter)), var(--rn-measure)); margin-inline: auto; }
  .rn-topbar {
    display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: var(--rn-gap); padding: 12px 16px;
    border: 1px solid var(--rn-line); border-radius: var(--rn-radius);
    background: color-mix(in srgb, var(--rn-panel) 86%, transparent); backdrop-filter: blur(8px);
  }
  .rn-brand, .rn-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
  .rn-brand { gap: 11px; }
  .rn-brand i { background: var(--rn-accent); border-radius: 50%; width: 11px; height: 11px; flex: none;
    box-shadow: 0 0 14px color-mix(in srgb, var(--rn-accent) 60%, transparent); }
  .rn-brand strong, .rn-brand span { display: block; }
  .rn-brand strong { font-size: 13px; letter-spacing: .14em; }
  .rn-brand span { font: 11px/1.5 var(--rn-font-mono); color: var(--rn-muted); }
  .rn-topbar .kw-rg-dock-segments { display: flex; justify-content: center; flex-wrap: wrap; gap: 6px;
    border: 0; padding: 0; background: transparent; }
  .rn-topbar .kw-rg-dock-segment-indicator { display: none; }
  .rn-topbar .kw-rg-dock-segment { padding: 6px 14px; min-height: 31px; color: var(--rn-muted);
    border: 1px solid transparent; border-radius: 9px; font: 600 13px/1.2 var(--rn-font-body);
    transition: background calc(var(--rn-tempo) * var(--rn-slow-scale)) var(--rn-ease); }
  .rn-topbar .kw-rg-dock-segment:is(:hover,[aria-selected=true]) { color: var(--rn-ink); background: var(--rn-raised); }
  .rn-topbar .kw-rg-dock-segment[aria-selected=true] { border-color: var(--rn-line); }
  .rn-workspace :is(.rn-button,.rn-slow,.rn-primary), .rn-dialog-head button {
    display: inline-flex; justify-content: center; align-items: center; gap: 8px; min-height: 30px;
    border: 1px solid var(--rn-line); border-radius: 9px; padding: 5px 12px; font: 600 12.5px/1.4 var(--rn-font-body);
  }
  .rn-workspace :is(.rn-button,.rn-slow):hover, .rn-dialog-head button:hover { background: var(--rn-raised); }
  .rn-workspace .rn-slow { background: var(--rn-raised); }
  .rn-slow i { width: 7px; height: 7px; border-radius: 50%; background: var(--rn-muted); flex: none; }
  .rn-workspace .rn-slow[aria-pressed=true], .rn-workspace .rn-accent-button { border-color: color-mix(in srgb, var(--rn-accent) 56%, var(--rn-line));
    background: color-mix(in srgb, var(--rn-accent) 12%, var(--rn-panel)); }
  .rn-slow[aria-pressed=true] i { background: var(--rn-accent); box-shadow: 0 0 10px var(--rn-accent); }
  .rn-slow code { padding: 2px 6px; border-radius: 5px; color: var(--rn-signal);
    background: color-mix(in srgb, var(--rn-ink) 7%, var(--rn-raised)); font: 600 11px var(--rn-font-mono); }
  .rn-workspace .rn-accent-button { color: var(--rn-signal); }
  .rn-workspace .rn-primary { background: var(--rn-accent); color: var(--rn-accent-ink); border-color: var(--rn-accent); }

  .rn-stage { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); column-gap: var(--rn-gap);
    row-gap: calc(var(--rn-gap) + 6px); grid-template-areas: "intro intro" "radial ruler" "deck deck" ". ." "footer footer";
    grid-template-rows: auto auto auto minmax(0,1fr) auto; align-content: start;
    margin-block-start: calc(var(--rn-gap) + 6px); min-height: calc(100vh - 38px); }
  .rn-stage > * { min-width: 0; }
  .rn-stage[data-layout=spotlight] { grid-template-areas: "intro intro" "deck deck" "ruler radial" ". ." "footer footer"; }
  .rn-stage[data-layout=compact] { max-width: 1040px; gap: 12px; }
  .rn-intro { grid-area: intro; display: flex; align-items: end; justify-content: space-between; flex-wrap: wrap; gap: var(--rn-gap); padding-top: 6px; }
  .rn-kicker, .rn-eyebrow { font: 500 10.5px/1.5 var(--rn-font-mono); letter-spacing: .11em; color: var(--rn-muted); }
  .rn-kicker { color: var(--rn-signal); letter-spacing: .14em; }
  .rn-intro h1 { margin-top: 6px; max-width: 720px; font-size: clamp(26px,2.8vw,38px); line-height: 1.12; letter-spacing: -.025em; }
  .rn-telemetry { display: flex; gap: 12px; flex-wrap: wrap; }
  .rn-telemetry > div { padding: 10px 14px; background: var(--rn-panel); border: 1px solid var(--rn-line); border-radius: 11px; }
  .rn-telemetry span, .rn-telemetry strong { display: block; font-family: var(--rn-font-mono); }
  .rn-telemetry span { font-size: 10.5px; color: var(--rn-muted); }
  .rn-telemetry strong { font-size: 13px; margin-top: 2px; }

  .rn-panel { display: flex; flex-direction: column; gap: 14px; min-width: 0; padding: 18px;
    border: 1px solid var(--rn-line); border-radius: var(--rn-radius); background: var(--rn-panel); }
  .rn-panel-head, .rn-dialog-head { display: flex; justify-content: space-between; align-items: start; gap: 10px; flex-wrap: wrap; }
  .rn-panel-head { min-height: 47px; }
  .rn-panel-head h2 { margin-top: 2px; font-size: 17px; letter-spacing: -.015em; }
  .rn-panel-head .rn-eyebrow { margin-top: 4px; }
  .rn-readout { padding: 5px 9px; border: 1px solid var(--rn-line); border-radius: 7px; color: var(--rn-signal);
    background: var(--rn-raised); font: 500 11.5px/1.5 var(--rn-font-mono); }
  .rn-radial { grid-area: radial; }
  .rn-radial-body {
    --rn-orbit: min(122px, 39cqi);
    position: relative; height: 330px; container-type: inline-size; overflow: clip; cursor: crosshair;
    border: 1px solid var(--rn-line); border-radius: 12px;
    background: radial-gradient(circle at center, color-mix(in srgb, var(--rn-accent) 7%, var(--rn-bg)),
      color-mix(in srgb, var(--rn-panel) 25%, var(--rn-bg)) 70%);
  }
  .rn-ring, .rn-beam { position: absolute; top: 50%; left: 50%; pointer-events: none; }
  .rn-ring { transform: translate(-50%,-50%); border: 1px dashed color-mix(in srgb, var(--rn-grid) 78%, transparent);
    border-radius: 50%; aspect-ratio: 1; }
  .rn-ring-outer { width: calc(2 * var(--rn-orbit) + 14px); }
  .rn-ring-inner { width: calc(var(--rn-orbit) + 10px); }
  .rn-beam { width: var(--rn-orbit); height: 2px; transform-origin: left center; border-radius: 2px;
    background: linear-gradient(90deg, color-mix(in srgb, var(--rn-accent) 20%, transparent), var(--rn-accent));
    transition: transform calc(var(--rn-tempo) * var(--rn-slow-scale)) var(--rn-ease), opacity var(--rn-tempo) ease; }
  .rn-sectors { position: absolute; inset: 0; pointer-events: none; }
  .rn-sectors button {
    position: absolute; top: 50%; left: 50%; pointer-events: auto; white-space: nowrap;
    transform: translate(-50%,-50%) translate(calc(cos(var(--rn-dial-angle)) * var(--rn-orbit)),
      calc(sin(var(--rn-dial-angle)) * var(--rn-orbit))) scale(var(--rn-pill-scale,1));
    border: 1px solid var(--rn-line); border-radius: 999px; background: var(--rn-raised); padding: 4px 10px;
    font: 600 11.5px/1.4 var(--rn-font-body);
    transition: transform calc(var(--rn-tempo) * var(--rn-slow-scale)) cubic-bezier(.34,1.45,.64,1), opacity var(--rn-tempo) ease;
  }
  .rn-sectors button[data-pointed=true] { --rn-pill-scale: 1.12;
    background: var(--rn-accent); color: var(--rn-accent-ink); border-color: var(--rn-accent);
    box-shadow: 0 0 18px color-mix(in srgb, var(--rn-accent) 40%, transparent); }
  .rn-radial-body[data-expanded=false] .rn-sectors button { opacity: 0; transform: translate(-50%,-50%) scale(.42); }
  .rn-radial-body[data-expanded=false] .rn-beam { opacity: 0; }
  .rn-workspace .rn-hub { position: absolute; top: 68%; left: 50%; transform: translate(-50%,-50%); width: 92px; height: 92px;
    display: grid; align-content: center; justify-items: center; gap: 2px; border-radius: 50%; background: var(--rn-raised);
    border: 1px solid color-mix(in srgb, var(--rn-accent) 52%, var(--rn-line));
    transition: scale calc(var(--rn-tempo) * var(--rn-slow-scale)) var(--rn-ease); }
  .rn-hub:hover { scale: 1.06; }
  .rn-hub:active { scale: .94; }
  .rn-hub span { color: var(--rn-muted); font: 500 9px var(--rn-font-mono); }
  .rn-hub strong { color: var(--rn-signal); font-size: 13px; }
  .rn-card-foot { color: var(--rn-muted); font-size: 12.5px; }

  .rn-precision { grid-area: ruler; }
  .rn-precision-face { display: flex; flex-direction: column; justify-content: space-between; gap: 12px; min-height: 256px;
    padding: 14px 16px; border: 1px solid var(--rn-line); border-radius: 12px;
    background: color-mix(in srgb, var(--rn-panel) 26%, var(--rn-bg)); }
  .rn-ruler-header { display: flex; justify-content: space-between; align-items: center; gap: 8px;
    color: var(--rn-muted); font: 500 10.5px/1.5 var(--rn-font-mono); }
  .rn-ruler-header strong { flex: none; color: var(--rn-signal); }
  .rn-track { position: relative; min-width: 0; height: 147px; margin-top: 2px; border-bottom: 1px solid var(--rn-line);
    cursor: ew-resize; touch-action: none; }
  .rn-ticks { position: absolute; inset: 0; display: flex; align-items: end; justify-content: space-between; pointer-events: none; }
  .rn-ticks i { width: 2px; border-radius: 2px; background: color-mix(in srgb, var(--rn-ink) 24%, transparent);
    transition: height calc(var(--rn-tempo) * var(--rn-slow-scale)) var(--rn-ease); }
  .rn-ticks i[data-major=true] { background: color-mix(in srgb, var(--rn-trace) 78%, transparent); }
  .rn-ticks i[data-near=true] { background: var(--rn-accent); }
  .rn-needle { position: absolute; top: 21px; bottom: 0; width: 2px; background: var(--rn-accent); pointer-events: none;
    box-shadow: 0 0 12px color-mix(in srgb, var(--rn-accent) 60%, transparent);
    transition: left calc(160ms * var(--rn-slow-scale)) ease-out; }
  .rn-thumb { position: absolute; top: -21px; left: 50%; translate: -50% 0; width: 47px; height: 21px;
    background: var(--rn-accent); color: var(--rn-accent-ink); border-radius: 6px; }
  .rn-reel { position: relative; width: 100%; height: 100%; --kw-ink: var(--rn-accent-ink);
    --kw-bg: transparent; --kw-surface: transparent; --kw-border: transparent; --kw-shadow-sm: none; }
  .rn-reel > section { position: absolute; inset: 0; padding: 0 !important; pointer-events: none; }
  .rn-reel > section > header { display: none !important; }
  .rn-reel > section > div { visibility: hidden; }
  .rn-reel .kw-egr-readout { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
    font-size: 11px !important; visibility: visible; }
  .rn-tiers, .rn-filters { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
  .rn-tiers button, .rn-filters button { padding: 5px 10px; border: 1px solid var(--rn-line); border-radius: 7px;
    color: var(--rn-muted); background: var(--rn-raised); font: 500 11.5px/1.3 var(--rn-font-mono); }
  .rn-tiers button[aria-pressed=true] { border-color: var(--rn-accent); color: var(--rn-signal);
    background: color-mix(in srgb, var(--rn-accent) 10%, var(--rn-bg)); }
  .rn-filters button { border-radius: 999px; font-family: var(--rn-font-body); font-weight: 600; }
  .rn-filters button[aria-pressed=true] { background: var(--rn-ink); color: var(--rn-bg); border-color: var(--rn-ink); }
  .rn-range { display: grid; gap: 6px; color: var(--rn-muted); font: 500 11px/1.45 var(--rn-font-mono); }
  .rn-range input { width: 100%; height: 18px; margin: 0; accent-color: var(--rn-accent); cursor: ew-resize; }

  .rn-flashlight { grid-area: deck; }
  .rn-flashlight .rn-panel-head { align-items: center; }
  .rn-cards { position: relative; display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: var(--rn-gap); }
  .rn-cards::after { content: ''; position: absolute; inset: 0; pointer-events: none; opacity: 0; border-radius: var(--rn-radius);
    background: radial-gradient(190px circle at var(--kw-sheen-x,50%) var(--kw-sheen-y,50%),
      color-mix(in srgb, var(--rn-accent) 12%, transparent), transparent);
    transition: opacity calc(var(--rn-tempo) * var(--rn-slow-scale)) var(--rn-ease); }
  .rn-cards[data-sheen=active]::after { opacity: 1; }
  .rn-cards article { padding: 16px; border: 1px solid var(--rn-line); border-radius: 12px;
    background: radial-gradient(240px circle at 50% 35%, color-mix(in srgb, var(--rn-accent) 11%, var(--rn-bg)),
      color-mix(in srgb, var(--rn-panel) 62%, var(--rn-bg)) 70%); }
  .rn-card-meta { display: flex; justify-content: space-between; gap: 8px; color: var(--rn-muted); font: 500 10.5px/1.5 var(--rn-font-mono); }
  .rn-card-meta code { color: var(--rn-signal); }
  .rn-cards article h3 { margin: 10px 0 5px; font-size: 15px; }
  .rn-cards article p { font-size: 12.5px; color: var(--rn-muted); }

  .rn-footer { grid-area: footer; display: flex; justify-content: flex-end; padding-top: 10px; border-top: 1px solid var(--rn-line); }
  .rn-appearance, .rn-swatches, .rn-layouts { display: flex; flex-wrap: wrap; align-items: center; }
  .rn-appearance { gap: 8px; }
  .rn-swatches { gap: 2px; }
  .rn-swatches button { display: grid; place-items: center; width: 24px; height: 28px; border-radius: 7px; }
  .rn-swatches button[aria-pressed=true] { outline: 1px solid var(--rn-muted); outline-offset: -2px; }
  .rn-swatches i { display: block; width: 11px; height: 11px; border-radius: 50%; box-shadow: 0 0 0 1px var(--rn-line); }
  .rn-appearance .rn-theme { width: 30px; height: 30px; display: grid; place-items: center; border: 1px solid var(--rn-line); border-radius: 6px; }
  .rn-appearance .rn-theme:hover { background: var(--rn-raised); }
  .rn-theme svg { width: 16px; height: 16px; }
  .rn-layouts { border: 1px solid var(--rn-line); border-radius: 7px; padding: 2px; background: var(--rn-panel); }
  .rn-layouts button { padding: 5px 8px; border-radius: 4px; font-size: 12px; line-height: 1.3; color: var(--rn-muted); }
  .rn-layouts button[aria-pressed=true] { background: var(--rn-raised); color: var(--rn-ink); }

  .rn-dialog { width: min(440px, calc(100% - 36px)); max-height: calc(100dvh - 40px); padding: 24px; margin: auto;
    border: 1px solid var(--rn-line); border-radius: var(--rn-radius); color: var(--rn-ink); background: var(--rn-panel); }
  .rn-dialog::backdrop { background: rgb(5 5 8 / .67); }
  .rn-dialog-head { margin-bottom: 20px; }
  .rn-dialog-head h2 { font-size: 22px; }
  .rn-parameters { display: grid; margin: 10px 0 20px; }
  .rn-parameters > div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; padding-block: 9px; border-top: 1px solid var(--rn-line); }
  .rn-parameters dt { color: var(--rn-muted); }
  .rn-parameters dd { font: 550 13px var(--rn-font-mono); }
  .rn-toast { max-width: min(100% - 32px, var(--rn-measure)); margin-inline: auto; color: var(--rn-signal); font: 550 12px var(--rn-font-mono); }
  .rn-toast:not(:empty) { padding: 10px 12px; border-inline-start: 2px solid var(--rn-accent); background: var(--rn-panel); }

  @media (max-width: 980px) {
    .rn-stage, .rn-stage[data-layout=spotlight], .rn-stage[data-layout=compact] {
      grid-template-columns: minmax(0,1fr); grid-template-areas: "intro" "radial" "ruler" "deck" "footer";
      grid-template-rows: none; min-height: 0;
    }
    .rn-stage[data-layout=spotlight] { grid-template-areas: "intro" "deck" "radial" "ruler" "footer"; }
    .rn-stage[data-layout=compact] { grid-template-areas: "intro" "ruler" "radial" "deck" "footer"; }
    .rn-cards { grid-template-columns: repeat(2,minmax(0,1fr)); }
  }
  @media (max-width: 740px) {
    .rn-workspace { padding-block-start: 12px; }
    .rn-topbar { grid-template-columns: minmax(0,1fr); gap: 8px; }
    .rn-topbar .kw-rg-dock-segments { justify-content: start; gap: 4px; }
    .rn-topbar .kw-rg-dock-segment { padding-inline: 7px; }
    .rn-panel { padding: 14px; }
    .rn-flashlight .rn-panel-head { align-items: start; }
    .rn-precision-face { padding-inline: 12px; }
  }
  @media (max-width: 410px) {
    .rn-cards { grid-template-columns: minmax(0,1fr); }
    .rn-appearance { gap: 6px; }
  }
}
@layer patch-eu {}
@layer locked-eu-guard {
  .rn-workspace [data-kaiwu-active="true"] { outline: 2px solid var(--rn-signal); outline-offset: -2px; }
  .rn-workspace[data-reduced-motion=true] *, .rn-workspace[data-reduced-motion=true] *::after {
    transition: none; animation: none; scroll-behavior: auto; }
  .rn-workspace[data-low-gpu=true] :is(article, dialog, .rn-panel) { box-shadow: none; }
  @media (prefers-reduced-motion: reduce) {
    .rn-workspace *, .rn-workspace *::after { transition: none; animation: none; scroll-behavior: auto; }
  }
}
`;
