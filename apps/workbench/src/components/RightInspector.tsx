import {
  PHYSICS_PRESETS,
  type ComponentManifest,
  type EUContractGraph,
  type EUContractNode,
  type ParamValue,
  type PhysicsPresetId,
  type SparseDeltaLedger,
} from '@kaiwu/core-contracts';
import { Code2, Lock, Save, ShieldCheck, Sliders } from 'lucide-react';
import type {
  EngineeringVerdict,
  ExportArtifactDto,
  KaiwuPermissions,
  PolicyId,
  TemplateFormat,
  VisualReviewDecision,
  VisualReviewStatus,
  WitnessV36,
} from '../lib/api-client.js';
import {
  InspectorAssumptionsTab,
  type Tier0FeedbackState,
} from './InspectorAssumptionsTab.js';
import { InspectorGatesTab } from './InspectorGatesTab.js';
import type { WorkbenchMode } from './TopBar.js';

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
  projectFormat: TemplateFormat;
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

export function RightInspector(props: RightInspectorProps) {
  const {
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
  } = props;

  const isLockedNode = mode === 'projects' && selectedNode?.mutable === 'LOCKED';
  const openAssumptionsCount =
    contract?.assumptions.filter((a) => a.status === 'open').length ?? 0;

  const permissionItems: Array<{
    testId: string;
    label: string;
    allowed: boolean;
    note: string;
  }> = [
    {
      testId: 'kw-perm-preview',
      label: '预览调试',
      allowed: Boolean(permissions.preview),
      note: '只读派生 · 隔离预览',
    },
    {
      testId: 'kw-perm-staging',
      label: '联调分享',
      allowed: Boolean(permissions.stagingShare),
      note: '只读派生 · 工程轴通过',
    },
    {
      testId: 'kw-perm-export',
      label: '生产导出',
      allowed: Boolean(permissions.productionExport),
      note: '只读派生 · 零未决假设',
    },
  ];

  return (
    <aside className="kw-pane-right" aria-label="右侧参数与门禁检查器">
      <div
        role="tablist"
        aria-label="检查器面板切换"
        className="grid grid-cols-3 border-b border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] shrink-0"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'params'}
          onClick={() => onTabChange('params')}
          className="flex items-center justify-center gap-1 py-2.5 text-xs font-semibold border-b-2 cursor-pointer"
          style={{
            borderColor: activeTab === 'params' ? 'var(--kw-accent)' : 'transparent',
            color: activeTab === 'params' ? 'var(--kw-ink)' : 'var(--kw-ink-muted)',
          }}
        >
          <Sliders size={13} />
          参数调优
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'gates'}
          onClick={() => onTabChange('gates')}
          className="flex items-center justify-center gap-1 py-2.5 text-xs font-semibold border-b-2 cursor-pointer"
          style={{
            borderColor: activeTab === 'gates' ? 'var(--kw-accent)' : 'transparent',
            color: activeTab === 'gates' ? 'var(--kw-ink)' : 'var(--kw-ink-muted)',
          }}
        >
          <ShieldCheck size={13} />
          实机门禁
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'assumptions'}
          onClick={() => onTabChange('assumptions')}
          className="flex items-center justify-center gap-1 py-2.5 text-xs font-semibold border-b-2 cursor-pointer"
          style={{
            borderColor: activeTab === 'assumptions' ? 'var(--kw-accent)' : 'transparent',
            color: activeTab === 'assumptions' ? 'var(--kw-ink)' : 'var(--kw-ink-muted)',
          }}
        >
          <Code2 size={13} />
          假设与源码
          {openAssumptionsCount > 0 && (
            <span className="kw-mono text-[10px] px-1 rounded-full bg-[var(--kw-warn)] text-white">
              {openAssumptionsCount}
            </span>
          )}
        </button>
      </div>

      {/* 三档只读许可栏（项目模式下常驻顶部，严禁前端伪造或改写） */}
      {mode === 'projects' && (
        <section
          aria-label="三档只读许可栏"
          className="px-3 py-2 border-b border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] space-y-1.5 shrink-0"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[var(--kw-ink)]">三档只读许可</span>
            <div className="flex items-center gap-1.5">
              {projectFormat === 'legacy-html' && (
                <span className="kw-badge kw-badge-legacy" title="v3.5 存量 HTML-only 模板格式">
                  legacy-html
                </span>
              )}
              <span className="text-[10px] text-[var(--kw-ink-muted)]">服务端派生</span>
            </div>
          </div>

          <div className="kw-perm-grid">
            {permissionItems.map((item) => (
              <div
                key={item.testId}
                data-testid={item.testId}
                className="kw-perm-card"
                title={`${item.label}：${item.allowed ? 'ALLOWED' : 'BLOCKED'}（${item.note}）`}
              >
                <div className="text-[10px] font-medium text-[var(--kw-ink-muted)] truncate">
                  {item.label}
                </div>
                <span
                  className={`kw-badge kw-perm-status ${
                    item.allowed ? 'kw-badge-pass' : 'kw-badge-fail'
                  }`}
                >
                  {item.allowed ? 'ALLOWED' : 'BLOCKED'}
                </span>
                <div className="text-[9px] text-[var(--kw-ink-muted)] truncate">{item.note}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Tab 1: 参数调优 */}
      {activeTab === 'params' && (
        <div role="tabpanel" className="kw-scroll flex-1 p-3 space-y-3">
          {mode === 'projects' && selectedNode && (
            <section className="p-2.5 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold truncate">{selectedNode.name}</span>
                <span className="kw-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--kw-bg)] border border-[var(--kw-border)]">
                  {selectedNode.level} · {selectedNode.mutable}
                </span>
              </div>
              <div className="kw-mono text-[11px] text-[var(--kw-ink-muted)] truncate">
                {selectedNode.id} · {selectedNode.role}
              </div>
              <div className="flex items-center justify-between text-[11px] text-[var(--kw-ink-muted)]">
                <span>来源：{selectedNode.epistemic.origin}</span>
                <span>校验：{selectedNode.epistemic.validation}</span>
              </div>
              {selectedNode.componentRef && (
                <div className="kw-mono text-[11px] text-[var(--kw-accent)]">
                  {selectedNode.componentRef.registryId} ({selectedNode.componentRef.variant})
                </div>
              )}
              {isLockedNode && (
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--kw-warn)] pt-1 border-t border-[var(--kw-border)]">
                  <Lock size={12} />
                  <span>LOCKED 节点受存量护栏保护，禁止提交修改。</span>
                </div>
              )}
            </section>
          )}

          {activeManifest ? (
            <>
              <section className="space-y-1.5">
                <div className="text-[11px] font-semibold text-[var(--kw-ink-muted)]">
                  物理手感预设
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['snappy', 'heavy-glass', 'silk'] as PhysicsPresetId[]).map((presetId) => {
                    const p = PHYSICS_PRESETS[presetId];
                    return (
                      <button
                        key={presetId}
                        type="button"
                        disabled={isLockedNode}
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

              <section className="space-y-2.5">
                <div className="text-[11px] font-semibold text-[var(--kw-ink-muted)]">
                  实时参数滑块 ({activeManifest.controls.length})
                </div>
                {activeManifest.controls.map((ctrl) => {
                  const rawVal = currentParams[ctrl.key] ?? ctrl.defaultValue;
                  return (
                    <div
                      key={ctrl.key}
                      className="p-2.5 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor={`param-${ctrl.key}`} className="font-medium">
                          {ctrl.label}
                        </label>
                        <span className="kw-mono text-[11px] text-[var(--kw-ink-muted)]">
                          {String(rawVal)}
                          {ctrl.unit ? ` ${ctrl.unit}` : ''}
                        </span>
                      </div>

                      {ctrl.type === 'range' && (
                        <input
                          id={`param-${ctrl.key}`}
                          type="range"
                          className="kw-range"
                          disabled={isLockedNode}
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
                          aria-checked={Boolean(rawVal)}
                          disabled={isLockedNode}
                          onClick={() => onParamChange(ctrl.key, !Boolean(rawVal))}
                          className="kw-btn w-full justify-between"
                        >
                          <span>{Boolean(rawVal) ? '已开启' : '已关闭'}</span>
                          <span className="kw-mono text-[11px]">{String(Boolean(rawVal))}</span>
                        </button>
                      )}

                      {ctrl.type === 'select' && (
                        <div className="flex flex-wrap gap-1">
                          {(ctrl.options ?? []).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              disabled={isLockedNode}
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
                    disabled={isLockedNode || !hasUnsavedChanges || isPatching || isSubmittingVisualReview}
                    onClick={onCommitPatch}
                  >
                    <Save size={13} />
                    {isPatching ? '回写契约中…' : '回写契约 (POST /patch)'}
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
          ) : (
            <div className="p-3 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-bg)] text-xs text-[var(--kw-ink-muted)]">
              当前选中节点未绑定可调参活体组件。请在左栏选择带组件的节点（如过滤数据表、磁吸 3D 文件夹或 3D 棱镜舞台），或切换至“活体组件库”调参。
            </div>
          )}
        </div>
      )}

      {/* Tab 2: 实机门禁 */}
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
          visualReview={mode === 'projects' && contract?.activeDomains.includes('visual') ? {
            projectId: contract.projectId,
            canSubmit: witnessVerifiedOffline && Boolean(latestWitness?.observationHash) &&
              latestWitness?.baseObservationTier === 'tier2_full' && !isVerifying && !isPatching &&
              latestWitness.adjudicationTier !== 'tier1_partial' && !isManagingAssumptions && !isExporting &&
              !hasUnsavedChanges && selectedPolicyId === latestWitness.policyId,
            isSubmitting: isSubmittingVisualReview,
            submit: onSubmitVisualReview,
          } : undefined}
        />
      )}

      {/* Tab 3: 假设与源码 */}
      {activeTab === 'assumptions' && (
        <InspectorAssumptionsTab
          mode={mode}
          contract={contract}
          latestWitness={latestWitness}
          projectFormat={projectFormat}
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
