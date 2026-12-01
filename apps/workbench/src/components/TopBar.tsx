import type { AdmissionStatus, ScopedProofWitness } from '@kaiwu/core-contracts';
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
import type { ProjectSummaryDto } from '../lib/api-client.js';

export type WorkbenchMode = 'projects' | 'registry';
export type ViewportPreset = '1440' | '768' | '390';

export interface TopBarProps {
  mode: WorkbenchMode;
  onModeChange: (mode: WorkbenchMode) => void;
  projects: ProjectSummaryDto[];
  selectedProjectId: string;
  onSelectProject: (projectId: string) => void;
  viewport: ViewportPreset;
  onViewportChange: (viewport: ViewportPreset) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  lowGpu: boolean;
  onToggleLowGpu: () => void;
  latestWitness: ScopedProofWitness | null;
  isVerifying: boolean;
  onRunVerify: () => void;
  onOpenExport: () => void;
}

function getAdmissionBadge(witness: ScopedProofWitness | null): {
  label: string;
  className: string;
  status: AdmissionStatus;
} {
  if (!witness) {
    return {
      label: '待实机证伪 · BLOCKED',
      className: 'kw-badge kw-badge-fail',
      status: 'BLOCKED',
    };
  }
  if (witness.admission === 'RELEASE_READY') {
    return {
      label: `准入通过 · RELEASE_READY (${witness.summary.passed}/${witness.summary.totalActive})`,
      className: 'kw-badge kw-badge-pass',
      status: 'RELEASE_READY',
    };
  }
  if (witness.admission === 'PROVISIONAL') {
    return {
      label: `有条件通过 · PROVISIONAL (${witness.summary.passed}/${witness.summary.totalActive})`,
      className: 'kw-badge kw-badge-warn',
      status: 'PROVISIONAL',
    };
  }
  return {
    label: `阻断 · BLOCKED (F:${witness.summary.failed} U:${witness.summary.unknown})`,
    className: 'kw-badge kw-badge-fail',
    status: 'BLOCKED',
  };
}

export function TopBar(props: TopBarProps) {
  const {
    mode,
    onModeChange,
    projects,
    selectedProjectId,
    onSelectProject,
    viewport,
    onViewportChange,
    theme,
    onToggleTheme,
    reducedMotion,
    onToggleReducedMotion,
    lowGpu,
    onToggleLowGpu,
    latestWitness,
    isVerifying,
    onRunVerify,
    onOpenExport,
  } = props;

  const badge = getAdmissionBadge(latestWitness);

  return (
    <header className="kw-topbar" role="banner">
      {/* 左区：品牌 + 模式切换 + 项目下拉 */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="flex items-center gap-1.5 font-semibold text-sm tracking-tight">
          <span
            aria-hidden="true"
            className="inline-block w-2.5 h-2.5 rounded-full"
            style={{ background: 'var(--kw-accent)' }}
          />
          <span>开物</span>
          <span className="kw-mono text-[11px] px-1.5 py-0.5 rounded bg-[var(--kw-bg)] border border-[var(--kw-border)] text-[var(--kw-ink-muted)]">
            v3.5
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
          <select
            aria-label="切换项目契约"
            className="kw-select max-w-[260px] truncate"
            value={selectedProjectId}
            onChange={(e) => onSelectProject(e.target.value)}
          >
            {(() => {
              const ORIGINAL_FLAGSHIP_IDS = new Set([
                'v34-defined-aurora',
                'flagship-kevin-fde',
                'flagship-veltrix-revenue',
                'flagship-talmo-studio',
                'flagship-edith-monitor',
                'flagship-quadrupole-field',
                'flagship-kinetic-loaders-18',
                'flagship-atelier-os',
                'flagship-kinetix-studio',
                'flagship-spatial-editorial',
              ]);
              const CLASSIC_FLAGSHIP_IDS = new Set([
                'v34-code-xr',
                'v34-haven-admin',
                'v34-refract-crm',
                'flagship-scrolltide-3d',
                'v34-ui-moments-36',
              ]);
              const ALL_FLAGSHIP_IDS = new Set([
                ...ORIGINAL_FLAGSHIP_IDS,
                ...CLASSIC_FLAGSHIP_IDS,
              ]);
              const KIT_MATRIX_IDS = new Set([
                'v34-data-charts-12',
                'v34-live-activities',
              ]);
              const originalFlagships = projects.filter((p) => ORIGINAL_FLAGSHIP_IDS.has(p.projectId));
              const classicFlagships = projects.filter((p) => CLASSIC_FLAGSHIP_IDS.has(p.projectId));
              const v34Apps = projects.filter(
                (p) => !ALL_FLAGSHIP_IDS.has(p.projectId) && p.projectId.startsWith('v34-') && p.primaryBranch === 'APP_WORKBENCH',
              );
              const v34Kits = projects.filter((p) => !ALL_FLAGSHIP_IDS.has(p.projectId) && KIT_MATRIX_IDS.has(p.projectId));
              const v34Sites = projects.filter(
                (p) => !ALL_FLAGSHIP_IDS.has(p.projectId) && p.projectId.startsWith('v34-') && p.primaryBranch === 'NARRATIVE_SITE' && !KIT_MATRIX_IDS.has(p.projectId),
              );
              const others = projects.filter((p) => !ALL_FLAGSHIP_IDS.has(p.projectId) && !p.projectId.startsWith('v34-'));
              const groups = [
                { label: `开物 v3.5 旗舰 (${originalFlagships.length})`, items: originalFlagships },
                { label: `动效标杆旗舰 (${classicFlagships.length})`, items: classicFlagships },
                { label: `应用工作台与 HUD (${v34Apps.length})`, items: v34Apps },
                { label: `品牌叙事与创意展陈 (${v34Sites.length})`, items: v34Sites },
                { label: `微交互组件矩阵 (${v34Kits.length})`, items: v34Kits },
                { label: `其他项目 (${others.length})`, items: others },
              ].filter((g) => g.items.length > 0);
              return groups.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.items.map((p) => (
                    <option key={p.projectId} value={p.projectId}>
                      {p.title} ({p.revision})
                    </option>
                  ))}
                </optgroup>
              ));
            })()}
          </select>
        )}
      </div>

      {/* 中区：视口断点切换 + 环境模拟开关 */}
      <div className="flex items-center gap-2 shrink-0">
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

        <div className="kw-pill-group" role="group" aria-label="运行时环境模拟">
          <button
            type="button"
            className="kw-pill-btn"
            aria-pressed={theme === 'dark'}
            onClick={onToggleTheme}
            title="切换宣纸浅色 / 炭墨深色"
          >
            {theme === 'light' ? <Sun size={13} /> : <Moon size={13} />}
            {theme === 'light' ? '宣纸' : '炭墨'}
          </button>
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

      {/* 右区：诚实准入徽章 + 实机证伪 + 导出 */}
      <div className="flex items-center gap-2 shrink-0">
        <span className={badge.className} data-testid="admission-badge" title="严格由 ScopedProofWitness 决定">
          {badge.status === 'RELEASE_READY' && <ShieldCheck size={13} />}
          {badge.status === 'PROVISIONAL' && <ShieldQuestion size={13} />}
          {badge.status === 'BLOCKED' && <ShieldAlert size={13} />}
          <span>{badge.label}</span>
        </span>

        <button
          type="button"
          className="kw-btn kw-btn-primary"
          disabled={isVerifying || mode !== 'projects'}
          onClick={onRunVerify}
        >
          <Sparkles size={13} />
          {isVerifying ? '证伪中…' : '实机证伪'}
        </button>

        <button type="button" className="kw-btn" onClick={onOpenExport}>
          <Download size={13} />
          导出源码 / HTML
        </button>
      </div>
    </header>
  );
}
