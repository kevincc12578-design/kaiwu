import type { FalsificationTarget, RuleVerdict } from '@kaiwu/core-contracts';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import type {
  AdjudicationTier,
  EngineeringVerdict,
  PolicyId,
  VisualReviewDecision,
  VisualReviewStatus,
  WitnessV36,
} from '../lib/api-client.js';
import type { WorkbenchMode } from './TopBar.js';

export interface InspectorGatesTabProps {
  mode: WorkbenchMode;
  latestWitness: WitnessV36 | null;
  witnessVerifiedOffline: boolean;
  selectedPolicyId: PolicyId;
  trustRootKeyId: string | null;
  engineering: EngineeringVerdict;
  visual: VisualReviewStatus;
  isVerifying: boolean;
  onRunVerify: () => void;
  visualReview?: {
    projectId: string;
    canSubmit: boolean;
    isSubmitting: boolean;
    submit: (status: VisualReviewDecision, reviewer: string, notes: string) => void;
  };
}

const FALSIFICATION_META: Record<FalsificationTarget, { label: string; guidance: string }> = {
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

const VERDICT_BADGE_CLASS: Record<RuleVerdict, string> = {
  PASS: 'kw-badge kw-badge-pass',
  FAIL: 'kw-badge kw-badge-fail',
  UNKNOWN: 'kw-badge kw-badge-warn',
  NOT_APPLICABLE: 'kw-badge kw-badge-muted',
};

const TIER_LABELS: Record<AdjudicationTier, string> = {
  tier0_readjudicate: 'Tier 0 审批重裁',
  tier1_partial: 'Tier 1 局部重裁',
  tier2_full: 'Tier 2 全量实测',
};

const VISUAL_RULE_LABELS = [
  ['V-01', '构图预算'],
  ['V-02', '文本对比度'],
  ['V-03', '裁切与控件可见性'],
] as const;

function visualToRuleVerdict(visual: VisualReviewStatus): RuleVerdict {
  return visual === 'SIGNED_OFF' ? 'PASS' : visual === 'REJECTED' ? 'FAIL' : 'UNKNOWN';
}

function shortHash(value: string | null | undefined, len = 24): string {
  if (!value) return '—';
  return value.length > len ? `${value.slice(0, len)}…` : value;
}

function VisualSignoffPanel({
  visual,
  witness,
  canSubmit,
  isSubmitting,
  submit,
}: Omit<NonNullable<InspectorGatesTabProps['visualReview']>, 'projectId'> & {
  visual: VisualReviewStatus;
  witness: WitnessV36 | null;
}) {
  const [reviewer, setReviewer] = useState('');
  const [notes, setNotes] = useState('');
  const review = witness?.visualReview;
  const disabled = !canSubmit || isSubmitting || !reviewer.trim();
  const fieldClass =
    'w-full rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-bg)] px-2 py-1.5 text-xs text-[var(--kw-ink)]';

  return (
    <section
      data-testid="kw-visual-signoff-panel"
      aria-label="视觉审图签收"
      aria-busy={isSubmitting}
      className="p-2.5 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-xs font-semibold">视觉审图签收</h3>
        <span className={VERDICT_BADGE_CLASS[visualToRuleVerdict(visual)]}>VIS: {visual}</span>
      </div>
      <p className="m-0 text-[11px] leading-relaxed text-[var(--kw-ink-muted)]">
        工程门禁（ENG）与视觉签收（VIS）彼此独立，视觉签收永不替代工程实测。
      </p>
      <ul className="m-0 list-none p-0 text-[11px] divide-y divide-[var(--kw-border)]">
        {VISUAL_RULE_LABELS.map(([id, label]) => {
          const rule = witness?.ruleResults.find((item) => item.ruleId === id);
          const verdict = rule?.verdict ?? 'UNKNOWN';
          return (
            <li key={id} className="flex items-center justify-between gap-2 py-1" title={rule?.detail}>
              <span>
                <span className="kw-mono">{id}</span> · {label}
              </span>
              <span className={VERDICT_BADGE_CLASS[verdict]}>{verdict}</span>
            </li>
          );
        })}
      </ul>
      {review && (
        <div className="border-t border-[var(--kw-border)] pt-2 text-[11px] text-[var(--kw-ink-muted)] break-words space-y-0.5">
          <div>
            {review.reviewer} ·{' '}
            <time dateTime={review.reviewedAt}>{new Date(review.reviewedAt).toLocaleString()}</time>
          </div>
          {review.notes && <p className="m-0 whitespace-pre-wrap">{review.notes}</p>}
        </div>
      )}
      <label className="block space-y-1 text-[11px]">
        <span>审核人</span>
        <input
          className={fieldClass}
          type="text"
          name="reviewer"
          value={reviewer}
          maxLength={64}
          disabled={isSubmitting}
          onChange={(e) => setReviewer(e.target.value)}
        />
      </label>
      <label className="block space-y-1 text-[11px]">
        <span>审核备注</span>
        <textarea
          className={fieldClass}
          name="notes"
          value={notes}
          maxLength={500}
          rows={2}
          disabled={isSubmitting}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          data-testid="kw-visual-signoff-approve"
          className="kw-btn justify-center"
          disabled={disabled}
          onClick={() => submit('SIGNED_OFF', reviewer.trim(), notes.trim())}
        >
          签收通过
        </button>
        <button
          type="button"
          data-testid="kw-visual-signoff-reject"
          className="kw-btn justify-center"
          disabled={disabled}
          onClick={() => submit('REJECTED', reviewer.trim(), notes.trim())}
        >
          打回精修
        </button>
      </div>
    </section>
  );
}

export function InspectorGatesTab({
  mode,
  latestWitness,
  witnessVerifiedOffline,
  selectedPolicyId,
  trustRootKeyId,
  engineering,
  visual,
  isVerifying,
  onRunVerify,
  visualReview,
}: InspectorGatesTabProps) {
  const [showHashes, setShowHashes] = useState(false);
  const effectivePolicyId = latestWitness?.policyId ?? selectedPolicyId;
  const policyOutdated = Boolean(
    latestWitness?.policyId && latestWitness.policyId !== selectedPolicyId,
  );
  const isSignatureVerified = Boolean(latestWitness && witnessVerifiedOffline);
  const activeKeyId =
    latestWitness?.collectorAttestation?.keyId ??
    latestWitness?.witnessAttestation?.keyId ??
    trustRootKeyId;

  const summaryCells = latestWitness
    ? ([
        [latestWitness.summary.passed, 'PASS', 'text-[var(--kw-pass)]'],
        [latestWitness.summary.failed, 'FAIL', 'text-[var(--kw-fail)]'],
        [latestWitness.summary.unknown, 'UNK', 'text-[var(--kw-warn)]'],
        [latestWitness.summary.notApplicable, 'N/A', 'text-[var(--kw-ink-muted)]'],
      ] as const)
    : [];

  return (
    <div role="tabpanel" className="kw-scroll flex-1 p-3 space-y-3">
      <section aria-label="可信验签与策略元信息" className="kw-meta-bar space-y-2">
        <div className="flex items-center justify-between gap-1.5 flex-wrap">
          <span
            data-testid="kw-witness-signature-badge"
            className={`kw-badge ${isSignatureVerified ? 'kw-badge-pass' : 'kw-badge-fail'}`}
          >
            {isSignatureVerified ? <ShieldCheck size={11} /> : <ShieldAlert size={11} />}
            <span>{isSignatureVerified ? 'Ed25519 离线验签通过' : '未签名 / 验签失败'}</span>
          </span>

          <span className="kw-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--kw-bg)] border border-[var(--kw-border)] text-[var(--kw-ink-muted)]">
            {latestWitness?.adjudicationTier
              ? TIER_LABELS[latestWitness.adjudicationTier]
              : '待实机裁决'}
          </span>
        </div>

        <div className="kw-mono text-[10px] text-[var(--kw-ink-muted)] space-y-0.5 break-all">
          <div className="flex items-center justify-between gap-2">
            <span>policyId</span>
            <span className="text-[var(--kw-ink)] font-semibold">{effectivePolicyId}</span>
          </div>
          {latestWitness?.reusedObservationFromRev && (
            <div className="flex items-center justify-between gap-2">
              <span>reusedObservationFromRev</span>
              <span className="text-[var(--kw-pass)] font-semibold">
                {latestWitness.reusedObservationFromRev}
              </span>
            </div>
          )}
          <button
            type="button"
            className="kw-btn py-0.5 px-1.5 text-[10px] mt-1"
            aria-expanded={showHashes}
            onClick={() => setShowHashes((v) => !v)}
          >
            {showHashes ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
            <span>{showHashes ? '收起签章与哈希指纹' : '展开签章与哈希指纹'}</span>
          </button>
          {showHashes && (
            <div className="pt-1 space-y-0.5 border-t border-[var(--kw-border)]">
              <div className="flex items-center justify-between gap-2">
                <span>ruleSetRev</span>
                <span
                  className="text-[var(--kw-ink)] truncate max-w-[190px]"
                  title={latestWitness?.ruleSetRev ?? '未产出'}
                >
                  {shortHash(latestWitness?.ruleSetRev, 22)}
                </span>
              </div>
              {activeKeyId && (
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1">
                    <KeyRound size={10} />
                    keyId
                  </span>
                  <span className="text-[var(--kw-ink)] truncate max-w-[180px]" title={activeKeyId}>
                    {shortHash(activeKeyId, 20)}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {policyOutdated && (
          <div className="kw-honest-notice text-[11px] flex items-center justify-between gap-2">
            <span>已切换至 {selectedPolicyId}，需重新证伪。</span>
            <button
              type="button"
              className="kw-btn py-0.5 px-2 text-[10px] shrink-0"
              disabled={isVerifying || mode !== 'projects'}
              onClick={onRunVerify}
            >
              重验
            </button>
          </div>
        )}
      </section>

      {visualReview && (
        <VisualSignoffPanel
          key={visualReview.projectId}
          {...visualReview}
          visual={visual}
          witness={latestWitness}
        />
      )}

      {!latestWitness ? (
        <div className="p-3.5 rounded-[var(--kw-radius-md)] border border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--kw-fail)]">
            <AlertTriangle size={15} />
            <span>待实机证伪（BLOCKED）</span>
          </div>
          <p className="text-xs text-[var(--kw-ink-muted)] m-0 leading-relaxed">
            当前修订尚未产出绑定 Ed25519 信任根签名的 ScopedProofWitness。开物门禁严格拒绝隐式放行，将按策略{' '}
            <span className="kw-mono text-[var(--kw-ink)]">{selectedPolicyId}</span> 执行实机证伪。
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
          <section className="p-2.5 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] space-y-2">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-xs font-semibold">ScopedProofWitness</span>
              <span
                className={`kw-badge ${
                  latestWitness.admission === 'RELEASE_READY'
                    ? 'kw-badge-pass'
                    : latestWitness.admission === 'PROVISIONAL'
                      ? 'kw-badge-warn'
                      : 'kw-badge-fail'
                }`}
                title="兼容投影（由两轴状态派生）"
              >
                {latestWitness.admission}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`kw-badge kw-mono text-[10px] ${
                  engineering === 'PASS' ? 'kw-badge-pass' : 'kw-badge-fail'
                }`}
              >
                ENG: {engineering}
              </span>
              <span
                className={`${VERDICT_BADGE_CLASS[visualToRuleVerdict(visual)]} kw-mono text-[10px]`}
              >
                VIS: {visual}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1 text-center kw-mono text-[11px]">
              {summaryCells.map(([val, label, colorClass]) => (
                <div
                  key={label}
                  className="p-1.5 rounded bg-[var(--kw-bg)] border border-[var(--kw-border)]"
                >
                  <div className={`${colorClass} font-bold`}>{val}</div>
                  <div className="text-[10px] text-[var(--kw-ink-muted)]">{label}</div>
                </div>
              ))}
            </div>

            <div className="kw-mono text-[10px] text-[var(--kw-ink-muted)] space-y-0.5 pt-1 border-t border-[var(--kw-border)] break-all">
              <div>
                rev: {latestWitness.snapshotRevision} · coverage:{' '}
                {latestWitness.coverage.measuredObligations}/
                {latestWitness.coverage.totalObligations}
                {latestWitness.coverage.uncoveredObligations.length > 0
                  ? ` (缺口 ${latestWitness.coverage.uncoveredObligations.length})`
                  : ' (全覆盖)'}
              </div>
              {showHashes && (
                <>
                  <div>verifier: {latestWitness.verifierRev}</div>
                  <div>contract: {shortHash(latestWitness.contractHash, 26)}</div>
                  <div>artifact: {shortHash(latestWitness.artifactHash, 26)}</div>
                  {latestWitness.observationHash && (
                    <div>observation: {shortHash(latestWitness.observationHash, 26)}</div>
                  )}
                  {latestWitness.visualContractHash && (
                    <div>visualHash: {shortHash(latestWitness.visualContractHash, 26)}</div>
                  )}
                </>
              )}
            </div>
          </section>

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
                    <span className={VERDICT_BADGE_CLASS[rule.verdict]}>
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
                        background: 'var(--kw-warn-bg)',
                      }}
                    >
                      <div className="font-semibold text-[var(--kw-ink)]">
                        五目标归因：<span className="kw-mono">{rule.falsificationTarget}</span>（
                        {targetInfo.label}）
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
  );
}
