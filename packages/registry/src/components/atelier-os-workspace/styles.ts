import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { ATELIER_THEME_CSS } from './atelier-theme.js';

export const ATELIER_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;

@layer reset {
  html, body { margin: 0; min-height: 100%; }
  .at-workspace, .at-workspace *, .at-workspace *::before, .at-workspace *::after { box-sizing: border-box; }
  .at-workspace :where(h1, h2, h3, p, dl, dd, figure) { margin: 0; }
  .at-workspace :where(button, input, select) { font: inherit; color: inherit; }
  .at-workspace button { cursor: pointer; }
  .at-workspace svg { display: block; flex: none; }
}
${ATELIER_THEME_CSS}
@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}

  .at-workspace {
    --kw-bg: var(--at-canvas);
    --kw-surface: var(--at-paper);
    --kw-surface-elevated: var(--at-wash);
    --kw-border: var(--at-edge);
    --kw-ink: var(--at-ink);
    --kw-ink-muted: var(--at-muted);
    --kw-accent: var(--at-cinnabar);
    --kw-accent-ink: var(--at-paper);
    --kw-font-sans: var(--at-font-body);
    --kw-font-mono: var(--at-font-display);
    --kw-dock-dur: 210ms;
    display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start;
    gap: clamp(14px, 1.7vw, 28px); min-height: 100vh; width: 100%; min-width: 0;
    padding: clamp(12px, 1.6vw, 26px);
    background-color: var(--at-canvas);
    background-image: repeating-linear-gradient(115deg, transparent 0 4px, #94704408 4px 5px, transparent 5px 11px),
      radial-gradient(ellipse at 95% 0%, color-mix(in srgb, var(--at-paper) 78%, transparent), transparent 60%),
      linear-gradient(110deg, color-mix(in srgb, var(--at-mist) 21%, transparent), transparent 52%, color-mix(in srgb, var(--at-rose) 14%, transparent));
    color: var(--at-ink); font: 500 14px/1.5 var(--at-font-body); overflow-wrap: anywhere;
  }
  .at-dock.kw-rg-dock {
    --kw-dock-bg: var(--at-lacquer);
    --kw-dock-low-gpu-bg: var(--at-lacquer);
    --kw-dock-ink: var(--at-lacquer-ink);
    --kw-dock-ink-muted: var(--at-gold);
    --kw-dock-active-ink: var(--at-lacquer-ink);
    --kw-dock-border: color-mix(in srgb, var(--at-lacquer) 75%, var(--at-gold));
    --kw-dock-active-border: color-mix(in srgb, var(--at-lacquer) 45%, var(--at-gold));
    --kw-dock-hover-bg: color-mix(in srgb, var(--at-lacquer) 93%, var(--at-gold));
    --kw-dock-active-bg: color-mix(in srgb, var(--at-lacquer) 88%, var(--at-gold));
    --kw-dock-backplate-bg: linear-gradient(115deg, #fff5d911, #fff5d904);
    --kw-dock-tip-bg: var(--at-lacquer); --kw-dock-tip-ink: var(--at-lacquer-ink);
    --kw-dock-focus-ring: var(--at-gold);
    --kw-dock-w-expanded: var(--at-dock-width); --kw-dock-w-collapsed: 72px;
    --kw-dock-radius: var(--at-panel-radius); --kw-dock-blur: 0px;
    -webkit-backdrop-filter: none; backdrop-filter: none;
    --kw-dock-shadow: inset 1px 1px 1px #fff7dc44, 0 9px 25px #30231220;
    z-index: 1; gap: 30px; align-self: stretch; padding: 22px 13px 16px;
    background-image: radial-gradient(ellipse at 0 0, #c582632e, transparent 52%),
      linear-gradient(143deg, transparent 43%, #eacd9c0a 45%, transparent 49%, #1a110c26 86%);
  }
  .at-dock .kw-rg-dock-brand { display: flex; align-items: center; gap: 9px; }
  .at-mark { display: grid; flex: none; place-items: center; width: 41px; height: 44px;
    border: 1px solid var(--kw-dock-active-border); border-radius: 9px 9px 12px 12px; color: var(--at-gold);
    box-shadow: inset 0 0 0 3px #fff2cf09; }
  .at-brand strong { display: block; font: 650 20px/1.3 var(--at-font-display); letter-spacing: .1em; }
  .at-brand small { display: block; font: italic 13px/1.4 Georgia, serif; letter-spacing: .03em; color: var(--at-gold); }
  .at-dock .kw-rg-dock-toggle { min-width: 27px; min-height: 34px; padding: 3px; }
  .at-dock[data-collapsed="true"] .kw-rg-dock-brand { justify-content: center; }
  .at-dock .kw-rg-dock-nav { gap: 28px; }
  .at-dock .kw-rg-dock-group { gap: 5px; }
  .at-dock .kw-rg-dock-group-title { font-size: 11px; letter-spacing: .12em; padding-bottom: 4px; }
  .at-dock .kw-rg-dock-route { gap: 12px; padding-inline: 12px; min-height: 43px; }
  .at-dock .kw-rg-dock-route[aria-current="page"] { box-shadow: inset 2px 0 0 var(--at-gold); }
  .at-dock .kw-rg-dock-footer { display: grid; gap: 18px; }
  .at-reminder, .at-profile { display: flex; align-items: center; gap: 10px; min-width: 0; width: 100%; text-align: start;
    background: transparent; border: 0; color: var(--at-lacquer-ink); padding: 6px; }
  .at-reminder { padding: 12px 8px; border-block: 1px solid var(--kw-dock-border); }
  .at-dock .kw-rg-dock-footer strong, .at-dock .kw-rg-dock-footer small { display: block; }
  .at-dock .kw-rg-dock-footer small { font-size: 11px; color: var(--at-gold); }
  .at-portrait { flex: none; width: 34px; height: auto; aspect-ratio: 1; border: 1px solid var(--at-gold); border-radius: 50%; }
  .at-dock[data-collapsed="true"] :is(.at-reminder, .at-profile) { justify-content: center; }

  .at-stage { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-areas: "heading" "daybook" "metrics" "analysis";
    align-content: start; gap: var(--at-gap); width: 100%; min-width: 0; }
  .at-stage[data-layout="focus"] { grid-template-areas: "heading" "analysis" "daybook" "metrics"; }
  .at-stage[data-layout="compact"] { grid-template-areas: "heading" "metrics" "daybook" "analysis"; gap: 10px; }
  .at-stage:not([data-route="overview"]) { grid-template-areas: "heading" "page"; }
  .at-topbar { grid-area: heading; display: flex; justify-content: space-between; align-items: center; gap: 10px;
    min-width: 0; padding: 3px 4px 6px; border-bottom: 1px solid var(--at-edge); }
  .at-mast { min-width: 0; }
  .at-mast h1 { margin: 0; font: 650 clamp(22px, 2.05vw, 29px)/1.15 var(--at-font-display); letter-spacing: .04em; }
  .at-mast p { margin-top: 3px; color: var(--at-muted); font-size: 12px; line-height: 1.45; }
  .at-tools, .at-layouts, .at-palettes, .at-inline, .at-sprint-actions, .at-chart-foot, .at-legend, .at-form-actions {
    display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  }
  .at-tools { justify-content: flex-end; }
  .at-button, .at-icon, .at-command, .at-layouts button, .at-palettes button {
    display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 1px solid var(--at-edge);
    background-color: var(--at-paper); color: var(--at-ink); border-radius: 8px; padding: 7px 11px;
    min-height: 33px; font: 600 12px/1.4 var(--at-font-body);
  }
  .at-button:hover, .at-icon:hover, .at-command:hover { border-color: var(--at-bronze); }
  .at-icon { width: 33px; padding: 5px; }
  .at-command kbd { font: 600 12px var(--at-font-body); }
  .at-primary { border-color: var(--at-jade); background: var(--at-jade); color: var(--at-paper); }
  .at-palettes, .at-layouts { padding: 3px; gap: 1px; border: 1px solid var(--at-edge); border-radius: 9px; background: var(--at-wash); }
  .at-palettes button, .at-layouts button { min-height: 25px; padding: 3px 8px; background: transparent; border: 0; border-radius: 6px; }
  .at-palettes button { width: 24px; padding: 3px; }
  .at-palettes i { width: 13px; height: 13px; border-radius: 50%; }
  .at-palettes [aria-pressed="true"] i { outline: 1px solid var(--at-ink); outline-offset: 2px; }
  .at-layouts [aria-pressed="true"] { color: var(--at-jade); background: var(--at-paper); box-shadow: 0 1px 3px #27190e26; }
  .at-daybook, .at-analysis { display: grid; align-items: stretch; gap: var(--at-gap); min-width: 0; }
  .at-daybook { grid-area: daybook; grid-template-columns: minmax(0, 1.52fr) minmax(0, 1fr); }
  .at-analysis { grid-area: analysis; grid-template-columns: minmax(0, 1.52fr) minmax(0, 1fr); }
  .at-stage[data-layout="focus"] .at-analysis { grid-template-columns: minmax(0, 1.9fr) minmax(0, 1fr); }
  .at-stage[data-layout="compact"] :is(.at-daybook, .at-analysis, .at-metrics) { gap: 10px; }
  .at-card, .at-dialog { min-width: 0; padding: clamp(15px, 1.45vw, 23px); border: 1px solid var(--at-edge);
    border-radius: var(--at-panel-radius); background-color: var(--at-paper);
    background-image: linear-gradient(157deg, #fff8e00e, transparent 50%);
    box-shadow: inset 0 1px #fff9e43b, 0 5px 16px #4a352710; }
  .at-card h2, .at-dialog h2 { font: 650 clamp(19px, 1.45vw, 23px)/1.35 var(--at-font-display); }
  .at-card-head, .at-page-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .at-meta, .at-mix-total, .at-person small, .at-settings small { color: var(--at-muted); font-size: 12px; }
  .at-meta { margin-top: 4px; }
  .at-sprint { position: relative; isolation: isolate; display: grid; grid-template-columns: minmax(0, 1fr) auto;
    align-items: center; gap: 8px; min-height: 242px; padding: clamp(21px, 2.3vw, 36px);
    background-color: var(--at-lacquer); color: var(--at-lacquer-ink); border-color: color-mix(in srgb, var(--at-gold) 30%, var(--at-lacquer));
    background-image: radial-gradient(ellipse at 74% 20%, #efce8f1a, transparent 53%),
      linear-gradient(113deg, #1b120b18, transparent 45%, #edcea512 80%, #160c1015); }
  .at-landscape { position: absolute; z-index: -1; inset: auto 0 0; height: 81%; width: 100%; border-radius: inherit;
    color: var(--at-gold); stroke: currentColor; stroke-width: .75; opacity: .24; pointer-events: none; }
  .at-quarter { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--at-gold); }
  .at-line { width: 23px; height: 1px; background: currentColor; }
  .at-sprint h2 { margin: 13px 0 9px; font: 600 clamp(28px, 3vw, 47px)/1.22 var(--at-font-display); letter-spacing: .04em; }
  .at-sprint-stat { font-size: 13px; }
  .at-sprint-stat b { font-family: var(--at-font-display); font-size: 17px; }
  .at-sprint-stat span { color: var(--at-gold); margin: 0 3px; }
  .at-sprint-actions { margin-top: 23px; gap: 13px; }
  .at-on-lacquer { background: var(--at-lacquer-ink); color: var(--at-lacquer); border-color: var(--at-gold); }
  .at-link { border: 0; background: transparent; padding: 6px 0; border-bottom: 1px solid var(--at-gold); color: var(--at-lacquer-ink); font-size: 12px; }
  .at-orrery { position: relative; isolation: isolate; display: flex; align-items: center; justify-content: center;
    width: clamp(145px, 13vw, 188px); aspect-ratio: 1; color: var(--at-lacquer-ink);
    --kw-dock-ink: var(--at-lacquer-ink); --kw-dock-ink-muted: var(--at-gold); }
  .at-orrery::before { content: ''; position: absolute; inset: 6%; z-index: -1; border-radius: 50%;
    background: radial-gradient(circle at 35% 20%, color-mix(in srgb, var(--at-gold) 11%, var(--at-lacquer)), var(--at-lacquer) 66%);
    border: 1px solid color-mix(in srgb, var(--at-gold) 30%, var(--at-lacquer)); }
  .at-orbit-bezel { position: absolute; z-index: -1; inset: 0; border: 1px solid color-mix(in srgb, var(--at-gold) 45%, transparent); border-radius: 50%;
    background: repeating-conic-gradient(from 0deg, color-mix(in srgb, var(--at-gold) 70%, transparent) 0deg .55deg, transparent .55deg 6deg);
    mask-image: radial-gradient(circle closest-side, transparent calc(100% - 6px), #000 calc(100% - 5px)); }
  .at-orrery::after { content: ''; position: absolute; inset: 7%; border: 1px dotted color-mix(in srgb, var(--at-gold) 55%, transparent);
    border-radius: 50%; pointer-events: none; }
  .at-orrery .kw-rg-dock-orbit { max-width: 77%; }
  .at-orrery .kw-rg-dock-orbit-graphic { height: auto; width: 100%; }
  .at-orrery .kw-rg-dock-orbit-value { font: 500 clamp(24px, 2.7vw, 40px)/1.15 var(--at-font-display); }
  .at-orrery .kw-rg-dock-orbit-caption { font-size: 11px; }
  .at-orbit-person { position: absolute; z-index: 1; display: grid; place-items: center; padding: 0; transform: translate(-50%, -50%);
    border: 0; border-radius: 50%; background: var(--at-lacquer); color: var(--at-gold); }
  .at-orbit-person .at-portrait { width: clamp(18px, 1.85vw, 29px); box-shadow: 0 1px 4px #20100760; }
  .at-orbit-person[data-station="0"] { left: 13%; top: 22%; }
  .at-orbit-person[data-station="1"] { left: 68%; top: 8%; }
  .at-orbit-person[data-station="2"] { left: 95%; top: 45%; }
  .at-orbit-person[data-station="3"] { left: 73%; top: 89%; }
  .at-orbit-person[data-station="4"] { left: 20%; top: 84%; }
  .at-week { display: grid; grid-template-columns: repeat(7, minmax(0,1fr)); column-gap: 3px; margin: 15px 0 12px; }
  .at-week button { position: relative; display: grid; justify-items: center; gap: 2px; min-height: 53px;
    border: 0; border-radius: 10px; padding: 4px 0 9px; background: var(--at-wash); color: var(--at-ink); }
  .at-week button[aria-pressed="true"] { background: var(--at-jade); color: var(--at-paper); }
  .at-week small { font-size: 10px; }
  .at-week b { font: 600 18px/1.1 var(--at-font-display); }
  .at-week button[data-scheduled="true"]::after { position: absolute; bottom: 4px; content: ''; background: currentColor; border-radius: 50%; width: 3px; height: 3px; }
  .at-agenda { border-top: 1px solid var(--at-edge); padding-top: 7px; }
  .at-agenda > button { width: 100%; display: flex; align-items: center; gap: 11px; text-align: start; color: var(--at-ink);
    padding: 6px 0; border: 0; background: transparent; }
  .at-agenda time { color: var(--at-cinnabar); font: 600 16px var(--at-font-display); }
  .at-agenda button > span { flex: 1; }
  .at-agenda strong, .at-agenda small { display: block; }
  .at-agenda strong { font-size: 13px; }
  .at-agenda small { color: var(--at-muted); font-size: 11px; }
  .at-metrics { grid-area: metrics; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--at-gap); }
  .at-metric { padding: 15px 17px 12px; }
  .at-metric h3 { display: flex; align-items: center; gap: 8px; color: var(--at-muted); font: 600 13px/1.5 var(--at-font-body); }
  .at-metric h3 svg { color: var(--at-bronze); }
  .at-readout { --kw-bg: transparent; --kw-surface: transparent; --kw-border: transparent; --kw-shadow-sm: none;
    display: grid; grid-template-rows: 51px; align-items: center; }
  .at-readout > [data-glyph-value] { align-items: start; pointer-events: none; }
  .at-readout > [data-glyph-value] > header { position: absolute; visibility: hidden; width: 0; height: 0; overflow: hidden; }
  .at-readout > [data-glyph-value] > div { margin-inline-start: -28px; }
  .at-metric-foot { display: flex; justify-content: space-between; align-items: center; gap: 4px; font-size: 10.5px; color: var(--at-muted); }
  .at-metric-foot b { color: var(--at-jade); }
  .at-spark { width: min(29%, 74px); height: 26px; color: var(--at-jade); }
  .at-metric:first-child .at-spark { color: var(--at-cinnabar); }
  .at-revenue .kw-rg-dock-segments { --kw-dock-hover-bg: var(--at-wash); --kw-dock-segment-bg: var(--at-paper);
    --kw-dock-ink-muted: var(--at-muted); --kw-dock-active-ink: var(--at-jade); --kw-dock-border: var(--at-edge);
    border-radius: 9px; font-size: 11px; }
  .at-revenue .kw-rg-dock-segment { min-height: 27px; padding-inline: 7px; }
  .at-plot { display: grid; grid-template-columns: 29px minmax(0, 1fr); gap: 7px; margin-top: 20px; }
  .at-axis { display: flex; flex-direction: column; justify-content: space-between; align-items: flex-end; padding-bottom: 21px; }
  .at-axis, .at-bar-group { font: 500 11px/1.4 var(--at-font-body); color: var(--at-muted); }
  .at-bars { display: flex; height: 158px; }
  .at-bar-group { flex: 1; min-width: 0; padding: 0; background: transparent; border: 0;
    display: grid; grid-template-rows: minmax(0, 1fr) 21px; justify-items: stretch; align-items: stretch; }
  .at-bar-group > span:last-child { text-align: center; padding-top: 4px; white-space: nowrap; }
  .at-pair { display: flex; align-items: end; justify-content: center; gap: 3px; border-block: 1px solid var(--at-edge);
    background: linear-gradient(transparent calc(50% - .5px), var(--at-edge) 50%, transparent calc(50% + .5px)); }
  .at-pair i { width: min(26%, 21px); border-radius: 4px 4px 0 0; background: var(--at-cinnabar); transition: height 300ms var(--at-ease); }
  .at-pair i + i { background: var(--at-jade); }
  .at-chart-foot { justify-content: space-between; margin-top: 15px; }
  .at-chart-foot .at-button { min-height: 28px; padding: 4px 8px; font-size: 11px; }
  .at-legend { color: var(--at-muted); font-size: 12px; gap: 17px; }
  .at-legend span { display: flex; align-items: center; gap: 6px; }
  .at-legend i, .at-mix-keys i { width: 8px; height: 8px; border-radius: 2px; background: var(--at-cinnabar); }
  .at-legend span + span i { background: var(--at-jade); }
  .at-mix-body { display: grid; grid-template-columns: minmax(80px, .92fr) minmax(110px, 1fr); align-items: center; gap: 14px; margin: 18px 0; }
  .at-donut { display: grid; place-items: center; width: 100%; max-width: 147px; justify-self: center; }
  .at-donut > * { grid-area: 1 / 1; }
  .at-donut svg { width: 100%; height: auto; }
  .at-donut > div { display: grid; gap: 3px; text-align: center; }
  .at-donut b { font: 600 clamp(16px, 1.45vw, 23px)/1.1 var(--at-font-display); }
  .at-donut small { color: var(--at-muted); font-size: 10px; }
  .at-mix-keys { display: grid; gap: 2px; }
  .at-mix-keys button { display: grid; align-items: center; grid-template-columns: 8px 1fr auto; gap: 6px;
    text-align: start; font-size: 12px; border: 0; border-radius: 5px; padding: 5px 3px; background: transparent; }
  .at-mix-keys button[aria-pressed="true"] { background: var(--at-wash); }
  .at-mix-keys b { font-family: var(--at-font-display); font-size: 14px; }
  .at-mix-total { display: flex; justify-content: space-between; align-items: baseline; border-top: 1px solid var(--at-edge); padding-top: 9px; }
  .at-mix-total strong { color: var(--at-ink); font: 600 16px var(--at-font-display); }

  .at-page { grid-area: page; display: grid; align-content: start; gap: var(--at-gap); min-width: 0; }
  .at-page-head { flex-wrap: wrap; margin: 7px 0; }
  .at-page-head h2 { font: 600 28px/1.35 var(--at-font-display); }
  .at-page-head p { color: var(--at-muted); font-size: 13px; margin-top: 3px; }
  .at-workspace :where(input:not([type="checkbox"]), select) { min-width: 0; max-width: 100%; min-height: 35px;
    border: 1px solid var(--at-edge); border-radius: 7px; padding: 6px 9px; background: var(--at-paper); color: var(--at-ink); }
  .at-workspace input::placeholder { color: var(--at-muted); }
  .at-board, .at-team, .at-assets, .at-figures { display: grid; gap: var(--at-gap); grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .at-column { min-width: 0; padding: 13px; border-radius: var(--at-panel-radius); background: var(--at-wash); border: 1px solid var(--at-edge); }
  .at-column > h3 { display: flex; align-items: center; gap: 7px; padding: 3px 2px 12px; font-size: 15px; }
  .at-column > h3 span { margin-inline-start: auto; font-family: var(--at-font-display); }
  .at-column > h3 i { width: 8px; height: 8px; border-radius: 50%; background: var(--at-bronze); }
  .at-column[data-phase="1"] > h3 i { background: var(--at-cinnabar); }
  .at-column[data-phase="2"] > h3 i { background: var(--at-jade); }
  .at-slip { margin-bottom: 8px; padding: 13px; border: 1px solid var(--at-edge); border-radius: 11px; background: var(--at-paper); }
  .at-slip:last-child { margin-bottom: 0; }
  .at-slip-type { display: flex; justify-content: space-between; color: var(--at-bronze); font-size: 11px; }
  .at-title-button { display: block; padding: 7px 0 3px; border: 0; background: transparent; text-align: start; font: 600 16px var(--at-font-display); }
  .at-slip-controls { display: flex; justify-content: flex-end; gap: 8px; }
  .at-slip-controls button { display: inline-flex; align-items: center; border: 0; padding: 5px 0; color: var(--at-jade); background: transparent; font-size: 12px; }
  .at-figures small, .at-figures strong, .at-ledger-row :is(small,strong,span), .at-person small, .at-person strong, .at-asset :is(small,strong) { display: block; }
  .at-figures strong { font: 600 26px/1.5 var(--at-font-display); }
  .at-ledger-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(100px, .45fr) auto; align-items: center; gap: 14px;
    padding: 12px 0; border-bottom: 1px solid var(--at-edge); }
  .at-ledger-row:last-child, .at-settings > :last-child { border-bottom: 0; }
  .at-ledger-row small, .at-ledger-row span, .at-asset small { color: var(--at-muted); font-size: 12px; }
  .at-ledger-row b { font: 600 18px var(--at-font-display); }
  .at-person, .at-asset { text-align: start; }
  .at-person { display: grid; gap: 10px; }
  .at-person-line { display: flex; align-items: center; gap: 9px; }
  .at-person .at-portrait { width: 45px; border-color: var(--at-edge); }
  .at-person strong, .at-asset strong { font: 650 18px/1.5 var(--at-font-display); }
  .at-meter { height: 4px; background: var(--at-edge); border-radius: 3px; }
  .at-meter i { display: block; height: 4px; border-radius: 3px; background: var(--at-jade); }
  .at-asset { padding: 0; }
  .at-asset-sample { display: block; width: 100%; border-radius: var(--at-panel-radius) var(--at-panel-radius) 0 0; }
  .at-asset > span { display: grid; gap: 2px; padding: 13px 16px 16px; }
  .at-settings { max-width: 760px; }
  .at-settings > :is(label, div), .at-detail-rows > div { display: flex; gap: 14px; align-items: center; justify-content: space-between;
    border-bottom: 1px solid var(--at-edge); padding: 12px 0; }
  .at-settings small { display: block; }
  .at-settings input[type="checkbox"] { width: 20px; height: 20px; accent-color: var(--at-jade); }
  .at-dialog { color: var(--at-ink); width: min(470px, calc(100% - 28px)); max-height: min(82dvh, 720px); overflow-y: auto;
    margin: auto; padding: 22px; box-shadow: 0 23px 100px #20130c50; }
  .at-dialog::backdrop { background: #231a14a1; }
  .at-dialog .at-card-head { margin-bottom: 15px; }
  .at-dialog input[type="search"] { width: 100%; }
  .at-results { display: grid; gap: 4px; margin-top: 10px; }
  .at-results button { display: flex; align-items: center; gap: 12px; padding: 10px; border: 0; background: var(--at-wash); color: var(--at-ink);
    text-align: start; border-radius: 7px; }
  .at-results button > span { flex: 1; }
  .at-results :is(strong,small) { display: block; }
  .at-results small, .at-detail-rows dt { color: var(--at-muted); }
  .at-detail-rows dt { flex: none; }
  .at-detail-rows dd { text-align: end; }
  .at-detail-rows > div:last-child { border: 0; }
  .at-form, .at-form label { display: grid; gap: 6px; }
  .at-form { gap: 14px; }
  .at-form-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; }
  .at-form-actions { justify-content: flex-end; }
  .at-form [role="alert"] { color: var(--at-cinnabar); }
  .at-toast { position: fixed; inset: auto 18px 18px auto; z-index: 3; max-width: calc(100vw - 36px); border-radius: 10px;
    color: var(--at-lacquer-ink); background-color: var(--at-lacquer); pointer-events: none; }
  .at-toast:not(:empty) { padding: 10px 16px; box-shadow: 0 6px 16px #1f160c28; }

  @media (max-width: 1160px) {
    .at-dock.kw-rg-dock { --kw-dock-w-expanded: 179px; padding-inline: 10px; }
    .at-mark { width: 33px; height: 37px; }
    .at-brand strong { font-size: 17px; }
    .at-daybook, .at-analysis { grid-template-columns: minmax(0, 1.28fr) minmax(0, 1fr); }
    .at-sprint { padding: 19px; }
    .at-metric { padding-inline: 12px; }
    .at-mix-body { gap: 8px; }
  }
  @media (max-width: 980px) {
    .at-workspace { gap: 12px; }
    .at-dock.kw-rg-dock { --kw-dock-w-expanded: 146px; }
    .at-dock .kw-rg-dock-header { flex-wrap: wrap; }
    .at-brand small { font-size: 11px; }
    .at-topbar { align-items: center; }
    .at-tools { display: grid; grid-template-areas: "theme palettes command" "layouts layouts new";
      grid-template-columns: auto auto auto; gap: 3px; justify-items: stretch; flex: none; }
    .at-tools > .at-icon { grid-area: theme; width: auto; min-height: 25px; padding: 2px 4px; }
    .at-palettes { grid-area: palettes; }
    .at-layouts { grid-area: layouts; justify-content: center; }
    .at-command { grid-area: command; min-height: 25px; padding: 2px 5px; }
    .at-tools > .at-primary { grid-area: new; min-height: 25px; padding: 2px 5px; }
    .at-palettes, .at-layouts { padding: 1px 2px; }
    .at-layouts button, .at-palettes button { min-height: 21px; padding-block: 1px; }
    .at-metrics { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .at-sprint { grid-template-columns: minmax(0, 1fr); gap: 4px; }
    .at-orrery { position: absolute; top: 15px; right: 12px; width: 76px; }
    .at-orrery .kw-rg-dock-orbit-value { font-size: 17px; }
    .at-orrery .kw-rg-dock-orbit-caption { display: none; }
    .at-sprint-copy { padding-top: 47px; }
    .at-mix-body { grid-template-columns: minmax(0,1fr); }
    .at-donut { max-width: 102px; }
    .at-revenue .at-card-head { flex-wrap: wrap; }
    .at-axis { font-size: 10px; }
    .at-board, .at-team, .at-assets { grid-template-columns: repeat(2,minmax(0,1fr)); }
  }
  @media (max-width: 740px) {
    .at-workspace { grid-template-columns: minmax(0,1fr); padding: 10px; gap: 12px; --at-gap: 12px; }
    .at-dock.kw-rg-dock { gap: 8px; padding: 9px; width: 100%; }
    .at-dock .kw-rg-dock-header, .at-dock[data-collapsed="true"] .kw-rg-dock-header { flex: 1; flex-direction: row; }
    .at-dock .kw-rg-dock-brand, .at-dock[data-collapsed="true"] .kw-rg-dock-brand { flex: none; width: auto; }
    .at-dock .kw-rg-dock-toggle { margin: 0; }
    .at-dock .kw-rg-dock-footer { order: 0; display: flex; width: auto; }
    .at-dock .kw-rg-dock-footer .kw-rg-dock-label, .at-dock .at-reminder { display: none; }
    .at-dock .at-profile { padding: 1px; }
    .at-dock .kw-rg-dock-nav { width: 100%; order: 1; gap: 4px; }
    .at-dock .kw-rg-dock-group { flex: 1; gap: 2px; }
    .at-dock .kw-rg-dock-route { flex: 1; flex-direction: column; justify-content: center; gap: 2px; min-width: 0; min-height: 38px; padding: 4px 0; }
    .at-dock .kw-rg-dock-route .kw-rg-dock-icon { width: 16px; height: 16px; flex-basis: 16px; }
    .at-dock .kw-rg-dock-route .kw-rg-dock-label { flex: none; font-size: 10px; }
    .at-dock[data-collapsed="true"] .kw-rg-dock-route { min-height: 29px; }
    .at-dock .at-mark { width: 28px; height: 30px; }
    .at-dock .at-mark svg { width: 22px; }
    .at-brand strong { font-size: 16px; }
    .at-brand small { font-size: 10px; }
    .at-topbar { padding: 2px 2px 5px; }
    .at-daybook, .at-analysis, .at-stage[data-layout="focus"] .at-analysis { grid-template-columns: minmax(0,1fr); }
    .at-sprint { grid-template-columns: minmax(0,1fr) auto; min-height: 180px; padding: 18px; gap: 4px; }
    .at-sprint-copy { padding: 0; }
    .at-orrery { position: relative; inset: auto; width: clamp(92px, 26vw, 139px); }
    .at-orrery .kw-rg-dock-orbit-value { font-size: 23px; }
    .at-orrery .kw-rg-dock-orbit-caption { display: block; font-size: 8px; }
    .at-sprint h2 { font-size: 30px; }
    .at-sprint-actions { margin-top: 15px; }
    .at-mix-body { grid-template-columns: .8fr 1fr; }
    .at-donut { max-width: 138px; }
    .at-card-head { flex-wrap: wrap; }
    .at-stage[data-layout="compact"] { gap: 8px; }
  }
  @media (max-width: 480px) {
    .at-mast p { font-size: 11px; line-height: 1.3; }
    .at-metrics { gap: 8px; }
    .at-metric { padding: 12px 10px 8px; }
    .at-metric-foot { flex-wrap: wrap; }
    .at-metric-foot .at-spark { width: 44px; }
    .at-readout { grid-template-rows: 46px; }
    .at-palettes button { width: 21px; }
    .at-layouts button { padding-inline: 5px; }
    .at-tools .at-button { padding-inline: 6px; }
    .at-tools .at-command { padding-inline: 6px; }
    .at-inline :is(input, select) { max-width: 100%; }
    .at-board, .at-team, .at-assets, .at-figures { grid-template-columns: minmax(0,1fr); }
    .at-ledger-row { grid-template-columns: minmax(0,1fr) auto; gap: 8px; }
    .at-ledger-row > .at-button { justify-self: start; grid-column: 1 / -1; }
    .at-bar-group { font-size: 9px; }
  }
}
@layer patch-eu {}
@layer locked-eu-guard {
  .at-workspace [data-kaiwu-active="true"] { outline: 2px solid currentColor; outline-offset: -3px; }
  .at-workspace :where(button,input,select):focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  .at-workspace[data-low-gpu="true"] :is(.at-card, .at-dialog, .at-dock, .at-toast) { box-shadow: none; backdrop-filter: none; }
  .at-workspace[data-reduced-motion="true"] .at-pair i { transition: none; }
  @media (prefers-reduced-motion: reduce) { .at-workspace .at-pair i { transition: none; } }
}
`;
