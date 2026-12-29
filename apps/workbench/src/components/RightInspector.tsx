import {
  EU3_META_SLOT_LABELS,
  PHYSICS_PRESETS,
  projectContractToEu3,
  type ComponentManifest,
  type EUContractGraph,
  type EUContractNode,
  type Eu3Projection,
  type EuAssemblyDocument,
  type EuAssemblyVerificationReport,
  type KaiwuFrozenSkinId,
  type ParamValue,
  type PhysicsPresetId,
  type SparseDeltaLedger,
} from '@kaiwu/core-contracts';
import { Code2, Lock, Save, ShieldCheck, Sliders } from 'lucide-react';
import { useMemo } from 'react';
import type {
  EngineeringVerdict,
  Eu3BaselineManifestDto,
  ExportArtifactDto,
  KaiwuPermissions,
  PolicyId,
  ProjectFormat,
  VisualReviewDecision,
  VisualReviewStatus,
  WitnessV36,
} from '../lib/api-client.js';
import { useOptionalShellHost } from '../lib/pending-changeset.js';
import {
  InspectorAssumptionsTab,
  type Tier0FeedbackState,
} from './InspectorAssumptionsTab.js';
import { InspectorGatesTab } from './InspectorGatesTab.js';
import type { WorkbenchMode } from './TopBar.js';
import { TraitCardStack } from './TraitCardStack.js';

export type { Tier0FeedbackState } from './InspectorAssumptionsTab.js';
export type InspectorTab = 'params' | 'gates' | 'assumptions';

export interface RightInspectorProps {
  mode: WorkbenchMode;
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  contract: EUContractGraph | null;
  selectedNode: EUContractNode | null;
  activeManifest: ComponentManifest | null;
  currentParams: Record<string, ParamValue>;
  hasUnsavedChanges: boolean;
  isPatching: boolean;
  lastLedger: SparseDeltaLedger | null;
  onParamChange: (key: string, value: ParamValue) => void;
  onApplyPhysicsPreset: (preset: PhysicsPresetId) => void;
  onCommitPatch: () => void;
  latestWitness: WitnessV36 | null;
  witnessVerifiedOffline: boolean;
  selectedPolicyId: PolicyId;
  trustRootKeyId: string | null;
  projectFormat: ProjectFormat;
  eu3Projection?: Eu3Projection | null;
  eu3Report?: EuAssemblyVerificationReport | null;
  assemblyDocument?: EuAssemblyDocument | null;
  previewSkin?: KaiwuFrozenSkinId;
  selectedEu3Baseline?: Eu3BaselineManifestDto | null;
  engineering: EngineeringVerdict;
  visual: VisualReviewStatus;
  permissions: KaiwuPermissions;
  tier0Feedback: Tier0FeedbackState | null;
  isVerifying: boolean;
  onRunVerify: () => void;
  isSubmittingVisualReview: boolean;
  onSubmitVisualReview: (status: VisualReviewDecision, reviewer: string, notes: string) => void;
  isManagingAssumptions: boolean;
  onManageAssumption: (action: 'confirm' | 'confirm_all' | 'reset', assumptionId?: string) => void;
  exportResult: ExportArtifactDto | null;
  isExporting: boolean;
  onRunExport: (target: 'react-source' | 'single-file-html') => void;
}

const INSPECTOR_TABS: ReadonlyArray<{
  readonly id: InspectorTab;
  readonly label: string;
  readonly Icon: typeof Sliders;
}> = [
  { id: 'params', label: '参数调优', Icon: Sliders },
  { id: 'gates', label: '实机门禁', Icon: ShieldCheck },
  { id: 'assumptions', label: '假设与源码', Icon: Code2 },
];

const PHYSICS_PRESET_IDS: readonly PhysicsPresetId[] = ['snappy', 'heavy-glass', 'silk'];

const FORMAT_PERMISSION_TITLES: Record<ProjectFormat, string> = {
  'standalone-html': 'HTML 原作仅支持预览和原件下载',
  'eu3-assembly': '服务端只读派生许可 · 当前项目为 EU 3.0 声明式装配工程 (eu3-assembly)',
  'legacy-html': '服务端只读派生许可 · 当前项目为 v3.5 legacy-html 格式',
  'v36-dual': '服务端只读派生三档许可（严禁前端伪造）',
};

export function RightInspector({
  mode,
  activeTab,
  onTabChange,
  contract,
  selectedNode,
  activeManifest,
  currentParams,
  hasUnsavedChanges,
  isPatching,
  lastLedger,
  onParamChange,
  onApplyPhysicsPreset,
  onCommitPatch,
  latestWitness,
  witnessVerifiedOffline,
  selectedPolicyId,
  trustRootKeyId,
  projectFormat,
  eu3Projection,
  eu3Report,
  assemblyDocument,
  previewSkin,
  selectedEu3Baseline,
  engineering,
  visual,
  permissions,
  tier0Feedback,
  isVerifying,
  onRunVerify,
  isSubmittingVisualReview,
  onSubmitVisualReview,
  isManagingAssumptions,
  onManageAssumption,
  exportResult,
  isExporting,
  onRunExport,
}: RightInspectorProps) {
  const shellHost = useOptionalShellHost();
  const fallbackProjection = useMemo(
    () => (contract ? projectContractToEu3(contract) : null),
    [contract],
  );
  const effectiveProjection =
    eu3Projection ?? shellHost?.activeEu3Projection ?? fallbackProjection;
  const selectedEu3TargetId =
    shellHost?.selectedEu3Eid ?? selectedNode?.id ?? effectiveProjection?.rootEid ?? null;
  const selectedAssemblyUnit = useMemo(
    () =>
      assemblyDocument && selectedEu3TargetId
        ? (assemblyDocument.units.find((u) => u.eid === selectedEu3TargetId) ?? null)
        : null,
    [assemblyDocument, selectedEu3TargetId],
  );

  const isLockedNode =
    mode === 'projects' &&
    (selectedNode?.mutable === 'LOCKED' || selectedAssemblyUnit?.mutability === 'LOCKED');
  const parametersDisabled = isLockedNode || (mode === 'projects' && isPatching);
  const lockRationaleText =
    selectedAssemblyUnit?.lockRationale?.trim() ||
    selectedNode?.contentBrief?.lockRationale?.trim() ||
    effectiveProjection?.units.find((unit) => unit.identity.eid === selectedEu3TargetId)?.traits.lockGuard?.rationale?.trim() ||
    '未提供锁定原因，请向工程负责人核实。';
  const isWorkPart = mode === 'registry' && Boolean(activeManifest?.sourceWorkId) && !selectedEu3Baseline;
  const openAssumptionsCount =
    contract?.assumptions.filter((a) => a.status === 'open').length ?? 0;

  const permissionItems = [
    ['kw-perm-preview', '预览', '预览调试', Boolean(permissions.preview), '只读派生 · 隔离预览'],
    ['kw-perm-staging', '分享', '联调分享', Boolean(permissions.stagingShare), '只读派生 · 工程轴通过'],
    ['kw-perm-export', '导出', '生产导出', Boolean(permissions.productionExport), '只读派生 · 零未决假设'],
  ] as const;

  return (
    <aside className="kw-pane-right" aria-label="右侧参数与门禁检查器">
      <div
        role="tablist"
        aria-label="检查器面板切换"
        className={`grid ${isWorkPart ? 'grid-cols-2' : 'grid-cols-3'} border-b border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] shrink-0`}
      >
        {INSPECTOR_TABS.filter(tab => !isWorkPart || tab.id !== 'gates').map(({ id, label, Icon }) => {
          const selected = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onTabChange(id)}
              className="flex items-center justify-center gap-1 py-2.5 text-xs font-semibold border-b-2 cursor-pointer"
              style={{
                borderColor: selected ? 'var(--kw-accent)' : 'transparent',
                color: selected ? 'var(--kw-ink)' : 'var(--kw-ink-muted)',
              }}
            >
              <Icon size={13} />
              {isWorkPart && id === 'assumptions' ? '源码与导出' : label}
              {id === 'assumptions' && openAssumptionsCount > 0 && (
                <span
                  className="kw-mono text-[10px] px-1 rounded-full"
                  style={{ background: 'var(--kw-state-unknown)', color: 'var(--kw-accent-ink)' }}
                >
                  {openAssumptionsCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {mode === 'projects' && (
        <section
          aria-label="三档只读许可栏"
          className="px-2 py-1 border-b border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] flex items-center gap-1 shrink-0"
          style={{ minHeight: 32, maxHeight: 36 }}
          title={FORMAT_PERMISSION_TITLES[projectFormat]}
        >
          <div className="grid grid-cols-3 gap-1 w-full min-w-0">
            {permissionItems.map(([testId, shortLabel, label, allowed, note]) => (
              <div
                key={testId}
                data-testid={testId}
                title={`${label}：${allowed ? 'ALLOWED' : 'BLOCKED'}（${note}）`}
                className="flex items-center justify-between gap-1 px-1.5 rounded-[var(--kw-radius-pill)] border min-w-0"
                style={{
                  height: 22,
                  borderColor: allowed
                    ? 'color-mix(in srgb, var(--kw-state-verified) 34%, transparent)'
                    : 'var(--kw-border)',
                  background: allowed ? 'var(--kw-state-verified-bg)' : 'var(--kw-surface)',
                }}
              >
                <span className="inline-flex items-center gap-1 min-w-0 text-[10px] font-medium text-[var(--kw-ink-muted)] truncate">
                  <span
                    aria-hidden="true"
                    className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
                    style={{
                      background: allowed ? 'var(--kw-state-verified)' : 'var(--kw-state-blocked)',
                    }}
                  />
                  <span className="truncate">{shortLabel}</span>
                </span>
                <span
                  className={projectFormat === 'eu3-assembly'
                    ? 'text-[11px] font-medium shrink-0 leading-none'
                    : 'kw-mono text-[9px] font-semibold shrink-0 leading-none'}
                  style={{ color: allowed ? 'var(--kw-state-verified)' : 'var(--kw-ink-muted)' }}
                >
                  {projectFormat === 'eu3-assembly'
                    ? (allowed ? '允许' : '受限')
                    : (allowed ? 'ALLOWED' : 'BLOCKED')}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeTab === 'params' && (
        <div role="tabpanel" className="kw-scroll flex-1 p-3 space-y-3">
          {mode === 'projects' && projectFormat === 'eu3-assembly' && eu3Report && (
            <section
              aria-label="EU 装配联合验收摘要"
              data-testid="kw-eu3-joint-verdict"
              className="p-2.5 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-[var(--kw-ink)]">装配结构校验</span>
                <span
                  className={`kw-badge ${eu3Report.ok ? 'kw-badge-pass' : 'kw-badge-fail'}`}
                  title={eu3Report.stats.verdictLabelZh}
                >
                  {eu3Report.ok ? '通过' : eu3Report.stats.verdictLabelZh}
                </span>
              </div>
              <div
                className="text-[11px] text-[var(--kw-ink-muted)]"
                title={`eu3-assembly${previewSkin ? ' · ' + previewSkin : ''}`}
              >
                {eu3Report.stats.totalUnits} 个单元 · {eu3Report.stats.totalEdges} 条关系
              </div>
              {eu3Report.stats.primaryAttribution && (
                <div className="kw-mono text-[10px] text-[var(--kw-state-blocked)]">
                  首要归因：{eu3Report.stats.primaryAttribution}（错误 {eu3Report.stats.errorCount}）
                </div>
              )}
              {eu3Report.issues.length > 0 && (
                <ul className="m-0 pl-3.5 space-y-1 text-[10.5px] text-[var(--kw-ink)]">
                  {eu3Report.issues.slice(0, 3).map((issue, idx) => (
                    <li key={`${issue.code}-${idx}`}>
                      <span className="kw-mono text-[var(--kw-state-blocked)]">
                        [{issue.attribution}]
                      </span>{' '}
                      {issue.message}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {mode === 'projects' && effectiveProjection && (
            <TraitCardStack
              projection={effectiveProjection}
              selectedEid={selectedEu3TargetId}
              maxExpanded={3}
            />
          )}

          {mode === 'projects' && projectFormat === 'legacy-html' && (
            <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] text-[10px] text-[var(--kw-ink-muted)]">
              <span>模板格式</span>
              <span className="kw-badge kw-badge-legacy" title="v3.5 存量 HTML-only 模板格式">
                legacy-html
              </span>
            </div>
          )}

          {isLockedNode && (activeManifest || !shellHost) && (
            <div
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--kw-radius-sm)] border text-[11px]"
              style={{
                color: 'var(--kw-lock-ink)',
                background: 'var(--kw-lock-bg)',
                borderColor: 'var(--kw-lock-border)',
              }}
            >
              <Lock size={12} className="shrink-0" />
              <span>已锁定，仅可查看。{lockRationaleText}</span>
            </div>
          )}

          {mode === 'registry' && selectedEu3Baseline ? (
            <section
              aria-label="EU 基线组件规格档案"
              data-testid="kw-eu3-baseline-detail"
              className="space-y-2.5"
            >
              <div className="p-2.5 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--kw-ink)]">
                    {selectedEu3Baseline.displayName}
                  </span>
                  <span className="kw-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--kw-bg)] border border-[var(--kw-border)]">
                    {selectedEu3Baseline.layer} · {EU3_META_SLOT_LABELS[selectedEu3Baseline.metaSlot]}
                  </span>
                </div>
                <div className="kw-mono text-[10px] text-[var(--kw-ink-muted)]">
                  {selectedEu3Baseline.exportName} ({selectedEu3Baseline.aliasName}) ·{' '}
                  {selectedEu3Baseline.id}
                </div>
                <p className="m-0 text-[11px] leading-relaxed text-[var(--kw-ink)]">
                  {selectedEu3Baseline.description}
                </p>
                <div className="grid grid-cols-2 gap-1 pt-1.5 border-t border-[var(--kw-border)] kw-mono text-[10px] text-[var(--kw-ink-muted)]">
                  <div>层级：{selectedEu3Baseline.defaultLevel}</div>
                  <div className="text-right">可变性：{selectedEu3Baseline.defaultMutability}</div>
                  <div className="truncate" title={selectedEu3Baseline.archetypeId ?? '—'}>
                    原型：{selectedEu3Baseline.archetypeId ?? '通用原子'}
                  </div>
                  <div className="text-right">CSS 前缀：.{selectedEu3Baseline.cssPrefix}-*</div>
                </div>
              </div>

              <div className="p-2.5 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] space-y-1.5">
                <div className="text-[11px] font-semibold text-[var(--kw-ink-muted)]">
                  适用媒介与挂载 Traits ({selectedEu3Baseline.traits.length})
                </div>
                <div className="flex flex-wrap gap-1">
                  {selectedEu3Baseline.mediaFamilies.map((fam) => (
                    <span
                      key={fam}
                      className="kw-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--kw-bg)] border border-[var(--kw-border)]"
                    >
                      {fam}
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {selectedEu3Baseline.traits.map((trait) => (
                    <span key={trait} className="kw-eu3-trait-chip kw-mono text-[10px]">
                      {trait}
                    </span>
                  ))}
                </div>
              </div>

              <div className="p-2.5 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] space-y-1">
                <div className="text-[11px] font-semibold text-[var(--kw-ink-muted)]">
                  硬质量断言 ({selectedEu3Baseline.assertions.length})
                </div>
                <ul className="m-0 pl-3.5 space-y-1 text-[11px] text-[var(--kw-ink)]">
                  {selectedEu3Baseline.assertions.map((assertion, idx) => (
                    <li key={idx}>{assertion}</li>
                  ))}
                </ul>
              </div>
            </section>
          ) : activeManifest ? (
            <>
              {activeManifest.sourceWorkId ? (
                <section className="space-y-1">
                  <h2 className="text-sm font-semibold">{activeManifest.name}</h2>
                  <p className="text-xs text-[var(--kw-ink-muted)]">{activeManifest.description.split(' · ').at(-1)}</p>
                </section>
              ) : (
              <section className="space-y-1.5">
                <div className="text-[11px] font-semibold text-[var(--kw-ink-muted)]">
                  物理手感预设
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {PHYSICS_PRESET_IDS.map((presetId) => {
                    const p = PHYSICS_PRESETS[presetId];
                    return (
                      <button
                        key={presetId}
                        type="button"
                        disabled={parametersDisabled}
                        onClick={() => onApplyPhysicsPreset(presetId)}
                        className="kw-btn flex-col py-1.5 px-1 text-[11px]"
                        title={`stiffness=${p.stiffness}, damping=${p.damping}, mass=${p.mass}`}
                      >
                        <span className="font-semibold">{presetId}</span>
                        <span className="kw-mono text-[9px] text-[var(--kw-ink-muted)]">
                          k:{p.stiffness}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
              )}

              <section className="space-y-2.5">
                <div className="text-[11px] font-semibold text-[var(--kw-ink-muted)]">
                  {activeManifest.sourceWorkId ? '组件参数' : '实时参数滑块'} ({activeManifest.controls.length})
                </div>
                {activeManifest.controls.map((ctrl) => {
                  const rawVal = currentParams[ctrl.key] ?? ctrl.defaultValue;
                  const checked = Boolean(rawVal);
                  return (
                    <div
                      key={ctrl.key}
                      className="p-2.5 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor={`param-${ctrl.key}`} className="font-medium">
                          {ctrl.label}
                        </label>
                        {(!activeManifest.sourceWorkId || ctrl.type === 'range') && (
                          <span className="kw-mono text-[11px] text-[var(--kw-ink-muted)]">
                            {String(rawVal)}{ctrl.unit ? ` ${ctrl.unit}` : ''}
                          </span>
                        )}
                      </div>

                      {ctrl.type === 'range' && (
                        <input
                          id={`param-${ctrl.key}`}
                          type="range"
                          className="kw-range"
                          disabled={parametersDisabled}
                          min={ctrl.min ?? 0}
                          max={ctrl.max ?? 100}
                          step={ctrl.step ?? 1}
                          value={Number(rawVal)}
                          onChange={(e) => onParamChange(ctrl.key, Number(e.target.value))}
                        />
                      )}

                      {ctrl.type === 'boolean' && (
                        <button
                          id={`param-${ctrl.key}`}
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          disabled={parametersDisabled}
                          onClick={() => onParamChange(ctrl.key, !checked)}
                          className="kw-btn w-full justify-between"
                        >
                          <span>{checked ? '已开启' : '已关闭'}</span>
                          {activeManifest.sourceWorkId ?
                            <span aria-hidden="true">{checked ? '●' : '○'}</span> :
                            <span className="kw-mono text-[11px]">{String(checked)}</span>}
                        </button>
                      )}

                      {ctrl.type === 'select' && (
                        <div className="flex flex-wrap gap-1" role="group" aria-label={ctrl.label}>
                          {(ctrl.options ?? []).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              disabled={parametersDisabled}
                              className="kw-pill-btn border border-[var(--kw-border)]"
                              aria-pressed={String(rawVal) === opt}
                              onClick={() => onParamChange(ctrl.key, opt)}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>

              {mode === 'projects' && selectedNode && (
                <section className="pt-2 border-t border-[var(--kw-border)] space-y-2">
                  <button
                    type="button"
                    className="kw-btn kw-btn-primary w-full py-2"
                    disabled={
                      isLockedNode || !hasUnsavedChanges || isPatching || isSubmittingVisualReview
                    }
                    onClick={onCommitPatch}
                    title="提交当前参数并生成新修订"
                  >
                    <Save size={13} />
                    {isPatching ? '检查并保存中…' : '回写契约'}
                  </button>
                  {lastLedger && (
                    <div className="p-2 rounded-[var(--kw-radius-sm)] bg-[var(--kw-bg)] border border-[var(--kw-border)] text-[11px] kw-mono space-y-0.5">
                      <div>
                        修订推进：{lastLedger.baseRevision} → {lastLedger.nextRevision}
                      </div>
                      <div className="text-[var(--kw-ink-muted)]">
                        变更：{lastLedger.changedIds.join(', ') || '无'} · 锁定守恒：
                        {lastLedger.preservedLockedIds.length}
                      </div>
                    </div>
                  )}
                </section>
              )}
            </>
          ) : mode === 'projects' && projectFormat === 'eu3-assembly' && selectedAssemblyUnit ? (
            <div className="p-2.5 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-bg)] text-[11px] space-y-1.5">
              <div className="font-semibold text-[var(--kw-ink)]">EU 装配原型规格</div>
              <div className="kw-mono text-[10px] text-[var(--kw-ink-muted)]">
                原型：{selectedAssemblyUnit.archetypeId} · 层级：{selectedAssemblyUnit.level}
                {selectedAssemblyUnit.supportKey
                  ? ` · support.${selectedAssemblyUnit.supportKey}`
                  : ''}
              </div>
              {selectedAssemblyUnit.config &&
                Object.keys(selectedAssemblyUnit.config).length > 0 && (
                  <div className="pt-1 border-t border-[var(--kw-border)] space-y-0.5 kw-mono text-[10px]">
                    {Object.entries(selectedAssemblyUnit.config).map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between gap-2">
                        <span className="text-[var(--kw-ink-muted)]">{k}</span>
                        <span className="text-[var(--kw-ink)] truncate">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                )}
            </div>
          ) : (
            <div className="p-3 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-bg)] text-xs text-[var(--kw-ink-muted)]">
              所选对象没有可调参数。
            </div>
          )}
        </div>
      )}

      {activeTab === 'gates' && (
        <InspectorGatesTab
          mode={mode}
          latestWitness={latestWitness}
          witnessVerifiedOffline={witnessVerifiedOffline}
          selectedPolicyId={selectedPolicyId}
          trustRootKeyId={trustRootKeyId}
          engineering={engineering}
          visual={visual}
          isVerifying={isVerifying}
          onRunVerify={onRunVerify}
          visualReview={
            mode === 'projects' && contract?.activeDomains.includes('visual')
              ? {
                  projectId: contract.projectId,
                  canSubmit:
                    witnessVerifiedOffline &&
                    Boolean(latestWitness?.observationHash) &&
                    latestWitness?.baseObservationTier === 'tier2_full' &&
                    !isVerifying &&
                    !isPatching &&
                    latestWitness.adjudicationTier !== 'tier1_partial' &&
                    !isManagingAssumptions &&
                    !isExporting &&
                    !hasUnsavedChanges &&
                    selectedPolicyId === latestWitness.policyId,
                  isSubmitting: isSubmittingVisualReview,
                  submit: onSubmitVisualReview,
                }
              : undefined
          }
        />
      )}

      {activeTab === 'assumptions' && (mode === 'registry' || projectFormat !== 'standalone-html') && (
        <InspectorAssumptionsTab
          mode={mode}
          contract={contract}
          latestWitness={latestWitness}
          projectFormat={projectFormat === 'legacy-html' ? 'legacy-html' : 'v36-dual'}
          permissions={permissions}
          tier0Feedback={tier0Feedback}
          openAssumptionsCount={openAssumptionsCount}
          isManagingAssumptions={isManagingAssumptions || isSubmittingVisualReview}
          onManageAssumption={onManageAssumption}
          exportResult={exportResult}
          isExporting={isExporting}
          onRunExport={onRunExport}
        />
      )}
    </aside>
  );
}
