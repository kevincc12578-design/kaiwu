import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { buildLinearThemeCss } from './linear-theme.js';

export const LINEAR_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;

@layer reset {
  html, body { margin: 0; min-height: 100%; }
  .ln-workspace, .ln-workspace *, .ln-workspace *::before, .ln-workspace *::after { box-sizing: border-box; }
  .ln-workspace :where(h1, h2, p, ul) { margin: 0; }
  .ln-workspace :where(ul) { padding: 0; list-style: none; }
}
${buildLinearThemeCss()}
@layer base-layout.kaiwu-dock {
  ${REFRACTIVE_GLASS_DOCK_CSS}
}
@layer base-layout {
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
    --kw-dock-dur: var(--ln-duration);
    --kw-shadow-sm: none;
    --kw-radius-md: 8px;
    --kw-radius-lg: var(--ln-radius);
    display: grid;
    grid-template-columns: var(--ln-rail) minmax(0, 1fr);
    height: 100vh;
    background: radial-gradient(ellipse 760px 340px at 55% 0%,
      color-mix(in srgb, var(--ln-primary) 12%, transparent), transparent 70%), var(--ln-bg);
    color: var(--ln-ink);
    font: 13.5px/1.48 var(--ln-font-sans);
    -webkit-font-smoothing: antialiased;
  }

  .ln-skip { position: fixed; top: -60px; left: 16px; z-index: 5; padding: 8px 14px;
    border-radius: 8px; background: var(--ln-primary); color: var(--ln-on-primary); }
  .ln-skip:focus { top: 12px; }
  .ln-workspace .ln-rail {
    --kw-dock-w-collapsed: var(--ln-rail);
    --kw-dock-active-bg: var(--ln-primary);
    --kw-dock-active-ink: var(--ln-on-primary);
    --kw-dock-active-border: var(--ln-primary);
    --kw-dock-backplate-bg: transparent;
    --kw-dock-shadow: none;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: center;
    gap: 0;
    width: var(--ln-rail);
    padding: 16px 10px;
    border: 0;
    border-inline-end: 1px solid var(--ln-line);
    border-radius: 0;
    background: color-mix(in srgb, var(--ln-bg) 70%, var(--ln-surface));
    color: var(--ln-muted);
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
  .ln-rail .kw-rg-dock-brand, .ln-rail .kw-rg-dock-footer { flex: none; margin: 0; }
  .ln-brand { display: grid; place-items: center; width: 40px; height: 40px;
    border: 1px solid var(--ln-line); border-radius: var(--ln-radius);
    background: linear-gradient(145deg, var(--ln-raised), var(--ln-surface)); color: var(--ln-accent);
    font: 800 14px var(--ln-font-sans); }
  .ln-rail-status { font: 11px var(--ln-font-mono); }
  .ln-rail .kw-rg-dock-nav { flex: none; overflow: visible; }
  .ln-rail .kw-rg-dock-group { display: flex; flex-direction: column; align-items: center; gap: 11px; padding-block: 6px; }
  .ln-rail .kw-rg-dock-route { width: 42px; min-width: 0; height: 42px; min-height: 0; padding: 0;
    border: 1px solid var(--ln-line); border-radius: var(--ln-radius); background: var(--ln-surface);
    font: 700 11px var(--ln-font-mono); }
  .ln-rail .kw-rg-dock-route:hover { border-color: var(--ln-accent); }
  .ln-rail .kw-rg-dock-route[aria-current="page"] { background: var(--ln-primary); border-color: var(--ln-primary); }
  .ln-rail .kw-rg-dock-tip { display: none; }

  .ln-stage { min-width: 0; min-height: 0; padding: 16px 24px 32px; overflow-y: auto; }
  .ln-stage-inner {
    max-width: 1240px;
    margin-inline: auto;
    display: grid;
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
    grid-template-areas: "head head" "graph issues" "review review";
    gap: var(--ln-gap);
  }
  .ln-stage[data-route="isometric"] .ln-stage-inner { grid-template-areas: "head head" "graph graph"; }
  .ln-stage[data-route="diff"] .ln-stage-inner { grid-template-areas: "head head" "review review" "graph graph"; }
  .ln-stage[data-route="cycles"] .ln-stage-inner { grid-template-areas: "head head" "cycle issues" "review review"; }
  .ln-stage[data-layout="focus"] .ln-stage-inner { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); }
  .ln-stage[data-layout="compact"] .ln-stage-inner { grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); gap: 10px; }
  .ln-stage[data-layout="compact"][data-route="issues"] .ln-stage-inner { grid-template-areas: "head head" "issues graph" "review review"; }
  .ln-stage[data-layout="compact"] .ln-panel { padding: 12px; }
  .ln-topbar { grid-area: head; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap;
    gap: var(--ln-gap); padding: 12px 16px; border: 1px solid var(--ln-line);
    border-radius: var(--ln-radius); background: var(--ln-surface); }
  .ln-heading h1 { font-size: 15px; font-weight: 700; }
  .ln-heading p { color: var(--ln-muted); font-size: 12px; line-height: 20px; }
  .ln-topbar .kw-rg-dock-segments { display: flex; flex-wrap: wrap; gap: 6px; background: transparent;
    border: none; border-radius: 0; padding: 0; }
  .ln-topbar .kw-rg-dock-segment-indicator { display: none; }
  .ln-workspace :is(.ln-stage, .ln-dialog) button, .ln-stage select {
    max-width: 100%; border: 1px solid var(--ln-line); border-radius: 8px; padding: 7px 13px;
    background: transparent; color: var(--ln-ink); font: 600 12.5px Arial, sans-serif; cursor: pointer;
  }
  .ln-workspace :is(.ln-stage, .ln-dialog) button:hover { border-color: var(--ln-accent); }
  .ln-workspace :is(.ln-stage, .ln-dialog) .ln-primary {
    background: var(--ln-primary); color: var(--ln-on-primary); border-color: var(--ln-primary);
  }
  .ln-topbar .kw-rg-dock-segments .kw-rg-dock-segment { min-height: 0; padding: 6px 12px; color: var(--ln-muted); }
  .ln-topbar .kw-rg-dock-segments .kw-rg-dock-segment[aria-selected="true"] {
    background: color-mix(in srgb, var(--ln-primary) 22%, var(--ln-surface));
    color: var(--ln-ink); border-color: var(--ln-primary);
  }
  .ln-inline { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; min-width: 0; }

  .ln-panel, .ln-dialog {
    border: 1px solid var(--ln-line); border-radius: var(--ln-radius); padding: 16px;
    background-color: var(--ln-surface);
  }
  .ln-panel { display: flex; min-width: 0; flex-direction: column; gap: 12px; }
  .ln-card-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
  .ln-workspace h2 { font-size: 17px; line-height: 1.15; margin-block-start: 2px; }
  .ln-eyebrow { color: var(--ln-muted); font: 10.5px var(--ln-font-mono); letter-spacing: .08em; }
  .ln-architecture { grid-area: graph; }
  .ln-architecture > article { height: 100%; }
  .ln-issues { grid-area: issues; }
  .ln-review { grid-area: review; }
  .ln-cycle { grid-area: cycle; }
  .ln-canvas { padding: 10px; background: color-mix(in srgb, var(--ln-bg) 75%, var(--ln-inset));
    border: 1px solid var(--ln-line); border-radius: 9px; }
  .ln-topology { display: block; width: 100%; height: 210px; }
  .ln-plane { stroke: color-mix(in srgb, var(--ln-accent) 10%, var(--ln-line)); stroke-width: 1.5;
    fill: color-mix(in srgb, var(--ln-primary) 10%, transparent); }
  .ln-plane-1 { fill: color-mix(in srgb, var(--ln-ink) 3%, transparent); }
  .ln-plane-2 { stroke: var(--ln-primary); fill: color-mix(in srgb, var(--ln-primary) 12%, transparent); }
  .ln-flow { stroke-dasharray: 28 14; animation: ln-pulse 2400ms linear infinite; }
  .ln-flow-base { animation-delay: -1100ms; }
  .ln-topology[data-pulse="2.5"] .ln-flow { animation-duration: 960ms; }
  @keyframes ln-pulse { from { stroke-dashoffset: 168; } to { stroke-dashoffset: 0; } }

  .ln-count { padding: 3px 9px; border-radius: 999px; color: var(--ln-accent);
    background: color-mix(in srgb, var(--ln-primary) 18%, var(--ln-surface)); font: 12px/1.48 var(--ln-font-mono); }
  .ln-queue { display: grid; gap: 7px; }
  .ln-workspace .ln-issues .ln-issue-row {
    display: grid; grid-template-columns: max-content minmax(0, 1fr) max-content; align-items: center; gap: 10px;
    width: 100%; padding: 9px 12px; text-align: start; background: var(--ln-inset);
    transition: border-color var(--ln-duration) ease, transform var(--ln-duration) var(--ln-ease);
  }
  .ln-issues .ln-issue-row:hover { transform: translateX(2px); }
  .ln-issue-row strong { font-size: 13px; font-weight: 500; overflow-wrap: anywhere; }
  .ln-issue-id { font: 12px var(--ln-font-mono); color: var(--ln-muted); }
  .ln-status { border: 1px solid color-mix(in srgb, var(--ln-warning) 45%, transparent);
    padding: 2px 8px; border-radius: 999px; white-space: nowrap; color: var(--ln-warning); font: 11px var(--ln-font-mono); }
  .ln-status[data-done="true"] { color: var(--ln-positive); border-color: color-mix(in srgb, var(--ln-positive) 45%, transparent); }
  .ln-empty { padding: 12px; color: var(--ln-muted); }

  .ln-review h2 { font-size: 13.5px; margin: 0; }
  .ln-workspace .ln-choices button { border-radius: 7px; padding: 4px 10px; color: var(--ln-muted); font-weight: 400; font-size: 12px; }
  .ln-workspace .ln-choices button[aria-pressed="true"] { background: var(--ln-primary); border-color: var(--ln-primary); color: var(--ln-on-primary); }
  .ln-diff-theme { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; color: var(--ln-muted); font-size: 12px; }
  .ln-stage .ln-diff-theme select { border-radius: 7px; padding: 4px 8px; background: var(--ln-inset); font-weight: 400; font-size: 12px; }
  .ln-code { display: grid; border: 1px solid var(--ln-line); border-radius: 9px; overflow: hidden;
    background: #07080a; color: #9ca3b0; font: 12px/1.48 var(--ln-font-mono); }
  .ln-code[data-mode="split"] { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .ln-code[data-code-theme="nord"] { background: #141923; color: #b4ced9; }
  .ln-code[data-code-theme="mono"] { background: #000; color: white; }
  .ln-code > div { min-width: 0; }
  .ln-code > div + div { border-inline-start: 1px solid var(--ln-line); }
  .ln-code-line { padding: 7px 12px; border-block-end: 1px solid #ffffff0a; }
  .ln-code-line code { font: inherit; white-space: pre-wrap; overflow-wrap: anywhere; }
  .ln-code-line[data-mark="-"] {
    color: color-mix(in srgb, var(--ln-secondary) 10%, #fda4af); background: #f43f5e1f;
  }
  .ln-code-line[data-mark="+"] { color: #6ee7b7; background: #10b9811f; }
  .ln-code[data-code-theme="mono"] .ln-code-line { color: white; }
  .ln-cycle-body { display: grid; grid-template-columns: minmax(0, .85fr) minmax(0, 1.2fr); gap: 12px; align-items: center; }
  .ln-cycle-stats { color: var(--ln-muted); font-size: 13px; }
  .ln-cycle-stats strong { color: var(--ln-ink); }
  .ln-cycle-stats progress { display: block; width: 100%; height: 8px; accent-color: var(--ln-accent); margin-block: 11px; }

  .ln-dialog { padding: 20px; width: min(460px, calc(100% - 28px)); color: var(--ln-ink); }
  .ln-dialog::backdrop { background: #000b; }
  .ln-form { display: grid; gap: 14px; margin-top: 12px; }
  .ln-form label { color: var(--ln-muted); }
  .ln-form input { display: block; width: 100%; margin-top: 6px; padding: 8px 10px;
    border: 1px solid var(--ln-line); border-radius: 8px; background: var(--ln-inset); color: var(--ln-ink); }
  .ln-form button { justify-self: end; }
  .ln-toast { position: fixed; z-index: 4; inset: auto 16px 16px auto; max-width: calc(100% - 32px);
    border-radius: 9px; color: var(--ln-ink); background: var(--ln-surface); }
  .ln-toast[data-state="open"] { padding: 9px 14px; border: 1px solid var(--ln-line); }

  @media (max-width: 900px) {
    .ln-stage[data-layout] .ln-stage-inner { grid-template-columns: minmax(0, 1fr); grid-template-areas: "head" "graph" "issues" "review"; }
    .ln-stage[data-layout="compact"][data-route="issues"] .ln-stage-inner { grid-template-areas: "head" "issues" "graph" "review"; }
    .ln-stage[data-route="isometric"][data-layout] .ln-stage-inner { grid-template-areas: "head" "graph"; }
    .ln-stage[data-route="diff"][data-layout] .ln-stage-inner { grid-template-areas: "head" "review" "graph"; }
    .ln-stage[data-route="cycles"][data-layout] .ln-stage-inner { grid-template-areas: "head" "cycle" "issues" "review"; }
    .ln-code[data-mode="split"] { grid-template-columns: minmax(0, 1fr); }
    .ln-code > div + div { border-inline-start: 0; border-block-start: 1px solid var(--ln-line); }
  }
  @media (max-width: 720px) {
    .ln-workspace { height: auto; min-height: 100vh; grid-template-columns: minmax(0, 1fr); }
    .ln-workspace .ln-rail { width: 100%; flex-direction: row; gap: 6px; padding: 10px 14px;
      border-inline-end: 0; border-block-end: 1px solid var(--ln-line); }
    .ln-rail .kw-rg-dock-group { flex-direction: row; padding: 0; gap: 8px; }
    .ln-stage { padding: 12px 14px 28px; overflow-y: visible; }
    .ln-topology { height: auto; }
    .ln-workspace .ln-issues .ln-issue-row { grid-template-columns: minmax(0, 1fr) auto; gap: 4px 8px; }
    .ln-issue-row strong { grid-column: 1 / -1; grid-row: 2; }
    .ln-status { grid-column: 2; grid-row: 1; }
  }
}
@layer locked-eu-guard {
  .ln-workspace [hidden] { display: none; }
  .ln-workspace :is([data-kaiwu-active="true"],[data-kw-highlighted="true"]) { outline: 2px solid var(--ln-accent); outline-offset: -2px; }
  .ln-workspace :is(button, input, select, a):focus-visible { outline: 2px solid var(--ln-accent); outline-offset: 2px; }
  .ln-workspace[data-reduced-motion="true"] *, .ln-workspace[data-reduced-motion="true"] *::before, .ln-workspace[data-reduced-motion="true"] *::after { animation: none; transition: none; }
  @media (prefers-reduced-motion: reduce) {
    .ln-workspace *, .ln-workspace *::before, .ln-workspace *::after { animation: none; transition: none; scroll-behavior: auto; }
  }
}
`;
