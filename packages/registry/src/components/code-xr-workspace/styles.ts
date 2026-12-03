import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { buildCodeXrThemeCss } from './code-xr-theme.js';

export const CODE_XR_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;

@layer reset {
  html, body { margin: 0; min-height: 100%; }
  .cx-workspace, .cx-workspace *, .cx-workspace *::before, .cx-workspace *::after { box-sizing: border-box; }
  .cx-workspace :where(h1, h2, h3, p, dl, dd, figure) { margin: 0; }
  .cx-workspace :where(button, input, select) { font: inherit; color: inherit; }
  .cx-workspace :where(svg) { flex: none; vertical-align: middle; }
}

${buildCodeXrThemeCss()}

@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}

  .cx-workspace {
    --kw-bg: var(--cx-surface);
    --kw-surface: var(--cx-surface);
    --kw-surface-elevated: var(--cx-surface-elev);
    --kw-border: var(--cx-border);
    --kw-ink: var(--cx-ink);
    --kw-ink-muted: var(--cx-muted);
    --kw-accent: var(--cx-accent);
    --kw-accent-ink: var(--cx-accent-ink);
    --kw-font-sans: var(--cx-font-sans);
    --kw-font-mono: var(--cx-font-mono);
    --cx-display-font: "Segoe UI Variable Display", var(--cx-font-sans);
    --cx-room-light: var(--cx-room-window, color-mix(in srgb, var(--cx-bg-glow) 53%, var(--cx-surface)));
    --cx-room-dark: var(--cx-room-shadow, color-mix(in srgb, var(--cx-bg) 47%, #0e0b0b));
    --cx-room-trim: var(--cx-room-wood, color-mix(in srgb, var(--cx-bg) 70%, #2c211c));
    --cx-glass-edge: color-mix(in srgb, var(--cx-surface) 58%, transparent);
    --cx-glass-face: color-mix(in srgb, var(--cx-surface) 73%, transparent);
    --cx-glass-detail: color-mix(in srgb, var(--cx-surface) 84%, transparent);
    --cx-card-radius: calc(var(--cx-radius-panel) + 5px);
    --cx-shadow: 0 12px 25px #2f1c171f, 0 2px 4px #35201816;
    --cx-gap: 16px;
    position: relative;
    isolation: isolate;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: 6px;
    min-width: 0;
    width: 100%;
    height: 100dvh;
    padding: 7px max(4.4vw, (100vw - 1650px) / 2) 5px;
    background-color: var(--cx-bg-glow);
    color: var(--cx-ink);
    font: 500 14px/1.45 var(--cx-font-sans);
    overflow-wrap: anywhere;
  }

  .cx-room {
    position: absolute;
    z-index: -1;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    background:
      radial-gradient(ellipse 21% 100% at 0% 36%, #0f0b09b6, transparent 90%),
      radial-gradient(ellipse 65% 35% at 64% 104%, color-mix(in srgb, var(--cx-room-light) 45%, transparent), transparent 84%),
      linear-gradient(90deg, var(--cx-room-dark) 0 10%, var(--cx-room-trim) 27%,
        var(--cx-bg-glow) 47%, var(--cx-room-trim) 70%, var(--cx-room-light) 100%);
  }
  .cx-room::before {
    content: "";
    position: absolute;
    inset: 0;
    background:
      radial-gradient(ellipse 7% 17% at -1.8% 100%, #120f0d 47%, #40342c 55%, transparent 59%),
      linear-gradient(180deg, #2f1800a1, transparent 10%, #dfa87336 48%, #140b09a6) bottom / 100% 34% no-repeat,
      repeating-linear-gradient(178deg, transparent 0 48px, #39241b94 50px, #63391f53 52px, transparent 55px) bottom / 100% 34% no-repeat,
      linear-gradient(90deg, var(--cx-room-trim), var(--cx-bg-glow) 51%, var(--cx-room-trim) 73%, var(--cx-room-light)) bottom / 100% 34% no-repeat,
      radial-gradient(ellipse 19% 70% at 9% 28%, #090706aa, transparent 99%),
      radial-gradient(ellipse 75% 38% at 50% 86%, color-mix(in srgb, var(--cx-room-light) 42%, transparent), transparent 85%),
      repeating-linear-gradient(90deg, #1d100d4f 0 2px, transparent 5px 15.8vw, #ffebc220 16vw);
  }
  .cx-room::after {
    content: "";
    position: absolute;
    inset: 0 0 0 52%;
    mask-image: linear-gradient(90deg, transparent, #0003 35%, #000 87%);
    background:
      linear-gradient(180deg, #714b2859, transparent 21%, #ffe9bc38 62%, #4a221086 70%, #ffe5bc31 72% 100%),
      linear-gradient(180deg, transparent 70%, #7e522d74 70.2% 70.8%, #ffedd066 71% 71.8%, transparent 72%),
      repeating-linear-gradient(91deg, #603b264b 0, #a879574d 9px, #fff4dd52 17px, transparent 25px 32px),
      linear-gradient(92deg, transparent, var(--cx-room-light) 70%);
  }
  html[data-theme="dark"] .cx-room { filter: brightness(.57) saturate(.85); }

  .cx-dock.kw-rg-dock {
    --kw-dock-bg: color-mix(in srgb, var(--cx-dock-bg) 83%, transparent);
    --kw-dock-low-gpu-bg: var(--cx-dock-bg);
    --kw-dock-ink: var(--cx-dock-ink);
    --kw-dock-ink-muted: var(--cx-dock-muted);
    --kw-dock-w-expanded: var(--cx-dock-width);
    --kw-dock-w-collapsed: 66px;
    --kw-dock-radius: var(--cx-radius-panel);
    --kw-dock-dur: 480ms;
    --kw-dock-border: #fff2df70;
    --kw-dock-hover-bg: #fff5ef24;
    --kw-dock-active-bg: #fffaf5;
    --kw-dock-active-border: #fffaf5;
    --kw-dock-active-ink: #281a14;
    --kw-dock-backplate-bg: #fff7ea21;
    --kw-dock-badge-hot-bg: #ac3026;
    --kw-dock-badge-hot-ink: #fff;
    --kw-dock-tip-bg: #fff8f0;
    --kw-dock-tip-ink: #2d1d16;
    --kw-dock-focus-ring: #fffaf5;
    --kw-dock-shadow: inset 0 1px 0 #fff7ee55, 0 12px 30px #24140d42;
    z-index: 1;
    min-height: 0;
    gap: 10px;
    padding: 14px 9px 10px;
    background-image: linear-gradient(157deg, #ffd5bc38, #ffcdb613 52%, #3d180d34);
    -webkit-backdrop-filter: blur(20px) saturate(122%);
    backdrop-filter: blur(20px) saturate(122%);
    transition-timing-function: var(--cx-ease);
  }
  .cx-dock .kw-rg-dock-header, .cx-dock .kw-rg-dock-brand { display: flex; align-items: center; min-width: 0; }
  .cx-brand-identity { display: flex; align-items: center; gap: 10px; min-width: 0; padding-inline: 3px; }
  .cx-brand-identity strong, .cx-profile strong { display: block; font-size: 14px; font-weight: 800; }
  .cx-brand-identity small, .cx-profile small { display: block; color: var(--cx-dock-ink); font-size: 10px; }
  .cx-mark {
    display: grid;
    place-items: center;
    flex: none;
    width: 40px;
    aspect-ratio: 1;
    border: 1px solid #fff;
    border-radius: 13px;
    background: linear-gradient(145deg, #fffdfb, #fff0e3);
    color: #a23827;
    box-shadow: 0 4px 12px #40231944;
  }
  .cx-mark svg { stroke-width: 2.5; }
  .cx-dock .kw-rg-dock-toggle {
    position: absolute;
    z-index: 4;
    top: 20px;
    right: -15px;
    min-width: 31px;
    min-height: 31px;
    padding: 0;
    border-color: #fff;
    border-radius: 50%;
    background: #fff9f3;
    color: #281a14;
    box-shadow: 0 3px 10px #3d241943;
  }
  .cx-dock .kw-rg-dock-toggle:hover { background: #fff; }
  .cx-dock .kw-rg-dock-toggle .kw-rg-dock-icon > svg { width: 14px; height: 14px; }
  .cx-dock .kw-rg-dock-search {
    min-height: 46px;
    gap: 10px;
    margin: 3px 0 10px;
    padding: 4px 8px;
    border-color: #3f150b43;
    border-radius: 15px;
    background-color: #2e101044;
    box-shadow: inset 0 1px 6px #21070547;
  }
  .cx-dock .kw-rg-dock-search .kw-rg-dock-icon { flex-basis: 34px; width: 34px; height: 34px; }
  .cx-dock .kw-rg-dock-search kbd { padding: 3px 4px; border: 1px solid #fff3dc52; border-radius: 6px; }
  .cx-dock[data-collapsed="true"] .kw-rg-dock-search {
    margin-block-end: 23px;
    border-color: transparent;
    background-color: transparent;
    box-shadow: none;
  }
  .cx-search-orb {
    position: relative;
    width: 34px;
    aspect-ratio: 1;
    border: 1px solid #332e66b0;
    border-radius: 50%;
    background:
      radial-gradient(ellipse at 58% 52%, #fff5ff 3%, #eec6ff 20%, #ae8cfa 44%, #4d77b0 61%, #29233f 79%),
      conic-gradient(#66e0ff, #b265ea, #525db6, #66e0ff);
    box-shadow: inset 0 0 5px #bfd7ffc9, 0 0 12px #c1b3ff75, 0 2px 6px #211d54a6;
  }
  .cx-search-orb::after {
    content: "";
    position: absolute;
    inset: 2px;
    border-radius: inherit;
    background: radial-gradient(ellipse 78% 54% at 33% 16%, #fff2ffca, #9ec9ffa3 34%, transparent 62%);
  }
  .cx-dock .kw-rg-dock-nav { flex: 1; min-height: 0; gap: 14px; align-content: start; }
  .cx-dock .kw-rg-dock-group { gap: 4px; align-content: start; }
  .cx-dock .kw-rg-dock-group-title { margin-block: 4px 6px; font-size: 10px; font-weight: 760; letter-spacing: .13em; }
  .cx-dock .kw-rg-dock-route { min-height: 47px; gap: 12px; border-radius: 14px; font-weight: 680; transition: none; }
  .cx-dock .kw-rg-dock-icon > svg { width: 17px; height: 17px; }
  .cx-dock[data-collapsed="true"] .kw-rg-dock-route { min-height: 45px; border-radius: 50%; }
  .cx-dock .kw-rg-dock-route[aria-current="page"] { box-shadow: 0 5px 13px #361b2238, inset 0 -1px 0 #b9815b3b; }
  .cx-dock[data-collapsed="true"] .kw-rg-dock-route[aria-current="page"] {
    border-color: transparent;
    background-color: transparent;
    box-shadow: none;
  }
  .cx-dock[data-collapsed="true"] .kw-rg-dock-route[aria-current="page"] .kw-rg-dock-backplate {
    opacity: 1;
    inset: 1px 0 0;
    background: #fffaf4;
    box-shadow: 0 5px 13px #451f183b, inset 0 1px 0 #fff;
  }
  .cx-dock[data-collapsed="true"] .kw-rg-dock-badge { inset-block-start: 1px; inset-inline-end: 1px; }
  .cx-dock .kw-rg-dock-footer { display: grid; gap: 7px; padding-top: 9px; border-top: 1px solid #ffe9da47; }
  .cx-dock .kw-rg-dock-footer > button { width: 100%; }
  .cx-dock .cx-profile .cx-avatar { width: 36px; border: 2px solid #fff9f1; }
  .cx-dock[data-reduced-motion="false"] :is(.kw-rg-dock-icon, .kw-rg-dock-backplate) { transition-duration: 145ms; }

  .cx-stage {
    --cx-stage-base: color-mix(in srgb, var(--cx-surface-elev) 26%, transparent);
    container-type: inline-size;
    display: grid;
    grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr);
    grid-template-areas: "heading heading" "hero hero" "metrics metrics" "actions actions" "revenue revenue" "preferences preferences";
    gap: var(--cx-gap);
    align-content: start;
    align-items: start;
    min-width: 0;
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
    padding: 27px 35px 30px;
    border: 1px solid #fff0df91;
    border-radius: 31px;
    background-color: var(--cx-stage-base);
    background-image:
      radial-gradient(ellipse 51% 120% at 107% 12%, color-mix(in srgb, var(--cx-room-light) 73%, transparent), transparent 64%),
      radial-gradient(ellipse 80% 95% at 70% -39%, #34170c59, transparent 65%),
      var(--cx-stage-tint, linear-gradient(138deg, #ffffff0d, transparent 60%, #ffffff0a));
    box-shadow: inset 0 1px 0 #fff9ed6b, 0 14px 38px #29191236;
    -webkit-backdrop-filter: blur(28px) saturate(135%);
    backdrop-filter: blur(28px) saturate(135%);
    scrollbar-width: thin;
    scrollbar-color: color-mix(in srgb, var(--cx-ink) 28%, transparent) transparent;
  }
  html[data-theme="dark"] .cx-stage {
    --cx-stage-base: color-mix(in srgb, var(--cx-surface-elev) 64%, transparent);
    border-color: var(--cx-border);
  }
  .cx-stage[data-layout="focus"] {
    grid-template-areas: "heading heading" "hero hero" "revenue revenue" "metrics actions" "preferences preferences";
  }
  .cx-stage[data-layout="compact"] {
    --cx-gap: 11px;
    grid-template-areas: "heading heading" "metrics metrics" "hero hero" "revenue actions" "preferences preferences";
  }
  .cx-stage[data-route]:not([data-route="dashboard"]) {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: "heading" "view";
  }
  .cx-header { grid-area: heading; }
  .cx-stage > .cx-hero-band { grid-area: hero; }
  .cx-stage > .cx-kpi-strip { grid-area: metrics; }
  .cx-stage > .cx-quick-actions { grid-area: actions; }
  .cx-stage > .cx-revenue-band { grid-area: revenue; }
  .cx-stage > .cx-preferences { grid-area: preferences; }
  .cx-stage[data-layout="studio"][data-route="dashboard"] > .cx-revenue-band { margin-block-start: 14px; }
  .cx-header {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 10px 20px;
    min-width: 0;
    min-height: 87px;
    padding-block-end: 7px;
  }
  .cx-heading-copy { min-width: 0; }
  .cx-heading-copy h1 { font: 800 clamp(31px, 3.1vw, 47px)/1.12 var(--cx-display-font); letter-spacing: -.027em; }
  .cx-heading-copy p { margin-top: 8px; font-size: 13px; line-height: 1.5; color: var(--cx-ink); }
  .cx-heading-actions { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: 9px; }

  .cx-button, .cx-icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 42px;
    padding: 0 17px;
    border: 1px solid var(--cx-glass-edge);
    border-radius: 999px;
    background-color: var(--cx-glass-detail);
    color: var(--cx-ink);
    font: 750 13px/1.25 var(--cx-font-sans);
    white-space: nowrap;
    cursor: pointer;
    transition: transform 180ms var(--cx-ease);
  }
  .cx-button:hover, .cx-icon-button:hover { background-color: var(--cx-surface); transform: translateY(-1px); }
  .cx-button:active, .cx-icon-button:active { transform: none; }
  .cx-button--primary { border-color: #ffffff1a; background-color: #161412; color: #fff9f3; box-shadow: 0 5px 14px #26191135; }
  .cx-button--primary:hover { background-color: #342721; }
  .cx-button--light { border-color: #fff; background-color: #fffbf6; color: #241812; box-shadow: 0 4px 12px #5e1d1834; }
  .cx-button--light:hover { background-color: #fff; }
  .cx-button--outline { border-color: #fff1e078; background-color: #35130d22; color: #fff; }
  .cx-button--outline:hover { background-color: #35130d42; }
  .cx-icon-button { min-width: 36px; min-height: 36px; padding: 0; }

  .cx-card {
    min-width: 0;
    padding: 21px;
    border: 1px solid var(--cx-glass-edge);
    border-radius: var(--cx-card-radius);
    background-color: var(--cx-glass-face);
    background-image: linear-gradient(145deg, #fff5ed21, transparent 52%, #d58e5d0c);
    box-shadow: inset 0 1px 0 #fff7ed52, var(--cx-shadow);
    -webkit-backdrop-filter: blur(10px);
    backdrop-filter: blur(10px);
  }
  html[data-theme="dark"] .cx-card { border-color: var(--cx-border); box-shadow: inset 0 1px 0 #fff1, var(--cx-shadow); }
  .cx-card h2 { font-size: 18px; line-height: 1.22; letter-spacing: -.015em; }
  .cx-card h3 { font-size: 14px; line-height: 1.25; }
  .cx-meta { color: var(--cx-muted); font-size: 12px; }
  .cx-card-title, .cx-chart-header, .cx-calendar-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-width: 0;
  }
  .cx-hero-band, .cx-revenue-band {
    display: grid;
    grid-template-columns: minmax(0, 2.05fr) minmax(0, 1fr);
    gap: var(--cx-gap);
    min-width: 0;
  }

  .cx-sprint {
    --cx-sprint-base: var(--cx-sprint-start, color-mix(in srgb, var(--cx-accent) 51%, #19121c));
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 37%);
    align-items: center;
    min-height: 376px;
    padding: 26px 19px 26px 28px;
    border-color: #ffc29a9e;
    background-color: var(--cx-sprint-base);
    background-image:
      linear-gradient(90deg, transparent 6%, color-mix(in srgb, var(--cx-sprint-base) 66%, transparent) 46%, transparent 75%),
      radial-gradient(ellipse 89% 86% at 99% -8%, var(--cx-sprint-light, var(--cx-accent)), transparent 84%),
      linear-gradient(139deg, var(--cx-sprint-base), var(--cx-sprint-end, #251721));
    color: #fff;
  }
  .cx-sprint-copy { position: relative; z-index: 1; min-width: 0; }
  .cx-sprint-tag {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 27px;
    padding: 4px 9px;
    border: 1px solid #fff3e075;
    border-radius: 999px;
    background: #4b180e29;
    font-size: 11px;
    font-weight: 730;
    white-space: nowrap;
  }
  .cx-sprint-tag::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: #fff; box-shadow: 0 0 7px #fff9c3; }
  .cx-sprint-tag > span { padding-inline-start: 7px; border-inline-start: 1px solid #fff8e469; }
  .cx-sprint h2 { margin-top: 12px; font: 820 clamp(29px, 2.8vw, 44px)/1.13 var(--cx-display-font); letter-spacing: -.025em; }
  .cx-sprint h2 em { position: relative; isolation: isolate; font-style: normal; white-space: nowrap; }
  .cx-sprint h2 em::after {
    content: "";
    position: absolute;
    z-index: -1;
    inset: auto 0 1px;
    height: 7px;
    border-radius: 999px;
    background: linear-gradient(90deg, #ffd9ac85, #ffd9ac3d);
  }
  .cx-sprint-copy > p { max-width: 365px; margin-top: 14px; font-size: 13px; line-height: 1.58; }
  .cx-sprint-stats { display: flex; gap: 0; margin: 19px 0 0; }
  .cx-sprint-stats > div { min-width: 0; padding: 0 13px; border-inline-start: 1px solid #fff5dd8a; }
  .cx-sprint-stats dt { font: 800 26px/1.1 var(--cx-display-font); letter-spacing: -.045em; }
  .cx-sprint-stats dd { margin-top: 5px; font-size: 11px; font-weight: 640; }
  .cx-sprint-actions, .cx-chart-controls, .cx-form-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .cx-sprint-actions { margin-block-start: 20px; }
  .cx-orbit-wrap {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    place-items: center;
    aspect-ratio: 1.07;
    min-width: 0;
  }
  .cx-sprint .kw-rg-dock-orbit, .cx-sprint .kw-rg-dock-orbit-caption { color: inherit; }
  .cx-sprint .kw-rg-dock-orbit { max-width: 70%; }
  .cx-sprint .kw-rg-dock-orbit-value { font: 820 clamp(22px, 3vw, 38px)/1.1 var(--cx-display-font); letter-spacing: -.045em; }
  .cx-sprint .kw-rg-dock-orbit-caption { margin-top: 3px; font-size: 12px; font-weight: 650; }
  .cx-avatar { display: block; flex: none; width: 34px; aspect-ratio: 1; border-radius: 50%; }
  .cx-orbit-person {
    position: absolute;
    z-index: 2;
    display: grid;
    place-items: center;
    width: clamp(29px, 3.15vw, 44px);
    aspect-ratio: 1;
    padding: 0;
    border: 2px solid #fff9ee;
    border-radius: 50%;
    background: #f2caab;
    box-shadow: 0 4px 10px #4719124d;
    transform: translate(-50%, -50%);
    transition: transform 200ms var(--cx-ease);
    cursor: pointer;
  }
  .cx-orbit-person:is(:hover, :focus-visible) { z-index: 3; transform: translate(-50%, -50%) scale(1.12); }
  .cx-orbit-person .cx-avatar { width: 100%; }

  .cx-calendar { min-height: 100%; }
  .cx-calendar-heading > div { flex: 1; }
  .cx-calendar-date {
    color: var(--cx-accent);
    font: 820 53px/1 var(--cx-display-font);
    font-variant-numeric: tabular-nums;
    letter-spacing: -.09em;
  }
  .cx-calendar-heading p { margin-top: 2px; }
  .cx-week-picker {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 1px;
    margin-block: 18px 12px;
    padding: 3px;
    border: 1px solid var(--cx-glass-edge);
    border-radius: 16px;
    background: var(--cx-glass-detail);
  }
  .cx-day {
    display: grid;
    place-items: center;
    align-content: center;
    gap: 2px;
    min-width: 0;
    min-height: 50px;
    padding: 3px 1px;
    border: 0;
    border-radius: 12px;
    background: transparent;
    color: var(--cx-ink);
    cursor: pointer;
  }
  .cx-day span { font-size: 10px; font-weight: 680; }
  .cx-day b { font-size: 14px; font-weight: 800; }
  .cx-day:hover { background-color: var(--cx-surface-elev); }
  .cx-day[aria-pressed="true"] { background-color: var(--cx-accent); color: var(--cx-accent-ink); box-shadow: inset 0 1px 1px #fff3, 0 2px 6px #7b342959; }
  .cx-day::after { content: ""; width: 3px; height: 3px; border-radius: 50%; }
  .cx-day[data-has-event="true"]::after { background-color: currentColor; }
  .cx-event-list { display: grid; gap: 7px; }
  .cx-event {
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr) auto;
    align-items: center;
    gap: 7px;
    width: 100%;
    min-height: 53px;
    padding: 7px 8px;
    border: 1px solid var(--cx-glass-edge);
    border-radius: 13px;
    background: var(--cx-glass-detail);
    text-align: start;
    cursor: pointer;
  }
  .cx-event:hover { background: var(--cx-surface); }
  .cx-event time { font-size: 12px; font-weight: 780; white-space: nowrap; }
  .cx-event-copy { min-width: 0; padding-inline-start: 7px; border-inline-start: 3px solid var(--cx-accent); }
  .cx-event:nth-child(2) .cx-event-copy { border-inline-start-color: var(--cx-channel-social); }
  .cx-event strong { display: block; font-size: 12px; line-height: 1.32; }
  .cx-event small { display: flex; align-items: center; gap: 3px; color: var(--cx-muted); font-size: 11px; }
  .cx-event-next { border-radius: 8px; background: #ffeade; color: #782a1d; padding: 3px 5px; font-size: 10px; font-weight: 730; white-space: nowrap; }

  .cx-kpi-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--cx-gap); min-width: 0; }
  .cx-kpi { position: relative; isolation: isolate; min-height: 210px; padding: 17px 18px; }
  .cx-kpi-head { display: flex; align-items: center; justify-content: space-between; gap: 5px; }
  .cx-icon-tile {
    display: inline-grid;
    flex: none;
    place-items: center;
    width: 42px;
    aspect-ratio: 1;
    border: 1px solid var(--cx-glass-edge);
    border-radius: 50%;
    background: var(--cx-surface);
    box-shadow: 0 3px 8px #48271615;
  }
  .cx-kpi-delta { flex: none; border-radius: 999px; padding: 3px 8px; background: #dcebdd; color: #284f38; font-size: 11px; font-weight: 790; white-space: nowrap; }
  .cx-kpi-value {
    margin-top: 19px;
    font: 820 clamp(29px, 3.7cqw, 46px)/1.08 var(--cx-display-font);
    font-variant-numeric: tabular-nums;
    letter-spacing: -.046em;
    white-space: nowrap;
  }
  .cx-reel { display: inline-flex; align-items: baseline; }
  .cx-reel-slot { display: inline-block; height: 1lh; overflow: hidden; vertical-align: bottom; }
  .cx-reel-wheel { display: block; transform: translateY(-2lh); animation: cx-roll 620ms var(--cx-ease) backwards; }
  .cx-reel-wheel > span { display: block; height: 1lh; }
  @keyframes cx-roll {
    from { transform: translateY(0); }
    to { transform: translateY(-2lh); }
  }
  .cx-visually-hidden { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; white-space: nowrap; }
  .cx-kpi-foot { position: relative; z-index: 1; margin-top: 18px; max-width: 75%; }
  .cx-kpi-foot h2 { font-size: 14px; font-weight: 800; }
  .cx-kpi-foot p { margin-top: 5px; font-size: 11px; }
  .cx-spark {
    position: absolute;
    right: 15px;
    bottom: 16px;
    width: min(28%, 84px);
    height: auto;
    overflow: visible;
    color: var(--cx-accent);
    pointer-events: none;
  }
  .cx-spark path { fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .cx-spark circle { fill: currentColor; stroke: #fff9f3; stroke-width: 1; }
  .cx-kpi--revenue {
    --cx-kpi-base: var(--cx-kpi-start, color-mix(in srgb, var(--cx-accent) 49%, #19121c));
    color: #fff;
    background-color: var(--cx-kpi-base);
    background-image: linear-gradient(139deg, var(--cx-kpi-base), var(--cx-kpi-end, #2b171a));
    border-color: #ffbd9e9c;
    box-shadow: inset 0 1px 0 #ffd5b16b, var(--cx-shadow);
  }
  .cx-kpi--revenue :is(.cx-spark, .cx-meta) { color: inherit; }
  .cx-kpi--revenue .cx-icon-tile { background: #33130b24; border-color: #fff7e641; }
  .cx-kpi--revenue .cx-kpi-delta { background: #fff3eb; color: #8b2f23; }

  .cx-quick-actions { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 13px; min-width: 0; }
  .cx-quick-action {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 61px;
    padding: 8px 11px;
    border-radius: 19px;
    text-align: start;
    cursor: pointer;
    transition: transform 180ms var(--cx-ease);
  }
  .cx-quick-action:hover { background-color: var(--cx-glass-detail); transform: translateY(-2px); }
  .cx-quick-action .cx-icon-tile { width: 37px; }
  .cx-quick-action strong, .cx-quick-action small { display: block; }
  .cx-quick-action strong { font-size: 13px; font-weight: 760; }
  .cx-quick-action small { color: var(--cx-muted); font-size: 11px; }

  .cx-stage[data-layout="focus"] > .cx-kpi-strip,
  .cx-stage[data-layout]:not([data-layout="studio"]) > .cx-quick-actions { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .cx-stage[data-layout="compact"] > .cx-revenue-band { grid-template-columns: minmax(0, 1fr); }

  .cx-revenue-chart, .cx-donut-card { min-height: 100%; }
  .cx-chart-header { flex-wrap: wrap; align-items: flex-start; gap: 12px; }
  .cx-chart-header p, .cx-donut-card > p { margin-top: 5px; }
  .cx-chart-controls .kw-rg-dock-segments {
    --kw-dock-ink: var(--cx-ink);
    --kw-dock-ink-muted: var(--cx-ink);
    --kw-dock-hover-bg: var(--cx-glass-detail);
    --kw-dock-segment-bg: color-mix(in srgb, var(--cx-accent) 10%, var(--cx-surface));
    --kw-dock-active-ink: #fff9f3;
    --kw-dock-focus-ring: var(--cx-accent);
    border: 1px solid var(--cx-glass-edge);
    border-radius: 999px;
  }
  .cx-chart-controls .kw-rg-dock-segment,
  .cx-chart-controls .kw-rg-dock-segment-indicator { min-height: 33px; border-radius: 999px; }
  .cx-chart-controls .kw-rg-dock-segment { padding-inline: 10px; font-size: 11px; font-weight: 720; }
  .cx-chart-controls .kw-rg-dock-segment[aria-selected="true"] { background-color: #241914; }
  .cx-chart-legend { display: flex; gap: 14px; margin-block: 16px 8px; color: var(--cx-muted); font-size: 12px; }
  .cx-chart-legend > span { display: inline-flex; align-items: center; gap: 5px; }
  .cx-key { flex: none; width: 8px; height: 8px; border-radius: 50%; background-color: var(--cx-accent); }
  .cx-key--cost { background-color: var(--cx-chart-cost); }
  .cx-bars { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 7px; }
  .cx-bar-axis {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding-block-end: 17px;
    color: var(--cx-muted);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }
  .cx-bar-list {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    gap: 3px;
    min-width: 0;
    min-height: 230px;
    background: repeating-linear-gradient(to top, var(--cx-border) 0 1px, transparent 1px 25%) top / 100% calc(100% - 20px) no-repeat;
  }
  .cx-bar-group {
    display: grid;
    grid-template-rows: minmax(0, 1fr) 20px;
    justify-items: center;
    min-width: 0;
    padding: 0;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--cx-muted);
    font-size: 11px;
    line-height: 20px;
    cursor: pointer;
  }
  .cx-bar-group:hover { background: var(--cx-glass-detail); }
  .cx-bar-pair { display: flex; justify-content: center; align-items: end; gap: 3px; width: min(85%, 70px); height: 100%; }
  .cx-bar-pair > i {
    flex: 1;
    min-width: 2px;
    border-radius: 6px 6px 0 0;
    background-color: var(--cx-accent);
    background-image: linear-gradient(0deg, #2b12162e, #ffffff20);
    box-shadow: inset 0 1px 0 #fff5;
    transition: height 260ms var(--cx-ease);
  }
  .cx-bar-pair > i + i { background-color: var(--cx-chart-cost); }
  .cx-donut-body { display: grid; justify-items: center; gap: 18px; margin-top: 18px; }
  .cx-donut {
    display: grid;
    place-items: center;
    width: min(176px, 85%);
    aspect-ratio: 1;
    border-radius: 50%;
    box-shadow: 0 6px 20px #4b251f25;
  }
  .cx-donut > div {
    display: grid;
    place-content: center;
    width: 79%;
    aspect-ratio: 1;
    border-radius: 50%;
    background-color: var(--cx-surface);
    box-shadow: inset 0 2px 8px #43252631;
    text-align: center;
  }
  .cx-donut b { font: 800 26px/1.12 var(--cx-display-font); letter-spacing: -.055em; }
  .cx-donut-keys {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px 12px;
    width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .cx-donut-keys li { display: flex; align-items: center; gap: 4px; font-size: 11px; }
  .cx-donut-keys strong { margin-inline-start: auto; font-variant-numeric: tabular-nums; white-space: nowrap; }

  .cx-route-view { grid-area: view; display: grid; gap: var(--cx-gap); min-width: 0; animation: cx-route-in 360ms var(--cx-ease) both; }
  @keyframes cx-route-in {
    from { opacity: .78; transform: translateY(5px); }
    to { opacity: 1; transform: none; }
  }
  .cx-stage[data-layout="focus"] .cx-route-view { width: min(100%, 920px); justify-self: center; }
  .cx-stage[data-layout="compact"] .cx-route-view { width: min(100%, 800px); }
  .cx-people-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-block: 10px 14px; }
  .cx-person, .cx-list-row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 10px;
    border: 1px solid var(--cx-glass-edge);
    border-radius: 13px;
    background-color: var(--cx-glass-detail);
    text-align: start;
  }
  .cx-person { cursor: pointer; }
  .cx-person:hover { background-color: var(--cx-surface); }
  .cx-person small, .cx-list-row small { display: block; color: var(--cx-muted); }
  .cx-list { display: grid; gap: 7px; margin: 9px 0 0; padding: 0; list-style: none; }
  .cx-list-row > div { flex: 1; min-width: 0; }
  .cx-list-row > .cx-button { flex: none; }
  .cx-list-row[data-unread="true"] { border-inline-start: 3px solid var(--cx-accent); }
  .cx-preferences .cx-list-row { justify-content: space-between; flex-wrap: wrap; }
  .cx-preference-options { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 5px; }
  .cx-preference-options .cx-button { min-height: 34px; padding-inline: 10px; }
  .cx-preference-options [aria-pressed="true"] { background-color: var(--cx-accent); color: var(--cx-accent-ink); }
  .cx-swatch { width: 12px; aspect-ratio: 1; border: 1px solid var(--cx-border); border-radius: 50%; }

  .cx-dialog {
    width: min(520px, calc(100% - 26px));
    max-height: min(82dvh, 680px);
    padding: 21px;
    border: 1px solid var(--cx-glass-edge);
    border-radius: var(--cx-card-radius);
    background: var(--cx-surface);
    box-shadow: 0 22px 70px #18101061;
    color: var(--cx-ink);
    overflow-y: auto;
  }
  .cx-dialog:not([open]) { display: none; }
  .cx-dialog[open] { animation: cx-route-in 220ms var(--cx-ease) both; }
  .cx-dialog::backdrop { background-color: #21120b81; backdrop-filter: blur(6px); }
  .cx-dialog-header { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
  .cx-dialog-header h2 { font-size: 22px; }
  .cx-dialog-form { display: grid; gap: 10px; }
  .cx-dialog-form > label { display: grid; gap: 3px; font-weight: 700; }
  .cx-dialog input {
    width: 100%;
    min-width: 0;
    min-height: 42px;
    padding: 6px 10px;
    border: 1px solid var(--cx-border);
    border-radius: 10px;
    background-color: var(--cx-surface-elev);
  }
  .cx-search-results { display: grid; gap: 5px; margin: 10px 0 0; padding: 0; list-style: none; }
  .cx-search-results button { justify-content: flex-start; width: 100%; background-color: var(--cx-surface-elev); }
  .cx-toast {
    position: fixed;
    inset: auto auto 20px 50%;
    z-index: 3;
    max-width: calc(100% - 24px);
    padding: 11px 15px;
    border: 1px solid #fff1df60;
    border-radius: 13px;
    background: #281c16;
    color: #fff8ee;
    box-shadow: 0 8px 26px #21160d55;
    transform: translateX(-50%);
    pointer-events: none;
  }
  .cx-toast[data-state="closed"] { visibility: hidden; }

  @container (max-width: 1040px) {
    .cx-sprint { padding-inline: 22px 13px; }
    .cx-calendar, .cx-kpi, .cx-revenue-chart, .cx-donut-card { padding-inline: 15px; }
    .cx-kpi-foot { max-width: 84%; }
    .cx-donut-keys { grid-template-columns: minmax(0, 1fr); }
  }
  @container (max-width: 830px) {
    .cx-header { flex-wrap: wrap; }
    .cx-hero-band, .cx-revenue-band { grid-template-columns: minmax(0, 1fr); }
    .cx-sprint { min-height: 315px; }
    .cx-calendar { min-height: 0; }
    .cx-kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .cx-kpi { min-height: 172px; }
    .cx-kpi-value { margin-top: 15px; font-size: clamp(27px, 5.35cqw, 41px); }
    .cx-kpi-foot { margin-top: 14px; }
    .cx-donut-keys { max-width: 400px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @container (max-width: 470px) {
    .cx-quick-actions, .cx-people-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .cx-card { padding: 12px; border-radius: 21px; }
    .cx-sprint { grid-template-columns: minmax(0, 1fr) minmax(0, 35%); padding: 18px 15px; }
    .cx-orbit-person { width: clamp(20px, 6.1cqw, 28px); border-width: 1.5px; }
    .cx-sprint .kw-rg-dock-orbit-value { font-size: clamp(16px, 5.2cqw, 24px); }
    .cx-sprint .kw-rg-dock-orbit-caption { font-size: 9px; }
    .cx-sprint-stats > div { padding-inline: 8px; }
    .cx-sprint-actions .cx-button { gap: 5px; padding-inline: 9px; }
    .cx-calendar-date { font-size: 43px; }
    .cx-kpi .cx-icon-tile { width: 34px; }
    .cx-kpi-delta { font-size: 10px; padding-inline: 5px; }
    .cx-kpi-foot { max-width: 100%; padding-bottom: 19px; }
    .cx-spark { right: 13px; bottom: 11px; }
    .cx-quick-action { padding: 7px; gap: 7px; min-height: 57px; border-radius: 15px; }
    .cx-quick-action .cx-icon-tile { width: 28px; }
    .cx-quick-action strong { font-size: 12px; }
    .cx-donut-keys { column-gap: 8px; }
    .cx-bar-list { min-height: 171px; }
    .cx-bar-pair { gap: 2px; }
  }
  @media (max-width: 1100px) {
    .cx-workspace { padding-inline: max(14px, 2.25vw); }
    .cx-stage { padding: 22px 19px 23px; }
  }
  @media (max-width: 900px) {
    .cx-stage[data-layout="focus"] {
      grid-template-areas: "heading heading" "hero hero" "revenue revenue" "metrics metrics" "actions actions" "preferences preferences";
    }
    .cx-stage[data-layout="compact"] {
      grid-template-areas: "heading heading" "metrics metrics" "actions actions" "hero hero" "revenue revenue" "preferences preferences";
    }
  }
  @media (min-width: 741px) and (min-height: 801px) {
    .cx-dock[data-collapsed="true"] .kw-rg-dock-search { margin-block-end: 35px; }
    .cx-dock[data-collapsed="true"] .kw-rg-dock-nav { gap: 34px; }
  }
  @media (min-width: 741px) and (max-height: 800px) {
    .cx-dock .kw-rg-dock-nav { overflow-y: auto; scrollbar-width: none; }
    .cx-dock .kw-rg-dock-route { min-height: 38px; }
    .cx-dock[data-collapsed="true"] .kw-rg-dock-route { min-height: 39px; }
    .cx-dock[data-collapsed="true"] .kw-rg-dock-search { margin-block-end: 4px; }
  }
  @media (max-width: 740px) {
    .cx-workspace {
      --cx-gap: 11px;
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto minmax(0, 1fr);
      gap: 7px;
      padding: 7px;
    }
    .cx-dock.kw-rg-dock { width: 100%; gap: 6px; padding: 6px 9px 5px; border-radius: 19px; }
    .cx-dock .kw-rg-dock-header { flex: 1; min-width: 58px; }
    .cx-brand-identity { padding: 0; }
    .cx-mark { width: 34px; border-radius: 11px; }
    .cx-dock .kw-rg-dock-toggle { position: static; flex: none; min-width: 28px; min-height: 28px; margin-inline: 6px 0; }
    .cx-dock .kw-rg-dock-toggle .kw-rg-dock-icon > svg { width: 13px; height: 13px; }
    .cx-dock[data-collapsed="true"] .kw-rg-dock-header { flex-direction: row; }
    .cx-dock[data-collapsed="true"] .kw-rg-dock-brand { flex: none; }
    .cx-dock .kw-rg-dock-search, .cx-dock[data-collapsed="true"] .kw-rg-dock-search {
      justify-content: center;
      min-width: 38px;
      min-height: 38px;
      margin: 0;
      padding: 0 4px;
      background: transparent;
      border-color: transparent;
      box-shadow: none;
    }
    .cx-dock .kw-rg-dock-search :is(.kw-rg-dock-label, .kw-rg-dock-shortcut), .cx-dock .kw-rg-dock-footer .kw-rg-dock-label { display: none; }
    .cx-dock .kw-rg-dock-footer { display: flex; flex: none; gap: 4px; padding: 0; border: 0; }
    .cx-dock .kw-rg-dock-footer > button { width: auto; min-width: 36px; min-height: 38px; padding: 0 2px; }
    .cx-dock .cx-profile .cx-avatar { width: 31px; }
    .cx-dock .kw-rg-dock-nav { order: 1; flex: 1 1 100%; gap: 5px; padding: 2px 1px; }
    .cx-dock .kw-rg-dock-group { gap: 3px; }
    .cx-dock .kw-rg-dock-route { min-height: 36px; gap: 5px; font-size: 12px; }
    .cx-dock[data-collapsed="true"] .kw-rg-dock-route { width: 36px; min-width: 36px; min-height: 36px; }
    .cx-stage { padding: 13px 12px 18px; border-radius: 22px; }
    .cx-header { min-height: auto; padding: 0; }
    .cx-heading-copy h1 { font-size: clamp(27px, 7.7vw, 37px); }
    .cx-heading-copy p { margin-top: 5px; font-size: 12px; }
    .cx-button { min-height: 37px; padding-inline: 13px; font-size: 12px; }
  }
}

@layer patch-eu {}

@layer locked-eu-guard {
  .cx-workspace [data-kaiwu-active="true"] { outline: 2px solid currentColor; outline-offset: -3px; }
  .cx-workspace :where(button, input, select):focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  .cx-workspace[data-low-gpu="true"] :is(.cx-dock, .cx-card, .cx-stage, .cx-dialog) {
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
    box-shadow: none;
  }
  .cx-workspace[data-low-gpu="true"] :is(.cx-room, .kw-rg-dock-orbit-point) { filter: none; }
  .cx-workspace[data-reduced-motion="true"] :is(.cx-dock, .cx-button, .cx-icon-button, .cx-orbit-person, .cx-quick-action, .cx-bar-pair > i),
  .cx-workspace[data-reduced-motion="true"] :is(.cx-reel-wheel, .cx-route-view, .cx-dialog) {
    animation: none;
    transition: none;
  }
}
`;
