import React, { useCallback, useEffect, useId, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { captureChildRects, cancelFlipAnimations, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { RefractiveGlassDock, SlidingSegmentedControl } from '../refractive-glass-dock/index.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { LINEAR_DIFF, LINEAR_ISSUES, LINEAR_LAYERS, LINEAR_NARRATIVE, LINEAR_ROUTES, downloadLinearCsv,
  type LinearIssue, type LinearIssueStatus, type LinearRoute } from './linear-data.js';
import { isLinearLayout, isLinearPalette, type LinearLayout } from './linear-theme.js';
import { LINEAR_STYLES_CSS } from './styles.js';

const useBrowserLayout = typeof document === 'undefined' ? useEffect : useLayoutEffect;
const routeTabs = LINEAR_ROUTES.filter(({ id }) => id !== 'cycles');

export interface LinearIssueWorkspaceProps {
  readonly euId?: string;
  readonly theme?: string;
  readonly palette?: string;
  readonly layout?: string;
  readonly reducedMotion?: boolean;
  readonly lowGpu?: boolean;
  readonly semanticContent?: SemanticContentPayload;
}

function narrative(content: SemanticContentPayload | undefined, key: keyof typeof LINEAR_NARRATIVE): string {
  const value = content?.narrativeAtoms['ln.narrative.' + key];
  return typeof value === 'string' && value.trim() ? value : LINEAR_NARRATIVE[key];
}

function useAppearance(props: LinearIssueWorkspaceProps) {
  const stageRef = useRef<HTMLElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);
  const reducedMotion = useReducedMotion(props.reducedMotion || undefined);
  const theme = isThemeMode(props.theme) ? props.theme : 'dark';
  const palette = isLinearPalette(props.palette) ? props.palette : 'obsidian-indigo';
  const [layout, setLayout] = useState<LinearLayout>(isLinearLayout(props.layout) ? props.layout : 'split');

  useInsertionEffect(() => {
    if (typeof document === 'undefined' || document.getElementById('kaiwu-linear-styles')) return;
    const style = document.createElement('style');
    style.id = 'kaiwu-linear-styles';
    style.textContent = LINEAR_STYLES_CSS;
    document.head.prepend(style);
  }, []);

  const changeLayout = useCallback((next: LinearLayout) => {
    if (next === layout) return;
    const grid = gridRef.current;
    firstRects.current = grid && !reducedMotion ? captureChildRects(grid) : null;
    setLayout(next);
  }, [layout, reducedMotion]);

  useBrowserLayout(() => {
    if (isLinearLayout(props.layout)) changeLayout(props.layout);
  }, [props.layout, changeLayout]);

  useBrowserLayout(() => {
    applyDocumentThemeState(stageRef.current?.ownerDocument, { theme, palette, layout });
  }, [theme, palette, layout]);

  useBrowserLayout(() => {
    const grid = gridRef.current;
    const before = firstRects.current;
    firstRects.current = null;
    if (grid && before) playFlipFromRects(grid, before, { durationMs: 190, easingCssVar: '--ln-ease', reducedMotion });
    return () => cancelFlipAnimations(grid);
  }, [layout, reducedMotion]);
  return { stageRef, gridRef, theme, palette, layout, reducedMotion };
}

function Rail({ route, select, reducedMotion, lowGpu }: {
  route: LinearRoute; select: (id: LinearRoute) => void; reducedMotion: boolean; lowGpu?: boolean;
}): React.ReactElement {
  return <RefractiveGlassDock className="ln-rail" mode="icon-rail" euId="eu_L1_ln_nav"
    navEuId="eu_L2_ln_route_dock" activeRouteId={route} ariaLabel="Engineering views"
    reducedMotion={reducedMotion} lowGpu={lowGpu} physics={{ radiusPx: 54, maxScale: 1.28 }}
    brandSlot={<span className="ln-brand" aria-label="Linear">L</span>}
    footerSlot={<span className="ln-rail-status">42</span>}
    groups={[{ id: 'routes', euId: 'eu_L3_ln_route_group', items: LINEAR_ROUTES.map(({ id, label, short }) => ({
      id, label, euId: 'eu_L4_ln_route_' + id, icon: short,
    })) }]}
    onSelectRoute={(id) => {
      const selected = LINEAR_ROUTES.find((item) => item.id === id);
      if (selected) select(selected.id);
    }} />;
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

function Architecture({ fast, setFast, reducedMotion }: {
  fast: boolean; setFast: (value: boolean) => void; reducedMotion: boolean;
}): React.ReactElement {
  const gradient = useId();
  return <article className="ln-panel" data-eu-id="eu_L3_ln_isometric_card">
    <div className="ln-card-head"><div><span className="ln-eyebrow">FIG 0.1 — ISOMETRIC SYSTEM GRAPH</span><h2>Engine Architecture &amp; Data Flow</h2></div>
      <button type="button" id="ln-pulse" aria-pressed={fast} onClick={() => setFast(!fast)}>Pulse {fast ? '2.5x' : '1x'}</button></div>
    <div className="ln-canvas">
      <svg className="ln-topology" viewBox="0 0 560 220" role="img" aria-label="Event bus to scheduler to renderer"
        data-eu-id="eu_L4_ln_topology" data-pulse={fast ? '2.5' : '1'} data-still={reducedMotion}>
        <defs><linearGradient id={gradient}>
          <stop stopColor="var(--ln-primary)" /><stop offset="1" stopColor="var(--ln-accent)" />
        </linearGradient></defs>
        {LINEAR_LAYERS.map(({ x, y, label }, index) =>
          <polygon key={label} className={`ln-plane ln-plane-${index}`}
            transform={`translate(${x} ${y})`} points="0,-50 120,0 0,50 -120,0" />)}
        <path className="ln-flow" d="M150 95 280 115 410 95" fill="none" stroke={`url(#${gradient})`} strokeWidth="2.5" />
        <path className="ln-flow ln-flow-base" d="M150 145 280 165 410 145" fill="none" stroke="var(--ln-primary)" strokeWidth="1.6" />
        {LINEAR_LAYERS.map(({ x, y, label, color }, index) =>
          <circle key={label} cx={x} cy={y} r={index === 1 ? 6 : 5} fill={color} />)}
      </svg>
    </div>
  </article>;
}

type IssueFilter = LinearIssueStatus | 'All';

function CodeReview({ filter, setFilter, exportSprint }: {
  filter: IssueFilter; setFilter: (status: IssueFilter) => void; exportSprint: () => void;
}): React.ReactElement {
  const [mode, setMode] = useState<'split' | 'unified'>('split');
  const [theme, setTheme] = useState('obsidian');
  function line(code: string, mark: string, index: number) {
    return <div className="ln-code-line" data-mark={mark} key={index + mark}><code>{mark} {code}</code></div>;
  }
  return <article className="ln-panel" data-eu-id="eu_L3_ln_diff_card">
    <div className="ln-card-head">
      <div className="ln-inline ln-choices" role="group" aria-label="Issue status">
        <h2>Interactive Code Diff</h2>
        {(['All', 'In Progress', 'Done'] as const).map((status) => <button key={status} type="button"
          aria-pressed={filter === status} onClick={() => setFilter(status)}>{status}</button>)}
      </div>
      <div className="ln-inline">
        <label className="ln-diff-theme">Theme:
          <select aria-label="Diff Theme" value={theme} onChange={(event) => setTheme(event.currentTarget.value)}>
            <option value="obsidian">Obsidian Dark</option><option value="nord">Nord Slate</option>
            <option value="mono">High Contrast Mono</option>
          </select>
        </label>
        <button type="button" id="ln-diff-mode" aria-pressed={mode === 'unified'}
          onClick={() => setMode(mode === 'split' ? 'unified' : 'split')}>{mode === 'split' ? 'Split View' : 'Unified View'}</button>
        <button type="button" onClick={exportSprint}>Export Sprint CSV</button>
      </div></div>
    <div className="ln-code" data-mode={mode} data-code-theme={theme} data-eu-id="eu_L4_ln_diff_view">
      {mode === 'split' ? (['before', 'after'] as const).map((side) => <div key={side}>
        {LINEAR_DIFF.map((row, i) => line(row[side], row.before === row.after ? ' ' : side === 'before' ? '-' : '+', i))}
      </div>) : <div>
        {LINEAR_DIFF.map((row, i) => row.before === row.after ? line(row.before, ' ', i) :
          <React.Fragment key={i}>{line(row.before, '-', i)}{line(row.after, '+', i)}</React.Fragment>)}
      </div>}
    </div>
  </article>;
}

export function LinearIssueWorkspace(props: LinearIssueWorkspaceProps = {}): React.ReactElement {
  const view = useAppearance(props);
  const feedback = useFeedback();
  const [route, selectRoute] = useState<LinearRoute>('issues');
  const [issues, setIssues] = useState<readonly LinearIssue[]>(LINEAR_ISSUES);
  const [filter, setFilter] = useState<IssueFilter>('All');
  const [fast, setFast] = useState(false);
  const [agent, setAgent] = useState(true);
  const completed = issues.filter((issue) => issue.status === 'Done').length;
  const percent = Math.round(100 * completed / issues.length);
  const visible = issues.filter((issue) => filter === 'All' || issue.status === filter);

  function navigate(next: LinearRoute) {
    selectRoute(next);
    view.stageRef.current?.scrollTo(0, 0);
  }

  function advance(id: string) {
    setIssues((previous) => previous.map((issue) => issue.id === id
      ? { ...issue, status: issue.status === 'Done' ? 'In Progress' : 'Done' } : issue));
  }
  function createIssue(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const title = String(new FormData(form).get('title') ?? '').trim();
    if (!title) return;
    setIssues((previous) => {
      const next = 1 + Math.max(...previous.map(({ id }) => Number(id.slice(4))));
      return [{ id: 'KAI-' + next, title, status: 'In Progress' }, ...previous];
    });
    setFilter('All');
    navigate('issues');
    form.reset();
    feedback.closeDialog();
    feedback.notify('Issue added to Cycle 42.');
  }
  function exportSprint() {
    const doc = view.stageRef.current?.ownerDocument;
    if (!doc) return;
    downloadLinearCsv(doc, 'linear-cycle-42.csv', [['issue_id', 'title', 'status'], ...visible.map((issue) => [issue.id, issue.title, issue.status])]);
    feedback.notify(`Exported ${visible.length} issues.`);
  }

  return <div className="ln-workspace" data-eu-id={props.euId ?? 'eu_L0_ln_workspace'}
    data-theme={view.theme} data-palette={view.palette} data-layout={view.layout}
    data-reduced-motion={view.reducedMotion} data-low-gpu={props.lowGpu ?? false}>
    <a className="ln-skip" href="#ln-stage">Skip to workspace</a>
    <Rail route={route} select={navigate} reducedMotion={view.reducedMotion} lowGpu={props.lowGpu} />
    <main ref={view.stageRef} id="ln-stage" tabIndex={-1} className="ln-stage" data-eu-id="eu_L1_ln_stage"
      data-route={route} data-layout={view.layout} aria-labelledby="ln-workspace-title">
      <div ref={view.gridRef} className="ln-stage-inner">
        <header className="ln-topbar" data-eu-id="eu_L2_ln_topbar">
          <div className="ln-heading">
            <h1 id="ln-workspace-title">{narrative(props.semanticContent, 'workspace_title')}</h1>
            <p>{narrative(props.semanticContent, 'cycle_summary')}</p>
          </div>
          <SlidingSegmentedControl<LinearRoute> euId="eu_L3_ln_route_switch" options={routeTabs}
            value={route} onChange={navigate} ariaLabel="Engineering view" reducedMotion={view.reducedMotion} />
          <div className="ln-inline">
            <button type="button" aria-pressed={agent} onClick={() => setAgent(!agent)}>Linear Agent: {agent ? 'On' : 'Off'}</button>
            <button ref={feedback.opener} type="button" id="ln-new-issue-trigger" data-eu-id="eu_L3_ln_dialog_trigger"
              className="ln-primary" aria-haspopup="dialog" aria-controls="ln-dialog" aria-expanded={feedback.open}
              onClick={feedback.openDialog}>New Issue</button>
          </div>
        </header>
        <section className="ln-architecture" data-eu-id="eu_L2_ln_architecture" hidden={route === 'cycles'}>
          <Architecture fast={fast} setFast={setFast} reducedMotion={view.reducedMotion} />
        </section>
        <section className="ln-panel ln-issues" data-eu-id="eu_L2_ln_issues" hidden={route !== 'issues' && route !== 'cycles'}>
          <div className="ln-card-head">
            <div><span className="ln-eyebrow">TRIAGE QUEUE · CLICK ROW TO ADVANCE STATUS</span><h2>Sprint Execution</h2></div>
            <span className="ln-count">{issues.length} Issues</span>
          </div>
          <ul data-eu-id="eu_L3_ln_issue_queue" className="ln-queue">
            {visible.map((issue) => <li key={issue.id}><button type="button" className="ln-issue-row" data-issue={issue.id}
              aria-pressed={issue.status === 'Done'} onClick={() => advance(issue.id)}>
              <span className="ln-issue-id">{issue.id}</span><strong>{issue.title}</strong>
              <span className="ln-status" data-done={issue.status === 'Done'}>{issue.status}</span>
            </button></li>)}
            {visible.length === 0 && <li className="ln-empty">No issues in this state.</li>}
          </ul>
        </section>
        <section className="ln-review" data-eu-id="eu_L2_ln_review" hidden={route === 'isometric'}>
          <CodeReview filter={filter} setFilter={setFilter} exportSprint={exportSprint} />
        </section>
        <section className="ln-panel ln-cycle" data-eu-id="eu_L2_ln_cycle" hidden={route !== 'cycles'}>
          <div className="ln-card-head"><h2>Cycle 42</h2></div>
          <div className="ln-cycle-body">
            <ExactGlyphReel euId="eu_L3_ln_cycle_reel" label="Completion" value={percent + '%'} fontSizePx={34}
              durationMs={190} compact showControls={false} reducedMotion={view.reducedMotion} lowGpu={props.lowGpu} />
            <div className="ln-cycle-stats">
              <strong>{completed} of {issues.length} resolved</strong>
              <progress max={issues.length} value={completed} aria-label="Resolved issues" />
              <p>{agent ? 'Agent triage active' : 'Manual triage'}</p>
            </div>
          </div>
        </section>
      </div>
    </main>
    <dialog ref={feedback.dialog} id="ln-dialog" className="ln-dialog" data-eu-id="eu_L1_ln_dialog"
      aria-modal="true" aria-labelledby="ln-dialog-title" onKeyDown={trapTab}
      onCancel={(event) => { event.preventDefault(); feedback.closeDialog(); }}
      onClose={(event) => { if (!event.currentTarget.open) feedback.restoreFocus(); }}>
      <div className="ln-card-head"><h2 id="ln-dialog-title">Create New Issue</h2>
        <button type="button" id="ln-dialog-close" aria-label="Close dialog" onClick={feedback.closeDialog}>Close</button></div>
      <form className="ln-form" onSubmit={createIssue}>
        <label>Issue title<input name="title" autoComplete="off" data-initial-focus required pattern={'.*\\S.*'} maxLength={160} /></label>
        <button type="submit" className="ln-primary">Create issue</button>
      </form>
    </dialog>
    <div className="ln-toast" data-eu-id="eu_L1_ln_toast" data-state={feedback.toast ? 'open' : 'closed'}
      role="status" aria-live="polite">{feedback.toast?.message}</div>
  </div>;
}

export default LinearIssueWorkspace;
