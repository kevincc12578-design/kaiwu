import { DATA_CHARTS_THEME_CSS } from './data-charts-theme.js';

export const DATA_CHARTS_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset { body:has(.dc-root) { margin: 0; } }
${DATA_CHARTS_THEME_CSS}
@layer base-layout {
  .dc-root, .dc-root *, .dc-root *::before, .dc-root *::after { box-sizing: border-box; }
  .dc-root {
    --kw-bg: var(--dc-bg); --kw-surface: var(--dc-panel); --kw-surface-elevated: var(--dc-raised);
    --kw-ink: var(--dc-ink); --kw-ink-muted: var(--dc-muted); --kw-border: var(--dc-line);
    --kw-accent: var(--dc-accent); --kw-accent-ink: var(--dc-accent-ink);
    --kw-font-sans: var(--dc-font-body); --kw-font-mono: var(--dc-font-mono);
    --kw-dock-hover-bg: transparent; --kw-dock-segment-bg: var(--dc-ink); --kw-dock-active-ink: var(--dc-bg);
    --kw-dock-ink-muted: var(--dc-muted); --kw-dock-border: var(--dc-line);
    background: var(--dc-bg); color: var(--dc-ink); min-width: 0; min-height: 100vh; position: relative;
    font: 400 15px/1.45 var(--dc-font-body); font-variant-numeric: tabular-nums; text-align: left;
  }
  .dc-root :where(h1,h2,h3,p,figure,pre,dl,dd) { margin: 0; }
  .dc-root :where(button,select) { border: 1px solid var(--dc-line); border-radius: 9px; color: var(--dc-ink);
    background: var(--dc-panel); font: inherit; padding: 6px 11px; cursor: pointer; }
  .dc-root button:disabled { cursor: default; color: var(--dc-muted); }
  .dc-root :where(button,select,pre,[tabindex]):focus-visible { outline: 2px solid var(--dc-accent); outline-offset: 2px; }
  .dc-root :where(button,select):hover:not(:disabled) { border-color: var(--dc-muted); }
  .dc-skip { position: absolute; top: 4px; left: 4px; transform: translateY(-160%); padding: 8px;
    background: var(--dc-ink); color: var(--dc-bg); z-index: 5; }
  .dc-skip:focus { transform: none; }
  .dc-appearance, .dc-layouts, .dc-controls, .dc-clock, .dc-index-head, .dc-dialog-head {
    display: flex; align-items: center; flex-wrap: wrap; gap: 8px; min-width: 0;
  }
  .dc-appearance { font-size: 12px; }
  .dc-appearance select { max-width: 100%; }
  .dc-appearance button { text-transform: capitalize; }
  .dc-layouts { gap: 2px; padding: 2px; border: 1px solid var(--dc-line); border-radius: 10px; }
  .dc-layouts button { border-color: transparent; background: transparent; padding: 4px 8px; color: var(--dc-muted); }
  .dc-layouts button[aria-pressed="true"] { background: var(--dc-raised); color: var(--dc-ink); }
  .dc-controls { gap: 12px; padding: 12px 0; border-block: 1px solid var(--dc-line); }
  .dc-clock { margin-left: auto; gap: 6px; }
  .dc-clock button, .dc-specs, .dc-index-head button { min-height: 32px; font-size: 12px; }
  .dc-clock button[aria-pressed="true"] { border-color: var(--dc-accent); }
  .dc-led { display: inline-block; width: 7px; height: 7px; margin-right: 7px; vertical-align: .07em; border-radius: 50%; background: var(--dc-muted); }
  [aria-pressed="true"] > .dc-led { background: var(--dc-accent); }
  .dc-filter.kw-rg-dock-segments { max-width: 100%; border-radius: 10px; font: 600 12px/1.3 var(--dc-font-body); }
  .dc-filter .kw-rg-dock-segment { padding: 4px 9px; min-height: 30px; border-color: transparent; background: transparent; color: var(--dc-muted); }
  .dc-filter .kw-rg-dock-segment[aria-selected=true] { background: var(--dc-raised); color: var(--dc-ink); }
  .dc-filter .kw-rg-dock-segment-indicator { inset-block: auto 2px; height: 2px; z-index: 1; background: var(--dc-accent); }
  .dc-index { margin-top: 28px; border-top: 1px solid var(--dc-line); padding: 20px 0 36px; }
  .dc-index-head, .dc-dialog-head { justify-content: space-between; }
  .dc-index-head h2 { font-size: 18px; letter-spacing: -.035em; }
  .dc-families { display: grid; gap: var(--dc-gap); margin-top: 12px; }
  .dc-family { text-align: left; border-radius: var(--dc-radius); padding: 14px; min-width: 0; }
  .dc-family strong, .dc-family span { display: block; }
  .dc-family strong { margin-bottom: 4px; }
  .dc-family span { color: var(--dc-muted); font-size: 12px; }
  .dc-family[aria-pressed="true"] { border-color: var(--dc-accent); }
  .dc-dialog { max-width: calc(100vw - 30px); max-height: 84vh; width: 510px; overflow: auto; padding: 22px;
    border: 1px solid var(--dc-line); border-radius: var(--dc-radius); background: var(--dc-panel); color: var(--dc-ink);
    box-shadow: 0 18px 75px #0005; }
  .dc-dialog::backdrop { background: #070913a6; }
  .dc-dialog h2 { font-size: 25px; line-height: 1.15; letter-spacing: -.035em; }
  .dc-dialog p { margin-top: 10px; color: var(--dc-muted); }
  .dc-dialog pre { max-height: 43vh; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; margin: 14px 0; padding: 14px;
    border: 1px solid var(--dc-line); border-radius: 10px; background: var(--dc-bg); color: var(--dc-ink); font: 12px/1.6 var(--dc-font-mono); }
  .dc-toast:not(:empty) { position: sticky; bottom: 12px; z-index: 3; width: fit-content; max-width: 100%; margin: 0 auto;
    padding: 8px 15px; border-radius: 20px; background: var(--dc-accent); color: var(--dc-accent-ink); font-size: 13px; }
  .dc-reel { position: relative; min-width: 0; height: 1.25em; pointer-events: none;
    --kw-bg: transparent; --kw-surface: transparent; --kw-border: transparent; --kw-shadow-sm: none; }
  .dc-reel > section { position: absolute; inset: 0; }
  .dc-reel > section > header { position: absolute; inset: 0 auto auto 0; width: 0; height: 0; overflow: hidden; visibility: hidden; }
  .dc-reel > section > div { position: absolute; inset: auto 0 0; visibility: hidden; }
  .dc-reel .kw-egr-readout { position: absolute; bottom: 0; left: 0; visibility: visible; }
  .dc-reel .kw-egr-sep { white-space: pre; }
  .dc-root[data-low-gpu="true"] :where(article,dialog,figure) { box-shadow: none; filter: none; }
  .dc-root[data-still="true"] *, html[data-reduced-motion="true"] .dc-root * {
    animation: none; transition: none;
  }
  @media (prefers-reduced-motion: reduce) {
    .dc-root *, .dc-root *::before, .dc-root *::after { animation: none; transition: none; }
  }
  @media (max-width: 850px) {
    .dc-clock { margin-left: 0; }
  }
  @media (max-width: 600px) {
    .dc-filter.kw-rg-dock-segments { width: 100%; }
    .dc-filter .kw-rg-dock-segment { padding-inline: 2px; font-size: 11px; white-space: normal; }
    .dc-controls { gap: 8px; }
    .dc-index { margin-top: 18px; }
  }
  .dc-root { padding: 0 var(--dc-gutter) 12px; }
  .dc-head, .dc-stage, .dc-index { max-width: 1320px; margin-inline: auto; }
  .dc-mast { display: flex; justify-content: space-between; align-items: end; flex-wrap: wrap; gap: 18px; padding: 24px 0 16px; }
  .dc-heading h1 { font-size: var(--dc-title-size); line-height: 1.02; letter-spacing: -.075em; font-weight: 690; }
  .dc-heading p { margin-top: 9px; color: var(--dc-muted); }
  .dc-stage { display: grid; gap: 24px; margin-top: 18px; align-items: start; }
  .dc-hero { min-width: 0; display: grid; grid-template-columns: minmax(244px,.34fr) minmax(0,1fr); overflow: clip;
    align-items: stretch; border: 1px solid var(--dc-line); border-radius: var(--dc-radius);
    background: radial-gradient(ellipse at 75% 40%, color-mix(in srgb,var(--dc-accent) 6%,var(--dc-panel)),var(--dc-panel) 70%); }
  .dc-hero-info { display: flex; flex-direction: column; justify-content: space-between; align-items: start; gap: 18px;
    padding: clamp(18px,2vw,32px); border-right: 1px solid var(--dc-line); }
  .dc-meta, .dc-band-head span, .dc-card-no { font: 550 11px/1.35 var(--dc-font-mono); color: var(--dc-muted); }
  .dc-meta { text-transform: uppercase; letter-spacing: .11em; }
  .dc-total { width: 6.3ch; height: 65px; font: 54px var(--dc-font-mono); }
  .dc-peak { color: var(--dc-muted); font-size: 12px; }
  .dc-peak strong { color: var(--dc-ink); margin-left: 4px; font-weight: 550; }
  .dc-encoding h2 { margin: 4px 0; font-size: clamp(23px,2.8vw,40px); line-height: 1.08; letter-spacing: -.055em; }
  .dc-encoding p { max-width: 34ch; font-size: 13px; line-height: 1.45; color: var(--dc-muted); }
  .dc-pager { display: flex; align-items: center; gap: 9px; }
  .dc-pager button { border-radius: 50%; padding: 0; width: 33px; height: 33px; font-size: 16px; }
  .dc-position { width: 103px; height: 32px; }
  .dc-position .kw-egr-readout { left: 50%; transform: translateX(-50%); }
  .dc-canvas { min-width: 0; padding: clamp(10px,2vw,28px); display: flex; flex-direction: column; justify-content: center; }
  .dc-plot { display: block; width: 100%; height: var(--dc-plot-height); }
  .dc-root[data-slow=true] { --dc-slow-scale: 4; }
  .dc-guide { fill: none; stroke: var(--dc-grid); stroke-width: 1; }
  .dc-axis { fill: var(--dc-muted); stroke: none; font: 12px var(--dc-font-mono); }
  .dc-datum { cursor: crosshair; }
  .dc-callout path, .dc-callout circle { stroke: var(--dc-ink); stroke-width: 1.3; }
  .dc-callout rect { fill: var(--dc-ink); }
  .dc-callout text { fill: var(--dc-bg); font: 600 12px var(--dc-font-mono); }
  .dc-timeline { display: grid; grid-template-columns: repeat(12,minmax(0,1fr)); gap: 3px; }
  .dc-timeline button { border: 0; padding: 8px 0; background: transparent; }
  .dc-timeline i { display: block; position: relative; overflow: hidden; border-radius: 6px; height: 4px; opacity: .47;
    transition: opacity calc(var(--dc-tempo) * var(--dc-slow-scale) * .25) var(--dc-ease); }
  .dc-time-fill { position: absolute; inset: 0; background: var(--dc-ink); transform-origin: left; animation: dc-tour-progress linear both; }
  @keyframes dc-tour-progress { from { transform: scaleX(0); } to { transform: scaleX(1); } }
  .dc-timeline [aria-pressed=true] i { height: 6px; opacity: 1; }
  .dc-timeline :disabled i { background: var(--dc-track); opacity: .2; }
  .dc-band-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 10px; }
  .dc-band-head h2 { font-size: 20px; letter-spacing: -.04em; }
  .dc-gallery-band, .dc-matrix, .dc-card, .dc-pick { min-width: 0; }
  .dc-matrix, .dc-families { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: var(--dc-gap); }
  .dc-card { position: relative; border: 1px solid var(--dc-line); border-radius: var(--dc-radius); background: var(--dc-panel);
    transition: border-color 160ms var(--dc-ease); }
  .dc-card:hover { border-color: var(--dc-muted); }
  .dc-card[data-active=true] { border-color: var(--dc-accent); background: color-mix(in srgb,var(--dc-panel) 95%,var(--dc-accent)); }
  .dc-pick { display: flex; flex-direction: column; justify-content: space-between; width: 100%; height: 100%;
    align-items: stretch; border: 0; background: transparent; padding: 12px 14px; text-align: left; }
  .dc-card-no { padding-right: 22px; color: var(--dc-ink); }
  .dc-card-no span { color: var(--dc-muted); }
  .dc-mini { display: block; width: 100%; height: clamp(68px,8.4vw,120px); }
  .dc-pick strong { font-size: 16px; font-weight: 630; letter-spacing: -.03em; }
  .dc-inspect { position: absolute; right: 7px; top: 6px; width: 27px; height: 27px; padding: 0;
    background: var(--dc-panel); color: var(--dc-muted); border-radius: 50%; }
  .dc-stage[data-layout="spotlight"] { grid-template-columns: minmax(0,1.25fr) minmax(0,.85fr); gap: 18px; }
  .dc-stage[data-layout="spotlight"] .dc-hero { grid-template-columns: 1fr; }
  .dc-stage[data-layout="spotlight"] .dc-hero-info { border-right: 0; border-bottom: 1px solid var(--dc-line); }
  .dc-stage[data-layout="spotlight"] .dc-matrix { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .dc-stage[data-layout="compact"] .dc-matrix { grid-template-columns: repeat(6,minmax(0,1fr)); gap: 8px; }
  .dc-stage[data-layout="compact"] .dc-plot { height: calc(var(--dc-plot-height) * .65); }
  .dc-stage[data-layout="compact"] .dc-hero-info { gap: 9px; padding: 14px 20px; }
  .dc-stage[data-layout="compact"] .dc-mini { height: 62px; }
  @media(max-width: 950px) {
    .dc-mast { align-items: start; }
    .dc-matrix, .dc-stage[data-layout="compact"] .dc-matrix { grid-template-columns: repeat(3,minmax(0,1fr)); }
    .dc-families { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .dc-plot { height: auto; }
  }
  @media(max-width: 660px) {
    .dc-mast { padding: 20px 0 16px; }
    .dc-hero, .dc-stage[data-layout="spotlight"] { grid-template-columns: 1fr; }
    .dc-hero-info { border-right: 0; border-bottom: 1px solid var(--dc-line); gap: 10px 14px; padding: 14px;
      display: grid; grid-template-columns: minmax(0,1fr) auto; }
    .dc-hero-info > :first-child { grid-column: 1 / -1; }
    .dc-encoding p { font-size: 12px; }
    .dc-pager { align-self: end; gap: 3px; }
    .dc-position { width: 92px; }
    .dc-pager button { width: 28px; height: 28px; }
    .dc-matrix, .dc-stage[data-layout="compact"] .dc-matrix { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 8px; }
    .dc-stage[data-layout="spotlight"] .dc-hero-info { display: flex; padding: 18px; }
    .dc-stage[data-layout="compact"] .dc-plot { height: 135px; }
    .dc-stage[data-layout="compact"] .dc-encoding p { display: none; }
    .dc-mini { height: 68px; }
    .dc-pick { padding: 10px; }
    .dc-families { gap: 8px; }
  }
}
`;
