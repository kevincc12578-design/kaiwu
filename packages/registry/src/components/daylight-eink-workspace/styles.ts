import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { DAYLIGHT_THEME_CSS } from './daylight-theme.js';

export const DAYLIGHT_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;

@layer reset {
  html, body { margin: 0; min-height: 100%; }
  .dl-workspace, .dl-workspace *, .dl-workspace *::before, .dl-workspace *::after { box-sizing: border-box; }
  .dl-workspace :where(h1, h2, h3, p, ul, ol, figure, blockquote) { margin: 0; }
  .dl-workspace :where(ul, ol) { list-style: none; padding: 0; }
  .dl-workspace :where(button, select, input, textarea) { color: inherit; font: inherit; }
  .dl-workspace :where(button, select, summary, input[type=range]) { cursor: pointer; }
}

${DAYLIGHT_THEME_CSS}

@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}

  .dl-workspace {
    --kw-bg: var(--dl-inset);
    --kw-surface: var(--dl-surface);
    --kw-surface-elevated: var(--dl-tint);
    --kw-border: var(--dl-line);
    --kw-ink: var(--dl-ink);
    --kw-ink-muted: var(--dl-muted);
    --kw-accent: var(--dl-primary);
    --kw-accent-ink: var(--dl-on-primary);
    --kw-font-sans: var(--dl-font-sans);
    --kw-font-mono: var(--dl-font-mono);
    --kw-radius-sm: 4px;
    --kw-radius-md: 6px;
    --kw-radius-lg: var(--dl-radius);
    --kw-shadow-sm: none;
    --kw-dock-active-bg: var(--dl-tint);
    --kw-dock-active-ink: var(--dl-accent);
    --kw-dock-active-border: var(--dl-accent);
    --kw-dock-hover-bg: var(--dl-inset);
    --kw-dock-focus-ring: var(--dl-accent);
    --kw-dock-backplate-bg: var(--dl-tint);
    --kw-dock-segment-bg: var(--dl-inset);
    --kw-dock-dur: var(--dl-duration);
    position: relative;
    display: grid;
    grid-template-columns: var(--dl-rail) minmax(0, 1fr);
    align-items: start;
    align-content: start;
    gap: var(--dl-gap);
    width: 100%;
    min-height: 100vh;
    padding: clamp(12px, 1.7vw, 26px);
    color: var(--dl-ink);
    background-color: var(--dl-bg);
    font: 450 14px/1.45 var(--dl-font-sans);
    overflow-wrap: anywhere;
  }
  .dl-workspace [hidden] { display: none; }
  .dl-skip { position: absolute; inset: 2px auto auto 10px; z-index: 6; transform: translateY(-150%); padding: 8px 12px; background: var(--dl-surface); color: var(--dl-ink); }
  .dl-skip:focus { transform: none; }
  .dl-workspace .dl-rail {
    --kw-dock-w-collapsed: var(--dl-rail);
    --kw-dock-bg: var(--dl-surface);
    --kw-dock-low-gpu-bg: var(--dl-surface);
    --kw-dock-radius: var(--dl-radius);
    --kw-dock-shadow: none;
    --kw-dock-tip-bg: var(--dl-ink);
    --kw-dock-tip-ink: var(--dl-surface);
    position: sticky; top: 14px; z-index: 3; align-items: stretch; gap: 16px;
    width: var(--dl-rail); padding: 7px; backdrop-filter: none;
  }
  .dl-brand { width: 38px; height: 38px; margin: 2px auto; display: grid; place-items: center; color: var(--dl-on-primary); background-color: var(--dl-primary); font: 700 23px/1 var(--dl-font-display); }
  .dl-rail .kw-rg-dock-route { min-width: 0; min-height: 42px; }
  .dl-stage { min-width: 0; display: grid; align-content: start; align-items: stretch; gap: var(--dl-gap); }
  .dl-stage > *, .dl-card-head > *, .dl-workspace figure { min-width: 0; }
  .dl-topbar {
    grid-area: head; display: flex; justify-content: space-between; align-items: center; gap: 12px;
    min-height: 61px; padding: 7px 15px; color: var(--dl-ink); background-color: var(--dl-surface);
    border: 1px solid var(--dl-line); border-radius: var(--dl-radius);
  }
  .dl-heading { flex: 1 1 auto; min-width: 0; }
  .dl-heading h1 { font: 700 clamp(19px, 1.75vw, 26px)/1.08 var(--dl-font-display); letter-spacing: -.045em; }
  .dl-heading p, .dl-workspace .dl-caption { font-size: 12px; color: var(--dl-muted); }
  .dl-workspace .dl-caption { font: 650 11px/1.4 var(--dl-font-mono); letter-spacing: .075em; text-transform: uppercase; }
  .dl-card-head, .dl-toolbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
  .dl-appearance, .dl-layouts, .dl-palettes, .dl-filters { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; }
  .dl-appearance { gap: 9px; }
  .dl-stage :where(button:not(.kw-rg-dock-segment)), .dl-dialog button {
    min-height: 32px; padding: 6px 10px; max-width: 100%; border: 1px solid var(--dl-line); border-radius: 6px;
    background-color: var(--dl-inset); color: var(--dl-ink); font: 600 12px/1.35 var(--dl-font-sans);
    transition: border-color var(--dl-duration) var(--dl-ease);
  }
  .dl-stage :where(button:not(:disabled)):hover, .dl-dialog button:hover { border-color: var(--dl-accent); }
  .dl-workspace .dl-primary { padding-inline: 14px; color: var(--dl-on-primary); background-color: var(--dl-primary); border-color: var(--dl-primary); }
  .dl-palettes button, .dl-layouts button, .dl-mode { display: grid; place-items: center; }
  .dl-layouts { gap: 1px; }
  .dl-layouts button, .dl-mode { width: 30px; min-height: 30px; padding: 4px; background-color: transparent; }
  .dl-layouts button[aria-pressed=true], .dl-filters button[aria-pressed=true] { border-color: var(--dl-accent); background: var(--dl-tint); color: var(--dl-accent); }
  .dl-palettes { gap: 0; }
  .dl-palettes button { width: 25px; min-height: 25px; padding: 4px; border: 1px solid transparent; border-radius: 50%; background: transparent; }
  .dl-palettes button[aria-pressed=true] { border-color: var(--dl-ink); }
  .dl-palettes i { display: block; width: 13px; height: 13px; border-radius: 50%; }
  .dl-workspace [data-glyph-value] > header > span:last-child { display: none; }
  .dl-workspace [data-glyph-value] { min-width: 0; }
  .dl-workspace h2 { font: 650 clamp(22px, 2.2vw, 33px)/1.12 var(--dl-font-display); letter-spacing: -.045em; }
  .dl-workspace h3 { font-size: 15px; line-height: 1.3; }
  .dl-dialog { width: min(430px, calc(100% - 28px)); max-height: 88vh; padding: 22px; border: 1px solid var(--dl-line); border-radius: var(--dl-radius); background: var(--dl-surface); color: var(--dl-ink); font: inherit; }
  .dl-dialog::backdrop { background-color: rgb(19 18 20 / .58); }
  .dl-dialog form { display: grid; gap: 13px; margin-top: 20px; }
  .dl-dialog label { display: grid; align-content: start; gap: 5px; min-width: 0; color: var(--dl-muted); font-size: 13px; font-weight: 650; }
  .dl-dialog :is(input, select, textarea) { display: block; width: 100%; min-width: 0; padding: 9px; border: 1px solid var(--dl-line); border-radius: 5px; background: var(--dl-inset); color: var(--dl-ink); }
  .dl-dialog textarea { resize: vertical; }
  .dl-form-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .dl-toast { position: fixed; z-index: 5; inset: auto 18px 18px auto; max-width: calc(100% - 36px); border-radius: 7px; background: var(--dl-surface); color: var(--dl-ink); }
  .dl-toast[data-state=open] { padding: 9px 14px; border: 1px solid var(--dl-line); box-shadow: 0 4px 15px #0002; }
  .dl-workspace button:disabled { color: var(--dl-muted); cursor: default; }
  @media (max-width: 1100px) {
    .dl-topbar { flex-wrap: wrap; justify-content: flex-start; }
    .dl-heading { flex: 1 1 190px; }
  }
  @media (max-width: 740px) {
    .dl-workspace { grid-template-columns: minmax(0,1fr); gap: 9px; padding: 9px; }
    .dl-workspace .dl-rail { position: static; display: flex; width: 100%; flex-flow: row nowrap; align-items: center; padding: 3px 8px; gap: 12px; }
    .dl-brand { width: 31px; height: 31px; }
    .dl-rail .kw-rg-dock-nav { display: block; flex: 1 1 auto; overflow: visible; }
    .dl-rail .kw-rg-dock-group { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); }
    .dl-rail .kw-rg-dock-route { width: 100%; min-height: 35px; }
    .dl-stage { gap: 10px; }
    .dl-topbar { padding: 11px; gap: 8px; }
    .dl-heading { flex-basis: 100%; }
    .dl-appearance { flex-wrap: wrap; gap: 5px; }
  }

  .dl-workspace { background-color: color-mix(in srgb,var(--kw-reading-paper) 58%,var(--dl-bg)); }
  .dl-workspace .dl-rail, .dl-topbar, .dl-reader, .dl-chart, .dl-ledger, .dl-dialog { border: 2px solid var(--dl-ink); }
  .dl-brand { border-radius: 2px; font: 800 16px/1 var(--dl-font-mono); }
  .dl-topbar { background-color: var(--kw-reading-paper); }
  .dl-heading h1 { font-family: var(--dl-font-mono); font-weight: 700; font-size: clamp(17px,1.5vw,23px); }
  .dl-backlight { display: grid; grid-template-columns: minmax(100px,134px) max-content; align-items: center; gap: 2px 8px; }
  .dl-backlight label { display: flex; justify-content: space-between; align-items: center; gap: 5px; font: 650 10px/1.2 var(--dl-font-mono); }
  .dl-backlight input { grid-column: 1; width: 100%; min-width: 0; height: 16px; margin: 0; accent-color: var(--dl-primary); }
  .dl-backlight button { grid-column: 2; grid-row: 1 / 3; }
  .dl-stage { grid-template-columns: minmax(0,1.28fr) minmax(0,1fr); grid-template-areas: "head head" "reader charts" "ledger ledger"; }
  .dl-stage[data-layout=analytics] { grid-template-columns: minmax(0,1.15fr) minmax(0,1fr); grid-template-areas: "head head" "charts reader" "ledger ledger"; }
  .dl-stage[data-layout=compact] { grid-template-columns: minmax(0,1.2fr) minmax(0,1fr); grid-template-areas: "head head" "reader ledger" "charts ledger"; }
  .dl-stage[data-route=notes] { grid-template-areas: "head head" "ledger ledger"; }
  .dl-stage[data-route=log] { grid-template-areas: "head head" "charts charts"; }
  .dl-stage[data-route=focus] { grid-template-areas: "head head" "reader charts"; }
  .dl-reading { grid-area: reader; }
  .dl-reader, .dl-chart, .dl-ledger { border-radius: var(--dl-radius); }
  .dl-reader { height: 100%; padding: clamp(15px,1.65vw,25px); background-color: var(--kw-reading-paper); }
  .dl-folio { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding-bottom: 10px; border-bottom: 1px solid var(--dl-ink); font: 700 10px/1.4 var(--dl-font-mono); letter-spacing: .07em; text-transform: uppercase; }
  .dl-reader h2 { max-width: 23ch; margin: 12px 0 8px; font-size: clamp(27px,2.9vw,44px); font-weight: 600; line-height: 1.05; }
  .dl-passage, .dl-excerpts button span { font: 400 16px/1.42 var(--dl-font-display); }
  .dl-passage { max-width: 63ch; }
  .dl-excerpts { display: grid; gap: 0; margin-top: 13px; border-top: 1px solid var(--dl-line); }
  .dl-stage .dl-excerpts button { display: grid; grid-template-columns: minmax(0,1fr) 16px; gap: 1px 10px; width: 100%; text-align: start; padding: 8px 6px; border: 0; border-bottom: 1px solid var(--dl-line); border-radius: 0; background-color: transparent; }
  .dl-excerpts button strong { font: 700 15px/1.3 var(--dl-font-display); }
  .dl-excerpts button span { grid-column: 1; font-size: 14px; color: var(--dl-muted); }
  .dl-excerpts svg { grid-column: 2; grid-row: 1 / 3; width: 14px; height: 18px; align-self: center; fill: none; stroke: var(--dl-ink); stroke-width: 1.3; }
  .dl-excerpts [aria-pressed=true] svg { fill: var(--dl-ink); }
  .dl-stage .dl-excerpts [aria-pressed=true] { background-color: var(--dl-tint); }
  .dl-pagination, .dl-timer { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .dl-pagination { margin-block: 10px; }
  .dl-timer { padding-top: 12px; border-top: 2px solid var(--dl-ink); }
  .dl-timer > div { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
  .dl-timer strong { font: 650 22px/1.2 var(--dl-font-mono); }
  .dl-analytics { grid-area: charts; display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); grid-template-rows: auto 1fr; align-items: stretch; gap: 10px; min-width: 0; }
  .dl-chart, .dl-ledger { padding: clamp(13px,1.5vw,22px); background-color: var(--dl-surface); }
  .dl-chart h2, .dl-chart figcaption { font: 700 16px/1.25 var(--dl-font-mono); letter-spacing: -.04em; }
  .dl-chart p { color: var(--dl-muted); font: 600 11px/1.35 var(--dl-font-mono); }
  .dl-week-chart { grid-column: 1 / -1; display: grid; align-content: center; gap: 10px; }
  .dl-week-label { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 7px; }
  .dl-week-data { display: grid; grid-template-columns: minmax(92px,.37fr) minmax(0,1fr); align-items: center; gap: 5px; }
  .dl-week-data [data-glyph-value] { --kw-border: transparent; --kw-bg: var(--dl-inset); }
  .dl-bars { display: block; width: 100%; height: auto; }
  .dl-bars line, .dl-bars rect { stroke: var(--dl-ink); stroke-width: 1.5; }
  .dl-bars rect { fill: var(--dl-amber); }
  .dl-bars rect[data-peak=true] { fill: var(--dl-ink); }
  .dl-bars text { text-anchor: middle; fill: var(--dl-ink); font: 650 10px var(--dl-font-mono); }
  .dl-focus-chart, .dl-heat-chart { display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start; gap: 10px; }
  .dl-focus-chart svg { display: block; width: min(115px,85%); align-self: center; }
  .dl-focus-chart circle { fill: none; stroke-width: 8; }
  .dl-track { stroke: var(--dl-tint); }
  .dl-arc { stroke: var(--dl-ink); }
  .dl-focus-chart text { fill: var(--dl-ink); font: 700 18px var(--dl-font-mono); }
  .dl-heat { display: grid; width: 100%; max-width: 210px; grid-template-columns: repeat(7,minmax(0,1fr)); gap: 3px; align-self: center; }
  .dl-heat span { aspect-ratio: 1; min-width: 0; border: 1px solid var(--dl-line); border-radius: 1px; background-color: var(--dl-inset); }
  .dl-heat [data-level="1"] { background-color: var(--dl-tint); }
  .dl-heat [data-level="2"] { background-color: var(--dl-shade); }
  .dl-heat [data-level="3"] { background-color: var(--dl-ink); }
  .dl-ledger { grid-area: ledger; }
  .dl-ledger h2 { font-size: clamp(24px,2.2vw,34px); }
  .dl-filters { margin: 12px 0; }
  .dl-entries { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,155px),1fr)); gap: 8px; }
  .dl-entries li { padding: 10px; border: 1px solid var(--dl-line); background-color: var(--dl-inset); min-width: 0; }
  .dl-entries li > div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px; }
  .dl-entries span, .dl-entries li p { color: var(--dl-muted); font: 600 10px/1.4 var(--dl-font-mono); }
  .dl-entries h3 { margin-block: 8px; font: 700 17px/1.2 var(--dl-font-display); }
  .dl-entries blockquote { font: 14px/1.4 var(--dl-font-display); margin-block: 7px; }
  @media (max-width: 960px) {
    .dl-stage[data-layout] { grid-template-columns: minmax(0,1fr); grid-template-areas: "head" "reader" "charts" "ledger"; }
    .dl-stage[data-layout=analytics] { grid-template-areas: "head" "charts" "reader" "ledger"; }
    .dl-stage[data-layout=compact] { grid-template-areas: "head" "ledger" "reader" "charts"; }
    .dl-stage[data-route=notes][data-layout] { grid-template-areas: "head" "ledger"; }
    .dl-stage[data-route=log][data-layout] { grid-template-areas: "head" "charts"; }
    .dl-stage[data-route=focus][data-layout] { grid-template-areas: "head" "reader" "charts"; }
  }
  @media (max-width: 540px) {
    .dl-backlight { flex-basis: 100%; grid-template-columns: minmax(90px,1fr) max-content; }
    .dl-week-data { grid-template-columns: minmax(0,1fr); }
    .dl-week-data [data-glyph-value] { justify-self: start; max-width: 120px; }
    .dl-analytics { gap: 6px; }
    .dl-chart { padding: 10px; }
    .dl-entries { grid-template-columns: repeat(2,minmax(0,1fr)); }
  }

  @media (prefers-reduced-motion: reduce) {
    .dl-workspace *, .dl-workspace *::before, .dl-workspace *::after { transition: none; animation: none; scroll-behavior: auto; }
  }
  .dl-workspace[data-reduced-motion=true] *, .dl-workspace[data-reduced-motion=true] *::before, .dl-workspace[data-reduced-motion=true] *::after { animation: none; transition: none; }
  .dl-workspace[data-low-gpu=true] { background-image: none; }
  .dl-workspace[data-low-gpu=true] .dl-rail, .dl-workspace[data-low-gpu=true] .dl-toast { box-shadow: none; }
}
@layer locked-eu-guard {
  .dl-workspace [data-kaiwu-active=true] { outline: 2px solid var(--dl-accent); outline-offset: -2px; }
  .dl-workspace :is(button, a, input, select, textarea, summary):focus-visible { outline: 2px solid var(--dl-accent); outline-offset: 2px; }
}
`;
