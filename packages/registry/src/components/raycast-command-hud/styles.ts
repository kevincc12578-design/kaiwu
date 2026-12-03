import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { RAYCAST_THEME_CSS } from './raycast-theme.js';

export const RAYCAST_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset { body:has(.ry-workspace) { margin: 0; } }
${RAYCAST_THEME_CSS}
@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}

  .ry-workspace, .ry-workspace *, .ry-workspace *::before, .ry-workspace *::after { box-sizing: border-box; }
  .ry-workspace {
    --kw-bg: var(--ry-bg); --kw-surface: var(--ry-panel); --kw-surface-elevated: var(--ry-raised);
    --kw-ink: var(--ry-ink); --kw-ink-muted: var(--ry-muted); --kw-border: var(--ry-line);
    --kw-accent: var(--ry-accent); --kw-accent-ink: var(--ry-accent-ink);
    --kw-font-sans: var(--ry-font-body); --kw-font-mono: var(--ry-font-mono);
    --kw-dock-active-ink: var(--ry-ink); --kw-dock-ink-muted: var(--ry-muted); --kw-dock-dur: var(--ry-tempo);
    position: relative; isolation: isolate; width: 100%; min-width: 0; min-height: 100vh; padding-block: 18px 28px;
    font: 400 13.5px/1.48 var(--ry-font-body); -webkit-font-smoothing: antialiased;
    color: var(--ry-ink); background: var(--ry-bg); overflow-wrap: anywhere;
  }
  .ry-sparkles { position: absolute; z-index: -1; inset: 0 0 auto; width: 100%; height: 900px;
    max-height: 100%; fill: var(--ry-accent); pointer-events: none; }
  .ry-workspace :where(h1,h2,h3,p,ul) { margin: 0; }
  .ry-workspace button, .ry-workspace input { color: inherit; font: inherit; }
  .ry-workspace button { background: transparent; border: 0; padding: 0; cursor: pointer; touch-action: manipulation; }
  .ry-workspace :where(button, input, [tabindex]):focus-visible { outline: 2px solid var(--ry-signal); outline-offset: 2px; }
  .ry-workspace :where(kbd,code) { font-family: var(--ry-font-mono); }
  .ry-skip { position: absolute; inset: 4px auto auto 12px; z-index: 5; transform: translateY(-150%); padding: 8px 12px;
    color: var(--ry-ink); background: var(--ry-panel); }
  .ry-skip:focus { transform: none; }

  .ry-topbar, .ry-stage { width: min(calc(100% - 2 * var(--ry-gutter)), var(--ry-measure)); margin-inline: auto; min-width: 0; }
  .ry-topbar { display: grid; grid-template-columns: auto minmax(0,1fr) auto; align-items: center; gap: var(--ry-gap); padding: 10px 14px;
    background: color-mix(in srgb, var(--ry-panel) 88%, transparent); backdrop-filter: blur(8px);
    border: 1px solid var(--ry-line); border-radius: var(--ry-radius); }
  .ry-brand, .ry-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .ry-brand { gap: 10px; font-weight: 750; }
  .ry-brand i { width: 24px; height: 24px; border-radius: 7px; flex: none;
    background: linear-gradient(135deg, var(--ry-accent), color-mix(in srgb, var(--ry-accent) 45%, #f97316));
    box-shadow: 0 0 18px color-mix(in srgb, var(--ry-accent) 45%, transparent); }
  .ry-topbar .kw-rg-dock-segments { display: flex; justify-content: center; flex-wrap: wrap; gap: 6px;
    background: transparent; border: 0; padding: 0; }
  .ry-topbar .kw-rg-dock-segment-indicator { display: none; }
  .ry-topbar .kw-rg-dock-segment { padding: 5px 12px; min-height: 29px; color: var(--ry-muted); border: 1px solid transparent;
    border-radius: 9px; font: 600 13px/1.3 var(--ry-font-body); transition: background var(--ry-tempo) var(--ry-ease); }
  .ry-topbar .kw-rg-dock-segment:is(:hover,[aria-selected=true]) { background: var(--ry-raised); color: var(--ry-ink); border-color: var(--ry-line); }
  .ry-workspace .ry-button, .ry-dialog-head button { display: inline-flex; justify-content: center; align-items: center; min-height: 30px;
    border: 1px solid var(--ry-line); border-radius: 9px; background: var(--ry-panel);
    padding: 5px 12px; font: 600 12.5px/1.35 var(--ry-font-body); white-space: nowrap; }
  .ry-workspace .ry-button:hover, .ry-dialog-head button:hover { background-color: var(--ry-raised); }
  .ry-workspace .ry-primary { background: var(--ry-accent); color: var(--ry-accent-ink); border-color: var(--ry-accent); }
  .ry-workspace .ry-primary:hover { filter: brightness(1.04); background-color: var(--ry-accent); }
  html[data-theme=dark][data-palette=flame-obsidian] .ry-workspace .ry-primary {
    color: white; border-color: transparent; background: #d3374b linear-gradient(135deg, #d3374b, #c9153d); }

  .ry-stage { display: grid; grid-template-columns: minmax(0,1.25fr) minmax(0,.95fr); column-gap: var(--ry-gap);
    row-gap: calc(var(--ry-gap) + 6px); grid-template-areas: "intro intro" "palette keyboard" "library library" ". ." "footer footer";
    grid-template-rows: auto auto auto minmax(0,1fr) auto; align-content: start;
    margin-block-start: calc(var(--ry-gap) + 6px); min-height: calc(100vh - 28px); }
  .ry-stage > * { min-width: 0; }
  .ry-stage[data-layout=keymatrix] { grid-template-columns: minmax(0,1fr) minmax(0,1.08fr);
    grid-template-areas: "intro intro" "keyboard palette" "library library" ". ." "footer footer"; }
  .ry-stage[data-layout=compact] { max-width: 1020px; grid-template-columns: minmax(0,1.12fr) minmax(0,1fr); gap: 10px; }
  .ry-intro { grid-area: intro; text-align: center; padding: 10px 0 6px; }
  .ry-kicker { color: var(--ry-signal); font: 500 11px/1.48 var(--ry-font-mono); letter-spacing: .16em; }
  .ry-intro h1 { max-width: 720px; margin: 8px auto 0; font-size: clamp(30px,3.6vw,48px); line-height: 1.08; letter-spacing: -.025em; }

  .ry-panel { min-width: 0; padding: 14px; border: 1px solid var(--ry-line); border-radius: var(--ry-radius);
    background-color: color-mix(in srgb, var(--ry-panel) 92%, var(--ry-bg)); box-shadow: 0 22px 48px -14px rgb(0 0 0 / .37); }
  .ry-palette { grid-area: palette; }
  .ry-search { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border: 1px solid var(--ry-line); border-radius: 10px;
    background-color: color-mix(in srgb, var(--ry-panel) 48%, var(--ry-bg)); }
  .ry-search .ry-keyhint { flex: none; padding: 3px 7px; border-radius: 6px; background: var(--ry-raised);
    color: var(--ry-ink); font: 550 12px/1.4 var(--ry-font-mono); }
  .ry-search input { flex: 1; min-width: 0; border: 0; padding: 0; background: transparent; }
  .ry-search input::placeholder { color: var(--ry-muted); opacity: 1; }
  .ry-count { display: flex; flex: none; gap: 3px; align-items: center; color: var(--ry-muted); font: 11px var(--ry-font-mono); }
  .ry-reel { position: relative; width: 10px; height: 17px; --kw-ink: var(--ry-muted);
    --kw-bg: transparent; --kw-surface: transparent; --kw-border: transparent; --kw-shadow-sm: none; }
  .ry-reel > section { position: absolute; inset: 0; padding: 0 !important; pointer-events: none; }
  .ry-reel > section > header { display: none !important; }
  .ry-reel > section > div { visibility: hidden; }
  .ry-reel .kw-egr-readout { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
    font-size: 11px !important; visibility: visible; }

  .ry-command-columns { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); min-height: 220px; margin-top: 12px; gap: 12px; }
  .ry-results { display: flex; flex-direction: column; gap: 6px; }
  .ry-results button { display: flex; justify-content: space-between; align-items: center; min-height: 32px; gap: 8px; padding: 5px 10px;
    text-align: left; border-radius: 9px; border: 1px solid transparent; color: var(--ry-muted); }
  .ry-results button[aria-pressed=true] { background: color-mix(in srgb, var(--ry-accent) 13%, var(--ry-panel));
    border-color: color-mix(in srgb, var(--ry-accent) 40%, var(--ry-line)); color: var(--ry-ink); }
  .ry-results button:not([aria-pressed=true]):hover, .ry-cards li:hover { background-color: var(--ry-raised); }
  .ry-results strong { font-size: 12.5px; font-weight: 630; }
  .ry-results button > span, .ry-cards li > span { color: var(--ry-signal); font: 500 10.5px var(--ry-font-mono); }
  .ry-results button > span { text-transform: uppercase; }
  .ry-preview { min-width: 0; display: flex; flex-direction: column; justify-content: space-between; align-items: stretch; gap: 10px;
    padding: 14px; border: 1px solid var(--ry-line); border-radius: 10px;
    background-color: color-mix(in srgb, var(--ry-panel) 48%, var(--ry-bg)); }
  .ry-preview code { display: block; overflow-x: auto; padding: 10px; border-radius: 8px; white-space: nowrap;
    font: 500 11.5px/1.45 var(--ry-font-mono); color: var(--ry-ink); background: var(--ry-bg); }
  .ry-meta { color: var(--ry-muted); font-size: 11.5px; }
  .ry-sample, .ry-code-sample { width: 100%; height: 74px; border-radius: 8px; border: 1px solid rgb(255 255 255 / .14); }
  .ry-code-sample { display: grid; place-items: center; background-color: var(--ry-bg);
    background-image: radial-gradient(var(--ry-grid) 1px, transparent 1px); background-size: 7px 7px; color: var(--ry-trace); }
  .ry-code-sample svg { width: 32px; height: 32px; }
  .ry-empty { padding: 12px; font-size: 13px; color: var(--ry-muted); }

  .ry-keyboard { grid-area: keyboard; }
  .ry-panel-head, .ry-directory-tools, .ry-filters, .ry-dialog-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
  .ry-panel-head, .ry-directory-tools, .ry-dialog-head { justify-content: space-between; }
  .ry-panel-head { margin-bottom: 12px; }
  .ry-panel-head h2 { font-size: 14.5px; letter-spacing: -.02em; }
  .ry-key-status { margin-top: 3px; color: var(--ry-signal); font: 500 11.5px/1.45 var(--ry-font-mono); }
  .ry-keybed { display: grid; grid-template-columns: repeat(6,minmax(0,1fr)); gap: 7px 6px; }
  .ry-keybed button { min-width: 0; height: 44px; border: 1px solid var(--ry-line); border-radius: 8px;
    color: var(--ry-muted); background: linear-gradient(to bottom, var(--ry-raised), var(--ry-panel));
    background-color: var(--ry-raised); font: 650 12px var(--ry-font-mono);
    transition: transform var(--ry-tempo) var(--ry-ease), box-shadow var(--ry-tempo) var(--ry-ease); }
  .ry-keybed button[aria-pressed=true] { color: var(--ry-ink); border-color: var(--ry-accent);
    background: linear-gradient(180deg,color-mix(in srgb, var(--ry-accent) 33%, var(--ry-panel)),
      color-mix(in srgb, var(--ry-accent) 15%, var(--ry-panel)));
    background-color: color-mix(in srgb, var(--ry-accent) 23%, var(--ry-panel));
    box-shadow: 0 0 16px color-mix(in srgb, var(--ry-accent) 33%, transparent); }
  .ry-keybed button:active { transform: translateY(2px); }

  .ry-extensions { grid-area: library; }
  .ry-directory-tools h2 { font-size: 13.5px; letter-spacing: -.018em; }
  .ry-filters { gap: 6px; }
  .ry-filters button, .ry-layouts button { padding: 5px 10px; border: 1px solid var(--ry-line); border-radius: 999px;
    color: var(--ry-muted); font-size: 12px; line-height: 1.3; }
  .ry-filters button[aria-pressed=true] { background: var(--ry-accent); color: var(--ry-accent-ink); border-color: var(--ry-accent); font-weight: 700; }
  .ry-cards { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); padding: 0; gap: var(--ry-gap); margin-top: 12px; list-style: none; }
  .ry-cards li { display: grid; align-content: start; gap: 8px; border: 1px solid var(--ry-line);
    background-color: color-mix(in srgb, var(--ry-panel) 57%, var(--ry-bg)); border-radius: 10px; padding: 12px; }
  .ry-cards h3 { font-size: 14px; }
  .ry-cards p { color: var(--ry-muted); font-size: 12px; }
  .ry-cards kbd { color: var(--ry-muted); font: 500 11px var(--ry-font-mono); }

  .ry-footer { grid-area: footer; display: flex; justify-content: flex-end; padding-top: 10px; border-top: 1px solid var(--ry-line); }
  .ry-appearance, .ry-swatches, .ry-layouts { display: flex; flex-wrap: wrap; align-items: center; }
  .ry-appearance { gap: 8px; }
  .ry-swatches { gap: 2px; }
  .ry-swatches button { display: grid; place-items: center; width: 24px; height: 28px; border-radius: 7px; }
  .ry-swatches button[aria-pressed=true] { outline: 1px solid var(--ry-muted); outline-offset: -2px; }
  .ry-swatches i { display: block; width: 11px; height: 11px; border-radius: 50%; box-shadow: 0 0 0 1px var(--ry-line); }
  .ry-appearance .ry-theme { width: 30px; height: 30px; display: grid; place-items: center; border: 1px solid var(--ry-line); border-radius: 6px; }
  .ry-appearance .ry-theme:hover { background: var(--ry-raised); }
  .ry-theme svg { width: 16px; height: 16px; }
  .ry-layouts { border: 1px solid var(--ry-line); border-radius: 7px; padding: 2px; background: var(--ry-panel); }
  .ry-layouts button { padding: 5px 8px; border: 0; border-radius: 4px; }
  .ry-layouts button[aria-pressed=true] { background: var(--ry-raised); color: var(--ry-ink); }

  .ry-dialog { width: min(440px, calc(100% - 36px)); max-height: calc(100dvh - 40px); padding: 24px; margin: auto;
    border: 1px solid var(--ry-line); border-radius: var(--ry-radius); color: var(--ry-ink); background: var(--ry-panel);
    box-shadow: 0 20px 90px var(--ry-shadow); }
  .ry-dialog::backdrop { background: rgb(5 5 8 / .67); }
  .ry-dialog-head { margin-bottom: 20px; }
  .ry-dialog-head h2 { font-size: 22px; }
  .ry-bindings { display: grid; gap: 8px; }
  .ry-bindings button { display: flex; align-items: center; justify-content: space-between; gap: 10px; text-align: left;
    padding: 14px; background: var(--ry-raised); border: 1px solid var(--ry-line); border-radius: 7px; }
  .ry-bindings button[aria-pressed=true] { border-color: var(--ry-signal); }
  .ry-bindings kbd { color: var(--ry-signal); }
  .ry-toast { max-width: min(100% - 32px, var(--ry-measure)); margin-inline: auto; color: var(--ry-signal); font: 550 12px var(--ry-font-mono); }
  .ry-toast:not(:empty) { padding: 10px 12px; border-inline-start: 2px solid var(--ry-accent); background: var(--ry-panel); }

  @media (max-width: 960px) {
    .ry-stage,.ry-stage[data-layout=keymatrix],.ry-stage[data-layout=compact] {
      grid-template-columns: minmax(0,1fr); grid-template-areas: "intro" "palette" "keyboard" "library" "footer";
      grid-template-rows: none; min-height: 0;
    }
    .ry-stage[data-layout=keymatrix] { grid-template-areas: "intro" "keyboard" "palette" "library" "footer"; }
    .ry-stage[data-layout=compact] { grid-template-areas: "intro" "palette" "library" "keyboard" "footer"; }
    .ry-cards { grid-template-columns: repeat(2,minmax(0,1fr)); }
  }
  @media (max-width: 700px) {
    .ry-workspace { padding-top: 12px; }
    .ry-topbar { grid-template-columns: minmax(0,1fr); gap: 8px; }
    .ry-topbar .kw-rg-dock-segments { justify-content: start; gap: 4px; }
    .ry-topbar .kw-rg-dock-segment { padding-inline: 7px; }
    .ry-command-columns { grid-template-columns: minmax(0,1fr); }
    .ry-preview { min-height: 170px; }
    .ry-keybed button { height: 38px; }
  }
}
@layer patch-eu {}
@layer locked-eu-guard {
  .ry-workspace [data-kaiwu-active="true"] { outline: 2px solid var(--ry-signal); outline-offset: -2px; }
  .ry-workspace[data-reduced-motion=true] *, .ry-workspace[data-reduced-motion=true] *::after {
    transition: none; animation: none; scroll-behavior: auto; }
  .ry-workspace[data-low-gpu=true] :is(article, dialog, .ry-panel) { box-shadow: none; }
  @media (prefers-reduced-motion: reduce) {
    .ry-workspace *, .ry-workspace *::after { transition: none; animation: none; scroll-behavior: auto; }
  }
}
`;
