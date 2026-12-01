import {
  PHYSICS_PRESETS,
  type AssumptionRecord,
  type ComponentManifest,
  type EUContractGraph,
  type EUContractNode,
  type FalsificationTarget,
  type ParamValue,
  type PhysicsPresetId,
  type RuleVerdict,
  type ScopedProofWitness,
  type SparseDeltaLedger,
} from '@kaiwu/core-contracts';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Code2,
  Download,
  FileCode2,
  HelpCircle,
  Lock,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import type { ExportArtifactDto } from '../lib/api-client.js';
import { copyTextToClipboard, triggerFileDownload } from '../lib/export-utils.js';
import type { WorkbenchMode } from './TopBar.js';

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
  latestWitness: ScopedProofWitness | null;
  isVerifying: boolean;
  onRunVerify: () => void;
  isManagingAssumptions: boolean;
  onManageAssumption: (action: 'confirm' | 'confirm_all' | 'reset', assumptionId?: string) => void;
  exportResult: ExportArtifactDto | null;
  isExporting: boolean;
  onRunExport: (target: 'react-source' | 'single-file-html') => void;
}

const FALSIFICATION_META: Record<
  FalsificationTarget,
  { label: string; guidance: string }
> = {
  implementation_conformance: {
    label: '产物实现偏离契约',
    guidance: '检查受影响 EU 节点的布局、样式 Token 或交互状态机实现并修复。',
  },
  rule_applicability: {
    label: '规则适用边界冲突',
    guidance: '复核该节点的角色声明与当前 DomainPack 的激活边界是否一致。',
  },
  empirical_rule_claim: {
    label: '经验规则阈值冲突',
    guidance: '对照实测指标复核领域规则阈值与美学配方护栏。',
  },
  evaluator_behavior: {
    label: '观测探针缺失或未接入',
    guidance: '确认独立 Playwright 证伪子进程已挂载并执行全部必检探针。',
  },
  input_assumption: {
    label: '输入前提假设或未决区阻断',
    guidance: '补齐缺失观测或在“假设与源码”页签核验并签认前提假设。',
  },
};

function verdictBadgeClass(verdict: RuleVerdict): string {
  if (verdict === 'PASS') return 'kw-badge kw-badge-pass';
  if (verdict === 'FAIL') return 'kw-badge kw-badge-fail';
  if (verdict === 'UNKNOWN') return 'kw-badge kw-badge-warn';
  return 'kw-badge kw-badge-muted';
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
    isVerifying,
    onRunVerify,
    isManagingAssumptions,
    onManageAssumption,
    exportResult,
    isExporting,
    onRunExport,
  } = props;

  const [exportTarget, setExportTarget] = useState<'react-source' | 'single-file-html'>('react-source');
  const [selectedFileIndex, setSelectedFileIndex] = useState<number>(0);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const isLockedNode = mode === 'projects' && selectedNode?.mutable === 'LOCKED';
  const openAssumptionsCount =
    contract?.assumptions.filter((a) => a.status === 'open').length ?? 0;

  const activeExportFile =
    exportResult?.files[selectedFileIndex] ?? exportResult?.files[0] ?? null;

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
              {/* 3 档物理手感预设 */}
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

              {/* 动态 ParamSliderSchema 控件 */}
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
                    disabled={isLockedNode || !hasUnsavedChanges || isPatching}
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
                        变更：{lastLedger.changedIds.join(', ') || '无'} · 锁定守恒：{lastLedger.preservedLockedIds.length}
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
        <div role="tabpanel" className="kw-scroll flex-1 p-3 space-y-3">
          {!latestWitness ? (
            <div className="p-3.5 rounded-[var(--kw-radius-md)] border border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--kw-fail)]">
                <AlertTriangle size={15} />
                <span>待实机证伪（BLOCKED）</span>
              </div>
              <p className="text-xs text-[var(--kw-ink-muted)] m-0 leading-relaxed">
                当前修订尚未产出绑定多哈希的 ScopedProofWitness。开物门禁严格拒绝隐式放行，请点击下方按钮触发实机证伪。
              </p>
              <button
                type="button"
                className="kw-btn kw-btn-primary w-full"
                disabled={isVerifying || mode !== 'projects'}
                onClick={onRunVerify}
              >
                {isVerifying ? '正在执行实机证伪…' : '立即执行实机证伪'}
              </button>
            </div>
          ) : (
            <>
              {/* 摘要卡片 */}
              <section className="p-2.5 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">ScopedProofWitness</span>
                  <span
                    className={`kw-badge ${
                      latestWitness.admission === 'RELEASE_READY'
                        ? 'kw-badge-pass'
                        : latestWitness.admission === 'PROVISIONAL'
                          ? 'kw-badge-warn'
                          : 'kw-badge-fail'
                    }`}
                  >
                    {latestWitness.admission}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1 text-center kw-mono text-[11px]">
                  <div className="p-1.5 rounded bg-[var(--kw-bg)] border border-[var(--kw-border)]">
                    <div className="text-[var(--kw-pass)] font-bold">{latestWitness.summary.passed}</div>
                    <div className="text-[10px] text-[var(--kw-ink-muted)]">PASS</div>
                  </div>
                  <div className="p-1.5 rounded bg-[var(--kw-bg)] border border-[var(--kw-border)]">
                    <div className="text-[var(--kw-fail)] font-bold">{latestWitness.summary.failed}</div>
                    <div className="text-[10px] text-[var(--kw-ink-muted)]">FAIL</div>
                  </div>
                  <div className="p-1.5 rounded bg-[var(--kw-bg)] border border-[var(--kw-border)]">
                    <div className="text-[var(--kw-warn)] font-bold">{latestWitness.summary.unknown}</div>
                    <div className="text-[10px] text-[var(--kw-ink-muted)]">UNK</div>
                  </div>
                  <div className="p-1.5 rounded bg-[var(--kw-bg)] border border-[var(--kw-border)]">
                    <div className="text-[var(--kw-ink-muted)] font-bold">{latestWitness.summary.notApplicable}</div>
                    <div className="text-[10px] text-[var(--kw-ink-muted)]">N/A</div>
                  </div>
                </div>

                <div className="kw-mono text-[10px] text-[var(--kw-ink-muted)] space-y-0.5 pt-1 border-t border-[var(--kw-border)] break-all">
                  <div>rev: {latestWitness.snapshotRevision} · verifier: {latestWitness.verifierRev}</div>
                  <div>contract: {latestWitness.contractHash.slice(0, 26)}…</div>
                  <div>artifact: {latestWitness.artifactHash.slice(0, 26)}…</div>
                  <div>
                    coverage: {latestWitness.coverage.measuredObligations}/{latestWitness.coverage.totalObligations}
                    {latestWitness.coverage.uncoveredObligations.length > 0
                      ? ` (缺口 ${latestWitness.coverage.uncoveredObligations.length})`
                      : ' (全覆盖)'}
                  </div>
                </div>
              </section>

              {/* 逐条四值明细与五目标归因 */}
              <section className="space-y-2">
                {latestWitness.ruleResults.map((rule) => {
                  const targetInfo = rule.falsificationTarget
                    ? FALSIFICATION_META[rule.falsificationTarget]
                    : null;
                  return (
                    <article
                      key={rule.ruleId}
                      className="p-2.5 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="kw-mono text-[11px] font-bold">{rule.ruleId}</span>
                          <span className="text-[11px] font-medium truncate">{rule.name}</span>
                        </div>
                        <span className={verdictBadgeClass(rule.verdict)}>
                          {rule.verdict === 'PASS' && <CheckCircle2 size={10} />}
                          {rule.verdict === 'FAIL' && <XCircle size={10} />}
                          {rule.verdict === 'UNKNOWN' && <HelpCircle size={10} />}
                          {rule.verdict}
                        </span>
                      </div>

                      <div className="kw-mono text-[10px] text-[var(--kw-ink-muted)]">
                        [{rule.domain}] {rule.metric}
                      </div>
                      <p className="text-[11px] text-[var(--kw-ink-muted)] m-0">{rule.detail}</p>

                      {targetInfo && (rule.verdict === 'FAIL' || rule.verdict === 'UNKNOWN') && (
                        <div
                          className="mt-1.5 p-2 rounded-[var(--kw-radius-sm)] text-[11px] border"
                          style={{
                            borderColor: 'color-mix(in srgb, var(--kw-warn) 40%, transparent)',
                            background: 'color-mix(in srgb, var(--kw-warn) 8%, transparent)',
                          }}
                        >
                          <div className="font-semibold text-[var(--kw-ink)]">
                            五目标归因：<span className="kw-mono">{rule.falsificationTarget}</span>（{targetInfo.label}）
                          </div>
                          <div className="text-[var(--kw-ink-muted)] mt-0.5">{targetInfo.guidance}</div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </section>
            </>
          )}
        </div>
      )}

      {/* Tab 3: 假设与源码 */}
      {activeTab === 'assumptions' && (
        <div role="tabpanel" className="kw-scroll flex-1 p-3 space-y-4">
          {/* 假设台账 */}
          <section className="space-y-2">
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
          </section>

          {/* 源码与单文件 HTML 导出 */}
          <section className="pt-3 border-t border-[var(--kw-border)] space-y-2">
            <div className="text-xs font-semibold flex items-center gap-1.5">
              <FileCode2 size={13} />
              <span>源码与单文件离线 HTML 导出</span>
            </div>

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

            <button
              type="button"
              className="kw-btn kw-btn-primary w-full"
              disabled={isExporting}
              onClick={() => {
                setSelectedFileIndex(0);
                onRunExport(exportTarget);
              }}
            >
              <Download size={13} />
              {isExporting ? '正在生成产物…' : `生成 ${exportTarget}`}
            </button>

            {exportResult && activeExportFile && (
              <div className="space-y-2">
                <div className="kw-mono text-[10px] text-[var(--kw-ink-muted)] break-all">
                  artifactHash: {exportResult.artifactHash.slice(0, 32)}…
                </div>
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
        </div>
      )}
    </aside>
  );
}
