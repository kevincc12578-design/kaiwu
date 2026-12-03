import type { AdmissionStatus } from '@kaiwu/core-contracts';
import {
  Cpu,
  Download,
  Monitor,
  Moon,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Smartphone,
  Sparkles,
  Sun,
  Tablet,
  ZapOff,
} from 'lucide-react';
import { useMemo } from 'react';
import type {
  EngineeringVerdict,
  PolicyId,
  ProjectSummaryDto,
  VisualReviewStatus,
  WitnessV36,
} from '../lib/api-client.js';

export type WorkbenchMode = 'projects' | 'registry';
export type ViewportPreset = '1440' | '768' | '390';

export interface TopBarProps {
  mode: WorkbenchMode;
  onModeChange: (mode: WorkbenchMode) => void;
  projects: ProjectSummaryDto[];
  selectedProjectId: string;
  onSelectProject: (projectId: string) => void;
  selectedPolicyId: PolicyId;
  onSelectPolicyId: (policyId: PolicyId) => void;
  availablePolicyIds?: PolicyId[];
  viewport: ViewportPreset;
  onViewportChange: (viewport: ViewportPreset) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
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

function buildDynamicProjectGroups(projects: ProjectSummaryDto[]): ProjectGroupBucket[] {
  const buckets = new Map<string, ProjectGroupBucket>();

  projects.forEach((project, idx) => {
    const groupName = project.group?.trim() || '项目契约';
    const order =
      typeof project.sortOrder === 'number' && Number.isFinite(project.sortOrder)
        ? project.sortOrder
        : 10000 + idx;
    const existing = buckets.get(groupName);
    if (existing) {
      existing.items.push(project);
      if (order < existing.minSortOrder) {
        existing.minSortOrder = order;
      }
    } else {
      buckets.set(groupName, {
        group: groupName,
        minSortOrder: order,
        items: [project],
      });
    }
  });

  return Array.from(buckets.values())
    .map((bucket) => ({
      ...bucket,
      items: [...bucket.items].sort((a, b) => {
        const orderA =
          typeof a.sortOrder === 'number' && Number.isFinite(a.sortOrder)
            ? a.sortOrder
            : Number.MAX_SAFE_INTEGER;
        const orderB =
          typeof b.sortOrder === 'number' && Number.isFinite(b.sortOrder)
            ? b.sortOrder
            : Number.MAX_SAFE_INTEGER;
        if (orderA !== orderB) return orderA - orderB;
        return a.projectId.localeCompare(b.projectId);
      }),
    }))
    .sort((a, b) => {
      if (a.minSortOrder !== b.minSortOrder) return a.minSortOrder - b.minSortOrder;
      return a.group.localeCompare(b.group, 'zh-CN');
    });
}

function describeAdmissionTooltip(witness: WitnessV36 | null, policyId: PolicyId): {
  summary: string;
  status: AdmissionStatus;
} {
  if (!witness) {
    return {
      summary: `待实机证伪 · BLOCKED（策略 ${policyId}，严格由 ScopedProofWitness 派生）`,
      status: 'BLOCKED',
    };
  }
  const activePolicy = witness.policyId ?? policyId;
  if (witness.admission === 'RELEASE_READY') {
    return {
      summary: `准入通过 · RELEASE_READY (${witness.summary.passed}/${witness.summary.totalActive}) · 策略 ${activePolicy}`,
      status: 'RELEASE_READY',
    };
  }
  if (witness.admission === 'PROVISIONAL') {
    return {
      summary: `有条件通过 · PROVISIONAL (${witness.summary.passed}/${witness.summary.totalActive}) · 策略 ${activePolicy}`,
      status: 'PROVISIONAL',
    };
  }
  return {
    summary: `阻断 · BLOCKED (F:${witness.summary.failed} U:${witness.summary.unknown}) · 策略 ${activePolicy}`,
    status: 'BLOCKED',
  };
}

function engineeringBadgeClass(verdict: EngineeringVerdict): string {
  if (verdict === 'PASS') return 'kw-badge kw-badge-pass kw-axis-chip';
  return 'kw-badge kw-badge-fail kw-axis-chip';
}

function visualBadgeClass(status: VisualReviewStatus): string {
  if (status === 'SIGNED_OFF') return 'kw-badge kw-badge-pass kw-axis-chip';
  if (status === 'REJECTED') return 'kw-badge kw-badge-fail kw-axis-chip';
  return 'kw-badge kw-badge-warn kw-axis-chip';
}

export function TopBar(props: TopBarProps) {
  const {
    mode,
    onModeChange,
    projects,
    selectedProjectId,
    onSelectProject,
    selectedPolicyId,
    onSelectPolicyId,
    availablePolicyIds,
    viewport,
    onViewportChange,
    theme,
    onToggleTheme,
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
  } = props;

  const projectGroups = useMemo(() => buildDynamicProjectGroups(projects), [projects]);
  const policyOptions =
    availablePolicyIds && availablePolicyIds.length > 0 ? availablePolicyIds : DEFAULT_POLICIES;
  const admissionMeta = describeAdmissionTooltip(latestWitness, selectedPolicyId);

  return (
    <header className="kw-topbar" role="banner">
      {/* 左区：品牌 + 模式切换 + 单源项目下拉 + 策略切换器 */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="flex items-center gap-1.5 font-semibold text-sm tracking-tight">
          <span
            aria-hidden="true"
            className="inline-block w-2.5 h-2.5 rounded-full"
            style={{ background: 'var(--kw-accent)' }}
          />
          <span>开物</span>
          <span className="kw-mono text-[11px] px-1.5 py-0.5 rounded bg-[var(--kw-bg)] border border-[var(--kw-border)] text-[var(--kw-ink-muted)]">
            v3.6
          </span>
        </div>

        <div className="kw-pill-group" role="group" aria-label="工作台模式">
          <button
            type="button"
            className="kw-pill-btn"
            aria-pressed={mode === 'projects'}
            onClick={() => onModeChange('projects')}
          >
            工作台项目
          </button>
          <button
            type="button"
            className="kw-pill-btn"
            aria-pressed={mode === 'registry'}
            onClick={() => onModeChange('registry')}
          >
            活体组件库
          </button>
        </div>

        {mode === 'projects' && (
          <>
            <select
              aria-label="切换项目契约"
              className="kw-select max-w-[215px] truncate"
              value={selectedProjectId}
              onChange={(e) => onSelectProject(e.target.value)}
            >
              {projectGroups.length === 0 ? (
                <option value="">载入项目索引…</option>
              ) : (
                projectGroups.map((bucket) => (
                  <optgroup key={bucket.group} label={bucket.group}>
                    {bucket.items.map((p) => (
                      <option key={p.projectId} value={p.projectId}>
                        {p.format === 'legacy-html'
                          ? `${p.title} · HTML-only (${p.revision})`
                          : `${p.title} (${p.revision})`}
                      </option>
                    ))}
                  </optgroup>
                ))
              )}
            </select>

            <select
              data-testid="kw-policy-select"
              aria-label="验证策略预设"
              title="切换实机证伪门禁策略预设"
              className="kw-select kw-mono max-w-[126px]"
              value={selectedPolicyId}
              onChange={(e) => onSelectPolicyId(e.target.value as PolicyId)}
            >
              {policyOptions.map((pid) => (
                <option key={pid} value={pid}>
                  {POLICY_LABELS[pid] ?? pid}
                </option>
              ))}
            </select>
          </>
        )}
      </div>

      {/* 中区：视口断点切换 + 环境模拟开关 */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="kw-pill-group" role="group" aria-label="预览视口断点">
          <button
            type="button"
            className="kw-pill-btn kw-mono"
            aria-pressed={viewport === '1440'}
            onClick={() => onViewportChange('1440')}
            title="桌面 1440×900"
          >
            <Monitor size={13} />
            1440
          </button>
          <button
            type="button"
            className="kw-pill-btn kw-mono"
            aria-pressed={viewport === '768'}
            onClick={() => onViewportChange('768')}
            title="平板 768×1024"
          >
            <Tablet size={13} />
            768
          </button>
          <button
            type="button"
            className="kw-pill-btn kw-mono"
            aria-pressed={viewport === '390'}
            onClick={() => onViewportChange('390')}
            title="移动 390×844"
          >
            <Smartphone size={13} />
            390
          </button>
        </div>

        <div className="kw-pill-group" role="group" aria-label="工作台外壳主题">
          <button
            type="button"
            className="kw-pill-btn"
            aria-pressed={theme === 'dark'}
            onClick={onToggleTheme}
            title="切换工作台外壳主题（宣纸 / 墨夜）"
          >
            {theme === 'light' ? <Sun size={13} /> : <Moon size={13} />}
            {theme === 'light' ? '宣纸' : '墨夜'}
          </button>
        </div>
        <div className="kw-pill-group" role="group" aria-label="预览环境模拟">
          <button
            type="button"
            className="kw-pill-btn"
            aria-pressed={reducedMotion}
            onClick={onToggleReducedMotion}
            title="模拟 prefers-reduced-motion: reduce"
          >
            <ZapOff size={13} />
            减动效
          </button>
          <button
            type="button"
            className="kw-pill-btn"
            aria-pressed={lowGpu}
            onClick={onToggleLowGpu}
            title="模拟低 GPU / WebGL 2D 矢量降级"
          >
            <Cpu size={13} />
            Low GPU
          </button>
        </div>
      </div>

      {/* 右区：紧凑两轴状态芯片（含 admission Tooltip）+ 实机证伪 + 导出 */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          className="kw-axis-trigger"
          data-testid="admission-badge"
          title={admissionMeta.summary}
          aria-label={`打开实机门禁详情：${admissionMeta.summary}`}
          onClick={onOpenGates}
        >
          <span
            className={engineeringBadgeClass(engineering)}
            data-testid="kw-engineering-badge"
            title={`工程轴：${engineering} · ${admissionMeta.summary}`}
          >
            {engineering === 'PASS' ? <ShieldCheck size={11} /> : <ShieldAlert size={11} />}
            <span>ENG: {engineering}</span>
          </span>
          <span
            className={visualBadgeClass(visual)}
            data-testid="kw-visual-badge"
            title={`视觉轴：${visual} · ${admissionMeta.summary}`}
          >
            {visual === 'SIGNED_OFF' ? (
              <ShieldCheck size={11} />
            ) : visual === 'REJECTED' ? (
              <ShieldAlert size={11} />
            ) : (
              <ShieldQuestion size={11} />
            )}
            <span>VIS: {visual}</span>
          </span>
        </button>

        <button
          type="button"
          className="kw-btn kw-btn-primary"
          disabled={isVerifying || mode !== 'projects'}
          onClick={onRunVerify}
          title={`使用策略 ${POLICY_LABELS[selectedPolicyId] ?? selectedPolicyId} 执行实机证伪`}
        >
          <Sparkles size={13} />
          {isVerifying ? '证伪中…' : '实机证伪'}
        </button>

        <button
          type="button"
          className="kw-btn"
          onClick={onOpenExport}
          title="打开假设台账与源码 / HTML 导出"
        >
          <Download size={13} />
          导出
        </button>
      </div>
    </header>
  );
}
