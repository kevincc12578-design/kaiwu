import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OrbitProgressArc } from '../src/components/refractive-glass-dock/glass-primitives.js';
import { MetricCardStrip } from '../src/eu3-baseline/components/MetricCardStrip.js';
import { collectEu3BaselineSourceFiles } from '../src/eu3-baseline/source-bundle.js';
import { getComponentSourceFiles } from '../src/index.js';
import { OrbitProgressGraphic } from '../src/shared/OrbitProgressGraphic.js';

describe('OrbitProgressGraphic', () => {
  it('keeps the SVG decorative and allows the host to style the track, value and endpoint', () => {
    const html = renderToStaticMarkup(
      <OrbitProgressGraphic
        percent={25} size={40} strokeWidth={4}
        trackColor="var(--kw-border)" valueColor="var(--kw-accent)" pointColor="var(--kw-ink)"
        className="ring" pointClassName="point"
      />,
    );
    expect(html).toContain('<svg class="ring" width="40" height="40" viewBox="0 0 40 40"');
    expect(html).toContain('aria-hidden="true" focusable="false"');
    expect(html).toContain('r="16" stroke="var(--kw-border)" stroke-width="4"');
    expect(html).toContain('stroke="var(--kw-accent)"');
    expect(html).toContain('stroke-dasharray="25 100" transform="rotate(-90 20 20)"');
    expect(html).toContain('class="point" cx="36" cy="20" r="2" fill="currentColor" style="color:var(--kw-ink)"');
    expect(html).not.toMatch(/data-eu-|role=|kw-rg-dock|visibility="hidden"/);
  });

  it.each([0, -1, NaN])('shows only the track at %s, with no round cap or endpoint', (percent) => {
    const html = renderToStaticMarkup(<OrbitProgressGraphic percent={percent} />);
    const circles = html.match(/<circle[^>]*>/g) ?? [];
    expect(circles).toHaveLength(3);
    expect(circles[0]).not.toContain('visibility="hidden"');
    expect(circles[1]).toContain('visibility="hidden"');
    expect(circles[2]).toContain('visibility="hidden"');
    expect(html).not.toContain('NaN');
  });

  it('preserves the dock meter contract, Haven styling and clamped geometry', () => {
    const html = renderToStaticMarkup(
      <OrbitProgressArc percent={75} size={184} strokeWidth={10} className="hv-orbit"
        pointColor="var(--hv-ink)" caption="92% forecast" euId="eu-test" label="Quarterly attainment" />,
    );
    expect(html).toContain('class="kw-rg-dock-orbit hv-orbit" data-eu-id="eu-test" role="meter"');
    expect(html).toContain('aria-label="Quarterly attainment"');
    expect(html).toContain('aria-valuenow="75" aria-valuetext="75%, 92% forecast"');
    expect(html).toContain('class="kw-rg-dock-orbit-graphic" width="184" height="184"');
    expect(html).toContain('cx="92" cy="92" r="82"');
    expect(html).toContain('class="kw-rg-dock-orbit-point"');
    expect(html).toContain('style="color:var(--hv-ink)"');
    expect(html).toContain('class="kw-rg-dock-orbit-caption">92% forecast</span>');
    const max = renderToStaticMarkup(<OrbitProgressArc percent={118} size={2} strokeWidth={50} label="max" />);
    expect(max).toContain('aria-valuenow="100"');
    expect(max).toContain('stroke-width="0.5"');
    expect(max).toContain('stroke-dasharray="100 100"');
  });

  it('keeps the existing EU progressbar and distinguishes zero progress from an absent sample', () => {
    const html = renderToStaticMarkup(
      <MetricCardStrip euId="eu:account:progress" items={[
        { id: 'zero', label: '未完成', value: 0, progress: 0 },
        { id: 'absent', label: '未采样', value: '—' },
      ]} />,
    );
    expect(html.match(/data-eu-id=/g)).toHaveLength(1);
    expect(html).toContain('data-eu-id="eu:account:progress"');
    expect(html.match(/role="progressbar"/g)).toHaveLength(1);
    expect(html).toContain('aria-valuenow="0"');
    expect(html.match(/visibility="hidden"/g)).toHaveLength(2);
    expect(html).not.toMatch(/role="meter"|kw-rg-dock/);
  });

  it('ships the same graphic with EU, the dock and its consumers, without adding it to unrelated exports', async () => {
    const [eu, dock, haven, other] = await Promise.all([
      collectEu3BaselineSourceFiles(),
      getComponentSourceFiles('refractive-glass-dock'),
      getComponentSourceFiles('haven-admin-workspace'),
      getComponentSourceFiles('data-metric-card'),
    ]);
    const shared = 'shared/OrbitProgressGraphic.tsx';
    const graphic = dock.find((f) => f.path === shared)?.content;
    expect(graphic).toContain('export function OrbitProgressGraphic');
    expect(haven.find((f) => f.path === shared)?.content).toBe(graphic);
    expect(other.some((f) => f.path === shared)).toBe(false);
    expect(eu.find((f) => f.path === `eu3-baseline/${shared}`)?.content).toBe(graphic);
    expect(eu.find((f) => f.path.endsWith('/MetricCardStrip.tsx'))?.content)
      .toMatch(/from ['"]\.\.\/shared\/OrbitProgressGraphic\.js['"]/);
    expect(eu.some((f) => f.path.includes('refractive-glass-dock'))).toBe(false);
    expect(dock.find((f) => f.path.endsWith('/glass-primitives.tsx'))?.content)
      .toContain('../../shared/OrbitProgressGraphic.js');
  });
});
