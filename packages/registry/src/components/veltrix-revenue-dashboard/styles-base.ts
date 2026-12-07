export const VELTRIX_BASE_CORE_CSS = `
  .vx-icon {
    display: block; flex: none; inline-size: 16px; block-size: 16px;
    fill: none; stroke: currentColor; stroke-linecap: round;
    stroke-linejoin: round; stroke-width: 1.65;
  }
  .vx-workspace-shell {
    min-block-size: 100vh; width: 100%;
    background-color: var(--vx-bg); color: var(--vx-ink);
    font-family: var(--vx-font-sans);
  }
  .vx-workspace {
    max-inline-size: 1460px; margin-inline: auto;
    padding: 14px clamp(14px, 1.9vw, 26px) 18px;
  }
  .vx-muted { color: var(--vx-muted); }
  .vx-neg { color: var(--vx-danger); }
  .vx-mono { font-family: var(--vx-font-mono); font-variant-numeric: tabular-nums; }
  .vx-num { font-variant-numeric: tabular-nums; }

  .vx-pill, .vx-segmented, .vx-nav, .vx-nav button, .vx-search,
  .vx-icon-button, .vx-avatar, .vx-toast { border-radius: var(--vx-radius-pill); }

  /* ── Topbar (minimalist 48px single row <= 56px) ── */
  .vx-topbar {
    display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center; gap: 12px; min-block-size: 48px; margin-block-end: 14px;
  }
  .vx-brand {
    justify-self: start; display: inline-flex; align-items: center; gap: 10px;
    font-family: var(--vx-font-display); font-size: 0.98rem; font-weight: 550;
    letter-spacing: -0.02em; color: var(--vx-ink);
  }
  .vx-brand-mark {
    display: block; inline-size: 28px; block-size: 28px; padding: 4px;
    border: 1px solid var(--vx-border); border-radius: var(--vx-radius-pill);
    background-color: var(--vx-surface-elev); color: var(--vx-ink);
  }
  .vx-nav {
    justify-self: center; display: inline-flex; align-items: center; gap: 4px;
    padding: 4px; border: 1px solid var(--vx-border); background-color: var(--vx-surface);
    min-inline-size: 0;
  }
  .vx-nav button {
    display: inline-flex; align-items: center; justify-content: center; gap: 7px;
    min-block-size: 36px; min-inline-size: 36px; padding-inline: 10px;
    color: var(--vx-muted); font-size: 0.8rem; font-weight: 500;
    transition: background-color 240ms var(--vx-ease), color 240ms var(--vx-ease), padding-inline 240ms var(--vx-ease);
  }
  .vx-nav button .vx-nav-label { display: none; white-space: nowrap; }
  .vx-nav button:hover { color: var(--vx-ink); }
  .vx-nav button[aria-pressed="true"] {
    background-color: var(--vx-pill-bg); color: var(--vx-pill-ink);
    padding-inline: 15px 17px; font-weight: 550;
  }
  .vx-nav button[aria-pressed="true"] .vx-nav-label { display: inline; }
  .vx-nav button .vx-icon { inline-size: 15px; block-size: 15px; }

  .vx-controls {
    justify-self: end; display: flex; align-items: center; gap: 8px; min-inline-size: 0;
  }
  .vx-segmented {
    display: inline-flex; align-items: center; justify-content: center; align-self: flex-start;
    padding: 3px; gap: 2px; min-inline-size: 0;
    border: 1px solid color-mix(in srgb, var(--vx-border) 78%, transparent);
    background-color: var(--vx-surface-elev);
  }
  .vx-segmented button {
    min-block-size: 28px; padding-inline: 11px;
    color: color-mix(in srgb, var(--vx-ink) 28%, var(--vx-muted));
    font-size: 0.72rem; font-weight: 500; white-space: nowrap;
    transition: background-color 220ms var(--vx-ease), color 220ms var(--vx-ease);
  }
  .vx-segmented button:hover { color: var(--vx-ink); }
  .vx-segmented button[aria-selected="true"],
  .vx-segmented button[aria-pressed="true"] {
    background-color: var(--vx-pill-bg); color: var(--vx-pill-ink); font-weight: 600;
  }
  .vx-range { align-self: center; padding: 4px; background-color: var(--vx-surface); }
  .vx-range button { min-inline-size: 40px; min-block-size: 32px; padding-inline: 12px; font-size: 0.74rem; }

  .vx-search {
    position: relative; display: inline-flex; align-items: center; justify-content: center;
    inline-size: 38px; block-size: 38px; min-inline-size: 0;
    border: 1px solid var(--vx-border); background-color: var(--vx-surface);
    color: var(--vx-muted); overflow: hidden;
    transition: inline-size 280ms var(--vx-ease), border-color 280ms var(--vx-ease),
      background-color 280ms var(--vx-ease), color 280ms var(--vx-ease);
  }
  .vx-search:hover { background-color: var(--vx-surface-elev); color: var(--vx-ink); }
  .vx-search .vx-icon {
    position: absolute; inset-inline-start: 11px; inline-size: 15px; block-size: 15px; pointer-events: none;
  }
  .vx-search input {
    display: block; inline-size: 100%; block-size: 100%; min-inline-size: 0; padding: 0;
    border: 0; outline: none; background-color: transparent;
    color: transparent; caret-color: transparent; font-size: 0.76rem; cursor: pointer;
  }
  .vx-search input::-webkit-search-cancel-button { -webkit-appearance: none; appearance: none; }
  .vx-search:focus-within,
  .vx-search[data-state="filtered"] {
    inline-size: 168px; background-color: var(--vx-surface-elev);
    border-color: color-mix(in srgb, var(--vx-accent) 62%, var(--vx-border));
    color: var(--vx-ink);
  }
  .vx-search:focus-within input,
  .vx-search[data-state="filtered"] input {
    padding-inline: 33px 12px; color: var(--vx-ink); caret-color: var(--vx-ink); cursor: text;
  }

  .vx-toolbar { display: flex; align-items: center; gap: 8px; }
  .vx-icon-button {
    position: relative; display: inline-flex; align-items: center; justify-content: center;
    gap: 6px; flex: none; inline-size: 38px; block-size: 38px;
    border: 1px solid var(--vx-border); background-color: var(--vx-surface);
    color: color-mix(in srgb, var(--vx-ink) 86%, var(--vx-muted)); font-size: 0.74rem;
    transition: color 220ms var(--vx-ease), background-color 220ms var(--vx-ease), border-color 220ms var(--vx-ease);
  }
  .vx-icon-button .vx-icon { inline-size: 15px; block-size: 15px; }
  .vx-icon-button:hover { background-color: var(--vx-surface-elev); color: var(--vx-ink); }
  .vx-icon-button[aria-expanded="true"] {
    background-color: var(--vx-pill-bg); color: var(--vx-pill-ink); border-color: var(--vx-pill-bg);
  }
  .vx-card-action {
    inline-size: 30px; block-size: 30px; background-color: var(--vx-surface-elev);
    border-color: transparent; color: var(--vx-muted);
  }
  .vx-card-action:hover { background-color: var(--vx-pill-bg); color: var(--vx-pill-ink); }
  .vx-card-action .vx-icon { inline-size: 13px; block-size: 13px; }
  .vx-notification-dot {
    position: absolute; inset: 8px 9px auto auto; inline-size: 5px; block-size: 5px;
    border-radius: var(--vx-radius-pill); background-color: var(--vx-danger);
    box-shadow: 0 0 0 2px var(--vx-surface);
  }
  .vx-avatar {
    display: block; inline-size: 38px; block-size: 38px; flex: none; overflow: hidden;
    border: 1px solid color-mix(in srgb, var(--vx-ink) 22%, var(--vx-border));
    background-color: var(--vx-surface-elev);
  }

  /* ── Dashboard 3-Layout Grid Architecture ── */
  .vx-dashboard {
    display: grid; gap: var(--grid-gap); overflow-x: clip;
    grid-template-columns: minmax(256px, 0.90fr) minmax(0, 1.72fr) minmax(292px, 1.08fr);
    grid-template-rows: minmax(216px, auto) minmax(108px, auto) minmax(232px, 1fr) 82px 102px;
    grid-template-areas:
      "kpis     hero    movements"
      "pipeline targets movements"
      "pipeline mix     movements"
      "pipeline mix     nrr"
      "payback  mix     nrr";
  }
  .vx-kpis { grid-area: kpis; }
  .vx-targets { grid-area: targets; }
  .vx-hero-mrr { grid-area: hero; }
  .vx-area-payback { grid-area: payback; }
  .vx-pipeline { grid-area: pipeline; }
  .vx-revenue-mix { grid-area: mix; }
  .vx-movements { grid-area: movements; }
  .vx-nrr { grid-area: nrr; }
  .vx-kpis, .vx-targets {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--grid-gap); min-inline-size: 0;
  }
  html[data-layout="classic"] .vx-kpis {
    grid-template-columns: minmax(0, 1fr); grid-template-rows: repeat(2, minmax(0, 1fr));
  }
  html[data-layout="spotlight"] .vx-dashboard {
    grid-template-columns: minmax(272px, 1.12fr) repeat(3, minmax(0, 1fr)) minmax(280px, 1.04fr);
    grid-template-rows: 102px 102px minmax(304px, 1fr) minmax(194px, auto);
    grid-template-areas:
      "hero      kpis      kpis      payback   nrr"
      "hero      targets   targets   targets   nrr"
      "hero      mix       mix       mix       pipeline"
      "movements movements movements movements pipeline";
  }
  html[data-layout="analyst"] .vx-dashboard {
    grid-template-columns: repeat(8, minmax(0, 1fr)) repeat(2, minmax(0, 1.14fr));
    grid-template-rows: 104px 218px minmax(418px, 1fr);
    grid-template-areas:
      "kpis     kpis     kpis     kpis     payback payback targets targets targets   targets"
      "hero     hero     hero     hero     hero    hero    nrr     nrr     movements movements"
      "pipeline pipeline pipeline pipeline mix     mix     mix     mix     movements movements";
  }

  /* ── Card Surface & Entrance Choreography ── */
  @keyframes vx-card-enter {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .vx-card, .vx-dialog {
    min-inline-size: 0; border: 1px solid var(--vx-border);
    border-radius: var(--vx-radius-card); background-color: var(--vx-surface);
    transition: background-color 320ms var(--vx-ease), border-color 320ms var(--vx-ease), color 320ms var(--vx-ease);
  }
  .vx-card {
    position: relative; display: flex; flex-direction: column; padding: 18px 20px;
    animation: vx-card-enter 440ms var(--vx-ease) both;
  }
  .vx-kpis .vx-card:nth-child(1) { animation-delay: 20ms; }
  .vx-kpis .vx-card:nth-child(2) { animation-delay: 55ms; }
  .vx-hero-mrr { animation-delay: 75ms; }
  .vx-targets .vx-card:nth-child(1) { animation-delay: 105ms; }
  .vx-targets .vx-card:nth-child(2) { animation-delay: 130ms; }
  .vx-pipeline { animation-delay: 150ms; }
  .vx-revenue-mix { animation-delay: 175ms; }
  .vx-movements { animation-delay: 195ms; }
  .vx-nrr { animation-delay: 220ms; }
  .vx-area-payback { animation-delay: 240ms; }

  .vx-card-head {
    display: flex; align-items: center; justify-content: space-between;
    flex-wrap: wrap; gap: 8px; min-inline-size: 0;
  }
  .vx-card-head h2, .vx-card-head h3 {
    font-size: 0.84rem; font-weight: 450; letter-spacing: -0.01em; line-height: 1.3;
    color: color-mix(in srgb, var(--vx-ink) 90%, var(--vx-muted));
  }
  .vx-chart-title { font-family: var(--vx-font-sans); font-weight: 500; }
  .vx-card-head h2.vx-chart-title {
    font-size: 0.9rem; font-weight: 460;
    color: color-mix(in srgb, var(--vx-ink) 94%, var(--vx-muted));
  }
  .vx-metric { justify-content: space-between; gap: 6px; padding: 16px 18px; }
  .vx-kpi-val {
    display: flex; align-items: baseline; flex-wrap: wrap; column-gap: 5px;
    font-family: var(--vx-font-display); font-size: 1.82rem;
    font-variant-numeric: tabular-nums; font-weight: 450;
    letter-spacing: -0.035em; line-height: 1.08; color: var(--vx-ink);
  }
  .vx-unit {
    color: var(--vx-muted); font-family: var(--vx-font-sans);
    font-size: 0.76rem; font-weight: 400; letter-spacing: 0;
  }
  .vx-fraction { opacity: 0.68; font-weight: 400; }
  .vx-number-pair { white-space: nowrap; }
  .vx-chip {
    display: inline-flex; align-items: center; gap: 4px; min-block-size: 23px;
    padding: 3px 9px; background-color: var(--vx-surface-elev);
    color: color-mix(in srgb, var(--vx-ink) 88%, var(--vx-muted));
    font-size: 0.68rem; font-weight: 550; line-height: 1.15; white-space: nowrap;
  }
  .vx-chip.vx-neg {
    background-color: color-mix(in srgb, var(--vx-danger) 15%, var(--vx-surface-elev));
    color: #F09AA8;
  }
  html[data-theme="light"] .vx-chip.vx-neg { color: #9E2B42; }
  .vx-chip-arrow { font-size: 0.52rem; }

  /* ── Monthly Target & Avg. Payback ── */
  .vx-area-target { overflow: hidden; isolation: isolate; }
  .vx-target-fill {
    position: absolute; z-index: -1; inset: 0 auto 0 0;
    inline-size: var(--target-progress, 0%); background-color: var(--vx-surface-progress);
    transition: inline-size 520ms var(--vx-ease);
  }
  .vx-targets .vx-kpi-val { font-size: clamp(1.36rem, 1.85vw, 1.72rem); }
  .vx-targets .vx-fraction { font-size: 0.66em; opacity: 0.72; }
  .vx-target-goal {
    color: color-mix(in srgb, var(--vx-ink) 32%, var(--vx-muted));
    font-family: var(--vx-font-sans); font-size: 0.74rem; font-weight: 400; letter-spacing: 0;
  }
  .vx-payback-body { display: flex; align-items: flex-end; justify-content: space-between; gap: 10px; }
  .vx-payback-bars {
    display: flex; align-items: flex-end; gap: 3px; inline-size: min(46%, 118px); block-size: 32px;
  }
  .vx-payback-bars span {
    flex: 1 1 0; min-inline-size: 0; block-size: var(--bar-height, 0%);
    border-radius: var(--vx-radius-pill);
    background-image: linear-gradient(to top, var(--vx-accent-tier4), var(--vx-accent-tier3));
    transition: block-size 420ms var(--vx-ease), background-color 420ms var(--vx-ease);
  }
  .vx-payback-bars span:last-child { background-image: none; background-color: var(--vx-accent-soft); }

  /* ── Hero MRR (silky luminous warm-apricot-to-ivory card) ── */
  .vx-hero-mrr {
    container-type: inline-size; isolation: isolate; overflow: hidden;
    justify-content: space-between; gap: 14px; padding: 20px 22px 18px;
    border-top-color: color-mix(in srgb, var(--vx-hero-to) 48%, var(--vx-border));
    border-right-color: color-mix(in srgb, var(--vx-hero-to) 38%, var(--vx-border));
    border-bottom-color: color-mix(in srgb, var(--vx-hero-from) 36%, var(--vx-border));
    border-left-color: color-mix(in srgb, var(--vx-hero-from) 42%, var(--vx-border));
    background-color: var(--vx-hero-mid);
    background-image:
      radial-gradient(58% 92% at 68% 18%, var(--vx-hero-to) 0%, color-mix(in srgb, var(--vx-hero-to) 54%, transparent) 48%, transparent 80%),
      radial-gradient(66% 98% at 8% 74%, var(--vx-hero-from) 0%, transparent 66%),
      radial-gradient(54% 82% at 96% 96%, color-mix(in srgb, var(--vx-hero-from) 56%, var(--vx-hero-mid)) 0%, transparent 68%),
      linear-gradient(118deg, var(--vx-hero-from) 0%, var(--vx-hero-mid) 48%, var(--vx-hero-to) 86%, var(--vx-hero-mid) 100%);
    color: var(--vx-ink-dark);
  }
  .vx-hero-mrr .vx-card-head { align-items: flex-start; flex-wrap: nowrap; }
  .vx-hero-heading { flex: 1 1 0; min-inline-size: 0; }
  .vx-hero-mrr h2 {
    font-family: var(--vx-font-sans); font-size: 0.94rem; font-weight: 500;
    letter-spacing: -0.015em; color: color-mix(in srgb, var(--vx-ink-dark) 88%, transparent);
  }
  .vx-hero-mrr .vx-card-action {
    flex: none; inline-size: 32px; block-size: 32px;
    background-color: rgb(255 255 255 / 74%); color: var(--vx-ink-dark);
  }
  .vx-hero-mrr .vx-card-action:hover { background-color: #FFFFFF; color: var(--vx-ink-dark); }
  .vx-hero-mrr .vx-chip {
    min-block-size: 25px; padding: 4px 10px;
    background-color: rgb(255 255 255 / 88%); color: var(--vx-ink-dark);
    font-size: 0.7rem; font-weight: 550;
  }
  .vx-arr {
    margin-block-start: 2px; font-size: 0.74rem;
    color: color-mix(in srgb, var(--vx-ink-dark) 74%, transparent);
  }
  .vx-period-insight {
    margin-block-start: 3px; font-size: 0.71rem; line-height: 1.3;
    color: color-mix(in srgb, var(--vx-ink-dark) 82%, transparent);
  }
  .vx-hero-body {
    display: grid; grid-template-columns: minmax(0, 1.24fr) minmax(0, 0.88fr);
    gap: 16px; align-items: end;
  }
  .vx-hero-mrr .vx-kpi-val {
    font-size: clamp(2.25rem, 8.1cqi, 3.45rem); font-weight: 450;
    letter-spacing: -0.04em; line-height: 1; color: var(--vx-ink-dark);
  }
  .vx-hero-mrr .vx-fraction { opacity: 0.62; font-weight: 400; }
  .vx-hero-chips { margin-block-start: 12px; }
  .vx-chip-row { display: flex; flex-wrap: wrap; gap: 6px; }
  .vx-spectrum { min-inline-size: 0; }
  .vx-spectrum-bars {
    display: flex; align-items: flex-end; gap: clamp(2px, 0.24vw, 3.5px);
    min-inline-size: 0; block-size: 62px;
  }
  .vx-spectrum-bars span {
    flex: 1 1 0; min-inline-size: 0; block-size: var(--bar-height, 0%);
    border-radius: var(--vx-radius-pill); background-color: var(--vx-ink-dark); opacity: 0.44;
    transition: block-size 460ms var(--vx-ease), opacity 160ms var(--vx-ease);
  }
  .vx-spectrum-bars span:nth-child(4n),
  .vx-spectrum-bars span:hover { opacity: 0.68; }
  html[data-layout="spotlight"] .vx-hero-mrr { padding: 22px 22px 20px; }
  html[data-layout="spotlight"] .vx-hero-body {
    grid-template-columns: minmax(0, 1fr); gap: 28px; flex: 1; align-content: space-between;
  }
  html[data-layout="spotlight"] .vx-hero-mrr .vx-kpi-val { font-size: clamp(2.15rem, 11.5cqi, 3.1rem); }
  html[data-layout="spotlight"] .vx-spectrum-bars { block-size: clamp(148px, 16vh, 210px); }
  html[data-layout="analyst"] .vx-hero-body { grid-template-columns: minmax(0, 1.16fr) minmax(0, 0.96fr); }
`;
