import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { buildLinearThemeCss } from './linear-theme.js';

export const LINEAR_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;

@layer reset {
  html, body { margin: 0; min-height: 100%; }
  .ln-workspace, .ln-workspace *, .ln-workspace *::before, .ln-workspace *::after { box-sizing: border-box; }
  .ln-workspace :where(h1, h2, h3, p, ul, dl, dd, figure) { margin: 0; }
  .ln-workspace :where(button, select, input) { font: inherit; color: inherit; }
  .ln-workspace :where(button, select) { cursor: pointer; }
  .ln-workspace :where(ul) { padding: 0; list-style: none; }
}
${buildLinearThemeCss()}

@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}
  .ln-workspace {
    --kw-bg: var(--ln-inset);
    --kw-surface: var(--ln-surface);
    --kw-surface-elevated: var(--ln-raised);
    --kw-border: var(--ln-line);
    --kw-ink: var(--ln-ink);
    --kw-ink-muted: var(--ln-muted);
    --kw-accent: var(--ln-primary);
    --kw-accent-ink: var(--ln-on-primary);
    --kw-font-sans: var(--ln-font-sans);
    --kw-font-mono: var(--ln-font-mono);
    --kw-dock-active-ink: var(--ln-accent);
    --kw-dock-active-border: var(--ln-accent);
    --kw-dock-active-bg: var(--ln-raised);
    --kw-dock-hover-bg: var(--ln-raised);
    --kw-dock-focus-ring: var(--ln-accent);
    --kw-dock-dur: var(--ln-duration);
    --kw-dock-segment-bg: var(--ln-surface);
    --kw-shadow-sm: none;
    --kw-radius-sm: 6px;
    --kw-radius-md: 8px;
    --kw-radius-lg: var(--ln-radius);
    display: grid;
    grid-template-columns: var(--ln-rail) minmax(0, 1fr);
    align-items: start;
    gap: var(--ln-gap);
    width: 100%;
    min-width: 0;
    min-height: 100vh;
    padding: clamp(12px, 1.5vw, 24px);
    background-color: var(--ln-bg);
    color: var(--ln-ink);
    font: 500 14px/1.45 var(--ln-font-sans);
    overflow-wrap: anywhere;
  }
  .ln-workspace [hidden] { display: none; }
  .ln-skip { position: absolute; top: 0; left: 8px; z-index: 5; transform: translateY(-150%); padding: 8px 12px; background: var(--ln-surface); color: var(--ln-ink); }
  .ln-skip:focus { transform: none; }
  .ln-workspace .ln-rail {
    --kw-dock-w-collapsed: var(--ln-rail);
    --kw-dock-bg: var(--ln-surface);
    --kw-dock-low-gpu-bg: var(--ln-surface);
    --kw-dock-radius: var(--ln-radius);
    --kw-dock-shadow: none;
    --kw-dock-backplate-bg: var(--ln-raised);
    --kw-dock-tip-bg: var(--ln-ink);
    --kw-dock-tip-ink: var(--ln-surface);
    position: sticky; top: 16px; z-index: 3; gap: 14px; align-items: stretch;
    width: var(--ln-rail); padding: 7px; backdrop-filter: none; min-width: 0;
  }
  .ln-brand { display: grid; place-items: center; margin: 2px auto; width: 34px; height: 34px; border-radius: 10px; color: var(--ln-on-primary); background: var(--ln-primary); }
  .ln-brand svg { width: 24px; height: 24px; fill: currentColor; stroke-width: 1; }
  .ln-rail .kw-rg-dock-route { min-width: 0; min-height: 42px; }
  .ln-stage { display: grid; min-width: 0; align-items: stretch; align-content: start; gap: var(--ln-gap); }
  .ln-stage > *, .ln-panel, .ln-card-head > *, .ln-stage > * > article { min-width: 0; }
  .ln-topbar {
    grid-area: head;
    display: flex; align-items: center; gap: clamp(8px, 1vw, 16px); justify-content: space-between;
    padding: 7px 14px; min-height: 60px; border: 1px solid var(--ln-line); border-radius: var(--ln-radius);
    background-color: var(--ln-surface);
  }
  .ln-heading { min-width: 0; flex: 1 1 auto; }
  .ln-heading h1 { font-size: clamp(17px, 1.5vw, 23px); font-weight: 720; line-height: 1.2; letter-spacing: -.035em; }
  .ln-heading p, .ln-meta { color: var(--ln-muted); font-size: 12px; }
  .ln-topbar .kw-rg-dock-segments { flex: 0 1 auto; min-width: 0; font-size: 12px; background-color: var(--ln-inset); }
  .ln-topbar .kw-rg-dock-segment { min-height: 29px; }
  .ln-appearance, .ln-inline, .ln-choices, .ln-swatches { display: inline-flex; align-items: center; justify-content: flex-start; flex-wrap: wrap; gap: 5px; min-width: 0; }
  .ln-appearance { gap: 8px; }
  .ln-stage :where(button:not(.kw-rg-dock-segment), select), .ln-dialog :where(button, select) {
    border: 1px solid var(--ln-line); border-radius: 7px; min-height: 31px; max-width: 100%; padding: 5px 10px;
    color: var(--ln-ink); background-color: var(--ln-inset); font-size: 12px; font-weight: 600;
  }
  .ln-stage :where(button, select):hover, .ln-dialog button:hover { border-color: var(--ln-accent); }
  .ln-workspace .ln-primary { background-color: var(--ln-primary); color: var(--ln-on-primary); padding-inline: 13px; min-height: 34px; }
  .ln-choices { gap: 3px; }
  .ln-choices button { text-transform: capitalize; }
  .ln-choices button[aria-pressed=true] { color: var(--ln-accent); border-color: var(--ln-accent); background: var(--ln-surface); }
  .ln-swatches { gap: 0; }
  .ln-swatches button { display: grid; place-items: center; border: 1px solid transparent; border-radius: 50%; width: 24px; height: 24px; min-height: 24px; padding: 3px; background: transparent; }
  .ln-swatches button[aria-pressed=true] { border-color: var(--ln-ink); }
  .ln-swatches i { display: block; border-radius: 50%; width: 13px; height: 13px; }
  .ln-icon-button { display: grid; place-items: center; width: 32px; padding: 3px; }
  .ln-icon-button svg { width: 17px; height: 17px; }
  .ln-panel, .ln-dialog {
    border: 1px solid var(--ln-line); border-radius: var(--ln-radius); padding: clamp(14px, 1.5vw, 24px); background-color: var(--ln-surface);
  }
  .ln-card-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; margin-block-end: 16px; }
  .ln-workspace h2 { color: var(--ln-ink); font-size: clamp(17px, 1.6vw, 23px); line-height: 1.18; letter-spacing: -.045em; font-weight: 690; }
  .ln-workspace h3 { font-size: 14px; letter-spacing: -.015em; }
  .ln-eyebrow { margin-block-end: 4px; color: var(--ln-muted); font: 600 11px/1.4 var(--ln-font-mono); text-transform: uppercase; letter-spacing: .08em; }
  .ln-workspace [data-glyph-value] { --kw-shadow-sm: none; }
  .ln-workspace [data-glyph-value] > header > span:last-child { display: none; }
  .ln-dialog { width: min(410px, calc(100% - 28px)); max-height: 85vh; color: var(--ln-ink); font: inherit; }
  .ln-dialog::backdrop { background: rgb(8 12 21 / .65); }
  .ln-dialog input, .ln-form input, .ln-form select {
    display: block; width: 100%; margin-top: 5px; padding: 9px 10px; border: 1px solid var(--ln-line);
    border-radius: 8px; color: var(--ln-ink); background: var(--ln-inset);
  }
  .ln-form { display: grid; gap: 14px; }
  .ln-form label { color: var(--ln-muted); font-size: 13px; font-weight: 600; }
  .ln-toast { position: fixed; z-index: 4; inset: auto 16px 16px auto; max-width: calc(100% - 32px); border-radius: 9px; color: var(--ln-ink); background-color: var(--ln-surface); }
  .ln-toast[data-state=open] { padding: 9px 14px; border: 1px solid var(--ln-line); box-shadow: 0 6px 24px #0002; }

  @media (max-width: 1150px) {
    .ln-topbar { flex-wrap: wrap; justify-content: flex-start; }
    .ln-heading { flex: 1 1 210px; }
  }
  @media (max-width: 740px) {
    .ln-workspace { grid-template-columns: 44px minmax(0, 1fr); gap: 7px; padding: 8px; }
    .ln-workspace .ln-rail { --kw-dock-w-collapsed: 44px; top: 8px; display: flex; flex-direction: column; flex-wrap: nowrap; width: 44px; padding: 3px; }
    .ln-rail .kw-rg-dock-nav, .ln-rail .kw-rg-dock-group { display: grid; grid-template-columns: minmax(0,1fr); width: 100%; overflow: visible; }
    .ln-rail .kw-rg-dock-route { width: 100%; }
    .ln-stage { gap: 10px; }
    .ln-topbar { padding: 11px; gap: 7px; }
    .ln-heading { flex-basis: 100%; }
    .ln-appearance { flex-wrap: wrap; gap: 4px; }
    .ln-choices button { padding-inline: 6px; }
    .ln-topbar .kw-rg-dock-segments { width: 100%; }
    .ln-panel { padding: 13px; }
    .ln-card-head { margin-block-end: 10px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .ln-workspace *, .ln-workspace *::before, .ln-workspace *::after { animation-duration: 0s; transition-duration: 0s; }
  }
  .ln-workspace[data-reduced-motion=true] *, .ln-workspace[data-reduced-motion=true] *::before, .ln-workspace[data-reduced-motion=true] *::after { animation-duration: 0s; transition-duration: 0s; }
  .ln-workspace[data-low-gpu=true] { background-image: none; }

  .ln-workspace { background-image: radial-gradient(ellipse at 68% 0, color-mix(in srgb, var(--ln-accent) 5%, transparent), transparent 55%); }
  .ln-stage {
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
    grid-template-areas: "head head" "graph issues" "review cycle";
  }
  .ln-stage[data-layout=focus] { grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr); grid-template-areas: "head head" "review issues" "graph cycle"; }
  .ln-stage[data-layout=compact] { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-areas: "head head" "issues graph" "cycle review"; }
  .ln-architecture { grid-area: graph; }
  .ln-review { grid-area: review; }
  .ln-issues { grid-area: issues; }
  .ln-cycle { grid-area: cycle; }
  .ln-architecture > article, .ln-review > article { height: 100%; }
  .ln-stage[data-route=isometric] { grid-template-areas: "head head" "graph cycle"; }
  .ln-stage[data-route=diff] { grid-template-areas: "head head" "review graph"; }
  .ln-stage[data-route=cycles] { grid-template-areas: "head head" "cycle issues"; }
  .ln-stage[data-route=isometric][data-layout=focus] { grid-template-areas: "head head" "graph graph" "cycle cycle"; }
  .ln-stage[data-route=diff][data-layout=focus] { grid-template-areas: "head head" "review review" "graph graph"; }
  .ln-stage[data-route=cycles][data-layout=focus] { grid-template-areas: "head head" "cycle cycle" "issues issues"; }
  .ln-stage[data-route=isometric][data-layout=compact] { grid-template-areas: "head head" "cycle graph"; }
  .ln-stage[data-route=diff][data-layout=compact] { grid-template-areas: "head head" "graph review"; }
  .ln-stage[data-route=cycles][data-layout=compact] { grid-template-areas: "head head" "issues cycle"; }
  .ln-topology {
    display: block; width: 100%; height: clamp(180px, 18vw, 266px);
    border: 1px solid var(--ln-line); border-radius: 8px; background-color: var(--ln-inset);
  }
  .ln-iso-side { fill: var(--ln-raised); stroke: var(--ln-line); }
  .ln-iso-face { stroke: var(--ln-accent); fill: color-mix(in srgb, var(--ln-accent) 12%, var(--ln-inset)); stroke-width: 1.4; }
  .ln-iso-face.ln-layer-1 { fill: color-mix(in srgb, var(--ln-secondary) 22%, var(--ln-inset)); stroke: var(--ln-secondary); }
  .ln-iso-face.ln-layer-2 { fill: color-mix(in srgb, var(--ln-positive) 12%, var(--ln-inset)); stroke: var(--ln-positive); }
  .ln-iso-detail { stroke: var(--ln-muted); opacity: .55; fill: none; }
  .ln-wire, .ln-flow { fill: none; stroke-linecap: round; }
  .ln-wire { stroke: var(--ln-line); stroke-width: 3.5; }
  .ln-flow { stroke: var(--ln-accent); stroke-width: 2.4; stroke-dasharray: 10 18; animation: ln-pulse 2.5s linear infinite; }
  .ln-topology[data-pulse="2.5"] .ln-flow { animation-duration: 1s; }
  .ln-topology[data-still=true] .ln-flow { animation: none; }
  @media (prefers-reduced-motion: reduce) { .ln-topology .ln-flow { animation: none; } }
  @keyframes ln-pulse { to { stroke-dashoffset: -112; } }
  .ln-topology circle { fill: var(--ln-ink); stroke: var(--ln-inset); stroke-width: 1.5; }
  .ln-topology text { fill: var(--ln-ink); font: 600 11px var(--ln-font-mono); }
  .ln-legend, .ln-issue-tools { display: flex; justify-content: space-between; gap: 8px; align-items: center; flex-wrap: wrap; }
  .ln-legend { justify-content: center; gap: 18px; margin-top: 12px; font: 12px var(--ln-font-mono); color: var(--ln-muted); }
  .ln-legend span { display: inline-flex; align-items: center; gap: 6px; }
  .ln-dot { display: inline-block; width: 7px; height: 7px; border-radius: 2px; background: var(--ln-accent); transform: rotate(45deg); }
  .ln-dot-1 { background: var(--ln-secondary); }
  .ln-dot-2 { background: var(--ln-positive); }
  .ln-count, .ln-status { border: 1px solid var(--ln-line); padding: 3px 7px; border-radius: 20px; white-space: nowrap; font: 600 11px/1.4 var(--ln-font-mono); }
  .ln-count { color: var(--ln-accent); background: var(--ln-inset); }
  .ln-queue { margin-top: 11px; }
  .ln-issue-row {
    display: grid; grid-template-columns: max-content minmax(0, 1fr) max-content; align-items: center; gap: 10px;
    text-align: left; width: 100%; min-height: 49px; border: 0; border-top: 1px solid var(--ln-line); border-radius: 0; background: transparent;
    transition: background-color var(--ln-duration) var(--ln-ease);
  }
  .ln-issue-row:hover { background-color: var(--ln-inset); }
  .ln-issue-row strong { font-size: 13px; font-weight: 570; }
  .ln-issue-id { font: 11px var(--ln-font-mono); color: var(--ln-muted); }
  .ln-status { color: var(--ln-warning); }
  .ln-status[data-done=true] { color: var(--ln-positive); }
  .ln-code { display: grid; border: 1px solid var(--ln-line); border-radius: 7px; background: #14161d; color: #e4e7f5; }
  .ln-code[data-mode=split] { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .ln-code[data-code-theme=nord] { background: #243342; color: #e4f4fb; }
  .ln-code[data-code-theme=mono] { background: #0b0b0c; color: white; }
  .ln-code-caption { padding: 6px 9px; border-bottom: 1px solid #858fa04d; font: 11px var(--ln-font-mono); }
  .ln-code > div { min-width: 0; }
  .ln-code > div + div { border-left: 1px solid #858fa04d; }
  .ln-code-line { display: grid; grid-template-columns: 2.5ch minmax(0,1fr); gap: 4px; padding: 7px 8px; font: 12px/1.55 var(--ln-font-mono); }
  .ln-code-line span { color: #c5c8d2; }
  .ln-code-line code { font: inherit; white-space: pre-wrap; overflow-wrap: anywhere; }
  .ln-code-line[data-mark="−"] { color: #ffc0cc; background-color: #642b401f; }
  .ln-code-line[data-mark="+"] { color: #a3f2ce; background-color: #25634726; }
  .ln-code[data-code-theme=mono] .ln-code-line { color: white; }
  .ln-cycle-body { display: grid; grid-template-columns: minmax(100px, .85fr) minmax(0, 1.2fr); align-items: center; gap: 16px; }
  .ln-reel { min-width: 0; }
  .ln-cycle-stats { color: var(--ln-muted); font-size: 13px; }
  .ln-cycle-stats strong { color: var(--ln-ink); }
  .ln-cycle-stats progress { display: block; width: 100%; height: 8px; accent-color: var(--ln-accent); margin-block: 11px; }
  .ln-empty { padding: 15px; color: var(--ln-muted); }
  @media (max-width: 880px) {
    .ln-stage, .ln-stage[data-layout=focus], .ln-stage[data-layout=compact] { grid-template-columns: minmax(0,1fr); }
    .ln-stage { grid-template-areas: "head" "graph" "issues" "review" "cycle"; }
    .ln-stage[data-layout=focus] { grid-template-areas: "head" "review" "graph" "issues" "cycle"; }
    .ln-stage[data-layout=compact] { grid-template-areas: "head" "issues" "cycle" "graph" "review"; }
    .ln-stage[data-route=isometric][data-layout] { grid-template-areas: "head" "graph" "cycle"; }
    .ln-stage[data-route=diff][data-layout] { grid-template-areas: "head" "review" "graph"; }
    .ln-stage[data-route=cycles][data-layout] { grid-template-areas: "head" "cycle" "issues"; }
    .ln-stage[data-layout=compact] .ln-panel { padding: 10px; }
  }
  @media (max-width: 520px) {
    .ln-topology { height: auto; }
    .ln-issue-row { grid-template-columns: minmax(0,1fr) auto; gap: 2px 6px; }
    .ln-issue-row strong { grid-column: 1 / -1; grid-row: 2; }
    .ln-issue-id { grid-column: 1; }
    .ln-status { grid-column: 2; grid-row: 1; }
    .ln-code-line { padding: 6px 4px; font-size: 11px; }
  }
}
@layer locked-eu-guard {
  .ln-workspace [data-kaiwu-active=true] { outline: 2px solid var(--ln-accent); outline-offset: -2px; }
  .ln-workspace :is(button, input, select, a):focus-visible { outline: 2px solid var(--ln-accent); outline-offset: 2px; }
}
`;
