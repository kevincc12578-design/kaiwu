import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { buildFamilyThemeCss } from './family-theme.js';

export const FAMILY_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;

@layer reset {
  html, body { margin: 0; min-height: 100%; }
  .fm-workspace, .fm-workspace *, .fm-workspace *::before, .fm-workspace *::after { box-sizing: border-box; }
  .fm-workspace :where(h1, h2, h3, p, ul, dl, dd, figure) { margin: 0; }
  .fm-workspace :where(button, select, input) { font: inherit; color: inherit; }
  .fm-workspace :where(button, select) { cursor: pointer; }
  .fm-workspace :where(ul) { padding: 0; list-style: none; }
}
${buildFamilyThemeCss()}

@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}
  .fm-workspace {
    --kw-bg: var(--fm-inset);
    --kw-surface: var(--fm-surface);
    --kw-surface-elevated: var(--fm-raised);
    --kw-border: var(--fm-line);
    --kw-ink: var(--fm-ink);
    --kw-ink-muted: var(--fm-muted);
    --kw-accent: var(--fm-primary);
    --kw-accent-ink: var(--fm-on-primary);
    --kw-font-sans: var(--fm-font-sans);
    --kw-font-mono: var(--fm-font-mono);
    --kw-dock-active-ink: var(--fm-accent);
    --kw-dock-active-border: var(--fm-accent);
    --kw-dock-active-bg: var(--fm-raised);
    --kw-dock-hover-bg: var(--fm-raised);
    --kw-dock-focus-ring: var(--fm-accent);
    --kw-dock-dur: var(--fm-duration);
    --kw-dock-segment-bg: var(--fm-surface);
    --kw-shadow-sm: none;
    --kw-radius-sm: 6px;
    --kw-radius-md: 8px;
    --kw-radius-lg: var(--fm-radius);
    display: grid;
    grid-template-columns: var(--fm-rail) minmax(0, 1fr);
    align-items: start;
    gap: var(--fm-gap);
    width: 100%;
    min-width: 0;
    min-height: 100vh;
    padding: clamp(12px, 1.5vw, 24px);
    background-color: var(--fm-bg);
    color: var(--fm-ink);
    font: 500 14px/1.45 var(--fm-font-sans);
    overflow-wrap: anywhere;
  }
  .fm-workspace [hidden] { display: none; }
  .fm-skip { position: absolute; top: 0; left: 8px; z-index: 5; transform: translateY(-150%); padding: 8px 12px; background: var(--fm-surface); color: var(--fm-ink); }
  .fm-skip:focus { transform: none; }
  .fm-workspace .fm-rail {
    --kw-dock-w-collapsed: var(--fm-rail);
    --kw-dock-bg: var(--fm-surface);
    --kw-dock-low-gpu-bg: var(--fm-surface);
    --kw-dock-radius: var(--fm-radius);
    --kw-dock-shadow: none;
    --kw-dock-backplate-bg: var(--fm-raised);
    --kw-dock-tip-bg: var(--fm-ink);
    --kw-dock-tip-ink: var(--fm-surface);
    position: sticky; top: 16px; z-index: 3; gap: 14px; align-items: stretch;
    width: var(--fm-rail); padding: 7px; backdrop-filter: none; min-width: 0;
  }
  .fm-brand { display: grid; place-items: center; margin: 2px auto; width: 34px; height: 34px; border-radius: 10px; color: var(--fm-on-primary); background: var(--fm-primary); }
  .fm-brand svg { width: 24px; height: 24px; fill: currentColor; stroke-width: 1; }
  .fm-rail .kw-rg-dock-route { min-width: 0; min-height: 42px; }
  .fm-stage { display: grid; min-width: 0; align-items: stretch; align-content: start; gap: var(--fm-gap); }
  .fm-stage > *, .fm-panel, .fm-card-head > *, .fm-stage > * > article { min-width: 0; }
  .fm-topbar {
    grid-area: head;
    display: flex; align-items: center; gap: clamp(8px, 1vw, 16px); justify-content: space-between;
    padding: 7px 14px; min-height: 60px; border: 1px solid var(--fm-line); border-radius: var(--fm-radius);
    background-color: var(--fm-surface);
  }
  .fm-heading { min-width: 0; flex: 1 1 auto; }
  .fm-heading h1 { font-size: clamp(17px, 1.5vw, 23px); font-weight: 720; line-height: 1.2; letter-spacing: -.035em; }
  .fm-heading p, .fm-meta { color: var(--fm-muted); font-size: 12px; }
  .fm-topbar .kw-rg-dock-segments { flex: 0 1 auto; min-width: 0; font-size: 12px; background-color: var(--fm-inset); }
  .fm-topbar .kw-rg-dock-segment { min-height: 29px; }
  .fm-appearance, .fm-inline, .fm-choices, .fm-swatches { display: inline-flex; align-items: center; justify-content: flex-start; flex-wrap: wrap; gap: 5px; min-width: 0; }
  .fm-appearance { gap: 8px; }
  .fm-stage :where(button:not(.kw-rg-dock-segment), select), .fm-dialog :where(button, select) {
    border: 1px solid var(--fm-line); border-radius: 7px; min-height: 31px; max-width: 100%; padding: 5px 10px;
    color: var(--fm-ink); background-color: var(--fm-inset); font-size: 12px; font-weight: 600;
  }
  .fm-stage :where(button, select):hover, .fm-dialog button:hover { border-color: var(--fm-accent); }
  .fm-workspace .fm-primary { background-color: var(--fm-primary); color: var(--fm-on-primary); padding-inline: 13px; min-height: 34px; }
  .fm-choices { gap: 3px; }
  .fm-choices button { text-transform: capitalize; }
  .fm-choices button[aria-pressed=true] { color: var(--fm-accent); border-color: var(--fm-accent); background: var(--fm-surface); }
  .fm-swatches { gap: 0; }
  .fm-swatches button { display: grid; place-items: center; border: 1px solid transparent; border-radius: 50%; width: 24px; height: 24px; min-height: 24px; padding: 3px; background: transparent; }
  .fm-swatches button[aria-pressed=true] { border-color: var(--fm-ink); }
  .fm-swatches i { display: block; border-radius: 50%; width: 13px; height: 13px; }
  .fm-icon-button { display: grid; place-items: center; width: 32px; padding: 3px; }
  .fm-icon-button svg { width: 17px; height: 17px; }
  .fm-panel, .fm-dialog {
    border: 1px solid var(--fm-line); border-radius: var(--fm-radius); padding: clamp(14px, 1.5vw, 24px); background-color: var(--fm-surface);
  }
  .fm-card-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; margin-block-end: 16px; }
  .fm-workspace h2 { color: var(--fm-ink); font-size: clamp(17px, 1.6vw, 23px); line-height: 1.18; letter-spacing: -.045em; font-weight: 690; }
  .fm-workspace h3 { font-size: 14px; letter-spacing: -.015em; }
  .fm-eyebrow { margin-block-end: 4px; color: var(--fm-muted); font: 600 11px/1.4 var(--fm-font-mono); text-transform: uppercase; letter-spacing: .08em; }
  .fm-workspace [data-glyph-value] { --kw-shadow-sm: none; }
  .fm-workspace [data-glyph-value] > header > span:last-child { display: none; }
  .fm-dialog { width: min(410px, calc(100% - 28px)); max-height: 85vh; color: var(--fm-ink); font: inherit; }
  .fm-dialog::backdrop { background: rgb(8 12 21 / .65); }
  .fm-dialog input, .fm-form input, .fm-form select {
    display: block; width: 100%; margin-top: 5px; padding: 9px 10px; border: 1px solid var(--fm-line);
    border-radius: 8px; color: var(--fm-ink); background: var(--fm-inset);
  }
  .fm-form { display: grid; gap: 14px; }
  .fm-form label { color: var(--fm-muted); font-size: 13px; font-weight: 600; }
  .fm-toast { position: fixed; z-index: 4; inset: auto 16px 16px auto; max-width: calc(100% - 32px); border-radius: 9px; color: var(--fm-ink); background-color: var(--fm-surface); }
  .fm-toast[data-state=open] { padding: 9px 14px; border: 1px solid var(--fm-line); box-shadow: 0 6px 24px #0002; }

  @media (max-width: 1150px) {
    .fm-topbar { flex-wrap: wrap; justify-content: flex-start; }
    .fm-heading { flex: 1 1 210px; }
  }
  @media (max-width: 740px) {
    .fm-workspace { grid-template-columns: 44px minmax(0, 1fr); gap: 7px; padding: 8px; }
    .fm-workspace .fm-rail { --kw-dock-w-collapsed: 44px; top: 8px; display: flex; flex-direction: column; flex-wrap: nowrap; width: 44px; padding: 3px; }
    .fm-rail .kw-rg-dock-nav, .fm-rail .kw-rg-dock-group { display: grid; grid-template-columns: minmax(0,1fr); width: 100%; overflow: visible; }
    .fm-rail .kw-rg-dock-route { width: 100%; }
    .fm-stage { gap: 10px; }
    .fm-topbar { padding: 11px; gap: 7px; }
    .fm-heading { flex-basis: 100%; }
    .fm-appearance { flex-wrap: wrap; gap: 4px; }
    .fm-choices button { padding-inline: 6px; }
    .fm-topbar .kw-rg-dock-segments { width: 100%; }
    .fm-panel { padding: 13px; }
    .fm-card-head { margin-block-end: 10px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .fm-workspace *, .fm-workspace *::before, .fm-workspace *::after { animation-duration: 0s; transition-duration: 0s; }
  }
  .fm-workspace[data-reduced-motion=true] *, .fm-workspace[data-reduced-motion=true] *::before, .fm-workspace[data-reduced-motion=true] *::after { animation-duration: 0s; transition-duration: 0s; }
  .fm-workspace[data-low-gpu=true] { background-image: none; }

  .fm-workspace { background-image: radial-gradient(ellipse at 85% 5%, color-mix(in srgb,var(--fm-secondary) 5%,transparent), transparent 60%); }
  .fm-stage { grid-template-columns: minmax(0,1.52fr) minmax(0,1fr); grid-template-areas: "head head" "balance actions" "market actions" "receipts receipts"; }
  .fm-stage[data-layout=tray] { grid-template-columns: minmax(0,1fr) minmax(0,1.25fr); grid-template-areas: "head head" "actions balance" "actions market" "receipts receipts"; }
  .fm-stage[data-layout=compact] { grid-template-columns: repeat(2,minmax(0,1fr)); grid-template-areas: "head head" "balance market" "actions receipts"; }
  .fm-portfolio { grid-area: balance; }
  .fm-market { grid-area: market; display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: var(--fm-gap); }
  .fm-actions { grid-area: actions; }
  .fm-receipts { grid-area: receipts; }
  .fm-stage[data-layout=compact] .fm-market { align-content: center; }
  .fm-brand { border-radius: 50%; background: var(--fm-raised); color: var(--fm-accent); }
  .fm-topbar { border-radius: 16px; }
  .fm-periods { padding: 3px; border-radius: 18px; background: var(--fm-inset); border: 1px solid var(--fm-line); }
  .fm-periods button { border-color: transparent; border-radius: 16px; background: transparent; }
  .fm-choices button[aria-pressed=false] { color: var(--fm-muted); }
  .fm-card-head { margin-bottom: 10px; }
  .fm-balance { height: 100%; }
  .fm-balance h2 { font-size: 16px; color: var(--fm-muted); letter-spacing: 0; }
  .fm-gain, .fm-network, .fm-action-tag { display: inline-flex; align-items: center; gap: 5px; width: max-content; max-width: 100%; padding: 3px 9px; border-radius: 16px; font-size: 12px; font-weight: 650; }
  .fm-network, .fm-action-tag { background: var(--fm-inset); border: 1px solid var(--fm-line); color: var(--fm-accent); }
  .fm-network i { width: 7px; height: 7px; background: var(--fm-positive); border-radius: 50%; }
  .fm-gain { background: var(--fm-inset); border: 1px solid var(--fm-line); color: var(--fm-positive); font-family: var(--fm-font-mono); }
  .fm-reel { --kw-bg: transparent; --kw-border: transparent; --kw-surface: transparent; margin: -14px 0 -16px -13px; max-width: calc(100% + 13px); }
  .fm-reel [data-glyph-value] { align-items: flex-start; }
  .fm-reel [data-glyph-value] > header > span { display: none; }
  .fm-area svg { display: block; width: 100%; height: clamp(115px,10vw,155px); }
  .fm-area figcaption, .fm-axis { display: flex; justify-content: space-between; margin-top: 6px; color: var(--fm-muted); font: 11px var(--fm-font-mono); }
  .fm-area figcaption { padding-inline: 1.5%; }
  .fm-allocation h2, .fm-gas h2 { font-size: 17px; }
  .fm-gauge { position: relative; width: min(100%,154px); margin: 7px auto 5px; }
  .fm-gauge svg { display: block; width: 100%; height: auto; }
  .fm-gauge .vx-gauge-track { stroke: var(--fm-line); }
  .fm-gauge .vx-gauge-inner { stroke: var(--fm-raised); }
  .fm-gauge .fm-eth { stroke: var(--fm-accent); }
  .fm-gauge .fm-usdc { stroke: var(--fm-positive); }
  .fm-gauge .fm-sol { stroke: var(--fm-secondary); }
  .fm-gauge-center { position: absolute; inset: auto 0 0; display: grid; justify-items: center; line-height: 1.1; }
  .fm-gauge-total { font-size: 22px; font-weight: 750; }
  .fm-gauge-key { display: flex; justify-content: space-evenly; flex-wrap: wrap; gap: 7px; margin-top: 11px; }
  .fm-gauge-key div { text-align: center; }
  .fm-gauge-key dt { font: 11px var(--fm-font-mono); color: var(--fm-muted); }
  .fm-weight { font-weight: 700; }
  .fm-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 4px; }
  .fm-dot.fm-eth { background: var(--fm-accent); }
  .fm-dot.fm-usdc { background: var(--fm-positive); }
  .fm-dot.fm-sol { background: var(--fm-secondary); }
  .fm-gas-rate { color: var(--fm-muted); margin: 12px 0 3px; font-family: var(--fm-font-mono); }
  .fm-gas-rate strong { font-size: 25px; color: var(--fm-ink); }
  .fm-gas svg { display: block; width: 100%; max-height: 65px; }
  .fm-savings { margin-top: 12px; font-size: 12px; color: var(--fm-positive); }
  .fm-tray { height: 100%; }
  .fm-sheet { margin-block: 14px 18px; padding: 15px; background: var(--fm-inset); border: 1px solid var(--fm-line); border-radius: 13px;
    transition: border-radius var(--fm-duration) var(--fm-ease); }
  .fm-tray .fm-form { gap: 11px; }
  .fm-tray[data-action=swap] .fm-sheet { border-radius: 18px 18px 8px 8px; }
  .fm-tray[data-action=yield] .fm-sheet { border-radius: 18px; }
  .fm-quote { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px; color: var(--fm-muted); font-size: 13px; }
  .fm-quote strong { color: var(--fm-positive); }
  .fm-submit { display: flex; align-items: center; justify-content: space-between; font-size: 14px; }
  .fm-submit span { font-size: 16px; line-height: 1; }
  .fm-holdings { margin-top: 8px; }
  .fm-holdings li { display: flex; align-items: center; gap: 9px; padding: 7px 0; border-top: 1px solid var(--fm-line); }
  .fm-holdings strong { margin-left: auto; }
  .fm-token { display: grid; place-items: center; width: 27px; height: 27px; border-radius: 50%; background: var(--fm-raised); color: var(--fm-accent); font-weight: 750; }
  .fm-token-usdc { color: var(--fm-positive); }
  .fm-token-sol { color: var(--fm-secondary); }
  .fm-receipt-list { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%, 185px),1fr)); gap: 9px; margin-top: 12px; }
  .fm-receipt-list li { display: grid; align-content: start; gap: 5px; min-width: 0; padding: 12px; border: 1px solid var(--fm-line); border-radius: 11px; background-color: var(--fm-inset); }
  .fm-receipt-list li > div { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 4px; }
  .fm-receipt-list li > span { color: var(--fm-accent); font-family: var(--fm-font-mono); }
  .fm-receipt-list small { color: var(--fm-muted); }
  .fm-action-tag { background: var(--fm-surface); padding: 1px 7px; font-size: 11px; }
  .fm-tag-swap { color: var(--fm-secondary); }
  .fm-tag-yield { color: var(--fm-positive); }
  .fm-tag-speed { color: var(--fm-warning); }
  .fm-dialog p, .fm-dialog .fm-choices, .fm-dialog .fm-quote { margin-block: 12px; }
  @media (max-width: 940px) {
    .fm-stage, .fm-stage[data-layout=tray], .fm-stage[data-layout=compact] { grid-template-columns: minmax(0,1fr); }
    .fm-stage { grid-template-areas: "head" "balance" "market" "actions" "receipts"; }
    .fm-stage[data-layout=tray] { grid-template-areas: "head" "actions" "receipts" "balance" "market"; }
    .fm-stage[data-layout=compact] { grid-template-areas: "head" "balance" "receipts" "actions" "market"; }
  }
  @media (max-width: 540px) {
    .fm-market { grid-template-columns: minmax(0,1fr); gap: 10px; }
    .fm-sheet { padding: 11px; }
    .fm-gauge { max-width: 135px; }
  }
}
@layer locked-eu-guard {
  .fm-workspace [data-kaiwu-active=true] { outline: 2px solid var(--fm-accent); outline-offset: -2px; }
  .fm-workspace :is(button, input, select, a):focus-visible { outline: 2px solid var(--fm-accent); outline-offset: 2px; }
}
`;
