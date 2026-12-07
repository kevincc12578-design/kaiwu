import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { WEEKSYNC_THEME_CSS } from './weeksync-theme.js';

export const WEEKSYNC_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;

@layer reset {
  html, body { margin: 0; min-height: 100%; }
  .ws-workspace, .ws-workspace *, .ws-workspace *::before, .ws-workspace *::after { box-sizing: border-box; }
  .ws-workspace :where(h1, h2, h3, p, ul, ol, figure, blockquote) { margin: 0; }
  .ws-workspace :where(ul, ol) { list-style: none; padding: 0; }
  .ws-workspace :where(button, select, input, textarea) { color: inherit; font: inherit; }
  .ws-workspace :where(button, select, summary, input[type=range]) { cursor: pointer; }
}

${WEEKSYNC_THEME_CSS}

@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}


  .ws-workspace {
    --kw-bg: var(--ws-inset);
    --kw-surface: var(--ws-surface);
    --kw-surface-elevated: var(--ws-tint);
    --kw-border: var(--ws-line);
    --kw-ink: var(--ws-ink);
    --kw-ink-muted: var(--ws-muted);
    --kw-accent: var(--ws-accent);
    --kw-accent-ink: var(--ws-on-primary);
    --kw-font-sans: var(--ws-font-sans);
    --kw-font-mono: var(--ws-font-mono);
    --kw-radius-md: 7px;
    --kw-radius-lg: var(--ws-radius);
    --kw-shadow-sm: none;
    --kw-dock-active-bg: var(--ws-tint);
    --kw-dock-active-ink: var(--ws-ink);
    --kw-dock-active-border: var(--ws-ink);
    --kw-dock-hover-bg: var(--ws-inset);
    --kw-dock-focus-ring: var(--ws-accent);
    --kw-dock-backplate-bg: transparent;
    --kw-dock-dur: var(--ws-duration);
    display: grid;
    grid-template-columns: var(--ws-rail) minmax(0, 1fr);
    min-height: 100vh;
    color: var(--ws-ink);
    background: var(--ws-bg);
    font: 14px/1.45 var(--ws-font-sans);
    overflow-wrap: anywhere;
  }
  .ws-workspace [hidden] { display: none; }
  .ws-skip { position: fixed; inset: 2px auto auto 14px; z-index: 6; transform: translateY(-150%); padding: 8px 12px; background: var(--ws-surface); color: var(--ws-ink); }
  .ws-skip:focus { transform: none; }

  .ws-workspace .ws-rail {
    --kw-dock-w-collapsed: var(--ws-rail);
    --kw-dock-bg: color-mix(in srgb, var(--ws-bg), var(--ws-ink) 5%);
    --kw-dock-low-gpu-bg: var(--kw-dock-bg);
    --kw-dock-shadow: none;
    --kw-dock-tip-bg: var(--ws-ink);
    --kw-dock-tip-ink: var(--ws-surface);
    position: relative;
    z-index: 2;
    width: var(--ws-rail);
    padding: 16px 8px;
    gap: 16px;
    border: 0;
    border-inline-end: 1px dotted #9b978c;
    border-radius: 0;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
  .ws-brand { width: 42px; height: 42px; margin-inline: auto; display: grid; place-items: center; border: 1px solid var(--ws-line); border-radius: 50%; background: var(--ws-surface); font: 700 14px var(--ws-font-display); }
  .ws-rail .kw-rg-dock-group { gap: 10px; justify-items: center; }
  .ws-rail[data-dock-mode] .kw-rg-dock-route { flex-direction: column; gap: 2px; width: 54px; min-width: 0; height: 44px; padding: 6px 3px; border: 1px dotted #a4a095; background: var(--ws-surface); transition-property: border-color; }
  .ws-rail[data-dock-mode] .kw-rg-dock-route[aria-current=page], .ws-rail[data-dock-mode] .kw-rg-dock-route:hover { border: 1px solid var(--ws-ink); background: var(--ws-tint); }
  .ws-rail .kw-rg-dock-icon { flex: none; width: auto; height: auto; font: 700 11px var(--ws-font-mono); }
  .ws-rail[data-dock-mode] .kw-rg-dock-label { display: block; flex: none; font: 10px var(--ws-font-sans); }
  .ws-rail-load { display: grid; justify-items: center; gap: 4px; font: 11px var(--ws-font-mono); }
  .ws-rail-load::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--ws-positive); }

  .ws-stage { min-width: 0; height: 100vh; overflow: auto; }
  .ws-content { min-height: 100%; padding: 24px 28px 40px; }
  .ws-hero { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: var(--ws-gap); margin-bottom: 20px; }
  .ws-heading h1 { margin: 6px 0 8px; font: 400 clamp(1.7rem, 3vw, 2.25rem)/1.1 var(--ws-font-display); letter-spacing: -.02em; }
  .ws-heading p { max-width: 440px; color: var(--ws-muted); }
  .ws-caption { color: var(--ws-muted); font: 11px/1.45 var(--ws-font-mono); letter-spacing: .09em; text-transform: uppercase; }
  .ws-collaborators { display: flex; flex-wrap: wrap; gap: 8px; }
  .ws-collaborators span { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border: 1px solid var(--ws-line); border-radius: 999px; background: var(--ws-surface); font-size: 12px; }
  .ws-collaborators span::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: var(--ws-positive); }
  .ws-collaborators span:nth-child(2)::before { background: #c89d54; }
  .ws-collaborators span:nth-child(3)::before { background: #6b7280; }

  .ws-board {
    position: relative;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-areas: "head head" "planner planner" "capacity capacity";
    gap: var(--ws-gap);
    padding: 18px 20px;
    background: var(--ws-surface);
    border: 1px solid var(--ws-line);
    border-radius: var(--ws-radius);
    box-shadow: 0 10px 28px rgb(43 42 39 / .08);
  }
  .ws-stage[data-layout=days] .ws-board { grid-template: "head head" "planner capacity" / minmax(0, 1fr) minmax(210px, .32fr); }
  .ws-stage[data-layout=compact] .ws-board { grid-template-areas: "head head" "capacity capacity" "planner planner"; }
  .ws-stage[data-route=team] .ws-board { grid-template-areas: "head head" "sheet capacity"; }
  .ws-stage[data-route=notes] .ws-board { grid-template-areas: "head head" "sheet sheet"; }
  .ws-topbar { grid-area: head; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; padding-bottom: 14px; border-bottom: 1px dotted var(--ws-muted); }
  .ws-week-title { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
  .ws-week-title h2, .ws-route-sheet > h2 { font: 400 22px/1.35 var(--ws-font-display); }
  .ws-try { padding: 3px 10px; border-radius: 999px; background: var(--ws-primary); color: var(--ws-on-primary); font: 700 11px/1.45 var(--ws-font-sans); letter-spacing: .04em; }
  .ws-workspace[data-palette=oat-cream][data-theme=light] .ws-try { background: var(--ws-positive); color: var(--ws-ink); }
  .ws-week-hint { color: var(--ws-muted); font: 11px var(--ws-font-mono); }
  .ws-planner { grid-area: planner; min-width: 0; }
  .ws-switch .kw-rg-dock-segments { --kw-dock-segment-bg: var(--ws-surface); --kw-dock-hover-bg: var(--ws-bg); border-radius: 9px; font: 600 12px/1.3 var(--ws-font-sans); }
  .ws-switch .kw-rg-dock-segment { min-height: 24px; padding: 4px 12px; }
  @media (min-width: 1001px) {
    .ws-stage:is([data-route=days],[data-route=weeks]) .ws-week-title { max-width: calc(100% - 264px); }
    .ws-switch { position: absolute; inset: 18px 151px auto auto; }
  }
  .ws-card-head, .ws-toolbar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; }
  .ws-toolbar { margin-top: var(--ws-gap); }
  .ws-appearance, .ws-layouts, .ws-palettes, .ws-filters { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
  .ws-stage :where(button:not(.kw-rg-dock-segment)), .ws-dialog button {
    max-width: 100%; min-height: 30px; padding: 6px 14px; border: 1px solid var(--ws-line); border-radius: 8px;
    color: var(--ws-ink); background: var(--ws-surface); font: 600 12px/1.35 var(--ws-font-sans);
    transition: border-color var(--ws-duration) var(--ws-ease);
  }
  .ws-stage :where(button:not(:disabled)):hover, .ws-dialog button:hover { border-color: var(--ws-accent); }
  .ws-workspace .ws-primary, .ws-filters button[aria-pressed=true], .ws-day-picker button[aria-pressed=true] { color: var(--ws-on-primary); background: var(--ws-primary); border-color: var(--ws-primary); }
  .ws-filters button { min-height: 26px; padding: 4px 12px; border-radius: 999px; background: var(--ws-tint); color: var(--ws-muted); font-weight: 400; }
  .ws-page-footer { display: flex; justify-content: flex-end; padding: 10px 28px 14px; border-top: 1px solid var(--ws-line); }
  .ws-layouts button, .ws-mode, .ws-palettes button { display: grid; place-items: center; width: 30px; min-height: 30px; padding: 3px; background: transparent; }
  .ws-layouts button[aria-pressed=true], .ws-palettes button[aria-pressed=true] { border-color: var(--ws-accent); background: var(--ws-surface); }
  .ws-palettes button { border-radius: 50%; }
  .ws-palettes i { width: 13px; height: 13px; border-radius: 50%; }

  .ws-grid { border: 1px solid var(--ws-line); border-radius: 10px; background: var(--ws-surface); }
  .ws-grid-head, .ws-row { display: grid; grid-template-columns: 155px repeat(5, minmax(0, 1fr)) 145px; }
  .ws-grid[data-daily=true] :is(.ws-grid-head,.ws-row) { grid-template-columns: minmax(104px,.8fr) minmax(0,1.9fr) minmax(98px,.7fr); }
  .ws-grid-head { border-radius: 10px 10px 0 0; background: var(--ws-tint); color: var(--ws-muted); }
  .ws-grid-head > span { min-width: 0; padding: 10px 12px; border-inline-end: 1px dotted var(--ws-line); font: 11px/1.45 var(--ws-font-mono); }
  .ws-grid-head > span:last-child { border: 0; }
  .ws-row { border-top: 1px solid var(--ws-line); }
  .ws-row > div { min-width: 0; padding: 8px; }
  .ws-row .ws-member, .ws-row .ws-load { padding: 12px; }
  .ws-member, .ws-load { display: grid; align-content: center; gap: 3px; }
  .ws-member h3 { font-size: 13px; }
  .ws-member p, .ws-load span { color: var(--ws-muted); font-size: 11px; }
  .ws-day, .ws-load { border-inline-start: 1px dotted var(--ws-line); }
  .ws-day { display: flex; flex-direction: column; gap: 6px; min-height: 92px; }
  .ws-day-label { display: none; }
  .ws-block { display: flex; align-items: center; justify-content: space-between; gap: 6px; border: 1px solid color-mix(in srgb, var(--ws-positive) 60%, var(--ws-line)); border-radius: 7px; padding: 6px 8px; background: color-mix(in srgb, var(--ws-positive) 18%, var(--ws-surface)); font-size: 11px; }
  .ws-block[data-project=Core] { border-color: color-mix(in srgb, #c89d54 55%, var(--ws-line)); background: color-mix(in srgb, #c89d54 18%, var(--ws-surface)); }
  .ws-block[data-project=Design] { border-color: color-mix(in srgb, #7993c5 45%, var(--ws-line)); background: color-mix(in srgb, #7993c5 17%, var(--ws-surface)); }
  .ws-block > div { min-width: 0; }
  .ws-block strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
  .ws-block span { display: block; font: 10px/1.45 var(--ws-font-mono); color: var(--ws-muted); }
  .ws-stage .ws-block button { flex: none; min-height: 20px; padding: 0 4px; border: 0; color: var(--ws-muted); background: transparent; font-size: 13px; }
  .ws-stage .ws-add { width: 100%; margin-top: auto; border: 1px dashed var(--ws-line); min-height: 20px; padding: 2px 4px; color: var(--ws-muted); font: 11px/1.2 var(--ws-font-sans); }
  .ws-load { gap: 6px; background: var(--ws-inset); }
  .ws-load strong { font: 700 12px/1.3 var(--ws-font-mono); }
  .ws-load progress { display: block; width: 100%; height: 7px; border: 0; border-radius: 999px; overflow: hidden; background: var(--ws-line); color: var(--ws-positive); }
  .ws-load progress::-webkit-progress-bar { background: var(--ws-line); }
  .ws-load progress::-webkit-progress-value { background: currentColor; }
  .ws-load progress::-moz-progress-bar { background: currentColor; }
  .ws-load[data-overload=true] :is(strong,span,progress) { color: var(--ws-warning); }
  .ws-row:last-child .ws-load { border-end-end-radius: 9px; }

  .ws-capacity { grid-area: capacity; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--ws-gap); align-content: start; }
  .ws-stage:is([data-layout=days],[data-route=team]) .ws-capacity { grid-template-columns: minmax(0, 1fr); }
  .ws-kpi { min-width: 0; display: flex; flex-direction: column; gap: 4px; padding: 14px 16px; border: 1px solid var(--ws-line); border-radius: 10px; background: var(--ws-inset); }
  .ws-kpi h3 { color: var(--ws-muted); text-transform: uppercase; letter-spacing: .08em; font: 10px var(--ws-font-mono); }
  .ws-kpi > strong { font: 400 22px/1.45 var(--ws-font-display); }
  .ws-kpi > p { color: var(--ws-muted); font-size: 12px; }
  .ws-committed [data-glyph-value] { --kw-border: transparent; --kw-surface: transparent; --kw-bg: transparent; padding: 0 !important; gap: 4px !important; }
  .ws-committed [data-glyph-value] > header > span { font: 10px var(--ws-font-mono) !important; text-transform: uppercase; }
  .ws-committed [data-glyph-value] > div { justify-content: flex-start !important; min-height: 0 !important; padding: 0 !important; border: 0 !important; }
  .ws-committed .kw-egr-readout { font: 400 22px/1.45 var(--ws-font-display) !important; letter-spacing: normal !important; }
  .ws-committed .kw-egr-readout::after { content: var(--ws-capacity-label); white-space: pre; }
  .ws-day-picker { display: flex; gap: 5px; flex-wrap: wrap; margin-bottom: 14px; }
  .ws-route-sheet { grid-area: sheet; min-width: 0; }
  .ws-team-list li { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 14px 0; border-bottom: 1px solid var(--ws-line); }
  .ws-team-list .ws-load { padding-inline-start: 12px; }
  .ws-team-list p { color: var(--ws-muted); }
  .ws-route-sheet details { margin-top: 14px; border-top: 1px solid var(--ws-line); padding-top: 12px; }
  .ws-route-sheet details li { padding-block: 6px; }
  .ws-route-sheet li > span { color: var(--ws-muted); font: 11px var(--ws-font-mono); }

  @media (max-width: 1000px) {
    .ws-stage[data-layout] .ws-board { grid-template: "head" "planner" "capacity" / minmax(0, 1fr); }
    .ws-stage:is([data-layout=days],[data-layout=compact]) .ws-board { grid-template-areas: "head" "capacity" "planner"; }
    .ws-stage[data-route=team] .ws-board { grid-template-areas: "head" "sheet" "capacity"; }
    .ws-stage[data-route=notes] .ws-board { grid-template-areas: "head" "sheet"; }
    .ws-stage:is([data-layout=days],[data-route=team]) .ws-capacity { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .ws-switch { margin-bottom: 12px; }
    .ws-grid-head { display: none; }
    .ws-grid .ws-row { grid-template-columns: repeat(5, minmax(0, 1fr)); }
    .ws-grid[data-daily=true] .ws-row { grid-template-columns: minmax(0, 1fr); }
    .ws-row .ws-member, .ws-row .ws-load { grid-column: 1 / -1; display: flex; align-items: center; flex-wrap: wrap; gap: 9px; }
    .ws-row .ws-member { border-bottom: 1px solid var(--ws-line); }
    .ws-row .ws-load { border-inline-start: 0; }
    .ws-row .ws-load progress { width: min(160px, 40%); }
    .ws-day-label { display: block; color: var(--ws-muted); font: 11px var(--ws-font-mono); }
  }
  @media (max-width: 740px) {
    .ws-workspace { grid-template-columns: minmax(0, 1fr); }
    .ws-workspace .ws-rail { width: 100%; flex-flow: row nowrap; justify-content: center; padding: 8px 10px; border: 0; border-bottom: 1px dotted var(--ws-line); }
    .ws-rail :is(.kw-rg-dock-header, .kw-rg-dock-footer) { display: none; }
    .ws-rail .kw-rg-dock-nav { flex: 0 1 auto; overflow: visible; }
    .ws-rail .kw-rg-dock-group { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .ws-stage { height: auto; overflow: visible; }
    .ws-content { min-height: 100vh; padding: 14px 12px 28px; }
    .ws-board, .ws-page-footer { padding-inline: 12px; }
  }
  @media (max-width: 600px) {
    .ws-grid .ws-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .ws-grid[data-daily=true] .ws-row { grid-template-columns: minmax(0, 1fr); }
    .ws-day { border: 0; border-bottom: 1px solid var(--ws-line); }
    .ws-day:nth-child(odd) { border-inline-start: 1px dotted var(--ws-line); }
    .ws-stage[data-layout] .ws-capacity { grid-template-columns: minmax(0, 1fr); }
  }

  .ws-dialog { width: min(430px, calc(100% - 28px)); max-height: 88vh; padding: 22px; border: 1px solid var(--ws-line); border-radius: var(--ws-radius); background: var(--ws-surface); color: var(--ws-ink); font: inherit; }
  .ws-dialog::backdrop { background-color: rgb(19 18 20 / .58); }
  .ws-dialog form { display: grid; gap: 13px; margin-top: 20px; }
  .ws-dialog label { display: grid; align-content: start; gap: 5px; min-width: 0; color: var(--ws-muted); font-size: 13px; font-weight: 650; }
  .ws-dialog :is(input, select, textarea) { display: block; width: 100%; min-width: 0; padding: 9px; border: 1px solid var(--ws-line); border-radius: 5px; background: var(--ws-inset); color: var(--ws-ink); }
  .ws-dialog textarea { resize: vertical; }
  .ws-form-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .ws-toast { position: fixed; z-index: 5; inset: auto 18px 18px auto; max-width: calc(100% - 36px); border-radius: 7px; background: var(--ws-surface); color: var(--ws-ink); }
  .ws-toast[data-state=open] { padding: 9px 14px; border: 1px solid var(--ws-line); box-shadow: 0 4px 15px #0002; }
  .ws-workspace button:disabled { color: var(--ws-muted); cursor: default; }

  @media (prefers-reduced-motion: reduce) {
    .ws-workspace *, .ws-workspace *::before, .ws-workspace *::after { transition: none; animation: none; scroll-behavior: auto; }
  }
  .ws-workspace[data-reduced-motion=true] *, .ws-workspace[data-reduced-motion=true] *::before, .ws-workspace[data-reduced-motion=true] *::after { animation: none; transition: none; }
}
@layer locked-eu-guard {
  .ws-workspace [data-kaiwu-active=true] { outline: 2px solid var(--ws-accent); outline-offset: -2px; }
  .ws-workspace :is(button, a, input, select, textarea, summary):focus-visible { outline: 2px solid var(--ws-accent); outline-offset: 2px; }
}
`;
