import { buildEdithThemeCss } from './edith-theme.js';

export const EDITH_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
${buildEdithThemeCss()}
@layer reset {
  body:has(.ed-workspace) { margin: 0; background: var(--ed-bg); }
  .ed-workspace, .ed-workspace *, .ed-workspace *::before, .ed-workspace *::after { box-sizing: border-box; }
  .ed-workspace :where(h1,h2,h3,p,ul,ol,dl,dd) { margin: 0; }
  .ed-workspace :where(ul,ol) { list-style: none; padding: 0; }
  .ed-workspace :is(button,select,input) { color: inherit; font: inherit; }
  .ed-workspace :is(button,summary) { cursor: pointer; touch-action: manipulation; }
  .ed-workspace :focus-visible { outline: 2px solid var(--ed-accent-text); outline-offset: 2px; }
  .ed-workspace [data-kw-highlighted="true"] { outline: 2px solid var(--ed-cyan); outline-offset: -2px; }
}
@layer base-layout {
  .ed-workspace { width: 100%; max-width: 1920px; min-width: 0; min-height: 100vh; min-height: 100svh; margin-inline: auto;
    --ed-gutter: clamp(14px,2.25vw,36px); --ed-response: 180ms; --ed-gate-x: 55.4%;
    display: grid; grid-template-rows: auto minmax(0,1fr) auto; padding-inline: var(--ed-gutter);
    background: var(--ed-bg); color: var(--ed-ink); font: 14px/1.45 var(--ed-font-sans); font-variant-numeric: tabular-nums; text-align: start; }
  .ed-topbar { display: grid; grid-template-columns: minmax(0,29fr) minmax(0,24fr) minmax(0,47fr);
    gap: 12px; align-items: center; padding-block: 9px 7px; }
  .ed-brand-name { display: flex; align-items: center; gap: 9px;
    font: 700 clamp(17px,1.8vw,26px)/1.1 var(--ed-font-display); letter-spacing: -.035em; }
  .ed-status-dot { width: 8px; height: 8px; flex: 0 0 8px; border-radius: 50%;
    background: var(--ed-clean); box-shadow: 0 0 12px color-mix(in srgb,var(--ed-clean) 65%,transparent); }
  .ed-workspace[data-stream="paused"] .ed-status-dot { background: var(--ed-warn); box-shadow: none; }
  .ed-brand-detail, .ed-model-detail { color: var(--ed-muted); margin-top: 6px;
    font: 400 clamp(10px,.9vw,13px)/1.45 var(--ed-font-mono); }
  .ed-model { justify-self: center; text-align: center; min-width: 0; }
  .ed-model h1 { padding: 3px 12px 5px; border-radius: 6px; border: 1px solid color-mix(in srgb,var(--ed-violet) 45%,var(--ed-border));
    background: color-mix(in srgb,var(--ed-violet) 13%,var(--ed-surface));
    color: color-mix(in srgb,var(--ed-violet) 73%,var(--ed-ink)); text-shadow: 0 0 16px color-mix(in srgb,var(--ed-violet) 50%,transparent);
    box-shadow: inset 0 0 14px color-mix(in srgb,var(--ed-violet) 13%,transparent);
    font: 700 clamp(23px,2.55vw,38px)/1.02 var(--ed-font-display); letter-spacing: -.05em; overflow-wrap: anywhere; }
  .ed-topbar-actions { display: flex; justify-content: flex-end; align-items: center; gap: 8px; min-width: 0; }
  .ed-workspace .ed-btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 38px;
    padding: 6px 11px; border: 1px solid var(--ed-border); border-radius: 6px; background: var(--ed-surface);
    color: var(--ed-ink); font: 600 12px/1.2 var(--ed-font-sans); white-space: nowrap;
    transition: background var(--ed-response) var(--ed-ease), border-color var(--ed-response) var(--ed-ease); }
  .ed-workspace .ed-btn:hover { background: var(--ed-surface-elev); border-color: var(--ed-muted); }
  .ed-btn svg { width: 14px; height: 14px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.55; }
  .ed-stream-toggle { min-width: 80px; }
  .ed-workspace .ed-inject { color: color-mix(in srgb,var(--ed-alert) 84%,var(--ed-ink)); }
  .ed-workspace .ed-inspect { background: color-mix(in srgb,var(--ed-violet) 14%,var(--ed-surface-elev));
    border-color: color-mix(in srgb,var(--ed-violet) 42%,var(--ed-border)); }

  .ed-stage { position: relative; isolation: isolate; display: grid; align-items: stretch; min-width: 0; min-height: 672px;
    grid-template-columns: minmax(0,1fr) clamp(305px,26%,460px); border: 1px solid var(--ed-border);
    border-radius: var(--ed-radius-panel); background: var(--ed-bg); }
  .ed-stage[data-view="trace"] { grid-template-columns: minmax(0,1fr) clamp(305px,32%,480px); }
  .ed-stage[data-view="matrix"] { grid-template-columns: minmax(0,1fr) clamp(305px,23%,400px); }
  .ed-primary-stage { min-width: 0; display: grid; grid-template: 42px minmax(0,1fr) auto / minmax(0,1fr); }
  .ed-field-labels { position: relative; z-index: 1; display: flex; justify-content: space-between; align-items: center; gap: 8px;
    padding-inline: 16px; border-bottom: 1px solid var(--ed-border); border-start-start-radius: calc(var(--ed-radius-panel) - 1px);
    background: var(--ed-surface); color: var(--ed-muted); font: 500 10px/1.2 var(--ed-font-mono);
    letter-spacing: .085em; text-transform: uppercase; }
  .ed-field-labels span:nth-child(2) { position: absolute; left: var(--ed-gate-x); translate: -50% 0;
    color: color-mix(in srgb,var(--ed-violet) 64%,var(--ed-ink)); }
  .ed-flow-plane { position: relative; min-height: 390px; min-width: 0; border-end-start-radius: calc(var(--ed-radius-panel) - 1px);
    background: linear-gradient(90deg,color-mix(in srgb,var(--ed-border) 32%,transparent) 1px,transparent 1px),
      linear-gradient(color-mix(in srgb,var(--ed-border) 32%,transparent) 1px,transparent 1px),var(--ed-bg);
    background-size: 42px 42px; }
  .ed-flow-canvas { position: absolute; inset: 0; display: block; width: 100%; height: 100%; pointer-events: none; }
  .ed-gate-column { position: absolute; inset: 7% auto 5% var(--ed-gate-x); translate: -50% 0; width: 42px;
    display: grid; grid-template-rows: repeat(8,minmax(0,1fr)); place-items: center; pointer-events: none; }
  .ed-gate { position: relative; display: grid; place-items: center; width: 100%; height: 65%; max-height: 44px;
    color: color-mix(in srgb,var(--ed-violet) 62%,var(--ed-ink));
    transition: opacity var(--ed-response) var(--ed-ease); }
  .ed-gate::before, .ed-gate::after { content: ""; position: absolute; inset-block: 0; width: 7px;
    border: 1px solid currentColor; filter: drop-shadow(0 0 4px var(--ed-violet)); }
  .ed-gate::before { left: 0; border-inline-end: 0; }
  .ed-gate::after { right: 0; border-inline-start: 0; }
  .ed-gate span { width: 4px; height: 4px; border-radius: 50%; background: var(--ed-signal); box-shadow: 0 0 10px var(--ed-signal); }
  .ed-gate[data-muted="true"] { opacity: .27; }
  .ed-trace-feed { position: absolute; z-index: 1; inset: 5.5% auto 6.5% 2.75%; width: 36%;
    display: grid; grid-template-rows: repeat(8,minmax(0,1fr)); align-items: center; pointer-events: none; }
  .ed-trace-feed li { min-width: 0; }
  .ed-trace-feed li:is(:nth-child(2),:nth-child(7)) { padding-inline-start: 20%; }
  .ed-trace-feed li:is(:nth-child(3),:nth-child(6)) { padding-inline-start: 8%; }
  .ed-trace-feed li:is(:nth-child(4),:nth-child(8)) { padding-inline-start: 29%; }
  .ed-workspace .ed-trace-entry { display: inline-grid; grid-template-columns: 4px minmax(0,1fr); gap: 7px; align-items: center;
    max-width: 100%; min-height: 33px; padding: 6px 9px; border-radius: 5px;
    border: 1px solid color-mix(in srgb,var(--ed-signal) 28%,var(--ed-border));
    background: color-mix(in srgb,var(--ed-surface-elev) 77%,var(--ed-bg));
    color: var(--ed-muted); font: 400 clamp(10px,.87vw,13px)/1.35 var(--ed-font-mono);
    text-align: start; overflow-wrap: anywhere; pointer-events: auto; }
  .ed-trace-entry::before { content: ""; width: 4px; height: 4px; border-radius: 50%; background: var(--ed-signal); }
  .ed-trace-entry strong { color: color-mix(in srgb,var(--ed-signal) 73%,var(--ed-ink)); }
  .ed-workspace .ed-trace-entry:is(:hover,[data-latest="true"]) { border-color: color-mix(in srgb,var(--ed-signal) 70%,var(--ed-border)); }

  .ed-channel-panel { min-width: 0; display: grid; grid-template-rows: auto minmax(0,1fr); padding: 11px 12px 10px;
    border-inline-start: 1px solid var(--ed-border); border-radius: 0 calc(var(--ed-radius-panel) - 1px) calc(var(--ed-radius-panel) - 1px) 0;
    background: var(--ed-surface); }
  .ed-channel-filter h2, .ed-view-detail h2 { font: 650 17px/1.2 var(--ed-font-display); letter-spacing: -.015em; }
  .ed-filter-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .ed-channel-filter .ed-filter-row { margin-top: 9px; }
  .ed-workspace .ed-filter-pill { min-height: 26px; padding: 3px 8px; border: 1px solid var(--ed-border);
    border-radius: var(--ed-radius-pill); background: var(--ed-bg); color: var(--ed-muted); font: 600 11px/1.2 var(--ed-font-sans);
    transition: background var(--ed-response) var(--ed-ease), border-color var(--ed-response) var(--ed-ease); }
  .ed-workspace .ed-filter-pill:is(:hover,[aria-pressed="true"]) { color: var(--ed-ink);
    background: color-mix(in srgb,var(--ed-violet) 12%,var(--ed-surface)); border-color: color-mix(in srgb,var(--ed-violet) 45%,var(--ed-border)); }
  .ed-channel-list { min-height: 0; display: grid; grid-template-rows: auto minmax(0,1fr); gap: 7px; margin-top: 7px; }
  .ed-filter-count { color: var(--ed-muted); font: 400 10px/1.2 var(--ed-font-mono); }
  .ed-channel-grid { display: grid; grid-template-rows: repeat(8,minmax(51px,1fr)); gap: 6px; min-width: 0; }
  .ed-channel-grid > li { min-width: 0; grid-row: var(--ed-channel-row); }
  .ed-workspace .ed-channel-btn { position: relative; display: grid; align-items: center; align-content: center;
    grid-template: "title cost" auto "spark count" auto / minmax(0,1fr) auto; gap: 4px 10px; width: 100%; height: 100%;
    padding: 7px 10px 7px 13px; border: 1px solid color-mix(in srgb,var(--ed-signal) 35%,var(--ed-border)); border-radius: 5px;
    background: linear-gradient(110deg,color-mix(in srgb,var(--ed-signal) 8%,var(--ed-surface-elev)),var(--ed-surface));
    color: var(--ed-ink); text-align: start; transition: background var(--ed-response) var(--ed-ease), border-color var(--ed-response) var(--ed-ease); }
  .ed-workspace .ed-channel-btn:is(:hover,[aria-pressed="true"]) { border-color: var(--ed-signal);
    background: color-mix(in srgb,var(--ed-signal) 12%,var(--ed-surface-elev)); }
  .ed-channel-title { grid-area: title; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 7px; }
  .ed-channel-title strong { font: 650 clamp(13px,1.16vw,18px)/1.05 var(--ed-font-display); letter-spacing: -.018em; }
  .ed-channel-title small { border: 1px solid color-mix(in srgb,var(--ed-signal) 38%,var(--ed-border)); border-radius: 3px;
    padding: 1px 4px; background: color-mix(in srgb,var(--ed-signal) 8%,transparent); color: var(--ed-signal);
    font: 700 8px/1.2 var(--ed-font-mono); letter-spacing: .045em; }
  .ed-spark { grid-area: spark; width: 100%; max-width: 142px; height: 19px; color: var(--ed-signal); }
  .ed-spark polygon { fill: currentColor; opacity: .15; }
  .ed-spark polyline { fill: none; stroke: currentColor; stroke-width: 1.3; vector-effect: non-scaling-stroke; }
  .ed-channel-cost { grid-area: cost; justify-self: end; font: 600 15px/1.2 var(--ed-font-mono); }
  .ed-channel-count { grid-area: count; justify-self: end; color: var(--ed-muted); font: 400 10px/1.2 var(--ed-font-mono); white-space: nowrap; }
  .ed-channel-count data { color: var(--ed-signal); }
  .ed-footer { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px 20px; padding-block: 16px 18px;
    color: var(--ed-muted); font: 400 clamp(10px,.88vw,13px)/1.35 var(--ed-font-mono); }
  .ed-footer-metrics { display: flex; flex-wrap: wrap; gap: 6px 13px; }
  .ed-footer-metrics li + li::before { content: "·"; margin-inline-end: 13px; }
  .ed-footer strong { color: var(--ed-ink); font-weight: 650; }
  .ed-totals { white-space: nowrap; }
  .ed-swarm-note { flex-basis: 100%; }

  .ed-view-detail { min-width: 0; padding: 16px; border-top: 1px solid var(--ed-border); background: var(--ed-surface); }
  .ed-view-detail p { margin-top: 6px; color: var(--ed-muted); }
  .ed-causal-list { display: grid; gap: 7px; grid-template-columns: repeat(4,minmax(0,1fr)); margin-top: 12px; }
  .ed-causal-list li { display: grid; align-content: start; gap: 5px; border: 1px solid var(--ed-border); padding: 10px; }
  .ed-causal-list small { color: var(--ed-muted); overflow-wrap: anywhere; }
  .ed-matrix-wrap { min-width: 0; overflow-x: auto; }
  .ed-matrix-table { width: 100%; margin-top: 10px; border-collapse: collapse; font-size: 12px; }
  .ed-matrix-table :is(th,td) { border-bottom: 1px solid var(--ed-border); padding: 6px 10px; text-align: start; white-space: nowrap; }

  .ed-drawer-backdrop { position: fixed; z-index: 10; inset: 0; display: grid; align-items: stretch; justify-items: end;
    background: rgb(3 4 7 / .73); padding: 12px; }
  .ed-drawer { width: min(100%,510px); min-width: 0; overflow-y: auto; overscroll-behavior: contain;
    display: grid; align-content: start; gap: 14px; padding: 16px 18px; border: 1px solid var(--ed-border);
    border-radius: var(--ed-radius-panel); background: var(--ed-surface); color: var(--ed-ink); box-shadow: 0 18px 60px #0007; }
  .ed-drawer-head, .ed-panel-head, .ed-drawer-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .ed-drawer-head { position: sticky; top: -16px; z-index: 1; margin: -16px -18px 0; padding: 15px 18px;
    border-bottom: 1px solid var(--ed-border); background: var(--ed-surface); }
  .ed-drawer-head h2 { font: 700 23px/1.18 var(--ed-font-display); letter-spacing: -.025em; overflow-wrap: anywhere; }
  .ed-mono-meta { color: var(--ed-muted); font: 400 11px/1.4 var(--ed-font-mono); }
  .ed-score-grid, .ed-trace-list { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 8px; }
  .ed-tree-summary, .ed-dag-node, .ed-score-row { display: grid; gap: 8px; padding: 10px; border: 1px solid var(--ed-border);
    border-radius: 5px; background: var(--ed-surface-elev); }
  .ed-tree-summary code, .ed-code-box { overflow-wrap: anywhere; font-family: var(--ed-font-mono); }
  .ed-code-box { margin: 0; padding: 9px; background: var(--ed-bg); color: var(--ed-ink); font-size: 12px; white-space: pre-wrap; }
  .ed-status-badge { font: 600 11px/1.4 var(--ed-font-mono); }
  .ed-status-badge[data-verdict="verified"] { color: var(--ed-clean); }
  .ed-status-badge[data-verdict="drift"] { color: var(--ed-warn); }
  .ed-status-badge[data-verdict="blocked"] { color: var(--ed-alert); }
  .ed-dag-head, .ed-dag-meta, .ed-score-label { display: flex; justify-content: space-between; gap: 4px 8px; flex-wrap: wrap; }
  .ed-dag-head, .ed-dag-meta, .ed-score-label { color: var(--ed-muted); font: 400 10px/1.3 var(--ed-font-mono); }
  .ed-dag-stage { font-weight: 650; color: var(--ed-ink); }
  .ed-dag-action { font-size: 12px; }
  .ed-dag-bar { height: 4px; border-radius: 2px; background: var(--ed-border); overflow: hidden; }
  .ed-dag-bar span { display: block; height: 100%; }
  .ed-drawer-foot { padding-top: 12px; border-top: 1px solid var(--ed-border); }
  .ed-inspector-preferences { border-block: 1px solid var(--ed-border); padding-block: 9px; }
  .ed-inspector-preferences > :not(summary) { margin-block: 8px; }
  .ed-inspector-preferences summary { font-weight: 650; }
  .ed-inspector-preferences label { display: grid; gap: 4px; }
  .ed-inspector-preferences :is(input,select) { min-width: 0; border: 1px solid var(--ed-border); border-radius: 5px; padding: 6px; background: var(--ed-bg); }
  .ed-inspector-preferences button[data-palette-choice][aria-pressed="true"] { background: var(--ed-accent); color: var(--ed-accent-ink); }
  .ed-inspector-telemetry { display: grid; gap: 8px; }
  .ed-inspector-telemetry .kw-root { --kw-ink: var(--ed-ink); --kw-ink-muted: var(--ed-muted); --kw-surface: var(--ed-surface);
    --kw-bg: var(--ed-bg); --kw-border: var(--ed-border); --kw-shadow-sm: none; --kw-font-mono: var(--ed-font-mono); }
  .ed-inspector-telemetry .kw-root > header > span:nth-child(2) { display: none; }
  .ed-flame-list { display: flex; flex-wrap: wrap; gap: 5px 13px; font-size: 11px; }
  .ed-flame-list dd { color: var(--ed-muted); font-family: var(--ed-font-mono); }
  .ed-workspace[data-low-gpu="true"] :is(.ed-model h1,.ed-gate span,.ed-status-dot,.ed-drawer) { box-shadow: none; text-shadow: none; }
  .ed-workspace[data-low-gpu="true"] .ed-gate::before, .ed-workspace[data-low-gpu="true"] .ed-gate::after { filter: none; }

  @media (max-width: 1000px) {
    .ed-workspace { --ed-gate-x: 51%; }
    .ed-topbar { grid-template-columns: minmax(0,1fr) auto; padding-block: 14px 13px; }
    .ed-model { justify-self: end; max-width: 31ch; }
    .ed-topbar-actions { grid-column: 1 / -1; }
    .ed-workspace .ed-stage { grid-template-columns: minmax(0,1fr); min-height: 0; }
    .ed-primary-stage { grid-template-rows: 39px minmax(0,1fr) auto; }
    .ed-field-labels { border-start-end-radius: calc(var(--ed-radius-panel) - 1px); }
    .ed-flow-plane { min-height: clamp(310px,60vw,480px); border-radius: 0; }
    .ed-channel-panel { border-inline-start: 0; border-top: 1px solid var(--ed-border); border-radius: 0 0 var(--ed-radius-panel) var(--ed-radius-panel); }
    .ed-channel-grid { grid-template: none / repeat(2,minmax(0,1fr)); grid-auto-rows: minmax(60px,1fr); }
    .ed-channel-grid > li { grid-row: auto; }
  }
  @media (max-width: 500px) {
    .ed-workspace { --ed-gate-x: 48%; }
    .ed-brand-detail { max-width: 26ch; }
    .ed-model h1 { padding-inline: 8px; }
    .ed-topbar-actions { display: grid; grid-template-columns: minmax(0,.8fr) repeat(2,minmax(0,1.15fr)); gap: 6px; }
    .ed-topbar .ed-btn { min-width: 0; min-height: 41px; gap: 4px; padding: 4px; font-size: 11px; }
    .ed-topbar .ed-btn svg { width: 12px; height: 12px; }
    .ed-field-labels { padding-inline: 8px; font-size: 9px; }
    .ed-flow-plane { min-height: 0; padding-top: 245px; }
    .ed-flow-canvas { height: 245px; }
    .ed-gate-column { inset-block: 10px auto; height: 221px; width: 32px; }
    .ed-gate::before, .ed-gate::after { width: 5px; }
    .ed-trace-feed { position: relative; inset: auto; width: auto; padding: 8px; gap: 6px; align-items: stretch;
      grid-template: none / repeat(2,minmax(0,1fr)); border-top: 1px solid var(--ed-border); background: var(--ed-surface); }
    .ed-trace-feed li:nth-child(n) { padding-inline-start: 0; }
    .ed-workspace .ed-trace-entry { width: 100%; height: 100%; min-height: 39px; padding: 5px 6px; gap: 5px; font-size: 10px; }
    .ed-channel-grid { grid-auto-rows: minmax(72px,1fr); }
    .ed-workspace .ed-channel-btn { grid-template: "title title" auto "spark cost" auto "count count" auto / minmax(0,1fr) auto; gap: 4px 7px;
      padding: 7px 8px; }
    .ed-channel-count { justify-self: start; }
    .ed-spark { height: 15px; }
    .ed-footer-metrics, .ed-causal-list { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 5px 12px; }
    .ed-footer-metrics li + li::before { content: none; }
    .ed-drawer { padding: 14px; }
    .ed-drawer-head { top: -14px; margin: -14px -14px 0; padding: 12px 14px; }
  }
}
@layer locked-eu-guard {
  .ed-workspace [hidden] { display: none; }
  .ed-workspace [data-eu-mutable="LOCKED"] { min-width: 0; }
  @media (prefers-reduced-motion: reduce) {
    .ed-workspace *, .ed-workspace *::before, .ed-workspace *::after { animation: none; transition: none; scroll-behavior: auto; }
  }
  html[data-reduced-motion="true"] .ed-workspace *,
  html[data-kw-reduced-motion="true"] .ed-workspace *,
  .ed-workspace[data-motion="still"] * { animation: none; transition: none; scroll-behavior: auto; }
}
`;
