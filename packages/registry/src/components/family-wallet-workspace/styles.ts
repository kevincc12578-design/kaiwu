import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { buildFamilyThemeCss } from './family-theme.js';

export const FAMILY_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;

@layer reset {
  html, body { margin: 0; min-height: 100%; }
  .fm-workspace, .fm-workspace *, .fm-workspace *::before, .fm-workspace *::after { box-sizing: border-box; }
  .fm-workspace :where(h1, h2, p, ul, dl, dd, figure) { margin: 0; }
  .fm-workspace :where(button, select, input) { font: inherit; color: inherit; }
  .fm-workspace :where(button, select) { cursor: pointer; }
  .fm-workspace ul { padding: 0; list-style: none; }
}
${buildFamilyThemeCss()}

@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}

  .fm-workspace {
    --kw-bg: var(--fm-surface);
    --kw-surface: var(--fm-surface);
    --kw-border: var(--fm-line);
    --kw-ink: var(--fm-ink);
    --kw-font-sans: var(--fm-font-sans);
    --kw-font-mono: var(--fm-font-mono);
    --kw-shadow-sm: none;
    --kw-dock-active-ink: var(--fm-on-primary);
    --kw-dock-active-border: var(--fm-primary);
    --kw-dock-active-bg: var(--fm-primary);
    --kw-dock-hover-bg: var(--fm-raised);
    --kw-dock-focus-ring: var(--fm-accent);
    --kw-dock-dur: var(--fm-duration);
    position: relative;
    display: grid;
    grid-template-columns: var(--fm-rail) minmax(0, 1fr);
    align-items: start;
    gap: var(--fm-gap);
    min-width: 0;
    padding: 14px;
    background: var(--fm-bg);
    color: var(--fm-ink);
    font: 400 14px/1.35 var(--fm-font-sans);
    overflow-wrap: anywhere;
  }
  .fm-skip { position: absolute; top: 0; left: 16px; z-index: 5; transform: translateY(-150%); padding: 8px 12px; background: var(--fm-surface); color: var(--fm-ink); }
  .fm-skip:focus { transform: none; }
  .fm-workspace .fm-rail {
    --kw-dock-w-collapsed: var(--fm-rail);
    --kw-dock-bg: var(--fm-surface);
    --kw-dock-low-gpu-bg: var(--fm-surface);
    --kw-dock-radius: var(--fm-radius);
    --kw-dock-shadow: 0 8px 24px rgb(17 24 39 / .04);
    --kw-dock-backplate-bg: transparent;
    --kw-dock-tip-bg: var(--fm-ink);
    --kw-dock-tip-ink: var(--fm-surface);
    position: sticky;
    top: 14px;
    z-index: 3;
    height: calc(100dvh - 28px);
    min-height: 340px;
    justify-content: space-between;
    align-items: center;
    padding: 14px 8px 8px;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
  .fm-rail .kw-rg-dock-footer { margin-block-start: 0; }
  .fm-rail .kw-rg-dock-nav { overflow: visible; }
  .fm-rail .kw-rg-dock-group { gap: 10px; }
  .fm-brand { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; background: var(--fm-primary); color: var(--fm-on-primary); font-size: 18px; font-weight: 800; }
  .fm-net { font-size: 10px; font-weight: 700; color: var(--fm-muted); white-space: nowrap; }
  .fm-rail .kw-rg-dock-route { width: 48px; height: 48px; min-width: 0; padding: 0; border-radius: 18px; border-color: var(--fm-line); background: var(--fm-inset); color: var(--fm-muted); font-size: 11.5px; font-weight: 700; }
  .fm-rail .kw-rg-dock-icon { width: auto; flex-basis: auto; }
  .fm-rail .kw-rg-dock-route[aria-current=page] { color: var(--fm-on-primary); background: var(--fm-primary); border-color: var(--fm-primary); }

  .fm-stage {
    display: grid;
    min-height: calc(100dvh - 28px);
    gap: var(--fm-gap);
    grid-template-columns: minmax(0, 1.32fr) minmax(0, .88fr);
    grid-template-rows: auto auto 1fr auto;
    grid-template-areas: "head head" "balance actions" "market actions" "receipts receipts";
  }
  .fm-stage[data-layout=tray] { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); grid-template-areas: "head head" "actions balance" "actions market" "receipts receipts"; }
  .fm-stage[data-layout=compact] { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: auto auto 1fr; grid-template-areas: "head head" "balance market" "actions receipts"; }
  .fm-topbar { grid-area: head; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--fm-gap); padding: 10px 16px; min-height: 59px; }
  .fm-topbar, .fm-panel, .fm-dialog { border: 1px solid var(--fm-line); border-radius: var(--fm-radius); background: var(--fm-surface); }
  .fm-account, .fm-filters, .fm-choices, .fm-swatches { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
  .fm-account { flex-wrap: nowrap; gap: 10px; min-width: 0; }
  .fm-avatar { flex: 0 0 32px; height: 32px; border-radius: 50%; background: linear-gradient(135deg, var(--fm-primary), #8b5cf6); }
  .fm-heading h1 { font-size: 15px; font-weight: 750; }
  .fm-mono { color: var(--fm-muted); font: 400 11px/1.35 var(--fm-font-mono); }
  .fm-heading .fm-mono { font-size: 12px; }

  .fm-workspace :where(button, select) { border: 1px solid var(--fm-line); border-radius: 999px; color: var(--fm-ink); background: var(--fm-inset); padding: 6px 12px; font-size: 12px; font-weight: 700; }
  .fm-workspace :where(button, select):hover { border-color: var(--fm-accent); }
  .fm-workspace .fm-soft { padding: 7px 16px; border-color: transparent; font-size: 13px; }
  .fm-workspace .fm-primary { background: var(--fm-primary); color: var(--fm-on-primary); border-color: var(--fm-primary); }
  .fm-periods { border-radius: 999px; padding: 4px; gap: 4px; background: var(--fm-inset); }
  .fm-periods button { text-transform: uppercase; background: transparent; padding: 4px 14px; border: 0; color: var(--fm-muted); }
  .fm-periods button[aria-pressed=true] { background: var(--fm-surface); color: var(--fm-ink); box-shadow: 0 2px 8px rgb(0 0 0 / .06); }

  .fm-portfolio { grid-area: balance; min-width: 0; }
  .fm-market { grid-area: market; display: grid; min-width: 0; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--fm-gap); }
  .fm-actions { grid-area: actions; min-width: 0; }
  .fm-receipts { grid-area: receipts; min-width: 0; }
  .fm-panel { display: flex; flex-direction: column; gap: 10px; padding: 16px 18px; min-width: 0; box-shadow: 0 8px 24px rgb(17 24 39 / .03); }
  .fm-balance, .fm-tray { height: 100%; }
  .fm-card-head, .fm-balance-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
  .fm-panel h2, .fm-dialog h2 { font-size: 14px; }
  .fm-balance-head { align-items: flex-end; }
  .fm-balance-head h2, .fm-eyebrow { font-size: 11px; text-transform: uppercase; font-weight: 400; }
  .fm-reel [data-glyph-value], .fm-reel [data-glyph-value] > div { padding: 0 !important; border: 0 !important; min-height: 0 !important; background: transparent !important; }
  .fm-reel [data-glyph-value] > header { display: none !important; }
  .fm-reel .kw-egr-readout { font-weight: 800 !important; }
  .fm-area, .fm-gauge { color: var(--fm-accent); }
  .fm-workspace[data-theme=light][data-palette=sky-ceramic] :is(.fm-area, .fm-gauge, .fm-legend .fm-eth) { color: var(--fm-primary); }
  .fm-area svg, .fm-gas svg { display: block; width: 100%; height: auto; }
  .fm-area text, .fm-gas text { color: var(--fm-muted); fill: currentColor; font-size: 10px; }
  .fm-badge, .fm-gain { border-radius: 999px; padding: 3px 10px; font-size: 11.5px; font-weight: 700; }
  .fm-badge { background: var(--fm-raised); color: var(--fm-accent); }
  .fm-gain { color: var(--fm-positive); background: color-mix(in srgb, var(--fm-positive) 10%, var(--fm-surface)); }

  .fm-allocation-body { display: flex; flex: 1; flex-wrap: wrap; align-items: center; gap: 14px; }
  .fm-gauge { display: grid; grid-template-columns: minmax(0, 1fr); flex: 0 0 98px; max-width: 100%; height: 98px; justify-items: center; overflow: hidden; }
  .fm-gauge svg { width: calc(98px * 264 / 142); height: 98px; }
  .fm-gauge-readout, .fm-gauge :is(.vx-gauge-track, .vx-gauge-inner) { display: none; }
  /* The shared gauge supplies the segment lengths. Family draws them around a full circle. */
  .fm-gauge .vx-gauge-arc { d: path("M132 19 A52 52 0 1 1 132 123 A52 52 0 1 1 132 19"); stroke: currentColor; stroke-width: 17.4px; }
  .fm-gas svg, .fm-usdc { color: var(--fm-positive); }
  .fm-sol { color: var(--fm-secondary); }
  .fm-legend { flex: 1; display: grid; gap: 4px; font-size: 12.5px; }
  .fm-legend div, .fm-legend dt { display: flex; align-items: center; gap: 7px; }
  .fm-legend dd { margin-left: auto; font-weight: 700; }
  .fm-dot { width: 9px; height: 9px; border-radius: 50%; background: currentColor; }
  .fm-legend .fm-eth { color: var(--fm-accent); }
  .fm-workspace[data-theme=light][data-palette=sky-ceramic] :is(.fm-gas svg, .fm-gauge .fm-usdc, .fm-dot.fm-usdc) { color: #10b981; }
  .fm-workspace[data-theme=light][data-palette=sky-ceramic] :is(.fm-gauge .fm-sol, .fm-dot.fm-sol) { color: #8b5cf6; }
  .fm-savings { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 4px; margin-top: auto; color: var(--fm-muted); font-size: 12px; }
  .fm-savings strong { color: var(--fm-positive); }

  .fm-tray-tabs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
  .fm-tray-tabs button { padding: 6px; color: var(--fm-muted); }
  .fm-tray-tabs button[aria-pressed=true] { background: var(--fm-ink); color: var(--fm-surface); border-color: var(--fm-ink); }
  .fm-sheet { border: 1px solid var(--fm-line); border-radius: 22px; padding: 14px; background: var(--fm-inset); overflow: hidden; transition: border-color var(--fm-duration) var(--fm-ease); }
  .fm-tray[data-action=swap] .fm-sheet { background: color-mix(in srgb, var(--fm-accent) 7%, var(--fm-surface)); }
  .fm-tray[data-action=speed] .fm-sheet { background: color-mix(in srgb, var(--fm-warning) 8%, var(--fm-surface)); }
  .fm-tray[data-action=yield] .fm-sheet { background: color-mix(in srgb, var(--fm-positive) 8%, var(--fm-surface)); }
  .fm-form { display: grid; gap: 10px; }
  .fm-form label { font-size: 13px; color: var(--fm-muted); }
  .fm-form :is(input, select), .fm-amount { border: 1px solid var(--fm-line); border-radius: 14px; padding: 9px 12px; width: 100%; min-width: 0; background: var(--fm-surface); color: var(--fm-ink); font-size: 14px; font-weight: 600; }
  .fm-form label:not(.fm-field) > :is(input, select) { display: block; margin-top: 4px; }
  .fm-form .fm-amount { display: flex; align-items: baseline; flex-wrap: wrap; gap: 3px; color: var(--fm-ink); font-size: 14px; }
  .fm-form .fm-amount input { field-sizing: content; width: auto; max-width: 100%; border: 0; border-radius: 0; padding: 0; }
  .fm-form .fm-amount input::-webkit-inner-spin-button { appearance: none; }
  .fm-workspace .fm-submit { padding: 9px 16px; font-size: 13px; }
  .fm-quote { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px; color: var(--fm-muted); font-size: 13px; }
  .fm-quote strong { color: var(--fm-positive); }
  .fm-meta { color: var(--fm-muted); font-size: 12px; }
  .fm-holdings { display: grid; gap: 7px; margin-top: auto; }
  .fm-holdings li { display: flex; align-items: center; justify-content: space-between; gap: 8px; background: var(--fm-inset); border-radius: 16px; padding: 7px 12px; font-size: 13px; }

  .fm-receipt-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 156px), 1fr)); gap: var(--fm-gap); }
  .fm-receipt-list li { display: grid; align-content: start; gap: 3px; padding: 11px 14px; border: 1px solid var(--fm-line); border-radius: 20px; background: var(--fm-inset); }
  .fm-receipt-list li > div { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 4px; color: var(--fm-muted); font-size: 11.5px; font-weight: 700; }
  .fm-receipt-list li > span { color: var(--fm-accent); font: 500 11px/1.4 var(--fm-font-mono); }
  .fm-filters button { padding: 3px 12px; color: var(--fm-muted); background: var(--fm-surface); }
  .fm-filters button[aria-pressed=true] { background: var(--fm-primary); color: var(--fm-on-primary); border-color: var(--fm-primary); }

  .fm-appearance { grid-column: 2; display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; color: var(--fm-muted); }
  .fm-appearance button { color: inherit; font-weight: 500; }
  .fm-appearance button:hover { color: var(--fm-ink); }
  .fm-appearance [data-layout-choice] { text-transform: capitalize; }
  .fm-appearance [aria-pressed=true] { color: var(--fm-accent); border-color: var(--fm-accent); background: var(--fm-surface); }
  .fm-swatches { gap: 0; }
  .fm-swatches button, .fm-icon-button { display: grid; place-items: center; padding: 3px; }
  .fm-swatches button { width: 26px; height: 26px; border-color: transparent; }
  .fm-swatches i { width: 13px; height: 13px; border-radius: 50%; }
  .fm-icon-button { width: 30px; height: 30px; }
  .fm-icon-button svg { width: 17px; height: 17px; }

  .fm-dialog { width: min(420px, calc(100% - 28px)); max-height: 85vh; padding: 18px; color: var(--fm-ink); }
  .fm-dialog::backdrop { background: rgb(17 24 39 / .45); }
  .fm-dialog p, .fm-dialog .fm-choices, .fm-dialog .fm-quote { margin-block: 12px; }
  .fm-toast { position: fixed; z-index: 4; inset: auto 16px 16px auto; max-width: calc(100% - 32px); border-radius: 9px; color: var(--fm-ink); background: var(--fm-surface); }
  .fm-toast[data-state=open] { padding: 9px 14px; border: 1px solid var(--fm-line); box-shadow: 0 6px 24px #0002; }

  @media (max-width: 1060px) {
    .fm-stage[data-layout] { grid-template-columns: minmax(0, 1fr); grid-template-areas: "head" "balance" "market" "actions" "receipts"; grid-template-rows: auto; }
    .fm-stage[data-layout=tray] { grid-template-areas: "head" "actions" "balance" "market" "receipts"; }
    .fm-stage[data-layout=compact] { grid-template-areas: "head" "balance" "receipts" "market" "actions"; }
  }
  @media (max-width: 740px) {
    .fm-workspace { grid-template-columns: minmax(0, 1fr); padding: 10px; gap: 10px; }
    .fm-workspace .fm-rail { position: static; width: auto; justify-self: stretch; min-height: 0; height: auto; flex-flow: row nowrap; padding: 8px; gap: 5px; }
    .fm-brand { width: 34px; height: 34px; }
    .fm-rail .kw-rg-dock-nav { flex: 0 1 auto; }
    .fm-rail .kw-rg-dock-group { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
    .fm-rail .kw-rg-dock-route { width: clamp(34px, 10vw, 48px); height: 38px; border-radius: 13px; }
    .fm-stage { gap: 10px; }
    .fm-topbar, .fm-panel { padding-inline: 12px; }
    .fm-appearance { grid-column: 1; }
  }
  @media (max-width: 440px) {
    .fm-market { grid-template-columns: minmax(0, 1fr); }
    .fm-periods button { padding-inline: 10px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .fm-workspace *, .fm-workspace *::before, .fm-workspace *::after { animation: none; transition: none; scroll-behavior: auto; }
  }
  .fm-workspace[data-reduced-motion=true] *, .fm-workspace[data-reduced-motion=true] *::before, .fm-workspace[data-reduced-motion=true] *::after { animation: none; transition: none; }
}
@layer locked-eu-guard {
  .fm-workspace [data-kaiwu-active=true] { outline: 2px solid var(--fm-accent); outline-offset: -2px; }
  .fm-workspace :is(button, input, select, a):focus-visible { outline: 2px solid var(--fm-accent); outline-offset: 2px; }
}
`;
