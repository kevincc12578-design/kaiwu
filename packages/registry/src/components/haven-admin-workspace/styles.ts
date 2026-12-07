import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { buildHavenThemeCss } from './haven-theme.js';

export const HAVEN_STYLES_CSS = [
  '@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;',
  `@layer reset {
  body:has(.hv-shell) {
    margin: 0;
    min-block-size: 100dvh;
    background-color: var(--hv-room-from);
    background-image:
      radial-gradient(ellipse 46% 52% at 14% 78%, #E2DED64A, transparent 62%),
      radial-gradient(ellipse 44% 56% at 88% 22%, #EBE8E56B, transparent 60%),
      radial-gradient(ellipse 48% 48% at 52% 48%, #726E6873, transparent 68%),
      linear-gradient(125deg, var(--hv-room-from), color-mix(in srgb, var(--hv-room-from) 68%, var(--hv-ink)) 42%,
        color-mix(in srgb, var(--hv-room-to) 55%, var(--hv-ink)) 76%, var(--hv-room-to));
    color: var(--hv-ink);
  }
  html[data-theme="dark"][data-palette="glacier-glass"] body:has(.hv-shell) {
    background-image:
      linear-gradient(180deg, #18181A2E, #18181A57),
      radial-gradient(ellipse 46% 52% at 14% 78%, #E2DED65C, transparent 62%),
      radial-gradient(ellipse 44% 56% at 88% 22%, #EBE8E56B, transparent 60%),
      radial-gradient(ellipse 48% 48% at 52% 48%, #726E6873, transparent 68%),
      linear-gradient(125deg, var(--hv-room-from) 0%, #86827B 42%, #ABA69E 76%, var(--hv-room-to) 100%);
  }
  .hv-shell, .hv-shell *, .hv-shell *::before, .hv-shell *::after { box-sizing: border-box; }
  .hv-shell :where(h1, h2, h3, p, ul, figure, dl, dd) { margin: 0; }
  .hv-shell :where(ul) { list-style: none; padding: 0; }
  .hv-shell :where(button, input, select) { font: inherit; color: inherit; }
  .hv-shell :where(button, summary) { cursor: pointer; }
  .hv-shell [hidden] { display: none; }
  .hv-shell :focus-visible { outline: 2px solid var(--hv-accent); outline-offset: 2px; }
}`,
  buildHavenThemeCss(),
  `@layer base-layout.kaiwu-dock { ${REFRACTIVE_GLASS_DOCK_CSS} }`,
  `@layer base-layout {
  .hv-shell {
    --kw-bg: var(--hv-glass-window);
    --kw-surface: var(--hv-glass-card);
    --kw-surface-elevated: color-mix(in srgb, var(--hv-glass-card) 94%, var(--hv-ink));
    --kw-border: var(--hv-border);
    --kw-ink: var(--hv-ink);
    --kw-ink-muted: var(--hv-muted);
    --kw-accent: var(--hv-accent);
    --kw-accent-ink: var(--hv-accent-ink);
    --kw-font-sans: var(--hv-font-sans);
    --kw-font-mono: ui-monospace, Consolas, monospace;
    --kw-radius-lg: var(--hv-radius);
    --kw-radius-md: 10px;
    --kw-shadow-sm: none;
    --kw-dock-bg: var(--hv-dock-bg);
    --kw-dock-border: var(--hv-dock-border);
    --kw-dock-shadow: inset 0 1px #E6F2FF22, 0 6px 18px #12203126;
    --kw-dock-radius: var(--hv-radius);
    --kw-dock-ink: var(--hv-ink);
    --kw-dock-ink-muted: var(--hv-muted);
    --kw-dock-hover-bg: color-mix(in srgb, var(--hv-dock-active-bg) 37%, transparent);
    --kw-dock-active-bg: var(--hv-dock-active-bg);
    --kw-dock-active-ink: var(--hv-ink);
    --kw-dock-active-border: color-mix(in srgb, var(--hv-accent) 44%, var(--hv-border));
    --kw-dock-backplate-bg: var(--hv-dock-backplate-bg);
    --kw-dock-badge-bg: var(--hv-accent);
    --kw-dock-badge-ink: var(--hv-accent-ink);
    --kw-dock-badge-hot-bg: var(--hv-danger);
    --kw-dock-badge-hot-ink: var(--hv-glass-window);
    --kw-dock-w-expanded: var(--hv-dock-w);
    --kw-dock-w-collapsed: var(--hv-dock-w);
    --kw-dock-dur: 200ms;
    --kw-dock-segment-bg: var(--hv-dock-active-bg);
    --kw-dock-tip-bg: var(--hv-ink);
    --kw-dock-tip-ink: var(--hv-glass-window);
    position: relative;
    contain: layout;
    display: grid;
    grid-template-columns: var(--hv-dock-w) minmax(0, 1fr);
    align-items: stretch;
    gap: var(--hv-gap);
    inline-size: min(calc(100% - 36px), 1410px);
    block-size: calc(100dvh - 30px);
    margin: 15px auto;
    padding: var(--hv-gap);
    border: 1px solid color-mix(in srgb, var(--hv-border) 90%, #fff);
    border-radius: 30px;
    background-color: var(--hv-glass-window);
    box-shadow: inset 0 1px 0 #FFFFFF6B, 0 28px 65px #0A0C106B;
    color: var(--hv-ink);
    font: 500 13.5px/1.42 var(--hv-font-sans);
    -webkit-font-smoothing: antialiased;
  }
  .hv-shell[data-low-gpu="true"] { contain: none; }
  .hv-shell[data-low-gpu="true"] :is(.hv-card, .hv-rail) { box-shadow: none; }
  .hv-sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .hv-shell h1 { font-size: clamp(19px, 1.7vw, 25px); line-height: 1.13; letter-spacing: -.045em; overflow-wrap: anywhere; }
  .hv-shell h2 { font-size: 16px; line-height: 1.18; letter-spacing: -.022em; }
  .hv-shell h3 { font-size: 14px; line-height: 1.25; }
  .hv-muted { color: var(--hv-muted); font-size: 12px; }
  .hv-positive { color: var(--hv-positive); font-size: 12px; font-weight: 650; }
  .hv-danger { color: var(--hv-danger); font-size: 11px; font-weight: 700; }
  .hv-delta { padding: 2px 7px; border-radius: 99px; background: color-mix(in srgb, var(--hv-positive) 9%, transparent); font-size: 10.5px; }
  .hv-amount { font-variant-numeric: tabular-nums; font-size: clamp(24px, 2.45vw, 36px); line-height: 1; letter-spacing: -.055em; }
  .hv-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
  .hv-inline { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; }
  .hv-icon { display: block; width: 18px; height: 18px; flex: none; }
  .hv-chip {
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    min-block-size: 32px; min-inline-size: 32px; padding: 4px 10px;
    border: 1px solid var(--hv-border); border-radius: 10px; background: var(--hv-glass-card);
    font-size: 12px; font-weight: 650; line-height: 1.2; white-space: nowrap;
    transition: background-color 180ms var(--hv-ease), border-color 180ms var(--hv-ease);
  }
  .hv-chip:hover:not(:disabled) { border-color: var(--hv-accent); }
  .hv-chip:disabled { cursor: default; opacity: .58; }
  .hv-chip--primary { background-color: var(--hv-accent); border-color: var(--hv-accent); color: var(--hv-accent-ink); }
  .hv-chip--icon { padding-inline: 6px; }
  .hv-pill, .hv-round { border-radius: 99px; background: color-mix(in srgb, var(--hv-ink) 9%, transparent); }
  .hv-pill { padding-inline: 12px; min-block-size: 34px; }
  .hv-pill .hv-icon { inline-size: 14px; block-size: 14px; }
  .hv-round { inline-size: 30px; min-inline-size: 30px; block-size: 30px; min-block-size: 30px; padding: 0; font-size: 16px; }
  .hv-add, .hv-team .hv-round { inline-size: 36px; block-size: 36px; }
  .hv-add { border-style: dashed; }
  .hv-badge { display: inline-flex; align-items: center; gap: 5px; padding: 3px 7px; border: 1px solid var(--hv-border); border-radius: 99px; font-size: 11px; color: var(--hv-muted); }
  .hv-dot { inline-size: 7px; block-size: 7px; border-radius: 50%; background-color: var(--hv-positive); box-shadow: 0 0 10px color-mix(in srgb, var(--hv-positive) 50%, transparent); }
  .hv-rail { z-index: 2; min-block-size: 0; padding: 12px 6px; gap: 6px; transition: none; backdrop-filter: none; -webkit-backdrop-filter: none; }
  .hv-rail .kw-rg-dock-nav, .hv-rail .kw-rg-dock-group { gap: 6px; }
  .hv-rail .kw-rg-dock-route { min-width: 42px; min-height: 42px; border-radius: 14px; color: var(--hv-muted); }
  .hv-rail .kw-rg-dock-route[aria-current="page"] { color: var(--hv-ink); }
  .hv-rail .kw-rg-dock-badge { font-size: 10px; }
  .hv-rail .kw-rg-dock-footer { display: grid; justify-items: stretch; gap: 5px; }
  .hv-rail .hv-chip { background: transparent; border-color: transparent; min-block-size: 42px; }
  .hv-rail .hv-chip:hover { border-color: var(--hv-border); }
  .hv-stage {
    contain: layout style;
    display: flex; flex-direction: column; gap: var(--hv-gap); min-inline-size: 0; min-block-size: 0;
    overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--hv-border) transparent;
  }
  .hv-topbar {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
    gap: 8px 14px; min-block-size: 42px; min-inline-size: 0; padding: 0 4px;
  }
  .hv-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .hv-account {
    display: grid; place-items: center; flex: none; inline-size: 36px; block-size: 36px; border-radius: 50%;
    border: 1px solid #FFFFFFAF; background-color: var(--hv-accent); color: var(--hv-accent-ink);
    background-image: linear-gradient(145deg, #FFFFFF24, transparent 75%); font-weight: 750; font-size: 12px;
  }
  .hv-domain-tabs.kw-rg-dock-segments { border: 0; inline-size: min(100%, 358px); font-size: 16px; }
  .hv-domain-tabs .kw-rg-dock-segment { min-height: 36px; padding-inline: 3px; }
  .hv-domain-tabs[data-variant="underline"] .kw-rg-dock-segment-indicator {
    block-size: 2.5px; border-radius: 99px;
    background: linear-gradient(90deg, var(--hv-accent), #F4FAFF 55%, #B9E9FE);
    box-shadow: 0 0 10px #8BB6F997; scale: .89 1;
  }
  .hv-shell .kw-rg-dock-segment { min-height: 29px; padding-inline: 7px; }
  .hv-range.kw-rg-dock-segments { --kw-dock-hover-bg: #80808035; --kw-dock-segment-bg: #9BA4B242; border: 0; border-radius: 99px; }
  .hv-shell .hv-range .kw-rg-dock-segment { min-height: 22px; padding: 3px 9px; font-size: 11px; }
  .hv-range .kw-rg-dock-segment-indicator { border-radius: 99px; box-shadow: inset 0 1px 0 #FFFFFF40; }
  .hv-board {
    flex: none; display: grid; gap: var(--hv-gap); align-items: stretch;
    grid-template-columns: minmax(0, .95fr) minmax(0, 1.45fr) minmax(0, 1.15fr);
    grid-template-areas: "target commercial telemetry";
  }
  .hv-stage[data-layout="focus"] .hv-board {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.75fr);
    grid-template-areas: "target commercial" "telemetry telemetry";
  }
  .hv-stage[data-layout="ops"] .hv-board {
    grid-template-columns: minmax(0, 1.28fr) minmax(0, 1.42fr) minmax(0, 1fr);
    grid-template-areas: "telemetry commercial target";
  }
  .hv-board > * { min-inline-size: 0; }
  .hv-board[hidden] { display: none; }
  .hv-target-column { grid-area: target; display: flex; flex-direction: column; gap: var(--hv-gap); }
  .hv-commercial {
    grid-area: commercial; display: grid; gap: var(--hv-gap); grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: minmax(224px, auto) minmax(205px, auto) minmax(161px, auto);
    grid-template-areas: "revenue revenue" "leads approvals" "sales sales";
  }
  .hv-telemetry { grid-area: telemetry; display: flex; flex-direction: column; gap: var(--hv-gap); }
  .hv-stage[data-layout="focus"] .hv-telemetry { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .hv-stage[data-layout="ops"] .hv-commercial { grid-template-areas: "approvals approvals" "revenue revenue" "leads leads" "sales sales"; grid-template-rows: auto; }
  .hv-card {
    position: relative; isolation: isolate; min-inline-size: 0;
    border: 1px solid var(--hv-border); border-radius: var(--hv-radius); padding: 16px 18px;
    background-color: var(--hv-glass-card);
    background-image: linear-gradient(165deg, #DCEDFF24, transparent 78%);
    background-size: 100% 32px; background-repeat: no-repeat;
    box-shadow: inset 0 1px 0 #FFFFFF47, 0 10px 26px #0A0C162B;
  }
  .hv-card::after {
    content: ''; position: absolute; inset: 0; padding: 1px; border-radius: inherit;
    pointer-events: none; opacity: 0;
    background: radial-gradient(125px at var(--kw-sheen-x, 50%) var(--kw-sheen-y, 0%), color-mix(in srgb, var(--hv-accent) 68%, #E8F5FF), transparent);
    mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
    mask-composite: exclude;
    transition: opacity 180ms var(--hv-ease);
  }
  .hv-card[data-sheen="active"]::after { opacity: .78; }
  .hv-team { min-block-size: 122px; }
  .hv-people { display: flex; align-items: center; margin-block-start: 14px; }
  .hv-people li + li { margin-inline-start: -6px; }
  .hv-avatar, .hv-avatar-overflow { display: block; inline-size: 38px; block-size: 38px; }
  .hv-avatar text { fill: #FFF; font: 750 12px var(--hv-font-sans); }
  .hv-avatar-overflow { display: grid; place-items: center; border-radius: 50%; background: color-mix(in srgb, var(--hv-ink) 12%, var(--hv-glass-window)); border: 1.5px solid var(--hv-muted); font-size: 11.5px; font-weight: 750; }
  .hv-target-card { flex: 1; display: flex; flex-direction: column; justify-content: space-between; gap: 14px; min-block-size: 420px; }
  .hv-target-card > .hv-row { align-items: start; }
  .hv-target-card .hv-muted { margin-block-start: 3px; }
  .hv-gauge {
    position: relative; isolation: isolate; inline-size: min(100%, 210px); aspect-ratio: 1;
    margin: auto; display: grid; place-items: center;
    border-radius: 50%;
  }
  .hv-gauge > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .hv-gauge .hv-orbit { inline-size: 88%; max-inline-size: 88%; }
  .hv-orbit .kw-rg-dock-orbit-graphic { inline-size: 100%; block-size: auto; }
  .hv-orbit .kw-rg-dock-orbit-readout { display: none; }
  .hv-gauge-ticks { color: color-mix(in srgb, var(--hv-muted) 58%, transparent); }
  .hv-gauge-forecast { color: var(--hv-accent); }
  .hv-gauge-readout {
    --kw-bg: transparent; --kw-surface: transparent; --kw-border: transparent;
    position: absolute; inset: 0; display: grid; place-items: stretch;
  }
  .hv-gauge-readout > .kw-root { justify-content: center; margin-block-end: 24px; }
  .hv-gauge-readout > .kw-root > header { position: absolute; block-size: 0; overflow: hidden; visibility: hidden; }
  .hv-gauge-caption { position: absolute; inset-block-start: 54%; inset-inline: 0; display: grid; gap: 1px; text-align: center; font-size: 11px; color: var(--hv-muted); }
  .hv-gauge-caption strong { color: color-mix(in srgb, var(--hv-ink) 48%, var(--hv-accent)); }
  .hv-dial-controls { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 14px; margin-block-end: 13px; font-size: 12px; }
  .hv-metric-orbs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; margin-block-start: 6px; padding-block-start: 8px; border-block-start: 1px solid var(--hv-border); }
  .hv-metric-orbs button { display: grid; gap: 5px; justify-items: center; padding: 0; border: 0; background: transparent; color: var(--hv-muted); font-size: 10.5px; }
  .hv-metric-orbs button span { display: grid; place-items: center; inline-size: 36px; block-size: 36px; border-radius: 50%; border: 1px solid var(--hv-border); background: #80808026; font-weight: 750; }
  .hv-metric-orbs button[aria-pressed="true"] { color: var(--hv-ink); font-weight: 750; }
  .hv-metric-orbs button[aria-pressed="true"] span { background: #FFF; color: #1D222B; border-color: #797573; }
  .hv-revenue { grid-area: revenue; display: flex; flex-direction: column; justify-content: space-between; gap: 7px; }
  .hv-revenue > .hv-row { align-items: start; }
  .hv-revenue h2 { font-size: 11px; font-weight: 650; }
  .hv-revenue .hv-amount { display: inline-block; margin-block: 7px 3px; }
  .hv-trend { display: block; inline-size: 100%; block-size: 92px; overflow: visible; }
  .hv-revenue > .hv-trend { margin-inline: auto; inline-size: 90%; }
  .hv-leads { grid-area: leads; display: flex; flex-direction: column; justify-content: space-between; gap: 9px; }
  .hv-leads .hv-amount { font-size: clamp(25px, 2.3vw, 33px); }
  .hv-approvals { grid-area: approvals; display: flex; flex-direction: column; gap: 9px; }
  .hv-approval-detail { display: grid; gap: 3px; margin-block: auto; overflow-wrap: anywhere; }
  .hv-approval-detail strong { font-size: 21px; line-height: 1.1; }
  .hv-approval-tag { justify-self: start; padding: 2px 7px; border-radius: 6px; background: color-mix(in srgb, var(--hv-accent) 30%, transparent); font-size: 10px; font-weight: 750; text-transform: uppercase; }
  #hv-approve { flex: 1; background: color-mix(in srgb, var(--hv-ink) 17%, transparent); }
  .hv-sales { grid-area: sales; display: flex; flex-direction: column; justify-content: space-between; gap: 8px; }
  .hv-bars { display: grid; grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; align-items: end; gap: clamp(3px, 1vw, 11px); }
  .hv-bars > span { display: grid; justify-items: stretch; align-items: end; min-inline-size: 0; gap: 4px; }
  .hv-bars i { display: block; min-block-size: 3px; border-radius: 6px 6px 4px 4px; background: color-mix(in srgb, var(--hv-ink) 22%, transparent); transition: height 200ms var(--hv-ease); }
  .hv-bars .hv-bar-highlight { background: linear-gradient(180deg, color-mix(in srgb, var(--hv-accent) 73%, #C4DFFF), var(--hv-accent)); }
  .hv-bars small { text-align: center; color: var(--hv-muted); font-size: 11px; }
  .hv-kpis { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--hv-gap); }
  .hv-kpi { display: grid; align-content: space-between; gap: 7px; min-block-size: 124px; padding: 16px 18px; }
  .hv-kpi:nth-child(-n+2) { min-block-size: 154px; }
  .hv-kpi h3 { font-weight: 560; }
  .hv-kpi .hv-amount { font-size: clamp(22px, 2vw, 29px); }
  .hv-kpi .hv-live { border: 1px solid var(--hv-border); background: #80808032; padding: 2px 6px; border-radius: 99px; font-size: 10px; font-weight: 800; }
  .hv-pipeline { display: grid; gap: 2px; color: var(--hv-muted); font-size: 10px; }
  .hv-pipeline span { display: flex; align-items: center; gap: 6px; }
  .hv-pipeline i { block-size: 4px; border-radius: 99px; background: color-mix(in srgb, var(--hv-ink) 30%, transparent); }
  .hv-pipeline span:last-child i { background: var(--hv-accent); }
  .hv-switch {
    display: inline-grid; grid-template-columns: 1fr; align-items: center; justify-items: start;
    inline-size: 38px; block-size: 22px; padding: 2px;
    border: 1px solid var(--hv-border); border-radius: 99px; background-color: var(--hv-dock-bg);
  }
  .hv-switch::before { content: ''; inline-size: 16px; block-size: 16px; border-radius: 50%; background-color: #FFF; transition: transform 200ms var(--hv-ease); }
  .hv-switch[aria-checked="true"] { background-color: var(--hv-accent); border-color: var(--hv-accent); }
  .hv-switch[aria-checked="true"]::before { transform: translateX(16px); }
  .hv-player { margin-block-start: auto; display: flex; flex-direction: column; gap: 10px; }
  .hv-player h2 + p { margin-block-start: 3px; }
  .hv-playback { display: grid; gap: 6px; }
  .hv-wave {
    display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); place-items: center stretch;
    gap: 2.5px; block-size: 46px; touch-action: pan-y; cursor: ew-resize;
  }
  .hv-wave span { min-inline-size: 0; min-block-size: 2px; border-radius: 99px; background-color: color-mix(in srgb, var(--hv-ink) 27%, transparent); pointer-events: none; }
  .hv-wave span[data-played="true"] { background: linear-gradient(180deg, color-mix(in srgb, var(--hv-accent) 60%, #E2F2FF), var(--hv-accent)); }
  .hv-wave span[data-current="true"] { background: var(--hv-ink); box-shadow: 0 0 8px var(--hv-accent); }
  .hv-player-controls { justify-content: center; gap: 18px; }
  .hv-play { inline-size: 40px; block-size: 40px; padding: 0; border: 0; border-radius: 50%; background: #FFF; color: #1D222B; box-shadow: 0 6px 18px #0005; }
  .hv-play .hv-icon { fill: currentColor; }
  .hv-transport-time, .hv-transport-time .hv-positive { font-variant-numeric: tabular-nums; font-size: 11px; }
  .hv-transport-time { color: var(--hv-muted); }
  .hv-replay-light {
    position: absolute; inset: 0; z-index: 3; pointer-events: none; border-radius: inherit;
    background: linear-gradient(113deg, transparent 42%, #C5E3FF26 50%, transparent 59%) 100% 0 / 200% 100%;
    animation: hv-refract 210ms var(--hv-ease) both;
  }
  @keyframes hv-refract { to { background-position: 0 0; opacity: 0; } }
  .hv-route { flex: 1; display: flex; flex-direction: column; gap: 15px; }
  .hv-route > header { border-block-end: 1px solid var(--hv-border); padding-block-end: 12px; }
  .hv-route > header h2 { font-size: 23px; }
  .hv-field { display: grid; gap: 5px; min-inline-size: 0; color: var(--hv-muted); font-size: 12px; }
  .hv-field :is(input, select), .hv-select {
    min-inline-size: 0; max-inline-size: 100%; min-block-size: 35px; padding: 5px 8px;
    border: 1px solid var(--hv-border); border-radius: 8px; background: var(--hv-glass-window); color: var(--hv-ink);
  }
  .hv-search-fields { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 12px; }
  .hv-records { display: grid; gap: 7px; }
  .hv-record {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 9px 16px;
    padding: 10px 12px; border: 1px solid var(--hv-border); border-radius: 12px; background-color: var(--hv-glass-window);
    min-inline-size: 0; overflow-wrap: anywhere;
  }
  .hv-record[data-selected="true"], .hv-record[aria-current="true"] { border-color: var(--hv-accent); }
  button.hv-record { width: 100%; text-align: start; }
  button.hv-record:hover { border-color: var(--hv-accent); }
  .hv-message-view { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: var(--hv-gap); }
  .hv-thread { border: 1px solid var(--hv-border); border-radius: 12px; padding: 14px; min-inline-size: 0; }
  .hv-thread ul { display: grid; gap: 9px; margin-block-start: 12px; }
  .hv-thread li { border-inline-start: 2px solid var(--hv-accent); padding-inline-start: 9px; }
  .hv-thread time { font-size: 11px; color: var(--hv-muted); padding-inline-start: 6px; }
  .hv-week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 7px; }
  .hv-day { padding: 8px; min-inline-size: 0; border: 1px solid var(--hv-border); border-radius: 10px; min-block-size: 130px; }
  .hv-day ul { margin-block-start: 6px; display: grid; gap: 6px; }
  .hv-day .hv-record { display: grid; padding: 6px; gap: 1px; font-size: 12px; }
  .hv-focus-block { padding: 5px; border: 1px solid var(--hv-border); border-radius: 6px; color: var(--hv-positive); font-size: 11px; }
  .hv-analysis-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 9px; }
  .hv-analysis-metrics > div { padding: 11px; border: 1px solid var(--hv-border); border-radius: 11px; background: var(--hv-glass-window); }
  .hv-analysis-metrics dd { font-size: 21px; font-weight: 700; letter-spacing: -.04em; }
  .hv-route > .hv-trend { block-size: 210px; }
  .hv-dialog {
    inline-size: min(440px, calc(100vw - 32px)); max-block-size: calc(100dvh - 32px); padding: 20px; margin: auto;
    border: 1px solid var(--hv-dock-border); border-radius: var(--hv-radius); background: var(--hv-glass-window);
    color: var(--hv-ink); box-shadow: 0 25px 70px #0B102777;
  }
  .hv-dialog::backdrop { background: #0B142966; }
  .hv-dialog form { display: grid; gap: 13px; margin-block-start: 12px; }
  .hv-dialog .hv-row { gap: 8px; }
  .hv-toast {
    position: fixed; z-index: 4; inset-block-end: 18px; inset-inline-end: 18px;
    max-inline-size: calc(100% - 36px); border-radius: 11px; padding: 10px 14px;
    border: 1px solid var(--hv-dock-border); background: var(--hv-glass-window); color: var(--hv-ink);
    box-shadow: 0 8px 32px #16192145; opacity: 0; visibility: hidden; pointer-events: none;
    transition: opacity 180ms var(--hv-ease);
  }
  .hv-toast[data-state="open"] { opacity: 1; visibility: visible; }
  @media (max-width: 1120px) {
    .hv-board { grid-template-columns: minmax(0, 1fr) minmax(0, 1.45fr); grid-template-areas: "target commercial" "telemetry telemetry"; }
    .hv-stage[data-layout="focus"] .hv-board { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1.2fr); grid-template-areas: "commercial target" "telemetry telemetry"; }
    .hv-stage[data-layout="ops"] .hv-board { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); grid-template-areas: "telemetry telemetry" "commercial target"; }
    .hv-stage .hv-telemetry { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .hv-week { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  }
  @media (min-width: 741px) and (max-width: 850px) {
    .hv-commercial { grid-template-areas: "revenue revenue" "leads leads" "approvals approvals" "sales sales"; grid-template-rows: auto; }
    .hv-card { padding: 13px; }
  }
  @media (max-width: 740px) {
    .hv-shell { grid-template-columns: minmax(0, 1fr); width: 100%; block-size: auto; min-block-size: 100dvh; margin: 0; padding: 10px; border: 0; border-radius: 0; }
    .hv-stage { overflow: visible; }
    .hv-rail[data-dock-mode="icon-rail"] { width: 100%; display: flex; flex-direction: row; gap: 5px; padding: 5px 7px; overflow-x: auto; }
    .hv-rail .kw-rg-dock-footer { display: flex; flex: none; }
    .hv-rail .kw-rg-dock-footer .hv-chip { min-inline-size: 40px; }
    .hv-rail .kw-rg-dock-nav, .hv-rail .kw-rg-dock-group { display: flex; flex: none; gap: 2px; }
    .hv-rail .kw-rg-dock-route { width: 42px; }
    .hv-stage .hv-board { grid-template-columns: minmax(0, 1fr); grid-template-areas: "target" "commercial" "telemetry"; }
    .hv-stage[data-layout="focus"] .hv-board { grid-template-columns: minmax(0, 1fr); grid-template-areas: "commercial" "target" "telemetry"; }
    .hv-stage[data-layout="ops"] .hv-board { grid-template-columns: minmax(0, 1fr); grid-template-areas: "telemetry" "commercial" "target"; }
    .hv-stage .hv-telemetry, .hv-stage[data-layout="focus"] .hv-telemetry { display: flex; }
    .hv-week { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .hv-message-view { grid-template-columns: minmax(0, 1fr); }
    .hv-analysis-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 506px) {
    .hv-commercial { grid-template-columns: minmax(0, 1fr); grid-template-areas: "revenue" "leads" "approvals" "sales"; grid-template-rows: auto; }
    .hv-stage[data-layout="ops"] .hv-commercial { grid-template-areas: "approvals" "revenue" "leads" "sales"; }
    .hv-card { padding: 12px; }
    .hv-kpi:nth-child(-n+2) { min-block-size: 132px; }
  }
}`,
  '@layer patch-eu {}',
  `@layer locked-eu-guard {
  html:has(.hv-shell[data-reduced-motion="true"]), html[data-kw-reduced-motion="true"] { transition-duration: 0ms; }
  .hv-shell :is([data-kw-highlighted="true"], [data-kaiwu-active="true"]) { outline: 2px solid var(--hv-accent); outline-offset: -2px; }
  .hv-shell[data-reduced-motion="true"] :is(.hv-chip, .hv-bars i, .hv-toast),
  .hv-shell[data-reduced-motion="true"] .hv-switch::before { transition: none; }
  .hv-shell[data-reduced-motion="true"] .hv-card::after { transition: none; opacity: 0; }
  @media (prefers-reduced-motion: reduce) {
    .hv-shell :is(.hv-chip, .hv-bars i, .hv-toast), .hv-shell .hv-switch::before { transition: none; }
    .hv-shell .hv-card::after { transition: none; opacity: 0; }
    .hv-replay-light { display: none; }
  }
}`,
].join('\n');
