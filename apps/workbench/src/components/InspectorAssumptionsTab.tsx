import type { AdmissionStatus, AssumptionRecord, EUContractGraph } from '@kaiwu/core-contracts';
import {
  AlertTriangle,
  Check,
  ClipboardCopy,
  Download,
  ExternalLink,
  FileCode2,
  Info,
  RotateCcw,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import type {
  ExportArtifactDto,
  KaiwuPermissions,
  TemplateFormat,
  WitnessV36,
} from '../lib/api-client.js';
import { copyTextToClipboard, triggerFileDownload } from '../lib/export-utils.js';
import { useOptionalShellHost } from '../lib/pending-changeset.js';
import { createSourceArchive } from '../lib/source-archive.js';
import type { WorkbenchMode } from './TopBar.js';

export interface Tier0FeedbackState {
  issuedAt: string;
  reusedObservationFromRev: string | null;
  admission: AdmissionStatus;
  productionExport: boolean;
}

export interface InspectorAssumptionsTabProps {
  mode: WorkbenchMode;
  contract: EUContractGraph | null;
  latestWitness: WitnessV36 | null;
  projectFormat: TemplateFormat;
  permissions: KaiwuPermissions;
  tier0Feedback: Tier0FeedbackState | null;
  openAssumptionsCount: number;
  isManagingAssumptions: boolean;
  onManageAssumption: (action: 'confirm' | 'confirm_all' | 'reset', assumptionId?: string) => void;
  exportResult: ExportArtifactDto | null;
  isExporting: boolean;
  onRunExport: (target: 'react-source' | 'single-file-html') => void;
}

function shortHash(value: string | null | undefined, len = 32): string {
  if (!value) return '—';
  return value.length > len ? `${value.slice(0, len)}…` : value;
}

export function InspectorAssumptionsTab(props: InspectorAssumptionsTabProps) {
  const {
    mode,
    contract,
    latestWitness,
    projectFormat,
    permissions,
    tier0Feedback,
    openAssumptionsCount,
    isManagingAssumptions,
    onManageAssumption,
    exportResult,
    isExporting,
    onRunExport,
  } = props;

  const shellHost = useOptionalShellHost();
  const [exportTarget, setExportTarget] = useState<'react-source' | 'single-file-html'>(
    'react-source',
  );
  const [selectedFileIndex, setSelectedFileIndex] = useState<number>(0);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [packing, setPacking] = useState(false);
  const [archiveError, setArchiveError] = useState('');

  const activeExportFile =
    exportResult?.files[selectedFileIndex] ?? exportResult?.files[0] ?? null;
  const productionBlocked = mode === 'projects' && projectFormat === 'v36-dual' &&
    contract?.activeDomains.includes('visual') && !permissions.productionExport;

  const showTier0Banner =
    Boolean(tier0Feedback) || latestWitness?.adjudicationTier === 'tier0_readjudicate';
  const tier0ReusedRev =
    tier0Feedback?.reusedObservationFromRev ?? latestWitness?.reusedObservationFromRev ?? null;

  const handleArchive = async () => {
    if (!exportResult || productionBlocked || packing || isExporting) return;
    setPacking(true);
    setArchiveError('');
    try {
      const scope = mode === 'registry' ? mode : projectFormat;
      const archive = await createSourceArchive(exportResult, scope);
      const filename = scope === 'registry' ? 'kaiwu-component.zip'
        : scope === 'legacy-html' ? 'kaiwu-scaffold.zip' : 'kaiwu-source.zip';
      triggerFileDownload(filename, archive);
    } catch (error) {
      setArchiveError(error instanceof Error ? error.message : '源码打包失败');
    } finally {
      setPacking(false);
    }
  };

  const handleCopy = async () => {
    if (!activeExportFile) return;
    const ok = await copyTextToClipboard(activeExportFile.content);
    if (ok) {
      setCopiedPath(activeExportFile.path);
      setTimeout(() => setCopiedPath(null), 1600);
    }
  };

  const handleDownload = () => {
    if (!activeExportFile) return;
    const filename = activeExportFile.path.split('/').pop() || 'kaiwu-export.txt';
    const mime = filename.endsWith('.html')
      ? 'text/html;charset=utf-8'
      : 'text/plain;charset=utf-8';
    triggerFileDownload(filename, activeExportFile.content, mime);
  };

  return (
    <div role="tabpanel" className="kw-scroll flex-1 p-3 space-y-4">
      {/* Tier 0 审批重裁即时生效反馈条 */}
      {showTier0Banner && (
        <div role="status" data-testid="kw-tier0-feedback" className="kw-tier0-banner space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--kw-pass)]">
            <Zap size={12} />
            <span>已基于既有签名观测完成 Tier 0 重新裁决（0 次浏览器重启）</span>
          </div>
          <div className="kw-mono text-[10px] text-[var(--kw-ink-muted)]">
            投影 {tier0Feedback?.admission ?? latestWitness?.admission ?? 'BLOCKED'} · 生产导出{' '}
            {permissions.productionExport ? 'ALLOWED' : 'BLOCKED'}
            {tier0ReusedRev ? ` · 复用观测 ${tier0ReusedRev}` : ''}
          </div>
        </div>
      )}

      {/* 假设台账 */}
      {mode === 'projects' && <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold">
            假设台账 ({contract?.assumptions.length ?? 0})
          </span>
          {contract && contract.assumptions.length > 0 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="kw-btn py-1 px-2 text-[11px]"
                disabled={isManagingAssumptions || openAssumptionsCount === 0}
                onClick={() => onManageAssumption('confirm_all')}
              >
                <Check size={11} />
                全签
              </button>
              <button
                type="button"
                className="kw-btn py-1 px-2 text-[11px]"
                disabled={isManagingAssumptions}
                onClick={() => onManageAssumption('reset')}
              >
                <RotateCcw size={11} />
                重置
              </button>
            </div>
          )}
        </div>

        {contract && contract.assumptions.length > 0 ? (
          contract.assumptions.map((asm: AssumptionRecord) => (
            <article
              key={asm.assumptionId}
              className="p-2.5 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">{asm.title}</span>
                <span
                  className={`kw-badge ${
                    asm.status === 'confirmed' ? 'kw-badge-pass' : 'kw-badge-warn'
                  }`}
                >
                  {asm.status}
                </span>
              </div>
              <div className="kw-mono text-[10px] text-[var(--kw-ink-muted)]">
                {asm.euId} · 规则 {asm.boundRuleId} · 绑定修订 {asm.boundSnapshotRev}
              </div>
              <p className="text-[11px] m-0">{asm.assumedValue}</p>
              <p className="text-[11px] text-[var(--kw-ink-muted)] m-0">
                证据缺口：{asm.evidenceGap}
              </p>
              <div className="flex justify-end pt-1">
                {asm.status === 'open' ? (
                  <button
                    type="button"
                    className="kw-btn kw-btn-primary py-1 px-2 text-[11px]"
                    disabled={isManagingAssumptions}
                    onClick={() => onManageAssumption('confirm', asm.assumptionId)}
                  >
                    <Check size={11} />
                    绑定当前修订签认
                  </button>
                ) : (
                  <button
                    type="button"
                    className="kw-btn py-1 px-2 text-[11px]"
                    disabled={isManagingAssumptions}
                    onClick={() => onManageAssumption('reset', asm.assumptionId)}
                  >
                    <RotateCcw size={11} />
                    撤销签认
                  </button>
                )}
              </div>
            </article>
          ))
        ) : (
          <div className="p-2.5 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-bg)] text-[11px] text-[var(--kw-ink-muted)]">
            当前项目无未决前提假设。
          </div>
        )}
      </section>}

      {/* 源码与单文件 HTML 导出 */}
      <section className="pt-3 border-t border-[var(--kw-border)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold flex items-center gap-1.5">
            <FileCode2 size={13} />
            <span>源码与单文件离线 HTML 导出</span>
          </div>
          {mode === 'projects' && (
            <span
              className={`kw-badge kw-mono text-[10px] ${
                permissions.productionExport ? 'kw-badge-pass' : 'kw-badge-fail'
              }`}
              title="由服务端 Witness 只读派生的生产导出许可"
            >
              {permissions.productionExport ? '导出放行' : '生产阻断'}
            </span>
          )}
        </div>

        {mode === 'projects' && !permissions.productionExport && (
          <div
            className="p-2 rounded-[var(--kw-radius-sm)] border text-[11px] flex items-start gap-1.5"
            style={{
              borderColor: 'color-mix(in srgb, var(--kw-fail) 35%, transparent)',
              background: 'var(--kw-fail-bg)',
              color: 'var(--kw-fail)',
            }}
          >
            <AlertTriangle size={13} className="shrink-0 mt-0.5" />
            <span>
              {productionBlocked
                ? '生产导出许可为 BLOCKED。请检查工程门禁、视觉签收与假设状态。'
                : '生产导出许可当前为 BLOCKED：请先通过实机证伪并完成全部前提假设签认，当前生成产物仅限本地检查。'}
            </span>
          </div>
        )}

        <div className="kw-pill-group w-full grid grid-cols-2">
          <button
            type="button"
            className="kw-pill-btn justify-center"
            aria-pressed={exportTarget === 'react-source'}
            onClick={() => setExportTarget('react-source')}
          >
            React 19 源码
          </button>
          <button
            type="button"
            className="kw-pill-btn justify-center"
            aria-pressed={exportTarget === 'single-file-html'}
            onClick={() => setExportTarget('single-file-html')}
          >
            单文件 HTML
          </button>
        </div>

        {mode === 'projects' &&
          projectFormat === 'legacy-html' &&
          exportTarget === 'react-source' && (
            <div
              data-testid="kw-legacy-react-notice"
              className="kw-honest-notice text-[11px] flex items-start gap-1.5"
            >
              <Info size={13} className="shrink-0 mt-0.5 text-[var(--kw-warn)]" />
              <span>
                当前项目为 v3.5 存量 legacy-html 模板（HTML-only），React 导出将输出契约骨架而非原样迁移源码
              </span>
            </div>
          )}

        <button
          type="button"
          className="kw-btn kw-btn-primary w-full"
          disabled={isExporting || productionBlocked}
          title={
            productionBlocked ? '生产导出许可为 BLOCKED'
              : mode === 'projects' && !permissions.productionExport
              ? '生产导出许可当前为 BLOCKED，点击可拉取契约检查产物'
              : `生成 ${exportTarget}`
          }
          onClick={() => {
            setSelectedFileIndex(0);
            setArchiveError('');
            onRunExport(exportTarget);
          }}
        >
          <Download size={13} />
          {isExporting
            ? '正在生成产物…'
            : mode === 'projects' && !permissions.productionExport
              ? `生成 ${exportTarget}（生产许可 BLOCKED）`
              : `生成 ${exportTarget}`}
        </button>

        {!productionBlocked && exportResult && activeExportFile &&
          (mode !== 'registry' || exportResult.target === exportTarget) && (
          <div className="space-y-2">
            <div className="kw-mono text-[10px] text-[var(--kw-ink-muted)] break-all">
              artifactHash: {shortHash(exportResult.artifactHash, 32)}
            </div>
            {exportResult.target === 'react-source' && (
              <>
                <button
                  type="button"
                  data-testid="kw37-export-source"
                  className="kw-btn kw-btn-primary w-full"
                  disabled={packing || isExporting}
                  onClick={handleArchive}
                >
                  <Download size={13} />
                  {packing ? '正在打包…' : mode === 'registry' ? '下载组件源码（ZIP）' : projectFormat === 'legacy-html'
                    ? '下载契约骨架（ZIP，非原站）' : '下载全部源码（ZIP）'}
                </button>
                {archiveError && <div role="alert" className="text-xs break-all">{archiveError}</div>}
              </>
            )}
            {exportResult.files.length > 1 && (
              <div className="flex flex-wrap gap-1">
                {exportResult.files.map((file, idx) => (
                  <button
                    key={file.path}
                    type="button"
                    className="kw-pill-btn kw-mono text-[10px] border border-[var(--kw-border)]"
                    aria-pressed={idx === selectedFileIndex}
                    onClick={() => setSelectedFileIndex(idx)}
                  >
                    {file.path.split('/').pop()}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <button type="button" className="kw-btn flex-1 py-1" onClick={handleCopy}>
                <ClipboardCopy size={12} />
                {copiedPath === activeExportFile.path ? '已复制' : '复制代码'}
              </button>
              <button type="button" className="kw-btn flex-1 py-1" onClick={handleDownload}>
                <Download size={12} />
                下载文件
              </button>
            </div>

            <pre className="kw-mono text-[10px] leading-relaxed p-2.5 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-bg)] overflow-x-auto max-h-56 m-0">
              <code>{activeExportFile.content.slice(0, 4000)}</code>
            </pre>
          </div>
        )}
      </section>

      {shellHost && (
        <section className="pt-3 border-t border-[var(--kw-border)] flex items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--kw-ink-muted)]">
            来源台账与错题回归已归位至治理中心
          </span>
          <button
            type="button"
            className="kw-btn py-1 px-2 text-[11px] shrink-0"
            onClick={() => shellHost.openGovernance('notebook')}
          >
            <ExternalLink size={11} />
            治理中心
          </button>
        </section>
      )}
    </div>
  );
}
