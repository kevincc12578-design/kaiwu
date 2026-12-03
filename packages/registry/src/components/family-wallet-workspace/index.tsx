import React, { useCallback, useEffect, useId, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { captureChildRects, cancelFlipAnimations, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { RefractiveGlassDock } from '../refractive-glass-dock/index.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { SegmentedArcGauge } from '../segmented-arc-gauge/index.js';
import { FAMILY_ALLOCATION, FAMILY_ASSETS, FAMILY_BALANCE, FAMILY_NARRATIVE, FAMILY_RANGE_ORDER, FAMILY_RANGES,
  FAMILY_RECEIPTS, FAMILY_ROUTES, downloadFamilyCsv, type FamilyRange, type FamilyReceipt, type FamilyRoute } from './family-data.js';
import { FAMILY_LAYOUTS, FAMILY_PALETTES, FAMILY_PALETTE_ORDER, isFamilyLayout, isFamilyPalette,
  type FamilyLayout, type FamilyPalette } from './family-theme.js';
import { FAMILY_STYLES_CSS } from './styles.js';

const useBrowserLayout = typeof document === 'undefined' ? useEffect : useLayoutEffect;

export interface FamilyWalletWorkspaceProps {
  readonly euId?: string;
  readonly theme?: string;
  readonly palette?: string;
  readonly layout?: string;
  readonly reducedMotion?: boolean;
  readonly lowGpu?: boolean;
  readonly semanticContent?: SemanticContentPayload;
}

function narrative(content: SemanticContentPayload | undefined, key: keyof typeof FAMILY_NARRATIVE): string {
  const value = content?.narrativeAtoms['fm.narrative.' + key];
  return typeof value === 'string' && value.trim() ? value : FAMILY_NARRATIVE[key];
}

function useAppearance(props: FamilyWalletWorkspaceProps) {
  const stageRef = useRef<HTMLElement>(null);
  const initial = useRef(props);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);
  const reducedMotion = useReducedMotion(props.reducedMotion);
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(props.theme) ? props.theme : 'light');
  const [palette, setPalette] = useState<FamilyPalette>(isFamilyPalette(props.palette) ? props.palette : 'sky-ceramic');
  const [layout, setLayout] = useState<FamilyLayout>(isFamilyLayout(props.layout) ? props.layout : 'portfolio');

  useInsertionEffect(() => {
    if (typeof document === 'undefined' || document.getElementById('kaiwu-family-styles')) return;
    const style = document.createElement('style');
    style.id = 'kaiwu-family-styles';
    style.textContent = FAMILY_STYLES_CSS;
    document.head.prepend(style);
  }, []);

  const changeLayout = useCallback((next: FamilyLayout) => {
    if (next === layout) return;
    const stage = stageRef.current;
    cancelFlipAnimations(stage);
    firstRects.current = stage && !reducedMotion ? captureChildRects(stage) : null;
    setLayout(next);
  }, [layout, reducedMotion]);

  useBrowserLayout(() => {
    const previous = initial.current;
    if (props.theme !== previous.theme && isThemeMode(props.theme)) setTheme(props.theme);
    if (props.palette !== previous.palette && isFamilyPalette(props.palette)) setPalette(props.palette);
    if (props.layout !== previous.layout && isFamilyLayout(props.layout)) changeLayout(props.layout);
    initial.current = props;
  }, [props, changeLayout]);

  useBrowserLayout(() => {
    applyDocumentThemeState(stageRef.current?.ownerDocument, { theme, palette, layout });
  }, [theme, palette, layout]);

  useBrowserLayout(() => {
    const stage = stageRef.current;
    const before = firstRects.current;
    firstRects.current = null;
    if (reducedMotion) cancelFlipAnimations(stage);
    else if (stage && before) playFlipFromRects(stage, before, { durationMs: 200, easingCssVar: '--fm-ease', reducedMotion });
  }, [layout, reducedMotion]);

  useEffect(() => {
    const stage = stageRef.current;
    return () => cancelFlipAnimations(stage);
  }, []);
  return { stageRef, theme, palette, layout, setTheme, setPalette, changeLayout, reducedMotion };
}

function Glyph({ path }: { path: string }): React.ReactElement {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>;
}

function Rail({ route, select, reducedMotion, lowGpu }: {
  route: FamilyRoute; select: (id: FamilyRoute) => void; reducedMotion: boolean; lowGpu?: boolean;
}): React.ReactElement {
  return <RefractiveGlassDock className="fm-rail" mode="icon-rail" euId="eu_L1_fm_nav"
    navEuId="eu_L2_fm_route_dock" activeRouteId={route} ariaLabel="Wallet actions"
    reducedMotion={reducedMotion} lowGpu={lowGpu} physics={{ radiusPx: 54, maxScale: 1.3 }}
    brandSlot={<span className="fm-brand" aria-label="Family">F</span>}
    footerSlot={<span className="fm-net">L2 · BASE</span>}
    groups={[{ id: 'routes', euId: 'eu_L3_fm_route_group', items: FAMILY_ROUTES.map(({ id, label, railLabel }) => ({
      id, label, euId: 'eu_L4_fm_route_' + id, icon: railLabel,
    })) }]}
    onSelectRoute={(id) => {
      const selected = FAMILY_ROUTES.find((item) => item.id === id);
      if (selected) select(selected.id);
    }} />;
}

function Appearance({ theme, palette, layout, setTheme, setPalette, changeLayout }: ReturnType<typeof useAppearance>): React.ReactElement {
  return <footer className="fm-appearance" aria-label="Appearance">
    <div className="fm-choices" role="group" aria-label="Workspace layout">
      {FAMILY_LAYOUTS.map((id) => <button key={id} type="button" data-layout-choice={id} aria-pressed={id === layout}
        onClick={() => changeLayout(id)}>{id}</button>)}
    </div>
    <div className="fm-swatches" role="group" aria-label="Color palette">
      {FAMILY_PALETTE_ORDER.map((id) => <button type="button" key={id} data-palette-choice={id} aria-pressed={id === palette}
        aria-label={FAMILY_PALETTES[id].label} title={FAMILY_PALETTES[id].label} onClick={() => setPalette(id)}>
        <i style={{ backgroundColor: FAMILY_PALETTES[id].swatch }} /></button>)}
    </div>
    <button id="fm-theme-toggle" type="button" className="fm-icon-button" aria-pressed={theme === 'dark'}
      aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'} title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
      <Glyph path={theme === 'dark' ? 'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0-5v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2' : 'M20 14a8 8 0 0 1-10-10 9 9 0 1 0 10 10Z'} />
    </button>
  </footer>;
}

function useFeedback() {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);
  function openDialog() {
    const element = dialog.current;
    if (!element || element.open) return;
    element.showModal();
    setOpen(true);
    element.querySelector<HTMLElement>('[data-initial-focus]')?.focus();
  }
  function restoreFocus() {
    setOpen(false);
    opener.current?.focus({ preventScroll: true });
  }
  function closeDialog() {
    dialog.current?.close();
    restoreFocus();
  }
  return { dialog, opener, open, openDialog, closeDialog, restoreFocus, toast, notify: (message: string) => setToast({ message }) };
}

function trapTab(event: React.KeyboardEvent<HTMLDialogElement>): void {
  if (event.key !== 'Tab') return;
  const panel = event.currentTarget;
  const items = panel.querySelectorAll<HTMLElement>('button:enabled, input:enabled, select:enabled, [href]');
  const first = items[0];
  const last = items[items.length - 1];
  if (panel.ownerDocument.activeElement === (event.shiftKey ? first : last)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

function PortfolioChart({ range }: { range: FamilyRange }): React.ReactElement {
  const paint = useId();
  const { values, labels, delta } = FAMILY_RANGES[range];
  const low = Math.min(...values) - 2;
  const high = Math.max(...values) + 2;
  const points = values.map((v, i) => ({ x: 16 + i * 508 / (values.length - 1), y: 126 - 110 * (v - low) / (high - low) }));
  const first = points[0]!;
  const last = points.at(-1)!;
  const curve = points.slice(1).reduce((path, point, i) => {
    const prev = points[i]!;
    const middle = (prev.x + point.x) / 2;
    return path + ` C ${middle} ${prev.y}, ${middle} ${point.y}, ${point.x} ${point.y}`;
  }, `M ${first.x} ${first.y}`);
  return <figure className="fm-area" data-eu-id="eu_L4_fm_area_chart" data-range={range} aria-label={`Portfolio performance, ${range}, ${delta}`}>
    <svg viewBox="0 0 540 152" role="img" aria-label={`${range} valuation curve`}>
      <defs><linearGradient id={paint} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="currentColor" stopOpacity=".28" /><stop offset="1" stopColor="currentColor" stopOpacity=".01" />
      </linearGradient></defs>
      {[34, 78].map((y) => <path key={y} d={`M12 ${y}H528`} stroke="var(--fm-line)" strokeDasharray="4 4" />)}
      <path d={`${curve} L ${last.x} 128 H ${first.x} Z`} fill={`url(#${paint})`} />
      <path d={curve} stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" />
      <circle cx={last.x} cy={last.y} r="5" fill="var(--fm-surface)" stroke="currentColor" strokeWidth="2.5" />
      {labels.map((label, i) => <text key={label} x={points[i]!.x} y="146" textAnchor="middle">{label}</text>)}
    </svg>
  </figure>;
}

function Market(): React.ReactElement {
  const gasPoints = [[10, 72], [54, 62], [98, 66], [142, 46], [186, 52], [230, 34], [270, 28]];
  return <section className="fm-market" data-eu-id="eu_L2_fm_market" aria-label="Asset mix and network fees">
    <article className="fm-panel fm-allocation" data-eu-id="eu_L3_fm_allocation">
      <div className="fm-card-head"><h2>Asset Allocation</h2><span className="fm-mono">{FAMILY_ALLOCATION.length} Tokens</span></div>
      <div className="fm-allocation-body">
        <SegmentedArcGauge embedded segments={FAMILY_ALLOCATION} pathLength={100} gap={2}
          totalLabel="Tokens" centerValue={String(FAMILY_ALLOCATION.length)}
          figureClassName="fm-gauge" readoutClassName="fm-gauge-readout" keyListClassName="fm-legend" dotClassName="fm-dot" />
      </div>
    </article>
    <article className="fm-panel fm-gas" data-eu-id="eu_L3_fm_gas">
      <div className="fm-card-head"><h2>Live Base Gas (Gwei)</h2><span className="fm-badge">0.08 Gwei</span></div>
      <svg viewBox="0 0 280 96" role="img" aria-label="Base gas fee over the past thirty minutes">
        <polyline points={gasPoints.map(([x, y]) => `${x},${y}`).join(' ')} stroke="currentColor"
          strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        {gasPoints.map(([x, y], i) => <circle key={x} cx={x} cy={y} r={i === gasPoints.length - 1 ? 4 : 2.5} fill="currentColor" />)}
        <text x="10" y="90">-30m</text><text x="142" y="90" textAnchor="middle">-15m</text>
        <text x="270" y="90" textAnchor="end">Live 0.08</text>
      </svg>
      <p className="fm-savings"><span>Savings vs L1</span><strong>99.4% Lower Fee</strong></p>
    </article>
  </section>;
}

type ReceiptDraft = Pick<FamilyReceipt, 'action' | 'title' | 'amount'>;

function MorphTray({ route, select, add, reducedMotion }: {
  route: FamilyRoute; select: (id: FamilyRoute) => void; add: (draft: ReceiptDraft) => void; reducedMotion: boolean;
}): React.ReactElement {
  const [recipient, setRecipient] = useState('alice.eth');
  const [sendAmount, setSendAmount] = useState('0.45');
  const [swapAmount, setSwapAmount] = useState('2500');
  const [fee, setFee] = useState('0.24');
  const [stake, setStake] = useState('5000');
  const sheet = useRef<HTMLDivElement>(null);
  const lastHeight = useRef<number | undefined>(undefined);
  const previousRoute = useRef(route);

  useBrowserLayout(() => {
    const node = sheet.current;
    if (!node) return;
    const height = node.getBoundingClientRect().height;
    const before = lastHeight.current;
    const changed = previousRoute.current !== route;
    lastHeight.current = height;
    previousRoute.current = route;
    if (!changed || !before || reducedMotion || typeof node.animate !== 'function') return;
    const animation = node.animate([
      { height: before + 'px', opacity: 0.75, transform: 'translateY(3px)' },
      { height: height + 'px', opacity: 1, transform: 'none' },
    ], { duration: 200, easing: 'ease-out' });
    return () => animation.cancel();
  }, [route, reducedMotion]);

  const received = (Number(swapAmount) / 3120).toLocaleString('en-US', { maximumFractionDigits: 5 });
  const titles: Record<FamilyRoute, string> = {
    send: 'Instant transfer · Zero slippage', swap: 'Fluid swap route · Base pool',
    speed: 'Speed up transaction', yield: 'USDC native yield · 4.85% APY',
  };
  const actions: Record<FamilyRoute, string> = { send: 'Slide to Send', swap: 'Confirm swap', speed: 'Set priority fee', yield: 'Activate yield' };
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const drafts: Record<FamilyRoute, ReceiptDraft> = {
      send: { action: 'send', title: recipient.trim(), amount: '−' + sendAmount + ' ETH' },
      swap: { action: 'swap', title: swapAmount + ' USDC → ETH', amount: '+' + received + ' ETH' },
      speed: { action: 'speed', title: 'Priority · 0x8f2…c1', amount: fee + ' Gwei' },
      yield: { action: 'yield', title: 'USDC native yield', amount: stake + ' USDC' },
    };
    add(drafts[route]);
  }
  return <article className="fm-panel fm-tray" data-eu-id="eu_L3_fm_morph_tray" data-action={route}>
    <div className="fm-card-head"><h2>Contextual Morphing Tray</h2><span className="fm-badge">{route.toUpperCase()}</span></div>
    <div className="fm-tray-tabs" role="group" aria-label="Transaction type">
      {FAMILY_ROUTES.map(({ id, label }) => <button type="button" key={id} data-tray={id} aria-pressed={id === route}
        onClick={() => select(id)}>{label}</button>)}</div>
    <div className="fm-sheet" ref={sheet}><form className="fm-form" onSubmit={submit}>
      <p className="fm-mono fm-eyebrow">{titles[route]}</p>
      {route === 'send' && <>
        <label className="fm-field"><input name="recipient" aria-label="Recipient" required pattern={'.*\\S.*'} maxLength={100} value={recipient}
          onChange={(event) => setRecipient(event.target.value)} /></label>
        <label className="fm-field fm-amount"><input name="amount" aria-label="Amount in ETH" type="number" min="0.000001" step="any" required value={sendAmount}
          onChange={(event) => setSendAmount(event.target.value)} />
          <span>ETH ({(Number(sendAmount) * 3120).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })})</span>
        </label></>}
      {route === 'swap' && <>
        <label>Pay · USDC<input name="amount" type="number" min="0.000001" step="any" required value={swapAmount}
          onChange={(event) => setSwapAmount(event.target.value)} /></label>
        <div className="fm-quote"><span>Receive · ETH</span><strong>{received}</strong></div>
        <p className="fm-meta">1 ETH = 3,120 USDC</p></>}
      {route === 'speed' && <><div className="fm-quote"><span>Pending transfer</span><strong>0x8f2…c1</strong></div>
        <label>Priority fee · Gwei<select value={fee} onChange={(event) => setFee(event.target.value)}>
          <option value="0.16">Fast · 0.16</option><option value="0.24">Instant · 0.24</option></select></label></>}
      {route === 'yield' && <><div className="fm-quote"><span>USDC native yield</span><strong>4.85% APY</strong></div>
        <label>Deposit · USDC<input name="amount" type="number" min="0.000001" step="any" required value={stake}
          onChange={(event) => setStake(event.target.value)} /></label></>}
      <button className="fm-primary fm-submit" type="submit">{actions[route]}</button>
    </form></div>
    <ul className="fm-holdings" aria-label="Holdings">{FAMILY_ASSETS.map(({ ticker, name, detail, amount }) =>
      <li key={ticker}><span><strong>{name}</strong> · {detail}</span><strong>{amount}</strong></li>)}</ul>
  </article>;
}

export function FamilyWalletWorkspace(props: FamilyWalletWorkspaceProps = {}): React.ReactElement {
  const view = useAppearance(props);
  const feedback = useFeedback();
  const [route, selectRoute] = useState<FamilyRoute>('send');
  const [range, setRange] = useState<FamilyRange>('1M');
  const [filter, setFilter] = useState<FamilyRoute | 'all'>('all');
  const [receipts, setReceipts] = useState<readonly FamilyReceipt[]>(FAMILY_RECEIPTS);
  const visible = receipts.filter((row) => filter === 'all' || row.action === filter);
  const [guardian, setGuardian] = useState<'icloud' | 'key'>('icloud');
  function navigateFromRail(action: FamilyRoute) {
    selectRoute(action);
    const tray = view.stageRef.current?.querySelector<HTMLElement>('.fm-tray');
    const viewport = tray?.ownerDocument.defaultView;
    if (tray && viewport && (tray.getBoundingClientRect().top < 0 || tray.getBoundingClientRect().top > viewport.innerHeight / 2)) {
      tray.scrollIntoView({ block: 'start', behavior: view.reducedMotion ? 'instant' : 'smooth' });
    }
  }
  function add(draft: ReceiptDraft) {
    const time = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    setReceipts((previous) => [{ ...draft, id: 'tx-' + (previous.length + 1), time }, ...previous]);
    setFilter('all');
    feedback.notify('Receipt added for ' + draft.title + '.');
  }
  function exportReceipts() {
    const doc = view.stageRef.current?.ownerDocument;
    if (!doc) return;
    downloadFamilyCsv(doc, 'family-receipts.csv', [['id','category','entity','amount','time'],
      ...visible.map((row) => [row.id, row.action, row.title, row.amount, row.time])]);
    feedback.notify(`Exported ${visible.length} receipts.`);
  }

  return <div className="fm-workspace" data-eu-id={props.euId ?? 'eu_L0_fm_workspace'}
    data-theme={view.theme} data-palette={view.palette} data-layout={view.layout}
    data-reduced-motion={view.reducedMotion} data-low-gpu={props.lowGpu ?? false}>
    <a className="fm-skip" href="#fm-stage">Skip to portfolio</a>
    <Rail route={route} select={navigateFromRail} reducedMotion={view.reducedMotion} lowGpu={props.lowGpu} />
    <main ref={view.stageRef} id="fm-stage" tabIndex={-1} className="fm-stage" data-eu-id="eu_L1_fm_stage"
      data-route={route} data-layout={view.layout} aria-labelledby="fm-account-title">
      <header className="fm-topbar" data-eu-id="eu_L2_fm_topbar">
        <div className="fm-account"><span className="fm-avatar" aria-hidden="true" />
          <div className="fm-heading"><h1 id="fm-account-title">{narrative(props.semanticContent, 'account_handle')}</h1>
            <p className="fm-mono">0x71C...9A2B · Self-Custody</p></div></div>
        <div className="fm-choices fm-periods" data-eu-id="eu_L3_fm_range_switch" role="group" aria-label="Portfolio timeframe">
          {FAMILY_RANGE_ORDER.map((key) => <button type="button" key={key} data-range-choice={key} aria-pressed={range === key}
            onClick={() => setRange(key)}>{key}</button>)}</div>
        <button ref={feedback.opener} type="button" id="fm-vault-trigger" data-eu-id="eu_L3_fm_dialog_trigger"
          className="fm-soft" aria-haspopup="dialog" aria-controls="fm-dialog" aria-expanded={feedback.open}
          onClick={feedback.openDialog}>Recovery Vault</button>
      </header>
      <section className="fm-portfolio" data-eu-id="eu_L2_fm_portfolio">
        <article className="fm-panel fm-balance" data-eu-id="eu_L3_fm_balance_card">
          <div className="fm-balance-head"><div><h2 className="fm-mono fm-eyebrow">{narrative(props.semanticContent, 'portfolio_caption')}</h2>
            <div className="fm-reel"><ExactGlyphReel euId="eu_L4_fm_balance_reel" label="Portfolio balance in USD" value={FAMILY_BALANCE}
              fontSizePx={40} compact showControls={false} tabularMono={false} reducedMotion={view.reducedMotion} lowGpu={props.lowGpu} /></div></div>
            <span className="fm-gain">{FAMILY_RANGES[range].delta} ({range})</span></div>
          <PortfolioChart range={range} />
        </article>
      </section>
      <Market />
      <section className="fm-actions" data-eu-id="eu_L2_fm_actions">
        <MorphTray route={route} select={selectRoute} add={add} reducedMotion={view.reducedMotion} /></section>
      <section className="fm-panel fm-receipts" data-eu-id="eu_L2_fm_receipts" data-filtered={filter}>
        <div className="fm-card-head">
          <div className="fm-filters"><h2>Activity &amp; On-Chain Receipts</h2>
            <div className="fm-choices" role="group" aria-label="Receipt filter">
              {[{ id: 'all' as const, label: 'All' }, ...FAMILY_ROUTES].map(({ id, label }) => <button type="button" key={id}
                data-filter={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}</div></div>
          <button type="button" className="fm-soft" onClick={exportReceipts}>Export Receipts .CSV</button>
        </div>
        <ul className="fm-receipt-list">{visible.map(({ id, action, title, amount, time }) => <li key={id} data-receipt={id}>
          <div><span className={'fm-action-tag fm-tag-' + action}>{FAMILY_ROUTES.find((item) => item.id === action)?.label}</span><small>{time}</small></div>
          <strong>{title}</strong><span>{amount}</span></li>)}
          {visible.length === 0 && <li className="fm-empty">No receipts for this action.</li>}</ul>
      </section>
    </main>
    <Appearance {...view} />
    <dialog ref={feedback.dialog} id="fm-dialog" className="fm-dialog" data-eu-id="eu_L1_fm_dialog"
      aria-modal="true" aria-labelledby="fm-dialog-title" onKeyDown={trapTab}
      onCancel={(event) => { event.preventDefault(); feedback.closeDialog(); }}
      onClose={(event) => { if (!event.currentTarget.open) feedback.restoreFocus(); }}>
      <div className="fm-card-head"><h2 id="fm-dialog-title">Family Recovery Vault</h2>
        <button type="button" id="fm-dialog-close" aria-label="Close dialog" onClick={feedback.closeDialog}>Close</button></div>
      <p>Two verified guardians can recover this wallet.</p>
      <div className="fm-choices" role="group" aria-label="Guardian record">
        <button type="button" data-initial-focus aria-pressed={guardian === 'icloud'} onClick={() => setGuardian('icloud')}>iCloud Keychain</button>
        <button type="button" aria-pressed={guardian === 'key'} onClick={() => setGuardian('key')}>Hardware key</button></div>
      <div className="fm-quote"><span>{guardian === 'icloud' ? 'Guardian 01 · Passkey' : 'Guardian 02 · YubiKey'}</span>
        <strong>Verified</strong></div><p className="fm-meta">Recovery threshold · 2 of 3</p>
    </dialog>
    <div className="fm-toast" data-eu-id="eu_L1_fm_toast" data-state={feedback.toast ? 'open' : 'closed'}
      role="status" aria-live="polite">{feedback.toast?.message}</div>
  </div>;
}

export default FamilyWalletWorkspace;
