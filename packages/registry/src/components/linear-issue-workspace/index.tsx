import React, { useCallback, useEffect, useId, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { captureChildRects, cancelFlipAnimations, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { RefractiveGlassDock, SlidingSegmentedControl } from '../refractive-glass-dock/index.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { LINEAR_DIFF, LINEAR_ISSUES, LINEAR_LAYERS, LINEAR_NARRATIVE, LINEAR_ROUTES, downloadLinearCsv,
  type LinearIssue, type LinearIssueStatus, type LinearRoute } from './linear-data.js';
import { LINEAR_LAYOUTS, LINEAR_PALETTES, LINEAR_PALETTE_ORDER, isLinearLayout, isLinearPalette,
  type LinearLayout, type LinearPalette } from './linear-theme.js';
import { LINEAR_STYLES_CSS } from './styles.js';

const useBrowserLayout = typeof document === 'undefined' ? useEffect : useLayoutEffect;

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
  const initial = useRef(props);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);
  const reducedMotion = useReducedMotion(props.reducedMotion);
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(props.theme) ? props.theme : 'dark');
  const [palette, setPalette] = useState<LinearPalette>(isLinearPalette(props.palette) ? props.palette : 'obsidian-indigo');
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
    const stage = stageRef.current;
    firstRects.current = stage && !reducedMotion ? captureChildRects(stage) : null;
    setLayout(next);
  }, [layout, reducedMotion]);

  useBrowserLayout(() => {
    const previous = initial.current;
    if (props.theme !== previous.theme && isThemeMode(props.theme)) setTheme(props.theme);
    if (props.palette !== previous.palette && isLinearPalette(props.palette)) setPalette(props.palette);
    if (props.layout !== previous.layout && isLinearLayout(props.layout)) changeLayout(props.layout);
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
    else if (stage && before) playFlipFromRects(stage, before, { durationMs: 460, easingCssVar: '--ln-ease', reducedMotion });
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
  route: LinearRoute; select: (id: LinearRoute) => void; reducedMotion: boolean; lowGpu?: boolean;
}): React.ReactElement {
  return <RefractiveGlassDock className="ln-rail" mode="icon-rail" euId="eu_L1_ln_nav"
    navEuId="eu_L2_ln_route_dock" activeRouteId={route} ariaLabel="Engineering views"
    reducedMotion={reducedMotion} lowGpu={lowGpu} physics={{ radiusPx: 54, maxScale: 1.3 }}
    brandSlot={<span className="ln-brand" aria-label="Linear"><Glyph path="M3 13a9 9 0 0 0 8 8L3 13Zm0-5 13 13 3-2L5 5 3 8Zm5-5 13 13A10 10 0 0 0 8 3Z" /></span>}
    groups={[{ id: 'routes', euId: 'eu_L3_ln_route_group', items: LINEAR_ROUTES.map(({ id, label, path }) => ({
      id, label, euId: 'eu_L4_ln_route_' + id, icon: <Glyph path={path} />,
    })) }]}
    onSelectRoute={(id) => {
      const selected = LINEAR_ROUTES.find((item) => item.id === id);
      if (selected) select(selected.id);
    }} />;
}

function Appearance({ theme, palette, layout, setTheme, setPalette, changeLayout }: ReturnType<typeof useAppearance>): React.ReactElement {
  return <div className="ln-appearance">
    <div className="ln-choices" role="group" aria-label="Workspace layout">
      {LINEAR_LAYOUTS.map((id) => <button key={id} type="button" data-layout-choice={id} aria-pressed={id === layout}
        onClick={() => changeLayout(id)}>{id}</button>)}
    </div>
    <div className="ln-swatches" role="group" aria-label="Color palette">
      {LINEAR_PALETTE_ORDER.map((id) => <button type="button" key={id} data-palette-choice={id} aria-pressed={id === palette}
        aria-label={LINEAR_PALETTES[id].label} title={LINEAR_PALETTES[id].label} onClick={() => setPalette(id)}>
        <i style={{ backgroundColor: LINEAR_PALETTES[id].swatch }} /></button>)}
    </div>
    <button id="ln-theme-toggle" type="button" className="ln-icon-button" aria-pressed={theme === 'dark'}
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

function Architecture({ fast, setFast, reducedMotion }: {
  fast: boolean; setFast: (value: boolean) => void; reducedMotion: boolean;
}): React.ReactElement {
  const grid = useId();
  return <article className="ln-panel" data-eu-id="eu_L3_ln_isometric_card">
    <div className="ln-card-head"><div><p className="ln-eyebrow">System graph</p><h2>Engine architecture</h2></div>
      <button type="button" id="ln-pulse" aria-pressed={fast} onClick={() => setFast(!fast)}>Pulse {fast ? '2.5x' : '1x'}</button></div>
    <svg className="ln-topology" viewBox="0 0 520 202" role="img" aria-label="Event bus to scheduler to renderer"
      data-eu-id="eu_L4_ln_topology" data-pulse={fast ? '2.5' : '1'} data-still={reducedMotion}>
      <defs><pattern id={grid} width="28" height="14" patternUnits="userSpaceOnUse">
        <path d="m0 0 28 14M0 14 28 0" fill="none" stroke="var(--ln-line)" strokeWidth=".55" /></pattern></defs>
      <rect width="520" height="202" fill={`url(#${grid})`} />
      {LINEAR_LAYERS.map(({ x, y, label }, index) => <g key={label} transform={`translate(${x} ${y})`}>
        <path className="ln-iso-side" d="m-78 0 78 33 78-33v10L0 43l-78-33Z" />
        <polygon className={`ln-iso-face ln-layer-${index}`} points="0,-33 78,0 0,33 -78,0" />
        <path className="ln-iso-detail" d="m-43-4 43-18 43 18m-96 6 53-23 54 23" />
        <path className="ln-iso-detail" d="M0 33v10" />
      </g>)}
      <path className="ln-wire" d="M103 123l44 18 84-37 29-13 42 18 81-36 34-14" />
      <path className="ln-flow" d="M103 123l44 18 84-37 29-13 42 18 81-36 34-14" />
      {LINEAR_LAYERS.map(({ x, y, label }) => <g key={label}><circle cx={x} cy={y} r="4" />
        <text x={x} y={y + 60} textAnchor="middle">{label}</text></g>)}
    </svg>
    <div className="ln-legend">{LINEAR_LAYERS.map(({ label, detail }, i) =>
      <span key={label}><i className={`ln-dot ln-dot-${i}`} />{detail}</span>)}</div>
  </article>;
}

function CodeReview(): React.ReactElement {
  const [mode, setMode] = useState<'split' | 'unified'>('split');
  const [theme, setTheme] = useState('obsidian');
  function line(code: string, mark: string, number: number) {
    return <div className="ln-code-line" data-mark={mark} key={number + mark}>
      <span aria-hidden="true">{number}</span><code>{mark} {code}</code></div>;
  }
  return <article className="ln-panel" data-eu-id="eu_L3_ln_diff_card">
    <div className="ln-card-head"><div><p className="ln-eyebrow">Changeset / engine.ts</p><h2>Code diff</h2></div>
      <div className="ln-inline">
        <select aria-label="Diff theme" value={theme} onChange={(event) => setTheme(event.currentTarget.value)}>
          <option value="obsidian">Obsidian</option><option value="nord">Nord</option><option value="mono">Mono</option></select>
        <button type="button" id="ln-diff-mode" aria-pressed={mode === 'unified'}
          onClick={() => setMode(mode === 'split' ? 'unified' : 'split')}>{mode === 'split' ? 'Split view' : 'Unified view'}</button>
      </div></div>
    <div className="ln-code" data-mode={mode} data-code-theme={theme} data-eu-id="eu_L4_ln_diff_view">
      {mode === 'split' ? (['before', 'after'] as const).map((side) => <div key={side}>
        <div className="ln-code-caption">{side === 'before' ? 'Base' : 'Working tree'}</div>
        {LINEAR_DIFF.map((row, i) => line(row[side], row.before === row.after ? ' ' : side === 'before' ? '−' : '+', 18 + i))}
      </div>) : <div><div className="ln-code-caption">Base → working tree</div>
        {LINEAR_DIFF.map((row, i) => row.before === row.after ? line(row.before, ' ', 18 + i) :
          <React.Fragment key={i}>{line(row.before, '−', 18 + i)}{line(row.after, '+', 18 + i)}</React.Fragment>)}
      </div>}
    </div>
  </article>;
}

export function LinearIssueWorkspace(props: LinearIssueWorkspaceProps = {}): React.ReactElement {
  const view = useAppearance(props);
  const feedback = useFeedback();
  const [route, selectRoute] = useState<LinearRoute>('issues');
  const [issues, setIssues] = useState<readonly LinearIssue[]>(LINEAR_ISSUES);
  const [filter, setFilter] = useState<LinearIssueStatus | 'All'>('All');
  const [fast, setFast] = useState(false);
  const [agent, setAgent] = useState(true);
  const completed = issues.filter((issue) => issue.status === 'Done').length;
  const percent = Math.round(100 * completed / issues.length);
  const visible = issues.filter((issue) => filter === 'All' || issue.status === filter);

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
    selectRoute('issues');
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
    <Rail route={route} select={selectRoute} reducedMotion={view.reducedMotion} lowGpu={props.lowGpu} />
    <main ref={view.stageRef} id="ln-stage" tabIndex={-1} className="ln-stage" data-eu-id="eu_L1_ln_stage"
      data-route={route} data-layout={view.layout} aria-labelledby="ln-workspace-title">
      <header className="ln-topbar" data-eu-id="eu_L2_ln_topbar">
        <div className="ln-heading"><h1 id="ln-workspace-title">{narrative(props.semanticContent, 'workspace_title')}</h1>
          <p>{narrative(props.semanticContent, 'cycle_summary')}</p></div>
        <SlidingSegmentedControl euId="eu_L3_ln_route_switch" options={LINEAR_ROUTES} value={route}
          onChange={selectRoute} ariaLabel="Engineering view" reducedMotion={view.reducedMotion} />
        <Appearance {...view} />
        <button ref={feedback.opener} type="button" id="ln-new-issue-trigger" data-eu-id="eu_L3_ln_dialog_trigger"
          className="ln-primary" aria-haspopup="dialog" aria-controls="ln-dialog" aria-expanded={feedback.open}
          onClick={feedback.openDialog}>New issue</button>
      </header>
      <section className="ln-architecture" data-eu-id="eu_L2_ln_architecture" hidden={route === 'cycles'}>
        <Architecture fast={fast} setFast={setFast} reducedMotion={view.reducedMotion} />
      </section>
      <section className="ln-panel ln-issues" data-eu-id="eu_L2_ln_issues" hidden={route !== 'issues' && route !== 'cycles'}>
        <div className="ln-card-head"><div><p className="ln-eyebrow">Triage queue</p><h2>Active issues</h2></div>
          <span className="ln-count">{issues.length - completed} open</span></div>
        <div className="ln-issue-tools"><div className="ln-choices" role="group" aria-label="Issue status">
          {(['All', 'In Progress', 'Done'] as const).map((status) => <button key={status} type="button"
            aria-pressed={filter === status} onClick={() => setFilter(status)}>{status}</button>)}</div>
          <button type="button" onClick={exportSprint}>Export CSV</button></div>
        <ul data-eu-id="eu_L3_ln_issue_queue" className="ln-queue">
          {visible.map((issue) => <li key={issue.id}><button type="button" className="ln-issue-row" data-issue={issue.id}
            aria-pressed={issue.status === 'Done'} onClick={() => advance(issue.id)}>
            <span className="ln-issue-id">{issue.id}</span><strong>{issue.title}</strong>
            <span className="ln-status" data-done={issue.status === 'Done'}>{issue.status}</span>
          </button></li>)}
          {visible.length === 0 && <li className="ln-empty">No issues in this state.</li>}
        </ul>
      </section>
      <section className="ln-review" data-eu-id="eu_L2_ln_review" hidden={route !== 'issues' && route !== 'diff'}><CodeReview /></section>
      <section className="ln-panel ln-cycle" data-eu-id="eu_L2_ln_cycle" hidden={route === 'diff'}>
        <div className="ln-card-head"><div><p className="ln-eyebrow">Cycle 42</p><h2>Sprint execution</h2></div>
          <button type="button" aria-pressed={agent} onClick={() => setAgent(!agent)}>Linear Agent: {agent ? 'On' : 'Off'}</button></div>
        <div className="ln-cycle-body"><div className="ln-reel">
          <ExactGlyphReel euId="eu_L3_ln_cycle_reel" label="Completion" value={percent + '%'} fontSizePx={34}
            compact showControls={false} reducedMotion={view.reducedMotion} lowGpu={props.lowGpu} />
        </div><div className="ln-cycle-stats"><strong>{completed} of {issues.length} resolved</strong>
          <progress max={issues.length} value={completed} aria-label="Resolved issues" />
          <p>{agent ? 'Agent triage active' : 'Manual triage'}</p></div></div>
      </section>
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
