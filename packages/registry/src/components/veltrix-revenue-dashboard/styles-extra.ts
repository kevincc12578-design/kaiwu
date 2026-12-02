export const VELTRIX_EXTRA_LAYOUT_CSS = `
  /* ── Recent Movements Feed ── */
  .vx-movements { gap: 12px; padding: 18px 20px 16px; }
  .vx-feed-controls { justify-content: space-between; }
  .vx-live {
    display: inline-flex; align-items: center; gap: 6px;
    color: var(--vx-muted); font-size: 0.72rem;
  }
  .vx-live-dot {
    background-color: var(--vx-accent);
    animation: vx-live-pulse 2.4s var(--vx-ease) infinite;
  }
  @keyframes vx-live-pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.45; }
  }
  .vx-feed-list {
    flex: 1; display: flex; flex-direction: column;
    justify-content: flex-start; min-inline-size: 0;
  }
  .vx-movement {
    display: grid; grid-template-columns: 36px minmax(0, 1fr) max-content;
    align-items: center; gap: 11px; min-inline-size: 0; padding-block: 12px;
    border-bottom: 1px solid color-mix(in srgb, var(--vx-border) 58%, transparent);
  }
  .vx-movement:last-child { border-bottom-color: transparent; }
  .vx-account-icon {
    display: grid; place-items: center; inline-size: 36px; block-size: 36px;
    border-radius: 10px; background-color: var(--vx-surface-elev);
    color: color-mix(in srgb, var(--vx-ink) 88%, var(--vx-muted));
    font-size: 0.72rem; font-weight: 600; letter-spacing: -0.01em;
  }
  .vx-movement:first-child .vx-account-icon {
    background-color: var(--vx-accent-soft); color: var(--vx-ink-dark);
  }
  .vx-movement-name {
    display: block; font-size: 0.81rem; font-weight: 550;
    color: var(--vx-ink); overflow-wrap: anywhere;
  }
  .vx-movement-detail { margin-block-start: 1px; font-size: 0.7rem; overflow-wrap: anywhere; }
  .vx-movement-detail time { white-space: nowrap; }
  .vx-movement-amount {
    font-size: 0.74rem; font-weight: 550; white-space: nowrap; color: var(--vx-ink);
  }
  .vx-movement-amount.vx-neg { color: var(--vx-danger); }
  .vx-feed-empty {
    display: grid; flex: 1; min-block-size: 94px; place-items: center;
    color: var(--vx-muted); font-size: 0.78rem; text-align: center;
  }
  .vx-feed-footer {
    display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap;
    gap: 6px 10px; margin-block-start: auto; padding-block-start: 12px;
    border-top: 1px solid color-mix(in srgb, var(--vx-border) 68%, transparent);
    font-size: 0.76rem;
  }

  @media (min-width: 1121px) {
    html[data-layout="spotlight"] .vx-movements { padding: 14px 18px; gap: 9px; }
    html[data-layout="spotlight"] .vx-feed-list {
      display: grid; grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 9px; align-items: stretch;
    }
    html[data-layout="spotlight"] .vx-movement {
      grid-template-columns: 28px minmax(0, 1fr); grid-template-rows: auto auto;
      align-items: start; gap: 5px 8px; padding: 8px 10px; border-bottom: 0;
      border-radius: 11px; background-color: color-mix(in srgb, var(--vx-surface-elev) 44%, transparent);
    }
    html[data-layout="spotlight"] .vx-account-icon {
      inline-size: 28px; block-size: 28px; border-radius: 7px; font-size: 0.64rem;
    }
    html[data-layout="spotlight"] .vx-movement-name { font-size: 0.75rem; }
    html[data-layout="spotlight"] .vx-movement-detail {
      font-size: 0.65rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    html[data-layout="spotlight"] .vx-movement-amount {
      grid-column: 1 / -1; justify-self: end; font-size: 0.72rem;
    }
    html[data-layout="spotlight"] .vx-feed-footer { padding-block-start: 8px; font-size: 0.73rem; }
  }

  /* ── Customize Floating Panel ── */
  .vx-scrim { position: fixed; z-index: 6; inset: 0; background-color: rgb(0 0 0 / 26%); }
  .vx-dialog {
    position: fixed; z-index: 7;
    inset: var(--dialog-top, 64px) var(--dialog-right, 20px) auto auto;
    inline-size: min(312px, calc(100% - 24px));
    max-block-size: calc(100dvh - var(--dialog-top, 64px) - 16px);
    overflow: auto; padding: 18px 18px 16px;
    border-color: color-mix(in srgb, var(--vx-ink) 12%, var(--vx-border));
    background-color: color-mix(in srgb, var(--vx-surface) 93%, transparent);
    backdrop-filter: blur(22px);
    box-shadow: 0 24px 64px rgb(0 0 0 / 56%);
    animation: vx-pop-in 210ms var(--vx-ease) both;
  }
  .vx-workspace[data-low-gpu="true"] .vx-dialog,
  .vx-workspace[data-low-gpu="true"] .vx-nrr .vx-chip {
    backdrop-filter: none;
    background-color: var(--vx-surface);
  }
  @keyframes vx-pop-in {
    from { opacity: 0; transform: translateY(-6px) scale(0.985); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  .vx-dialog-header { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .vx-dialog-header h2 {
    font-family: var(--vx-font-sans); font-size: 0.96rem; font-weight: 550; letter-spacing: -0.015em;
  }
  .vx-dialog-actions { gap: 6px; }
  .vx-dialog-reset {
    inline-size: auto; block-size: 28px; padding-inline: 11px;
    background-color: var(--vx-surface-elev); border-color: transparent;
    color: color-mix(in srgb, var(--vx-ink) 28%, var(--vx-muted));
    font-size: 0.72rem; font-weight: 500;
  }
  .vx-dialog-reset:hover { background-color: var(--vx-pill-bg); color: var(--vx-pill-ink); }
  .vx-dialog-close {
    inline-size: 24px; block-size: 24px; background-color: transparent;
    border-color: transparent; color: var(--vx-muted); opacity: 0.78;
  }
  .vx-dialog-close:hover { background-color: var(--vx-surface-elev); color: var(--vx-ink); opacity: 1; }
  .vx-dialog-section { margin-block-start: 18px; }
  .vx-dialog-section h3 {
    margin-block-end: 10px; color: var(--vx-muted); font-size: 0.72rem; font-weight: 500;
  }
  .vx-swatches { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
  .vx-swatches button {
    display: grid; justify-items: center; gap: 7px; min-inline-size: 0;
    padding-block: 4px; border-radius: 10px; color: var(--vx-muted);
    font-size: 0.67rem; font-weight: 450;
    transition: color 200ms var(--vx-ease);
  }
  .vx-swatches button:hover,
  .vx-swatches button[aria-pressed="true"] { color: var(--vx-ink); }
  .vx-swatch {
    inline-size: 34px; block-size: 34px; border-radius: var(--vx-radius-pill);
    background-image: linear-gradient(135deg, var(--swatch-light) 12%, var(--swatch-color) 88%);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 32%);
    transition: transform 220ms var(--vx-ease), box-shadow 220ms var(--vx-ease);
  }
  .vx-swatches button:hover .vx-swatch { transform: scale(1.06); }
  .vx-swatches button[aria-pressed="true"] .vx-swatch {
    box-shadow:
      inset 0 0 0 1px rgb(255 255 255 / 45%),
      0 0 0 2.5px var(--vx-surface),
      0 0 0 4px var(--vx-ink);
  }
  .vx-layouts { display: grid; grid-template-columns: minmax(0, 1fr); gap: 7px; }
  .vx-layout-option {
    display: grid; grid-template-columns: 48px minmax(0, 1fr); align-items: center;
    gap: 12px; min-inline-size: 0; padding: 9px 11px;
    border: 1px solid transparent; border-radius: 13px;
    background-color: color-mix(in srgb, var(--vx-surface-elev) 36%, transparent);
    text-align: left;
    transition: background-color 200ms var(--vx-ease), border-color 200ms var(--vx-ease);
  }
  .vx-layout-option:hover {
    background-color: color-mix(in srgb, var(--vx-surface-elev) 76%, transparent);
  }
  .vx-layout-option[aria-pressed="true"] {
    background-color: color-mix(in srgb, var(--vx-surface-elev) 82%, transparent);
    border-color: color-mix(in srgb, var(--vx-ink) 80%, transparent);
  }
  .vx-layout-option svg {
    display: block; inline-size: 48px; block-size: 32px; border-radius: 5px; flex: none;
  }
  .vx-layout-meta { display: grid; gap: 2px; min-inline-size: 0; }
  .vx-layout-meta strong { font-size: 0.79rem; font-weight: 550; color: var(--vx-ink); }
  .vx-layout-meta small { color: var(--vx-muted); font-size: 0.67rem; line-height: 1.3; }
  .vx-preview-base { fill: var(--vx-bg); }
  .vx-preview-card { fill: var(--vx-surface-progress); }
  .vx-preview-hero { fill: var(--vx-accent-soft); }
  .vx-preview-nrr { fill: var(--vx-accent-tier2); }

  /* ── Toast Feedback ── */
  .vx-toast {
    position: fixed; z-index: 8; inset: auto 0 18px;
    max-inline-size: calc(100% - 24px); inline-size: max-content;
    margin-inline: auto; padding: 8px 15px;
    background-color: var(--vx-pill-bg); color: var(--vx-pill-ink);
    box-shadow: 0 10px 28px rgb(0 0 0 / 36%);
    font-size: 0.75rem; font-weight: 550; text-align: center;
    opacity: 0; transform: translateY(6px); pointer-events: none;
    transition: transform 200ms var(--vx-ease), opacity 200ms var(--vx-ease);
  }
  .vx-toast[data-visible="true"] { opacity: 1; transform: translateY(0); }

  /* ── Tablet Responsive (<= 1120px) ── */
  @media (max-width: 1120px) {
    .vx-topbar { grid-template-columns: max-content minmax(0, 1fr); row-gap: 10px; }
    .vx-nav { grid-column: 1 / -1; order: 3; justify-self: center; }
    .vx-controls { order: 2; }
    .vx-dashboard,
    html[data-layout="spotlight"] .vx-dashboard,
    html[data-layout="analyst"] .vx-dashboard {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-template-rows: none; grid-auto-rows: auto;
    }
    .vx-dashboard {
      grid-template-areas:
        "hero hero" "kpis nrr" "targets payback" "pipeline mix" "movements movements";
    }
    html[data-layout="spotlight"] .vx-dashboard {
      grid-template-areas:
        "hero kpis" "hero nrr" "targets payback" "mix mix" "pipeline movements";
    }
    html[data-layout="analyst"] .vx-dashboard {
      grid-template-areas:
        "kpis kpis" "payback targets" "hero nrr" "pipeline mix" "movements movements";
    }
    html[data-layout="classic"] .vx-kpis {
      grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: auto;
    }
    .vx-metric { min-block-size: 98px; padding: 14px; }
    .vx-metric .vx-card-head { gap: 4px; }
    .vx-metric .vx-card-head h2 { font-size: 0.78rem; }
    .vx-metric .vx-chip { padding: 2px 7px; font-size: 0.64rem; }
    .vx-hero-mrr { min-block-size: 210px; }
    html[data-layout="spotlight"] .vx-hero-mrr { min-block-size: 280px; }
    html[data-layout="spotlight"] .vx-spectrum-bars { block-size: 96px; }
    html[data-layout="analyst"] .vx-hero-body { grid-template-columns: minmax(0, 1fr); gap: 14px; }
    html[data-layout="analyst"] .vx-pipeline-body { grid-template-columns: minmax(0, 1fr); }
    .vx-nrr { min-block-size: 168px; }
    .vx-pipeline, .vx-revenue-mix { min-block-size: 344px; }
    .vx-movements { min-block-size: 320px; }
  }

  /* ── Mobile Responsive (<= 640px) ── */
  @media (max-width: 640px) {
    .vx-workspace { padding: 12px 12px 20px; }
    .vx-topbar { grid-template-columns: minmax(0, 1fr); gap: 10px; }
    .vx-brand { justify-self: start; }
    .vx-controls {
      justify-self: stretch; flex-wrap: wrap; justify-content: space-between; gap: 8px;
    }
    .vx-nav { inline-size: 100%; justify-content: space-between; overflow-x: auto; }
    .vx-search,
    .vx-search:focus-within,
    .vx-search[data-state="filtered"] {
      order: 10; flex: 1 0 100%; inline-size: 100%;
      justify-content: flex-start; background-color: var(--vx-surface);
    }
    .vx-search input,
    .vx-search:focus-within input,
    .vx-search[data-state="filtered"] input {
      padding-inline: 34px 12px; color: var(--vx-ink); caret-color: var(--vx-ink); cursor: text;
    }
    .vx-dashboard,
    html[data-layout="spotlight"] .vx-dashboard,
    html[data-layout="analyst"] .vx-dashboard { grid-template-columns: minmax(0, 1fr); }
    .vx-dashboard {
      grid-template-areas: "hero" "kpis" "targets" "pipeline" "mix" "payback" "movements" "nrr";
    }
    html[data-layout="spotlight"] .vx-dashboard {
      grid-template-areas: "hero" "nrr" "kpis" "targets" "payback" "mix" "pipeline" "movements";
    }
    html[data-layout="analyst"] .vx-dashboard {
      grid-template-areas: "kpis" "payback" "targets" "hero" "nrr" "pipeline" "mix" "movements";
    }
    .vx-hero-body { grid-template-columns: minmax(0, 1fr); gap: 14px; }
    .vx-hero-mrr .vx-kpi-val { font-size: clamp(2.1rem, 11cqi, 2.95rem); }
    .vx-hero-mrr { min-block-size: 220px; }
    html[data-layout="spotlight"] .vx-hero-mrr { min-block-size: 270px; }
    .vx-dialog { inset-inline: 12px; inline-size: auto; }
    .vx-revenue-figure { grid-template-rows: minmax(180px, 1fr) auto; }
  }
`;
