import type { AdmissionStatus, KaiwuFrozenSkinId } from '@kaiwu/core-contracts';
import {
  Cpu,
  Download,
  FolderOpen,
  Layers,
  Monitor,
  Moon,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Tablet,
  ZapOff,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  EngineeringVerdict,
  PolicyId,
  ProjectSummaryDto,
  VisualReviewStatus,
  WitnessV36,
} from '../lib/api-client.js';
import type { ShellLens } from '../lib/pending-changeset.js';
import { ShellLensBar } from './ShellLensBar.js';

export type WorkbenchMode = 'projects' | 'registry';
export type ViewportPreset = '1440' | '768' | '390';

export interface TopBarProps {
  activeLens?: ShellLens;
  onSelectLens?: (lens: ShellLens) => void;
  registerLensButton?: (lens: ShellLens, el: HTMLButtonElement | null) => void;
  pendingCount?: number;
  incidentCount?: number;
  onOpenStudio?: () => void;
  onOpenEditorial?: () => void;
  mode: WorkbenchMode;
  onModeChange: (mode: WorkbenchMode) => void;
  projects: ProjectSummaryDto[];
  part?: { fit: boolean; setFit: (fit: boolean) => void; open?: () => void };
  library?: {
    open: boolean;
    original: boolean;
    openLibrary: () => void;
    closeLibrary: () => void;
    actualSize: boolean;
    setActualSize: (actual: boolean) => void;
    download: () => void;
    hiddenTitle?: string;
  };
  selectedProjectId: string;
  projectBusy?: boolean;
  openingProject?: boolean;
  projectUnavailable?: boolean;
  onSelectProject: (projectId: string) => void;
  selectedPolicyId: PolicyId;
  onSelectPolicyId: (policyId: PolicyId) => void;
  availablePolicyIds?: PolicyId[];
  viewport: ViewportPreset;
  onViewportChange: (viewport: ViewportPreset) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  previewSkin?: KaiwuFrozenSkinId;
  onPreviewSkinChange?: (skin: KaiwuFrozenSkinId) => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  lowGpu: boolean;
  onToggleLowGpu: () => void;
  latestWitness: WitnessV36 | null;
  engineering: EngineeringVerdict;
  visual: VisualReviewStatus;
  isVerifying: boolean;
  onRunVerify: () => void;
  onOpenGates: () => void;
  onOpenExport: () => void;
}

interface ProjectGroupBucket {
  group: string;
  minSortOrder: number;
  items: ProjectSummaryDto[];
}

const POLICY_LABELS: Record<PolicyId, string> = {
  standard_v36: '标准 v3.6',
  flagship_strict_v36: '旗舰严苛 v3.6',
};

const DEFAULT_POLICIES: PolicyId[] = ['standard_v36', 'flagship_strict_v36'];

const FROZEN_SKIN_OPTIONS: readonly { id: KaiwuFrozenSkinId; label: string; desc: string }[] = [
  { id: 'kaiwu-paper', label: '开物宣纸', desc: 'kaiwu-paper' },
  { id: 'linear-obsidian', label: '深墨冷靛', desc: 'linear-obsidian' },
  { id: 'daylight-ink', label: '纸墨护眼', desc: 'daylight-ink' },
];

const VIEWPORT_OPTIONS: ReadonlyArray<{
  readonly id: ViewportPreset;
  readonly title: string;
  readonly Icon: typeof Monitor;
}> = [
  { id: '1440', title: '桌面 1440×900', Icon: Monitor },
  { id: '768', title: '平板 768×1024', Icon: Tablet },
  { id: '390', title: '移动 390×844', Icon: Smartphone },
];

function toSortOrder(value: number | undefined, fallback = Number.MAX_SAFE_INTEGER): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function buildDynamicProjectGroups(projects: ProjectSummaryDto[]): ProjectGroupBucket[] {
  const buckets = new Map<string, ProjectGroupBucket>();

  projects.forEach((project, idx) => {
    const groupName = project.group?.trim() || '项目契约';
    const order = toSortOrder(project.sortOrder, 10000 + idx);
    const existing = buckets.get(groupName);
    if (existing) {
      existing.items.push(project);
      if (order < existing.minSortOrder) existing.minSortOrder = order;
    } else {
      buckets.set(groupName, { group: groupName, minSortOrder: order, items: [project] });
    }
  });

  return Array.from(buckets.values())
    .map((bucket) => ({
      ...bucket,
      items: [...bucket.items].sort((a, b) => {
        const diff = toSortOrder(a.sortOrder) - toSortOrder(b.sortOrder);
        return diff !== 0 ? diff : a.projectId.localeCompare(b.projectId);
      }),
    }))
    .sort((a, b) =>
      a.minSortOrder !== b.minSortOrder
        ? a.minSortOrder - b.minSortOrder
        : a.group.localeCompare(b.group, 'zh-CN'),
    );
}

function describeAdmissionTooltip(
  witness: WitnessV36 | null,
  policyId: PolicyId,
): { summary: string; status: AdmissionStatus } {
  if (!witness) {
    return {
      summary: `待实机证伪 · BLOCKED（策略 ${policyId}，严格由 ScopedProofWitness 派生）`,
      status: 'BLOCKED',
    };
  }
  const activePolicy = witness.policyId ?? policyId;
  const ratio = `${witness.summary.passed}/${witness.summary.totalActive}`;
  if (witness.admission === 'RELEASE_READY') {
    return {
      summary: `准入通过 · RELEASE_READY (${ratio}) · 策略 ${activePolicy}`,
      status: 'RELEASE_READY',
    };
  }
  if (witness.admission === 'PROVISIONAL') {
    return {
      summary: `有条件通过 · PROVISIONAL (${ratio}) · 策略 ${activePolicy}`,
      status: 'PROVISIONAL',
    };
  }
  return {
    summary: `阻断 · BLOCKED (F:${witness.summary.failed} U:${witness.summary.unknown}) · 策略 ${activePolicy}`,
    status: 'BLOCKED',
  };
}

function formatProjectOptionLabel(p: ProjectSummaryDto): string {
  if (p.format === 'eu3-assembly') {
    const revision = p.revision.startsWith('sha256:') ? p.revision.slice(7, 15) : p.revision;
    return `${p.title} · ${revision}`;
  }
  if (p.format === 'standalone-html') return p.title;
  if (p.format === 'legacy-html') return `${p.title} · HTML (${p.revision})`;
  return `${p.title} (${p.revision})`;
}

export function TopBar({
  activeLens,
  onSelectLens,
  registerLensButton,
  pendingCount = 0,
  incidentCount = 0,
  onOpenStudio,
  onOpenEditorial,
  mode,
  onModeChange,
  projects,
  part,
  library,
  selectedProjectId,
  projectBusy = false,
  openingProject = false,
  projectUnavailable = false,
  onSelectProject,
  selectedPolicyId,
  onSelectPolicyId,
  availablePolicyIds,
  viewport,
  onViewportChange,
  theme,
  onToggleTheme,
  previewSkin = 'kaiwu-paper',
  onPreviewSkinChange,
  reducedMotion,
  onToggleReducedMotion,
  lowGpu,
  onToggleLowGpu,
  latestWitness,
  engineering,
  visual,
  isVerifying,
  onRunVerify,
  onOpenGates,
  onOpenExport,
}: TopBarProps) {
  const resolvedLens: ShellLens = activeLens ?? (mode === 'registry' ? 'registry' : 'web');

  const handleLensClick = (lens: ShellLens) => {
    if (onSelectLens) return onSelectLens(lens);
    if (lens === 'web') onModeChange('projects');
    else if (lens === 'registry') onModeChange('registry');
    else if (lens === 'graphic') onOpenStudio?.();
    else if (lens === 'editorial') onOpenEditorial?.();
  };

  const [prefsOpen, setPrefsOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ top: number; right: number }>({ top: 52, right: 12 });
  const prefBtnRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const togglePrefs = () => {
    setPrefsOpen((open) => {
      const next = !open;
      if (next && prefBtnRef.current && typeof window !== 'undefined') {
        const rect = prefBtnRef.current.getBoundingClientRect();
        setPopoverPos({
          top: Math.round(rect.bottom + 6),
          right: Math.max(12, Math.min(window.innerWidth - 280, Math.round(window.innerWidth - rect.right))),
        });
      }
      return next;
    });
  };

  useEffect(() => {
    if (!prefsOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!popoverRef.current?.contains(target) && !prefBtnRef.current?.contains(target)) {
        setPrefsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setPrefsOpen(false);
        prefBtnRef.current?.focus();
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [prefsOpen]);

  const current = projects.find((p) => p.projectId === selectedProjectId);
  const original = resolvedLens === 'web' && library?.original;
  const browsing = resolvedLens === 'registry' && library?.open;
  const inWorks = original || browsing;
  const projectTitle = current ? `${current.title} · ${current.projectId} · ${current.revision}` : '';
  const projectGroups = useMemo(() => buildDynamicProjectGroups(projects), [projects]);
  const policyOptions = availablePolicyIds?.length ? availablePolicyIds : DEFAULT_POLICIES;
  const admissionMeta = describeAdmissionTooltip(latestWitness, selectedPolicyId);
  const activeSkinMeta =
    FROZEN_SKIN_OPTIONS.find((item) => item.id === previewSkin) ?? FROZEN_SKIN_OPTIONS[0]!;
  const hasActiveSim =
    theme === 'dark' || previewSkin !== 'kaiwu-paper' || reducedMotion || lowGpu;

  const engBadgeClass = `kw-badge ${engineering === 'PASS' ? 'kw-badge-pass' : engineering === 'FAIL' ? 'kw-badge-fail' : 'kw-badge-muted'} kw-axis-chip`;
  const visBadgeClass = `kw-badge ${
    visual === 'SIGNED_OFF'
      ? 'kw-badge-pass'
      : visual === 'REJECTED'
        ? 'kw-badge-fail'
        : 'kw-badge-warn'
  } kw-axis-chip`;

  return (
    <>
      <header className="kw-topbar" role="banner" data-works={original ? 'original' : browsing ? 'shelf' : undefined}>
        <div className="kw-topbar-left">
          <div className="kw-brand">
            <span aria-hidden="true" className="kw-brand-dot" />
            <span className="kw-brand-name">开物</span>
            <span className="kw-mono kw-brand-ver">v3.7</span>
          </div>

          <ShellLensBar
            activeLens={resolvedLens}
            onSelectLens={handleLensClick}
            registerLensButton={registerLensButton}
            pendingCount={pendingCount}
            incidentCount={incidentCount}
          />
        </div>

        <div className="kw-topbar-center">
          {library && !browsing && (resolvedLens === 'web' || resolvedLens === 'registry') && (
            <button className="kw-btn kw-works-link" type="button" onClick={library.openLibrary}
              disabled={projectBusy || openingProject} aria-label="整页作品库" title="整页作品库">
              <FolderOpen size={15} aria-hidden="true" /><span>整页作品</span>
            </button>
          )}
          {resolvedLens === 'web' && (
            <>
              <select
                id="kw-project-picker"
                aria-label="切换项目契约"
                className="kw-select kw-topbar-project-select"
                title={projectTitle}
                disabled={openingProject || projectBusy || projects.length === 0}
                aria-busy={openingProject}
                value={selectedProjectId}
                onChange={(e) => onSelectProject(e.target.value)}
              >
                {!current && (
                  <option value={selectedProjectId} disabled>
                    {openingProject ? '正在读取工程…' : library?.hiddenTitle ? `${library.hiddenTitle} · 已移出` :
                      selectedProjectId || (projects.length ? '选择工程' : '暂无可选工程')}
                  </option>
                )}
                {projectGroups.map((bucket) => (
                  <optgroup key={bucket.group} label={bucket.group}>
                    {bucket.items.map((p) => (
                      <option key={p.projectId} value={p.projectId}>
                        {formatProjectOptionLabel(p)}
                        {(p.format !== 'eu3-assembly' && p.format !== 'standalone-html') || bucket.items.some(other => other !== p && other.title === p.title)
                          ? ` · ${p.projectId}` : ''}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>

              {original && library ? (
                <div role="group" className="kw-pill-group" aria-label="原作显示比例">
                  {[false, true].map(actual => (
                    <button type="button" key={String(actual)} className="kw-pill-btn"
                      data-active={library.actualSize === actual} aria-pressed={library.actualSize === actual}
                      onClick={() => library.setActualSize(actual)}>{actual ? '原尺寸' : '适应窗口'}</button>
                  ))}
                </div>
              ) : (
                <select
                  data-testid="kw-policy-select"
                  aria-label="验证策略预设"
                  title="切换实机证伪门禁策略预设"
                  className="kw-select kw-mono kw-topbar-policy-select"
                  disabled={openingProject || projectUnavailable || isVerifying}
                  value={selectedPolicyId}
                  onChange={(e) => onSelectPolicyId(e.target.value as PolicyId)}
                >
                  {policyOptions.map((pid) => (
                    <option key={pid} value={pid}>
                      {POLICY_LABELS[pid] ?? pid}
                    </option>
                  ))}
                </select>
              )}
            </>
          )}

          {!inWorks && (resolvedLens === 'web' || resolvedLens === 'registry') && (
            <div className="kw-pill-group kw-viewport-group" role="group" aria-label="预览视口断点">
              {part && <button type="button" className="kw-pill-btn" aria-pressed={part.fit}
                onClick={() => part.setFit(true)}>适应</button>}
              {VIEWPORT_OPTIONS.map(({ id, title, Icon }) => (
                <button
                  key={id}
                  type="button"
                  className="kw-pill-btn kw-mono kw-vp-btn"
                  aria-pressed={!part?.fit && viewport === id}
                  onClick={() => { part?.setFit(false); onViewportChange(id); }}
                  title={title}
                >
                  <Icon size={12} aria-hidden="true" />
                  <span>{id}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="kw-topbar-right">
          {inWorks && library ? <>
            {browsing && <button type="button" className="kw-btn" onClick={library.closeLibrary}>
              <Layers size={14} aria-hidden="true" />返回活体组件
            </button>}
            <button type="button" className="kw-btn" aria-label="切换工作台主题" onClick={onToggleTheme}>
              {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
            </button>
            {original && <button type="button" className="kw-btn kw-btn-primary" onClick={library.download}
              disabled={openingProject || projectBusy}>
              <Download size={14} aria-hidden="true" />下载 HTML
            </button>}
          </> : <>
            {part ? <button className="kw-btn" type="button" onClick={part.open} disabled={!part.open || openingProject || projectBusy}>
              查看原作
            </button> : <button
              type="button"
              className="kw-axis-trigger"
              data-testid="admission-badge"
              data-project-format={resolvedLens === 'web' && projectUnavailable ? 'unavailable' : current?.format}
              disabled={resolvedLens === 'web' && projectUnavailable}
              title={admissionMeta.summary}
              aria-label={`打开实机门禁详情：${admissionMeta.summary}`}
              onClick={onOpenGates}
            >
              <span
                className={engBadgeClass}
                data-testid="kw-engineering-badge"
                title={`工程轴：${engineering} · ${admissionMeta.summary}`}
              >
                {engineering === 'PASS' ? (
                  <ShieldCheck size={11} aria-hidden="true" />
                ) : (
                  <ShieldAlert size={11} aria-hidden="true" />
                )}
                <span className="kw-wide-label">ENG: {engineering}</span>
                <span className="kw-compact-label">工程{{ PASS: '通过', FAIL: '失败', UNKNOWN: '待验' }[engineering]}</span>
              </span>
              <span
                className={visBadgeClass}
                data-testid="kw-visual-badge"
                title={`视觉轴：${visual} · ${admissionMeta.summary}`}
              >
                {visual === 'SIGNED_OFF' ? (
                  <ShieldCheck size={11} aria-hidden="true" />
                ) : visual === 'REJECTED' ? (
                  <ShieldAlert size={11} aria-hidden="true" />
                ) : (
                  <ShieldQuestion size={11} aria-hidden="true" />
                )}
                <span className="kw-wide-label">VIS: {visual}</span>
                <span className="kw-compact-label">视觉{{ SIGNED_OFF: '签收', REJECTED: '退回', PENDING: '待审' }[visual]}</span>
              </span>
            </button>}

            <button
              ref={prefBtnRef}
              type="button"
              className="kw-btn kw-pref-trigger"
              data-testid="kw-env-prefs-trigger"
              aria-haspopup="menu"
              aria-expanded={prefsOpen}
              aria-label="环境偏好与模拟"
              title={`环境偏好：${theme === 'light' ? '宣纸' : '墨夜'} · ${activeSkinMeta.label}${reducedMotion ? ' · 减动效' : ''}${lowGpu ? ' · Low GPU' : ''}`}
              onClick={togglePrefs}
            >
              <SlidersHorizontal size={13} aria-hidden="true" />
              {hasActiveSim && <span className="kw-pref-dot" aria-hidden="true" />}
            </button>

            {!part && <button
              type="button"
              className="kw-btn kw-btn-primary kw-topbar-action"
              disabled={isVerifying || resolvedLens !== 'web' || openingProject || projectUnavailable}
              onClick={onRunVerify}
              title={`使用策略 ${POLICY_LABELS[selectedPolicyId] ?? selectedPolicyId} 执行实机证伪`}
            >
              <Sparkles size={13} aria-hidden="true" />
              <span>{isVerifying ? '证伪中…' : '实机证伪'}</span>
            </button>}

            <button
              type="button"
              className={part ? 'kw-btn kw-btn-primary kw-topbar-action' : 'kw-btn kw-topbar-action'}
              disabled={part ? !part.open : resolvedLens === 'web' && (openingProject || projectUnavailable)}
              onClick={onOpenExport}
              title="打开假设台账与源码 / HTML 导出"
            >
              <Download size={13} aria-hidden="true" />
              <span>导出</span>
            </button>
          </>}
        </div>
      </header>

      {!inWorks && prefsOpen && (
        <div
          ref={popoverRef}
          role="menu"
          aria-label="环境偏好与预览模拟"
          data-testid="kw-env-prefs-popover"
          className="kw-prefs-popover"
          style={{ top: `${popoverPos.top}px`, right: `${popoverPos.right}px` }}
        >
          {resolvedLens === 'web' && current && (
            <div className="text-xs break-words">
              <strong>{current.title}</strong>
              <div className="kw-mono">{current.projectId} · {current.revision}</div>
            </div>
          )}
          <div className="kw-prefs-popover__title">外壳与预览环境</div>

          <div className="kw-prefs-row">
            <div className="kw-prefs-row__meta">
              <span className="kw-prefs-row__label">外壳主题</span>
              <span className="kw-prefs-row__desc">
                {theme === 'light' ? '宣纸日间（light）' : '墨夜夜间（dark）'}
              </span>
            </div>
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={theme === 'dark'}
              className="kw-btn"
              onClick={onToggleTheme}
            >
              {theme === 'light' ? (
                <Sun size={13} aria-hidden="true" />
              ) : (
                <Moon size={13} aria-hidden="true" />
              )}
              <span>{theme === 'light' ? '宣纸' : '墨夜'}</span>
            </button>
          </div>

          {!part && <div className="space-y-1.5" role="group" aria-label="预览皮肤切换">
            <div className="kw-prefs-row">
              <div className="kw-prefs-row__meta">
                <span className="kw-prefs-row__label">预览皮肤</span>
                <span className="kw-prefs-row__desc kw-mono">{activeSkinMeta.desc}</span>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1" data-testid="kw-preview-skin-group">
              {FROZEN_SKIN_OPTIONS.map((opt) => {
                const selected = previewSkin === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    data-preview-skin={opt.id}
                    className={`kw-btn px-1.5 py-1 text-[11px] ${selected ? 'kw-btn-active' : ''}`}
                    title={`${opt.label} (${opt.desc})`}
                    onClick={() => onPreviewSkinChange?.(opt.id)}
                  >
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>}

          <div className="kw-prefs-row">
            <div className="kw-prefs-row__meta">
              <span className="kw-prefs-row__label">减动效模拟</span>
              <span className="kw-prefs-row__desc">prefers-reduced-motion</span>
            </div>
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={reducedMotion}
              aria-pressed={reducedMotion}
              className={`kw-btn ${reducedMotion ? 'kw-btn-active' : ''}`}
              onClick={onToggleReducedMotion}
            >
              <ZapOff size={13} aria-hidden="true" />
              <span>{reducedMotion ? '已开启' : '关闭'}</span>
            </button>
          </div>

          <div className="kw-prefs-row">
            <div className="kw-prefs-row__meta">
              <span className="kw-prefs-row__label">低 GPU 降级</span>
              <span className="kw-prefs-row__desc">WebGL 2D 矢量降级模拟</span>
            </div>
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={lowGpu}
              aria-pressed={lowGpu}
              className={`kw-btn ${lowGpu ? 'kw-btn-active' : ''}`}
              onClick={onToggleLowGpu}
            >
              <Cpu size={13} aria-hidden="true" />
              <span>{lowGpu ? 'Low GPU' : '标准'}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
