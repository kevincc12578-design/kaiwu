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
    else if (stage && before) playFlipFromRects(stage, before, { durationMs: 460, easingCssVar: '--fm-ease', reducedMotion });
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
    brandSlot={<span className="fm-brand" aria-label="Family"><Glyph path="M3 8c0-4 4-6 8-2l1 1 1-1c4-4 8-2 8 2 0 4-5 8-9 12-4-4-9-8-9-12Z" /></span>}
    groups={[{ id: 'routes', euId: 'eu_L3_fm_route_group', items: FAMILY_ROUTES.map(({ id, label, path }) => ({
      id, label, euId: 'eu_L4_fm_route_' + id, icon: <Glyph path={path} />,
    })) }]}
    onSelectRoute={(id) => {
      const selected = FAMILY_ROUTES.find((item) => item.id === id);
      if (selected) select(selected.id);
    }} />;
}

function Appearance({ theme, palette, layout, setTheme, setPalette, changeLayout }: ReturnType<typeof useAppearance>): React.ReactElement {
  return <div className="fm-appearance">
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
  </div>;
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
  const points = values.map((v, i) => ({ x: 16 + i * 488 / (values.length - 1), y: 111 - 88 * (v - low) / (high - low) }));
  const first = points[0]!;
  const last = points.at(-1)!;
  const curve = points.slice(1).reduce((path, point, i) => {
    const prev = points[i]!;
    const middle = (prev.x + point.x) / 2;
    return path + ` C ${middle} ${prev.y}, ${middle} ${point.y}, ${point.x} ${point.y}`;
  }, `M ${first.x} ${first.y}`);
  return <figure className="fm-area" data-eu-id="eu_L4_fm_area_chart" data-range={range} aria-label={`Portfolio performance, ${range}, ${delta}`}>
    <svg viewBox="0 0 520 130" preserveAspectRatio="none" role="img" aria-label={`${range} valuation curve`}>
      <defs><linearGradient id={paint} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="var(--fm-accent)" stopOpacity=".30" /><stop offset="1" stopColor="var(--fm-accent)" stopOpacity=".03" />
      </linearGradient></defs>
      {[28,68,108].map((y) => <path key={y} d={`M16 ${y}H504`} stroke="var(--fm-line)" strokeDasharray="3 5" />)}
      <path d={`${curve} L ${last.x} 119 H ${first.x} Z`} fill={`url(#${paint})`} />
      <path d={curve} stroke="var(--fm-accent)" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <circle cx={last.x} cy={last.y} r="5" fill="var(--fm-accent)" stroke="var(--fm-surface)" strokeWidth="2" />
    </svg>
    <figcaption>{labels.map((label) => <span key={label}>{label}</span>)}</figcaption>
  </figure>;
}

function Market(): React.ReactElement {
  return <section className="fm-market" data-eu-id="eu_L2_fm_market" aria-label="Asset mix and network fees">
    <article className="fm-panel fm-allocation" data-eu-id="eu_L3_fm_allocation">
      <h2>Asset allocation</h2>
      <SegmentedArcGauge embedded segments={FAMILY_ALLOCATION} totalLabel="Tokens" centerValue="3"
        figureClassName="fm-gauge" readoutClassName="fm-gauge-center" valueClassName="fm-gauge-total"
        mutedClassName="fm-meta" keyListClassName="fm-gauge-key" dotClassName="fm-dot" numClassName="fm-weight" />
    </article>
    <article className="fm-panel fm-gas" data-eu-id="eu_L3_fm_gas"><h2>Base gas</h2>
      <div className="fm-gas-rate"><strong>0.08</strong> Gwei</div>
      <svg viewBox="0 0 270 64" preserveAspectRatio="none" role="img" aria-label="Base gas fee over the past thirty minutes">
        <path d="M3 50H267M3 14H267" stroke="var(--fm-line)" strokeDasharray="3 5" />
        <polyline points="3,51 40,44 66,48 106,31 136,36 167,23 191,28 225,15 266,10"
          stroke="var(--fm-positive)" strokeWidth="3" fill="none" strokeLinejoin="round" />
        <circle cx="266" cy="10" r="3.5" fill="var(--fm-positive)" /></svg>
      <div className="fm-axis"><span>−30 min</span><span>Now</span></div>
      <p className="fm-savings">99.4% lower fee than L1</p>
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
    ], { duration: 260, easing: 'ease-out' });
    return () => animation.cancel();
  }, [route, reducedMotion]);

  const received = (Number(swapAmount) / 3120).toLocaleString('en-US', { maximumFractionDigits: 5 });
  const titles: Record<FamilyRoute, string> = { send: 'Send Ethereum', swap: 'Swap tokens', speed: 'Speed up transaction', yield: 'Earn on USDC' };
  const actions: Record<FamilyRoute, string> = { send: 'Send transfer', swap: 'Confirm swap', speed: 'Set priority fee', yield: 'Activate yield' };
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
    <div className="fm-card-head"><div><p className="fm-eyebrow">Wallet actions</p><h2>{titles[route]}</h2></div>
      <span className="fm-network"><i />Base</span></div>
    <div className="fm-choices" role="group" aria-label="Transaction type">
      {FAMILY_ROUTES.map(({ id, label }) => <button type="button" key={id} data-tray={id} aria-pressed={id === route}
        onClick={() => select(id)}>{label}</button>)}</div>
    <div className="fm-sheet" ref={sheet}><form className="fm-form" onSubmit={submit}>
      {route === 'send' && <>
        <label>Recipient<input name="recipient" required pattern={'.*\\S.*'} maxLength={100} value={recipient}
          onChange={(event) => setRecipient(event.target.value)} /></label>
        <label>Amount · ETH<input name="amount" type="number" min="0.000001" step="any" required value={sendAmount}
          onChange={(event) => setSendAmount(event.target.value)} /></label></>}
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
      <button className="fm-primary fm-submit" type="submit">{actions[route]} <span aria-hidden="true">↗</span></button>
    </form></div>
    <h3>Holdings</h3><ul className="fm-holdings">{FAMILY_ASSETS.map(({ ticker, name, amount }) =>
      <li key={ticker}><span className={'fm-token fm-token-' + ticker.toLowerCase()} aria-hidden="true">{ticker[0]}</span>
        <span>{name}</span><strong>{amount}</strong></li>)}</ul>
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
        <div className="fm-heading"><h1 id="fm-account-title">{narrative(props.semanticContent, 'account_handle')}</h1>
          <p>0x71C…9A2B · Self-custody</p></div>
        <div className="fm-choices fm-periods" data-eu-id="eu_L3_fm_range_switch" role="group" aria-label="Portfolio timeframe">
          {FAMILY_RANGE_ORDER.map((key) => <button type="button" key={key} data-range-choice={key} aria-pressed={range === key}
            onClick={() => setRange(key)}>{key}</button>)}</div>
        <Appearance {...view} />
        <button ref={feedback.opener} type="button" id="fm-vault-trigger" data-eu-id="eu_L3_fm_dialog_trigger"
          className="fm-primary" aria-haspopup="dialog" aria-controls="fm-dialog" aria-expanded={feedback.open}
          onClick={feedback.openDialog}>Recovery vault</button>
      </header>
      <section className="fm-portfolio" data-eu-id="eu_L2_fm_portfolio">
        <article className="fm-panel fm-balance" data-eu-id="eu_L3_fm_balance_card">
          <div className="fm-card-head"><h2>{narrative(props.semanticContent, 'portfolio_caption')}</h2>
            <span className="fm-gain">{FAMILY_RANGES[range].delta} · {range}</span></div>
          <div className="fm-reel"><ExactGlyphReel euId="eu_L4_fm_balance_reel" label="Portfolio balance in USD" value={FAMILY_BALANCE}
            fontSizePx={36} compact showControls={false} tabularMono={false} reducedMotion={view.reducedMotion} lowGpu={props.lowGpu} /></div>
          <PortfolioChart range={range} />
        </article>
      </section>
      <Market />
      <section className="fm-actions" data-eu-id="eu_L2_fm_actions">
        <MorphTray route={route} select={selectRoute} add={add} reducedMotion={view.reducedMotion} /></section>
      <section className="fm-panel fm-receipts" data-eu-id="eu_L2_fm_receipts" data-filtered={filter}>
        <div className="fm-card-head"><div><p className="fm-eyebrow">Account activity</p><h2>On-chain receipts</h2></div>
          <button type="button" onClick={exportReceipts}>Export receipts CSV</button></div>
        <div className="fm-choices" role="group" aria-label="Receipt filter">
          {[{ id: 'all' as const, label: 'All' }, ...FAMILY_ROUTES].map(({ id, label }) => <button type="button" key={id}
            data-filter={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}</div>
        <ul className="fm-receipt-list">{visible.map(({ id, action, title, amount, time }) => <li key={id} data-receipt={id}>
          <div><span className={'fm-action-tag fm-tag-' + action}>{FAMILY_ROUTES.find((item) => item.id === action)?.label}</span><small>{time}</small></div>
          <strong>{title}</strong><span>{amount}</span></li>)}
          {visible.length === 0 && <li className="fm-empty">No receipts for this action.</li>}</ul>
      </section>
    </main>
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
