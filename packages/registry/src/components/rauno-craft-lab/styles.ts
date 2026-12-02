import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { RAUNO_THEME_CSS } from './rauno-theme.js';

export const RAUNO_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset { body:has(.rn-workspace) { margin: 0; } }
${RAUNO_THEME_CSS}
@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}

  .rn-workspace, .rn-workspace *, .rn-workspace *::before, .rn-workspace *::after { box-sizing: border-box; }
  .rn-workspace { --kw-bg: var(--rn-bg); --kw-surface: var(--rn-panel); --kw-surface-elevated: var(--rn-raised);
    --kw-ink: var(--rn-ink); --kw-ink-muted: var(--rn-muted); --kw-border: var(--rn-line);
    --kw-accent: var(--rn-accent); --kw-accent-ink: var(--rn-accent-ink);
    --kw-font-sans: var(--rn-font-body); --kw-font-mono: var(--rn-font-mono);
    --kw-dock-active-ink: var(--rn-ink); --kw-dock-ink-muted: var(--rn-muted); --kw-dock-dur: var(--rn-tempo);
    position: relative; isolation: isolate; width: 100%; min-width: 0; min-height: 100vh; padding-bottom: 36px;
    font: 400 14px/1.45 var(--rn-font-body); -webkit-font-smoothing: antialiased; text-align: left;
    color: var(--rn-ink); background-color: var(--rn-bg); overflow-wrap: anywhere; }
  .rn-workspace :where(h1,h2,h3,p,figure,ul,dl,dd) { margin: 0; }
  .rn-workspace button, .rn-workspace input { color: inherit; font: inherit; }
  .rn-workspace button { background: transparent; border: 0; padding: 0; cursor: pointer; touch-action: manipulation; }
  .rn-workspace :where(button, input, [tabindex]):focus-visible { outline: 2px solid var(--rn-signal); outline-offset: 2px; }
  .rn-workspace :where(h1,h2,h3) { color: var(--rn-ink); }
  .rn-workspace h1 { font-size: clamp(38px, 5.2vw, 74px); line-height: 1.04; letter-spacing: -.065em; font-weight: 680; }
  .rn-workspace h2 { font-size: clamp(19px, 2vw, 27px); letter-spacing: -.055em; line-height: 1.16; font-weight: 630; }
  .rn-workspace h3 { font-size: 16px; letter-spacing: -.035em; }
  .rn-workspace :where(kbd,code) { font-family: var(--rn-font-mono); }
  .rn-workspace .rn-primary { display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    background: var(--rn-accent); color: var(--rn-accent-ink); padding: 8px 13px; border-radius: 6px; font-weight: 700; white-space: nowrap; }
  .rn-skip { position: absolute; inset: 4px auto auto 12px; z-index: 5; transform: translateY(-150%); padding: 8px 12px;
    color: var(--rn-ink); background: var(--rn-panel); }
  .rn-skip:focus { transform: none; }
  .rn-topbar { border-bottom: 1px solid var(--rn-line); background: var(--rn-bg); }
  .rn-rail, .rn-stage { width: min(calc(100% - 2 * var(--rn-gutter)), var(--rn-measure)); margin-inline: auto; min-width: 0; }
  .rn-rail { min-height: 60px; display: flex; align-items: center; gap: clamp(12px, 3.4vw, 50px); }
  .rn-brand { display: flex; align-items: center; gap: 9px; font-size: 21px; font-weight: 700; letter-spacing: -.05em; }
  .rn-brand svg { width: 26px; height: 26px; color: var(--rn-signal); }
  .rn-rail > :last-child { margin-inline-start: auto; }
  .rn-rail .kw-rg-dock-segments { align-self: stretch; align-items: stretch; border: 0; font: 600 13px/1.2 var(--rn-font-body); }
  .rn-rail .kw-rg-dock-segment { padding: 4px 12px; }
  .rn-stage { display: grid; gap: var(--rn-gap); padding-block: 30px 12px; }
  .rn-stage > *, .rn-workspace article { min-width: 0; }
  .rn-intro { grid-area: intro; display: flex; align-items: end; justify-content: space-between; gap: var(--rn-gap); padding-block: 6px 12px; }
  .rn-kicker, .rn-eyebrow { font: 650 10.5px/1.35 var(--rn-font-mono); letter-spacing: .11em; color: var(--rn-muted); }
  .rn-kicker { margin-bottom: 8px; color: var(--rn-signal); }
  .rn-eyebrow { margin-bottom: 4px; }
  .rn-appearance { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .rn-swatches, .rn-layouts, .rn-filters { display: flex; align-items: center; flex-wrap: wrap; }
  .rn-swatches { gap: 2px; }
  .rn-swatches button { display: grid; place-items: center; width: 24px; height: 28px; border-radius: 7px; }
  .rn-swatches button[aria-pressed=true] { outline: 1px solid var(--rn-muted); outline-offset: -2px; }
  .rn-swatches i { display: block; width: 11px; height: 11px; border-radius: 50%; box-shadow: 0 0 0 1px var(--rn-line); }
  .rn-appearance .rn-theme { width: 30px; height: 30px; display: grid; place-items: center; border: 1px solid var(--rn-line); border-radius: 6px; }
  .rn-theme svg, .rn-button svg { width: 16px; height: 16px; }
  .rn-layouts, .rn-filters { border: 1px solid var(--rn-line); border-radius: 7px; padding: 2px; background: var(--rn-panel); }
  .rn-layouts button, .rn-filters button { padding: 5px 8px; border-radius: 4px; font-size: 12px; line-height: 1.3; color: var(--rn-muted); }
  .rn-layouts button[aria-pressed=true], .rn-filters button[aria-pressed=true] { background: var(--rn-raised); color: var(--rn-ink); }
  .rn-workspace .rn-button, .rn-dialog-head button { display: inline-flex; justify-content: center; align-items: center;
    gap: 6px; border: 1px solid var(--rn-line); border-radius: 6px; padding: 6px 10px; font-size: 12px; font-weight: 600; }
  .rn-workspace .rn-button:hover, .rn-dialog-head button:hover, .rn-appearance .rn-theme:hover { background: var(--rn-raised); }
  .rn-panel-head, .rn-dialog-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .rn-dialog { width: min(440px, calc(100% - 36px)); max-height: calc(100dvh - 40px); padding: 24px; margin: auto;
    border: 1px solid var(--rn-line); border-radius: var(--rn-radius); color: var(--rn-ink); background-color: var(--rn-panel); }
  .rn-dialog::backdrop { background: rgb(5 5 8 / .67); }
  .rn-dialog-head { margin-bottom: 20px; }
  .rn-dialog-head h2 { font-size: 22px; }
  .rn-toast { max-width: min(100% - 32px, var(--rn-measure)); margin-inline: auto; color: var(--rn-signal); font: 550 12px var(--rn-font-mono); }
  .rn-toast:not(:empty) { padding: 10px 12px; border-inline-start: 2px solid var(--rn-accent); background: var(--rn-panel); }
  .rn-reel { position: relative; flex: none; --kw-bg: transparent; --kw-surface: transparent; --kw-border: transparent; --kw-shadow-sm: none; }
  .rn-reel > section { position: absolute; inset: 0; pointer-events: none; }
  .rn-reel > section > header { position: absolute; inset: 0 auto auto 0; width: 0; height: 0; overflow: hidden; visibility: hidden; }
  .rn-reel > section > div { visibility: hidden; }
  .rn-reel .kw-egr-readout { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); visibility: visible; }

  html[data-rn-slow="true"] { --rn-slow-scale: 4; }
  .rn-workspace { --kw-dock-dur: calc(var(--rn-tempo) * var(--rn-slow-scale));
    background-image: radial-gradient(ellipse at 20% 0%, color-mix(in srgb, var(--rn-accent) 6%, transparent), transparent 47%); }
  .rn-stage { grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); grid-template-areas: "intro intro" "radial ruler" "deck deck"; }
  .rn-stage[data-layout=spotlight] { grid-template-areas: "intro intro" "deck deck" "ruler radial"; grid-template-columns: 1.1fr 1fr; }
  .rn-stage[data-layout=compact] { max-width: 1040px; grid-template-columns: 1fr 1fr; gap: 10px; }
  .rn-actions, .rn-slow, .rn-tier-row { display: flex; align-items: center; gap: 10px; }
  .rn-actions .rn-slow { border: 1px solid var(--rn-line); border-radius: 6px; padding: 6px 9px; font: 600 12px var(--rn-font-mono); }
  .rn-slow i { position: relative; display: inline-block; width: 25px; height: 14px; border-radius: 12px; background: var(--rn-raised); border: 1px solid var(--rn-line); }
  .rn-slow i::after { content: ''; position: absolute; inset: 2px auto auto 2px; width: 8px; height: 8px; border-radius: 100%;
    background: var(--rn-muted); transition: transform calc(var(--rn-tempo) * var(--rn-slow-scale)) var(--rn-ease); }
  .rn-slow[aria-pressed=true] i::after { transform: translateX(10px); background: var(--rn-accent); }
  .rn-intro { display: grid; grid-template-columns: minmax(0,1fr) auto; gap: 20px; padding-bottom: 0; }
  .rn-appearance { justify-self: end; }
  .rn-telemetry { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(2, minmax(0,1fr)) minmax(138px,.52fr);
    padding-block: 12px; border-block: 1px solid var(--rn-line); }
  .rn-telemetry > div { padding-inline: clamp(12px, 2vw, 32px); border-inline-start: 1px solid var(--rn-line); display: grid; align-content: center; gap: 2px; }
  .rn-telemetry > div:first-child { padding-inline-start: 0; border: 0; }
  .rn-telemetry > div > span, .rn-dial-readout small { font: 550 10px/1.4 var(--rn-font-mono); letter-spacing: .08em; color: var(--rn-muted); }
  .rn-telemetry strong { font: 650 22px/1.2 var(--rn-font-mono); letter-spacing: -.06em; }
  .rn-telemetry small { font: 500 12px var(--rn-font-mono); color: var(--rn-muted); letter-spacing: 0; }
  .rn-reel { width: 89px; height: 30px; }
  .rn-panel, .rn-cards article { border: 1px solid var(--rn-line); border-radius: var(--rn-radius); background-color: var(--rn-panel); }
  .rn-panel { padding: clamp(16px,1.8vw,24px); align-content: start; }
  .rn-panel[data-current=true] { border-color: color-mix(in srgb, var(--rn-signal) 40%, var(--rn-line)); }
  .rn-panel-head .rn-eyebrow { color: var(--rn-signal); }
  .rn-radial { grid-area: radial; }
  .rn-precision { grid-area: ruler; display: grid; grid-template-rows: auto 1fr auto; }
  .rn-radial-body { margin-top: 14px; display: grid; grid-template-columns: minmax(0,1fr) auto; align-items: center; gap: 10px;
    background-image: radial-gradient(var(--rn-grid) .9px, transparent 1px); background-size: 8px 8px; }
  .rn-dial { width: min(100%, 214px); aspect-ratio: 1; justify-self: center; position: relative; }
  .rn-dial > svg { display: block; width: 100%; height: 100%; overflow: visible; }
  .rn-dial [role=button] { cursor: pointer; color: var(--rn-muted); }
  .rn-wedge { fill: var(--rn-bg); stroke: var(--rn-line); transition: fill calc(var(--rn-tempo) * var(--rn-slow-scale)) var(--rn-ease); }
  .rn-dial [aria-pressed=true] .rn-wedge { stroke: var(--rn-signal); }
  .rn-dial [data-pointed=true] .rn-wedge { fill: var(--rn-accent); }
  .rn-dial [data-pointed=true] .rn-action-glyph { color: var(--rn-accent-ink); }
  .rn-dial [role=button]:focus-visible .rn-wedge { stroke-width: 3; stroke: var(--rn-signal); }
  .rn-wedges { transform-origin: center; transition: transform calc(var(--rn-tempo) * var(--rn-slow-scale)) var(--rn-ease); }
  .rn-radial-body[data-expanded=false] .rn-wedges { visibility: hidden; transform: scale(.5); }
  .rn-workspace .rn-hub { position: absolute; inset: 50% auto auto 50%; transform: translate(-50%, -50%);
    width: 34%; aspect-ratio: 1; border-radius: 50%; background: var(--rn-raised); border: 1px solid var(--rn-line);
    color: var(--rn-signal); font: 400 24px var(--rn-font-mono); }
  .rn-dial-readout { display: grid; align-content: center; justify-items: start; gap: 4px; min-width: 100px; }
  .rn-dial-readout strong { font: 650 clamp(27px, 2.7vw, 38px) var(--rn-font-mono); letter-spacing: -.085em; color: var(--rn-signal); }
  .rn-dial-readout > span:not(.rn-eyebrow) { font-weight: 650; }
  .rn-dial-readout small { margin-top: 8px; letter-spacing: 0; }
  .rn-ruler { min-width: 0; margin-top: 12px; }
  .rn-timeline-label { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-family: var(--rn-font-mono); }
  .rn-timeline-label strong { font-size: 22px; letter-spacing: -.065em; }
  .rn-timeline-label > span, .rn-time-axis, .rn-tier-row p { font: 500 11px var(--rn-font-mono); color: var(--rn-muted); }
  .rn-track { position: relative; height: 77px; margin-top: 5px; border-bottom: 1px solid var(--rn-line); cursor: crosshair; touch-action: none; }
  .rn-track svg { display: block; height: 100%; width: 100%; }
  .rn-needle { position: absolute; top: 4px; bottom: -3px; width: 2px; background: var(--rn-accent); }
  .rn-needle::before { content: ''; position: absolute; top: -1px; left: -3px; border: 4px solid transparent; border-top-color: var(--rn-accent); }
  .rn-time-axis { margin-top: 7px; display: flex; justify-content: space-between; }
  .rn-ruler input { display: block; width: 100%; height: 26px; margin: 11px 0 0; accent-color: var(--rn-accent); cursor: ew-resize; }
  .rn-tier-row { justify-content: space-between; flex-wrap: wrap; margin-top: 6px; }
  .rn-flashlight { grid-area: deck; padding-block: 8px; }
  .rn-cards { margin-top: 14px; position: relative; display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 10px; isolation: isolate; }
  .rn-cards::after { content: ''; position: absolute; inset: 0; pointer-events: none; opacity: 0; border-radius: var(--rn-radius);
    background: radial-gradient(190px circle at var(--kw-sheen-x,50%) var(--kw-sheen-y,50%), color-mix(in srgb, var(--rn-accent) 16%, transparent), transparent);
    transition: opacity calc(var(--rn-tempo) * var(--rn-slow-scale)) var(--rn-ease); }
  .rn-cards[data-sheen=active]::after { opacity: 1; }
  .rn-cards article { padding: 13px 16px; }
  .rn-specimen { display: block; width: 100%; height: 48px; color: var(--rn-trace); margin: 2px auto 10px; }
  .rn-cards article p { margin-top: 3px; font-size: 12px; color: var(--rn-muted); }
  .rn-parameters { display: grid; margin: 10px 0 20px; }
  .rn-parameters > div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; padding-block: 9px; border-top: 1px solid var(--rn-line); }
  .rn-parameters dt { color: var(--rn-muted); }
  .rn-parameters dd { font: 550 13px var(--rn-font-mono); }
  @media (max-width: 900px) {
    .rn-stage, .rn-stage[data-layout=spotlight], .rn-stage[data-layout=compact] { grid-template-columns: minmax(0,1fr); grid-template-areas: "intro" "radial" "ruler" "deck"; }
    .rn-stage[data-layout=spotlight] { grid-template-areas: "intro" "deck" "radial" "ruler"; }
    .rn-stage[data-layout=compact] { grid-template-areas: "intro" "ruler" "radial" "deck"; }
    .rn-cards { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .rn-radial-body { grid-template-columns: minmax(0, 1fr) minmax(100px,.8fr); }
  }
  @media (max-width: 650px) {
    .rn-intro { grid-template-columns: minmax(0,1fr); gap: 14px; }
    .rn-appearance { justify-self: start; }
    .rn-telemetry { grid-template-columns: minmax(0,1fr) minmax(0,1fr) auto; }
    .rn-telemetry > div { padding-inline: 9px; }
    .rn-telemetry strong { font-size: 18px; }
    .rn-telemetry small { display: block; }
    .rn-dial { max-width: 180px; }
    .rn-cards article { padding: 10px; }
    .rn-flashlight > .rn-panel-head { flex-wrap: wrap; }
  }

  @media (max-width: 650px) {
    .rn-stage { width: calc(100% - 28px); padding-top: 22px; }
    .rn-rail { width: calc(100% - 28px); display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 8px; padding-top: 8px; }
    .rn-rail > :last-child { grid-column: 2; grid-row: 1; }
    .rn-rail .kw-rg-dock-segments { grid-column: 1 / -1; grid-row: 2; width: 100%; margin-top: 5px; }
    .rn-rail .kw-rg-dock-segment { min-height: 34px; }
    .rn-intro { align-items: start; flex-direction: column; }
    .rn-appearance { gap: 6px; }
    .rn-layouts button, .rn-filters button { padding-inline: 7px; }
  }

}
@layer patch-eu {}
@layer locked-eu-guard {
  .rn-workspace [data-kaiwu-active="true"] { outline: 2px solid var(--rn-signal); outline-offset: -2px; }
  .rn-workspace[data-reduced-motion="true"] *, .rn-workspace[data-reduced-motion="true"] *::after {
    transition-duration: 0s; animation-duration: 0s; }
  .rn-workspace[data-low-gpu="true"] :is(article, dialog, .rn-panel) { box-shadow: none; }
  @media (prefers-reduced-motion: reduce) {
    .rn-workspace *, .rn-workspace *::after { transition-duration: 0s; animation-duration: 0s; scroll-behavior: auto; }
  }
}
`;
