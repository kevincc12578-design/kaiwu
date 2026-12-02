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
    --kw-accent: var(--ws-primary);
    --kw-accent-ink: var(--ws-on-primary);
    --kw-font-sans: var(--ws-font-sans);
    --kw-font-mono: var(--ws-font-mono);
    --kw-radius-sm: 4px;
    --kw-radius-md: 6px;
    --kw-radius-lg: var(--ws-radius);
    --kw-shadow-sm: none;
    --kw-dock-active-bg: var(--ws-tint);
    --kw-dock-active-ink: var(--ws-accent);
    --kw-dock-active-border: var(--ws-accent);
    --kw-dock-hover-bg: var(--ws-inset);
    --kw-dock-focus-ring: var(--ws-accent);
    --kw-dock-backplate-bg: var(--ws-tint);
    --kw-dock-segment-bg: var(--ws-inset);
    --kw-dock-dur: var(--ws-duration);
    position: relative;
    display: grid;
    grid-template-columns: var(--ws-rail) minmax(0, 1fr);
    align-items: start;
    align-content: start;
    gap: var(--ws-gap);
    width: 100%;
    min-height: 100vh;
    padding: clamp(12px, 1.7vw, 26px);
    color: var(--ws-ink);
    background-color: var(--ws-bg);
    font: 450 14px/1.45 var(--ws-font-sans);
    overflow-wrap: anywhere;
  }
  .ws-workspace [hidden] { display: none; }
  .ws-skip { position: absolute; inset: 2px auto auto 10px; z-index: 6; transform: translateY(-150%); padding: 8px 12px; background: var(--ws-surface); color: var(--ws-ink); }
  .ws-skip:focus { transform: none; }
  .ws-workspace .ws-rail {
    --kw-dock-w-collapsed: var(--ws-rail);
    --kw-dock-bg: var(--ws-surface);
    --kw-dock-low-gpu-bg: var(--ws-surface);
    --kw-dock-radius: var(--ws-radius);
    --kw-dock-shadow: none;
    --kw-dock-tip-bg: var(--ws-ink);
    --kw-dock-tip-ink: var(--ws-surface);
    position: sticky; top: 14px; z-index: 3; align-items: stretch; gap: 16px;
    width: var(--ws-rail); padding: 7px; backdrop-filter: none;
  }
  .ws-brand { width: 38px; height: 38px; margin: 2px auto; display: grid; place-items: center; color: var(--ws-on-primary); background-color: var(--ws-primary); font: 700 23px/1 var(--ws-font-display); }
  .ws-rail .kw-rg-dock-route { min-width: 0; min-height: 42px; }
  .ws-stage { min-width: 0; display: grid; align-content: start; align-items: stretch; gap: var(--ws-gap); }
  .ws-stage > *, .ws-card-head > *, .ws-workspace figure { min-width: 0; }
  .ws-topbar {
    grid-area: head; display: flex; justify-content: space-between; align-items: center; gap: 12px;
    min-height: 61px; padding: 7px 15px; color: var(--ws-ink); background-color: var(--ws-surface);
    border: 1px solid var(--ws-line); border-radius: var(--ws-radius);
  }
  .ws-heading { flex: 1 1 auto; min-width: 0; }
  .ws-heading h1 { font: 700 clamp(19px, 1.75vw, 26px)/1.08 var(--ws-font-display); letter-spacing: -.045em; }
  .ws-heading p, .ws-workspace .ws-caption { font-size: 12px; color: var(--ws-muted); }
  .ws-workspace .ws-caption { font: 650 11px/1.4 var(--ws-font-mono); letter-spacing: .075em; text-transform: uppercase; }
  .ws-card-head, .ws-toolbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
  .ws-appearance, .ws-layouts, .ws-palettes, .ws-filters { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; }
  .ws-appearance { gap: 9px; }
  .ws-stage :where(button:not(.kw-rg-dock-segment)), .ws-dialog button {
    min-height: 32px; padding: 6px 10px; max-width: 100%; border: 1px solid var(--ws-line); border-radius: 6px;
    background-color: var(--ws-inset); color: var(--ws-ink); font: 600 12px/1.35 var(--ws-font-sans);
    transition: border-color var(--ws-duration) var(--ws-ease);
  }
  .ws-stage :where(button:not(:disabled)):hover, .ws-dialog button:hover { border-color: var(--ws-accent); }
  .ws-workspace .ws-primary { padding-inline: 14px; color: var(--ws-on-primary); background-color: var(--ws-primary); border-color: var(--ws-primary); }
  .ws-palettes button, .ws-layouts button, .ws-mode { display: grid; place-items: center; }
  .ws-layouts { gap: 1px; }
  .ws-layouts button, .ws-mode { width: 30px; min-height: 30px; padding: 4px; background-color: transparent; }
  .ws-layouts button[aria-pressed=true], .ws-filters button[aria-pressed=true] { border-color: var(--ws-accent); background: var(--ws-tint); color: var(--ws-accent); }
  .ws-palettes { gap: 0; }
  .ws-palettes button { width: 25px; min-height: 25px; padding: 4px; border: 1px solid transparent; border-radius: 50%; background: transparent; }
  .ws-palettes button[aria-pressed=true] { border-color: var(--ws-ink); }
  .ws-palettes i { display: block; width: 13px; height: 13px; border-radius: 50%; }
  .ws-workspace [data-glyph-value] > header > span:last-child { display: none; }
  .ws-workspace [data-glyph-value] { min-width: 0; }
  .ws-workspace h2 { font: 650 clamp(22px, 2.2vw, 33px)/1.12 var(--ws-font-display); letter-spacing: -.045em; }
  .ws-workspace h3 { font-size: 15px; line-height: 1.3; }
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
  @media (max-width: 1100px) {
    .ws-topbar { flex-wrap: wrap; justify-content: flex-start; }
    .ws-heading { flex: 1 1 190px; }
  }
  @media (max-width: 740px) {
    .ws-workspace { grid-template-columns: minmax(0,1fr); gap: 9px; padding: 9px; }
    .ws-workspace .ws-rail { position: static; display: flex; width: 100%; flex-flow: row nowrap; align-items: center; padding: 3px 8px; gap: 12px; }
    .ws-brand { width: 31px; height: 31px; }
    .ws-rail .kw-rg-dock-nav { display: block; flex: 1 1 auto; overflow: visible; }
    .ws-rail .kw-rg-dock-group { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); }
    .ws-rail .kw-rg-dock-route { width: 100%; min-height: 35px; }
    .ws-stage { gap: 10px; }
    .ws-topbar { padding: 11px; gap: 8px; }
    .ws-heading { flex-basis: 100%; }
    .ws-appearance { flex-wrap: wrap; gap: 5px; }
  }

  .ws-workspace { background-image: repeating-linear-gradient(0deg, transparent 0 23px, color-mix(in srgb, var(--ws-line) 24%, transparent) 23px 24px); }
  .ws-brand { border-radius: 7px 7px 11px 7px; font-family: var(--ws-font-display); }
  .ws-stage { grid-template-columns: repeat(2,minmax(0,1fr)); grid-template-areas: "head head" "planner planner" "capacity capacity"; }
  .ws-stage[data-layout=days] { grid-template-columns: minmax(0,1fr) minmax(210px,.32fr); grid-template-areas: "head head" "planner capacity"; }
  .ws-stage[data-layout=compact] { grid-template-areas: "head head" "capacity capacity" "planner planner"; }
  .ws-stage[data-route=team] { grid-template-areas: "head head" "sheet capacity"; }
  .ws-stage[data-route=notes] { grid-template-areas: "head head" "sheet sheet"; }
  .ws-topbar { border-block-end: 2px solid var(--ws-accent); }
  .ws-heading h1 { font-weight: 600; }
  .ws-paper, .ws-kpi { background-color: var(--ws-surface); border: 1px solid var(--ws-line); border-radius: var(--ws-radius); }
  .ws-paper { padding: clamp(16px, 1.9vw, 28px); }
  .ws-planner { grid-area: planner; }
  .ws-planner .ws-card-head h2, .ws-route-sheet > h2 { font-size: clamp(27px, 3vw, 44px); font-weight: 550; }
  .ws-card-head .kw-rg-dock-segments { --kw-dock-segment-bg: var(--ws-tint); --kw-dock-active-ink: var(--ws-accent); }
  .ws-toolbar { margin: 17px 0 12px; }
  .ws-filters button { border-radius: 15px; }
  .ws-filters button[data-filter]:not([data-filter=All])::before { display: inline-block; content: ''; width: 7px; height: 7px; border-radius: 50%; margin-inline-end: 5px; background-color: var(--ws-accent); }
  .ws-filters button[data-filter=Core]::before { background-color: var(--ws-muted); }
  .ws-filters button[data-filter=Design]::before { background-color: var(--ws-warning); }
  .ws-grid { border: 1px solid var(--ws-line); border-radius: 5px; background-color: var(--ws-inset); }
  .ws-grid-head, .ws-row { display: grid; grid-template-columns: minmax(104px,1fr) repeat(5,minmax(0,1fr)) minmax(85px,.8fr); }
  .ws-grid[data-daily=true] :is(.ws-grid-head,.ws-row) { grid-template-columns: minmax(104px,.8fr) minmax(0,1.9fr) minmax(98px,.7fr); }
  .ws-grid-head { padding: 6px 0; border-radius: 5px 5px 0 0; background-color: var(--ws-tint); }
  .ws-grid-head > span { min-width: 0; padding: 4px 9px; font: 650 11px/1.4 var(--ws-font-mono); }
  .ws-row { border-block-start: 1px solid var(--ws-line); background-color: var(--ws-surface); }
  .ws-row:last-child { border-radius: 0 0 5px 5px; }
  .ws-row > div { min-width: 0; padding: 10px 7px; }
  .ws-member { display: flex; align-items: flex-start; gap: 7px; flex-wrap: wrap; }
  .ws-member i { display: grid; place-items: center; flex: 0 0 28px; height: 28px; border-radius: 50%; border: 1px solid var(--ws-line); font: 650 10px var(--ws-font-mono); color: var(--ws-accent); background-color: var(--ws-tint); }
  .ws-member h3 { font-size: 13px; }
  .ws-member p, .ws-load span { color: var(--ws-muted); font-size: 11px; }
  .ws-day, .ws-load { border-inline-start: 1px solid var(--ws-line); }
  .ws-day { display: flex; flex-direction: column; align-items: stretch; gap: 5px; }
  .ws-day-label { display: none; }
  .ws-block { display: flex; align-items: flex-start; justify-content: space-between; gap: 3px; border-radius: 5px; border-inline-start: 3px solid var(--ws-positive); padding: 7px 4px 7px 7px; background-color: var(--ws-tint); }
  .ws-block[data-project=Core] { border-inline-start-color: var(--ws-muted); background-color: var(--ws-inset); }
  .ws-block[data-project=Design] { border-inline-start-color: var(--ws-warning); background-color: color-mix(in srgb,var(--ws-warning) 6%,var(--ws-surface)); }
  .ws-block strong, .ws-block span { display: block; }
  .ws-block strong { font-size: 13px; line-height: 1.25; font-weight: 650; }
  .ws-block span { margin-top: 4px; font: 600 10px/1.4 var(--ws-font-mono); color: var(--ws-muted); }
  .ws-stage .ws-block button { flex: 0 0 22px; width: 22px; min-height: 24px; padding: 0; color: var(--ws-ink); border-color: transparent; background: transparent; font-size: 16px; }
  .ws-stage .ws-add { width: 100%; background: var(--ws-surface); border: 1px dashed var(--ws-line); min-height: 26px; padding: 3px 4px; font-size: 11px; color: var(--ws-muted); }
  .ws-load { display: grid; align-content: center; gap: 5px; }
  .ws-load strong { font: 650 12px/1.3 var(--ws-font-mono); }
  .ws-load progress { display: block; width: 100%; height: 7px; accent-color: var(--ws-positive); }
  .ws-load[data-overload=true] :is(strong,span) { color: var(--ws-warning); }
  .ws-load[data-overload=true] progress { accent-color: var(--ws-warning); }
  .ws-capacity { grid-area: capacity; display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 12px; align-content: start; }
  .ws-kpi { min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 10px; padding: 19px; }
  .ws-kpi h3 { color: var(--ws-muted); text-transform: uppercase; letter-spacing: .07em; font: 650 11px var(--ws-font-mono); }
  .ws-kpi > strong { font: 550 clamp(30px,3vw,45px)/1.1 var(--ws-font-display); }
  .ws-kpi > p { color: var(--ws-muted); font-size: 12px; }
  .ws-committed { padding: 4px 12px 12px; gap: 0; }
  .ws-committed [data-glyph-value] { --kw-bg: var(--ws-inset); --kw-border: transparent; }
  .ws-committed > p { margin-inline: 14px; }
  .ws-stage:is([data-layout=days],[data-route=team]) .ws-capacity { grid-template-columns: minmax(0,1fr); }
  .ws-stage[data-layout=compact] .ws-paper { padding-block: 14px; }
  .ws-day-picker { display: flex; gap: 5px; flex-wrap: wrap; margin-top: 16px; }
  .ws-day-picker [aria-pressed=true] { color: var(--ws-on-primary); background-color: var(--ws-primary); }
  .ws-route-sheet { grid-area: sheet; }
  .ws-team-list li { display: grid; grid-template-columns: 1fr 1fr; padding: 14px 0; border-bottom: 1px solid var(--ws-line); }
  .ws-team-list .ws-load { padding-inline-start: 12px; }
  .ws-team-list p { color: var(--ws-muted); }
  .ws-route-sheet details { margin-top: 14px; border-top: 1px solid var(--ws-line); padding-top: 12px; }
  .ws-route-sheet summary { font-weight: 650; }
  .ws-route-sheet details li { padding-block: 6px; }
  .ws-route-sheet li > span { color: var(--ws-muted); font: 11px var(--ws-font-mono); }
  @media (max-width: 990px) {
    .ws-stage[data-layout] { grid-template-columns: minmax(0,1fr); grid-template-areas: "head" "planner" "capacity"; }
    .ws-stage[data-layout=days], .ws-stage[data-layout=compact] { grid-template-areas: "head" "capacity" "planner"; }
    .ws-stage[data-route=team] { grid-template-areas: "head" "sheet" "capacity"; }
    .ws-stage[data-route=notes] { grid-template-areas: "head" "sheet"; }
    .ws-stage:is([data-layout=days],[data-route=team]) .ws-capacity { grid-template-columns: repeat(3,minmax(0,1fr)); }
    .ws-grid-head { display: none; }
    .ws-grid .ws-row { grid-template-columns: repeat(5,minmax(0,1fr)); }
    .ws-grid[data-daily=true] .ws-row { grid-template-columns: minmax(0,1fr); }
    .ws-row .ws-member { grid-column: 1 / -1; align-items: center; border-bottom: 1px solid var(--ws-line); }
    .ws-row .ws-member > div { display: flex; gap: 9px; align-items: baseline; flex-wrap: wrap; }
    .ws-day-label { display: block; color: var(--ws-muted); font: 600 10px/1.4 var(--ws-font-mono); }
    .ws-row .ws-load { grid-column: 1 / -1; display: flex; align-items: center; flex-wrap: wrap; gap: 9px; border-inline-start: 0; }
    .ws-row .ws-load progress { width: min(160px,40%); }
  }
  @media (max-width: 600px) {
    .ws-grid .ws-row { grid-template-columns: repeat(2,minmax(0,1fr)); padding-bottom: 3px; }
    .ws-grid[data-daily=true] .ws-row { grid-template-columns: minmax(0,1fr); }
    .ws-day { border: 0; border-bottom: 1px solid var(--ws-line); }
    .ws-day:nth-child(odd) { border-inline-start: 1px solid var(--ws-line); }
    .ws-stage[data-layout] .ws-capacity { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 7px; }
    .ws-committed { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr); align-items: center; padding: 2px 12px; }
    .ws-kpi:not(.ws-committed) { padding: 13px; }
    .ws-paper { padding: 12px; }
  }

  @media (prefers-reduced-motion: reduce) {
    .ws-workspace *, .ws-workspace *::before, .ws-workspace *::after { transition: none; animation: none; scroll-behavior: auto; }
  }
  .ws-workspace[data-reduced-motion=true] *, .ws-workspace[data-reduced-motion=true] *::before, .ws-workspace[data-reduced-motion=true] *::after { animation: none; transition: none; }
  .ws-workspace[data-low-gpu=true] { background-image: none; }
  .ws-workspace[data-low-gpu=true] .ws-rail, .ws-workspace[data-low-gpu=true] .ws-toast { box-shadow: none; }
}
@layer locked-eu-guard {
  .ws-workspace [data-kaiwu-active=true] { outline: 2px solid var(--ws-accent); outline-offset: -2px; }
  .ws-workspace :is(button, a, input, select, textarea, summary):focus-visible { outline: 2px solid var(--ws-accent); outline-offset: 2px; }
}
`;
