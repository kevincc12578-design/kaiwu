import type { EuAssemblyDocument } from '@kaiwu/core-contracts/eu3';

interface DesignFinding {
  path: string;
  code: 'TECHNICAL_COPY' | 'REPEATED_TITLE' | 'RANGE_AS_TREND' | 'RESET_LABEL' | 'INLINE_TUTORIAL';
  suggestion: string;
}

/**
 * Small, advisory checks on declared UI copy. Never rewrite an author's content,
 * read business records, block a valid assembly, or issue visual sign-off here.
 */
export function reviewAssemblyCopy(doc: EuAssemblyDocument | null) {
  const scope = 'declared-content' as const;
  const findings: DesignFinding[] = [];
  if (!doc) return { scope, status: 'skipped', findings };

  const reviewText = (path: string, value: unknown, title?: unknown) => {
    if (typeof value !== 'string' || !value.trim()) return;
    const text = value.trim();
    if (typeof title === 'string' && text === title.trim()) {
      findings.push({ path, code: 'REPEATED_TITLE', suggestion: '副标题与标题相同，可只保留标题。' });
    } else if (/\baccount\s*\(|\b0[- ]TSX\b|⊥_[AD]|纯\s*JSON\s*装配|(?:联合|看板)验收通过/i.test(text)) {
      findings.push({ path, code: 'TECHNICAL_COPY', suggestion: '检查是否混入工程术语。技术依据可移入检查器，保留业务限制、单位和统计口径。' });
    } else if (/^(?:请)?(?:点击|点选|单击|双击|通过右上角|通过下方)/.test(text)) {
      findings.push({ path, code: 'INLINE_TUTORIAL', suggestion: '核对操作提示是否必要。保留会影响决定的条件和后果。' });
    }
  };

  const { header, metrics } = doc.support;
  reviewText('support.header.subtitle', header?.subtitle, header?.title);
  reviewText('support.header.status.label', header?.status?.label);
  if (typeof header?.secondaryActionLabel === 'string' && /同步|刷新/.test(header.secondaryActionLabel)) {
    findings.push({ path: 'support.header.secondaryActionLabel', code: 'RESET_LABEL',
      suggestion: '当前次要动作恢复筛选和排序，可写成「重置视图」。' });
  }
  doc.units.forEach(({ archetypeId, config, label }, i) => {
    if (archetypeId === 'eu.region.section') {
      reviewText(`units[${i}].config.subtitle`, config?.subtitle, config?.title ?? label);
    }
  });
  metrics?.forEach(({ delta, caption, label }, i) => {
    reviewText(`support.metrics[${i}].caption`, caption, label);
    if (typeof delta === 'string' && /^(?:包含|含|涵盖|包括|统计范围|统计口径)/.test(delta.trim()) &&
        !/增长|下降|增减|同比|环比|[+−%％]/.test(delta)) {
      findings.push({ path: `support.metrics[${i}].delta`, code: 'RANGE_AS_TREND',
        suggestion: '统计范围应跟随指标名称或口径，涨跌标志仅用于真实变化。' });
    }
  });
  return { scope, status: findings.length ? 'review' : 'no-findings', findings };
}
