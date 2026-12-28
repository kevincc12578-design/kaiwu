import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { verifyEuAssembly } from '@kaiwu/core-contracts/eu3';
import { EuAssemblyRenderer } from '../src/eu3-baseline/index.js';

const sample = new URL('../../../skills/kaiwu-workbench/assets/incoming-inspection.eu3.json', import.meta.url);
const fixture = () => JSON.parse(readFileSync(sample, 'utf8'));
const render = (document: ReturnType<typeof fixture>) =>
  renderToStaticMarkup(React.createElement(EuAssemblyRenderer, { document }));

// Labels, counts and units have distinct typography, but read as one value.
function ratioReading(markup: string) {
  return markup.match(/<div class="kwb-metric-note kwb-ratio-value">([\s\S]*?)<\/div>/)?.[1]
    ?.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

describe('台账组合沿用原装配契约与原始读数', () => {
  it('放行读数、锁定数和交付数量有来源，明细沿用六列与原锁定依据', () => {
    const doc = fixture();
    expect(verifyEuAssembly(doc).ok).toBe(true);
    const html = render(doc);
    expect(html).toContain('data-layout="ledger"');
    expect(html).toContain('data-formula="verified_ratio"');
    expect(html).toContain('kwb-metric-orbit');
    expect(ratioReading(html)).toBe('3 / 7 批');
    expect(html).toContain('已锁定 2 批');
    expect(html).toContain('单批最高 3,200 件');
    expect(html).toContain('涉及 640 件');
    expect(html.match(/<th\s/g)).toHaveLength(6);
    for (const row of doc.support.table.rows) expect(html).toContain(row.materialSpec);
    expect(html).toContain('kwb-ledger-cell-secondary');
    expect(html).toContain(doc.support.table.rows[0].lockRationale);
  });

  it('按原始记录计算比例，不从四舍五入的百分比反推。分母为零不绘制伪读数', () => {
    const doc = fixture();
    const table = doc.support.table;
    const first = table.rows[0];
    table.rows = Array.from({ length: 250 }, (_, i) => ({
      ...first, batchNo: 'B-' + i, tone: i < 17 ? 'verified' : 'pending', locked: false,
    }));
    const html = render(doc);
    expect(ratioReading(html)).toBe('17 / 250 批');
    expect(html).toContain('aria-valuenow="7"');
    table.rows = [];
    const empty = render(doc);
    expect(empty).toContain('暂无样本');
    expect(empty).not.toContain('kwb-metric-orbit');
    expect(empty).not.toContain('NaN');
  });

  it('零通过、全部通过和自定义字段按同一口径显示，保留业务脚注', () => {
    const doc = fixture();
    const { rows } = doc.support.table;
    const { binding } = doc.edges.find(({ binding }: { binding: { formula?: string } }) => binding?.formula === 'verified_ratio');
    binding.field = 'disposition';
    binding.matchValue = '已复核';
    doc.support.metrics[0].caption = '仅计复核通过';
    for (const row of rows) row.disposition = '待复核';
    const none = render(doc);
    expect(ratioReading(none)).toBe('0 / 7 批');
    expect(none).toContain('aria-valuenow="0"');
    expect(none).not.toContain('暂无样本');
    for (const row of rows) row.disposition = ' 已复核 ';
    const all = render(doc);
    expect(ratioReading(all)).toBe('7 / 7 批');
    expect(all).toContain('aria-valuenow="100"');
    expect(all).toContain('仅计复核通过');
  });

  it('显式进度和自动图标、数量图只使用一个图形位置', () => {
    const doc = fixture();
    for (const metric of doc.support.metrics.slice(1)) metric.progress = 45;
    const html = render(doc);
    expect(html.match(/role="progressbar"/g)).toHaveLength(4);
    expect(html).not.toContain('class="kwb-metric-volumes"');
    expect(html).not.toContain('class="kwb-metric-icon"');
    expect(html).toContain('单批最高 3,200 件');
  });

  it('原始数量有缺失或无效值时不绘制失真短柱和最高值', () => {
    const doc = fixture();
    expect(render(doc)).toContain('class="kwb-metric-volumes"');
    for (const value of [null, true, '  ', '未知', -1]) {
      doc.support.table.rows[2].quantity = value;
      const html = render(doc);
      expect(html).not.toContain('class="kwb-metric-volumes"');
      expect(html).not.toContain('单批最高');
    }
  });

  it('既有工程不启用台账时保留原组合，非法模式或未声明的副字段不得渲染', () => {
    const legacy = fixture();
    delete legacy.units[0].config.layout;
    expect(render(legacy)).not.toContain('kwb-metric-orbit');
    legacy.units[0].config.layout = 'made-up';
    expect(verifyEuAssembly(legacy).ok).toBe(false);
    const invalid = fixture();
    invalid.support.table.columns[1].secondaryField = 'unlisted-notes';
    expect(verifyEuAssembly(invalid).ok).toBe(false);
    invalid.support.table.columns[1].secondaryField = 'material';
    expect(verifyEuAssembly(invalid).ok).toBe(false);
    invalid.support.table.columns[1].secondaryField = 'arrivedAt';
    expect(verifyEuAssembly(invalid).ok).toBe(false);
    delete invalid.support.table.columns[1].secondaryField;
    invalid.support.table.columns[4].secondaryField = 'materialSpec';
    expect(verifyEuAssembly(invalid).ok).toBe(false);
  });
});
